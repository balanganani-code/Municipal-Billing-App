from fastapi import FastAPI, HTTPException
from database import get_connection

app = FastAPI(title="Billing Platform API", version="1.0")

@app.get("/health")
def health():
    return {
        "status":"ok",
        "service":"billing-platform-api"
    }


@app.get("/health/database")
def database_health():
    conn = None

    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute("SELECT 1;")

        return {
            "status":"ok",
            "database":"connected",
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/properties")
def properties():
    conn = None

    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute("""
            SELECT
                *
            FROM rates.property 
            ORDER BY property_id;
            """)

            properties = cur.fetchall()

        return properties

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve properties"
        )

    finally:
        if conn:
            conn.close()

        