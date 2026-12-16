# Kaspi shop information system: prototype

Endterm group project, Fundamentals of Business in Information Systems.
Team: Kengessov Miras, Bakhytzhan Amir, Amzekhan Ilyas, Dias Jamalov.

A small online shop in Almaty sells kitchen and home goods, mostly through Kaspi Магазин.
This prototype covers the order-to-dispatch process from the TO-BE model (Part 2), a KPI
dashboard (Part 3) and a demand forecast that feeds reorder suggestions (Part 4).

## Architecture

```
React web app (web/)  ──HTTP/JSON──▶  FastAPI (main.py)  ──▶  core.py (business logic)  ──▶  SQLite (shop.db)
Vite · Tailwind · Motion · Recharts     /api/*, Swagger at /docs                              8 tables + margin view
```

The built web app (`web/dist`) is included and served by FastAPI itself, so Node is only
needed to change the interface.

## Run it

```
pip install -r requirements.txt
uvicorn main:app --port 8000       # open http://127.0.0.1:8000  (API docs: /docs)
```

Optional, to rebuild the data and results:

```
python generate_data.py      # builds shop.db and data/*.csv (already included)
python run_queries.py        # runs queries.sql, writes results/
python forecast.py           # Part 4 forecast, writes results/forecast_*.csv and the chart
python business_case.py      # Part 4 business case from the data
```

To change the interface: `cd web && npm install && npm run dev` (opens on :5173 and calls the
API on :8000), then `npm run build` to update `web/dist`.

## Deploy (Docker, Dokploy)

One container serves the API and the built web app (`web/dist` is committed, so the image needs no Node).

```
docker build -t home-goods-shop .
docker run -p 8000:8000 -e SESSION_SECRET=change-me home-goods-shop   # http://localhost:8000
```

**Dokploy:** create an *Application* → Provider *GitHub*, this repository, branch `main`, build path `/` →
Build Type *Dockerfile* → *Environment* (below) → *Domains*: your domain, container port **8000**, HTTPS on →
*Deploy*. With the *On Push* trigger every push to `main` deploys again.

| Variable | Value | Why |
|---|---|---|
| `SESSION_SECRET` | a long random string, e.g. `python -c "import secrets; print(secrets.token_hex(32))"` | signs the sign-in cookie; without it every restart signs everyone out |
| `COOKIE_SECURE` | `1` when the site is on HTTPS | the cookie is then sent over HTTPS only |
| `GEMINI_API_KEY` | key from https://aistudio.google.com/apikey | the AI assistant; everything else works without it |
| `FRESH_DATA_ON_START` | `1` (default) or `0` | `1` rebuilds the demo data up to the moment the container starts, so *today* always has orders |
| `TZ` | `Asia/Almaty` (set in the image) | "today", the 22-hour late mark and the 24-hour courier rule use local time |

Notes: one container and one worker, because the data is one SQLite file inside it. Demo changes live
until the next restart or deploy, which rebuilds the data (as *Reset demo data* does).

## Install on a phone (PWA)

The site is a Progressive Web App: a manifest, icons and a service worker (`web/public/`). On HTTPS (or
localhost) it can be installed: Android / Chrome shows **Install the app** in *Account* (customer) and in the
*More* sheet (staff, manager); on iPhone, Safari → Share → *Add to Home Screen*. It then opens full screen
from its own icon. The service worker keeps the app shell and built files for a fast start; shop data
(`/api`) always comes from the server, never from a cache.

## Demo script (4–5 minutes)

Before recording, press **Reset demo data** at the bottom of the sidebar (or run `python generate_data.py`).

1. **Dashboard**: the *Today* strip (orders, shipped, revenue, waiting to pack, low-stock alerts) and six KPIs with
   weekly sparklines. Switch the period between 30 days, 90 days and all. Point at the two decisions at the bottom.
2. **Import orders**: press *Import sample export*. 14 orders from the Kaspi export arrive: 10 are paid (Kaspi takes the
   payment) and get stock reserved, 4 go to the manager because the stock is not there. Import again: all 14 are skipped.
3. **Orders**: the process new → paid → packing → shipped → delivered with the number of orders at each step.
4. **Pack queue**: select an order, press *Start packing* (status packing). Type a wrong SKU (e.g. `HG-CK-0027`) and
   press Enter — the scan is rejected. Press *Clear*, then *Simulate scanner*, then *Confirm packed*: stock goes down,
   the status becomes shipped and goes back to Kaspi. When a product falls to its reorder point, the bell shows a
   **low-stock alert** with the supplier and its lead time. At the top, the manager resolves the orders without stock.
5. **Order page**: the status timeline with who made each step and when; *Mark delivered* finishes the process.
   Back on the dashboard, *Today* shows the new shipped orders and revenue.
6. **Products & margin**: filter *Below 5% margin*, open *Dish rack grey* (HG-CL-0256). Drag the
   price above 5,000 ₸: the margin falls, because the order moves into a higher Kaspi delivery tariff.
7. **Reorder**: quantities come from the forecast. *Create draft purchase orders*, then *Approve* one as the owner.
8. **Suppliers**: agreed and actual lead time, on-time share, products at the reorder point. Open the supplier,
   *Receive* the approved order: stock goes up and the low-stock alert closes.
9. **AI forecast**: WAPE and bias against the baselines, the promotion week, human in the loop.
10. **SQL questions**: the 7 queries run live; switch between *Result* and *SQL*.

## Order process

| Status | Meaning | Who moves it |
|---|---|---|
| `new` | order created, waiting for payment | Kaspi / customer |
| `paid` | paid, stock reserved, waiting in the pack queue | Kaspi / customer |
| `packing` | the packer has started | packer |
| `shipped` | scan matched, stock written off, parcel handed to delivery | packer |
| `delivered` | the customer has it | courier |
| `needs_attention` | not enough stock to reserve; the manager re-checks or cancels | system / manager |

Allowed moves are in `core.TRANSITIONS`; every change goes through `core.set_status` and is logged in
`order_status_history` (who and when). Low-stock alerts (`stock_alerts`) are created when packing takes a product to its
reorder point and closed when a purchase order for it is received.

## Tests

```
python -m pytest -q        # runs on a temporary copy of shop.db
```

## Files

| File | What it is |
|---|---|
| `schema.sql` | 8 tables from the ERD, the status history and low-stock alerts, plus the `v_item_margin` view |
| `generate_data.py` | seeded generator of the synthetic dataset |
| `data/*.csv` | the dataset, one file per table; `incoming_kaspi_orders.csv` is the demo import |
| `queries.sql`, `run_queries.py` | 7 business questions in SQL and their results in `results/` |
| `core.py` | business logic: import, reservation, packing, margin, reorder, KPIs |
| `main.py` | FastAPI app: JSON API and the web interface |
| `web/` | React interface (source in `web/src`, build in `web/dist`) |
| `forecast.py` | demand forecast (gradient boosting vs. two baselines) |
| `business_case.py` | yearly benefits, costs and payback |
| `tests/` | end-to-end checks of the order process, alerts and suppliers |
| `screens/` | screenshots used in the report |

## The data is synthetic

The shop and its data are generated, not taken from a real business. The generator follows the
team's estimates from Part 1 (about 25 orders a day, around 6–7% of orders lost to stock-outs,
300 products). Use the results to show how the system works, not as facts about a real shop.

Assumptions in the data:

- Period 1 June to 30 November 2026; two promotion weeks (17–23 Aug, 23–29 Nov).
- Kaspi commission (without VAT): 10% for most categories, 8% cleaning, 12% textiles. These are
  placeholders; the real rates are in Kaspi's 2026 tariff file for sellers.
- Kaspi Delivery tariffs from 1 January 2026 for parcels up to 5 kg (Kaspi Guide). VAT of 16% is
  added to commission and delivery. The shop is assumed not to be VAT-registered, so this VAT is a cost.
- Instagram and WhatsApp orders use the shop's own courier at 1,500 tenge per order.
- Customer phone numbers are stored masked; names are first name and initial.
- Reordering in the AS-IS data is done from memory once a week, so some items run out.

## Roles, web shop, CRM and AI recommendations (final, parts 2–3)

Every `/api/*` call needs a sign-in. The middleware in `auth.py` checks each path against one
rule table (`auth.RULES`); a path that is not listed is open to the manager only.

| Role | Demo login | Sees |
|---|---|---|
| Customer | `customer` / `123456` | the web shop (phone-first): catalog, product, cart, My orders, account |
| Staff (packer, warehouse) | `staff` / `123456` | import, orders, pack queue, products and stock, suppliers, receiving a delivery |
| Manager (owner) | `manager` / `123456` | everything, plus dashboard, reorder and approval, AI forecast, SQL, CRM, reset |

These are demo accounts for synthetic data, not real secrets. Passwords are stored as PBKDF2-SHA256
hashes with a random salt (`users` table). The session is an httponly cookie signed with HMAC; set
`SESSION_SECRET` to keep sessions over a restart. The login page has one-click buttons for the three accounts.

**Web shop** (`shop.py`, `web/src/pages/shop/`). The catalog has search and category filters and shows
the available stock (stock minus units reserved by paid orders). *Place order* creates a row in the same
`orders` table with channel `web` and status `new`; nothing is reserved yet. *Pay (test)* moves it to `paid`
(`core.set_status`, by `customer`): it joins the pack queue and holds stock. *My orders* shows each order's
steps from `order_status_history`. Delivery is by the shop's courier (1,500 ₸ cost to the shop, free for the customer).
The 24 best-selling products have photos from Unsplash (free Unsplash License, sources in
`web/public/assets/products/CREDITS.md`); the rest show a category icon.

**CRM** (`crm.py`, *Customers* page). Customers are grouped by an RFM rule on paid orders, checked in this order:

| Group | Rule |
|---|---|
| VIP | 3+ orders or 50,000 ₸+ spent |
| Sleeping | no order for more than 90 days |
| Regular | 2+ orders, ordered in the last 90 days |
| New | one order in the last 90 days |

The customer card shows recency, frequency, money, categories and every order. One promotion
("We miss you", −10% for *Sleeping*) is applied in the shop cart automatically. The manager can change the group,
the discount or switch it off. The discounted price is stored in `order_items`, the saving in
`order_promotions`, so the margin view stays correct.

**Dashboard.** Every KPI now says which decision it supports. A *Customer groups* card shows the CRM groups,
the share of repeat customers and how the promotion is used. A third decision card covers the promotion.

**AI for the customer: "Often bought together"** (product page and cart). Association rules over `order_items`:
for the products in view, count the paid orders that also contain another product. Products are ranked by that
count, then by lift = P(B | A) / P(B). Out-of-stock items and items already in the cart are skipped, and the list
is filled with bestsellers of the same category if there are too few pairs. Each item shows why it is there
("Bought together in 11 orders" / "Popular in Cookware"). It was chosen over re-running the forecast
from a button because it is one SQL query: instant, the same every time, explainable, and seen by the
customer, while the forecast already serves the manager. The generator does not model baskets, so on this
data the pairs mostly follow popularity; on real orders the same rule finds real pairs.

### Live dates, delivery, alert → reorder, AI assistant

- **Real clock and live data.** The system runs on the computer's clock. June–November is the AS-IS history
  (the report period); from 1 December the generator adds orders up to the moment it runs, as if the shop has
  used the system since then: a web shop channel, and every low item reordered on the go-live day and on Mondays.
  *Reset demo data* (or `python generate_data.py`) rebuilds everything up to now, so do it on the day of the demo.
  The demo Kaspi export (`data/incoming_kaspi_orders.csv`) holds the last 4 hours of orders.
  `queries.sql` Q1–Q6 and `business_case.py` keep the report period (ordered or shipped before 1 Dec), so the report
  numbers stay the same; Q7 is today's reorder list.
- **Delivery.** Parcels that left more than 24 hours ago are marked delivered by the courier (`core.auto_deliver`,
  runs when the system is opened); staff can also press *Mark delivered* on the order page.
- **Alert → reorder.** In the bell, *Reorder* opens the reorder line for that product with the calculation:
  forecast units/day × (lead time + 7 days) × 1.25 − available − on order, and a one-click draft order.
- **AI assistant** (manager, its own *AI assistant* chat page, also linked from *AI forecast* and the reorder line; `ai_chat.py`). Gemini 2.5 Flash gets a short system prompt and,
  with every question, the shop's numbers at that moment: KPIs, open alerts, the reorder list with forecast
  quantities, forecast accuracy (WAPE, bias) and CRM groups. It gives an opinion with numbers and one risk; the
  owner decides. It needs a key: copy `.env.example` to `.env` and set `GEMINI_API_KEY` (free at
  https://aistudio.google.com/apikey). `.env` is not committed. The chat keeps the conversation for the browser tab,
  sends on Enter, and offers *Try again* when the model cannot answer.
- **Staff and manager on a phone.** Below 1024 px the sidebar becomes a bottom tab bar with each role's 4 main
  pages (staff: Queue, Orders, Products, Suppliers; manager: Home, Queue, AI, Orders) and a *More* sheet with the
  rest, the user, the clock, Reset and Sign out. Long page descriptions fold to two lines (tap to open).

### Final demo story (5 minutes)

1. **Customer, phone width.** Sign in as `customer` (Ilyas, a *Sleeping* customer). The banner and prices
   show −10%. Search "frying pan model", open *Frying pan model C* ("Only 3 left"), see *Often bought together*,
   add to cart. The cart shows the promotion line. *Place order*, then *Pay (test)*. *My orders* shows the order as
   placed → paid.
2. **Staff.** Sign in as `staff`: no dashboard or CRM in the menu. The order is in the pack queue (channel web).
   Pack it: stock goes from 3 to 2, at the reorder point, so the low-stock bell lights up.
3. **Manager.** Sign in as `manager`. The *Today* strip shows the order, the shipped revenue and the alert.
   Open the bell → *Reorder*: the forecast's calculation for that pan → *Draft order* → approve it.
   *AI forecast*: ask the assistant "What should I reorder this week, and why?".
   *Customers*: Ilyas is now VIP (3 orders, 62,410 ₸), the promotion shows 1 order used.
   The next day the courier's confirmation moves the order to *delivered* in *My orders*.
   *Reset demo data* at the end.

New files: `auth.py`, `crm.py`, `shop.py`, `ai_chat.py`, `.env.example`, `tests/test_roles_shop_crm.py`,
`web/src/lib/auth.tsx`, `web/src/lib/shop.ts`, `web/src/components/{ShopLayout,shop,CustomerGroups,AiChat}.tsx`,
`web/src/pages/{Login,Customers,Customer,Assistant}.tsx`, `web/src/pages/shop/*`.
