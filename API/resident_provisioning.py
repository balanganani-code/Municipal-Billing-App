from fastapi import HTTPException
from psycopg2 import IntegrityError

from database import get_connection
from graph_client import get_entra_user, EXTERNAL_CELLPHONE_ATTRIBUTE, EXTERNAL_ID_NUMBER_ATTRIBUTE


def provision_resident(object_id: str):
    entra_user = get_entra_user(object_id)

    first_name = entra_user.get("givenName")
    last_name = entra_user.get("surname")
    email = entra_user.get("mail")
    id_number = entra_user.get(EXTERNAL_ID_NUMBER_ATTRIBUTE)
    cellphone_number = entra_user.get(EXTERNAL_CELLPHONE_ATTRIBUTE)

    if not all ([
        first_name,
        last_name,
        email,
        id_number,
        cellphone_number
    ]):
        raise HTTPException(
            status_code=422,
            detail="Resident registration information is incomplete"
        )

    if not (
        len(id_number) == 13
        and id_number.isascii()
        and id_number.isdigit()
        and len(cellphone_number) == 10
        and cellphone_number.isascii()
        and cellphone_number.isdigit()
    ):
        raise HTTPException(
            status_code=422,
            detail="Resident registration information is invalid"
        )

    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            ## Check if user already exists
            cur.execute("""
                SELECT
                    account_id,
                    email,
                    first_name,
                    last_name
                FROM users.user
                WHERE external_object_id = %s;
            """, (object_id,))

            existing_user = cur.fetchone()

            if existing_user:
                return existing_user

            ## Check if email or ID already used

            cur.execute("""
                SELECT account_id
                FROM users.user
                WHERE id_number = %s or email = %s;
            """, (id_number, email))

            user = cur.fetchone()

            if user:
                raise HTTPException(
                    status_code=409,
                    detail="An account with these registration details already exists"
                )

            ## Create a new account

            cur.execute("""
                INSERT INTO users.user (
                    external_object_id,
                    id_number,
                    email,
                    cellphone_number,
                    first_name,
                    last_name
                )
                VALUES (%s,%s,%s,%s,%s,%s)
                RETURNING
                    account_id,
                    email,
                    first_name,
                    last_name;
            """, (
                object_id,
                id_number,
                email,
                cellphone_number,
                first_name,
                last_name
            ))

            created_user = cur.fetchone()

        conn.commit()

        return created_user

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except IntegrityError:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=409,
            detail="An account with these registration details already exists"
        )

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to provision resident account"
        )

    finally:
        if conn:
            conn.close()

            
