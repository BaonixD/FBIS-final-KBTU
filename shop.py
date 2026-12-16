"""Web shop for customers: catalog, cart, order, test payment, "My orders" and AI recommendations.

An order from the shop goes into the same orders table as Kaspi orders, with channel 'web':
  place_order  -> status 'new' (waiting for payment, stock not held yet)
  pay          -> core.set_status(..., 'paid', 'customer'): the order joins the pack queue and holds stock
The CRM promotion (crm.promo_for) is applied automatically: order_items keep the discounted price,
as the promotion weeks do in the generated data, so the margin view stays correct.

AI: "Bought together" = association rules over order_items. For the products in view it counts
the paid orders that also contain another product (support), and ranks by that count, then by
lift = P(B | A) / P(B). Products out of stock and products already in the cart are skipped; if
there are too few pairs, the list is filled with bestsellers of the same category.
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import auth
import core
import crm

PAID = crm.PAID
OWN_COURIER = 1500          # tenge per order, same as Instagram / WhatsApp orders
# Photos for the best-selling products (Unsplash, see web/public/assets/products/CREDITS.md);
# the build copies them to web/dist/assets/products, served by FastAPI at /assets/products.
PHOTOS = {p.stem for p in (core.ROOT / "web" / "public" / "assets" / "products").glob("*.jpg")}
CITIES = ["Almaty", "Astana", "Shymkent", "Karaganda", "Aktobe", "Pavlodar", "Ust-Kamenogorsk", "Taraz", "Atyrau"]


def promo_price(price, pct):
    return round(price * (1 - pct / 100) / 10) * 10 if pct else price


def _sold_90d(con):
    return {r["product_id"]: r["u"] for r in core.q(con, f"""
        SELECT oi.product_id, SUM(oi.qty) AS u FROM order_items oi JOIN orders o USING (order_id)
        WHERE o.status IN {PAID} AND o.ordered_at >= date(?, '-90 days') GROUP BY oi.product_id""",
        (core.ts(core.now()),))}


def _card(p, avail, pct, sold=0):
    """What a customer may see about a product: no purchase cost, commission or supplier."""
    a = max(0, avail.get(p["product_id"], 0))
    return dict(product_id=p["product_id"], sku=p["sku"], name=p["name"], category=p["category"],
                price=p["sale_price"], promo_price=promo_price(p["sale_price"], pct), available=a,
                low=0 < a <= 3, sold_90d=sold,
                image=f"/assets/products/{p['sku']}.jpg" if p["sku"] in PHOTOS else None)


# ---------------------------------------------------------------- catalog
def catalog(con, cid, search="", category=""):
    promo = crm.promo_for(con, cid)
    pct = promo["discount_pct"] if promo else 0
    avail, sold = core.available_stock(con), _sold_90d(con)
    rows = []
    for p in core.q(con, "SELECT * FROM products ORDER BY sku"):
        if category and p["category"] != category:
            continue
        if search and search.lower() not in f"{p['name']} {p['sku']} {p['category']}".lower():
            continue
        rows.append(_card(p, avail, pct, sold.get(p["product_id"], 0)))
    rows.sort(key=lambda r: (r["available"] == 0, -r["sold_90d"], r["sku"]))   # popular and in stock first
    cats = core.q(con, "SELECT category, COUNT(*) AS n FROM products GROUP BY category ORDER BY category")
    return dict(rows=rows, categories=cats, promotion=promo)


def recommend(con, product_ids, k=4, cid=None):
    ids = [int(i) for i in product_ids]
    if not ids:
        return []
    promo = crm.promo_for(con, cid)
    pct = promo["discount_pct"] if promo else 0
    avail, sold = core.available_stock(con), _sold_90d(con)
    marks = ",".join("?" * len(ids))
    n_all = core.q(con, f"SELECT COUNT(*) AS n FROM orders WHERE status IN {PAID}", one=True)["n"]
    base = core.q(con, f"""SELECT COUNT(DISTINCT oi.order_id) AS n FROM order_items oi JOIN orders o USING (order_id)
                           WHERE o.status IN {PAID} AND oi.product_id IN ({marks})""", ids, one=True)["n"]
    pairs = core.q(con, f"""
        WITH base AS (SELECT DISTINCT oi.order_id FROM order_items oi JOIN orders o USING (order_id)
                      WHERE o.status IN {PAID} AND oi.product_id IN ({marks})),
             freq AS (SELECT oi.product_id, COUNT(DISTINCT oi.order_id) AS n FROM order_items oi
                      JOIN orders o USING (order_id) WHERE o.status IN {PAID} GROUP BY oi.product_id)
        SELECT oi.product_id, COUNT(DISTINCT oi.order_id) AS together, f.n AS freq
        FROM order_items oi JOIN base USING (order_id) JOIN freq f USING (product_id)
        WHERE oi.product_id NOT IN ({marks})
        GROUP BY oi.product_id""", ids + ids)
    for r in pairs:
        r["lift"] = (r["together"] / base) / (r["freq"] / n_all) if base and r["freq"] else 0
    pairs.sort(key=lambda r: (-r["together"], -r["lift"], r["product_id"]))
    prods = {p["product_id"]: p for p in core.q(con, "SELECT * FROM products")}
    out, seen = [], set(ids)
    for r in pairs:
        if len(out) == k:
            break
        if avail.get(r["product_id"], 0) > 0:
            card = _card(prods[r["product_id"]], avail, pct, sold.get(r["product_id"], 0))
            n = r["together"]
            out.append(dict(card, reason=f"Bought together in {n} order{'s' if n > 1 else ''}",
                            together=n, lift=round(r["lift"], 1)))
            seen.add(r["product_id"])
    cat = prods[ids[0]]["category"]
    for pid in sorted(prods, key=lambda i: -sold.get(i, 0)):        # fill with bestsellers of the category
        if len(out) == k:
            break
        if pid not in seen and prods[pid]["category"] == cat and avail.get(pid, 0) > 0:
            out.append(dict(_card(prods[pid], avail, pct, sold.get(pid, 0)), reason=f"Popular in {cat}",
                            together=0, lift=None))
            seen.add(pid)
    return out


def product(con, cid, sku):
    p = core.q(con, "SELECT * FROM products WHERE sku = ?", (sku,), one=True)
    if p is None:
        raise core.NotFound(f"Product {sku} not found")
    promo = crm.promo_for(con, cid)
    pct = promo["discount_pct"] if promo else 0
    card = _card(p, core.available_stock(con), pct, _sold_90d(con).get(p["product_id"], 0))
    return dict(product=card, promotion=promo, recommendations=recommend(con, [p["product_id"]], cid=cid))


# ---------------------------------------------------------------- cart and order
def quote(con, cid, lines):
    """Prices for the cart with the customer's promotion, and a problem for every line without stock."""
    promo = crm.promo_for(con, cid)
    pct = promo["discount_pct"] if promo else 0
    avail = core.available_stock(con)
    merged = {}
    for line in lines:                                   # the same product twice counts as one line
        merged[line["sku"]] = merged.get(line["sku"], 0) + int(line["qty"])
    out = []
    for sku, qty in merged.items():
        line = dict(sku=sku, qty=qty)
        p = core.q(con, "SELECT * FROM products WHERE sku = ?", (line["sku"],), one=True)
        if p is None or qty <= 0:
            out.append(dict(sku=line["sku"], qty=qty, problem="unknown product" if p is None else "wrong quantity"))
            continue
        card = _card(p, avail, pct)
        problem = None if qty <= card["available"] else (
            "out of stock" if card["available"] == 0 else f"only {card['available']} left")
        out.append(dict(card, qty=qty, unit_price=card["promo_price"], list_total=qty * p["sale_price"],
                        line_total=qty * card["promo_price"], problem=problem))
    ok_lines = [l for l in out if "line_total" in l]
    list_total = sum(l["list_total"] for l in ok_lines)
    total = sum(l["line_total"] for l in ok_lines)
    return dict(lines=out, list_total=list_total, discount=list_total - total, total=total, delivery=0,
                promotion=promo, ok=bool(out) and all(l.get("problem") is None for l in out),
                recommendations=recommend(con, [l["product_id"] for l in ok_lines], cid=cid) if ok_lines else [])


def place_order(con, cid, lines, city=None):
    """Create a 'new' web order. Returns (order_id, message); order_id is None if it cannot be placed."""
    qt = quote(con, cid, lines)
    if not qt["ok"]:
        bad = "; ".join(f"{l.get('name', l['sku'])}: {l['problem']}" for l in qt["lines"] if l.get("problem"))
        return None, f"Cannot place the order: {bad or 'the cart is empty'}."
    if city:
        con.execute("UPDATE customers SET city = ? WHERE customer_id = ?", (city, cid))
    t = core.now()
    oid = con.execute("""INSERT INTO orders (kaspi_order_no, customer_id, channel, ordered_at, status, delivery_fee,
                                             total_amount)
                         VALUES (NULL, ?, 'web', ?, 'new', ?, ?)""",
                      (cid, core.ts(t), OWN_COURIER, qt["total"])).lastrowid
    for l in qt["lines"]:
        con.execute("INSERT INTO order_items (order_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?)",
                    (oid, l["product_id"], l["qty"], l["unit_price"]))
    if qt["discount"] > 0:
        p = qt["promotion"]
        con.execute("""INSERT INTO order_promotions (order_id, promo_id, segment, discount_amount)
                       VALUES (?, ?, ?, ?)""", (oid, p["promo_id"], p["segment"], qt["discount"]))
    core.log_status(con, oid, None, "new", "customer", t)
    con.commit()
    return oid, f"Order {oid} placed. Pay for it to send it to packing."


def _own_order(con, cid, oid):
    o = core.q(con, "SELECT * FROM orders WHERE order_id = ? AND customer_id = ?", (oid, cid), one=True)
    if o is None:
        raise core.NotFound(f"Order {oid} not found")
    return o


def pay(con, cid, oid):
    """Test payment: checks the stock again, then the order is paid and joins the pack queue."""
    o = _own_order(con, cid, oid)
    if o["status"] != "new":
        return False, f"Order {oid} is already {o['status'].replace('_', ' ')}."
    avail = core.available_stock(con)
    short = core.q(con, """SELECT p.name, oi.product_id, oi.qty FROM order_items oi JOIN products p USING (product_id)
                           WHERE oi.order_id = ?""", (oid,))
    short = [l for l in short if avail.get(l["product_id"], 0) < l["qty"]]
    if short:
        return False, "Not enough stock any more: " + ", ".join(l["name"] for l in short) + "."
    ok, msg = core.set_status(con, oid, "paid", "customer")
    con.commit()
    return ok, (f"Payment received. Order {oid} is in the packing queue." if ok else msg)


def cancel(con, cid, oid):
    _own_order(con, cid, oid)
    ok, msg = core.set_status(con, oid, "cancelled_by_customer", "customer")
    con.commit()
    return ok, (f"Order {oid} cancelled." if ok else msg)


def my_orders(con, cid, limit=30):
    core.auto_deliver(con)
    orders = core.q(con, """SELECT o.order_id, o.channel, o.ordered_at, o.shipped_at, o.delivered_at, o.status,
                                   o.total_amount, op.discount_amount
                            FROM orders o LEFT JOIN order_promotions op USING (order_id)
                            WHERE o.customer_id = ? ORDER BY o.ordered_at DESC, o.order_id DESC LIMIT ?""",
                    (cid, limit))
    for o in orders:
        o["items"] = core.q(con, """SELECT p.sku, p.name, p.category, oi.qty, oi.unit_price FROM order_items oi
                                    JOIN products p USING (product_id) WHERE oi.order_id = ?""", (o["order_id"],))
        o["history"] = core.q(con, """SELECT old_status, new_status, changed_at, changed_by FROM order_status_history
                                      WHERE order_id = ? ORDER BY changed_at, history_id""", (o["order_id"],))
    return orders


def me(con, user):
    c = core.q(con, "SELECT customer_id, name, city FROM customers WHERE customer_id = ?",
               (user["customer_id"],), one=True)
    r = crm.rfm(con, user["customer_id"])
    seg = r[0]["segment"] if r else "new"
    return dict(user=user, customer=c, segment=seg, segment_label=crm.SEGMENTS[seg],
                promotion=crm.promo_for(con, user["customer_id"]), cities=CITIES)


# ---------------------------------------------------------------- API (customers only, see auth.RULES)
router = APIRouter(prefix="/api/shop", tags=["web shop"])


class Line(BaseModel):
    sku: str
    qty: int = Field(gt=0, le=20)


class Cart(BaseModel):
    lines: list[Line]
    city: str | None = None


def _cid(user):
    if not user or not user.get("customer_id"):
        raise HTTPException(403, "This account has no customer profile.")
    return user["customer_id"]


@router.get("/me")
def api_me(user=Depends(auth.current_user), con=Depends(auth.db)):
    _cid(user)
    return me(con, user)


@router.get("/products")
def api_catalog(q: str = "", category: str = "", user=Depends(auth.current_user), con=Depends(auth.db)):
    return catalog(con, _cid(user), q, category)


@router.get("/products/{sku}")
def api_product(sku: str, user=Depends(auth.current_user), con=Depends(auth.db)):
    return product(con, _cid(user), sku)


@router.post("/quote")
def api_quote(body: Cart, user=Depends(auth.current_user), con=Depends(auth.db)):
    return quote(con, _cid(user), [l.model_dump() for l in body.lines])


@router.get("/orders")
def api_my_orders(user=Depends(auth.current_user), con=Depends(auth.db)):
    return my_orders(con, _cid(user))


@router.post("/orders")
def api_place(body: Cart, user=Depends(auth.current_user), con=Depends(auth.db)):
    oid, msg = place_order(con, _cid(user), [l.model_dump() for l in body.lines], body.city)
    if oid is None:
        raise HTTPException(409, msg)
    return {"ok": True, "order_id": oid, "message": msg}


@router.post("/orders/{oid}/pay")
def api_pay(oid: int, user=Depends(auth.current_user), con=Depends(auth.db)):
    ok, msg = pay(con, _cid(user), oid)
    return {"ok": ok, "message": msg}


@router.post("/orders/{oid}/cancel")
def api_cancel(oid: int, user=Depends(auth.current_user), con=Depends(auth.db)):
    ok, msg = cancel(con, _cid(user), oid)
    return {"ok": ok, "message": msg}
