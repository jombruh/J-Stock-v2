"""Configuration loader for J-Stock FastAPI backend."""
from pathlib import Path
import os

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent

load_dotenv(BACKEND_DIR / ".env")
load_dotenv(PROJECT_ROOT / ".env", override=False)

DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_NAME = os.getenv("DB_NAME", "jstock_db")

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

SQL_SCHEMA_PATH = PROJECT_ROOT / "database" / "jstock_db.sql"
DEFAULT_UNIT = "แพ็ค"
VALID_ROLES = ("admin", "sales", "account", "warehouse")
VALID_VAT_TYPES = ("Exclude 7%", "Include 7%", "No VAT")
