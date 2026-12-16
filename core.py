"""Business logic of the shop information system, shared by the API (main.py).

Every function takes an open sqlite3 connection and returns plain dicts and lists,
so it can be tested without a web server.

Features
  1. Import of Kaspi orders with automatic stock reservation
  2. Pack queue: scan-to-confirm packing, stock and status update
  3. Margin per order and per product, with a "what if" price check
  4. Reorder suggestions from the demand forecast, owner approval
  5. KPI dashboard and the business questions answered in SQL
  6. Order process with statuses and their history: new -> paid -> packing -> shipped -> delivered
  7. Low-stock alerts, suppliers with lead times, receiving a delivery
"""
import csv
import io
import math
import re
import sqlite3
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).parent
DB = ROOT / "shop.db"
RESULTS = ROOT / "results"
FORECAST = RESULTS / "forecast_next_4_weeks.csv"
VAT = 0.16
LATE_AFTER_HOURS = 22          # orders should leave within 24 h; warn 2 h before
DELIVERY_HOURS = 24            # the courier (Kaspi Delivery or our own) confirms delivery within a day
# The prototype runs on the computer's real clock (local time). The dataset ends on 30 Nov 2026.
MONTHS = {"06": "Jun", "07": "Jul", "08": "Aug", "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dec"}


class NotFound(Exception):
    pass


# ---------------------------------------------------------------- helpers
def now():
    return datetime.now()


def ts(dt):
    return dt.strftime("%Y-%m-%d %H:%M")


def connect():
    con = sqlite3.connect(DB, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def q(con, sql, args=(), one=False):
    rows = [dict(r) for r in con.execute(sql, args).fetchall()]
    return (rows[0] if rows else None) if one else rows


def delivery_tariff(total, city):
    """Kaspi Delivery tariff from 1 Jan 2026, tenge without VAT, parcels up to 5 kg."""
    city_rate = city == "Almaty"
    if total < 3000:
        return 149
    if total < 5000:
        return 199
    if total < 10000:
        return 699 if city_rate else 799
    return 1099 if city_rate else 1299


def unit_margin(price, cost, commission_pct):
    """Margin of a single-item Kaspi order outside Almaty (the more expensive tariff)."""
    commission = price * commission_pct / 100 * (1 + VAT)
    delivery = delivery_tariff(price, "Other") * (1 + VAT)
    m = price - cost - commission - delivery
    return m, (m / price if price else 0.0)


def break_even_price(cost, commission_pct):
    p = int(cost)
    while p < cost * 4:
        if unit_margin(p, cost, commission_pct)[0] >= 0:
            return p
        p += 10
    return None


# ---------------------------------------------------------------- order process
# Allowed status changes. Every order starts as 'new'; Kaspi orders arrive already paid.
TRANSITIONS = {
    "new": {"paid", "needs_attention", "cancelled_by_customer"},
    "needs_attention": {"paid", "cancelled_no_stock"},
    "paid": {"packing", "cancelled_by_customer"},
    "packing": {"shipped", "paid"},
    "shipped": {"delivered", "returned"},
    "delivered": {"returned"},
}
RESERVED = ("paid", "packing")          # stock is held for these orders until the parcel leaves


def log_status(con, oid, old, new, by, t):
    con.execute("""INSERT INTO order_status_history (order_id, old_status, new_status, changed_at, changed_by)
                   VALUES (?, ?, ?, ?, ?)""", (oid, old, new, ts(t), by))


def set_status(con, oid, new, by, t=None):
    """Move an order to the next step if the process allows it. Returns (ok, message); does not commit."""
    o = q(con, "SELECT status FROM orders WHERE order_id = ?", (oid,), one=True)
    if o is None:
        raise NotFound(f"Order {oid} not found")
    old = o["status"]
    if new not in TRANSITIONS.get(old, set()):
        return False, f"Order {oid} is '{old}' and cannot go to '{new}'."
    t = t or now()
    if new == "shipped":
        con.execute("UPDATE orders SET status = ?, shipped_at = ? WHERE order_id = ?", (new, ts(t), oid))
    elif new == "delivered":
        con.execute("UPDATE orders SET status = ?, delivered_at = ? WHERE order_id = ?", (new, ts(t), oid))
    else:
        con.execute("UPDATE orders SET status = ? WHERE order_id = ?", (new, oid))
    log_status(con, oid, old, new, by, t)
    return True, f"Order {oid}: {old} -> {new}."


def auto_deliver(con):
    """Courier confirmation: parcels that left more than DELIVERY_HOURS ago are marked delivered.
    Runs whenever staff or a customer opens the system, so tracking never stays at 'shipped'."""
    rows = q(con, "SELECT order_id, shipped_at FROM orders WHERE status = 'shipped' AND shipped_at <= ?",
             (ts(now() - timedelta(hours=DELIVERY_HOURS)),))
    for r in rows:
        set_status(con, r["order_id"], "delivered", "courier",
                   datetime.fromisoformat(r["shipped_at"]) + timedelta(hours=DELIVERY_HOURS))
    if rows:
        con.commit()
    return len(rows)


def reserved_units(con):
    rows = q(con, f"""SELECT oi.product_id, SUM(oi.qty) AS r FROM order_items oi
                      JOIN orders o USING (order_id) WHERE o.status IN {RESERVED} GROUP BY oi.product_id""")
    return {r["product_id"]: r["r"] for r in rows}


def available_stock(con):
    res = reserved_units(con)
    return {r["product_id"]: r["stock_qty"] - res.get(r["product_id"], 0)
            for r in q(con, "SELECT product_id, stock_qty FROM products")}


def meta(con):
    """Counters for the navigation badges."""
    auto_deliver(con)
    st = {r["status"]: r["n"] for r in q(con, """SELECT status, COUNT(*) AS n FROM orders
                                                 WHERE status IN ('paid', 'packing', 'needs_attention')
                                                 GROUP BY status""")}
    return dict(
        clock=ts(now()),
        to_pack=st.get("paid", 0) + st.get("packing", 0),
        attention=st.get("needs_attention", 0),
        alerts=q(con, "SELECT COUNT(*) AS n FROM stock_alerts WHERE status = 'open'", one=True)["n"],
        low_stock=q(con, "SELECT COUNT(*) AS n FROM products WHERE stock_qty <= reorder_point", one=True)["n"],
        drafts=q(con, "SELECT COUNT(*) AS n FROM purchase_orders WHERE status = 'draft'", one=True)["n"],
    )


# ---------------------------------------------------------------- dashboard
def dashboard(con, days="30"):
    end = q(con, "SELECT MAX(date(ordered_at)) AS d FROM orders WHERE ordered_at <= ?", (ts(now()),), one=True)["d"]
    n_days = {"30": 30, "90": 90, "all": 400}.get(days, 30)
    first = q(con, "SELECT MIN(date(ordered_at)) AS d FROM orders", one=True)["d"]
    start = max(first, (datetime.fromisoformat(end) - timedelta(days=n_days - 1)).strftime("%Y-%m-%d"))
    period = (start, end + " 23:59")

    k = {}
    k["orders"] = q(con, "SELECT COUNT(*) AS n FROM orders WHERE ordered_at BETWEEN ? AND ?", period, one=True)["n"]
    k["proc_hours"] = q(con, """SELECT AVG((julianday(shipped_at) - julianday(ordered_at)) * 24) AS h FROM orders
                                WHERE shipped_at IS NOT NULL AND ordered_at BETWEEN ? AND ?""", period, one=True)["h"]
    k["stockout_pct"] = q(con, """SELECT 100.0 * SUM(status = 'cancelled_no_stock') / COUNT(*) AS r FROM orders
                                  WHERE ordered_at BETWEEN ? AND ?""", period, one=True)["r"]
    m = q(con, """SELECT SUM(revenue) AS rev, SUM(revenue - goods_cost - commission_cost - delivery_cost) AS mar
                  FROM v_item_margin WHERE ordered_at BETWEEN ? AND ?""", period, one=True)
    k["revenue"] = m["rev"]
    k["margin_pct"] = 100 * m["mar"] / m["rev"] if m["rev"] else None
    rep = q(con, """WITH valid AS (SELECT customer_id, ordered_at FROM orders
                                   WHERE status NOT IN ('cancelled_no_stock', 'cancelled_by_customer')),
                         counts AS (SELECT customer_id, COUNT(*) AS n FROM valid GROUP BY customer_id),
                         active AS (SELECT DISTINCT customer_id FROM valid WHERE ordered_at BETWEEN ? AND ?)
                    SELECT COUNT(*) AS n, SUM(c.n >= 2) AS rep FROM active a JOIN counts c USING (customer_id)""",
            period, one=True)
    k["repeat_pct"] = 100 * rep["rep"] / rep["n"] if rep["n"] else None
    k["low_stock"] = q(con, "SELECT COUNT(*) AS n FROM products WHERE stock_qty <= reorder_point", one=True)["n"]

    # weekly series over the whole history, for the KPI sparklines and the revenue chart
    weekly = q(con, """SELECT MIN(date(ordered_at)) AS week,
                              COUNT(*) AS orders,
                              SUM(CASE WHEN status IN ('delivered','shipped') THEN total_amount END) AS revenue,
                              100.0 * SUM(status = 'cancelled_no_stock') / COUNT(*) AS stockout_pct,
                              AVG(CASE WHEN shipped_at IS NOT NULL
                                  THEN (julianday(shipped_at) - julianday(ordered_at)) * 24 END) AS proc_hours
                       FROM orders WHERE ordered_at >= '2026-06-01'
                       GROUP BY strftime('%Y-%W', ordered_at) HAVING COUNT(*) > 40 ORDER BY week""")
    wm = {r["wk"]: r["m"] for r in q(con, """
        SELECT strftime('%Y-%W', ordered_at) AS wk,
               100.0 * SUM(revenue - goods_cost - commission_cost - delivery_cost) / SUM(revenue) AS m
        FROM v_item_margin GROUP BY wk""")}
    for w in weekly:
        w["margin_pct"] = wm.get(datetime.fromisoformat(w["week"]).strftime("%Y-%W"))

    channels = q(con, """SELECT channel, SUM(total_amount) AS revenue, COUNT(*) AS orders FROM orders
                         WHERE status IN ('delivered', 'shipped') AND ordered_at BETWEEN ? AND ?
                         GROUP BY channel ORDER BY revenue DESC""", period)
    ch_margin = {r["channel"]: r["m"] for r in q(con, """
        SELECT channel, 100.0 * SUM(revenue - goods_cost - commission_cost - delivery_cost) / SUM(revenue) AS m
        FROM v_item_margin WHERE ordered_at BETWEEN ? AND ? GROUP BY channel""", period)}
    for c in channels:
        c["margin_pct"] = ch_margin.get(c["channel"])
    stockout = q(con, """SELECT strftime('%m', ordered_at) AS mo,
                                100.0 * SUM(status = 'cancelled_no_stock') / COUNT(*) AS pct,
                                SUM(CASE WHEN status = 'cancelled_no_stock' THEN total_amount ELSE 0 END) AS lost
                         FROM orders WHERE ordered_at < '2026-12-01' GROUP BY mo ORDER BY mo""")
    for s in stockout:
        s["month"] = MONTHS[s.pop("mo")]
    weekday = q(con, """SELECT strftime('%w', ordered_at) AS d,
                               AVG((julianday(shipped_at) - julianday(ordered_at)) * 24) AS hours
                        FROM orders WHERE shipped_at IS NOT NULL AND ordered_at BETWEEN ? AND ?
                        GROUP BY d""", period)
    names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    weekday = sorted(({"day": names[int(r["d"])], "hours": r["hours"], "i": (int(r["d"]) + 6) % 7} for r in weekday),
                     key=lambda r: r["i"])
    top = q(con, """SELECT v.sku, MIN(p.name) AS name, SUM(v.qty) AS units, SUM(revenue) AS revenue,
                           SUM(revenue - goods_cost - commission_cost - delivery_cost) AS margin
                    FROM v_item_margin v JOIN products p USING (product_id)
                    WHERE v.ordered_at BETWEEN ? AND ?
                    GROUP BY v.sku ORDER BY margin DESC LIMIT 8""", period)
    low_margin = q(con, """SELECT COUNT(*) AS n FROM (
                             SELECT sku, SUM(revenue - goods_cost - commission_cost - delivery_cost) / SUM(revenue) AS m
                             FROM v_item_margin GROUP BY sku HAVING m < 0.05)""", one=True)["n"]
    # today on the demo clock: moves as soon as an order is imported or packed
    day = now().strftime("%Y-%m-%d")
    today = q(con, """SELECT
                        (SELECT COUNT(*) FROM orders WHERE date(ordered_at) = :d) AS orders,
                        (SELECT COUNT(*) FROM orders WHERE date(shipped_at) = :d
                                AND status IN ('shipped', 'delivered')) AS shipped,
                        (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE date(shipped_at) = :d
                                AND status IN ('shipped', 'delivered')) AS revenue,
                        (SELECT COUNT(*) FROM orders WHERE status IN ('paid', 'packing')) AS to_pack,
                        (SELECT COUNT(*) FROM stock_alerts WHERE status <> 'resolved') AS alerts""",
              {"d": day}, one=True)
    today["date"] = day
    return dict(days=days, start=start, end=end, kpi=k, weekly=weekly, channels=channels,
                stockout=stockout, weekday=weekday, top=top, low_margin=low_margin, today=today)


# ---------------------------------------------------------------- feature 1: import
def import_orders(con, text):
    rows = list(csv.DictReader(io.StringIO(text)))
    by_order = {}
    for r in rows:
        by_order.setdefault(r["kaspi_order_no"], []).append(r)
    avail = available_stock(con)
    results = []
    for no, lines in by_order.items():
        if q(con, "SELECT 1 FROM orders WHERE kaspi_order_no = ?", (no,), one=True):
            results.append(dict(no=no, status="skipped", note="already imported", items="", city=lines[0]["city"],
                                customer=lines[0]["customer_name"], total=0))
            continue
        first = lines[0]
        c = q(con, "SELECT customer_id FROM customers WHERE name = ? AND phone = ?",
              (first["customer_name"], first["phone"]), one=True)
        if c:
            cid = c["customer_id"]
        else:
            cid = con.execute("INSERT INTO customers (name, phone, city, first_order_date) VALUES (?, ?, ?, ?)",
                              (first["customer_name"], first["phone"], first["city"], first["ordered_at"][:10])).lastrowid
        parsed, problems = [], []
        for line in lines:
            p = q(con, "SELECT product_id, sku FROM products WHERE sku = ?", (line["sku"],), one=True)
            qty = int(line["qty"])
            if p is None:
                problems.append(f"unknown SKU {line['sku']}")
                continue
            if avail.get(p["product_id"], 0) < qty:
                problems.append(f"{p['sku']}: need {qty}, available {max(avail.get(p['product_id'], 0), 0)}")
            parsed.append((p, qty, float(line["unit_price"])))
        total = sum(qty * price for _, qty, price in parsed)
        status = "paid" if not problems else "needs_attention"
        placed = datetime.fromisoformat(first["ordered_at"])
        oid = con.execute("""INSERT INTO orders (kaspi_order_no, customer_id, channel, ordered_at, status,
                                                 delivery_fee, total_amount)
                             VALUES (?, ?, 'kaspi', ?, 'new', ?, ?)""",
                          (no, cid, first["ordered_at"], delivery_tariff(total, first["city"]), total)).lastrowid
        log_status(con, oid, None, "new", "kaspi", placed)
        # Kaspi takes the payment itself, so an order with stock is paid; one without goes to the manager
        set_status(con, oid, status, "kaspi" if status == "paid" else "system", placed)
        for p, qty, price in parsed:
            con.execute("INSERT INTO order_items (order_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?)",
                        (oid, p["product_id"], qty, price))
            if status == "paid":
                avail[p["product_id"]] -= qty
        results.append(dict(no=no, order_id=oid, status=status, customer=first["customer_name"], city=first["city"],
                            total=total, items=", ".join(f"{p['sku']} x{qty}" for p, qty, _ in parsed),
                            note="paid, stock reserved" if status == "paid" else "; ".join(problems)))
    con.commit()
    return results


def sample_import_text():
    return (ROOT / "data" / "incoming_kaspi_orders.csv").read_text(encoding="utf-8")


# ---------------------------------------------------------------- feature 2: pack queue
def queue(con):
    rows = q(con, """SELECT o.order_id, o.kaspi_order_no, o.channel, o.ordered_at, o.status, o.total_amount,
                            c.name AS customer, c.city
                     FROM orders o JOIN customers c USING (customer_id)
                     WHERE o.status IN ('paid', 'packing', 'needs_attention') ORDER BY o.ordered_at""")
    items = {}
    for it in q(con, """SELECT oi.order_id, p.sku, p.name, oi.qty, p.stock_qty FROM order_items oi
                        JOIN products p USING (product_id) JOIN orders o USING (order_id)
                        WHERE o.status IN ('paid', 'packing', 'needs_attention')"""):
        items.setdefault(it["order_id"], []).append(it)
    t = now()
    orders = []
    for r in rows:
        age = (t - datetime.fromisoformat(r["ordered_at"])).total_seconds() / 3600
        orders.append(dict(r, age=age, late=age >= LATE_AFTER_HOURS, items=items.get(r["order_id"], [])))
    return dict(paid=[o for o in orders if o["status"] == "paid"],
                packing=[o for o in orders if o["status"] == "packing"],
                attention=[o for o in orders if o["status"] == "needs_attention"],
                late_after=LATE_AFTER_HOURS)


def start_packing(con, oid):
    ok, msg = set_status(con, oid, "packing", "packer")
    con.commit()
    return ok, (f"Order {oid}: packing started." if ok else msg)


def pack(con, oid, scanned):
    """Confirm packing only if the scanned SKUs match the order. Returns (ok, message)."""
    o = q(con, "SELECT status, kaspi_order_no FROM orders WHERE order_id = ?", (oid,), one=True)
    if o is None or o["status"] not in RESERVED:
        return False, f"Order {oid} is not waiting to be packed."
    lines = q(con, """SELECT oi.product_id, p.sku, oi.qty FROM order_items oi JOIN products p USING (product_id)
                      WHERE oi.order_id = ?""", (oid,))
    need = Counter()
    for l in lines:
        need[l["sku"]] += l["qty"]
    got = Counter(scanned.replace(",", " ").upper().split())
    if got != need:
        return False, f"Scanned items do not match. Expected {dict(need)}, scanned {dict(got)}."
    t = now()
    if o["status"] == "paid":                 # scanned straight away: the packing step is logged too
        set_status(con, oid, "packing", "packer", t)
    alerts = []
    for l in lines:
        p = q(con, "SELECT name, stock_qty, reorder_point FROM products WHERE product_id = ?", (l["product_id"],), one=True)
        con.execute("""INSERT INTO stock_movements (product_id, order_id, movement_type, qty, moved_at)
                       VALUES (?, ?, 'OUT', ?, ?)""", (l["product_id"], oid, -l["qty"], ts(t)))
        con.execute("UPDATE products SET stock_qty = stock_qty - ? WHERE product_id = ?", (l["qty"], l["product_id"]))
        left = p["stock_qty"] - l["qty"]
        if p["stock_qty"] > p["reorder_point"] >= left and not q(
                con, "SELECT 1 FROM stock_alerts WHERE product_id = ? AND status <> 'resolved'", (l["product_id"],), one=True):
            con.execute("""INSERT INTO stock_alerts (product_id, created_at, stock_qty, reorder_point)
                           VALUES (?, ?, ?, ?)""", (l["product_id"], ts(t), left, p["reorder_point"]))
            alerts.append(f"{p['name']} ({left} left, reorder point {p['reorder_point']})")
    set_status(con, oid, "shipped", "packer", t)
    con.commit()
    msg = (f"Order {o['kaspi_order_no'] or oid} packed. Stock reduced; status 'shipped' "
           f"{'sent to Kaspi' if o['kaspi_order_no'] else 'recorded (own channel)'}.")
    if alerts:
        msg += " Low stock: " + "; ".join(alerts) + "."
    return True, msg


def mark_delivered(con, oid):
    ok, msg = set_status(con, oid, "delivered", "courier")
    con.commit()
    return ok, (f"Order {oid} delivered." if ok else msg)


def resolve(con, oid, action):
    if action == "cancel":
        ok, msg = set_status(con, oid, "cancelled_no_stock", "manager")
        con.commit()
        return ok, (f"Order {oid} cancelled and logged as 'no stock'." if ok else msg)
    if action == "retry":
        avail = available_stock(con)
        lines = q(con, "SELECT product_id, qty FROM order_items WHERE order_id = ?", (oid,))
        if all(avail.get(l["product_id"], 0) >= l["qty"] for l in lines):
            ok, msg = set_status(con, oid, "paid", "manager")
            con.commit()
            return ok, (f"Order {oid}: stock is now available and reserved." if ok else msg)
        return False, f"Order {oid}: still not enough stock."
    return False, "Unknown action."


# ---------------------------------------------------------------- feature 3: margin
def order_detail(con, oid):
    o = q(con, """SELECT o.*, c.name AS customer, c.city FROM orders o JOIN customers c USING (customer_id)
                  WHERE order_id = ?""", (oid,), one=True)
    if o is None:
        raise NotFound(f"Order {oid} not found")
    lines = q(con, """SELECT p.sku, p.name, p.purchase_cost, p.commission_pct, oi.qty, oi.unit_price
                      FROM order_items oi JOIN products p USING (product_id) WHERE oi.order_id = ?""", (oid,))
    rows, tot = [], Counter()
    kaspi = o["channel"] == "kaspi"
    for l in lines:
        rev = l["qty"] * l["unit_price"]
        goods = l["qty"] * l["purchase_cost"]
        comm = rev * l["commission_pct"] / 100 * (1 + VAT) if kaspi else 0
        deliv = o["delivery_fee"] * (1 + VAT if kaspi else 1) * rev / o["total_amount"] if o["total_amount"] else 0
        r = dict(l, revenue=rev, goods=goods, commission=comm, delivery=deliv, margin=rev - goods - comm - deliv)
        rows.append(r)
        for key in ("revenue", "goods", "commission", "delivery", "margin"):
            tot[key] += r[key]
    history = q(con, """SELECT old_status, new_status, changed_at, changed_by FROM order_status_history
                        WHERE order_id = ? ORDER BY changed_at, history_id""", (oid,))
    return dict(order=o, lines=rows, total=dict(tot), history=history,
                next=sorted(TRANSITIONS.get(o["status"], set())))


def orders_list(con, status="", limit=150):
    """Latest orders, newest first, with an optional status filter, and the count per status."""
    where, args = ("WHERE o.status = ?", (status,)) if status else ("", ())
    rows = q(con, f"""SELECT o.order_id, o.kaspi_order_no, o.channel, o.ordered_at, o.shipped_at, o.delivered_at,
                             o.status, o.total_amount, c.name AS customer, c.city,
                             (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.order_id) AS lines
                      FROM orders o JOIN customers c USING (customer_id) {where}
                      ORDER BY o.ordered_at DESC, o.order_id DESC LIMIT ?""", (*args, limit))
    counts = {r["status"]: r["n"] for r in q(con, "SELECT status, COUNT(*) AS n FROM orders GROUP BY status")}
    return dict(rows=rows, counts=counts)


def products(con, flag=""):
    res = reserved_units(con)
    sold = {r["product_id"]: r["u"] for r in q(con, """SELECT product_id, SUM(qty) AS u FROM v_item_margin
                                                       WHERE ordered_at >= '2026-09-01' GROUP BY product_id""")}
    rows = []
    for p in q(con, "SELECT * FROM products ORDER BY sku"):
        m, mp = unit_margin(p["sale_price"], p["purchase_cost"], p["commission_pct"])
        r = dict(p, unit_margin=m, unit_margin_pct=100 * mp, reserved=res.get(p["product_id"], 0),
                 sold_3m=sold.get(p["product_id"], 0), low=mp < 0.05)
        if flag == "low" and not r["low"]:
            continue
        if flag == "reorder" and p["stock_qty"] > p["reorder_point"]:
            continue
        rows.append(r)
    rows.sort(key=lambda r: r["unit_margin_pct"])
    return rows


def product_detail(con, sku, price=None):
    p = q(con, """SELECT p.*, s.name AS supplier, s.lead_time_days FROM products p
                  JOIN suppliers s USING (supplier_id) WHERE sku = ?""", (sku,), one=True)
    if p is None:
        raise NotFound(f"Product {sku} not found")
    new_price = price or p["sale_price"]
    cur = unit_margin(p["sale_price"], p["purchase_cost"], p["commission_pct"])
    alt = unit_margin(new_price, p["purchase_cost"], p["commission_pct"])
    hist = q(con, """SELECT strftime('%m', ordered_at) AS mo, SUM(qty) AS units, SUM(revenue) AS revenue,
                            SUM(revenue - goods_cost - commission_cost - delivery_cost) AS margin
                     FROM v_item_margin WHERE sku = ? GROUP BY mo ORDER BY mo""", (sku,))
    for h in hist:
        h["month"] = MONTHS[h.pop("mo")]
    # margin at every price from 70% to 160% of the current price: shows the delivery-tariff steps
    lo, hi = int(p["sale_price"] * 0.7 / 10) * 10, int(p["sale_price"] * 1.6 / 10) * 10
    step = max(10, int((hi - lo) / 120 / 10) * 10)
    curve = [dict(price=x, margin=round(unit_margin(x, p["purchase_cost"], p["commission_pct"])[0]))
             for x in range(lo, hi + 1, step)]
    return dict(product=p, price=new_price, break_even=break_even_price(p["purchase_cost"], p["commission_pct"]),
                current=dict(margin=cur[0], pct=100 * cur[1]), what_if=dict(margin=alt[0], pct=100 * alt[1]),
                history=hist, curve=curve, tariff=dict(old=delivery_tariff(p["sale_price"], "Other"),
                                                       new=delivery_tariff(new_price, "Other")))


# ---------------------------------------------------------------- feature 4: reorder with forecast
def load_forecast():
    """Units per day for each SKU over the next 4 weeks, from forecast.py (Part 4)."""
    out = {}
    if FORECAST.exists():
        with open(FORECAST, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                out[r["sku"]] = float(r["units_next_4_weeks"]) / 28
    return out


def reorder(con):
    fc = load_forecast()
    avg28 = {r["sku"]: r["u"] / 28 for r in q(con, """
        SELECT p.sku, SUM(oi.qty) AS u FROM order_items oi JOIN orders o USING (order_id)
        JOIN products p USING (product_id)
        WHERE o.status NOT IN ('cancelled_no_stock', 'cancelled_by_customer')
          AND o.ordered_at >= date((SELECT MAX(ordered_at) FROM orders), '-27 days')
        GROUP BY p.sku""")}
    on_order = {r["product_id"]: r["q"] for r in q(con, """
        SELECT poi.product_id, SUM(poi.qty) AS q FROM purchase_order_items poi JOIN purchase_orders po USING (po_id)
        WHERE po.status IN ('ordered', 'draft') GROUP BY poi.product_id""")}
    avail = available_stock(con)
    rows = []
    for p in q(con, """SELECT p.*, s.name AS supplier, s.lead_time_days FROM products p
                       JOIN suppliers s USING (supplier_id) ORDER BY s.name, p.sku"""):
        per_day = fc.get(p["sku"], avg28.get(p["sku"], 0.0))
        horizon = p["lead_time_days"] + 7                  # until the next weekly review plus delivery
        need = per_day * horizon * 1.25                     # 25% safety stock
        suggest = math.ceil(need - avail[p["product_id"]] - on_order.get(p["product_id"], 0))
        if suggest > 0 and per_day > 0:
            rows.append(dict(p, per_day=per_day, avg28=avg28.get(p["sku"], 0.0),
                             source="forecast" if p["sku"] in fc else "28-day average",
                             available=avail[p["product_id"]], on_order=on_order.get(p["product_id"], 0),
                             horizon=horizon, suggest=suggest))
    drafts = q(con, """SELECT po.po_id, po.created_at, po.expected_date, po.status, s.name AS supplier,
                              COUNT(*) AS lines, SUM(poi.qty * poi.unit_cost) AS value
                       FROM purchase_orders po JOIN suppliers s USING (supplier_id)
                       JOIN purchase_order_items poi USING (po_id)
                       WHERE po.status = 'draft' GROUP BY po.po_id ORDER BY po.po_id""")
    for d in drafts:  # the products in each draft, so the owner sees what he approves
        d["items"] = q(con, """SELECT p.sku, p.name, poi.qty, poi.unit_cost FROM purchase_order_items poi
                               JOIN products p USING (product_id) WHERE poi.po_id = ?
                               ORDER BY poi.qty * poi.unit_cost DESC""", (d["po_id"],))
    return dict(rows=rows, drafts=drafts, has_forecast=bool(fc))


def create_drafts(con, picked):
    """picked: {product_id: qty}. One draft purchase order per supplier."""
    picked = {int(k): int(v) for k, v in picked.items() if int(v) > 0}
    if not picked:
        return False, "No lines selected."
    by_sup = {}
    for pid, qty in picked.items():
        p = q(con, """SELECT p.product_id, p.supplier_id, p.purchase_cost, s.lead_time_days FROM products p
                      JOIN suppliers s USING (supplier_id) WHERE product_id = ?""", (pid,), one=True)
        if p:
            by_sup.setdefault((p["supplier_id"], p["lead_time_days"]), []).append((p, qty))
    t = now()
    for (sup, lead), lines in by_sup.items():
        po = con.execute("INSERT INTO purchase_orders (supplier_id, created_at, expected_date, status) VALUES (?, ?, ?, 'draft')",
                         (sup, ts(t), (t + timedelta(days=lead)).date().isoformat())).lastrowid
        for p, qty in lines:
            con.execute("INSERT INTO purchase_order_items (po_id, product_id, qty, unit_cost) VALUES (?, ?, ?, ?)",
                        (po, p["product_id"], qty, p["purchase_cost"]))
    con.commit()
    return True, f"{len(by_sup)} draft purchase order(s) created. The owner must approve them before they are sent."


def po_action(con, po_id, action):
    if action == "receive":
        return receive_po(con, po_id)
    status = {"approve": "ordered", "reject": "rejected"}.get(action)
    if not status:
        return False, "Unknown action."
    cur = con.execute("UPDATE purchase_orders SET status = ? WHERE po_id = ? AND status = 'draft'", (status, po_id))
    con.commit()
    if not cur.rowcount:
        return False, f"Purchase order {po_id} is not a draft."
    return True, f"Purchase order {po_id} {'approved and sent to the supplier' if status == 'ordered' else 'rejected'}."


def receive_po(con, po_id):
    """The supplier's delivery arrived: stock goes up by logged movements, alerts close."""
    po = q(con, "SELECT status FROM purchase_orders WHERE po_id = ?", (po_id,), one=True)
    if po is None or po["status"] != "ordered":
        return False, f"Purchase order {po_id} is not waiting for delivery."
    t = ts(now())
    lines = q(con, "SELECT product_id, qty FROM purchase_order_items WHERE po_id = ?", (po_id,))
    for l in lines:
        con.execute("""INSERT INTO stock_movements (product_id, order_id, movement_type, qty, moved_at)
                       VALUES (?, NULL, 'IN', ?, ?)""", (l["product_id"], l["qty"], t))
        con.execute("UPDATE products SET stock_qty = stock_qty + ? WHERE product_id = ?", (l["qty"], l["product_id"]))
    closed = con.execute("""UPDATE stock_alerts SET status = 'resolved', resolved_at = ?
                            WHERE status <> 'resolved' AND product_id IN (
                              SELECT product_id FROM products WHERE stock_qty > reorder_point
                                AND product_id IN (SELECT product_id FROM purchase_order_items WHERE po_id = ?))""",
                         (t, po_id)).rowcount
    con.execute("UPDATE purchase_orders SET status = 'received', received_at = ? WHERE po_id = ?", (t, po_id))
    con.commit()
    units = sum(l["qty"] for l in lines)
    return True, f"Purchase order {po_id} received: {units} units added to stock" + (
        f", {closed} low-stock alert(s) closed." if closed else ".")


# ---------------------------------------------------------------- low-stock alerts and suppliers
def alerts(con):
    rows = q(con, """SELECT a.alert_id, a.created_at, a.status, a.stock_qty AS stock_at_alert, a.reorder_point,
                            p.product_id, p.sku, p.name, p.stock_qty, s.supplier_id, s.name AS supplier,
                            s.lead_time_days
                     FROM stock_alerts a JOIN products p USING (product_id) JOIN suppliers s USING (supplier_id)
                     WHERE a.status <> 'resolved' ORDER BY a.created_at DESC, a.alert_id DESC""")
    below = q(con, "SELECT COUNT(*) AS n FROM products WHERE stock_qty <= reorder_point", one=True)["n"]
    return dict(rows=rows, below_reorder_point=below)


def alerts_seen(con):
    con.execute("UPDATE stock_alerts SET status = 'seen' WHERE status = 'open'")
    con.commit()
    return True, "Alerts marked as seen."


def suppliers(con):
    return q(con, """SELECT s.*,
                       (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.supplier_id) AS products,
                       (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.supplier_id
                               AND p.stock_qty <= p.reorder_point) AS low_stock,
                       (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id = s.supplier_id
                               AND po.status = 'ordered') AS open_pos,
                       (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id = s.supplier_id
                               AND po.status = 'draft') AS drafts,
                       (SELECT AVG(julianday(received_at) - julianday(date(created_at))) FROM purchase_orders po
                               WHERE po.supplier_id = s.supplier_id AND po.status = 'received') AS actual_lead_days,
                       (SELECT 100.0 * SUM(date(received_at) <= expected_date) / COUNT(*) FROM purchase_orders po
                               WHERE po.supplier_id = s.supplier_id AND po.status = 'received') AS on_time_pct
                     FROM suppliers s ORDER BY s.lead_time_days, s.name""")


def supplier_detail(con, sid):
    s = next((r for r in suppliers(con) if r["supplier_id"] == sid), None)
    if s is None:
        raise NotFound(f"Supplier {sid} not found")
    avail = available_stock(con)
    prods = q(con, """SELECT product_id, sku, name, category, stock_qty, reorder_point, purchase_cost
                      FROM products WHERE supplier_id = ? ORDER BY (stock_qty - reorder_point), sku""", (sid,))
    for p in prods:
        p["available"] = avail[p["product_id"]]
        p["low"] = p["stock_qty"] <= p["reorder_point"]
    pos = q(con, """SELECT po.po_id, po.created_at, po.expected_date, po.received_at, po.status,
                           COUNT(*) AS lines, SUM(poi.qty) AS units, SUM(poi.qty * poi.unit_cost) AS value
                    FROM purchase_orders po JOIN purchase_order_items poi USING (po_id)
                    WHERE po.supplier_id = ? GROUP BY po.po_id
                    ORDER BY CASE po.status WHEN 'ordered' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, po.po_id DESC
                    LIMIT 25""", (sid,))
    return dict(supplier=s, products=prods, purchase_orders=pos)


# ---------------------------------------------------------------- AI forecast results (Part 4)
def _read_csv(path):
    if not path.exists():
        return []
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def forecast(con):
    metrics = [dict(method=r["method"], wape_all=float(r["wape_all"]), wape_top50=float(r["wape_top50"]),
                    mae=float(r["mae"]), bias_pct=float(r["bias_pct"]))
               for r in _read_csv(RESULTS / "forecast_metrics.csv")]
    weeks = [dict(week=r["week_start"], actual=float(r["qty"]), naive=float(r["naive"]), ma4=float(r["ma4"]),
                  ml=float(r["ml"]), promo=r["promo"] == "True")
             for r in _read_csv(RESULTS / "forecast_test_weeks.csv")]
    nxt = {r["sku"]: float(r["units_next_4_weeks"]) for r in _read_csv(FORECAST)}
    names = {r["sku"]: r for r in q(con, "SELECT sku, name, category, stock_qty FROM products")}
    top = sorted(nxt.items(), key=lambda kv: -kv[1])[:10]
    top = [dict(sku=s, units=u, name=names.get(s, {}).get("name"), stock=names.get(s, {}).get("stock_qty"))
           for s, u in top]
    return dict(metrics=metrics, weeks=weeks, next_total=round(sum(nxt.values())), top=top)


# ---------------------------------------------------------------- SQL business questions (Part 3)
def sql_questions(con):
    text = (ROOT / "queries.sql").read_text(encoding="utf-8")
    out = []
    for block in re.split(r"(?m)^-- name: ", text)[1:]:
        name, rest = block.split("\n", 1)
        question = re.search(r"(?m)^-- question: (.*)$", rest).group(1).strip()
        sql = "\n".join(l for l in rest.splitlines() if not l.startswith("--")).strip()
        cur = con.execute(sql)
        cols = [d[0] for d in cur.description]
        out.append(dict(name=name.strip(), question=question, sql=sql, columns=cols,
                        rows=[list(r) for r in cur.fetchall()]))
    return out
