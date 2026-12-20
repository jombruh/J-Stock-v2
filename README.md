# J-Stock — ระบบบริหารสต็อกและออกบิล

React + Vite (Frontend) · FastAPI (Backend) · MySQL/MariaDB (`jstock_db`)  
ธีมม่วง–ขาว | 4 บทบาท: `admin`, `sales`, `account`, `warehouse` | หน่วยตัดสต็อกหลัก: **แพ็ค**

## โครงสร้างโปรเจกต์
```text
J-Stock-v2/
├── frontend/               # หน้าบ้าน React + Vite (แยกจาก backend/ และ database/)
│   ├── src/                # โค้ดหน้าเว็บ (มี fallback mockData.js)
│   ├── public/
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── vite.config.js      # proxy /api -> http://127.0.0.1:8000
│   ├── .oxlintrc.json
│   └── .env.example
├── backend/                # หลังบ้าน FastAPI (http://127.0.0.1:8000)
│   ├── main.py             # API routes ทั้งหมดใต้ /api/*
│   ├── db.py               # การเชื่อมต่อ MySQL/MariaDB และ init-db
│   ├── schemas.py          # Pydantic request models
│   ├── security.py         # เข้ารหัสรหัสผ่าน PBKDF2-SHA256
│   ├── config.py           # โหลดค่าจาก .env
│   ├── requirements.txt
│   └── .env.example
├── database/
│   └── jstock_db.sql       # โครงสร้างฐานข้อมูล 10 ตาราง + ข้อมูลตัวอย่างชุดใหม่
├── .gitignore
└── README.md
```

## การเริ่มต้นใช้งาน

### 1. ฐานข้อมูล MySQL / MariaDB (XAMPP)
นำเข้าไฟล์ SQL ผ่าน phpMyAdmin, DBeaver หรือคำสั่ง:
```bash
mysql -u root -p < database/jstock_db.sql
```
หรือเปิด Backend แล้วกดปุ่ม **"สร้างตาราง DB (Init)"** บนหน้า Login (เรียก `POST /api/init-db`)

บัญชีเริ่มต้นใน `jstock_db` (บริษัท เจริญทรัพย์มั่งคั่ง จำกัด (สำนักงานใหญ่) — กรอกแค่ Username และ Password ระบบดึงสิทธิ์ให้อัตโนมัติ รหัสผ่านทุกบัญชี: **`1234`**):
| ID | Username | ชื่อ–นามสกุล (สมมุติ) | Role |
| :--- | :--- | :--- | :--- |
| `U501` | `admin` | กิตติศักดิ์ วัฒนากูล | `admin` |
| `U502` | `sales` | พิมพ์ชนก สุวรรณรัตน์ | `sales` |
| `U503` | `account` | วารุณี จันทร์เพ็ญ | `account` |
| `U504` | `warehouse` | ณัฐพล ศรีสุนทร | `warehouse` |

### 2. Backend (FastAPI — `http://127.0.0.1:8000`)
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate      # Windows (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env      # แก้ไข DB_USER / DB_PASSWORD ตามเครื่องของคุณ
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```
ตรวจสอบเอกสาร API (Swagger UI): `http://127.0.0.1:8000/docs`

### 3. Frontend (React + Vite)
```bash
cd frontend
npm install                 # (หากยังไม่มี node_modules)
copy .env.example .env      # ค่าเริ่มต้น VITE_API_TARGET=http://127.0.0.1:8000
npm run dev
```

### 4. รันทั้งหมดด้วย Docker Compose (แทน XAMPP)
```bash
docker compose up --build
```
- **Frontend (Vite):** `http://localhost:5173` (`--host 0.0.0.0`, proxy `/api/*` → `http://backend:8000`)
- **Backend (FastAPI):** `http://127.0.0.1:8000/docs` (เชื่อม `DB_HOST=db:3306`, fallback `127.0.0.1` เมื่อรันนอก Docker)
- **Database (MariaDB):** `jstock_db` (mount `database/jstock_db.sql` → `/docker-entrypoint-initdb.d/init.sql`, พอร์ต host `3307` กันชน XAMPP `3306`)
- **phpMyAdmin:** `http://localhost:8080` (เปิดดูตารางใน `jstock_db` ผ่านเบราว์เซอร์ได้ทันที)
- ปิดระบบและล้าง volume: `docker compose down -v` *(หากเปิด `npm run dev` / `uvicorn` บนเครื่องอยู่ ให้หยุดก่อน)*

## โหมดทำงาน
- **โหมดเชื่อมต่อจริง:** เรียก `/api/*` ผ่าน proxy ของ Vite ไปยัง FastAPI และ MySQL/MariaDB (`jstock_db`)
- **โหมดออฟไลน์/ทดสอบ:** หากยังไม่ได้เปิด Backend ระบบจะ fallback ใช้ข้อมูลชุดเดียวกันจาก `frontend/src/data/mockData.js` อัตโนมัติ (กรอก `admin`, `sales`, `account` หรือ `warehouse` — รหัสผ่าน **`1234`** ระบบแยกสิทธิ์ให้อัตโนมัติ)

## สรุป Endpoint หลัก (`/api/*`)
| หมวดหมู่ | Method & Path | หน้าที่ |
| :--- | :--- | :--- |
| ระบบ | `GET /api/health` | ตรวจสถานะเซิร์ฟเวอร์และฐานข้อมูล |
| ระบบ | `POST /api/init-db` | สร้างตาราง `jstock_db` (10 ตาราง) และข้อมูลเริ่มต้น |
| ระบบ | `GET /api/bootstrap` | โหลดข้อมูลทั้งหมดเข้าสู่หน้าเว็บ |
| ผู้ใช้ | `POST /api/auth/login` | เข้าสู่ระบบด้วย username + password (ดึงบทบาทอัตโนมัติ) |
| สินค้า | `POST /api/products` | เพิ่มสินค้า (หน่วยเริ่มต้น `แพ็ค`) |
| สินค้า | `PUT /api/products/{id}` | แก้ไขข้อมูลสินค้า |
| สินค้า | `POST /api/products/{id}/restock` | เติมสต็อกสินค้า (หน่วย `แพ็ค`) |
| สินค้า | `DELETE /api/products/{id}` | ลบสินค้า |
| หมวดหมู่ | `POST /api/categories/rename` | เปลี่ยนชื่อหมวดหมู่ |
| ลูกค้า | `POST/PUT/DELETE /api/customers[/{id}]` | จัดการลูกค้าและเงื่อนไข VAT |
| งานขาย | `POST /api/quotations` | บันทึกใบเสนอราคา |
| งานขาย | `POST /api/sales-orders` | ออกบิลขาย + ใบส่งสินค้า + ตัดสต็อกหน่วย `แพ็ค` |
| บัญชี | `POST /api/sales-orders/{orderId}/pay` | รับชำระรายงวดและออกใบเสร็จ |
| งานขาย | `DELETE /api/sales-orders/{orderId}` | ลบบิลขาย |
| จัดซื้อ | `POST /api/purchase-orders` | สร้างใบสั่งซื้อเข้าคลัง (PO) |
| คลัง | `POST /api/purchase-orders/{poNo}/receive` | ตรวจรับสินค้าเข้าคลัง (GR) และเพิ่มสต็อกหน่วย `แพ็ค` |
| จัดซื้อ | `DELETE /api/purchase-orders/{poNo}` | ลบใบสั่งซื้อ |
| ผู้ใช้ | `POST/PUT/DELETE /api/users[/{id}]` | จัดการบัญชีผู้ใช้งานและสิทธิ์ |

## สีธีม
Primary `#6d28d9` · Hover `#5b21b6` · Soft BG `#f5f3ff` · Border `#ddd6fe` · Surface `#ffffff` · Text `#1e1b4b`
