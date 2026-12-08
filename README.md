
# Quick interaction
http://172.234.20.94:8081/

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
