"""Generate the synthetic dataset for the prototype.

The data imitates six months (1 June to 30 November 2026) of a small Kaspi shop that
still works the AS-IS way: stock is checked by hand, reordering is done from memory, so
some orders are cancelled because the item is missing. Everything is random but seeded,
so every run gives the same data.

Output: shop.db (SQLite) and one CSV per table in data/.
Assumptions are listed in README.md.
"""
import csv
import math
import random
import sqlite3
from datetime import date, datetime, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).parent
DATA = ROOT / "data"
DB = ROOT / "shop.db"
SEED = 42
START, END = date(2026, 6, 1), date(2026, 11, 30)

rng = np.random.default_rng(SEED)
rnd = random.Random(SEED)

# ---------------------------------------------------------------- reference data
SUPPLIERS = [
    ("Almaty Posuda Trade", "Almaty", 3),
    ("Steppe Home Wholesale", "Almaty", 4),
    ("Urumqi Kitchen Export", "Urumqi", 14),
    ("Yiwu Household Goods", "Yiwu", 21),
    ("Shymkent Textile", "Shymkent", 6),
    ("Astana Clean Supply", "Astana", 5),
    ("Novosibirsk Glassware", "Novosibirsk", 10),
    ("Karaganda Metal Works", "Karaganda", 7),
    # second suppliers: each one takes part of the products of a main supplier above,
    # with the same delivery time, so the stock and sales figures do not change
    ("Alatau Kitchenware", "Almaty", 3),
    ("Medeu Home Wholesale", "Almaty", 4),
    ("Kaskelen Plastics", "Kaskelen", 4),
    ("Khorgos Trade House", "Khorgos", 14),
    ("Kashgar Kitchen Export", "Kashgar", 14),
    ("Guangzhou Homeware", "Guangzhou", 21),
    ("Ningbo Kitchen Supply", "Ningbo", 21),
    ("Shenzhen Home Products", "Shenzhen", 21),
    ("Turkestan Cotton", "Turkestan", 6),
    ("Kokshetau Clean Line", "Kokshetau", 5),
    ("Omsk Glass Factory", "Omsk", 10),
    ("Temirtau Steel Goods", "Temirtau", 7),
]
# second supplier id -> main supplier id
MAIN_SUPPLIER = {9: 1, 10: 2, 11: 2, 12: 3, 13: 3, 14: 4, 15: 4, 16: 4, 17: 5, 18: 6, 19: 7, 20: 8}
assert all(SUPPLIERS[s - 1][2] == SUPPLIERS[m - 1][2] for s, m in MAIN_SUPPLIER.items())

# category: (commission % without VAT (assumed), seasonal profile, items)
# item: (base name, price range in tenge, preferred suppliers)
CATALOGUE = {
    "Cookware": (10.0, "flat", [
        ("Frying pan", (6000, 18000), [0, 2, 7]), ("Saucepan", (5000, 15000), [0, 2, 7]),
        ("Kazan, cast iron", (12000, 35000), [7, 0]), ("Wok", (8000, 20000), [2, 3]),
        ("Baking tray", (3000, 8000), [2, 3]), ("Grill pan", (9000, 22000), [2, 7]),
        ("Pressure cooker", (18000, 40000), [2, 3]),
    ]),
    "Storage": (10.0, "canning", [
        ("Canning jars, set of 6", (3500, 7000), [6, 1]), ("Glass food container set", (5000, 12000), [6, 3]),
        ("Plastic container set", (2500, 6000), [3, 1]), ("Spice rack", (4000, 9000), [3, 1]),
        ("Drawer organiser", (2500, 6500), [3, 1]), ("Vacuum storage bags", (3000, 7000), [3]),
        ("Bread box", (5000, 11000), [1, 3]),
    ]),
    "Kitchen tools": (10.0, "flat", [
        ("Knife set", (7000, 25000), [2, 3]), ("Cutting board, bamboo", (2500, 7000), [1, 3]),
        ("Grater, 4-sided", (1500, 4000), [3, 1]), ("Kitchen scale", (4000, 9000), [3]),
        ("Silicone spatula set", (2000, 5000), [3]), ("Garlic press", (1500, 4000), [3, 1]),
        ("Can opener", (1500, 3500), [3, 1]),
    ]),
    "Tableware": (10.0, "gifts", [
        ("Piala set of 6", (4000, 12000), [6, 0]), ("Tea set", (9000, 26000), [6, 0]),
        ("Plate set, 12 pcs", (8000, 22000), [6, 0]), ("Glass set of 6", (3500, 9000), [6]),
        ("Cutlery set, 24 pcs", (7000, 20000), [7, 2]), ("Serving tray", (4000, 12000), [0, 1]),
    ]),
    "Cleaning": (8.0, "flat", [
        ("Microfibre cloths, 10 pcs", (1500, 3500), [5]), ("Dish rack", (4000, 10000), [5, 3]),
        ("Mop with bucket", (7000, 16000), [5]), ("Sponges, 20 pcs", (1500, 3000), [5]),
    ]),
    "Textiles": (12.0, "gifts", [
        ("Kitchen towels, 4 pcs", (2500, 6000), [4]), ("Apron", (2500, 6000), [4]),
        ("Tablecloth 150x220", (5000, 14000), [4]), ("Oven mitts, pair", (2000, 4500), [4]),
    ]),
}
VARIANTS = ["", " black", " white", " grey", " beige", " red", " green", " model A", " model B",
            " model C", " premium", " compact", " large", " small", " classic"]
CATEGORY_CODE = {"Cookware": "CK", "Storage": "ST", "Kitchen tools": "KT",
                 "Tableware": "TW", "Cleaning": "CL", "Textiles": "TX"}

CITIES = [("Almaty", 0.60), ("Astana", 0.15), ("Shymkent", 0.07), ("Karaganda", 0.05),
          ("Aktobe", 0.03), ("Pavlodar", 0.03), ("Ust-Kamenogorsk", 0.03), ("Taraz", 0.02),
          ("Atyrau", 0.02)]
FIRST = ["Aigerim", "Dana", "Aruzhan", "Madina", "Saule", "Gulnara", "Asel", "Zhanna", "Elena",
         "Olga", "Aliya", "Dinara", "Kamila", "Ainur", "Marat", "Arman", "Yerlan", "Daniyar",
         "Nurlan", "Timur", "Sergey", "Askar", "Azamat", "Bekzat", "Irina", "Natalya", "Zarina"]
LAST_INITIAL = list("ABDEGIKMNOSTUZ")

OWN_COURIER = 1500     # own courier for Instagram / WhatsApp orders, tenge per order
PROMO_WEEKS = [(date(2026, 8, 17), date(2026, 8, 23)), (date(2026, 11, 23), date(2026, 11, 29))]
WEEKDAY = [1.05, 1.0, 1.0, 1.0, 1.05, 0.95, 0.85]


def is_promo(d):
    return any(a <= d <= b for a, b in PROMO_WEEKS)


def season(profile, d):
    if profile == "canning" and (d.month == 8 or (d.month == 9 and d.day <= 15)):
        return 1.7
    if profile == "gifts" and d.month == 11:
        return 1.35
    return 1.0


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


def ts(dt):
    return dt.strftime("%Y-%m-%d %H:%M")


# ---------------------------------------------------------------- products
products = []
pid = 0
for cat, (comm, profile, items) in CATALOGUE.items():
    n_per_item = {"Cookware": 10, "Storage": 9, "Kitchen tools": 8, "Tableware": 9,
                  "Cleaning": 8, "Textiles": 7}[cat]
    for base, (lo, hi), sups in items:
        variants = rnd.sample(VARIANTS, n_per_item)
        for v in variants:
            pid += 1
            price = round(rnd.uniform(lo, hi) / 100) * 100 - 10   # prices like 7 990
            cost_ratio = rnd.uniform(0.46, 0.80)
            products.append(dict(
                product_id=pid, sku=f"HG-{CATEGORY_CODE[cat]}-{pid:04d}", name=(base + v).strip(),
                category=cat, supplier_id=rnd.choice(sups) + 1,
                purchase_cost=round(price * cost_ratio / 10) * 10, sale_price=price,
                commission_pct=comm, profile=profile))
products = products[:300]
for p in products:
    p["product_id"] = products.index(p) + 1
    p["sku"] = f"HG-{CATEGORY_CODE[p['category']]}-{p['product_id']:04d}"

# share the products of each main supplier with its second suppliers, in turn (no random numbers)
for main in range(1, 9):
    group = [main] + [s for s, m in MAIN_SUPPLIER.items() if m == main]
    for j, p in enumerate(x for x in products if x["supplier_id"] == main):
        p["supplier_id"] = group[j % len(group)]


def by_main_supplier(p):
    return MAIN_SUPPLIER.get(p["supplier_id"], p["supplier_id"])


def split_by_supplier(lines):
    """Lines of one main supplier -> one list per real supplier, in the order of the lines."""
    out = {}
    for line in lines:
        out.setdefault(line[0]["supplier_id"], []).append(line)
    return out.items()

# popularity: Zipf-like weights, cheaper items sell a little more often
ranks = rng.permutation(len(products)) + 1
for p, r in zip(products, ranks):
    p["weight"] = 1.0 / (r + 4) ** 0.9
wsum = sum(p["weight"] for p in products)
LINES_PER_ORDER = 1.49 * 1.18          # mean lines x mean qty
BASE_ORDERS = 24.5
for p in products:
    p["base_rate"] = BASE_ORDERS * LINES_PER_ORDER * p["weight"] / wsum   # units per day
    lead = SUPPLIERS[p["supplier_id"] - 1][2]
    p["reorder_point"] = max(2, math.ceil(p["base_rate"] * (lead + 11)))
    p["stock"] = max(3, int(p["base_rate"] * 30 * rnd.uniform(0.7, 1.3)) + 2)

# ---------------------------------------------------------------- simulation
customers, orders, items, moves, pos, po_items = [], [], [], [], [], []
on_order = {p["product_id"]: 0 for p in products}
arrivals = {}            # date -> list of (po_id, product_id, qty)
prod_by_id = {p["product_id"]: p for p in products}

opening = datetime.combine(START, datetime.min.time())
for p in products:
    moves.append(dict(product_id=p["product_id"], order_id=None, movement_type="ADJ",
                      qty=p["stock"], moved_at=ts(opening)))

kaspi_no = 541_200_000
d = START
day_index = 0
total_days = (END - START).days + 1
while d <= END:
    # receipts arriving today
    for po_id, prod_id, qty in arrivals.pop(d, []):
        prod_by_id[prod_id]["stock"] += qty
        on_order[prod_id] -= qty
        moves.append(dict(product_id=prod_id, order_id=None, movement_type="IN", qty=qty,
                          moved_at=ts(datetime.combine(d, datetime.min.time()) + timedelta(hours=9))))
        pos[po_id - 1]["status"] = "received"
        pos[po_id - 1]["received_at"] = ts(datetime.combine(d, datetime.min.time()) + timedelta(hours=9))

    # weekly reorder check "from memory" on Mondays: some low items are noticed, some are not
    if d.weekday() == 0:
        by_supplier = {}
        for p in products:
            if p["stock"] + on_order[p["product_id"]] <= p["reorder_point"] and rnd.random() < 0.9:
                qty = max(3, int(p["base_rate"] * 35 * rnd.uniform(0.8, 1.2)))
                by_supplier.setdefault(by_main_supplier(p), []).append((p, qty))
        for main_id, main_lines in by_supplier.items():
            lead = SUPPLIERS[main_id - 1][2]
            arrive = d + timedelta(days=lead + rnd.randint(0, 3))
            for sup_id, lines in split_by_supplier(main_lines):
                po_id = len(pos) + 1
                pos.append(dict(po_id=po_id, supplier_id=sup_id, created_at=ts(datetime.combine(d, datetime.min.time()) + timedelta(hours=11)),
                                expected_date=(d + timedelta(days=lead)).isoformat(), received_at=None,
                                status="ordered"))
                for p, qty in lines:
                    po_items.append(dict(po_id=po_id, product_id=p["product_id"], qty=qty, unit_cost=p["purchase_cost"]))
                    on_order[p["product_id"]] += qty
                    arrivals.setdefault(arrive, []).append((po_id, p["product_id"], qty))

    trend = 1 + 0.12 * day_index / total_days
    lam = BASE_ORDERS * trend * WEEKDAY[d.weekday()] * (1.6 if is_promo(d) else 1.0)
    n_orders = rng.poisson(lam)
    times = sorted(rng.uniform(8, 23.5, n_orders))
    weights = np.array([p["weight"] * season(p["profile"], d) for p in products])
    weights = weights / weights.sum()

    for t in times:
        ordered_at = datetime.combine(d, datetime.min.time()) + timedelta(hours=float(t))
        # customer: about a quarter of orders come from returning customers
        if len(customers) > 50 and rnd.random() < 0.27:
            cust = rnd.choice(customers)
        else:
            city = rnd.choices([c for c, _ in CITIES], [w for _, w in CITIES])[0]
            cust = dict(customer_id=len(customers) + 1,
                        name=f"{rnd.choice(FIRST)} {rnd.choice(LAST_INITIAL)}.",
                        phone=f"+7 *** *** {rnd.randint(10, 99)} {rnd.randint(10, 99)}",
                        city=city, first_order_date=d.isoformat())
            customers.append(cust)
        channel = rnd.choices(["kaspi", "instagram", "whatsapp"], [0.90, 0.06, 0.04])[0]

        n_lines = rnd.choices([1, 2, 3], [0.62, 0.27, 0.11])[0]
        chosen = rng.choice(len(products), size=n_lines, replace=False, p=weights)
        lines = []
        for idx in chosen:
            p = products[int(idx)]
            qty = rnd.choices([1, 2, 3], [0.85, 0.12, 0.03])[0]
            price = p["sale_price"]
            if is_promo(d) and channel == "kaspi":
                price = round(price * 0.9 / 10) * 10
            lines.append((p, qty, price))
        total = sum(q * pr for _, q, pr in lines)

        order_id = len(orders) + 1
        o = dict(order_id=order_id, kaspi_order_no=None, customer_id=cust["customer_id"],
                 channel=channel, ordered_at=ts(ordered_at), shipped_at=None, status=None,
                 delivery_fee=delivery_tariff(total, cust["city"]) if channel == "kaspi" else OWN_COURIER,
                 total_amount=total)
        if channel == "kaspi":
            kaspi_no += rnd.randint(1, 40)
            o["kaspi_order_no"] = str(kaspi_no)
        for p, qty, price in lines:
            items.append(dict(order_id=order_id, product_id=p["product_id"], qty=qty, unit_price=price))

        pending = d == END and ordered_at.hour >= 10
        if any(p["stock"] < qty for p, qty, _ in lines):
            o["status"] = "cancelled_no_stock"
        elif not pending and rnd.random() < 0.02:
            o["status"] = "cancelled_by_customer"
        elif pending:
            o["status"] = "paid"           # paid, waiting in the pack queue on the last day
        else:
            if ordered_at.hour < 15:
                shipped = ordered_at + timedelta(hours=rnd.uniform(1.5, 5.5))
            else:
                shipped = datetime.combine(d + timedelta(days=1), datetime.min.time()) + timedelta(hours=rnd.uniform(10, 14))
            o["shipped_at"] = ts(shipped)
            o["status"] = "delivered"
            for p, qty, _ in lines:
                p["stock"] -= qty
                moves.append(dict(product_id=p["product_id"], order_id=order_id, movement_type="OUT",
                                  qty=-qty, moved_at=ts(shipped)))
            if rnd.random() < 0.015:
                back = shipped + timedelta(days=rnd.randint(5, 12))
                if back.date() <= END:
                    o["status"] = "returned"
                    o["returned_at"] = back
                    for p, qty, _ in lines:
                        p["stock"] += qty
                        moves.append(dict(product_id=p["product_id"], order_id=order_id, movement_type="RETURN",
                                          qty=qty, moved_at=ts(back)))
        orders.append(o)
    d += timedelta(days=1)
    day_index += 1

# a stock count at the end finds a few differences (lost or damaged items)
count_day = datetime.combine(END, datetime.min.time()) + timedelta(hours=21)
for p in rnd.sample(products, 12):
    diff = -rnd.randint(1, 2)
    if p["stock"] + diff >= 0:
        p["stock"] += diff
        moves.append(dict(product_id=p["product_id"], order_id=None, movement_type="ADJ", qty=diff,
                          moved_at=ts(count_day)))

# ---------------------------------------------------------------- December: the system is in use
# From 1 December the shop works with this system, so orders keep coming up to the moment the data
# is generated (the computer's clock). Separate random generators keep June-November exactly as above.
# Differences from the AS-IS months: the web shop is a fourth channel, and the reorder check on
# Mondays follows the system's list, so nothing low is forgotten.
live_rnd = random.Random(SEED + 11)
live_rng = np.random.default_rng(SEED + 11)
NOW = datetime.now().replace(second=0, microsecond=0)


def ship_time(ordered_at, r):
    if ordered_at.hour < 15:
        return ordered_at + timedelta(hours=r.uniform(1.5, 5.5))
    return datetime.combine(ordered_at.date() + timedelta(days=1), datetime.min.time()) + timedelta(hours=r.uniform(10, 14))


def ship(o, lines, shipped):
    o["shipped_at"], o["status"] = ts(shipped), "delivered"     # history below decides delivered or shipped
    for p, qty in lines:
        p["stock"] -= qty
        moves.append(dict(product_id=p["product_id"], order_id=o["order_id"], movement_type="OUT",
                          qty=-qty, moved_at=ts(shipped)))


# orders paid on 30 November leave on 1 December
lines_of = {}
for it in items:
    lines_of.setdefault(it["order_id"], []).append((prod_by_id[it["product_id"]], it["qty"]))
for o in orders:
    if o["status"] == "paid" and all(p["stock"] >= q for p, q in lines_of[o["order_id"]]):
        ship(o, lines_of[o["order_id"]], datetime.combine(END + timedelta(days=1), datetime.min.time())
             + timedelta(hours=live_rnd.uniform(10, 13)))

held = {}                                       # units held by paid orders that have not left yet
d = END + timedelta(days=1)
while d <= NOW.date():
    for po_id, prod_id, qty in arrivals.pop(d, []):
        prod_by_id[prod_id]["stock"] += qty
        on_order[prod_id] -= qty
        moves.append(dict(product_id=prod_id, order_id=None, movement_type="IN", qty=qty,
                          moved_at=ts(datetime.combine(d, datetime.min.time()) + timedelta(hours=9))))
        pos[po_id - 1]["status"] = "received"
        pos[po_id - 1]["received_at"] = ts(datetime.combine(d, datetime.min.time()) + timedelta(hours=9))
    if d.weekday() == 0 or d == END + timedelta(days=1):   # go-live day and Mondays: every low item is ordered
        by_supplier = {}
        for p in products:
            if p["stock"] + on_order[p["product_id"]] <= p["reorder_point"]:
                lead = SUPPLIERS[p["supplier_id"] - 1][2]
                qty = max(3, math.ceil(p["base_rate"] * (lead + 7) * 1.25 - p["stock"] - on_order[p["product_id"]]))
                by_supplier.setdefault(by_main_supplier(p), []).append((p, qty))
        for main_id, main_lines in by_supplier.items():
            lead = SUPPLIERS[main_id - 1][2]
            # one random delay per line, in the order of the lines
            main_lines = [(p, qty, d + timedelta(days=lead + live_rnd.randint(0, 1))) for p, qty in main_lines]
            for sup_id, lines in split_by_supplier(main_lines):
                po_id = len(pos) + 1
                pos.append(dict(po_id=po_id, supplier_id=sup_id, created_at=ts(datetime.combine(d, datetime.min.time()) + timedelta(hours=11)),
                                expected_date=(d + timedelta(days=lead)).isoformat(), received_at=None, status="ordered"))
                for p, qty, arrive in lines:
                    po_items.append(dict(po_id=po_id, product_id=p["product_id"], qty=qty, unit_cost=p["purchase_cost"]))
                    on_order[p["product_id"]] += qty
                    arrivals.setdefault(arrive, []).append((po_id, p["product_id"], qty))

    trend = 1 + 0.12 * day_index / total_days
    n_orders = live_rng.poisson(BASE_ORDERS * trend * WEEKDAY[d.weekday()])
    times = sorted(live_rng.uniform(8, 23.5, n_orders))
    weights = np.array([p["weight"] * season(p["profile"], d) for p in products])
    weights = weights / weights.sum()
    for t in times:
        ordered_at = datetime.combine(d, datetime.min.time()) + timedelta(hours=float(t))
        if ordered_at > NOW:
            break
        if live_rnd.random() < 0.27:
            cust = live_rnd.choice(customers)
        else:
            city = live_rnd.choices([c for c, _ in CITIES], [w for _, w in CITIES])[0]
            cust = dict(customer_id=len(customers) + 1, name=f"{live_rnd.choice(FIRST)} {live_rnd.choice(LAST_INITIAL)}.",
                        phone=f"+7 *** *** {live_rnd.randint(10, 99)} {live_rnd.randint(10, 99)}",
                        city=city, first_order_date=d.isoformat())
            customers.append(cust)
        channel = live_rnd.choices(["kaspi", "instagram", "whatsapp", "web"], [0.85, 0.05, 0.03, 0.07])[0]
        chosen = live_rng.choice(len(products), size=live_rnd.choices([1, 2, 3], [0.62, 0.27, 0.11])[0],
                                 replace=False, p=weights)
        lines = [(products[int(i)], live_rnd.choices([1, 2, 3], [0.85, 0.12, 0.03])[0]) for i in chosen]
        total = sum(q * p["sale_price"] for p, q in lines)
        o = dict(order_id=len(orders) + 1, kaspi_order_no=None, customer_id=cust["customer_id"], channel=channel,
                 ordered_at=ts(ordered_at), shipped_at=None, status="paid",
                 delivery_fee=delivery_tariff(total, cust["city"]) if channel == "kaspi" else OWN_COURIER,
                 total_amount=total)
        if channel == "kaspi":
            kaspi_no += live_rnd.randint(1, 40)
            o["kaspi_order_no"] = str(kaspi_no)
        for p, qty in lines:
            items.append(dict(order_id=o["order_id"], product_id=p["product_id"], qty=qty, unit_price=p["sale_price"]))
        shipped = ship_time(ordered_at, live_rnd)
        if any(p["stock"] - held.get(p["product_id"], 0) < qty for p, qty in lines):
            o["status"] = "cancelled_no_stock"
        elif live_rnd.random() < 0.02:
            o["status"] = "cancelled_by_customer"
        elif shipped <= NOW:
            ship(o, lines, shipped)
        else:                                  # not shipped yet: 'paid', waiting in the pack queue
            for p, qty in lines:
                held[p["product_id"]] = held.get(p["product_id"], 0) + qty
        orders.append(o)
    d += timedelta(days=1)
    day_index += 1

# ---------------------------------------------------------------- status history
# Every order gets its steps new -> paid -> packing -> shipped -> delivered with who and when.
# A separate random generator is used, so the orders above stay exactly the same.
hist_rnd = random.Random(SEED + 7)
history = []
for o in orders:
    t0 = datetime.fromisoformat(o["ordered_at"])
    kaspi = o["channel"] == "kaspi"
    by = "kaspi" if kaspi else "customer" if o["channel"] == "web" else "manager"
    steps = [(None, "new", t0, by)]
    o["delivered_at"] = None
    if o["status"] == "cancelled_no_stock":
        steps.append(("new", "cancelled_no_stock", t0 + timedelta(minutes=1), "system"))
    else:
        paid_t = t0 if kaspi else min(NOW, t0 + timedelta(minutes=hist_rnd.randint(10, 90)))
        steps.append(("new", "paid", paid_t, by))
        if o["status"] == "cancelled_by_customer":
            steps.append(("paid", "cancelled_by_customer", paid_t + timedelta(hours=hist_rnd.uniform(0.5, 3)), "customer"))
        elif o["shipped_at"]:
            shipped = datetime.fromisoformat(o["shipped_at"])
            packing = max(paid_t, shipped - timedelta(minutes=hist_rnd.randint(8, 40)))
            steps += [("paid", "packing", packing, "packer"), ("packing", "shipped", shipped, "packer")]
            delivered = shipped + timedelta(hours=hist_rnd.uniform(16, 24))   # courier confirms within a day (core.DELIVERY_HOURS)
            if o["status"] == "returned" or delivered <= NOW:
                o["delivered_at"] = ts(delivered)
                steps.append(("shipped", "delivered", delivered, "courier"))
                if o["status"] == "returned":
                    steps.append(("delivered", "returned", o.pop("returned_at"), "manager"))
            else:
                o["status"] = "shipped"            # still on the way now
    for old, new, t, by in steps:
        history.append(dict(order_id=o["order_id"], old_status=old, new_status=new, changed_at=ts(t), changed_by=by))

# ---------------------------------------------------------------- write out
DATA.mkdir(exist_ok=True)
if DB.exists():
    DB.unlink()
con = sqlite3.connect(DB)
con.executescript((ROOT / "schema.sql").read_text(encoding="utf-8"))

tables = {
    "suppliers": ([dict(supplier_id=i + 1, name=n, phone=f"+7 727 *** {10 + i:02d} {20 + i:02d}", city=c, lead_time_days=l)
                   for i, (n, c, l) in enumerate(SUPPLIERS)],
                  ["supplier_id", "name", "phone", "city", "lead_time_days"]),
    "customers": (customers, ["customer_id", "name", "phone", "city", "first_order_date"]),
    "products": ([dict(p, stock_qty=p["stock"]) for p in products],
                 ["product_id", "sku", "name", "category", "supplier_id", "purchase_cost", "sale_price",
                  "commission_pct", "stock_qty", "reorder_point"]),
    "orders": (orders, ["order_id", "kaspi_order_no", "customer_id", "channel", "ordered_at", "shipped_at",
                        "delivered_at", "status", "delivery_fee", "total_amount"]),
    "order_status_history": ([dict(h, history_id=i + 1) for i, h in enumerate(history)],
                             ["history_id", "order_id", "old_status", "new_status", "changed_at", "changed_by"]),
    "order_items": ([dict(it, item_id=i + 1) for i, it in enumerate(items)],
                    ["item_id", "order_id", "product_id", "qty", "unit_price"]),
    "stock_movements": ([dict(m, movement_id=i + 1) for i, m in enumerate(moves)],
                        ["movement_id", "product_id", "order_id", "movement_type", "qty", "moved_at"]),
    "purchase_orders": (pos, ["po_id", "supplier_id", "created_at", "expected_date", "received_at", "status"]),
    "purchase_order_items": ([dict(x, po_item_id=i + 1) for i, x in enumerate(po_items)],
                             ["po_item_id", "po_id", "product_id", "qty", "unit_cost"]),
}
for name, (rows, cols) in tables.items():
    con.executemany(f"INSERT INTO {name} ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})",
                    [[r[c] for c in cols] for r in rows])
    with open(DATA / f"{name}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(cols)
        w.writerows([[r[c] for c in cols] for r in rows])
con.commit()

# check: stock on hand equals the sum of movements for every product
bad = con.execute("""SELECT COUNT(*) FROM products p
                     WHERE p.stock_qty <> (SELECT SUM(qty) FROM stock_movements m WHERE m.product_id = p.product_id)""").fetchone()[0]
assert bad == 0, f"{bad} products where stock does not match movements"

# demo logins for the three roles (customer, staff, manager); no random numbers are drawn here
import auth  # noqa: E402
con.row_factory = sqlite3.Row
auth.seed_users(con)
con.row_factory = None
# seed_users renames the demo customer: write customers.csv again so the CSV matches the database
cols = tables["customers"][1]
with open(DATA / "customers.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(cols)
    w.writerows(con.execute(f"SELECT {','.join(cols)} FROM customers ORDER BY customer_id"))

# ---------------------------------------------------------------- incoming orders for the live demo
# A Kaspi export with today's newest orders (the last 4 hours), imported through the prototype.
low = sorted(products, key=lambda p: p["stock"])[:3]
popular = sorted(products, key=lambda p: -p["weight"])[:15]
demo_rows = []
no = kaspi_no + 1000
for i in range(14):
    no += rnd.randint(3, 30)
    t = NOW - timedelta(hours=4) + timedelta(minutes=17 * i + rnd.randint(0, 10))
    p = low[i % 3] if i in (3, 8, 11) else popular[i]
    qty = 2 if i in (3, 8) else 1
    city = rnd.choices([c for c, _ in CITIES], [w for _, w in CITIES])[0]
    demo_rows.append([str(no), ts(t), f"{rnd.choice(FIRST)} {rnd.choice(LAST_INITIAL)}.",
                      f"+7 *** *** {rnd.randint(10, 99)} {rnd.randint(10, 99)}", city, p["sku"], qty, p["sale_price"]])
with open(DATA / "incoming_kaspi_orders.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["kaspi_order_no", "ordered_at", "customer_name", "phone", "city", "sku", "qty", "unit_price"])
    w.writerows(demo_rows)

# ---------------------------------------------------------------- summary
c = con.execute
print("rows:", {n: c(f"SELECT COUNT(*) FROM {n}").fetchone()[0] for n in tables})
print("status:", c("SELECT status, COUNT(*) FROM orders GROUP BY status").fetchall())
AS_IS = "ordered_at < '2026-12-01'"             # the report period: 1 June to 30 November (AS-IS)
n_all = c(f"SELECT COUNT(*) FROM orders WHERE {AS_IS}").fetchone()[0]
n_ns = c(f"SELECT COUNT(*) FROM orders WHERE status='cancelled_no_stock' AND {AS_IS}").fetchone()[0]
print(f"no-stock cancellations, Jun-Nov: {n_ns / n_all:.1%}")
print("avg order value, Jun-Nov:", round(c(f"SELECT AVG(total_amount) FROM orders WHERE {AS_IS}").fetchone()[0]))
print("orders per day, Jun-Nov:", round(n_all / total_days, 1))
m = c("SELECT SUM(revenue), SUM(revenue-goods_cost-commission_cost-delivery_cost) FROM v_item_margin "
      "WHERE shipped_at < '2026-12-01'").fetchone()
print(f"shipped + delivered revenue, Jun-Nov {m[0]:,.0f}  margin {m[1]:,.0f}  ({m[1] / m[0]:.1%})")
dec = c(f"SELECT COUNT(*), SUM(status='cancelled_no_stock'), SUM(status IN ('paid','packing')) FROM orders WHERE NOT {AS_IS}").fetchone()
print(f"from 1 Dec to {ts(NOW)}: {dec[0]} orders, {dec[1]} lost to stock-outs, {dec[2]} waiting to be packed")
con.close()
