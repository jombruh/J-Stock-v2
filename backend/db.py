"""MySQL / MariaDB connection and idempotent initialization for jstock_db."""
from contextlib import contextmanager
import pymysql
from pymysql.cursors import DictCursor

try:
    from . import config
except ImportError:
    import config


def _connect(include_db: bool = True):
    params = {
        "host": config.DB_HOST,
        "port": config.DB_PORT,
        "user": config.DB_USER,
        "password": config.DB_PASSWORD,
        "charset": "utf8mb4",
        "cursorclass": DictCursor,
        "autocommit": False,
        "connect_timeout": 5,
    }
    if include_db:
        params["database"] = config.DB_NAME
    return pymysql.connect(**params)


@contextmanager
def get_conn(include_db: bool = True):
    conn = _connect(include_db=include_db)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _split_sql_statements(sql_text: str) -> list[str]:
    """Split a SQL script into executable statements, ignoring line comments."""
    cleaned_lines = []
    for line in sql_text.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("--"):
            continue
        cleaned_lines.append(line)
    full_sql = "\n".join(cleaned_lines)

    statements: list[str] = []
    buf: list[str] = []
    in_single = False
    in_double = False
    escape = False

    for ch in full_sql:
        if escape:
            buf.append(ch)
            escape = False
            continue
        if ch == "\\" and (in_single or in_double):
            buf.append(ch)
            escape = True
            continue
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        if ch == ";" and not in_single and not in_double:
            stmt = "".join(buf).strip()
            if stmt:
                statements.append(stmt)
            buf = []
        else:
            buf.append(ch)

    tail = "".join(buf).strip()
    if tail:
        statements.append(tail)
    return statements


def test_connection() -> tuple[bool, str]:
    try:
        with get_conn(include_db=True) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1 AS ok")
        return True, ""
    except Exception as exc:
        return False, str(exc)


def init_database(force_reset: bool = False) -> dict:
    """Create jstock_db (10 tables) and seed sample data from database/jstock_db.sql.

    By default it avoids wiping existing tables if `users` already has rows.
    Pass `force_reset=True` only when explicitly resetting the database.
    """
    if not config.SQL_SCHEMA_PATH.exists():
        raise FileNotFoundError(f"ไม่พบไฟล์ SQL: {config.SQL_SCHEMA_PATH}")

    # Check if database & tables already exist with data
    if not force_reset:
        try:
            with get_conn(include_db=True) as conn:
                with conn.cursor() as cur:
                    cur.execute("SHOW TABLES")
                    existing_tables = cur.fetchall()
                    if len(existing_tables) >= 10:
                        cur.execute("SELECT COUNT(*) AS cnt FROM users")
                        if cur.fetchone()["cnt"] > 0:
                            return {
                                "status": "already_initialized",
                                "database": config.DB_NAME,
                                "tables": len(existing_tables),
                                "message": f"ฐานข้อมูล {config.DB_NAME} มีข้อมูลอยู่แล้ว ({len(existing_tables)} ตาราง)",
                            }
        except pymysql.err.OperationalError:
            pass
        except pymysql.err.ProgrammingError:
            pass

    sql_text = config.SQL_SCHEMA_PATH.read_text(encoding="utf-8")
    statements = _split_sql_statements(sql_text)

    with get_conn(include_db=False) as conn:
        with conn.cursor() as cur:
            for stmt in statements:
                cur.execute(stmt)

    return {
        "status": "initialized",
        "database": config.DB_NAME,
        "tables": 10,
        "message": f"สร้างฐานข้อมูล {config.DB_NAME} (10 ตาราง) และข้อมูลตัวอย่างเรียบร้อยแล้ว",
    }
