"""Kaspi shop information system: FastAPI backend + React web interface.

Run:   uvicorn main:app --port 8000      then open http://127.0.0.1:8000
API docs (Swagger) are at http://127.0.0.1:8000/docs
"""
import subprocess
import sys
from typing import Optional

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import auth
import core
import ai_chat
import crm
import shop

app = FastAPI(title="Kaspi shop information system", version="2.0",
              description="Order import, pack queue, margin, forecast-based reorder and KPI dashboard.")
# the Vite dev server (npm run dev) runs on another port
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
                   allow_methods=["*"], allow_headers=["*"], allow_credentials=True)
auth.install(app)              # sign-in and roles: every /api/* call is checked against auth.RULES
for module in (auth, shop, crm, ai_chat):
    app.include_router(module.router)


def get_con():
    con = core.connect()
    try:
        yield con
    finally:
        con.close()


@app.exception_handler(core.NotFound)
def not_found(_, exc):
    return JSONResponse(status_code=404, content={"detail": str(exc)})


def result(ok_msg):
    ok, msg = ok_msg
    return {"ok": ok, "message": msg}


class Scan(BaseModel):
    scanned: str


class Resolve(BaseModel):
    action: str  # retry | cancel


class Draft(BaseModel):
    lines: dict[int, int]  # product_id -> qty


# ---------------------------------------------------------------- API
@app.get("/api/meta", tags=["general"])
def meta(con=Depends(get_con)):
    return core.meta(con)


@app.get("/api/dashboard", tags=["dashboard"])
def dashboard(days: str = "30", con=Depends(get_con)):
    return core.dashboard(con, days)


@app.post("/api/import", tags=["1 import"])
async def import_orders(file: Optional[UploadFile] = File(None), con=Depends(get_con)):
    text = (await file.read()).decode("utf-8-sig") if file and file.filename else core.sample_import_text()
    return {"results": core.import_orders(con, text)}


@app.get("/api/queue", tags=["2 pack queue"])
def queue(con=Depends(get_con)):
    return core.queue(con)


@app.post("/api/pack/{oid}", tags=["2 pack queue"])
def pack(oid: int, body: Scan, con=Depends(get_con)):
    return result(core.pack(con, oid, body.scanned))


@app.post("/api/orders/{oid}/start-packing", tags=["2 pack queue"])
def start_packing(oid: int, con=Depends(get_con)):
    return result(core.start_packing(con, oid))


@app.post("/api/orders/{oid}/deliver", tags=["2 pack queue"])
def deliver(oid: int, con=Depends(get_con)):
    return result(core.mark_delivered(con, oid))


@app.get("/api/orders", tags=["2 pack queue"])
def orders(status: str = "", con=Depends(get_con)):
    return core.orders_list(con, status)


@app.post("/api/resolve/{oid}", tags=["2 pack queue"])
def resolve(oid: int, body: Resolve, con=Depends(get_con)):
    return result(core.resolve(con, oid, body.action))


@app.get("/api/orders/{oid}", tags=["3 margin"])
def order(oid: int, con=Depends(get_con)):
    return core.order_detail(con, oid)


@app.get("/api/products", tags=["3 margin"])
def products(flag: str = "", con=Depends(get_con)):
    return core.products(con, flag)


@app.get("/api/products/{sku}", tags=["3 margin"])
def product(sku: str, price: Optional[float] = None, con=Depends(get_con)):
    return core.product_detail(con, sku, price)


@app.get("/api/reorder", tags=["4 reorder"])
def reorder(con=Depends(get_con)):
    return core.reorder(con)


@app.post("/api/reorder/draft", tags=["4 reorder"])
def reorder_draft(body: Draft, con=Depends(get_con)):
    return result(core.create_drafts(con, body.lines))


@app.post("/api/po/{po_id}/{action}", tags=["4 reorder"])  # approve | reject | receive
def po_action(po_id: int, action: str, con=Depends(get_con)):
    return result(core.po_action(con, po_id, action))


@app.get("/api/suppliers", tags=["5 suppliers"])
def suppliers(con=Depends(get_con)):
    return core.suppliers(con)


@app.get("/api/suppliers/{sid}", tags=["5 suppliers"])
def supplier(sid: int, con=Depends(get_con)):
    return core.supplier_detail(con, sid)


@app.get("/api/alerts", tags=["5 suppliers"])
def alerts(con=Depends(get_con)):
    return core.alerts(con)


@app.post("/api/alerts/seen", tags=["5 suppliers"])
def alerts_seen(con=Depends(get_con)):
    return result(core.alerts_seen(con))


@app.get("/api/forecast", tags=["AI forecast"])
def forecast(con=Depends(get_con)):
    return core.forecast(con)


@app.get("/api/sql", tags=["dashboard"])
def sql(con=Depends(get_con)):
    return core.sql_questions(con)


@app.post("/api/reset", tags=["general"])
def reset():
    """Rebuild shop.db from the seeded generator, so the demo can be run again."""
    run = subprocess.run([sys.executable, str(core.ROOT / "generate_data.py")], cwd=core.ROOT,
                         capture_output=True, text=True)
    if run.returncode:
        raise HTTPException(500, run.stderr[-500:])
    return {"ok": True, "message": "Demo data rebuilt."}


# ---------------------------------------------------------------- web interface (built React app)
DIST = core.ROOT / "web" / "dist"
if (DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/", include_in_schema=False)
def index():
    if not (DIST / "index.html").exists():
        return JSONResponse({"detail": "Web interface not built. Run: cd web && npm install && npm run build"}, 404)
    return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})  # a new build shows up on the next load


@app.get("/favicon.svg", include_in_schema=False)
def favicon():
    return FileResponse(DIST / "favicon.svg")


# PWA files: the app manifest, the service worker (must sit at the root to control the whole app) and icons
@app.get("/manifest.webmanifest", include_in_schema=False)
def manifest():
    return FileResponse(DIST / "manifest.webmanifest", media_type="application/manifest+json")


@app.get("/sw.js", include_in_schema=False)
def service_worker():
    return FileResponse(DIST / "sw.js", media_type="text/javascript", headers={"Cache-Control": "no-cache"})


@app.get("/apple-touch-icon.png", include_in_schema=False)
def apple_touch_icon():
    return FileResponse(DIST / "apple-touch-icon.png")


if (DIST / "icons").exists():
    app.mount("/icons", StaticFiles(directory=DIST / "icons"), name="icons")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
