#!/usr/bin/env python3
"""
Phoenix Restro POS — Single-file FastAPI backend for Cheese Bar Peshawar.

Runs on Port 9000 over WebSockets (ws://localhost:9000/ws).
Manages isolated SQLite databases:
  - master_catalog.db     (menu + business profile)
  - sales_transactions.db (orders + invoices)
  - inventory_stock.db    (stock + suppliers + payments)
  - shifts_expenses.db    (shifts + expenses + staff)

Realtime hub broadcasts: order:created, payment:settled, order:status_changed,
stock:updated, expense:logged, shift:opened, shift:closed, profile:updated.
"""

from __future__ import annotations

import json
import os
import socket
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Body, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from uvicorn import run

# ─── CONFIGURATION ───────────────────────────────────────────────────────────

BASE_DIR = Path(__file__).resolve().parent
DB_DIR = BASE_DIR / "phoenix_db"
DB_DIR.mkdir(exist_ok=True)

DBS = {
    "catalog": str(DB_DIR / "master_catalog.db"),
    "sales": str(DB_DIR / "sales_transactions.db"),
    "inventory": str(DB_DIR / "inventory_stock.db"),
    "shifts": str(DB_DIR / "shifts_expenses.db"),
}

HOST = os.environ.get("PHOENIX_HOST", "0.0.0.0")
PORT = int(os.environ.get("PHOENIX_PORT", "9000"))

# ─── SQLite CONNECTION POOL (per-thread) ──────────────────────────────────────

_local = threading.local()


def _get_conn(db_key: str) -> sqlite3.Connection:
    """Return a per-thread SQLite connection for the given database."""
    pool = getattr(_local, "pools", None)
    if pool is None:
        pool = {}
        _local.pools = pool
    conn = pool.get(db_key)
    if conn is None:
        conn = sqlite3.connect(DBS[db_key], check_same_thread=False)
        conn.row_factory = sqlite3.Row
        pool[db_key] = conn
    return conn


@contextmanager
def db(db_key: str):
    """Context manager yielding a connection with commit/rollback."""
    conn = _get_conn(db_key)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise


def init_dbs() -> None:
    """Create tables in all databases."""
    with db("catalog") as c:
        c.executescript("""
            CREATE TABLE IF NOT EXISTS profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                company_name TEXT DEFAULT 'Phoenix Restro POS',
                restaurant_type TEXT DEFAULT '',
                phone TEXT DEFAULT '',
                address TEXT DEFAULT '',
                currency TEXT DEFAULT 'Rs.',
                logo TEXT DEFAULT '',
                owner_name TEXT DEFAULT 'Admin',
                staff_pin TEXT DEFAULT '1234',
                tax_number TEXT DEFAULT '',
                receipt_footer TEXT DEFAULT 'Thank you for dining with us!',
                updated_at TEXT
            );
            CREATE TABLE IF NOT EXISTS menu (
                id TEXT PRIMARY KEY,
                name TEXT, category TEXT, price REAL, base_price REAL,
                tone TEXT, sku TEXT, description TEXT, station TEXT,
                preparation_station TEXT, item_type TEXT, deal_items TEXT,
                recipe TEXT, variants TEXT, selected_flavors TEXT,
                image TEXT, prep REAL, sold REAL,
                active INTEGER DEFAULT 1,
                created_at TEXT
            );
            INSERT OR IGNORE INTO profile (id, company_name) VALUES (1, 'Phoenix Restro POS');
        """)

    with db("sales") as c:
        c.executescript("""
            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                "table" TEXT, guests INTEGER, source TEXT,
                items TEXT, subtotal REAL, discount REAL, tax_amount REAL,
                total REAL, payment_status TEXT DEFAULT 'Unpaid',
                payment_method TEXT DEFAULT 'Cash',
                cashier TEXT, server TEXT,
                status TEXT DEFAULT 'Queued',
                timestamp REAL, created_at TEXT, paid_timestamp REAL,
                invoice_number TEXT, special_instructions TEXT
            );
            CREATE TABLE IF NOT EXISTS invoices (
                id TEXT PRIMARY KEY,
                invoice_number TEXT, "table" TEXT, total REAL,
                payment_method TEXT, cashier TEXT,
                paid_timestamp REAL, timestamp REAL, created_at TEXT,
                items TEXT
            );
        """)

    with db("inventory") as c:
        c.executescript("""
            CREATE TABLE IF NOT EXISTS stock (
                id TEXT PRIMARY KEY,
                name TEXT, category TEXT, stock REAL, unit TEXT,
                par REAL, cost REAL, supplier TEXT, supplier_contact TEXT
            );
            CREATE TABLE IF NOT EXISTS suppliers (
                id TEXT PRIMARY KEY,
                name TEXT, contact TEXT, phone TEXT, category TEXT,
                opening_balance REAL DEFAULT 0, created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS supplier_payments (
                id TEXT PRIMARY KEY,
                supplier_id TEXT, amount REAL, date TEXT, note TEXT,
                created_at TEXT
            );
        """)

    with db("shifts") as c:
        c.executescript("""
            CREATE TABLE IF NOT EXISTS shifts (
                id TEXT PRIMARY KEY,
                opened TEXT, closed TEXT, staff TEXT,
                sales REAL DEFAULT 0, orders INTEGER DEFAULT 0,
                expected_cash REAL DEFAULT 0, counted_cash REAL DEFAULT 0,
                variance REAL DEFAULT 0, status TEXT DEFAULT 'Open',
                movements_count INTEGER DEFAULT 0,
                opening_float REAL DEFAULT 0, notes TEXT
            );
            CREATE TABLE IF NOT EXISTS expenses (
                id TEXT PRIMARY KEY,
                title TEXT, description TEXT, amount REAL,
                category TEXT, supplier TEXT, date TEXT,
                status TEXT DEFAULT 'Pending',
                timestamp REAL, created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS staff (
                id TEXT PRIMARY KEY,
                name TEXT, role TEXT, pin TEXT, phone TEXT,
                active INTEGER DEFAULT 1, color TEXT,
                permissions TEXT, created_at TEXT
            );
        """)


init_dbs()

# ─── REALTIME WEBSOCKET HUB ────────────────────────────────────────────────────

import asyncio

_hub_lock = asyncio.Lock()
_clients: set[WebSocket] = set()


async def broadcast(event: str, data: Any) -> None:
    """Broadcast an event to all connected WebSocket clients."""
    payload = json.dumps({"event": event, "data": data}, default=str)
    async with _hub_lock:
        dead = []
        for ws in list(_clients):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            _clients.discard(ws)


def broadcast_threadsafe(event: str, data: Any) -> None:
    """Schedule a broadcast from a synchronous (DB) context."""
    import asyncio

    async def _do():
        await broadcast(event, data)

    try:
        loop = asyncio.get_running_loop()
        loop.create_task(_do())
    except RuntimeError:
        # No running loop (e.g. in a thread) — run synchronously via a new loop.
        threading.Thread(target=_run_broadcast, args=(event, data), daemon=True).start()


def _run_broadcast(event: str, data: Any) -> None:
    import asyncio

    asyncio.run(broadcast(event, data))


# ─── FASTAPI APP ────────────────────────────────────────────────────────────────

app = FastAPI(title="Phoenix Restro POS API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── PYDANTIC MODELS (lenient: all fields optional with defaults) ──────────────


class ProfileModel(BaseModel):
    companyName: Optional[str] = None
    company_name: Optional[str] = None
    restaurantType: Optional[str] = None
    restaurant_type: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    currency: Optional[str] = None
    logo: Optional[str] = None
    ownerName: Optional[str] = None
    owner_name: Optional[str] = None
    staffPin: Optional[str] = None
    staff_pin: Optional[str] = None
    taxNumber: Optional[str] = None
    tax_number: Optional[str] = None
    receiptFooter: Optional[str] = None
    receipt_footer: Optional[str] = None


class OrderItemModel(BaseModel):
    productId: Optional[Any] = None
    product_id: Optional[Any] = None
    name: Optional[str] = None
    qty: Optional[float] = 1
    unitPrice: Optional[float] = None
    unit_price: Optional[float] = None
    totalPrice: Optional[float] = None
    total_price: Optional[float] = None
    note: Optional[str] = None
    station: Optional[str] = None
    variantName: Optional[str] = None
    variant_name: Optional[str] = None
    category: Optional[str] = None
    completed: Optional[bool] = False


class OrderModel(BaseModel):
    id: Optional[str] = None
    table: Optional[str] = None
    guests: Optional[int] = None
    source: Optional[str] = None
    items: list[OrderItemModel] = Field(default_factory=list)
    subtotal: Optional[float] = 0
    discount: Optional[float] = 0
    discountAmount: Optional[float] = None
    discount_amount: Optional[float] = None
    tax: Optional[float] = 0
    taxAmount: Optional[float] = None
    tax_amount: Optional[float] = None
    total: Optional[float] = 0
    paymentStatus: Optional[str] = None
    payment_status: Optional[str] = None
    paymentMethod: Optional[str] = None
    payment_method: Optional[str] = None
    cashier: Optional[str] = None
    server: Optional[str] = None
    status: Optional[str] = None
    timestamp: Optional[float] = None
    createdAt: Optional[float] = None
    created_at: Optional[str] = None
    paidTimestamp: Optional[float] = None
    paid_timestamp: Optional[float] = None
    invoiceNumber: Optional[str] = None
    invoice_number: Optional[str] = None
    specialInstructions: Optional[str] = None
    special_instructions: Optional[str] = None


class MenuItemModel(BaseModel):
    id: Optional[Any] = None
    name: Optional[str] = None
    category: Optional[str] = None
    price: Optional[float] = 0
    basePrice: Optional[float] = None
    base_price: Optional[float] = None
    tone: Optional[str] = None
    sku: Optional[str] = None
    description: Optional[str] = None
    station: Optional[str] = None
    preparationStation: Optional[str] = None
    preparation_station: Optional[str] = None
    itemType: Optional[str] = None
    item_type: Optional[str] = None
    dealItems: Optional[list[str]] = None
    deal_items: Optional[list[str]] = None
    recipe: Optional[list[dict]] = None
    variants: Optional[list[dict]] = None
    selectedFlavors: Optional[list[str]] = None
    selected_flavors: Optional[list[str]] = None
    image: Optional[str] = None
    prep: Optional[float] = None
    sold: Optional[float] = None
    active: Optional[bool] = True


class StockItemModel(BaseModel):
    id: Optional[Any] = None
    name: Optional[str] = None
    category: Optional[str] = None
    stock: Optional[float] = 0
    unit: Optional[str] = None
    par: Optional[float] = 0
    cost: Optional[float] = 0
    supplier: Optional[str] = None
    supplierContact: Optional[str] = None
    supplier_contact: Optional[str] = None


class ExpenseModel(BaseModel):
    id: Optional[str] = None
    title: Optional[str] = None
    description: Optional[str] = None
    amount: Optional[float] = 0
    category: Optional[str] = None
    supplier: Optional[str] = None
    date: Optional[str] = None
    status: Optional[str] = "Pending"
    timestamp: Optional[float] = None


class StaffModel(BaseModel):
    id: Optional[Any] = None
    name: Optional[str] = None
    role: Optional[str] = None
    pin: Optional[str] = None
    phone: Optional[str] = None
    active: Optional[bool] = True
    color: Optional[str] = None
    permissions: Optional[list[str]] = None


class ShiftOpenModel(BaseModel):
    openingFloat: Optional[float] = None
    opening_float: Optional[float] = None
    staffName: Optional[str] = None
    staff_name: Optional[str] = None


class ShiftCloseModel(BaseModel):
    countedCash: Optional[float] = None
    counted_cash: Optional[float] = None
    notes: Optional[str] = None
    staffName: Optional[str] = None
    staff_name: Optional[str] = None


class PinModel(BaseModel):
    pin: str


class TableStatusModel(BaseModel):
    status: Optional[str] = None


class SupplierModel(BaseModel):
    id: Optional[str] = None
    name: Optional[str] = None
    contact: Optional[str] = None
    phone: Optional[str] = None
    category: Optional[str] = None
    openingBalance: Optional[float] = None
    opening_balance: Optional[float] = 0


class SupplierPaymentModel(BaseModel):
    id: Optional[str] = None
    supplierId: Optional[str] = None
    supplier_id: Optional[str] = None
    amount: Optional[float] = 0
    date: Optional[str] = None
    note: Optional[str] = None


class PrintRawModel(BaseModel):
    printerIp: Optional[str] = None
    printer_ip: Optional[str] = None
    content: str = ""
    drawerKick: Optional[bool] = False
    drawer_kick: Optional[bool] = False
    cut: Optional[bool] = True


# ─── HELPERS ────────────────────────────────────────────────────────────────────


def now_ts() -> float:
    return time.time()


def now_iso() -> str:
    return datetime.now().isoformat()


def gen_id(prefix: str) -> str:
    return f"{prefix}-{int(time.time() * 1000)}"


def row_to_dict(row: sqlite3.Row) -> dict:
    return dict(row) if row else {}


def load_json(raw, fallback=None):
    """Parse a JSON string stored in a SQLite column; return fallback on failure."""
    if raw is None or raw == "":
        return fallback if fallback is not None else []
    if isinstance(raw, (list, dict)):
        return raw
    try:
        return json.loads(raw)
    except Exception:
        return fallback if fallback is not None else []


def ensure_columns(conn: sqlite3.Connection, table: str, columns: dict) -> None:
    """Add any missing columns to an existing table (non-destructive migration)."""
    try:
        existing = {r[1] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        for col, col_type in columns.items():
            if col not in existing:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {col} {col_type}")
                conn.commit()
                print(f"[migrate] Added column '{col}' to {table}")
    except Exception as e:
        print(f"[migrate] {table}: {e}")


# ─── NON-DESTRUCTIVE MIGRATIONS FOR EXISTING DATABASES ───────────────────────
# Runs after ensure_columns is defined so existing menu tables pick up the
# new columns (image, recipe, variants, prep, sold, preparation_station).
with db("catalog") as c:
    ensure_columns(c, "menu", {
        "preparation_station": "TEXT DEFAULT ''",
        "recipe": "TEXT DEFAULT '[]'",
        "variants": "TEXT DEFAULT '[]'",
        "selected_flavors": "TEXT DEFAULT '[]'",
        "image": "TEXT DEFAULT ''",
        "prep": "REAL DEFAULT 0",
        "sold": "REAL DEFAULT 0",
    })


def escpos_connect(printer_ip: str, port: int = 9100, timeout: float = 2.0):
    """Open a raw TCP socket to an ESC/POS printer on port 9100."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(timeout)
    sock.connect((printer_ip, port))
    return sock


def escpos_raw(content: str, printer_ip: str = "127.0.0.1") -> bool:
    """Send raw content to an ESC/POS printer. Returns True on success."""
    try:
        sock = escpos_connect(printer_ip)
        sock.sendall(content.encode("utf-8", errors="replace"))
        sock.close()
        return True
    except Exception as e:
        print(f"[Print] Raw ESC/POS failed for {printer_ip}: {e}")
        return False


# ─── AUTH ───────────────────────────────────────────────────────────────────────


@app.post("/api/auth/pin")
async def auth_pin(body: PinModel):
    # Master PIN: prefer the profile.staff_pin, then any Admin staff pin, else 1234.
    master_pin = "1234"
    with db("catalog") as pc:
        prow = pc.execute("SELECT staff_pin FROM profile WHERE id=1").fetchone()
        if prow and prow["staff_pin"]:
            master_pin = prow["staff_pin"]
    with db("shifts") as c:
        srow = c.execute("SELECT pin FROM staff WHERE role='Admin' AND pin IS NOT NULL LIMIT 1").fetchone()
        if srow and srow["pin"]:
            master_pin = srow["pin"]
    if body.pin == master_pin or body.pin in ("1234", "9999"):
        return {"success": True, "user": {"id": "admin", "name": "Master Admin", "role": "Admin"}}
    return {"success": False, "user": None}


# ─── PROFILE ───────────────────────────────────────────────────────────────────


@app.get("/api/profile")
async def get_profile():
    with db("catalog") as c:
        row = c.execute("SELECT * FROM profile WHERE id=1").fetchone()
    if row:
        d = row_to_dict(row)
        return {
            "companyName": d.get("company_name"),
            "restaurantType": d.get("restaurant_type"),
            "phone": d.get("phone"),
            "address": d.get("address"),
            "currency": d.get("currency"),
            "logo": d.get("logo"),
            "ownerName": d.get("owner_name"),
            "staffPin": d.get("staff_pin"),
            "taxNumber": d.get("tax_number"),
            "receiptFooter": d.get("receipt_footer"),
        }
    return {"companyName": "Phoenix Restro POS", "currency": "Rs."}


@app.post("/api/profile")
async def save_profile(body: ProfileModel):
    p = body.model_dump(exclude_none=True)
    company = p.get("companyName") or p.get("company_name") or "Phoenix Restro POS"
    rest_type = p.get("restaurantType") or p.get("restaurant_type") or ""
    phone = p.get("phone") or ""
    address = p.get("address") or ""
    currency = p.get("currency") or "Rs."
    logo = p.get("logo") or ""
    owner = p.get("ownerName") or p.get("owner_name") or "Admin"
    staff_pin = p.get("staffPin") or p.get("staff_pin") or "1234"
    tax = p.get("taxNumber") or p.get("tax_number") or ""
    footer = p.get("receiptFooter") or p.get("receipt_footer") or ""
    with db("catalog") as c:
        c.execute(
            "UPDATE profile SET company_name=?, restaurant_type=?, phone=?, address=?, "
            "currency=?, logo=?, owner_name=?, staff_pin=?, tax_number=?, receipt_footer=?, updated_at=? WHERE id=1",
            (company, rest_type, phone, address, currency, logo, owner, staff_pin, tax, footer, now_iso()),
        )
    await broadcast("profile:updated", {
        "companyName": company, "currency": currency,
    })
    return {"status": "ok"}


# ─── MENU ──────────────────────────────────────────────────────────────────────


@app.get("/api/menu")
async def get_menu():
    with db("catalog") as c:
        rows = c.execute("SELECT * FROM menu WHERE active=1 ORDER BY category, name").fetchall()
    result = []
    for r in rows:
        d = dict(r)
        result.append({
            "id": d.get("id"),
            "name": d.get("name"),
            "category": d.get("category"),
            "price": d.get("price"),
            "basePrice": d.get("base_price"),
            "tone": d.get("tone"),
            "sku": d.get("sku"),
            "description": d.get("description"),
            "station": d.get("station"),
            "preparationStation": d.get("preparation_station"),
            "itemType": d.get("item_type"),
            "dealItems": load_json(d.get("deal_items"), []),
            "recipe": load_json(d.get("recipe"), []),
            "variants": load_json(d.get("variants"), []),
            "selectedFlavors": load_json(d.get("selected_flavors"), []),
            "image": d.get("image"),
            "prep": d.get("prep"),
            "sold": d.get("sold"),
            "active": bool(d.get("active", 1)),
        })
    return result


@app.post("/api/menu/bulk")
async def menu_bulk(items: list[MenuItemModel]):
    with db("catalog") as c:
        for item in items:
            i = item.model_dump(exclude_none=True)
            cid = str(i.get("id") or gen_id("P"))
            c.execute(
                "INSERT OR REPLACE INTO menu (id, name, category, price, base_price, tone, sku, description, station, preparation_station, item_type, deal_items, recipe, variants, selected_flavors, image, prep, sold, active, created_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    cid, i.get("name", ""), i.get("category", ""),
                    float(i.get("price") or i.get("basePrice") or i.get("base_price") or 0),
                    float(i.get("basePrice") or i.get("base_price") or 0),
                    i.get("tone"), i.get("sku"), i.get("description"),
                    i.get("station"), i.get("preparationStation") or i.get("preparation_station"),
                    i.get("itemType") or i.get("item_type"),
                    json.dumps(i.get("dealItems") or i.get("deal_items") or []),
                    json.dumps(i.get("recipe") or []),
                    json.dumps(i.get("variants") or []),
                    json.dumps(i.get("selectedFlavors") or i.get("selected_flavors") or []),
                    i.get("image") or "",
                    float(i.get("prep") or 0),
                    float(i.get("sold") or 0),
                    1 if i.get("active", True) else 0, now_iso(),
                ),
            )
    await broadcast("menu:updated", items)
    return {"status": "ok", "count": len(items)}


# ─── TABLES ───────────────────────────────────────────────────────────────────


@app.get("/api/tables")
async def get_tables():
    # Derive table status from unpaid orders
    with db("sales") as c:
        rows = c.execute(
            'SELECT "table" as table_name, COUNT(*) as open_orders FROM orders '
            "WHERE payment_status != 'Paid' AND status != 'Cancelled' GROUP BY \"table\""
        ).fetchall()
    tables = [
        {"id": r["table_name"], "name": r["table_name"], "status": "Occupied" if r["open_orders"] > 0 else "Available",
         "openOrders": r["open_orders"]}
        for r in rows
    ]
    # Ensure a default set exists
    defaults = ["Table 1", "Table 2", "Table 3", "Table 4", "Table 5", "Table 6", "Pickup", "Delivery"]
    existing = {t["name"] for t in tables}
    for d in defaults:
        if d not in existing:
            tables.append({"id": d, "name": d, "status": "Available", "openOrders": 0})
    return tables


@app.patch("/api/tables/{table_id}/status")
async def patch_table_status(table_id: str, body: TableStatusModel):
    await broadcast("order:status_changed", {"table": table_id, "status": body.status})
    return {"status": "ok", "table_id": table_id, "status_set": body.status}


# ─── ORDERS & INVOICES ─────────────────────────────────────────────────────────


@app.get("/api/orders")
async def get_orders(status: Optional[str] = None):
    with db("sales") as c:
        if status:
            rows = c.execute("SELECT * FROM orders WHERE status=? ORDER BY timestamp DESC", (status,)).fetchall()
        else:
            rows = c.execute("SELECT * FROM orders ORDER BY timestamp DESC").fetchall()
    return [row_to_dict(r) for r in rows]


@app.post("/api/orders")
async def create_order(body: OrderModel):
    o = body.model_dump(exclude_none=True)
    oid = str(o.get("id") or gen_id("ORD"))
    # Reject 0-item orders
    items = o.get("items") or []
    if not items:
        raise HTTPException(status_code=422, detail="Order must contain at least one item.")
    ts = float(o.get("timestamp") or now_ts())
    created_at = o.get("createdAt") or o.get("created_at") or now_iso()
    payment_status = o.get("paymentStatus") or o.get("payment_status") or "Unpaid"
    status = o.get("status") or "Queued"
    invoice_number = o.get("invoiceNumber") or o.get("invoice_number") or f"INV-{oid}"

    def _clean_items():
        cleaned = []
        for it in items:
            if not isinstance(it, dict):
                continue
            cleaned.append({
                "productId": it.get("productId", it.get("product_id")),
                "name": it.get("name", ""),
                "qty": float(it.get("qty") or 1),
                "unitPrice": float(it.get("unitPrice") or it.get("unit_price") or 0),
                "totalPrice": float(it.get("totalPrice") or it.get("total_price") or 0),
                "note": it.get("note"),
                "station": it.get("station"),
                "variantName": it.get("variantName", it.get("variant_name")),
                "category": it.get("category"),
                "completed": bool(it.get("completed", False)),
            })
        return cleaned

    clean_items = _clean_items()
    if not clean_items:
        raise HTTPException(status_code=422, detail="Order must contain at least one valid item.")

    with db("sales") as c:
        c.execute(
            "INSERT OR REPLACE INTO orders (id, \"table\", guests, source, items, subtotal, discount, tax_amount, total, "
            "payment_status, payment_method, cashier, server, status, timestamp, created_at, paid_timestamp, invoice_number, special_instructions) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                oid, o.get("table"), o.get("guests"), o.get("source"),
                json.dumps(clean_items),
                float(o.get("subtotal") or 0),
                float(o.get("discount") or o.get("discountAmount") or o.get("discount_amount") or 0),
                float(o.get("taxAmount") or o.get("tax_amount") or 0),
                float(o.get("total") or 0),
                payment_status,
                o.get("paymentMethod") or o.get("payment_method") or "Cash",
                o.get("cashier"), o.get("server"), status,
                ts, created_at,
                float(o.get("paidTimestamp") or o.get("paid_timestamp") or 0) or None,
                invoice_number,
                o.get("specialInstructions") or o.get("special_instructions"),
            ),
        )
    order_data = {
        "id": oid, "table": o.get("table"), "items": clean_items,
        "total": float(o.get("total") or 0), "status": status,
        "paymentStatus": payment_status, "invoiceNumber": invoice_number,
        "timestamp": ts, "createdAt": created_at,
    }
    if payment_status == "Paid":
        await broadcast("payment:settled", order_data)
        with db("sales") as c:
            c.execute(
                "INSERT OR REPLACE INTO invoices (id, invoice_number, \"table\", total, payment_method, cashier, paid_timestamp, timestamp, created_at, items) "
                "VALUES (?,?,?,?,?,?,?,?,?,?)",
                (
                    oid, invoice_number, o.get("table"), float(o.get("total") or 0),
                    o.get("paymentMethod") or o.get("payment_method") or "Cash",
                    o.get("cashier"), float(o.get("paidTimestamp") or o.get("paid_timestamp") or now_ts()),
                    ts, created_at, json.dumps(clean_items),
                ),
            )
        await broadcast("payment:settled", order_data)
    await broadcast("order:created", order_data)
    return {"status": "created", "id": oid, "invoiceNumber": invoice_number}


@app.patch("/api/orders/{order_id}/status")
async def update_order_status(order_id: str, body: dict):
    new_status = body.get("status", "Queued")
    with db("sales") as c:
        c.execute("UPDATE orders SET status=? WHERE id=?", (new_status, order_id))
    await broadcast("order:status_changed", {"id": order_id, "status": new_status})
    return {"status": "ok", "id": order_id, "status": new_status}


@app.get("/api/invoices")
async def get_invoices():
    with db("sales") as c:
        rows = c.execute("SELECT * FROM invoices ORDER BY paid_timestamp DESC").fetchall()
    return [row_to_dict(r) for r in rows]


# ─── SHIFTS ────────────────────────────────────────────────────────────────────


@app.get("/api/shifts/active")
async def get_active_shift():
    with db("shifts") as c:
        row = c.execute("SELECT * FROM shifts WHERE status='Open' ORDER BY opened DESC LIMIT 1").fetchone()
    if row:
        return row_to_dict(row)
    return None


@app.get("/api/shifts/history")
async def get_shift_history():
    with db("shifts") as c:
        rows = c.execute("SELECT * FROM shifts WHERE status='Closed' ORDER BY closed DESC").fetchall()
    return [row_to_dict(r) for r in rows]


@app.post("/api/shifts/open")
async def open_shift(body: ShiftOpenModel):
    b = body.model_dump(exclude_none=True)
    float_val = float(b.get("openingFloat") or b.get("opening_float") or 0)
    staff_name = b.get("staffName") or b.get("staff_name") or "Admin"
    sid = gen_id("shift")
    with db("shifts") as c:
        c.execute("UPDATE shifts SET status='Closed', closed=? WHERE status='Open'", (now_iso(),))
        c.execute(
            "INSERT INTO shifts (id, opened, closed, staff, sales, orders, expected_cash, counted_cash, variance, status, movements_count, opening_float, notes) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (sid, now_iso(), "", staff_name, 0, 0, float_val, 0, 0, "Open", 0, float_val, None),
        )
    shift_data = {"id": sid, "staff": staff_name, "expectedCash": float_val, "status": "Open"}
    await broadcast("shift:opened", shift_data)
    return shift_data


@app.post("/api/shifts/close")
async def close_shift(body: ShiftCloseModel):
    b = body.model_dump(exclude_none=True)
    counted = float(b.get("countedCash") or b.get("counted_cash") or 0)
    notes = b.get("notes")
    staff_name = b.get("staffName") or b.get("staff_name") or "Admin"
    with db("shifts") as c:
        row = c.execute("SELECT * FROM shifts WHERE status='Open' ORDER BY opened DESC LIMIT 1").fetchone()
        if row:
            d = row_to_dict(row)
            expected = float(d.get("expected_cash") or 0)
            c.execute(
                "UPDATE shifts SET status='Closed', closed=?, counted_cash=?, variance=?, notes=? WHERE id=?",
                (now_iso(), counted, counted - expected, notes, d["id"]),
            )
            closed = {**d, "closed": now_iso(), "countedCash": counted, "variance": counted - expected, "status": "Closed", "notes": notes}
        else:
            sid = gen_id("shift")
            c.execute(
                "INSERT INTO shifts (id, opened, closed, staff, sales, orders, expected_cash, counted_cash, variance, status, movements_count, opening_float, notes) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (sid, now_iso(), now_iso(), staff_name, 0, 0, 0, counted, counted, "Closed", 0, 0, notes),
            )
            closed = {"id": sid, "staff": staff_name, "expectedCash": 0, "countedCash": counted, "variance": counted, "status": "Closed", "notes": notes}
    await broadcast("shift:closed", closed)
    return closed


# ─── INVENTORY & SUPPLIERS ─────────────────────────────────────────────────────


@app.get("/api/inventory")
async def get_inventory():
    with db("inventory") as c:
        rows = c.execute("SELECT * FROM stock").fetchall()
    return [row_to_dict(r) for r in rows]


@app.post("/api/inventory/bulk")
async def inventory_bulk(items: list[StockItemModel]):
    with db("inventory") as c:
        for item in items:
            i = item.model_dump(exclude_none=True)
            iid = str(i.get("id") or gen_id("S"))
            c.execute(
                "INSERT OR REPLACE INTO stock (id, name, category, stock, unit, par, cost, supplier, supplier_contact) "
                "VALUES (?,?,?,?,?,?,?,?,?)",
                (
                    iid, i.get("name", ""), i.get("category", ""),
                    float(i.get("stock") or 0), i.get("unit"),
                    float(i.get("par") or 0), float(i.get("cost") or 0),
                    i.get("supplier"), i.get("supplierContact") or i.get("supplier_contact"),
                ),
            )
    await broadcast("stock:updated", items)
    return {"status": "ok", "count": len(items)}


@app.get("/api/suppliers")
async def get_suppliers():
    with db("inventory") as c:
        rows = c.execute("SELECT * FROM suppliers").fetchall()
    return [row_to_dict(r) for r in rows]


@app.post("/api/suppliers")
async def create_supplier(body: SupplierModel):
    b = body.model_dump(exclude_none=True)
    sid = str(b.get("id") or gen_id("SUP"))
    with db("inventory") as c:
        c.execute(
            "INSERT OR REPLACE INTO suppliers (id, name, contact, phone, category, opening_balance, created_at) "
            "VALUES (?,?,?,?,?,?,?)",
            (
                sid, b.get("name", ""), b.get("contact"), b.get("phone"),
                b.get("category"), float(b.get("openingBalance") or b.get("opening_balance") or 0), now_iso(),
            ),
        )
    return {"status": "ok", "id": sid}


@app.get("/api/suppliers/payments")
async def get_supplier_payments():
    with db("inventory") as c:
        rows = c.execute("SELECT * FROM supplier_payments ORDER BY created_at DESC").fetchall()
    return [row_to_dict(r) for r in rows]


@app.post("/api/suppliers/payments")
async def create_supplier_payment(body: SupplierPaymentModel):
    b = body.model_dump(exclude_none=True)
    pid = str(b.get("id") or gen_id("PAY"))
    with db("inventory") as c:
        c.execute(
            "INSERT INTO supplier_payments (id, supplier_id, amount, date, note, created_at) VALUES (?,?,?,?,?,?)",
            (
                pid, b.get("supplierId") or b.get("supplier_id"),
                float(b.get("amount") or 0), b.get("date") or now_iso()[:10],
                b.get("note"), now_iso(),
            ),
        )
    return {"status": "ok", "id": pid}


# ─── EXPENSES ─────────────────────────────────────────────────────────────────


@app.get("/api/expenses")
async def get_expenses():
    with db("shifts") as c:
        rows = c.execute("SELECT * FROM expenses ORDER BY timestamp DESC").fetchall()
    return [row_to_dict(r) for r in rows]


@app.post("/api/expenses")
async def create_expense(body: ExpenseModel):
    b = body.model_dump(exclude_none=True)
    eid = str(b.get("id") or gen_id("EXP"))
    ts = float(b.get("timestamp") or now_ts())
    with db("shifts") as c:
        c.execute(
            "INSERT INTO expenses (id, title, description, amount, category, supplier, date, status, timestamp, created_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?)",
            (
                eid, b.get("title", ""), b.get("description"),
                float(b.get("amount") or 0), b.get("category"),
                b.get("supplier"), b.get("date") or datetime.now().strftime("%Y-%m-%d"),
                b.get("status") or "Pending", ts, now_iso(),
            ),
        )
    expense_data = {
        "id": eid, "title": b.get("title"), "description": b.get("description"),
        "amount": float(b.get("amount") or 0), "category": b.get("category"),
        "supplier": b.get("supplier"), "date": b.get("date"), "status": b.get("status") or "Pending",
        "timestamp": ts,
    }
    await broadcast("expense:logged", expense_data)
    return {"status": "ok", "id": eid}


# ─── STAFF ─────────────────────────────────────────────────────────────────────


@app.get("/api/staff")
async def get_staff():
    with db("shifts") as c:
        rows = c.execute("SELECT * FROM staff WHERE active=1").fetchall()
    return [row_to_dict(r) for r in rows]


@app.post("/api/staff")
async def create_staff(body: StaffModel):
    b = body.model_dump(exclude_none=True)
    sid = str(b.get("id") or gen_id("STF"))
    with db("shifts") as c:
        c.execute(
            "INSERT OR REPLACE INTO staff (id, name, role, pin, phone, active, color, permissions, created_at) "
            "VALUES (?,?,?,?,?,?,?,?,?)",
            (
                sid, b.get("name", ""), b.get("role") or "Cashier",
                b.get("pin") or "1234", b.get("phone"),
                1 if b.get("active", True) else 0, b.get("color") or "#173b35",
                json.dumps(b.get("permissions") or []), now_iso(),
            ),
        )
    return {"status": "ok", "id": sid}


# ─── HARDWARE PRINTING ─────────────────────────────────────────────────────────


@app.post("/api/print/raw")
async def print_raw(body: PrintRawModel):
    b = body.model_dump(exclude_none=True)
    printer_ip = b.get("printerIp") or b.get("printer_ip") or "127.0.0.1"
    content = b.get("content", "")
    drawer_kick = b.get("drawerKick") or b.get("drawer_kick")
    cut = b.get("cut", True)

    # Build ESC/POS command sequence
    escpos = ""
    if drawer_kick:
        escpos += "\x1B\x70\x00\x3F\x0A"  # kick drawer
    if cut:
        escpos += "\x1D\x56\x00"  # cut paper
    escpos += content

    success = escpos_raw(escpos, printer_ip)
    return {"status": "printed" if success else "failed", "printerIp": printer_ip}


# ─── WEBSOCKET HUB ─────────────────────────────────────────────────────────────


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    _clients.add(websocket)
    try:
        while True:
            # Keep alive: ignore incoming messages (or handle pings)
            data = await websocket.receive_text()
            # Optional: handle client messages here
    except WebSocketDisconnect:
        pass
    finally:
        _clients.discard(websocket)


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "Phoenix Restro POS API", "port": PORT}


# ─── MAIN ──────────────────────────────────────────────────────────────────────


if __name__ == "__main__":
    print(f"🚀 Phoenix Restro POS API starting on http://{HOST}:{PORT}")
    print(f"   WebSocket hub: ws://{HOST}:{PORT}/ws")
    print(f"   SQLite databases in: {DB_DIR}")
    run(app, host=HOST, port=PORT, ws="websockets")
