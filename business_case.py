"""Part 4 business case: yearly benefits and costs, computed from the dataset.

Every assumption that is not in the data is a named constant below.
Output: results/business_case.csv and a printout.
"""
import sqlite3
from pathlib import Path

ROOT = Path(__file__).parent
MONTHS = 6                         # June to November 2026

# assumptions (not in the data)
RECOVERED_SHARE = 0.5              # half of the orders now lost to stock-outs are won back
MINUTES_BEFORE, MINUTES_AFTER = 14, 5   # staff minutes per order, AS-IS vs TO-BE target
STAFF_COST_PER_HOUR = 1500         # tenge, manager / packer time
PRICE_FIX_SHARE = 0.5              # half of the margin gap on low-margin items is closed by repricing
ONE_OFF_COST = 2_024_000           # from the implementation plan (Part 2)
RUNNING_COST_YEAR = 35_000 * 12


def main():
    con = sqlite3.connect(ROOT / "shop.db")
    one = lambda sql: con.execute(sql).fetchone()
    n_orders = one("SELECT COUNT(*) FROM orders WHERE ordered_at < '2026-12-01'")[0]
    lost_n, lost_sales = one("""SELECT COUNT(*), SUM(total_amount) FROM orders
                                WHERE status = 'cancelled_no_stock' AND ordered_at < '2026-12-01'""")
    rev, mar = one("""SELECT SUM(revenue), SUM(revenue - goods_cost - commission_cost - delivery_cost) FROM v_item_margin
                      WHERE shipped_at < '2026-12-01'""")
    margin_rate = mar / rev
    low = con.execute("""SELECT SUM(revenue), SUM(revenue - goods_cost - commission_cost - delivery_cost) FROM (
                           SELECT sku, revenue, goods_cost, commission_cost, delivery_cost FROM v_item_margin
                           WHERE shipped_at < '2026-12-01' AND sku IN (SELECT sku FROM v_item_margin
                                         WHERE shipped_at < '2026-12-01' GROUP BY sku
                                         HAVING SUM(revenue - goods_cost - commission_cost - delivery_cost) / SUM(revenue) < 0.05))""").fetchone()
    low_rev, low_mar = low
    year = 12 / MONTHS

    b_stock = lost_sales * year * RECOVERED_SHARE * margin_rate
    hours = n_orders * year * (MINUTES_BEFORE - MINUTES_AFTER) / 60
    b_time = hours * STAFF_COST_PER_HOUR
    gap = low_rev * 0.05 - low_mar                     # margin needed to bring them to 5%
    b_price = gap * year * PRICE_FIX_SHARE
    benefits = b_stock + b_time + b_price
    net_year = benefits - RUNNING_COST_YEAR
    payback_months = ONE_OFF_COST / (net_year / 12)

    rows = [
        ("Benefit", "Orders no longer lost to stock-outs",
         f"{lost_n} orders worth {lost_sales:,.0f} in 6 months; half won back at {margin_rate:.1%} margin", b_stock),
        ("Benefit", "Staff time saved",
         f"{n_orders * year:,.0f} orders a year x {MINUTES_BEFORE - MINUTES_AFTER} min = {hours:,.0f} h at {STAFF_COST_PER_HOUR} per h", b_time),
        ("Benefit", "Repricing of low-margin products",
         f"half of the gap to 5% margin on {low_rev * year:,.0f} yearly revenue", b_price),
        ("Cost", "Running cost (hosting, support)", "35,000 a month", -RUNNING_COST_YEAR),
        ("Net", "Net yearly benefit", "", net_year),
        ("Cost", "One-off implementation cost", "Part 2 budget", -ONE_OFF_COST),
        ("Result", "Payback period", f"{payback_months:.1f} months", None),
    ]
    with open(ROOT / "results" / "business_case.csv", "w", encoding="utf-8") as f:
        f.write("type,item,basis,tenge_per_year\n")
        for t, item, basis, v in rows:
            f.write(f'{t},"{item}","{basis}",{"" if v is None else round(v)}\n')
    for t, item, basis, v in rows:
        print(f"{t:8} {item:40} {'' if v is None else f'{v:>14,.0f}'}   {basis}")
    print(f"\nmargin rate {margin_rate:.1%}, lost orders share {lost_n / n_orders:.1%}, "
          f"lost sales per month {lost_sales / MONTHS:,.0f}, orders per day {n_orders / 183:.1f}")
    con.close()


if __name__ == "__main__":
    main()
