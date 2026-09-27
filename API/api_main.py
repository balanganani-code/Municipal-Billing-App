from fastapi import FastApi
from database import get_connection

app = FastApi(title="Billing Platform API", version="1.0")

@app.get("/health")
def health():
    return {
        "status":"ok",
        "service":"billing-platform-api"
    }


@app.get("/health/database")
def database_health():
    conn = get_connection()

    try:
        with conn.cursor() as cur:
            cur.execute("SELECT 1;")
            result = cur.fetchone()

        conn.close()

        return {
            "status":"ok",
            "database":"connected",
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )

