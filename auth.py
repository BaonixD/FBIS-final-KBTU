"""Sign-in and roles: customer, staff (packer / warehouse) and manager (owner).

Passwords are stored as PBKDF2-SHA256 hashes with a random salt. After sign-in the browser
keeps an httponly cookie "<user_id>.<signature>"; the signature is an HMAC with a server
secret, so the cookie cannot be forged. A middleware checks every /api/* request against
the RULES table below, so a new endpoint is closed to everyone but the manager by default.
"""
import hashlib
import hmac
import os
import re
import secrets

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

import core

ITERATIONS = 200_000
COOKIE = "session"
SECRET = (os.environ.get("SESSION_SECRET") or secrets.token_hex(32)).encode()
SECURE = os.environ.get("COOKIE_SECURE") == "1"  # on HTTPS hosting the cookie is sent over HTTPS only

# Demo logins (also in README.md). Not real secrets: the database is synthetic.
DEMO_USERS = [
    ("customer", "123456", "customer"),
    ("staff", "123456", "staff"),
    ("manager", "123456", "manager"),
]

# First match wins. Paths not listed are for the manager only.
STAFF = ("staff", "manager")
RULES = [
    (None, r"/api/auth/.*", None),                                  # public
    (None, r"/api/shop/.*", ("customer",)),
    ("POST", r"/api/po/\d+/receive", STAFF),                        # goods arrive at the warehouse
    (None, r"/api/(meta|import|queue|pack|orders|resolve|products|suppliers|alerts)(/.*)?", STAFF),
]


# ---------------------------------------------------------------- passwords
def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), ITERATIONS).hex()
    return f"pbkdf2-sha256${ITERATIONS}${salt}${h}"


def verify_password(password, stored):
    try:
        _, n, salt, h = stored.split("$")
    except ValueError:
        return False
    got = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), int(n)).hex()
    return hmac.compare_digest(got, h)


DEMO_CUSTOMER = "Ilyas"  # the demo customer's name in the shop, CRM and orders


def seed_users(con):
    """Demo accounts. The customer is the most loyal customer who has not ordered for 90+ days,
    so the 'sleeping' promotion appears in the cart and 'My orders' already has a history."""
    import crm                                    # crm imports this module, so import it here
    sleeping = [r for r in crm.rfm(con) if r["segment"] == "sleeping"]
    cust = max(sleeping, key=lambda r: (r["orders"], r["spent"], -r["customer_id"]))
    con.execute("UPDATE customers SET name = ? WHERE customer_id = ?", (DEMO_CUSTOMER, cust["customer_id"]))
    names = {"customer": DEMO_CUSTOMER, "staff": "Dana (warehouse)", "manager": "Owner"}
    for username, password, role in DEMO_USERS:
        con.execute("""INSERT INTO users (username, password_hash, role, display_name, customer_id)
                       VALUES (?, ?, ?, ?, ?)""",
                    (username, hash_password(password), role, names[role],
                     cust["customer_id"] if role == "customer" else None))
    con.commit()


# ---------------------------------------------------------------- session cookie
def sign(user_id):
    sig = hmac.new(SECRET, str(user_id).encode(), hashlib.sha256).hexdigest()
    return f"{user_id}.{sig}"


def user_from_cookie(value):
    if not value or "." not in value:
        return None
    uid, _ = value.split(".", 1)
    if not uid.isdigit() or not hmac.compare_digest(sign(uid), value):
        return None
    con = core.connect()
    try:
        return core.q(con, """SELECT user_id, username, role, display_name, customer_id FROM users
                              WHERE user_id = ?""", (int(uid),), one=True)
    finally:
        con.close()


def db():
    """FastAPI dependency: one connection per request (used by the shop and CRM routers)."""
    con = core.connect()
    try:
        yield con
    finally:
        con.close()


def current_user(request: Request):
    """FastAPI dependency: the signed-in user the middleware found."""
    return request.state.user


def allowed_roles(method, path):
    for m, pattern, roles in RULES:
        if (m is None or m == method) and re.fullmatch(pattern, path):
            return roles
    return ("manager",)


def install(app):
    @app.middleware("http")
    async def check_role(request: Request, call_next):
        path = request.url.path
        if path.startswith("/api/") and request.method != "OPTIONS":
            roles = allowed_roles(request.method, path.rstrip("/"))
            user = user_from_cookie(request.cookies.get(COOKIE))
            request.state.user = user
            if roles is not None:
                if user is None:
                    return JSONResponse({"detail": "Please sign in."}, 401)
                if user["role"] not in roles:
                    return JSONResponse({"detail": f"Not available for the {user['role']} role."}, 403)
        return await call_next(request)


# ---------------------------------------------------------------- API
router = APIRouter(prefix="/api/auth", tags=["sign-in"])


class Login(BaseModel):
    username: str
    password: str


@router.post("/login")
def login(body: Login, response: Response):
    con = core.connect()
    try:
        u = core.q(con, "SELECT * FROM users WHERE username = ?", (body.username.strip().lower(),), one=True)
    finally:
        con.close()
    if u is None or not verify_password(body.password, u["password_hash"]):
        raise HTTPException(401, "Wrong username or password.")
    response.set_cookie(COOKIE, sign(u["user_id"]), httponly=True, samesite="lax", secure=SECURE, max_age=7 * 24 * 3600)
    return {k: u[k] for k in ("user_id", "username", "role", "display_name", "customer_id")}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE, httponly=True, samesite="lax", secure=SECURE)
    return {"ok": True}


@router.get("/me")
def me(request: Request):
    if request.state.user is None:
        raise HTTPException(401, "Please sign in.")
    return request.state.user
