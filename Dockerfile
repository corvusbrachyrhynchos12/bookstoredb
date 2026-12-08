# Flask API (app.py)
FROM python:3.13-slim AS build
# mysqlclient (in requirements.txt) is compiled from source.
RUN apt-get update && apt-get install -y --no-install-recommends gcc pkg-config libmariadb-dev
COPY requirements.txt .
RUN pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt gunicorn==27.0.1

FROM python:3.13-slim
RUN apt-get update && apt-get install -y --no-install-recommends libmariadb3 tzdata \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /wheels /wheels
RUN pip install --no-cache-dir --no-index /wheels/* && rm -rf /wheels

WORKDIR /app
COPY app.py .
USER nobody
EXPOSE 5000
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "--no-control-socket", "app:app"]
