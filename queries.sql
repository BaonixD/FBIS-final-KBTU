-- Business questions answered with SQL (SQLite).
-- Each query starts with a "-- name:" line and a "-- question:" line; run_queries.py uses them.

-- name: Q1_channel_margin
-- question: How much do we earn on each sales channel after goods cost, Kaspi commission and delivery?
SELECT channel,
       COUNT(DISTINCT order_id)                                                   AS orders,
       ROUND(SUM(revenue))                                                        AS revenue,
       ROUND(SUM(revenue - goods_cost - commission_cost - delivery_cost))         AS margin,
       ROUND(100.0 * SUM(revenue - goods_cost - commission_cost - delivery_cost)
             / SUM(revenue), 1)                                                   AS margin_pct
FROM v_item_margin
WHERE shipped_at < '2026-12-01'
GROUP BY channel
ORDER BY revenue DESC;

-- name: Q2_stockout_rate_by_month
-- question: What share of orders do we lose each month because the item is not in stock?
SELECT strftime('%Y-%m', ordered_at)                                              AS month,
       COUNT(*)                                                                   AS orders,
       SUM(status = 'cancelled_no_stock')                                         AS lost_no_stock,
       ROUND(100.0 * SUM(status = 'cancelled_no_stock') / COUNT(*), 1)            AS lost_pct,
       ROUND(SUM(CASE WHEN status = 'cancelled_no_stock' THEN total_amount END))  AS lost_sales
FROM orders
WHERE ordered_at < '2026-12-01'
GROUP BY month
ORDER BY month;

-- name: Q3_top_products_by_margin
-- question: Which ten products bring the most margin?
SELECT v.sku, MIN(p.name) AS name, v.category,
       SUM(v.qty)                                                                 AS units,
       ROUND(SUM(revenue))                                                        AS revenue,
       ROUND(SUM(revenue - goods_cost - commission_cost - delivery_cost))         AS margin,
       ROUND(100.0 * SUM(revenue - goods_cost - commission_cost - delivery_cost)
             / SUM(revenue), 1)                                                   AS margin_pct
FROM v_item_margin v
JOIN products p USING (product_id)
WHERE v.shipped_at < '2026-12-01'
GROUP BY v.sku
ORDER BY margin DESC
LIMIT 10;

-- name: Q4_low_margin_products
-- question: Which products sell at less than 5% margin, so their price should be reviewed?
SELECT v.sku, MIN(p.name) AS name, p.sale_price, p.purchase_cost,
       SUM(v.qty)                                                                 AS units,
       ROUND(SUM(revenue))                                                        AS revenue,
       ROUND(100.0 * SUM(revenue - goods_cost - commission_cost - delivery_cost)
             / SUM(revenue), 1)                                                   AS margin_pct
FROM v_item_margin v
JOIN products p USING (product_id)
WHERE v.shipped_at < '2026-12-01'
GROUP BY v.sku
HAVING margin_pct < 5
ORDER BY revenue DESC;

-- name: Q5_repeat_customers
-- question: How many customers come back, and how much of the revenue do they bring?
WITH per_customer AS (
    SELECT customer_id, COUNT(*) AS n_orders, SUM(total_amount) AS spent
    FROM orders
    WHERE status IN ('delivered', 'returned', 'shipped', 'packing', 'paid') AND ordered_at < '2026-12-01'
    GROUP BY customer_id
)
SELECT COUNT(*)                                                                   AS customers,
       SUM(n_orders >= 2)                                                         AS repeat_customers,
       ROUND(100.0 * SUM(n_orders >= 2) / COUNT(*), 1)                            AS repeat_rate_pct,
       ROUND(100.0 * SUM(CASE WHEN n_orders >= 2 THEN spent END) / SUM(spent), 1) AS repeat_revenue_pct
FROM per_customer;

-- name: Q6_processing_time_by_weekday
-- question: How long does it take from order to dispatch, and on which days are we slowest?
SELECT CASE strftime('%w', ordered_at)
            WHEN '1' THEN '1 Mon' WHEN '2' THEN '2 Tue' WHEN '3' THEN '3 Wed' WHEN '4' THEN '4 Thu'
            WHEN '5' THEN '5 Fri' WHEN '6' THEN '6 Sat' ELSE '7 Sun' END          AS weekday,
       COUNT(*)                                                                   AS shipped_orders,
       ROUND(AVG((julianday(shipped_at) - julianday(ordered_at)) * 24), 1)        AS avg_hours,
       ROUND(100.0 * SUM((julianday(shipped_at) - julianday(ordered_at)) * 24 <= 12)
             / COUNT(*), 1)                                                       AS within_12h_pct
FROM orders
WHERE shipped_at < '2026-12-01'
GROUP BY weekday
ORDER BY weekday;

-- name: Q7_reorder_list
-- question: Which products are at or below their reorder point, and how many days of stock are left?
WITH sales_28d AS (
    SELECT oi.product_id, SUM(oi.qty) / 28.0 AS per_day
    FROM order_items oi
    JOIN orders o USING (order_id)
    WHERE o.status NOT IN ('cancelled_no_stock', 'cancelled_by_customer')
      AND o.ordered_at >= date((SELECT MAX(ordered_at) FROM orders), '-27 days')
    GROUP BY oi.product_id
),
open_po AS (
    SELECT poi.product_id, SUM(poi.qty) AS qty
    FROM purchase_order_items poi
    JOIN purchase_orders po USING (po_id)
    WHERE po.status = 'ordered'
    GROUP BY poi.product_id
)
SELECT p.sku, p.name, s.name AS supplier, p.stock_qty, p.reorder_point,
       COALESCE(op.qty, 0)                                                        AS on_order,
       ROUND(COALESCE(sd.per_day, 0), 2)                                          AS sold_per_day,
       CASE WHEN COALESCE(sd.per_day, 0) = 0 THEN NULL
            ELSE ROUND(p.stock_qty / sd.per_day, 1) END                           AS days_of_cover
FROM products p
JOIN suppliers s USING (supplier_id)
LEFT JOIN sales_28d sd USING (product_id)
LEFT JOIN open_po  op USING (product_id)
WHERE p.stock_qty <= p.reorder_point
ORDER BY days_of_cover IS NULL, days_of_cover, sold_per_day DESC
LIMIT 15;
