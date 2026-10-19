import os
import requests

from fastapi import HTTPException

EXTERNAL_TENANT_ID = os.environ["ENTRA_EXTERNAL_TENANT_ID"]
EXTERNAL_API_CLIENT_ID = os.environ["ENTRA_EXTERNAL_API_CLIENT_ID"]
EXTERNAL_GRAPH_CLIENT_SECRET = os.environ["ENTRA_EXTERNAL_GRAPH_CLIENT_SECRET"]

GRAPH_TOKEN_URL = (f"https://login.microsoftonline.com/{EXTERNAL_TENANT_ID}/oauth2/v2.0/token")
GRAPH_BASE_URL = "https://graph.microsoft.com/v1.0"

EXTENSION_APP_ID = "3ac8219c68644000bb58683881d8e7c0"
EXTERNAL_CELLPHONE_ATTRIBUTE = f"extension_{EXTENSION_APP_ID}_CellphoneNumber"
EXTERNAL_ID_NUMBER_ATTRIBUTE = f"extension_{EXTENSION_APP_ID}_IDNumber"

def get_graph_access_token():
    response = requests.post(
        GRAPH_TOKEN_URL,
        data={
            "client_id": EXTERNAL_API_CLIENT_ID,
            "client_secret": EXTERNAL_GRAPH_CLIENT_SECRET,
            "scope": "https://graph.microsoft.com/.default",
            "grant_type": "client_credentials"
        },
        timeout=15
    )

    if response.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail="Failed to authenticate with Microsoft Graph"
        )

    return response.json()["access_token"]


def get_entra_user(object_id: str):
    access_token = get_graph_access_token()

    response= requests.get(
        f"{GRAPH_BASE_URL}/users/{object_id}",
        headers={"Authorization":f"Bearer {access_token}"},
        params={"$select": f"id, givenName, surname, mail, identities, {EXTERNAL_CELLPHONE_ATTRIBUTE}, {EXTERNAL_ID_NUMBER_ATTRIBUTE}"},
        timeout=15
    )

    if response.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail="Failed to retrieve resident from Microsoft Graph"
        )

    return response.json()