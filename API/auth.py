import os
import jwt

from database import get_connection
from resident_provisioning import provision_resident
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

ADMIN_TENANT_ID = os.environ["ENTRA_TENANT_ID"]
ADMIN_API_CLIENT_ID = os.environ["ENTRA_API_CLIENT_ID"]
ADMIN_ISSUER = f"https://login.microsoftonline.com/{ADMIN_TENANT_ID}/v2.0"
ADMIN_JWKS_URL = f"https://login.microsoftonline.com/{ADMIN_TENANT_ID}/discovery/v2.0/keys"


EXTERNAL_TENANT_ID = os.environ["ENTRA_EXTERNAL_TENANT_ID"]
EXTERNAL_API_CLIENT_ID = os.environ["ENTRA_EXTERNAL_API_CLIENT_ID"]
EXTERNAL_ISSUER = f"https://{EXTERNAL_TENANT_ID}.ciamlogin.com/{EXTERNAL_TENANT_ID}/v2.0"
EXTERNAL_JWKS_URL = f"https://{EXTERNAL_TENANT_ID}.ciamlogin.com/{EXTERNAL_TENANT_ID}/discovery/v2.0/keys"

EXTERNAL_EXTENSION_CALLER_ID = "99045fe1-7639-4a75-9d4a-577b6ca3810f"


security = HTTPBearer()

admin_jwks_client = PyJWKClient(ADMIN_JWKS_URL)
external_jwks_client = PyJWKClient(EXTERNAL_JWKS_URL)

def get_token_claims(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials

    try:
        unverified_claims = jwt.decode(token, options={
            "verify_signature":False,
            "verify_aud":False,
            "verify_iss":False
        },
        algorithms=["RS256"])

        token_issuer = unverified_claims.get("iss")

        if token_issuer == ADMIN_ISSUER:
            signing_client = admin_jwks_client
            expected_audience = ADMIN_API_CLIENT_ID
            expected_issuer = ADMIN_ISSUER
        elif token_issuer == EXTERNAL_ISSUER:
            signing_client = external_jwks_client
            expected_audience = EXTERNAL_API_CLIENT_ID
            expected_issuer = EXTERNAL_ISSUER
        else:
            raise HTTPException(
                status_code=401,
                detail="Untrusted token issuer"
            )        

        signing_key = signing_client.get_signing_key_from_jwt(token)

        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=expected_audience,
            issuer=expected_issuer,
            options={
                "require":[
                    "exp",
                    "iat",
                    "iss",
                    "aud"
                ]
            }
        )

        return claims

    except HTTPException:
        raise

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=401,
            detail="Access token has expired"
        )

    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid access token"
        )

    except Exception:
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
    if claims.get("iss") != ADMIN_ISSUER:
        raise HTTPException(
            status_code=403,
            detail="Admin authentication required"
        )

    roles = claims.get("roles",[])

    if "Billing.Admin" not in roles:
        raise HTTPException(
            status_code=403,
            detail="Billing Administrator role required"
        )

    return claims


def get_current_account(claims: dict = Depends(get_authenticated_user)):
    if claims.get("iss") != EXTERNAL_ISSUER:
        raise HTTPException(
            status_code=403,
            detail="Resident authentication required"
        )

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

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to resolve authenticated billing account"
        )

    finally:
        if conn:
            conn.close()

    if user:
        return user
    
    return provision_resident(object_id)


def validate_registration_request(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials

    try:
        signing_key = external_jwks_client.get_signing_key_from_jwt(token)

        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=EXTERNAL_API_CLIENT_ID,
            issuer=EXTERNAL_ISSUER,
            options={
                "require": ["exp","iat", "iss", "aud"]
            }
        )

        ##Verify the request comes from MS Entra

        caller_id = claims.get("azp") or claims.get("appid")

        if caller_id != EXTERNAL_EXTENSION_CALLER_ID:
            raise HTTPException(
                status_code=403,
                detail="Unauthorised registration extension caller"
            )

        return claims

    except HTTPException:
        raise

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=401,
            detail="Registration extension token has expired"
        )

    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid registration extension token"
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Registration extension authentication failed"
        )