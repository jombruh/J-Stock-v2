"""Password hashing helpers using Python stdlib PBKDF2-SHA256."""
import hashlib
import hmac
import secrets

ALGORITHM = "pbkdf2_sha256"
ITERATIONS = 100_000
DEFAULT_SEED_SALT = "jstock_v2_salt_2026"


def hash_password(plain: str, salt: str | None = None) -> str:
    use_salt = salt if salt is not None else secrets.token_hex(12)
    derived = hashlib.pbkdf2_hmac(
        "sha256",
        plain.encode("utf-8"),
        use_salt.encode("utf-8"),
        ITERATIONS,
    ).hex()
    return f"{ALGORITHM}${ITERATIONS}${use_salt}${derived}"


def verify_password(plain: str, stored_hash: str) -> bool:
    if not stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) != 4 or parts[0] != ALGORITHM:
        return False
    try:
        iterations = int(parts[1])
    except ValueError:
        return False
    salt, expected_hex = parts[2], parts[3]
    computed_hex = hashlib.pbkdf2_hmac(
        "sha256",
        plain.encode("utf-8"),
        salt.encode("utf-8"),
        iterations,
    ).hex()
    return hmac.compare_digest(computed_hex, expected_hex)
