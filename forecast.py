"""Part 4 AI proof of concept: weekly demand forecast per product.

Data     order lines from shop.db, 1 June to 29 November 2026 (26 full weeks, 300 products).
         Orders cancelled because the item was missing are counted as demand, because the
         customer did want the item; only orders cancelled by the customer are left out.
Method   a gradient-boosting model (scikit-learn, Poisson loss) trained on all products at
         once. Features: sales in the last 1-4 weeks, 4- and 8-week averages, category,
         price, month and a flag for announced promotion weeks.
Baselines  last week's sales (naive) and the 4-week moving average.
Measure  one-week-ahead forecasts for the last 8 weeks (rolling: train on everything before
         the week, predict the week). WAPE = sum |actual - forecast| / sum actual.
Output   results/forecast_metrics.csv, results/forecast_next_4_weeks.csv (read by the app's
         reorder page), results/forecast_chart.png
"""
from datetime import date, timedelta
from pathlib import Path
import sqlite3

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor

ROOT = Path(__file__).parent
OUT = ROOT / "results"
FIRST_WEEK = date(2026, 6, 1)          # a Monday
N_WEEKS = 26                           # up to Sunday 29 November
TEST_WEEKS = 8
PROMO_WEEKS = {date(2026, 8, 17), date(2026, 11, 23)}   # announced in advance by the shop
FEATURES = ["lag1", "lag2", "lag3", "lag4", "mean4", "mean8", "price", "cat", "month", "promo"]


def load_weekly():
    con = sqlite3.connect(ROOT / "shop.db")
    lines = pd.read_sql("""SELECT p.sku, p.category, p.sale_price, date(o.ordered_at) AS day, oi.qty
                           FROM order_items oi JOIN orders o USING (order_id) JOIN products p USING (product_id)
                           WHERE o.status <> 'cancelled_by_customer'""", con)
    products = pd.read_sql("SELECT sku, category, sale_price FROM products", con)
    con.close()
    lines["week"] = ((pd.to_datetime(lines["day"]) - pd.Timestamp(FIRST_WEEK)).dt.days // 7).astype(int)
    lines = lines[lines["week"].between(0, N_WEEKS - 1)]
    grid = pd.MultiIndex.from_product([products["sku"], range(N_WEEKS)], names=["sku", "week"]).to_frame(index=False)
    weekly = grid.merge(lines.groupby(["sku", "week"])["qty"].sum().reset_index(), how="left").fillna({"qty": 0})
    weekly = weekly.merge(products, on="sku")
    weekly["cat"] = weekly["category"].astype("category").cat.codes
    return weekly.sort_values(["sku", "week"]).reset_index(drop=True)


def add_features(df):
    g = df.groupby("sku")["qty"]
    for k in range(1, 5):
        df[f"lag{k}"] = g.shift(k)
    df["mean4"] = g.transform(lambda s: s.shift(1).rolling(4).mean())
    df["mean8"] = g.transform(lambda s: s.shift(1).rolling(8, min_periods=4).mean())
    starts = {w: FIRST_WEEK + timedelta(weeks=w) for w in range(N_WEEKS + 8)}
    df["month"] = df["week"].map(lambda w: starts[w].month)
    df["promo"] = df["week"].map(lambda w: int(starts[w] in PROMO_WEEKS))
    df["price"] = df["sale_price"]
    return df


def model():
    return HistGradientBoostingRegressor(loss="poisson", max_iter=300, learning_rate=0.05,
                                         max_leaf_nodes=15, min_samples_leaf=40,
                                         categorical_features=[FEATURES.index("cat")], random_state=0)


def wape(actual, pred):
    return float(np.abs(actual - pred).sum() / actual.sum())


def main():
    OUT.mkdir(exist_ok=True)
    df = add_features(load_weekly())
    data = df.dropna(subset=["lag4"])                     # first 4 weeks have no full history

    rows = []
    for w in range(N_WEEKS - TEST_WEEKS, N_WEEKS):
        train, test = data[data["week"] < w], data[data["week"] == w].copy()
        m = model().fit(train[FEATURES], train["qty"])
        test["ml"] = m.predict(test[FEATURES])
        test["naive"] = test["lag1"]
        test["ma4"] = test["mean4"]
        rows.append(test)
    res = pd.concat(rows)

    top = res.groupby("sku")["qty"].sum().nlargest(50).index
    metrics = []
    for name, col in [("Naive (last week)", "naive"), ("4-week moving average", "ma4"), ("Gradient boosting", "ml")]:
        metrics.append(dict(method=name,
                            wape_all=round(wape(res["qty"], res[col]), 3),
                            wape_top50=round(wape(res.loc[res.sku.isin(top), "qty"], res.loc[res.sku.isin(top), col]), 3),
                            mae=round(float(np.abs(res["qty"] - res[col]).mean()), 3),
                            bias_pct=round(float(100 * (res[col].sum() - res["qty"].sum()) / res["qty"].sum()), 1)))
    metrics = pd.DataFrame(metrics)
    metrics.to_csv(OUT / "forecast_metrics.csv", index=False)
    print(metrics.to_string(index=False))

    # promotion week inside the test window: how each method handled it
    promo_w = (date(2026, 11, 23) - FIRST_WEEK).days // 7
    pw = res[res.week == promo_w]
    print("promo week, total units: actual", int(pw.qty.sum()), " naive", round(pw.naive.sum()),
          " ma4", round(pw.ma4.sum()), " ml", round(pw.ml.sum()))

    # ---------------------------------------------------------- forecast for the next 4 weeks
    final = model().fit(data[FEATURES], data["qty"])
    hist = df[["sku", "week", "qty", "category", "sale_price", "cat"]].copy()
    future_parts = []
    for step in range(4):
        w = N_WEEKS + step
        nxt = hist[hist.week == N_WEEKS - 1][["sku", "category", "sale_price", "cat"]].copy()
        nxt["week"], nxt["qty"] = w, np.nan
        tmp = add_features(pd.concat([hist, nxt], ignore_index=True).sort_values(["sku", "week"]))
        cur = tmp[tmp.week == w].copy()
        cur["qty"] = final.predict(cur[FEATURES])
        future_parts.append(cur[["sku", "week", "qty"]])
        hist = pd.concat([hist, cur[hist.columns]], ignore_index=True)
    fut = pd.concat(future_parts)
    nxt4 = fut.groupby("sku")["qty"].sum().round(1).rename("units_next_4_weeks").reset_index()
    nxt4.to_csv(OUT / "forecast_next_4_weeks.csv", index=False)
    print("next 4 weeks, total units forecast:", round(nxt4.units_next_4_weeks.sum()))

    # ---------------------------------------------------------- chart (black and white)
    plt.rcParams["font.family"] = ["Arial", "DejaVu Sans"]
    fig, axes = plt.subplots(1, 2, figsize=(9.6, 3.2))
    tot = res.groupby("week")[["qty", "naive", "ma4", "ml"]].sum()
    labels = [(FIRST_WEEK + timedelta(weeks=int(w))).strftime("%d %b") for w in tot.index]
    # weekly totals of the test window, used by the web dashboard's forecast page
    tot.round(1).assign(week_start=labels, promo=[w == promo_w for w in tot.index]).to_csv(
        OUT / "forecast_test_weeks.csv", index=False)
    ax = axes[0]
    ax.plot(labels, tot["qty"], color="black", lw=2, marker="o", ms=3, label="Actual")
    ax.plot(labels, tot["ml"], color="black", lw=1.2, ls="--", label="Gradient boosting")
    ax.plot(labels, tot["ma4"], color="#888888", lw=1.2, ls=":", label="4-week average")
    ax.set_title("All products, units per week (test weeks)", fontsize=9)
    ax.tick_params(labelsize=7)
    ax.legend(fontsize=7, frameon=False)
    ax2 = axes[1]
    x = np.arange(len(metrics))
    for off, col, fill, lab in [(-0.18, "wape_all", "#9a9a9a", "All 300 products"),
                                (0.18, "wape_top50", "white", "50 best sellers")]:
        vals = metrics[col] * 100
        ax2.bar(x + off, vals, color=fill, edgecolor="black", width=0.34, label=lab)
        for i, v in enumerate(vals):
            ax2.text(i + off, v + 1, f"{v:.1f}", ha="center", fontsize=7)
    ax2.set_xticks(x, ["Naive", "4-week avg", "Gradient\nboosting"], fontsize=8)
    ax2.set_title("Forecast error (WAPE, %), lower is better", fontsize=9)
    ax2.set_ylim(0, max(metrics["wape_all"] * 100) * 1.25)
    ax2.legend(fontsize=7, frameon=False)
    ax2.tick_params(labelsize=7)
    for a in axes:
        for side in ("top", "right"):
            a.spines[side].set_visible(False)
    fig.tight_layout()
    fig.savefig(OUT / "forecast_chart.png", dpi=200)
    print("saved", OUT / "forecast_chart.png")


if __name__ == "__main__":
    main()
