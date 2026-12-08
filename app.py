"""
Bookstore JSON CRUD API — Flask + MariaDB (database: bookstoredjango)

Resources (all JSON):
    /api/books               -> books              (pk: id, char(36) — a UUID is generated if you don't send one)
    /api/branches            -> branch             (pk: branch_id)
    /api/vendors             -> vendor             (pk: vendor_id)
    /api/employees           -> employee           (pk: employee_id)
    /api/products            -> product            (pk: product_serial)
    /api/product-instances   -> product_instance   (pk: product_id)
    /api/purchases           -> purchase           (pk: purchase_id)
    /api/transactions        -> transaction        (pk: transaction_number)

For each resource:
    GET    /api/<resource>          list rows (filter with ?column=value, page with ?limit=&offset=)
    POST   /api/<resource>          create a row (primary key is optional: integer keys are AUTO_INCREMENT, books gets a UUID)
    GET    /api/<resource>/<id>     get one row
    PUT    /api/<resource>/<id>     replace a row (all NOT NULL columns required; omitted nullable columns become NULL)
    PATCH  /api/<resource>/<id>     update only the fields you send
    DELETE /api/<resource>/<id>     delete a row

Shopping cart:
    GET    /api/shop/stock?branch_id=   products at a branch with the number of unsold copies
    POST   /api/checkout                {"cashier_id", "payment_type", "items": [{"product_serial", "quantity"}]}
    GET    /api/shop/sales              recent purchases with names, price and quantity
"""

import os
import uuid
from datetime import date, datetime
from decimal import Decimal

import pymysql
import pymysql.cursors
from flask import Flask, g, jsonify, request, url_for
from flask.json.provider import DefaultJSONProvider
from werkzeug.exceptions import HTTPException

# --------------------------------------------------------------------------- #
# Config — override any of these with environment variables
# --------------------------------------------------------------------------- #

DB_CONFIG = {
    "host": os.getenv("DB_HOST", "localhost"),
    "port": int(os.getenv("DB_PORT", "3306")),
    "user": os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASSWORD", os.getenv("PASSWORD")),
    "database": os.getenv("DB_NAME", "bookstore"),
    "charset": "utf8mb4",
    "cursorclass": pymysql.cursors.DictCursor,
    "autocommit": False,
}

DEFAULT_LIMIT = 100
MAX_LIMIT = 1000

# --------------------------------------------------------------------------- #
# Schema: URL name -> table, primary key, and columns as (type, nullable)
# --------------------------------------------------------------------------- #
RESOURCES = {
    "books": {
        "table": "books",
        "pk": "id",
        "pk_default": lambda: str(uuid.uuid4()),   # generated if you don't send one
        "columns": {
            "id": ("str", False),
        },
    },
    "branches": {
        "table": "branch",
        "pk": "branch_id",
        "columns": {
            "branch_id": ("int", False),
            "location_Address": ("str", True),
            "location_city": ("str", True),
            "location_zip": ("int", True),
            "phone_ext": ("int", True),
        },
    },
    "vendors": {
        "table": "vendor",
        "pk": "vendor_id",
        "columns": {
            "vendor_id": ("int", False),
            "contract_start": ("date", True),
            "contract_end": ("date", True),
            "contract_file_hash": ("blob", True),   # sent/returned as a hex string
        },
    },
    "employees": {
        "table": "employee",
        "pk": "employee_id",
        "columns": {
            "employee_id": ("int", False),
            "employee_name": ("str", True),
            "branch_id": ("int", True),
            "phone_number": ("int", True),
            "salary": ("float", True),
            "start_date": ("date", True),
            "position_id": ("int", True),
            "supervisor_id": ("int", True),
        },
    },
    "products": {
        "table": "product",
        "pk": "product_serial",
        "columns": {
            "product_serial": ("int", False),
            "display_name": ("str", True),
            "vendor_id": ("int", False),
            "price": ("float", False),
        },
    },
    "product-instances": {
        "table": "product_instance",
        "pk": "product_id",
        "columns": {
            "product_id": ("int", False),
            "stock_date": ("date", True),
            "branch_id": ("int", True),
            "product_serial": ("int", True),
        },
    },
    "purchases": {
        "table": "purchase",
        "pk": "purchase_id",
        "columns": {
            "purchase_id": ("int", False),
            "payment_type": ("int", True),
            "timestamp": ("datetime", True),
            "cashier_id": ("int", True),
            "product_serial": ("int", True),
        },
    },
    "transactions": {
        "table": "transaction",
        "pk": "transaction_number",
        "columns": {
            "transaction_number": ("int", False),
            "purchase_id": ("int", False),
            "product_id": ("int", True),
        },
    },
}


# --------------------------------------------------------------------------- #
# App setup
# --------------------------------------------------------------------------- #
class JSONProvider(DefaultJSONProvider):
    """Dates as ISO 8601 strings, Decimals as floats, binary as hex, keep column order."""

    sort_keys = False

    @staticmethod
    def default(o):
        if isinstance(o, (datetime, date)):
            return o.isoformat()
        if isinstance(o, (bytes, bytearray)):
            return o.hex()
        if isinstance(o, Decimal):
            return float(o)
        return DefaultJSONProvider.default(o)


app = Flask(__name__)
app.json = JSONProvider(app)


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


# --------------------------------------------------------------------------- #
# Database helpers
# --------------------------------------------------------------------------- #
def get_db():
    if "db" not in g:
        g.db = pymysql.connect(**DB_CONFIG)
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def query(sql, params=(), one=False):
    """Run a SELECT and return rows (or a single row / None)."""
    with get_db().cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchone() if one else cur.fetchall()


def execute(sql, params=()):
    """Run an INSERT/UPDATE/DELETE, commit, and return (affected row count, last AUTO_INCREMENT id)."""
    db = get_db()
    try:
        with db.cursor() as cur:
            cur.execute(sql, params)
            count, last_id = cur.rowcount, cur.lastrowid
        db.commit()
        return count, last_id
    except Exception:
        db.rollback()
        raise


# --------------------------------------------------------------------------- #
# Validation helpers
# --------------------------------------------------------------------------- #
def get_spec(resource):
    spec = RESOURCES.get(resource)
    if spec is None:
        raise ApiError(404, f"Unknown resource '{resource}'. Try one of: {', '.join(RESOURCES)}")
    return spec


def coerce(column, value, col_type, nullable):
    """Convert a JSON/query-string value to the right Python type for the column."""
    if value is None:
        if nullable:
            return None
        raise ApiError(400, f"'{column}' cannot be null")

    try:
        if col_type == "int":
            if isinstance(value, bool) or (isinstance(value, float) and not value.is_integer()):
                raise ValueError
            return int(value)
        if col_type == "float":
            if isinstance(value, bool):
                raise ValueError
            return float(value)
        if col_type == "str":
            if not isinstance(value, str):
                raise ValueError
            return value
        if col_type == "date":
            return date.fromisoformat(str(value))
        if col_type == "datetime":
            return datetime.fromisoformat(str(value))
        if col_type == "blob":
            if not isinstance(value, str):
                raise ValueError
            return bytes.fromhex(value)
    except (TypeError, ValueError):
        hints = {
            "int": "an integer",
            "float": "a number",
            "str": "a string",
            "date": "a date like 2026-12-04",
            "datetime": "a datetime like 2026-12-04T14:30:00",
            "blob": "a hex string like 9f86d081884c7d65",
        }
        raise ApiError(400, f"'{column}' must be {hints[col_type]}")
    raise ApiError(500, f"Unhandled column type '{col_type}'")


def get_body(spec):
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise ApiError(400, "Request body must be a JSON object (send Content-Type: application/json)")
    unknown = set(body) - set(spec["columns"])
    if unknown:
        raise ApiError(400, f"Unknown field(s): {', '.join(sorted(unknown))}")
    return body


def clean_fields(spec, body):
    return {
        col: coerce(col, val, *spec["columns"][col])
        for col, val in body.items()
    }


def parse_pk(spec, raw):
    """Turn the <pk_value> from the URL into the primary key's real type."""
    col_type, _ = spec["columns"][spec["pk"]]
    try:
        return coerce(spec["pk"], raw, col_type, False)
    except ApiError:
        raise ApiError(404, f"No {spec['table']} with {spec['pk']} = {raw}")


def fetch_by_pk(spec, pk_value):
    return query(
        f"SELECT * FROM `{spec['table']}` WHERE `{spec['pk']}` = %s",
        (pk_value,),
        one=True,
    )


def require_row(spec, pk_value):
    row = fetch_by_pk(spec, pk_value)
    if row is None:
        raise ApiError(404, f"No {spec['table']} with {spec['pk']} = {pk_value}")
    return row


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #
@app.get("/")
@app.get("/api")
def index():
    return jsonify({
        "resources": {
            name: {
                "table": spec["table"],
                "primary_key": spec["pk"],
                "columns": list(spec["columns"]),
                "url": f"/api/{name}",
            }
            for name, spec in RESOURCES.items()
        }
    })


@app.get("/api/<resource>")
def list_rows(resource):
    spec = get_spec(resource)

    try:
        limit = min(int(request.args.get("limit", DEFAULT_LIMIT)), MAX_LIMIT)
        offset = int(request.args.get("offset", 0))
        if limit < 0 or offset < 0:
            raise ValueError
    except ValueError:
        raise ApiError(400, "'limit' and 'offset' must be non-negative integers")

    where, params = [], []
    for key, raw in request.args.items():
        if key in ("limit", "offset"):
            continue
        if key not in spec["columns"]:
            raise ApiError(400, f"Unknown filter '{key}'")
        col_type, _ = spec["columns"][key]
        if raw.lower() == "null":
            where.append(f"`{key}` IS NULL")
        else:
            where.append(f"`{key}` = %s")
            params.append(coerce(key, raw, col_type, False))

    sql = f"SELECT * FROM `{spec['table']}`"
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += f" ORDER BY `{spec['pk']}` LIMIT %s OFFSET %s"

    rows = query(sql, (*params, limit, offset))
    return jsonify({"data": rows, "count": len(rows), "limit": limit, "offset": offset})


@app.get("/api/<resource>/<pk_value>")
def get_row(resource, pk_value):
    spec = get_spec(resource)
    pk_value = parse_pk(spec, pk_value)
    return jsonify(require_row(spec, pk_value))


@app.post("/api/<resource>")
def create_row(resource):
    spec = get_spec(resource)
    fields = clean_fields(spec, get_body(spec))

    if spec["pk"] not in fields and "pk_default" in spec:
        fields[spec["pk"]] = spec["pk_default"]()

    missing = [
        col for col, (_, nullable) in spec["columns"].items()
        if not nullable and col not in fields and col != spec["pk"]   # the database assigns it
    ]
    if missing:
        raise ApiError(400, f"Missing required field(s): {', '.join(missing)}")

    cols = ", ".join(f"`{c}`" for c in fields)
    placeholders = ", ".join(["%s"] * len(fields))
    _, last_id = execute(
        f"INSERT INTO `{spec['table']}` ({cols}) VALUES ({placeholders})",
        tuple(fields.values()),
    )

    pk_value = fields.get(spec["pk"]) or last_id   # 0 also means "assign one" to MariaDB
    resp = jsonify(fetch_by_pk(spec, pk_value))
    resp.status_code = 201
    resp.headers["Location"] = url_for("get_row", resource=resource, pk_value=pk_value)
    return resp


@app.route("/api/<resource>/<pk_value>", methods=["PUT", "PATCH"])
def update_row(resource, pk_value):
    spec = get_spec(resource)
    pk_value = parse_pk(spec, pk_value)
    body = get_body(spec)

    pk = spec["pk"]
    if pk in body:
        if coerce(pk, body[pk], *spec["columns"][pk]) != pk_value:
            raise ApiError(400, f"Changing '{pk}' isn't supported — delete and re-create the row instead")
        body.pop(pk)

    if request.method == "PUT":
        # Full replace: every NOT NULL column must be present, missing nullable ones -> NULL
        missing = [
            col for col, (_, nullable) in spec["columns"].items()
            if col != pk and not nullable and col not in body
        ]
        if missing:
            raise ApiError(400, f"PUT needs all required fields; missing: {', '.join(missing)} (use PATCH for partial updates)")
        for col in spec["columns"]:
            if col != pk:
                body.setdefault(col, None)

    if not body:
        raise ApiError(400, "No fields to update")

    fields = clean_fields(spec, body)
    require_row(spec, pk_value)

    assignments = ", ".join(f"`{c}` = %s" for c in fields)
    execute(
        f"UPDATE `{spec['table']}` SET {assignments} WHERE `{pk}` = %s",
        (*fields.values(), pk_value),
    )
    return jsonify(fetch_by_pk(spec, pk_value))


@app.delete("/api/<resource>/<pk_value>")
def delete_row(resource, pk_value):
    spec = get_spec(resource)
    pk_value = parse_pk(spec, pk_value)
    count, _ = execute(
        f"DELETE FROM `{spec['table']}` WHERE `{spec['pk']}` = %s",
        (pk_value,),
    )
    if count == 0:
        raise ApiError(404, f"No {spec['table']} with {spec['pk']} = {pk_value}")
    return jsonify({"deleted": {spec["pk"]: pk_value}})


# --------------------------------------------------------------------------- #
# Shopping cart
#   A sale is one `purchase` row per product plus one `transaction` row per copy.
#   A copy (product_instance) is in stock until a transaction points at it.
# --------------------------------------------------------------------------- #
PAYMENT_TYPES = (1, 2, 3, 4)


@app.get("/api/shop/stock")
def shop_stock():
    branch_id = coerce("branch_id", request.args.get("branch_id"), "int", False)
    return jsonify({"data": query(
        """SELECT p.product_serial, p.display_name, p.price,
                  CAST(SUM(NOT EXISTS (SELECT 1 FROM `transaction` t WHERE t.product_id = i.product_id)) AS INT) AS in_stock
             FROM product_instance i JOIN product p USING (product_serial)
            WHERE i.branch_id = %s
            GROUP BY p.product_serial, p.display_name, p.price
            ORDER BY p.display_name""",
        (branch_id,),
    )})


@app.get("/api/shop/sales")
def shop_sales():
    return jsonify({"data": query(
        """SELECT pu.purchase_id, pu.timestamp, pu.payment_type, pu.cashier_id,
                  e.employee_name AS cashier, b.location_city AS branch,
                  p.display_name AS product, p.price, COUNT(t.transaction_number) AS quantity
             FROM purchase pu
             LEFT JOIN employee e ON e.employee_id = pu.cashier_id
             LEFT JOIN branch b ON b.branch_id = e.branch_id
             LEFT JOIN product p ON p.product_serial = pu.product_serial
             LEFT JOIN `transaction` t ON t.purchase_id = pu.purchase_id
            GROUP BY pu.purchase_id
            ORDER BY pu.timestamp DESC, pu.purchase_id DESC
            LIMIT 500"""
    )})


def read_cart(body):
    """Validate a checkout body into (cashier_id, payment_type, {product_serial: quantity})."""
    if not isinstance(body, dict):
        raise ApiError(400, "Request body must be a JSON object")
    cashier_id = coerce("cashier_id", body.get("cashier_id"), "int", False)
    payment_type = coerce("payment_type", body.get("payment_type"), "int", False)
    if payment_type not in PAYMENT_TYPES:
        raise ApiError(400, "Unknown payment type")
    items = body.get("items")
    if not isinstance(items, list) or not items or not all(isinstance(i, dict) for i in items):
        raise ApiError(400, "The cart is empty")
    cart = {}
    for item in items:
        serial = coerce("product_serial", item.get("product_serial"), "int", False)
        quantity = coerce("quantity", item.get("quantity"), "int", False)
        if quantity < 1:
            raise ApiError(400, "Quantities must be at least 1")
        cart[serial] = cart.get(serial, 0) + quantity
    return cashier_id, payment_type, cart


@app.post("/api/checkout")
def checkout():
    cashier_id, payment_type, cart = read_cart(request.get_json(silent=True))
    now = datetime.now().replace(microsecond=0)
    db = get_db()
    total, count = 0, 0
    try:
        with db.cursor() as cur:
            # After waiting on another register's lock, read what it committed.
            cur.execute("SET TRANSACTION ISOLATION LEVEL READ COMMITTED")
            cur.execute("SELECT branch_id FROM employee WHERE employee_id = %s", (cashier_id,))
            cashier = cur.fetchone()
            if cashier is None or cashier["branch_id"] is None:
                raise ApiError(400, "Choose a cashier who is assigned to a branch")

            for serial, quantity in sorted(cart.items()):
                cur.execute("SELECT display_name, price FROM product WHERE product_serial = %s", (serial,))
                product = cur.fetchone()
                if product is None:
                    raise ApiError(409, "A product in the cart no longer exists")

                # Lock this branch's copies so two registers can't sell the same one.
                cur.execute(
                    "SELECT product_id FROM product_instance WHERE branch_id = %s AND product_serial = %s "
                    "ORDER BY stock_date, product_id FOR UPDATE",
                    (cashier["branch_id"], serial),
                )
                copies = [row["product_id"] for row in cur.fetchall()]
                if copies:
                    marks = ", ".join(["%s"] * len(copies))
                    cur.execute(f"SELECT product_id FROM `transaction` WHERE product_id IN ({marks}) FOR UPDATE", copies)
                    sold = {row["product_id"] for row in cur.fetchall()}
                    copies = [c for c in copies if c not in sold]
                if len(copies) < quantity:
                    raise ApiError(409, f"Only {len(copies)} of '{product['display_name']}' left at this branch")

                cur.execute(
                    "INSERT INTO purchase (payment_type, `timestamp`, cashier_id, product_serial) VALUES (%s, %s, %s, %s)",
                    (payment_type, now, cashier_id, serial),
                )
                purchase_id = cur.lastrowid
                cur.executemany(
                    "INSERT INTO `transaction` (purchase_id, product_id) VALUES (%s, %s)",
                    [(purchase_id, copy) for copy in copies[:quantity]],
                )
                total += product["price"] * quantity
                count += quantity
        db.commit()
    except Exception:
        db.rollback()
        raise
    return jsonify({"items": count, "total": round(total, 2)}), 201


# --------------------------------------------------------------------------- #
# Error handlers — everything comes back as JSON
# --------------------------------------------------------------------------- #
@app.errorhandler(ApiError)
def handle_api_error(e):
    return jsonify({"error": e.message}), e.status


@app.errorhandler(pymysql.err.IntegrityError)
def handle_integrity_error(e):
    code = e.args[0] if e.args else None
    messages = {
        1062: "A row with that primary key already exists.",
        1452: "A linked record no longer exists. Refresh and choose it again.",
        1451: "This row is still referenced by another table, so it can't be deleted or changed. "
              "Delete the rows that point to it first.",
        1048: "A required column was null.",
    }
    detail = e.args[1] if len(e.args) > 1 else str(e)
    return jsonify({"error": messages.get(code, "Integrity constraint violated."), "detail": detail}), 409


@app.errorhandler(pymysql.err.DataError)
def handle_data_error(e):
    detail = e.args[1] if len(e.args) > 1 else str(e)
    return jsonify({"error": "Invalid data for this column (too long or out of range).", "detail": detail}), 400


MYSQL_HINTS = {
    1045: "Access denied — check DB_USER / DB_PASSWORD.",
    1049: "That database doesn't exist — check DB_NAME.",
    1146: "That table doesn't exist in DB_NAME — check you're pointing at the right database.",
    1054: "A column in app.py doesn't exist in the table — the table's columns don't match app.py.",
    2003: "Can't reach MariaDB — is it running, and are DB_HOST / DB_PORT right?",
}


@app.errorhandler(pymysql.err.MySQLError)
def handle_mysql_error(e):
    """Any other database error (bad connection, missing table/column, etc.)."""
    code = e.args[0] if e.args else None
    detail = e.args[1] if len(e.args) > 1 else str(e)
    status = 503 if isinstance(e, pymysql.err.OperationalError) and code in (1045, 1049, 2003) else 500
    app.logger.exception("Database error")
    return jsonify({
        "error": MYSQL_HINTS.get(code, "Database error."),
        "type": type(e).__name__,
        "code": code,
        "detail": detail,
    }), status


@app.errorhandler(HTTPException)
def handle_http_error(e):
    return jsonify({"error": e.description}), e.code


@app.errorhandler(Exception)
def handle_unexpected_error(e):
    """Anything else — show what actually broke instead of a generic 500."""
    app.logger.exception("Unhandled error")
    return jsonify({
        "error": "Internal server error",
        "type": type(e).__name__,
        "detail": str(e),
    }), 500


if __name__ == "__main__":
    app.run(
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG") == "1",
    )

