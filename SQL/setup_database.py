import os
import psycopg

conn = psycopg.connect(
    host=os.environ["DB_HOST"],
    dbname=os.environ["DB_NAME"],
    user=os.environ["DB_USER"],
    password=os.environ["DB_PASSWORD"],
    port=5432,
    sslmode="require"
)

with conn:
    with conn.cursor() as cur:

        with open("create_sql_billingplatform.sql", "r") as file:
            cur.execute(file.read())

        with open("create_test_data.sql", "r") as file:
            cur.execute(file.read())

conn.close()

print("Database setup completed.")