import os
import jwt

from database import get_connection
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

TENANT_ID = os.environ["ENTRA_TENANT_ID"]
API_CLIENT_ID = os.environ["ENTRA_API_CLIENT_ID"]

ISSUER = f"https://login.microsoftonline.com/{TENANT_ID}/v2.0"
JWKS_URL = f"https://login.microsoftonline.com/{TENANT_ID}/discovery/v2.0/keys"

security = HTTPBearer()

jwks_client = PyJWKClient(JWKS_URL)

def get_token_claims(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials

    try:
        signing_key = jwks_client.get_signing_key_from_jwt(token)

        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=API_CLIENT_ID,
            issuer=ISSUER
        )

        return claims

    except jwt.ExpiredSignatureError as e:
        print("Expired token:", str(e))

        raise HTTPException(
            status_code=401,
            detail="Access token has expired"
        )

    except jwt.InvalidTokenError as e:
        print("Invalid token:", type(e).__name__, str(e))

        raise HTTPException(
            status_code=401,
            detail="Invalid access token"
        )

    except Exception as e:
        print("Authentication error:", type(e).__name__, str(e))

        raise HTTPException(
            status_code=500,
            detail="Authentication validation failed"
        )

def get_authenticated_user(claims: dict = Depends(get_token_claims)):
    scopes = claims.get("scp","").split()

    if "access_as_user" not in scopes:
        raise HTTPException(
            status_code=403,
            detail="Required API scope is missing"
        )

    return claims


def require_admin(claims: dict = Depends(get_authenticated_user)):
    roles = claims.get("roles",[])

    if "Billing.Admin" not in roles:
        raise HTTPException(
            status_code=403,
            detail="Billing Administrator role required"
        )

    return claims


def get_current_account(claims: dict = Depends(get_authenticated_user)):
    object_id = claims.get("oid")

    if not object_id:
        raise HTTPException(
            status_code=401,
            detail="Authenticated user has no object ID"
        )

    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT 
                    account_id,
                    email,
                    first_name,
                    last_name
                FROM users.user
                WHERE external_object_id = %s;
            """, (object_id,))

            user = cur.fetchone()

        if not user:
            raise HTTPException(
                status_code=403,
                detail="Authenticated user is not linked to a billing account"
            )

        return user

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to resolve authenticated billing account"
        )

    finally:
        if conn:
            conn.close()