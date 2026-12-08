# Docker

Runs the database, API and UI together:

```
export PASSWORD=<pick a database password>
docker compose up --build
```

then open http://localhost:8081. The database starts empty. To copy in data from a dump of your own database:

```
docker compose exec -T db sh -c 'mariadb -u "$MARIADB_USER" -p"$MARIADB_PASSWORD" bookstore' < dump.sql
docker compose exec -T db sh -c 'mariadb -u "$MARIADB_USER" -p"$MARIADB_PASSWORD" bookstore' < migrations/001_auto_increment.sql
```

The second command restores auto-increment keys if the dump predates the migration.
`docker compose down` keeps the data; `docker compose down -v` deletes it.

# Create A virtual enviroment
## To create
In the working directory for the project
```
python -m venv .venv
```

## Use it
```
source .venv/bin/activate
```

# Install dependancies

```
pip install -r requirements.txt
```
# Using

make sure you modify the correct parameters for the DB for it to actually work

>[!Important]
>Set make sure to set your root password running the following command 
> ```
> export PASSWORD=<Insert Your Password Here>
>```
> Remember you will have to run this command every new terminal session unless permanently saved

# Database migration

Primary keys are auto-incremented by the database. On an existing database, run this once:

```
mariadb -u root -p bookstore < migrations/001_auto_increment.sql
```

# Frontend

A React + Vite UI lives in `frontend/`. With `app.py` running:

```
cd frontend
npm install
npm run dev
```

then open http://localhost:5173. See `frontend/README.md` for details.
