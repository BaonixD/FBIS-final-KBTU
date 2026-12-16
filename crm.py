"""CRM: customer groups by an RFM rule, the customer card and one automatic promotion.

RFM = recency (days since the last paid order), frequency (paid orders), monetary (tenge spent).
Only orders that were paid count; cancelled and unpaid ('new') orders do not.
Groups, checked in this order:
  vip       3 or more orders, or 50,000 tenge or more in total
  sleeping  last order more than 90 days ago
  regular   2 or more orders
  new       everything else: one order in the last 90 days
The promotion (table promotions) gives one group a discount; shop.py applies it in the cart.
"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

import auth
import core

PAID = ("paid", "packing", "shipped", "delivered", "returned")
VIP_ORDERS, VIP_SPENT, SLEEP_DAYS, REGULAR_ORDERS = 3, 50_000, 90, 2
SEGMENTS = {
    "vip": "VIP",
    "regular": "Regular",
    "new": "New",
    "sleeping": "Sleeping",
}
RULES = {
    "vip": f"{VIP_ORDERS}+ orders or {VIP_SPENT:,} ₸+ spent",
    "regular": f"{REGULAR_ORDERS}+ orders, ordered in the last {SLEEP_DAYS} days",
    "new": f"one order in the last {SLEEP_DAYS} days",
    "sleeping": f"no order for more than {SLEEP_DAYS} days",
}


def segment_of(orders, spent, days):
    if orders >= VIP_ORDERS or spent >= VIP_SPENT:
        return "vip"
    if days > SLEEP_DAYS:
        return "sleeping"
    if orders >= REGULAR_ORDERS:
        return "regular"
    return "new"


def rfm(con, customer_id=None):
    """One row per customer with at least one paid order, with its group."""
    where, args = ("AND c.customer_id = ?", (customer_id,)) if customer_id else ("", ())
    rows = core.q(con, f"""
        SELECT c.customer_id, c.name, c.city, c.phone, c.first_order_date,
               COUNT(*) AS orders, SUM(o.total_amount) AS spent, MAX(o.ordered_at) AS last_order,
               julianday(?) - julianday(MAX(o.ordered_at)) AS days
        FROM customers c JOIN orders o USING (customer_id)
        WHERE o.status IN {PAID} {where}
        GROUP BY c.customer_id""", (core.ts(core.now()), *args))
    for r in rows:
        r["days"] = max(0, int(r["days"]))
        r["segment"] = segment_of(r["orders"], r["spent"], r["days"])
    return rows


def promotion(con):
    p = core.q(con, "SELECT * FROM promotions ORDER BY promo_id LIMIT 1", one=True)
    used = core.q(con, """SELECT COUNT(*) AS orders, COALESCE(SUM(op.discount_amount), 0) AS discount,
                                 COALESCE(SUM(o.total_amount), 0) AS revenue
                          FROM order_promotions op JOIN orders o USING (order_id)
                          WHERE o.status NOT IN ('cancelled_no_stock', 'cancelled_by_customer')""", one=True)
    return dict(p, active=bool(p["active"]), used=used, rule=RULES[p["segment"]])


def promo_for(con, customer_id):
    """The promotion this customer gets now, or None."""
    p = core.q(con, "SELECT * FROM promotions WHERE active = 1 ORDER BY promo_id LIMIT 1", one=True)
    if p is None or not customer_id:
        return None
    r = rfm(con, customer_id)
    seg = r[0]["segment"] if r else "new"
    if seg != p["segment"]:
        return None
    return dict(promo_id=p["promo_id"], name=p["name"], segment=seg, discount_pct=p["discount_pct"])


def update_promotion(con, segment, discount_pct, active, name=None):
    if segment not in SEGMENTS:
        return False, f"Unknown group '{segment}'."
    if not 0 < discount_pct <= 50:
        return False, "The discount must be between 1% and 50%."
    con.execute("""UPDATE promotions SET segment = ?, discount_pct = ?, active = ?, name = COALESCE(?, name)
                   WHERE promo_id = (SELECT MIN(promo_id) FROM promotions)""",
                (segment, discount_pct, int(active), name or None))
    con.commit()
    state = "on" if active else "off"
    return True, f"Promotion is {state}: {discount_pct:g}% for {SEGMENTS[segment]} customers."


def summary(con):
    rows = rfm(con)
    n = len(rows)
    groups = []
    for key, label in SEGMENTS.items():
        g = [r for r in rows if r["segment"] == key]
        groups.append(dict(segment=key, label=label, rule=RULES[key], customers=len(g),
                           share=100 * len(g) / n if n else 0, revenue=sum(r["spent"] for r in g),
                           avg_orders=sum(r["orders"] for r in g) / len(g) if g else 0))
    repeat = sum(r["orders"] >= 2 for r in rows)
    web = core.q(con, f"SELECT COUNT(*) AS n FROM orders WHERE channel = 'web' AND status IN {PAID}", one=True)["n"]
    return dict(customers=n, repeat_pct=100 * repeat / n if n else 0, groups=groups,
                promotion=promotion(con), web_orders=web)


def customers(con, segment="", search="", limit=200):
    rows = rfm(con)
    if segment:
        rows = [r for r in rows if r["segment"] == segment]
    if search:
        s = search.lower()
        rows = [r for r in rows if s in r["name"].lower() or s in (r["city"] or "").lower()]
    rows.sort(key=lambda r: (-r["spent"], r["customer_id"]))
    return dict(total=len(rows), rows=rows[:limit])


def customer_detail(con, cid):
    c = core.q(con, "SELECT * FROM customers WHERE customer_id = ?", (cid,), one=True)
    if c is None:
        raise core.NotFound(f"Customer {cid} not found")
    r = rfm(con, cid)
    stats = r[0] if r else dict(orders=0, spent=0, last_order=None, days=None, segment="new")
    orders = core.q(con, """SELECT o.order_id, o.kaspi_order_no, o.channel, o.ordered_at, o.status, o.total_amount,
                                   op.discount_amount, (SELECT SUM(qty) FROM order_items oi
                                                        WHERE oi.order_id = o.order_id) AS units
                            FROM orders o LEFT JOIN order_promotions op USING (order_id)
                            WHERE o.customer_id = ? ORDER BY o.ordered_at DESC, o.order_id DESC""", (cid,))
    cats = core.q(con, f"""SELECT p.category, SUM(oi.qty) AS units FROM order_items oi
                           JOIN orders o USING (order_id) JOIN products p USING (product_id)
                           WHERE o.customer_id = ? AND o.status IN {PAID}
                           GROUP BY p.category ORDER BY units DESC""", (cid,))
    seg = stats["segment"]
    return dict(customer=c, orders=orders, categories=cats,
                rfm=dict(orders=stats["orders"], spent=stats["spent"], last_order=stats["last_order"],
                         days=stats["days"]),
                segment=seg, segment_label=SEGMENTS[seg], rule=RULES[seg], promotion=promo_for(con, cid))


# ---------------------------------------------------------------- API (manager only, see auth.RULES)
router = APIRouter(prefix="/api/crm", tags=["CRM"])


class Promo(BaseModel):
    segment: str
    discount_pct: float = Field(gt=0, le=50)
    active: bool
    name: str | None = None


@router.get("/summary")
def api_summary(con=Depends(auth.db)):
    return summary(con)


@router.get("/customers")
def api_customers(segment: str = "", q: str = "", con=Depends(auth.db)):
    return customers(con, segment, q)


@router.get("/customers/{cid}")
def api_customer(cid: int, con=Depends(auth.db)):
    return customer_detail(con, cid)


@router.get("/promotion")
def api_promotion(con=Depends(auth.db)):
    return promotion(con)


@router.put("/promotion")
def api_update_promotion(body: Promo, con=Depends(auth.db)):
    ok, msg = update_promotion(con, body.segment, body.discount_pct, body.active, body.name)
    return {"ok": ok, "message": msg}
