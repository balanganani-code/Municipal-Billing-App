import os
import psycopg
from psycopg.rows import dict_row
from azure.identity import ManagedIdentityCredential

# Get user-assigned managed identity
credential = ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])


def get_connection():
    #Get access token for PostgreSQL

    access_token = credential.get_token("https://ossrdbms-aad.database.windows.net/.default").token

    return psycopg.connect(
        host=os.environ["DB_HOST"],
        dbname=os.environ["DB_NAME"],
        user=os.environ["DB_USER"],
        password=access_token,
        port=5432,
        sslmode="require",
        row_factory=dict_row
    )