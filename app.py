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
    POST   /api/<resource>          create a row (primary key must be in the body — tables aren't AUTO_INCREMENT; books is the exception)
    GET    /api/<resource>/<id>     get one row
    PUT    /api/<resource>/<id>     replace a row (all NOT NULL columns required; omitted nullable columns become NULL)
    PATCH  /api/<resource>/<id>     update only the fields you send
    DELETE /api/<resource>/<id>     delete a row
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
    "host": "localhost",
    "port": 3306,
    "user": "root",
    "password": os.environ.get("PASSWORD"),
    "database": "bookstore",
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
    """Run an INSERT/UPDATE/DELETE, commit, and return affected row count."""
    db = get_db()
    try:
        with db.cursor() as cur:
            cur.execute(sql, params)
            count = cur.rowcount
        db.commit()
        return count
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
        if not nullable and col not in fields
    ]
    if missing:
        raise ApiError(400, f"Missing required field(s): {', '.join(missing)}")

    cols = ", ".join(f"`{c}`" for c in fields)
    placeholders = ", ".join(["%s"] * len(fields))
    execute(
        f"INSERT INTO `{spec['table']}` ({cols}) VALUES ({placeholders})",
        tuple(fields.values()),
    )

    pk_value = fields[spec["pk"]]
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
    count = execute(
        f"DELETE FROM `{spec['table']}` WHERE `{spec['pk']}` = %s",
        (pk_value,),
    )
    if count == 0:
        raise ApiError(404, f"No {spec['table']} with {spec['pk']} = {pk_value}")
    return jsonify({"deleted": {spec["pk"]: pk_value}})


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
        1452: "A referenced row doesn't exist (foreign key check failed) — one of the *_id / product_serial "
              "values you sent isn't in its parent table.",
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

