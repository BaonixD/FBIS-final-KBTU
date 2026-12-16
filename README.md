# Home Goods: shop information system

Final project, Fundamentals of Business in Information Systems.
Team: Kengessov Miras, Bakhytzhan Amir, Amzekhan Ilyas, Dias Jamalov.

Home Goods is a small shop in Almaty. It sells kitchen and home goods on Kaspi and in its own web shop.
This system has one database for customers, products, suppliers, orders and stock.
A new order changes the stock, the dashboard and the customer group.

## Sign in

All three demo accounts use the same password.

| Role | Username | Password | Screens |
|---|---|---|---|
| Customer | `customer` | `123456` | Web shop, cart, test payment, order tracking |
| Staff | `staff` | `123456` | Pack queue, orders, products, suppliers, order import |
| Manager | `manager` | `123456` | All screens: dashboard, reorder, AI forecast, AI assistant, CRM |

The sign-in page has a button for each account. Click a button to sign in with that account.

## Run on your computer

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

## Run with Docker

```
docker build -t home-goods-shop .
docker run -p 8000:8000 -e SESSION_SECRET=change-me home-goods-shop
```

Open http://localhost:8000.

## Deploy with Dokploy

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

## AI assistant (optional)

1. Copy `.env.example` to `.env`.
2. Write your Gemini key after `GEMINI_API_KEY=`.
3. Sign in as the manager. Open **AI assistant** and ask a question.

Do not put `.env` in Git. The file `.gitignore` already excludes it.

## Reset the demo data

Sign in as the manager. Click **Reset demo data**.
Or, run this command:

```
python generate_data.py
```

The script makes new orders up to the current time. The June to November figures do not change.

## Install on a phone

The site is a Progressive Web App. It must use HTTPS.

- Android (Chrome): open **Account** (customer) or **More** (staff, manager). Tap **Install the app**.
- iPhone (Safari): tap **Share**. Then tap **Add to Home Screen**.

## Run the tests

```
python -m pytest
```

## Main files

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
