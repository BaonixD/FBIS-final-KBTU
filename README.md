# 🏠 Home Goods: shop information system

Final project, Fundamentals of Business in Information Systems.
Team: Kengessov Miras, Bakhytzhan Amir, Amzekhan Ilyas, Dias Jamalov.

Home Goods is a small shop in Almaty. It sells kitchen and home goods on Kaspi and in its own web shop.
This system has one database for customers, products, suppliers, orders and stock.
A new order changes the stock, the dashboard and the customer group.

## 🔑 Sign in

All three demo accounts use the same password.

| Role | Username | Password | Screens |
|---|---|---|---|
| Customer | `customer` | `123456` | Web shop, cart, test payment, order tracking |
| Staff | `staff` | `123456` | Pack queue, orders, products, suppliers, order import |
| Manager | `manager` | `123456` | All screens: dashboard, reorder, AI forecast, AI assistant, CRM |

Type the username and the password on the sign-in page.

The site has three languages: English, Russian and Kazakh. Use the **EN / RU / KZ** switch on the sign-in page, in the menu or in the shop header.

## 💻 Run on your computer

1. Install Python 3.12.
2. Open a terminal in the project folder.
3. Install the packages:
   ```
   pip install -r requirements.txt
   ```
4. Start the server:
   ```
   uvicorn main:app --port 8000
   ```
5. Open http://localhost:8000 in a browser.

The web interface is already built (`web/dist`). You do not need Node.js to run the system.

## 🐳 Run with Docker

```
docker build -t home-goods-shop .
docker run -p 8000:8000 -e SESSION_SECRET=change-me home-goods-shop
```

Open http://localhost:8000.

## 🚀 Deploy with Dokploy

1. Create an application. Set the provider to GitHub, this repository, branch `main`.
2. Set the build type to **Dockerfile**. Keep the default Dockerfile path and context.
3. Add the environment variables from the table below.
4. Add a domain. Set the container port to **8000**. Turn on HTTPS.
5. Click **Deploy**.

| Variable | Value | Purpose |
|---|---|---|
| `SESSION_SECRET` | A long random text | Signs the sign-in cookie. Without it, a restart signs out all users. |
| `COOKIE_SECURE` | `1` | Sends the cookie on HTTPS only. Use it when the site has HTTPS. |
| `GEMINI_API_KEY` | Your key from https://aistudio.google.com/apikey | Turns on the AI assistant. All other screens work without it. |
| `FRESH_DATA_ON_START` | `1` (default) or `0` | `1` makes new demo data up to the start time of the container. |

The time zone in the container is `Asia/Almaty`.
The data is one SQLite file in the container. A restart or a new deploy makes new demo data.
Do not push to `main` immediately before a demo.

## 🤖 AI assistant (optional)

1. Copy `.env.example` to `.env`.
2. Write your Gemini key after `GEMINI_API_KEY=`.
3. Sign in as the manager. Open **AI assistant** and ask a question.

Do not put `.env` in Git. The file `.gitignore` already excludes it.

## 🔄 Reset the demo data

Sign in as the manager. Click **Reset demo data**.
Or, run this command:

```
python generate_data.py
```

The script makes new orders up to the current time. The June to November figures do not change.

## 📱 Install on a phone

The site is a Progressive Web App. It must use HTTPS.

- Android (Chrome): open **Account** (customer) or **More** (staff, manager). Tap **Install the app**.
- iPhone (Safari): tap **Share**. Then tap **Add to Home Screen**.

## 🧪 Run the tests

```
python -m pytest
```

## 📁 Main files

| File | Contents |
|---|---|
| `main.py` | The API and the web interface |
| `core.py` | Orders, stock, alerts, reorder, dashboard |
| `auth.py` | Sign-in and the access rules for each role |
| `shop.py` | Web shop, payment, recommendations |
| `crm.py` | Customer groups and the promotion |
| `ai_chat.py` | AI assistant (Gemini 2.5 Flash) |
| `forecast.py` | Demand forecast (gradient boosting) |
| `generate_data.py` | Demo data |
| `schema.sql`, `queries.sql` | Database tables and business questions |
| `web/` | Web interface (React) |
| `tests/` | Automatic tests |

## ✅ Check against the final requirements

All 8 parts of the system, the other rules and all deliverables are done.

### What the system must do

| | Requirement | Where it is in the system | How to see it |
|---|---|---|---|
| ✅ | **Core data and ERP.** One database with customers, products, suppliers, orders and stock. A new order updates stock and sales totals. | One SQLite file `shop.db` (`schema.sql`). `core.py` changes the stock and writes `stock_movements` for each order. | Manager: **Products** and **Dashboard**. Put an order as the customer. The stock and the "Today" figures change. |
| ✅ | **Main business process.** The process runs step by step with a status. | Statuses: new → paid → packing → shipped → delivered. Each change goes into `order_status_history`. | Staff: **Pack queue** and **Orders**. Open an order to see its timeline. |
| ✅ | **Supply chain.** Low-stock alert, reorder suggestion, supplier list with delivery times. | `core.py`: alerts and reorder. The reorder quantity uses the AI forecast and the supplier lead time. | The bell shows the alerts. Manager: **Reorder** makes draft purchase orders. **Suppliers** shows the lead times. |
| ✅ | **CRM.** Customer groups, order history per customer, automatic promotion for one group. | `crm.py`: groups VIP, Regular, Sleeping, New. The Sleeping group gets −10% automatically. | Manager: **Customers** and the customer card. Customer: the discount is already in the shop prices. |
| ✅ | **Customer screens.** Browse, cart, test payment, order tracking. Must work on a phone. | `shop.py` and `web/src/pages/shop/`. The site is also a PWA. | Customer, on a phone: **Shop** → **Cart** → **Pay (test)** → **Orders**. |
| ✅ | **Dashboard.** 4 numbers from the system data, and the decision that each number supports. | `core.dashboard`. It has 6 figures. Each figure has a "Supports:" line. | Manager: **Dashboard**. |
| ✅ | **AI feature.** One working AI feature. | Demand forecast with gradient boosting (`forecast.py`). Also: "Bought together" recommendations and the AI assistant (Gemini). | Manager: **AI forecast**, **Reorder**, **AI assistant**. Customer: a product page. |
| ✅ | **Users and roles.** Sign-in for customer, staff and manager. Each role sees different screens. | `auth.py`: passwords are hashed. The server stops wrong roles with 401 or 403. | Sign in with each account from the table at the top. |

### Other rules

| | Requirement | Status |
|---|---|---|
| ✅ | One system with one shared database | Yes. All parts use `shop.db`. An order from the shop goes to the pack queue, the stock, the alerts, the CRM and the dashboard. |
| ✅ | Made-up data, at least 20 records in each main table | The data is made up by `generate_data.py`. Suppliers: 20. Products: 300. Customers: about 3,900. Orders: about 5,300. |
| ✅ | Works on a phone | Yes. All three roles have a phone layout. The site installs as an app. |

### Deliverables

| | Deliverable | Where |
|---|---|---|
| ✅ | The working system | This repository. See "Run on your computer". |
| ✅ | A short README: how to open and how to test | This file. |
| ✅ | 3 slides: company and problems, competitors, plan | Canva deck, slides 1 to 3. |
| ✅ | One page: who did what | Canva deck, slide 4. |

### 🎬 Demo story for the defense

1. The customer signs in on a phone and buys a product with low stock.
2. The customer pays in test mode. The order goes to the pack queue.
3. The staff member packs and ships the order. The stock goes down.
4. A low-stock alert appears. The reorder page suggests a quantity from the AI forecast.
5. The manager sees the new order and revenue on the dashboard. The customer moves to a new group in the CRM.
