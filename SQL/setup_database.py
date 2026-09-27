import psycopg

conn = psycopg.connect(
    host="psql-billingplatform-dev.postgres.database.azure.com",
    dbname="db_billingplatform",
    user="sqlAdm",
    password="p@ssw0rd",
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