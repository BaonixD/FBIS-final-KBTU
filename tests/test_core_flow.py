"""End-to-end check of part 1: order process, stock, low-stock alerts, suppliers.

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


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db = tmp_path / "shop.db"
    shutil.copy(ROOT / "shop.db", db)
    monkeypatch.setattr(core, "DB", db)
    from fastapi.testclient import TestClient
    import main
    c = TestClient(main.app)
    c.post("/api/auth/login", json={"username": "manager", "password": "123456"})   # the API needs a role
    return c


def scan_for(order):
    return " ".join(" ".join([i["sku"]] * i["qty"]) for i in order["items"])


def imported_paid(client):
    client.post("/api/import")
    return [o for o in client.get("/api/queue").json()["paid"] if o["kaspi_order_no"]]


def stock(client, sku):
    return client.get(f"/api/products/{sku}").json()["product"]["stock_qty"]


def test_import_marks_orders_paid_or_for_the_manager(client):
    results = client.post("/api/import").json()["results"]
    assert {r["status"] for r in results} == {"paid", "needs_attention"}
    again = client.post("/api/import").json()["results"]
    assert {r["status"] for r in again} == {"skipped"}


def test_order_goes_through_every_step_with_history(client):
    order = imported_paid(client)[-1]
    oid = order["order_id"]
    sku = order["items"][0]["sku"]
    before = stock(client, sku)
    today = client.get("/api/dashboard").json()["today"]

    # a step cannot be skipped
    assert client.post(f"/api/orders/{oid}/deliver").json()["ok"] is False

    assert client.post(f"/api/orders/{oid}/start-packing").json()["ok"]
    assert client.post(f"/api/pack/{oid}", json={"scanned": "HG-XX-9999"}).json()["ok"] is False
    assert client.post(f"/api/pack/{oid}", json={"scanned": scan_for(order)}).json()["ok"]
    assert stock(client, sku) == before - order["items"][0]["qty"]

    after = client.get("/api/dashboard").json()["today"]
    assert after["shipped"] == today["shipped"] + 1
    assert after["revenue"] > today["revenue"]

    assert client.post(f"/api/orders/{oid}/deliver").json()["ok"]
    detail = client.get(f"/api/orders/{oid}").json()
    assert detail["order"]["status"] == "delivered"
    assert [h["new_status"] for h in detail["history"]] == ["new", "paid", "packing", "shipped", "delivered"]


def test_low_stock_alert_appears_and_closes_after_delivery(client):
    for order in client.get("/api/queue").json()["paid"] + imported_paid(client):
        client.post(f"/api/pack/{order['order_id']}", json={"scanned": scan_for(order)})
    alerts = client.get("/api/alerts").json()["rows"]
    assert alerts, "packing the demo orders should take at least one product to its reorder point"
    assert client.get("/api/meta").json()["alerts"] == len(alerts)

    a = alerts[0]
    client.post("/api/reorder/draft", json={"lines": {str(a["product_id"]): 50}})
    po = next(p for p in client.get(f"/api/suppliers/{a['supplier_id']}").json()["purchase_orders"]
              if p["status"] == "draft")
    assert client.post(f"/api/po/{po['po_id']}/receive").json()["ok"] is False   # not approved yet
    assert client.post(f"/api/po/{po['po_id']}/approve").json()["ok"]
    assert client.post(f"/api/po/{po['po_id']}/receive").json()["ok"]
    left = {r["alert_id"] for r in client.get("/api/alerts").json()["rows"]}
    assert a["alert_id"] not in left


def test_suppliers_have_lead_times(client):
    rows = client.get("/api/suppliers").json()
    assert len(rows) == 20
    assert all(r["lead_time_days"] > 0 and r["actual_lead_days"] for r in rows)
