"""Parts 2 and 3: sign-in and roles, an order from the web shop, CRM groups and the promotion,
"Bought together" recommendations.

Runs on a temporary copy of shop.db, so the demo database is never changed.
Run:  python -m pytest -q
"""
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import core  # noqa: E402

PASSWORDS = {"customer": "123456", "staff": "123456", "manager": "123456"}


@pytest.fixture()
def app(tmp_path, monkeypatch):
    db = tmp_path / "shop.db"
    shutil.copy(ROOT / "shop.db", db)
    monkeypatch.setattr(core, "DB", db)
    import main
    return main.app


def login(app, role):
    from fastapi.testclient import TestClient
    c = TestClient(app)
    r = c.post("/api/auth/login", json={"username": role, "password": PASSWORDS[role]})
    assert r.status_code == 200, r.text
    return c


def available(sku):
    con = core.connect()
    pid = core.q(con, "SELECT product_id FROM products WHERE sku = ?", (sku,), one=True)["product_id"]
    a = core.available_stock(con)[pid]
    con.close()
    return a


def in_stock_sku(client, n=2):
    rows = client.get("/api/shop/products").json()["rows"]
    return next(r for r in rows if r["available"] >= n + 3)


# ---------------------------------------------------------------- sign-in and roles
def test_login_checks_password_and_stores_only_a_hash(app):
    from fastapi.testclient import TestClient
    c = TestClient(app)
    assert c.post("/api/auth/login", json={"username": "manager", "password": "wrong"}).status_code == 401
    assert c.get("/api/auth/me").status_code == 401
    assert c.post("/api/auth/login", json={"username": "manager", "password": "123456"}).status_code == 200
    assert c.get("/api/auth/me").json()["role"] == "manager"
    c.post("/api/auth/logout")
    assert c.get("/api/auth/me").status_code == 401

    con = core.connect()
    for u in core.q(con, "SELECT username, password_hash FROM users"):
        assert u["password_hash"] != PASSWORDS[u["username"]]
        assert u["password_hash"].startswith("pbkdf2-sha256$")
    con.close()


def test_forged_cookie_is_rejected(app):
    from fastapi.testclient import TestClient
    c = TestClient(app, cookies={"session": "3.not-a-signature"})
    assert c.get("/api/dashboard").status_code == 401


def test_each_role_sees_only_its_part_of_the_api(app):
    from fastapi.testclient import TestClient
    assert TestClient(app).get("/api/queue").status_code == 401

    customer = login(app, "customer")
    assert customer.get("/api/shop/products").status_code == 200
    for path in ("/api/queue", "/api/dashboard", "/api/crm/summary", "/api/products", "/api/sql"):
        assert customer.get(path).status_code == 403, path
    assert customer.post("/api/reset").status_code == 403

    staff = login(app, "staff")
    for path in ("/api/queue", "/api/products", "/api/suppliers", "/api/alerts", "/api/orders", "/api/meta"):
        assert staff.get(path).status_code == 200, path
    for path in ("/api/dashboard", "/api/crm/summary", "/api/reorder", "/api/sql", "/api/forecast",
                 "/api/shop/products"):
        assert staff.get(path).status_code == 403, path
    assert staff.post("/api/reset").status_code == 403
    assert staff.post("/api/po/1/approve").status_code == 403
    assert staff.post("/api/po/1/receive").status_code == 200        # warehouse receives goods (here: not waiting)

    manager = login(app, "manager")
    for path in ("/api/dashboard", "/api/crm/summary", "/api/crm/customers", "/api/reorder", "/api/sql",
                 "/api/queue", "/api/suppliers"):
        assert manager.get(path).status_code == 200, path


# ---------------------------------------------------------------- order from the web shop
def test_shop_order_new_then_paid_joins_queue_and_holds_stock(app):
    customer = login(app, "customer")
    p = in_stock_sku(customer)
    before = available(p["sku"])

    r = customer.post("/api/shop/orders", json={"lines": [{"sku": p["sku"], "qty": 2}], "city": "Almaty"})
    assert r.status_code == 200, r.text
    oid = r.json()["order_id"]

    staff = login(app, "staff")
    queue_ids = lambda: {o["order_id"] for o in staff.get("/api/queue").json()["paid"]}  # noqa: E731
    assert oid not in queue_ids()                          # 'new' = waiting for payment
    assert available(p["sku"]) == before                   # nothing held yet

    assert customer.post(f"/api/shop/orders/{oid}/pay").json()["ok"]
    assert oid in queue_ids()
    assert available(p["sku"]) == before - 2

    mine = next(o for o in customer.get("/api/shop/orders").json() if o["order_id"] == oid)
    assert mine["status"] == "paid" and mine["channel"] == "web"
    assert [(h["new_status"], h["changed_by"]) for h in mine["history"]] == [("new", "customer"), ("paid", "customer")]
    assert customer.post(f"/api/shop/orders/{oid}/pay").json()["ok"] is False   # cannot pay twice


def test_shop_refuses_more_than_available_and_foreign_orders(app):
    customer = login(app, "customer")
    rows = customer.get("/api/shop/products").json()["rows"]
    p = next(r for r in rows if 0 < r["available"] < 15)
    r = customer.post("/api/shop/orders", json={"lines": [{"sku": p["sku"], "qty": p["available"] + 1}]})
    assert r.status_code == 409
    out = next(r for r in rows if r["available"] == 0)
    assert customer.post("/api/shop/orders", json={"lines": [{"sku": out["sku"], "qty": 1}]}).status_code == 409

    con = core.connect()
    other = core.q(con, "SELECT order_id FROM orders WHERE customer_id <> (SELECT customer_id FROM users "
                        "WHERE username = 'customer') LIMIT 1", one=True)["order_id"]
    con.close()
    assert customer.post(f"/api/shop/orders/{other}/pay").status_code == 404


def test_packing_a_shop_order_moves_stock_and_the_dashboard(app):
    customer, staff, manager = login(app, "customer"), login(app, "staff"), login(app, "manager")
    p = in_stock_sku(customer)
    before_today = manager.get("/api/dashboard").json()["today"]
    web_before = manager.get("/api/crm/summary").json()["web_orders"]
    stock_before = staff.get(f"/api/products/{p['sku']}").json()["product"]["stock_qty"]

    oid = customer.post("/api/shop/orders", json={"lines": [{"sku": p["sku"], "qty": 1}]}).json()["order_id"]
    customer.post(f"/api/shop/orders/{oid}/pay")
    paid = manager.get("/api/dashboard").json()["today"]
    assert paid["orders"] == before_today["orders"] + 1
    assert paid["to_pack"] == before_today["to_pack"] + 1

    assert staff.post(f"/api/pack/{oid}", json={"scanned": p["sku"]}).json()["ok"]
    assert staff.get(f"/api/products/{p['sku']}").json()["product"]["stock_qty"] == stock_before - 1
    d = manager.get("/api/dashboard").json()
    assert d["today"]["shipped"] == before_today["shipped"] + 1
    assert d["today"]["revenue"] > before_today["revenue"]
    assert d["today"]["to_pack"] == before_today["to_pack"]
    assert "web" in {c["channel"] for c in d["channels"]}
    assert manager.get("/api/crm/summary").json()["web_orders"] == web_before + 1


# ---------------------------------------------------------------- CRM
def test_crm_groups_follow_the_rfm_rule(app):
    import crm
    con = core.connect()
    rows = crm.rfm(con)
    for r in rows:
        vip = r["orders"] >= 3 or r["spent"] >= 50_000
        assert (r["segment"] == "vip") == vip
        if not vip:
            assert (r["segment"] == "sleeping") == (r["days"] > 90)
            if r["days"] <= 90:
                assert r["segment"] == ("regular" if r["orders"] >= 2 else "new")
    s = crm.summary(con)
    assert sum(g["customers"] for g in s["groups"]) == s["customers"] == len(rows)
    assert all(g["customers"] > 0 for g in s["groups"])
    con.close()


def test_promotion_is_applied_to_its_group_only(app):
    customer, manager = login(app, "customer"), login(app, "manager")
    # the demo customer is 'sleeping' in fresh data; after demo orders she may be VIP, so aim the promotion at her group
    me = customer.get("/api/shop/me").json()
    seg = me["segment"]
    other = "vip" if seg != "vip" else "new"
    manager.put("/api/crm/promotion", json={"segment": seg, "discount_pct": 10, "active": True})
    assert customer.get("/api/shop/me").json()["promotion"]["discount_pct"] == 10

    p = in_stock_sku(customer)
    q = customer.post("/api/shop/quote", json={"lines": [{"sku": p["sku"], "qty": 1}]}).json()
    assert q["discount"] > 0 and q["total"] == q["list_total"] - q["discount"]
    assert q["lines"][0]["unit_price"] == round(p["price"] * 0.9 / 10) * 10

    # switched to another group: this customer pays the full price
    assert manager.put("/api/crm/promotion", json={"segment": other, "discount_pct": 10, "active": True}).json()["ok"]
    q = customer.post("/api/shop/quote", json={"lines": [{"sku": p["sku"], "qty": 1}]}).json()
    assert q["discount"] == 0 and q["promotion"] is None
    # switched off
    manager.put("/api/crm/promotion", json={"segment": seg, "discount_pct": 10, "active": False})
    assert customer.post("/api/shop/quote", json={"lines": [{"sku": p["sku"], "qty": 1}]}).json()["discount"] == 0

    # back on: the order keeps the discounted price and records the promotion
    manager.put("/api/crm/promotion", json={"segment": seg, "discount_pct": 10, "active": True})
    oid = customer.post("/api/shop/orders", json={"lines": [{"sku": p["sku"], "qty": 1}]}).json()["order_id"]
    mine = next(o for o in customer.get("/api/shop/orders").json() if o["order_id"] == oid)
    assert mine["discount_amount"] == p["price"] - mine["items"][0]["unit_price"] > 0
    assert manager.get("/api/crm/promotion").json()["used"]["orders"] >= 1

    cid = customer.get("/api/auth/me").json()["customer_id"]
    card = manager.get(f"/api/crm/customers/{cid}").json()
    assert card["orders"][0]["order_id"] == oid and card["orders"][0]["discount_amount"] > 0


def test_crm_customer_list_filters_by_group(app):
    manager = login(app, "manager")
    vip = manager.get("/api/crm/customers?segment=vip").json()
    assert vip["rows"] and all(r["segment"] == "vip" for r in vip["rows"])
    assert manager.get("/api/crm/customers/999999").status_code == 404


# ---------------------------------------------------------------- AI: bought together
def test_recommendations_skip_cart_items_and_empty_stock(app):
    customer = login(app, "customer")
    p = in_stock_sku(customer)
    recs = customer.get(f"/api/shop/products/{p['sku']}").json()["recommendations"]
    assert len(recs) == 4
    assert all(r["sku"] != p["sku"] and r["available"] > 0 and r["reason"] for r in recs)
    assert any(r["reason"].startswith("Bought together") for r in recs)

    q = customer.post("/api/shop/quote", json={"lines": [{"sku": p["sku"], "qty": 1},
                                                         {"sku": recs[0]["sku"], "qty": 1}]}).json()
    assert {p["sku"], recs[0]["sku"]}.isdisjoint({r["sku"] for r in q["recommendations"]})


def test_first_catalog_page_has_photos(app):
    customer = login(app, "customer")
    first = customer.get("/api/shop/products").json()["rows"][:24]
    with_photo = [r for r in first if r["image"]]
    assert len(with_photo) >= 20
    assert customer.get(with_photo[0]["image"]).headers["content-type"] == "image/jpeg"


def test_seeded_demo_customer_is_sleeping():
    """In freshly generated data the demo customer gets the 'sleeping' promotion (auth.seed_users)."""
    import sqlite3
    import auth
    import crm
    con = sqlite3.connect(":memory:")
    con.row_factory = sqlite3.Row
    src = sqlite3.connect(ROOT / "shop.db")
    src.backup(con)
    src.close()
    con.execute("DELETE FROM users")
    con.execute("DELETE FROM order_promotions")
    con.execute("DELETE FROM order_status_history WHERE order_id IN (SELECT order_id FROM orders WHERE channel = 'web')")
    con.execute("DELETE FROM order_items WHERE order_id IN (SELECT order_id FROM orders WHERE channel = 'web')")
    con.execute("DELETE FROM orders WHERE channel = 'web'")
    auth.seed_users(con)
    cid = con.execute("SELECT customer_id FROM users WHERE username = 'customer'").fetchone()[0]
    assert crm.rfm(con, cid)[0]["segment"] == "sleeping"


# ---------------------------------------------------------------- delivery and the AI assistant
def test_parcels_are_marked_delivered_after_a_day(app):
    from datetime import timedelta
    con = core.connect()
    oid = core.q(con, "SELECT order_id FROM orders WHERE status = 'delivered' ORDER BY order_id DESC LIMIT 1", one=True)["order_id"]
    old = core.ts(core.now() - timedelta(hours=core.DELIVERY_HOURS + 1))
    con.execute("UPDATE orders SET status = 'shipped', shipped_at = ?, delivered_at = NULL WHERE order_id = ?", (old, oid))
    con.commit()
    assert core.auto_deliver(con) >= 1
    o = core.q(con, "SELECT status, delivered_at FROM orders WHERE order_id = ?", (oid,), one=True)
    assert o["status"] == "delivered" and o["delivered_at"]
    last = core.q(con, "SELECT changed_by FROM order_status_history WHERE order_id = ? ORDER BY history_id DESC LIMIT 1",
                  (oid,), one=True)
    assert last["changed_by"] == "courier"
    con.close()


def test_ai_chat_is_for_the_manager_and_sends_shop_context(app, monkeypatch):
    import io
    import json
    import ai_chat
    sent = {}

    def fake_urlopen(req, timeout):
        sent["body"] = json.loads(req.data)
        reply = {"candidates": [{"content": {"parts": [{"text": "Order the wok first."}]}}]}
        return io.BytesIO(json.dumps(reply).encode())

    monkeypatch.setattr(ai_chat, "api_key", lambda: "test-key")
    monkeypatch.setattr(ai_chat.urllib.request, "urlopen", fake_urlopen)
    question = {"messages": [{"role": "user", "content": "What should I reorder?"}]}
    assert login(app, "staff").post("/api/ai/chat", json=question).status_code == 403
    r = login(app, "manager").post("/api/ai/chat", json=question)
    assert r.status_code == 200 and r.json()["reply"] == "Order the wok first."
    prompt = sent["body"]["contents"][-1]["parts"][0]["text"]
    assert "Reorder list" in prompt and "Gradient boosting WAPE" in prompt and "What should I reorder?" in prompt
    assert "Home Goods" in sent["body"]["system_instruction"]["parts"][0]["text"]


def test_data_runs_up_to_now_and_report_period_is_kept(app):
    con = core.connect()
    dec = core.q(con, "SELECT COUNT(*) AS n, MAX(ordered_at) AS last FROM orders WHERE ordered_at >= '2026-12-01'", one=True)
    assert dec["n"] > 0 and dec["last"] <= core.ts(core.now())
    m = core.q(con, """SELECT ROUND(100.0 * SUM(revenue - goods_cost - commission_cost - delivery_cost) / SUM(revenue), 1) AS m
                       FROM v_item_margin WHERE shipped_at < '2026-12-01'""", one=True)["m"]
    assert m == 19.1
    con.close()
