# Bookstore frontend

React + Vite admin UI for the Flask API in `../app.py`. Browse the tables, filter
rows, follow foreign keys between tables, and create / edit / delete rows.
Primary keys are hidden; records are shown by name (`labelFrom` in `src/schema.js`).
The `books` table has no page because its only column is its key.

## Run it

Start the backend first (from the project root, with the venv active):

```
python app.py
```

Then, in this folder:

```
npm install
npm run dev
```

Open http://localhost:5173. The dev server proxies `/api` to `http://127.0.0.1:5000`;
set `BACKEND_URL` to point it somewhere else:

```
BACKEND_URL=http://127.0.0.1:8000 npm run dev
```

## Layout

- `src/schema.js` mirrors `RESOURCES` in `app.py` (column types, nullability, foreign keys).
  **If you change a table in `app.py`, update it here too.**
- `src/api.js` is the fetch wrapper; backend errors become `ApiError`s shown in the UI.
- `src/components/ResourceView.jsx` is the table page; `RowForm.jsx` is the create/edit dialog.
- `src/components/Checkout.jsx` is the shopping cart and `SalesHistory.jsx` lists past sales. Checkout
  writes one `purchase` row per product and one `transaction` row per copy (`POST /api/checkout`).
- Payment types are numbers in the database; `PAYMENT_TYPES` in `src/schema.js` maps them to names
  (1 Cash, 2 Card, 3 Check, 4 PayPal).
- The current table and filters live in the URL hash (`#/employees?branch_id=2`).
