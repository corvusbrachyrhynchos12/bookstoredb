# Build from the project root:  docker build -f db/Dockerfile -t bookstore-db .
FROM mariadb:lts

# Run in name order, only when the data volume is empty.
COPY --chmod=644 db/schema.sql                      /docker-entrypoint-initdb.d/01-schema.sql
COPY --chmod=644 migrations/001_auto_increment.sql  /docker-entrypoint-initdb.d/02-auto-increment.sql
