-- Kaspi shop information system: database schema (SQLite).
-- Eight tables, same as the ERD in Part 2.

PRAGMA foreign_keys = ON;

DROP VIEW  IF EXISTS v_item_margin;
DROP TABLE IF EXISTS order_promotions;
DROP TABLE IF EXISTS promotions;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS stock_alerts;
DROP TABLE IF EXISTS order_status_history;
DROP TABLE IF EXISTS purchase_order_items;
DROP TABLE IF EXISTS purchase_orders;
DROP TABLE IF EXISTS stock_movements;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS suppliers;

CREATE TABLE suppliers (
    supplier_id     INTEGER PRIMARY KEY,
    name            TEXT NOT NULL,
    phone           TEXT,
    city            TEXT,
    lead_time_days  INTEGER NOT NULL
);

CREATE TABLE customers (
    customer_id       INTEGER PRIMARY KEY,
    name              TEXT NOT NULL,
    phone             TEXT,              -- stored masked: only last 4 digits kept
    city              TEXT,
    first_order_date  TEXT
);

CREATE TABLE products (
    product_id      INTEGER PRIMARY KEY,
    sku             TEXT NOT NULL UNIQUE,
    name            TEXT NOT NULL,
    category        TEXT NOT NULL,
    supplier_id     INTEGER NOT NULL REFERENCES suppliers(supplier_id),
    purchase_cost   REAL NOT NULL,       -- tenge per unit
    sale_price      REAL NOT NULL,       -- tenge per unit, current price
    commission_pct  REAL NOT NULL,       -- Kaspi commission, % of price, without VAT
    stock_qty       INTEGER NOT NULL,    -- units on hand
    reorder_point   INTEGER NOT NULL
);

CREATE TABLE orders (
    order_id        INTEGER PRIMARY KEY,
    kaspi_order_no  TEXT UNIQUE,         -- NULL for Instagram / WhatsApp / web shop orders
    customer_id     INTEGER NOT NULL REFERENCES customers(customer_id),
    channel         TEXT NOT NULL CHECK (channel IN ('kaspi','instagram','whatsapp','web')),
    ordered_at      TEXT NOT NULL,
    shipped_at      TEXT,
    delivered_at    TEXT,
    -- order process: new (waiting for payment) -> paid -> packing -> shipped -> delivered
    status          TEXT NOT NULL CHECK (status IN
                    ('new','paid','packing','shipped','delivered','needs_attention','returned',
                     'cancelled_no_stock','cancelled_by_customer')),
    delivery_fee    REAL NOT NULL DEFAULT 0,  -- Kaspi Delivery tariff without VAT, or own courier cost
    total_amount    REAL NOT NULL
);

CREATE TABLE order_items (
    item_id     INTEGER PRIMARY KEY,
    order_id    INTEGER NOT NULL REFERENCES orders(order_id),
    product_id  INTEGER NOT NULL REFERENCES products(product_id),
    qty         INTEGER NOT NULL CHECK (qty > 0),
    unit_price  REAL NOT NULL
);

CREATE TABLE stock_movements (
    movement_id    INTEGER PRIMARY KEY,
    product_id     INTEGER NOT NULL REFERENCES products(product_id),
    order_id       INTEGER REFERENCES orders(order_id),   -- NULL for receipts and adjustments
    movement_type  TEXT NOT NULL CHECK (movement_type IN ('IN','OUT','RETURN','ADJ')),
    qty            INTEGER NOT NULL,                       -- signed: OUT is negative
    moved_at       TEXT NOT NULL
);

CREATE TABLE purchase_orders (
    po_id          INTEGER PRIMARY KEY,
    supplier_id    INTEGER NOT NULL REFERENCES suppliers(supplier_id),
    created_at     TEXT NOT NULL,
    expected_date  TEXT,
    received_at    TEXT,                                   -- when the goods arrived; gives the real lead time
    status         TEXT NOT NULL CHECK (status IN ('draft','ordered','received','rejected'))
);

CREATE TABLE purchase_order_items (
    po_item_id  INTEGER PRIMARY KEY,
    po_id       INTEGER NOT NULL REFERENCES purchase_orders(po_id),
    product_id  INTEGER NOT NULL REFERENCES products(product_id),
    qty         INTEGER NOT NULL CHECK (qty > 0),
    unit_cost   REAL NOT NULL
);

-- Every status change of an order: who and when (one row when the order is created, old_status NULL).
CREATE TABLE order_status_history (
    history_id  INTEGER PRIMARY KEY,
    order_id    INTEGER NOT NULL REFERENCES orders(order_id),
    old_status  TEXT,
    new_status  TEXT NOT NULL,
    changed_at  TEXT NOT NULL,
    changed_by  TEXT NOT NULL          -- kaspi, customer, packer, manager, courier, system
);

-- Low-stock alerts: created when packing takes a product down to its reorder point or below,
-- closed when a delivery from the supplier is received.
CREATE TABLE stock_alerts (
    alert_id       INTEGER PRIMARY KEY,
    product_id     INTEGER NOT NULL REFERENCES products(product_id),
    created_at     TEXT NOT NULL,
    stock_qty      INTEGER NOT NULL,
    reorder_point  INTEGER NOT NULL,
    status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','seen','resolved')),
    resolved_at    TEXT
);

CREATE INDEX ix_history_order  ON order_status_history(order_id);
CREATE INDEX ix_alerts_status  ON stock_alerts(status);
CREATE INDEX ix_orders_date     ON orders(ordered_at);
CREATE INDEX ix_items_order     ON order_items(order_id);
CREATE INDEX ix_items_product   ON order_items(product_id);
CREATE INDEX ix_moves_product   ON stock_movements(product_id);

-- Margin per order line for shipped and delivered orders (revenue counts from the moment the parcel leaves).
-- The shop is assumed not to be VAT-registered, so the 16% VAT that Kaspi adds to its
-- commission and delivery fee is a cost. Own courier (Instagram, WhatsApp) has no VAT.
-- The delivery cost is split over the lines of an order by revenue.
CREATE VIEW v_item_margin AS
SELECT
    oi.item_id,
    o.order_id,
    o.channel,
    o.ordered_at,
    o.shipped_at,
    p.product_id,
    p.sku,
    p.category,
    oi.qty,
    oi.qty * oi.unit_price                                        AS revenue,
    oi.qty * p.purchase_cost                                      AS goods_cost,
    CASE WHEN o.channel = 'kaspi'
         THEN oi.qty * oi.unit_price * p.commission_pct / 100.0 * 1.16
         ELSE 0 END                                               AS commission_cost,
    o.delivery_fee * (CASE WHEN o.channel = 'kaspi' THEN 1.16 ELSE 1 END)
        * (oi.qty * oi.unit_price) / o.total_amount                AS delivery_cost
FROM order_items oi
JOIN orders   o ON o.order_id = oi.order_id
JOIN products p ON p.product_id = oi.product_id
WHERE o.status IN ('shipped', 'delivered');

-- Sign-in for the three roles (auth.py). A customer account is linked to its row in customers.
CREATE TABLE users (
    user_id        INTEGER PRIMARY KEY,
    username       TEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,       -- pbkdf2-sha256$iterations$salt$hash, never the password
    role           TEXT NOT NULL CHECK (role IN ('customer','staff','manager')),
    display_name   TEXT NOT NULL,
    customer_id    INTEGER REFERENCES customers(customer_id)
);

-- CRM promotion for one customer group (crm.py); applied automatically in the web shop cart.
CREATE TABLE promotions (
    promo_id      INTEGER PRIMARY KEY,
    name          TEXT NOT NULL,
    segment       TEXT NOT NULL CHECK (segment IN ('vip','regular','new','sleeping')),
    discount_pct  REAL NOT NULL CHECK (discount_pct > 0 AND discount_pct <= 50),
    active        INTEGER NOT NULL DEFAULT 1
);
INSERT INTO promotions (promo_id, name, segment, discount_pct, active) VALUES (1, 'We miss you', 'sleeping', 10, 1);

-- Which promotion an order got and how much it saved (order_items keep the discounted price).
CREATE TABLE order_promotions (
    order_id         INTEGER PRIMARY KEY REFERENCES orders(order_id),
    promo_id         INTEGER NOT NULL REFERENCES promotions(promo_id),
    segment          TEXT NOT NULL,
    discount_amount  REAL NOT NULL
);
