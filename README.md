# Create A virtual enviroment
## To create
In the working directory for the project
```
pythom -m venv .venv
```

## Use it
```
source .venv/bin/activate
```

# Install dependancies

```
pip install -r requirments.txt
```
# Using

make sure you modify the correct parameters for the DB for it to actaully work

shown below
```
DB_CONFIG = {
    "host": "localhost",
    "port": 3306,
    "user": "root",
    "password": "",
    "database": "bookstore",
    "charset": "utf8mb4",
    "cursorclass": pymysql.cursors.DictCursor,
    "autocommit": False,
}
```