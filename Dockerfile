# One container: FastAPI serves the API and the built React app (web/dist is committed, so no Node here).
FROM python:3.12-slim

# The shop works on Almaty time: "today", the 22-hour late mark and the 24-hour courier rule use the local clock.
ENV TZ=Asia/Almaty \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FRESH_DATA_ON_START=1
RUN apt-get update && apt-get install -y --no-install-recommends tzdata && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .

EXPOSE 8000
# FRESH_DATA_ON_START=1 rebuilds the demo data up to the moment the container starts (a few seconds),
# so "today" always has orders. One worker: SQLite and the session secret live in this one process.
CMD ["sh", "-c", "if [ \"$FRESH_DATA_ON_START\" = \"1\" ]; then python generate_data.py; fi && exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
