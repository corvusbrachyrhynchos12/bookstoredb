# Bookstore frontend

React + Vite admin UI for the Flask API in `../app.py`. Browse every table, filter
rows, follow foreign keys between tables, and create / edit / delete rows.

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
- The current table and filters live in the URL hash (`#/employees?branch_id=2`).
