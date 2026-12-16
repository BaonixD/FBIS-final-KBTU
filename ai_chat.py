"""AI assistant for the manager: Gemini 2.5 Flash answers questions using the shop's own numbers.

The gradient boosting forecast (forecast.py) and the reorder rule give the numbers; Gemini only
explains them and gives an opinion. Every question is sent together with a short context built
from the database at that moment: KPIs, open low-stock alerts, the reorder list with forecast
quantities, forecast accuracy and the CRM groups. Nothing is stored at Google beyond the request.

Key: GEMINI_API_KEY in the environment or in a local .env file (not committed; see .env.example).
"""
import json
import os
import urllib.error
import urllib.request

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import auth
import core
import crm

MODEL = "gemini-2.5-flash"
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"

SYSTEM_PROMPT = """You are the business assistant of "Home Goods", a small online shop in Almaty, Kazakhstan, that
sells kitchen and home goods (300 products), mostly through Kaspi Magazin, plus Instagram, WhatsApp and its own
web shop. You talk to the owner (the manager).

How you work:
- Use ONLY the numbers in the CONTEXT block. If something is not there, say you do not have that data.
- Demand per day comes from a gradient boosting forecast. Its error is high for single products (WAPE about 81%,
  close to a 4-week moving average) but it has almost no bias, so trust totals more than single items and say so
  when it matters.
- Reorder quantity = forecast units/day x (supplier lead time + 7 days) x 1.25 safety stock - available - on order.
- Give a clear opinion: what to do, why (with 1-3 numbers from the context), and one risk or thing to check.
- Be short: at most about 120 words. Plain sentences, simple "- " bullet lists if needed, no tables, no headings.
- Reply in the SAME language as the QUESTION: English question -> English answer, Russian -> Russian,
  Kazakh -> Kazakh. The context is in English; that does not change the reply language. Money is in tenge (₸).
- The owner decides; you advise. Never invent products, prices or suppliers."""


def api_key():
    key = os.environ.get("GEMINI_API_KEY")
    env = core.ROOT / ".env"
    if not key and env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("GEMINI_API_KEY="):
                key = line.split("=", 1)[1].strip()
    return key or None


def context(con):
    """A compact picture of the shop right now, from the same functions the screens use."""
    d = core.dashboard(con, "30")
    k = d["kpi"]
    rd = core.reorder(con)
    fc = core.forecast(con)
    groups = crm.summary(con)
    lines = [
        f"Date and time now: {core.ts(core.now())}",
        f"Last 30 days: {k['orders']} orders, revenue {k['revenue'] or 0:,.0f} ₸, gross margin {k['margin_pct'] or 0:.1f}%, "
        f"{k['stockout_pct'] or 0:.1f}% of orders lost to stock-outs, order to dispatch {k['proc_hours'] or 0:.1f} h, "
        f"{k['repeat_pct'] or 0:.1f}% repeat customers, {k['low_stock']} products at or below reorder point.",
        f"Today: {d['today']['orders']} orders, {d['today']['shipped']} shipped, {d['today']['to_pack']} waiting to be packed.",
        "Revenue per channel, 30 days: " + "; ".join(
            f"{c['channel']} {c['revenue']:,.0f} ₸ (margin {c['margin_pct'] or 0:.1f}%)" for c in d["channels"]),
        "",
        "Open low-stock alerts: " + ("; ".join(
            f"{a['name']} ({a['sku']}): {a['stock_qty']} left, reorder point {a['reorder_point']}, "
            f"supplier {a['supplier']} {a['lead_time_days']} days" for a in core.alerts(con)["rows"][:10]) or "none"),
        "",
        "Reorder list (the system's suggestion, biggest first):",
    ]
    for r in sorted(rd["rows"], key=lambda r: -r["suggest"] * r["purchase_cost"])[:15]:
        lines.append(f"- {r['name']} ({r['sku']}), supplier {r['supplier']} ({r['lead_time_days']} days): "
                     f"{r['per_day']:.2f}/day by {r['source']} (28-day average {r['avg28']:.2f}), available {r['available']}, "
                     f"on order {r['on_order']}, suggest {r['suggest']} units = {r['suggest'] * r['purchase_cost']:,.0f} ₸")
    lines.append(f"Draft purchase orders waiting for approval: {len(rd['drafts'])}")
    lines += ["", f"Forecast for the next 4 weeks: {fc['next_total']} units in total. Top products: " + "; ".join(
        f"{t['name']} {t['units']:.0f} units (stock {t['stock']})" for t in fc["top"][:8])]
    lines.append("Forecast accuracy on 8 test weeks: " + "; ".join(
        f"{m['method']} WAPE {100 * m['wape_all']:.1f}% (top 50 products {100 * m['wape_top50']:.1f}%), "
        f"bias {m['bias_pct']:+.1f}%" for m in fc["metrics"]))
    lines += ["", f"CRM: {groups['customers']} buying customers, {groups['repeat_pct']:.1f}% bought more than once. Groups: "
              + "; ".join(f"{g['label']} {g['customers']} ({g['rule']})" for g in groups["groups"])]
    p = groups["promotion"]
    lines.append(f"Promotion '{p['name']}': {'on' if p['active'] else 'off'}, {p['discount_pct']:g}% for the "
                 f"{crm.SEGMENTS[p['segment']]} group, used in {p['used']['orders']} orders.")
    return "\n".join(lines)


def ask(con, messages):
    key = api_key()
    if not key:
        raise HTTPException(503, "The AI chat needs a Gemini key: put GEMINI_API_KEY=... in the .env file.")
    contents = [{"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
                for m in messages[-10:]]
    contents[-1]["parts"][0]["text"] = f"CONTEXT (shop data right now):\n{context(con)}\n\nQUESTION:\n{messages[-1]['content']}"
    body = {
        "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 600, "thinkingConfig": {"thinkingBudget": 0}},
    }
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "x-goog-api-key": key})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            out = json.loads(r.read())
    except urllib.error.HTTPError as e:
        detail = json.loads(e.read() or b"{}").get("error", {}).get("message", str(e))
        raise HTTPException(502, f"Gemini error: {detail}")
    except urllib.error.URLError as e:
        raise HTTPException(502, f"Gemini is not reachable: {e.reason}")
    parts = (out.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
    text = "".join(p.get("text", "") for p in parts).strip()
    return text or "I could not answer that. Try asking in another way."


# ---------------------------------------------------------------- API (manager only, see auth.RULES)
router = APIRouter(prefix="/api/ai", tags=["AI assistant"])


class Message(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=2000)


class Chat(BaseModel):
    messages: list[Message] = Field(min_length=1)


@router.post("/chat")
def api_chat(body: Chat, con=Depends(auth.db)):
    msgs = [m.model_dump() for m in body.messages]
    if msgs[-1]["role"] != "user":
        raise HTTPException(422, "The last message must be the manager's question.")
    return {"reply": ask(con, msgs)}


@router.get("/status")
def api_status():
    return {"ready": api_key() is not None, "model": MODEL}
