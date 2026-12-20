"""J-Stock FastAPI backend server.

Run from project root:
    uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
Or from backend/:
    uvicorn main:app --reload --host 127.0.0.1 --port 8000
"""
from datetime import date, datetime
from decimal import Decimal
import re
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import pymysql

try:
    from . import config, db, schemas, security
except ImportError:
    import config
    import db
    import schemas
    import security


app = FastAPI(
    title="J-Stock API",
    description="Backend API สำหรับระบบบริหารสต็อกและออกบิล J-Stock (4 บทบาท: admin, sales, account, warehouse | หน่วยตัดสต็อก: แพ็ค)",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Return both `error` (expected by src/api/client.js) and `detail` (FastAPI standard)
@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException):
    msg = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
    return JSONResponse(status_code=exc.status_code, content={"error": msg, "detail": msg})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    msg = "ข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง"
    return JSONResponse(
        status_code=422,
        content={"error": msg, "detail": exc.errors()},
    )


@app.exception_handler(pymysql.err.OperationalError)
async def db_operational_error_handler(_request: Request, exc: pymysql.err.OperationalError):
    msg = f"ไม่สามารถเชื่อมต่อฐานข้อมูล MySQL/MariaDB ({config.DB_NAME}) ได้: {exc.args[-1] if exc.args else exc}"
    return JSONResponse(status_code=503, content={"error": msg, "detail": msg})


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _to_float(val: Any) -> float:
    if isinstance(val, Decimal):
        return float(val)
    if val is None:
        return 0.0
    return float(val)


def _to_date_str(val: Any) -> str:
    if isinstance(val, (date, datetime)):
        return val.strftime("%Y-%m-%d")
    return str(val) if val else ""


def _next_prefixed_id(cur, table: str, column: str, prefix: str, width: int = 3) -> str:
    cur.execute(f"SELECT `{column}` AS code FROM `{table}`")
    pattern = re.compile(rf"^{re.escape(prefix)}(\d+)$")
    max_num = 0
    for row in cur.fetchall():
        m = pattern.match(str(row["code"]))
        if m:
            max_num = max(max_num, int(m.group(1)))
    return f"{prefix}{max_num + 1:0{width}d}"


def _ensure_category_id(cur, category_name: str) -> int:
    name = category_name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="กรุณาระบุหมวดหมู่สินค้า")
    cur.execute("SELECT id FROM categories WHERE name = %s", (name,))
    row = cur.fetchone()
    if row:
        return int(row["id"])
    cur.execute("INSERT INTO categories (name) VALUES (%s)", (name,))
    return int(cur.lastrowid)


def _calculate_vat_totals(subtotal: float, vat_type: str) -> tuple[float, float]:
    subtotal_r = round(subtotal, 2)
    if vat_type == "Exclude 7%":
        vat_amount = round(subtotal_r * 0.07, 2)
        grand_total = round(subtotal_r + vat_amount, 2)
    elif vat_type == "Include 7%":
        vat_amount = round(subtotal_r - (subtotal_r / 1.07), 2)
        grand_total = subtotal_r
    else:
        vat_amount = 0.0
        grand_total = subtotal_r
    return vat_amount, grand_total


# ---------------------------------------------------------------------------
# System & Auth Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health():
    ok, err = db.test_connection()
    return {
        "status": "ok" if ok else "degraded",
        "service": "J-Stock FastAPI",
        "database": config.DB_NAME,
        "dbConnected": ok,
        "error": err or None,
    }


@app.post("/api/init-db")
def init_db_endpoint():
    try:
        return db.init_database(force_reset=False)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"ไม่สามารถสร้างฐานข้อมูลได้: {exc}") from exc


@app.get("/api/bootstrap")
def bootstrap():
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            # Categories
            cur.execute("SELECT name FROM categories ORDER BY id ASC")
            categories = [r["name"] for r in cur.fetchall()]

            # Products
            cur.execute(
                """
                SELECT p.id, p.name, c.name AS category, p.unit, p.stock, p.exported, p.price
                FROM products p
                INNER JOIN categories c ON c.id = p.category_id
                ORDER BY p.id ASC
                """
            )
            product_map: dict[str, dict[str, Any]] = {}
            products: list[dict[str, Any]] = []
            for r in cur.fetchall():
                item = {
                    "id": r["id"],
                    "name": r["name"],
                    "category": r["category"],
                    "unit": r["unit"],
                    "stock": int(r["stock"]),
                    "exported": int(r["exported"]),
                    "price": _to_float(r["price"]),
                }
                products.append(item)
                product_map[r["id"]] = item

            # Customers
            cur.execute("SELECT id, name, vat_type, tax_id, phone, address FROM customers ORDER BY id ASC")
            customer_map: dict[str, dict[str, Any]] = {}
            customers: list[dict[str, Any]] = []
            for r in cur.fetchall():
                item = {
                    "id": r["id"],
                    "name": r["name"],
                    "vatType": r["vat_type"],
                    "taxId": r["tax_id"] or "",
                    "phone": r["phone"] or "-",
                    "address": r["address"] or "",
                }
                customers.append(item)
                customer_map[r["id"]] = item

            # Delivery notes lookup by order_id
            cur.execute("SELECT order_id, delivery_no FROM delivery_notes ORDER BY id ASC")
            delivery_no_map: dict[str, str] = {}
            for r in cur.fetchall():
                delivery_no_map[r["order_id"]] = r["delivery_no"]

            # Sales Orders (shaped to satisfy Account, Owner, Warehouse, Admin, and Sales tracking tabs)
            cur.execute(
                """
                SELECT
                  id, order_date, customer_id, product_id, unit,
                  ordered_qty, delivered_qty, shortage_qty, unit_price,
                  subtotal, vat_amount, grand_total,
                  payment_plan, total_terms, paid_installments,
                  paid_so_far, remaining_balance, delivery_status
                FROM sales_orders
                ORDER BY order_date DESC, created_at DESC, id DESC
                """
            )
            sales_orders: list[dict[str, Any]] = []
            for r in cur.fetchall():
                cust_obj = customer_map.get(
                    r["customer_id"],
                    {"id": r["customer_id"], "name": "-", "vatType": "No VAT", "taxId": "", "phone": "-", "address": ""},
                )
                prod_obj = product_map.get(
                    r["product_id"],
                    {
                        "id": r["product_id"],
                        "name": "-",
                        "category": "-",
                        "unit": r["unit"] or config.DEFAULT_UNIT,
                        "stock": 0,
                        "exported": 0,
                        "price": _to_float(r["unit_price"]),
                    },
                )
                total_terms = int(r["total_terms"])
                paid_installments = int(r["paid_installments"])
                grand_total = _to_float(r["grand_total"])
                paid_so_far = _to_float(r["paid_so_far"])
                remaining_balance = _to_float(r["remaining_balance"])
                remaining_terms = 0 if remaining_balance <= 0 else max(0, total_terms - paid_installments)

                sales_orders.append(
                    {
                        "id": r["id"],
                        "date": _to_date_str(r["order_date"]),
                        "deliveryNo": delivery_no_map.get(r["id"], f"DO-{r['id']}"),
                        "customerId": r["customer_id"],
                        "customer": cust_obj,
                        "customerName": cust_obj["name"],
                        "productId": r["product_id"],
                        "product": prod_obj,
                        "productName": prod_obj["name"],
                        "unit": r["unit"] or config.DEFAULT_UNIT,
                        "vatType": cust_obj["vatType"],
                        "orderQty": int(r["ordered_qty"]),
                        "canDeliverQty": int(r["delivered_qty"]),
                        "shortageQty": int(r["shortage_qty"]),
                        "backorderQty": int(r["shortage_qty"]),
                        "subtotal": _to_float(r["subtotal"]),
                        "vatAmount": _to_float(r["vat_amount"]),
                        "grandTotal": grand_total,
                        "totalAmount": grand_total,
                        "paymentPlan": r["payment_plan"],
                        "installments": total_terms,
                        "totalTerms": total_terms,
                        "paidInstallments": paid_installments,
                        "currentTerm": paid_installments,
                        "paidSoFar": paid_so_far,
                        "remainingBalance": remaining_balance,
                        "remainingTerms": remaining_terms,
                        "deliveryStatus": r["delivery_status"],
                    }
                )

            # Quotations
            cur.execute(
                """
                SELECT q.id, q.quotation_no, q.customer_id, c.name AS customer_name,
                       q.sales_user_id, q.subtotal, q.vat_amount, q.grand_total,
                       q.status, q.created_at
                FROM quotations q
                LEFT JOIN customers c ON c.id = q.customer_id
                ORDER BY q.id DESC
                """
            )
            quotations = [
                {
                    "id": r["id"],
                    "quotationNo": r["quotation_no"],
                    "customerId": r["customer_id"],
                    "customerName": r["customer_name"] or "-",
                    "salesUserId": r["sales_user_id"],
                    "subtotal": _to_float(r["subtotal"]),
                    "vatAmount": _to_float(r["vat_amount"]),
                    "grandTotal": _to_float(r["grand_total"]),
                    "status": r["status"],
                    "date": _to_date_str(r["created_at"]),
                }
                for r in cur.fetchall()
            ]

            # Receipts
            cur.execute(
                "SELECT id, receipt_no, order_id, term_number, amount, paid_date FROM receipts ORDER BY id DESC"
            )
            receipts = [
                {
                    "id": r["id"],
                    "receiptNo": r["receipt_no"],
                    "orderId": r["order_id"],
                    "termNumber": int(r["term_number"]),
                    "amount": _to_float(r["amount"]),
                    "paidDate": _to_date_str(r["paid_date"]),
                }
                for r in cur.fetchall()
            ]

            # Purchase Orders
            cur.execute(
                """
                SELECT po.po_no, po.supplier, po.product_id, p.name AS product_name,
                       po.unit, po.ordered_qty, po.unit_cost, po.status,
                       po.invoice_ref, po.received_qty, po.received_by, po.received_date
                FROM purchase_orders po
                LEFT JOIN products p ON p.id = po.product_id
                ORDER BY po.created_at DESC, po.po_no DESC
                """
            )
            purchase_orders = [
                {
                    "poId": r["po_no"],
                    "supplier": r["supplier"],
                    "productId": r["product_id"],
                    "productName": r["product_name"] or "-",
                    "unit": r["unit"] or config.DEFAULT_UNIT,
                    "orderedQty": int(r["ordered_qty"]),
                    "unitCost": _to_float(r["unit_cost"]),
                    "status": r["status"],
                    "invoiceRef": r["invoice_ref"] or "",
                    "receivedQty": int(r["received_qty"]),
                    "receivedBy": r["received_by"] or "",
                    "receivedDate": _to_date_str(r["received_date"]),
                }
                for r in cur.fetchall()
            ]

            # Users
            cur.execute("SELECT id, username, role, active FROM users ORDER BY id ASC")
            users = [
                {
                    "id": r["id"],
                    "username": r["username"],
                    "role": r["role"],
                    "active": bool(r["active"]),
                }
                for r in cur.fetchall()
            ]

    return {
        "products": products,
        "categories": categories,
        "customers": customers,
        "salesOrders": sales_orders,
        "quotations": quotations,
        "receipts": receipts,
        "purchaseOrders": purchase_orders,
        "users": users,
    }


@app.post("/api/auth/login")
def login(payload: schemas.LoginRequest):
    username = payload.username.strip()
    password = payload.password.strip()
    if not username or not password:
        raise HTTPException(status_code=400, detail="กรุณากรอกชื่อผู้ใช้งานและรหัสผ่าน")

    with db.get_conn() as conn:
        with conn.cursor() as cur:
            if payload.role:
                cur.execute(
                    """
                    SELECT id, username, password_hash, role, active
                    FROM users
                    WHERE LOWER(username) = LOWER(%s) AND role = %s
                    LIMIT 1
                    """,
                    (username, payload.role),
                )
            else:
                cur.execute(
                    """
                    SELECT id, username, password_hash, role, active
                    FROM users
                    WHERE LOWER(username) = LOWER(%s)
                    ORDER BY active DESC, id ASC
                    LIMIT 1
                    """,
                    (username,),
                )
            user = cur.fetchone()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="ไม่พบบัญชีผู้ใช้งานนี้ในระบบ",
        )
    if not bool(user["active"]):
        raise HTTPException(
            status_code=403,
            detail="บัญชีผู้ใช้งานนี้ถูกระงับการใช้งานชั่วคราว",
        )
    if not security.verify_password(password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="รหัสผ่านไม่ถูกต้อง")

    return {
        "id": user["id"],
        "username": user["username"],
        "role": user["role"],
        "active": bool(user["active"]),
        "isSuperUser": user["role"] == "admin",
    }


# ---------------------------------------------------------------------------
# Products & Categories
# ---------------------------------------------------------------------------
@app.post("/api/products")
def create_product(payload: schemas.ProductCreate):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cat_id = _ensure_category_id(cur, payload.category)
            new_id = _next_prefixed_id(cur, "products", "id", "JST-", width=3)
            unit = (payload.unit or config.DEFAULT_UNIT).strip() or config.DEFAULT_UNIT
            cur.execute(
                """
                INSERT INTO products (id, name, category_id, unit, stock, exported, price)
                VALUES (%s, %s, %s, %s, %s, 0, %s)
                """,
                (new_id, payload.name.strip(), cat_id, unit, payload.stock, round(payload.price, 2)),
            )
    return {
        "id": new_id,
        "name": payload.name.strip(),
        "category": payload.category.strip(),
        "unit": unit,
        "stock": payload.stock,
        "exported": 0,
        "price": round(payload.price, 2),
    }


@app.put("/api/products/{product_id}")
def update_product(product_id: str, payload: schemas.ProductUpdate):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, unit FROM products WHERE id = %s", (product_id,))
            existing = cur.fetchone()
            if not existing:
                raise HTTPException(status_code=404, detail=f"ไม่พบสินค้า {product_id}")

            cat_id = _ensure_category_id(cur, payload.category)
            unit = (payload.unit or existing["unit"] or config.DEFAULT_UNIT).strip()
            cur.execute(
                """
                UPDATE products
                SET name = %s, category_id = %s, unit = %s, stock = %s, exported = %s, price = %s
                WHERE id = %s
                """,
                (
                    payload.name.strip(),
                    cat_id,
                    unit,
                    payload.stock,
                    payload.exported,
                    round(payload.price, 2),
                    product_id,
                ),
            )
    return {
        "id": product_id,
        "name": payload.name.strip(),
        "category": payload.category.strip(),
        "unit": unit,
        "stock": payload.stock,
        "exported": payload.exported,
        "price": round(payload.price, 2),
    }


@app.post("/api/products/{product_id}/restock")
def restock_product(product_id: str, payload: schemas.RestockRequest):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, name, stock, unit FROM products WHERE id = %s FOR UPDATE", (product_id,))
            prod = cur.fetchone()
            if not prod:
                raise HTTPException(status_code=404, detail=f"ไม่พบสินค้า {product_id}")
            new_stock = int(prod["stock"]) + int(payload.qty)
            cur.execute("UPDATE products SET stock = %s WHERE id = %s", (new_stock, product_id))
    return {
        "id": product_id,
        "name": prod["name"],
        "unit": prod["unit"] or config.DEFAULT_UNIT,
        "addedQty": payload.qty,
        "stock": new_stock,
    }


@app.delete("/api/products/{product_id}")
def delete_product(product_id: str):
    try:
        with db.get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM products WHERE id = %s", (product_id,))
                if cur.rowcount == 0:
                    raise HTTPException(status_code=404, detail=f"ไม่พบสินค้า {product_id}")
    except pymysql.err.IntegrityError as exc:
        if exc.args and exc.args[0] == 1451:
            raise HTTPException(
                status_code=409,
                detail="ไม่สามารถลบสินค้านี้ได้ เนื่องจากมีประวัติในบิลขายหรือใบสั่งซื้อแล้ว",
            ) from exc
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"deleted": True, "id": product_id}


@app.post("/api/categories/rename")
def rename_category(payload: schemas.RenameCategoryRequest):
    old_name = payload.oldName.strip()
    new_name = payload.newName.strip()
    if not old_name or not new_name:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อหมวดหมู่เดิมและชื่อใหม่")

    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM categories WHERE name = %s", (old_name,))
            target = cur.fetchone()
            if not target:
                raise HTTPException(status_code=404, detail=f"ไม่พบหมวดหมู่ '{old_name}'")

            cur.execute(
                "SELECT id FROM categories WHERE LOWER(name) = LOWER(%s) AND id != %s",
                (new_name, target["id"]),
            )
            if cur.fetchone():
                raise HTTPException(status_code=409, detail=f"หมวดหมู่ '{new_name}' มีอยู่แล้ว")

            cur.execute("UPDATE categories SET name = %s WHERE id = %s", (new_name, target["id"]))
    return {"oldName": old_name, "newName": new_name}


# ---------------------------------------------------------------------------
# Customers
# ---------------------------------------------------------------------------
@app.post("/api/customers")
def create_customer(payload: schemas.CustomerCreate):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            new_id = _next_prefixed_id(cur, "customers", "id", "C", width=3)
            cur.execute(
                """
                INSERT INTO customers (id, name, vat_type, tax_id, phone, address)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    new_id,
                    payload.name.strip(),
                    payload.vatType,
                    payload.taxId.strip(),
                    payload.phone.strip() or "-",
                    payload.address.strip(),
                ),
            )
    return {
        "id": new_id,
        "name": payload.name.strip(),
        "vatType": payload.vatType,
        "taxId": payload.taxId.strip(),
        "phone": payload.phone.strip() or "-",
        "address": payload.address.strip(),
    }


@app.put("/api/customers/{customer_id}")
def update_customer(customer_id: str, payload: schemas.CustomerUpdate):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, tax_id, address FROM customers WHERE id = %s", (customer_id,))
            existing = cur.fetchone()
            if not existing:
                raise HTTPException(status_code=404, detail=f"ไม่พบลูกค้า {customer_id}")
            tax_id = existing["tax_id"] if payload.taxId is None else payload.taxId.strip()
            address = existing["address"] if payload.address is None else payload.address.strip()
            cur.execute(
                """
                UPDATE customers
                SET name = %s, vat_type = %s, tax_id = %s, phone = %s, address = %s
                WHERE id = %s
                """,
                (
                    payload.name.strip(),
                    payload.vatType,
                    tax_id,
                    payload.phone.strip() or "-",
                    address,
                    customer_id,
                ),
            )
    return {
        "id": customer_id,
        "name": payload.name.strip(),
        "vatType": payload.vatType,
        "taxId": tax_id,
        "phone": payload.phone.strip() or "-",
        "address": address,
    }


@app.delete("/api/customers/{customer_id}")
def delete_customer(customer_id: str):
    try:
        with db.get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM customers WHERE id = %s", (customer_id,))
                if cur.rowcount == 0:
                    raise HTTPException(status_code=404, detail=f"ไม่พบลูกค้า {customer_id}")
    except pymysql.err.IntegrityError as exc:
        if exc.args and exc.args[0] == 1451:
            raise HTTPException(
                status_code=409,
                detail="ไม่สามารถลบลูกค้านี้ได้ เนื่องจากมีประวัติใบเสนอราคาหรือบิลขายแล้ว",
            ) from exc
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"deleted": True, "id": customer_id}


# ---------------------------------------------------------------------------
# Quotations & Sales Orders (deducts stock in unit "แพ็ค")
# ---------------------------------------------------------------------------
@app.post("/api/quotations")
def create_quotation(payload: schemas.QuotationCreate):
    today = date.today()
    ym = today.strftime("%Y%m")
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM customers WHERE id = %s", (payload.customerId,))
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail=f"ไม่พบลูกค้า {payload.customerId}")

            sales_user_id = payload.salesUserId
            if sales_user_id:
                cur.execute("SELECT id FROM users WHERE id = %s", (sales_user_id,))
                if not cur.fetchone():
                    sales_user_id = None

            quotation_no = _next_prefixed_id(cur, "quotations", "quotation_no", f"QT-{ym}-", width=3)
            cur.execute(
                """
                INSERT INTO quotations (quotation_no, customer_id, sales_user_id, subtotal, vat_amount, grand_total, status)
                VALUES (%s, %s, %s, %s, %s, %s, 'รอลูกค้ายืนยัน')
                """,
                (
                    quotation_no,
                    payload.customerId,
                    sales_user_id,
                    round(payload.subtotal, 2),
                    round(payload.vatAmount, 2),
                    round(payload.grandTotal, 2),
                ),
            )
    return {
        "quotationNo": quotation_no,
        "customerId": payload.customerId,
        "subtotal": round(payload.subtotal, 2),
        "vatAmount": round(payload.vatAmount, 2),
        "grandTotal": round(payload.grandTotal, 2),
    }


@app.post("/api/sales-orders")
def create_sales_order(payload: schemas.SalesOrderCreate):
    today = date.today()
    yymm = today.strftime("%y%m")

    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, name, vat_type FROM customers WHERE id = %s", (payload.customerId,))
            customer = cur.fetchone()
            if not customer:
                raise HTTPException(status_code=404, detail=f"ไม่พบลูกค้า {payload.customerId}")

            cur.execute(
                "SELECT id, name, unit, stock, exported, price FROM products WHERE id = %s FOR UPDATE",
                (payload.productId,),
            )
            product = cur.fetchone()
            if not product:
                raise HTTPException(status_code=404, detail=f"ไม่พบสินค้า {payload.productId}")

            available_stock = int(product["stock"])
            ordered_qty = int(payload.orderedQty)
            delivered_qty = min(ordered_qty, available_stock)
            shortage_qty = max(0, ordered_qty - available_stock)
            unit_name = product["unit"] or config.DEFAULT_UNIT
            unit_price = _to_float(product["price"])

            subtotal = round(ordered_qty * unit_price, 2)
            vat_amount, grand_total = _calculate_vat_totals(subtotal, customer["vat_type"])

            total_terms = 1 if payload.paymentPlan == "full" else (2 if payload.paymentPlan == "split2" else 3)
            # ออกใบวางบิลใหม่ยังไม่ถือว่าชำระเงิน — ต้องรอฝ่ายบัญชี/แอดมินยืนยันรับชำระก่อนจึงจะออกใบเสร็จ (RC)
            paid_installments = 0
            paid_so_far = 0.0
            remaining_balance = grand_total
            delivery_status = "ค้างส่งบางส่วน" if shortage_qty > 0 else "ส่งครบแล้ว"

            order_id = _next_prefixed_id(cur, "sales_orders", "id", f"INV-{yymm}-", width=4)
            delivery_no = _next_prefixed_id(cur, "delivery_notes", "delivery_no", f"DO-{yymm}-", width=4)

            # ตัดสต็อกสินค้าตามจำนวนที่ส่งได้จริง (หน่วย: แพ็ค)
            cur.execute(
                "UPDATE products SET stock = stock - %s, exported = exported + %s WHERE id = %s",
                (delivered_qty, delivered_qty, payload.productId),
            )

            cur.execute(
                """
                INSERT INTO sales_orders (
                  id, order_date, customer_id, product_id, unit,
                  ordered_qty, delivered_qty, shortage_qty, unit_price,
                  subtotal, vat_amount, grand_total,
                  payment_plan, total_terms, paid_installments,
                  paid_so_far, remaining_balance, delivery_status
                ) VALUES (
                  %s, %s, %s, %s, %s,
                  %s, %s, %s, %s,
                  %s, %s, %s,
                  %s, %s, %s,
                  %s, %s, %s
                )
                """,
                (
                    order_id,
                    today,
                    payload.customerId,
                    payload.productId,
                    unit_name,
                    ordered_qty,
                    delivered_qty,
                    shortage_qty,
                    unit_price,
                    subtotal,
                    vat_amount,
                    grand_total,
                    payload.paymentPlan,
                    total_terms,
                    paid_installments,
                    paid_so_far,
                    remaining_balance,
                    delivery_status,
                ),
            )

            cur.execute(
                """
                INSERT INTO delivery_notes (
                  delivery_no, order_id, product_id, unit,
                  ordered_qty, delivered_qty, shortage_qty, status, issued_date
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    delivery_no,
                    order_id,
                    payload.productId,
                    unit_name,
                    ordered_qty,
                    delivered_qty,
                    shortage_qty,
                    delivery_status,
                    today,
                ),
            )

            receipt_no = None

    return {
        "orderId": order_id,
        "deliveryNo": delivery_no,
        "receiptNo": receipt_no,
        "unit": unit_name,
        "orderedQty": ordered_qty,
        "deliveredQty": delivered_qty,
        "shortageQty": shortage_qty,
        "subtotal": subtotal,
        "vatAmount": vat_amount,
        "grandTotal": grand_total,
        "paidInstallments": paid_installments,
        "totalTerms": total_terms,
        "paidSoFar": paid_so_far,
        "remainingBalance": remaining_balance,
        "deliveryStatus": delivery_status,
    }


@app.post("/api/sales-orders/{order_id}/pay")
def pay_sales_order(order_id: str, payload: schemas.SalesOrderPayRequest):
    today = date.today()
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT so.*, c.name AS customer_name, c.vat_type
                FROM sales_orders so
                INNER JOIN customers c ON c.id = so.customer_id
                WHERE so.id = %s
                FOR UPDATE
                """,
                (order_id,),
            )
            order = cur.fetchone()
            if not order:
                raise HTTPException(status_code=404, detail=f"ไม่พบบิลขาย {order_id}")

            remaining_balance = _to_float(order["remaining_balance"])
            total_terms = int(order["total_terms"])
            paid_installments = int(order["paid_installments"])
            paid_so_far = _to_float(order["paid_so_far"])

            if remaining_balance <= 0 or paid_installments >= total_terms:
                raise HTTPException(status_code=400, detail="บิลนี้ชำระครบปิดยอดแล้ว")

            next_term = paid_installments + 1
            remaining_terms_before = max(1, total_terms - paid_installments)

            if payload.amount is not None:
                pay_amount = round(min(float(payload.amount), remaining_balance), 2)
            elif next_term >= total_terms:
                pay_amount = remaining_balance
            else:
                pay_amount = round(remaining_balance / remaining_terms_before, 2)

            new_paid_so_far = round(paid_so_far + pay_amount, 2)
            new_remaining = round(max(0.0, _to_float(order["grand_total"]) - new_paid_so_far), 2)
            new_paid_installments = total_terms if new_remaining <= 0 else next_term

            receipt_no = _next_prefixed_id(cur, "receipts", "receipt_no", "RC-", width=4)
            cur.execute(
                """
                INSERT INTO receipts (receipt_no, order_id, term_number, amount, paid_date)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (receipt_no, order_id, new_paid_installments, pay_amount, today),
            )
            cur.execute(
                """
                UPDATE sales_orders
                SET paid_installments = %s, paid_so_far = %s, remaining_balance = %s
                WHERE id = %s
                """,
                (new_paid_installments, new_paid_so_far, new_remaining, order_id),
            )

    return {
        "receiptNo": receipt_no,
        "invoiceId": order_id,
        "customer": order["customer_name"],
        "vatType": order["vat_type"],
        "paidTerm": f"{new_paid_installments} / {total_terms}",
        "termNumber": new_paid_installments,
        "totalTerms": total_terms,
        "amount": pay_amount,
        "paidSoFar": new_paid_so_far,
        "remainingBalance": new_remaining,
    }


@app.post("/api/sales-orders/{order_id}/deliver-backorder")
def deliver_sales_order_backorder(order_id: str):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM sales_orders WHERE id = %s FOR UPDATE", (order_id,))
            order = cur.fetchone()
            if not order:
                raise HTTPException(status_code=404, detail=f"ไม่พบออเดอร์ {order_id}")

            shortage_qty = int(order["shortage_qty"])
            if shortage_qty <= 0:
                raise HTTPException(status_code=400, detail="ออเดอร์นี้จัดส่งครบแล้ว ไม่มีสินค้าค้างส่ง")

            cur.execute(
                "SELECT id, name, stock FROM products WHERE id = %s FOR UPDATE",
                (order["product_id"],),
            )
            product = cur.fetchone()
            if not product:
                raise HTTPException(status_code=404, detail=f"ไม่พบสินค้า {order['product_id']}")

            available_stock = int(product["stock"])
            if available_stock <= 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"สินค้า {product['name']} ในคลังคงเหลือ 0 แพ็ค กรุณารับสินค้าเข้าคลังก่อนจัดส่งส่วนที่ค้าง",
                )

            send_now = min(shortage_qty, available_stock)
            new_delivered = int(order["delivered_qty"]) + send_now
            new_shortage = max(0, shortage_qty - send_now)
            new_status = "ส่งครบแล้ว" if new_shortage == 0 else "ค้างส่งบางส่วน"

            # ตัดสต็อกเฉพาะจำนวนที่ส่งตามเพิ่ม (ไม่คิดเงินซ้ำบนบิลเดิม)
            cur.execute(
                "UPDATE products SET stock = stock - %s, exported = exported + %s WHERE id = %s",
                (send_now, send_now, order["product_id"]),
            )
            cur.execute(
                """
                UPDATE sales_orders
                SET delivered_qty = %s, shortage_qty = %s, delivery_status = %s
                WHERE id = %s
                """,
                (new_delivered, new_shortage, new_status, order_id),
            )
            cur.execute(
                """
                UPDATE delivery_notes
                SET delivered_qty = %s, shortage_qty = %s, status = %s
                WHERE order_id = %s
                """,
                (new_delivered, new_shortage, new_status, order_id),
            )

    return {
        "orderId": order_id,
        "sentNow": send_now,
        "deliveredQty": new_delivered,
        "shortageQty": new_shortage,
        "deliveryStatus": new_status,
    }


@app.post("/api/sales-orders/{order_id}/confirm-delivery")
def confirm_sales_order_delivery(order_id: str):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, delivery_status FROM sales_orders WHERE id = %s FOR UPDATE", (order_id,))
            order = cur.fetchone()
            if not order:
                raise HTTPException(status_code=404, detail=f"ไม่พบออเดอร์ {order_id}")
            cur.execute(
                "UPDATE sales_orders SET delivery_status = 'ลูกค้ารับสินค้าแล้ว' WHERE id = %s",
                (order_id,),
            )
            cur.execute(
                "UPDATE delivery_notes SET status = 'ลูกค้ารับสินค้าแล้ว' WHERE order_id = %s",
                (order_id,),
            )
    return {"orderId": order_id, "deliveryStatus": "ลูกค้ารับสินค้าแล้ว"}


@app.delete("/api/sales-orders/{order_id}")
def delete_sales_order(order_id: str):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM sales_orders WHERE id = %s", (order_id,))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail=f"ไม่พบบิลขาย {order_id}")
    return {"deleted": True, "id": order_id}


# ---------------------------------------------------------------------------
# Purchase Orders & Goods Receipts (adds stock in unit "แพ็ค")
# ---------------------------------------------------------------------------
@app.post("/api/purchase-orders")
def create_purchase_order(payload: schemas.PurchaseOrderCreate):
    year = date.today().strftime("%Y")
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, name, unit, price FROM products WHERE id = %s", (payload.productId,))
            prod = cur.fetchone()
            if not prod:
                raise HTTPException(status_code=404, detail=f"ไม่พบสินค้า {payload.productId}")

            po_no = _next_prefixed_id(cur, "purchase_orders", "po_no", f"PO-{year}-", width=3)
            unit_cost = (
                round(float(payload.unitCost), 2)
                if payload.unitCost is not None
                else round(_to_float(prod["price"]) * 0.75, 2)
            )
            unit_name = prod["unit"] or config.DEFAULT_UNIT
            cur.execute(
                """
                INSERT INTO purchase_orders (
                  po_no, supplier, product_id, unit, ordered_qty, unit_cost, status
                ) VALUES (%s, %s, %s, %s, %s, %s, 'รอตรวจรับสินค้า')
                """,
                (po_no, payload.supplier.strip(), payload.productId, unit_name, payload.orderedQty, unit_cost),
            )
    return {
        "poId": po_no,
        "supplier": payload.supplier.strip(),
        "productId": payload.productId,
        "productName": prod["name"],
        "unit": unit_name,
        "orderedQty": payload.orderedQty,
        "unitCost": unit_cost,
        "status": "รอตรวจรับสินค้า",
    }


@app.post("/api/purchase-orders/{po_no}/receive")
def receive_purchase_order(po_no: str, payload: schemas.PurchaseOrderReceiveRequest):
    today = date.today()
    year = today.strftime("%Y")
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM purchase_orders WHERE po_no = %s FOR UPDATE", (po_no,))
            po = cur.fetchone()
            if not po:
                raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งซื้อ {po_no}")
            if po["status"] in ("รับสินค้าแล้ว", "ตรวจรับเข้าคลังแล้ว"):
                raise HTTPException(status_code=400, detail=f"ใบสั่งซื้อ {po_no} รับเข้าคลังเรียบร้อยแล้ว")

            received_qty = int(payload.receivedQty)
            invoice_ref = payload.invoiceRef.strip() or f"STOCK-IN-{po_no[-3:]}"
            unit_name = po["unit"] or config.DEFAULT_UNIT
            gr_no = _next_prefixed_id(cur, "goods_receipts", "gr_no", f"GR-{year}-", width=3)

            cur.execute(
                """
                UPDATE purchase_orders
                SET status = 'รับสินค้าแล้ว',
                    invoice_ref = %s,
                    received_qty = %s,
                    received_by = %s,
                    received_date = %s
                WHERE po_no = %s
                """,
                (invoice_ref, received_qty, payload.receivedBy, today, po_no),
            )
            cur.execute(
                """
                INSERT INTO goods_receipts (
                  gr_no, po_no, product_id, unit, invoice_ref,
                  received_qty, verified, received_by, received_date
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    gr_no,
                    po_no,
                    po["product_id"],
                    unit_name,
                    invoice_ref,
                    received_qty,
                    1 if payload.verified else 0,
                    payload.receivedBy,
                    today,
                ),
            )
            cur.execute(
                "UPDATE products SET stock = stock + %s WHERE id = %s",
                (received_qty, po["product_id"]),
            )
    return {
        "poId": po_no,
        "grNo": gr_no,
        "unit": unit_name,
        "receivedQty": received_qty,
        "status": "รับสินค้าแล้ว",
    }


@app.delete("/api/purchase-orders/{po_no}")
def delete_purchase_order(po_no: str):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM purchase_orders WHERE po_no = %s", (po_no,))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail=f"ไม่พบใบสั่งซื้อ {po_no}")
    return {"deleted": True, "poId": po_no}


# ---------------------------------------------------------------------------
# Users & Roles (admin, sales, account, warehouse)
# ---------------------------------------------------------------------------
@app.post("/api/users")
def create_user(payload: schemas.UserCreate):
    username = payload.username.strip()
    plain_password = (payload.password or "1234").strip() or "1234"
    password_hash = security.hash_password(plain_password)

    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id FROM users WHERE LOWER(username) = LOWER(%s) AND role = %s",
                (username, payload.role),
            )
            if cur.fetchone():
                raise HTTPException(status_code=409, detail="มีชื่อผู้ใช้งานนี้ในตำแหน่งที่เลือกอยู่แล้ว")

            new_id = _next_prefixed_id(cur, "users", "id", "U", width=3)
            cur.execute(
                """
                INSERT INTO users (id, username, password_hash, role, active)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (new_id, username, password_hash, payload.role, 1 if payload.active else 0),
            )
    return {
        "id": new_id,
        "username": username,
        "role": payload.role,
        "active": payload.active,
    }


@app.put("/api/users/{user_id}")
def update_user(user_id: str, payload: schemas.UserUpdate):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, username, role, active, password_hash FROM users WHERE id = %s", (user_id,))
            existing = cur.fetchone()
            if not existing:
                raise HTTPException(status_code=404, detail=f"ไม่พบผู้ใช้งาน {user_id}")

            new_username = payload.username.strip() if payload.username is not None else existing["username"]
            new_role = payload.role if payload.role is not None else existing["role"]
            new_active = payload.active if payload.active is not None else bool(existing["active"])
            new_hash = (
                security.hash_password(payload.password.strip())
                if payload.password and payload.password.strip()
                else existing["password_hash"]
            )

            try:
                cur.execute(
                    """
                    UPDATE users
                    SET username = %s, role = %s, active = %s, password_hash = %s
                    WHERE id = %s
                    """,
                    (new_username, new_role, 1 if new_active else 0, new_hash, user_id),
                )
            except pymysql.err.IntegrityError as exc:
                raise HTTPException(
                    status_code=409,
                    detail="ชื่อผู้ใช้งานนี้ซ้ำกับบัญชีอื่นในตำแหน่งเดียวกัน",
                ) from exc
    return {
        "id": user_id,
        "username": new_username,
        "role": new_role,
        "active": new_active,
    }


@app.delete("/api/users/{user_id}")
def delete_user(user_id: str):
    with db.get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS cnt FROM users")
            if cur.fetchone()["cnt"] <= 1:
                raise HTTPException(status_code=400, detail="ต้องมีผู้ใช้งานในระบบอย่างน้อย 1 บัญชี")
            cur.execute("DELETE FROM users WHERE id = %s", (user_id,))
            if cur.rowcount == 0:
                raise HTTPException(status_code=404, detail=f"ไม่พบผู้ใช้งาน {user_id}")
    return {"deleted": True, "id": user_id}
