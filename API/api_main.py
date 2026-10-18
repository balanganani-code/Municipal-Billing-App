from auth import require_admin, get_current_account, validate_registration_request
from database import get_connection
from registration_validation import validate_sa_id, validate_sa_cellphone

from fastapi import FastAPI, HTTPException, Depends
from pydantic import BaseModel, Field, EmailStr, model_validator
from typing import Literal

import logging


app = FastAPI(title="Billing Platform API", version="1.0")

##PUT API JSON HANDLING

class QueryCreate(BaseModel):
    invoice_id: int | None = None
    category: str
    description: str


class PaymentCreate(BaseModel):
    amount: float = Field(gt=0)


class QueryUpdate(BaseModel):
    status: Literal["Open", "Under Review", "Resolved"]


class ProfileUpdate(BaseModel):
    email: EmailStr | None = None
    cellphone_number: str | None = Field(default=None, pattern=r"^[0-9]{10}$")


class UserCreate(BaseModel):
    id_number: str = Field(pattern=r"^[0-9]{13}$")
    email: EmailStr
    cellphone_number: str = Field(pattern=r"^[0-9]{10}$")
    first_name: str
    last_name: str


class UserUpdate(BaseModel):
    email: EmailStr | None = None
    cellphone_number: str | None = Field(default=None, pattern=r"^[0-9]{10}$")
    first_name: str | None = None
    last_name: str | None = None


class ReadingCreate(BaseModel):
    service_type: Literal["water", "electricity", "sewage", "waste"]
    reading: float = Field(ge=0)


class ReadingUpdate(BaseModel):
    reading: float | None = Field(default=None, ge=0)
    service_type: Literal["water", "electricity", "sewage", "waste"] | None = None


class PropertyCreate(BaseModel):
    street_address: str
    suburb: str
    city: str
    postal_code: int
    zoning: Literal["residential", "commercial", "industrial", "agricultural"]
    prepaid_electricity: bool
    account_owner: int


class PropertyUpdate(BaseModel):
    street_address: str | None = None
    suburb: str | None = None
    city: str | None = None
    postal_code: int | None = None
    zoning: Literal["residential", "commercial", "industrial", "agricultural"] | None = None
    prepaid_electricity: bool | None = None
    account_owner: int | None = None


class ValuationCreate(BaseModel):
    valuation: float = Field(gt=0)


class TariffCreate(BaseModel):
    service_type: Literal["water", "electricity", "sewage", "waste", "rate"]
    description: str | None = None
    rate: float = Field(gt=0)
    effective_from: float = Field(ge=0)
    effective_to: float | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def validate_range(self):
        if self.effective_to is not None and self.effective_to <= self.effective_from:
            raise ValueError("effective_to must be greater than effective_from")

        return self


class TariffUpdate(BaseModel):
    service_type: Literal["water", "electricity", "sewage", "waste", "rate"] | None = None
    description: str | None = None
    rate: float | None = Field(default=None, gt=0)
    effective_from: float | None = Field(default=None, ge=0)
    effective_to: float | None = Field(default=None, gt=0)
    current: bool | None = None


##HEALTH CHECKS

@app.get("/health")
def health():
    return {
        "status":"ok",
        "service":"billing-platform-api"
    }

logger = logging.getLogger(__name__)

@app.get("/health/database")
def database_health():
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("SELECT 1;")

        return {
            "status": "ok",
            "database": "connected"
        }

    except Exception:
        logger.exception("Database health check failed")

        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )

    finally:
        if conn:
            conn.close()


##USER REGISTRATION VALIDATION

@app.post("/api/auth/validate-registration")
def validate_registration(payload: dict, claims: dict = Depends(validate_registration_request)):
    attributes = (
        payload.get("data",{})
        .get("userSignUpInfo",{})
        .get("attributes",{})
    )

    id_number = attributes.get("extension_3ac8219c68644000bb58683881d8e7c0_IDNumber", {})
    cellphone = attributes.get("extension_3ac8219c68644000bb58683881d8e7c0_CellphoneNumber", {})

    id_value = id_number.get("value") if isinstance(id_number, dict) else None
    cellphone_value = cellphone.get("value") if isinstance(cellphone, dict) else None

    errors = {}

    if not validate_sa_id(id_value):
        errors["extension_3ac8219c68644000bb58683881d8e7c0_IDNumber"] = ("ID number must contain exactly 13 digits.")

    if not validate_sa_cellphone(cellphone_value):
        errors["extension_3ac8219c68644000bb58683881d8e7c0_CellphoneNumber"] = ("Enter a valid 10-digit South African cellphone number.")

    if errors:
        return {
            "data": {
                "@odata.type": "microsoft.graph.onAttributeCollectionSubmitResponseData",
                "actions": [
                    {
                        "@odata.type": "microsoft.graph.attributeCollectionSubmit.showValidationError",
                        "message": "Please correct the invalid registration details.",
                        "attributeErrors": errors
                    }
                ]
            }
        }

    return {
        "data": {
            "@odata.type": "microsoft.graph.onAttributeCollectionSubmitResponseData",
            "actions": [
                {
                    "@odata.type": "microsoft.graph.attributeCollectionSubmit.continueWithDefaultBehavior"
                }
            ]
        }
    }   

##USERS


@app.get("/api/me")
def get_user(account: dict = Depends(get_current_account)):
    account_id = account["account_id"]

    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number 
                FROM users.user
                WHERE
                account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

        if not user:
            raise HTTPException(
                status_code=404,
                detail="User not found"
            )

        return user

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve user"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/me/properties")
def get_user_properties(account: dict = Depends(get_current_account)):
    account_id = account["account_id"]
    
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

            cur.execute("""
                SELECT *
                FROM rates.property
                WHERE account_owner = %s
                ORDER BY property_id;
            """, (account_id,))

            properties = cur.fetchall()

        user["properties"] = properties

        return user

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve user properties"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/me/invoices")
def get_user_invoices(account: dict = Depends(get_current_account)):
    account_id = account["account_id"]
    
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number 
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

            cur.execute("""
                SELECT billing.invoice.*
                FROM billing.invoice
                JOIN rates.property
                ON billing.invoice.property_id = rates.property.property_id
                WHERE rates.property.account_owner = %s
                ORDER BY billing.invoice.generated_date DESC;
            """, (account_id,))

            invoices = cur.fetchall()

        user["invoices"] = invoices

        return user

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve user invoices"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/me/invoices/{invoice_id}")
def get_my_invoice(
    invoice_id: int, account: dict = Depends(get_current_account)):
    account_id = account["account_id"]

    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT billing.invoice.*
                FROM billing.invoice
                JOIN rates.property
                    ON billing.invoice.property_id = rates.property.property_id
                WHERE billing.invoice.invoice_id = %s
                AND rates.property.account_owner = %s;
            """, (
                invoice_id,
                account_id
            ))

            invoice = cur.fetchone()

            if not invoice:
                raise HTTPException(
                    status_code=404,
                    detail="Invoice not found"
                )

            cur.execute("""
                SELECT *
                FROM billing.invoice_item
                WHERE invoice_id = %s;
            """, (invoice_id,))

            items = cur.fetchall()

        invoice["items"] = items

        return invoice

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve invoice"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/me/payments")
def get_user_payments(account: dict = Depends(get_current_account)):
    account_id = account["account_id"]
    
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT 
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

            cur.execute("""
                SELECT billing.payment.*
                FROM billing.payment
                JOIN billing.invoice
                    ON billing.payment.invoice_id = billing.invoice.invoice_id
                JOIN rates.property
                    ON billing.invoice.property_id = rates.property.property_id
                WHERE rates.property.account_owner = %s
                ORDER BY billing.payment.date_paid DESC;
            """, (account_id,))

            payments = cur.fetchall()

        user["payments"] = payments

        return user

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve user payments"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/me/queries")
def get_user_queries(account: dict = Depends(get_current_account)):
    account_id = account["account_id"]
    
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT 
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

            cur.execute("""
                SELECT *
                FROM billing.query
                WHERE account_id = %s
                ORDER BY created_date DESC;
            """, (account_id,))

            queries = cur.fetchall()

        user["queries"] = queries

        return user

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve user queries"
        )

    finally:
        if conn:
            conn.close()


@app.post("/api/me/queries", status_code=201)
def create_query(query: QueryCreate, account: dict = Depends(get_current_account)):
    account_id = account["account_id"]
    
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT account_id
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )
            
            #Confirm if invoice exists
            if query.invoice_id is not None:
                cur.execute("""
                    SELECT billing.invoice.invoice_id
                    FROM billing.invoice
                    JOIN rates.property
                        ON billing.invoice.property_id = rates.property.property_id
                    WHERE billing.invoice.invoice_id = %s
                    AND rates.property.account_owner = %s;
                """, (
                    query.invoice_id,
                    account_id
                ))
                invoice = cur.fetchone()

                if not invoice:
                    raise HTTPException(
                        status_code=404,
                        detail="Invoice not found"
                    )

            cur.execute("""
                INSERT INTO billing.query(
                    account_id,
                    invoice_id,
                    category,
                    description
                )
                VALUES (%s, %s, %s, %s)
                RETURNING *;
            """, (
                account_id,
                query.invoice_id,
                query.category,
                query.description
            ))

            created_query = cur.fetchone()

        conn.commit()

        return created_query 

    except HTTPException:
        if conn:
            conn.rollback()
        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to create query"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/me/summary")
def get_user_summary(account: dict = Depends(get_current_account)):
    account_id = account["account_id"]
    
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            # Get user
            cur.execute("""
                SELECT 
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

            # Get properties
            cur.execute("""
                SELECT
                    property_id,
                    street_address,
                    suburb,
                    city,
                    prepaid_electricity
                FROM rates.property
                WHERE account_owner = %s
                ORDER BY property_id;
            """, (account_id,))

            properties = cur.fetchall()

            # Get all outstanding invoices for all properties owned by the user
            cur.execute("""
                SELECT
                    rates.property.property_id,
                    billing.invoice.invoice_id,
                    billing.invoice.generated_date,
                    billing.invoice.due_date,
                    billing.invoice.amount,
                    billing.invoice.status,
                    billing.invoice.amount - COALESCE(SUM(billing.payment.amount), 0) AS outstanding_amount
                FROM rates.property
                JOIN billing.invoice
                    ON rates.property.property_id = billing.invoice.property_id
                LEFT JOIN billing.payment
                    ON billing.invoice.invoice_id = billing.payment.invoice_id
                WHERE rates.property.account_owner = %s
                AND billing.invoice.status = 'Unpaid'
                GROUP BY
                    rates.property.property_id,
                    billing.invoice.invoice_id,
                    billing.invoice.generated_date,
                    billing.invoice.due_date,
                    billing.invoice.amount,
                    billing.invoice.status
                ORDER BY
                    rates.property.property_id,
                    billing.invoice.generated_date DESC;
            """, (account_id,))

            outstanding_invoices = cur.fetchall()

            # Get recent payments
            cur.execute("""
                SELECT
                    billing.payment.payment_id,
                    billing.payment.amount,
                    billing.payment.date_paid,
                    billing.payment.invoice_id
                FROM billing.payment
                JOIN billing.invoice
                    ON billing.payment.invoice_id = billing.invoice.invoice_id
                JOIN rates.property
                    ON billing.invoice.property_id = rates.property.property_id
                WHERE rates.property.account_owner = %s
                ORDER BY billing.payment.date_paid DESC;
            """, (account_id,))

            payments = cur.fetchall()

            # Count open queries
            cur.execute("""
                SELECT COUNT(*) AS open_queries
                FROM billing.query
                WHERE account_id = %s
                AND status <> 'Resolved';
            """, (account_id,))

            query_result = cur.fetchone()

        # Group invoices by property
        invoices_by_property = {}

        for invoice in outstanding_invoices:
            property_id = invoice["property_id"]

            if property_id not in invoices_by_property:
                invoices_by_property[property_id] = []

            invoices_by_property[property_id].append(invoice)

        # Attach invoices to each property
        for property in properties:
            property["outstanding_invoices"] = invoices_by_property.get(
                property["property_id"],
                []
            )

        # Calculate total outstanding balance
        current_balance = 0

        for invoice in outstanding_invoices:
            current_balance += invoice["outstanding_amount"]

        result = {
            "account_id": account_id,
            "customer_name": f"{user['first_name']} {user['last_name']}",
            "email": user["email"],
            "current_balance": current_balance,
            "properties": properties,
            "recent_payments": payments[:5],
            "open_queries": query_result["open_queries"]
        }

        return result

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve user summary"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/me/profile")
def get_user_profile(account: dict = Depends(get_current_account)):
    account_id = account["account_id"]
    
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    account_id,
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            profile = cur.fetchone()

            if not profile:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

        return profile

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve profile"
        )

    finally:
        if conn:
            conn.close()


@app.put("/api/me/profile")
def update_profile(profile:ProfileUpdate, account: dict = Depends(get_current_account)):
    account_id = account["account_id"]
    
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            ##Confirm user exists
            cur.execute("""
                SELECT 
                    account_id,
                    email,
                    cellphone_number
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

            if profile.cellphone_number is None:
                cellphone_number = user["cellphone_number"]
            else:
                cellphone_number = profile.cellphone_number

            if profile.email is None:
                email = user["email"]
            else:
                email = profile.email

            cur.execute("""
                UPDATE users.user
                SET
                    email = %s,
                    cellphone_number = %s
                WHERE account_id = %s
                RETURNING
                    account_id,
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number;
                """, (
                    email,
                    cellphone_number,
                    account_id
                ))

            updated_profile = cur.fetchone()

        conn.commit()

        return updated_profile

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to update profile"
        )

    finally:
        if conn:
            conn.close()


@app.post("/api/me/invoices/{invoice_id}/payments", status_code=201)
def create_payment(invoice_id: int, payment: PaymentCreate, account: dict = Depends(get_current_account)):
    account_id = account["account_id"]
    
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            # Check if invoice exists
            cur.execute("""
                SELECT billing.invoice.*
                FROM billing.invoice
                JOIN rates.property
                    ON billing.invoice.property_id = rates.property.property_id
                WHERE billing.invoice.invoice_id = %s
                AND rates.property.account_owner = %s;
            """, (
                invoice_id,
                account_id
            ))
            invoice = cur.fetchone()

            if not invoice:
                raise HTTPException(
                    status_code=404,
                    detail="Invoice not found"
                )

            # Get total already paid
            cur.execute("""
                SELECT COALESCE(SUM(amount), 0) AS total_paid
                FROM billing.payment
                WHERE invoice_id = %s;
            """, (invoice_id,))

            payment_total = cur.fetchone()

            total_paid = payment_total["total_paid"]
            outstanding_balance = invoice["amount"] - total_paid

            if outstanding_balance <= 0:
                raise HTTPException(
                    status_code=400,
                    detail="Invoice is already paid"
                )

            if payment.amount > outstanding_balance:
                raise HTTPException(
                    status_code=400,
                    detail=f"Payment exceeds outstanding balance of {outstanding_balance}"
                )

            # Create payment
            cur.execute("""
                INSERT INTO billing.payment (
                    amount,
                    date_paid,
                    invoice_id
                )
                VALUES (%s, CURRENT_DATE, %s)
                RETURNING *;
            """, (
                payment.amount,
                invoice_id
            ))

            created_payment = cur.fetchone()

            # Work out balance after payment
            outstanding_balance -= payment.amount

            # Update invoice if fully paid
            if outstanding_balance == 0:
                cur.execute("""
                    UPDATE billing.invoice
                    SET status = 'Paid'
                    WHERE invoice_id = %s;
                """, (invoice_id,))

        conn.commit()

        return {
            "payment": created_payment,
            "outstanding_balance": outstanding_balance,
            "invoice_status": "Paid" if outstanding_balance == 0 else "Unpaid"
        }

    except HTTPException:
        if conn:
            conn.rollback()
        raise

    except Exception as e:
        if conn:
            conn.rollback()

        print("Create payment error:", str(e))

        raise HTTPException(
            status_code=500,
            detail="Failed to create payment"
        )

    finally:
        if conn:
            conn.close()
 

##PROPERTIES

@app.get("/api/admin/properties")
def get_properties(claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute("""
            SELECT *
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


@app.get("/api/admin/properties/{property_id}")
def get_property(property_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()
        with conn.cursor() as cur:
            cur.execute("""
            SELECT *
            FROM rates.property 
            WHERE
            property_id = %s;
            """, (property_id,))

            property = cur.fetchone()

        if not property:
            raise HTTPException(
                status_code=404,
                detail="Propety not found"
            )

        return property

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve properties"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/admin/properties/{property_id}/valuations")
def get_valuations(property_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT *
                FROM rates.property
                WHERE property_id = %s;
            """, (property_id,))

            property = cur.fetchone()

            if not property:
                raise HTTPException(
                    status_code=404,
                    detail="Property not found"
                )

            cur.execute("""
                SELECT *
                FROM rates.valuation
                WHERE property_id = %s
                ORDER BY date_of_valuation DESC;
            """, (property_id,))

            valuations = cur.fetchall()

        property["valuations"] = valuations

        return property

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve property valuation"
        )

    finally:
        if conn:
            conn.close()
        

@app.get("/api/admin/properties/{property_id}/readings")
def get_readings(property_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT *
                FROM rates.property
                WHERE property_id = %s;
            """, (property_id,))

            property = cur.fetchone()

            if not property:
                raise HTTPException(
                    status_code=404,
                    detail="Property not found"
                )

            cur.execute("""
                SELECT *
                FROM rates.service_reading
                WHERE property_id = %s
                ORDER BY date_of_reading DESC;
            """, (property_id,))

            readings = cur.fetchall()

        property["readings"] = readings

        return property

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve property readings"
        )

    finally:
        if conn:
            conn.close()        


@app.get("/api/admin/properties/{property_id}/readings/{service_type}")
def get_service_reading(property_id:int, service_type:str, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            ##Confirm property exists
            cur.execute("""
                SELECT property_id
                FROM rates.property
                WHERE property_id = %s;
            """, (property_id,))

            property = cur.fetchone()

            if not property:
                raise HTTPException(
                    status_code=404,
                    detail="Property not found"
                )

            cur.execute("""
                SELECT *
                FROM rates.service_reading
                WHERE property_id = %s
                AND LOWER(service_type) = LOWER(%s)
                ORDER BY date_of_reading DESC;
            """, (
                property_id, 
                service_type
            ))

            service_readings = cur.fetchall()

            property[f"{service_type.lower()}"] = service_readings

        return property

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve service readings"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/admin/properties/{property_id}/invoices")
def get_property_invoices(property_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            #Check if property exists
            cur.execute("""
                SELECT *
                FROM rates.property
                WHERE property_id = %s;
            """, (property_id,))

            property = cur.fetchone()

            if not property:
                raise HTTPException(
                    status_code=404,
                    detail="Property not found"
                )

            cur.execute("""
                SELECT *
                FROM billing.invoice
                WHERE property_id = %s
                ORDER BY generated_date DESC
            """, (property_id,))

            invoices = cur.fetchall()

        property["invoices"] = invoices

        return property

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve invoices"
        )

    finally:
        if conn:
            conn.close()

            
##INVOICES


@app.get("/api/admin/invoices")
def get_invoices(claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM billing.invoice
                ORDER BY generated_date DESC;
            """)

            invoices = cur.fetchall()

        return invoices

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve invoices"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/admin/invoices/{invoice_id}")
def get_invoice(invoice_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM billing.invoice
                WHERE invoice_id = %s;
            """, (invoice_id,))

            invoice = cur.fetchone()

            if not invoice:
                raise HTTPException(
                    status_code=404,
                    detail="Invoice not found"
                )

            cur.execute("""
                SELECT *
                FROM billing.invoice_item
                WHERE invoice_id = %s;
            """, (invoice_id,))

            items = cur.fetchall()

        invoice["items"] = items

        return invoice

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve invoice"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/admin/invoices/{invoice_id}/payments")
def get_invoice_payments(invoice_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM billing.invoice
                WHERE invoice_id = %s;
            """, (invoice_id,))

            invoice = cur.fetchone()

            if not invoice:
                raise HTTPException(
                    status_code=404,
                    detail="Invoice not found"
                )

            cur.execute("""
                SELECT *
                FROM billing.payment
                WHERE invoice_id = %s;
            """, (invoice_id,))

            payments = cur.fetchall()

        invoice["payments"] = payments

        return invoice

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve invoice payments"
        )

    finally:
        if conn:
            conn.close()


##PAYMENTS

@app.get("/api/admin/payments")
def get_payments(claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM billing.payment
                ORDER BY date_paid DESC;
            """)

            payments = cur.fetchall()

        return payments

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve payments"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/admin/payments/{payment_id}")
def get_payment(payment_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM billing.payment
                WHERE payment_id = %s;
            """, (payment_id,))

            payment = cur.fetchone()

        if not payment:
            raise HTTPException(
                status_code=404,
                detail="Payment not found"
            )

        return payment

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve payment"
        )

    finally:
        if conn:
            conn.close()


##QUERIES

@app.get("/api/admin/queries")
def get_queries(claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM billing.query
                ORDER BY created_date DESC;
            """)

            queries = cur.fetchall()

        return queries

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve queries"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/admin/queries/{query_id}")
def get_query(query_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM billing.query
                WHERE query_id = %s;
            """, (query_id,))

            query = cur.fetchone()

        if not query:
            raise HTTPException(
                status_code=404,
                detail="Query not found"
            )

        return query

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve query"
        )

    finally:
        if conn:
            conn.close()    
        

##TARIFF

@app.get("/api/admin/tariffs")
def get_tariffs(claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM billing.tariff
                ORDER BY service_type, effective_from;
            """)

            tariffs = cur.fetchall()

        return tariffs

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve tariffs"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/admin/tariffs/{tariff_id}")
def get_tariff(tariff_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM billing.tariff
                WHERE tariff_id = %s;
            """, (tariff_id,))

            tariff = cur.fetchone()

        if not tariff:
            raise HTTPException(
                status_code=404,
                detail="Tariff not found"
            )

        return tariff

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve tariff"
        )

    finally:
        if conn:
            conn.close()


##ADMIN

@app.get("/api/admin/users")
def get_admin_users(claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    account_id,
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number
                FROM users.user
                ORDER BY account_id;
            """)

            users = cur.fetchall()

        return users

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve users"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/admin/users/{account_id}")
def get_admin_user(account_id: int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    account_id,
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

        return user

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve user"
        )

    finally:
        if conn:
            conn.close()


@app.post("/api/admin/users", status_code=201)
def create_user(create_user:UserCreate, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            ##Confirm ID and Email has not been used already
            cur.execute("""
                SELECT account_id
                FROM users.user
                WHERE id_number = %s
                OR email = %s;
            """, (
                create_user.id_number,
                create_user.email
            ))

            user = cur.fetchone()

            if user:
                raise HTTPException(
                    status_code=409,
                    detail="ID number or email already exists"
                )

            cur.execute("""
                INSERT INTO users.user(
                    id_number,
                    email,
                    cellphone_number,
                    first_name,
                    last_name
                )
                VALUES (%s, %s, %s, %s, %s)
                RETURNING
                    account_id,
                    id_number,
                    email,
                    cellphone_number,
                    first_name,
                    last_name
            """, (
                create_user.id_number,
                create_user.email,
                create_user.cellphone_number,
                create_user.first_name,
                create_user.last_name
            ))

            created_user = cur.fetchone()

        conn.commit()

        return created_user

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to create user"
        )

    finally:
        if conn:
            conn.close()


@app.put("/api/admin/users/{account_id}")
def update_profile(account_id:int, update_user:UserUpdate, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            ##Confirm user exists
            cur.execute("""
                SELECT 
                    account_id,
                    email,
                    cellphone_number,
                    first_name,
                    last_name
                FROM users.user
                WHERE account_id = %s;
            """, (account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

            ##Confirm email is available

            cur.execute("""
                SELECT account_id
                FROM users.user
                WHERE email = %s
                AND account_id <> %s
            """, (
                update_user.email,
                account_id
            ))

            existing_email = cur.fetchone()

            if existing_email:
                raise HTTPException(
                    status_code=409,
                    detail="Email already exists"
                )

            if update_user.cellphone_number is None:
                cellphone_number = user["cellphone_number"]
            else:
                cellphone_number = update_user.cellphone_number

            if update_user.email is None:
                email = user["email"]
            else:
                email = update_user.email

            if update_user.first_name is None:
                first_name = user["first_name"]
            else:
                first_name = update_user.first_name

            if update_user.last_name is None:
                last_name = user["last_name"]
            else:
                last_name = update_user.last_name

            cur.execute("""
                UPDATE users.user
                SET
                    email = %s,
                    cellphone_number = %s,
                    first_name = %s,
                    last_name = %s
                WHERE account_id = %s
                RETURNING
                    account_id,
                    id_number,
                    email,
                    first_name,
                    last_name,
                    cellphone_number;
                """, (
                    email,
                    cellphone_number,
                    first_name,
                    last_name,
                    account_id
                ))

            updated_user = cur.fetchone()

        conn.commit()

        return updated_user

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to update user"
        )

    finally:
        if conn:
            conn.close()


@app.post("/api/admin/properties/{property_id}/readings", status_code=201)
def create_reading(property_id: int, reading:ReadingCreate, claims: dict = Depends(require_admin)):
    conn =None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT property_id
                FROM rates.property
                WHERE property_id = %s
            """, (property_id,))

            property = cur.fetchone()

            if not property:
                raise HTTPException(
                    status_code=404,
                    detail="Property not found"
                )

            ##Confirm that reading for water and electricity is higher than previous month

            if reading.service_type == "water" or reading.service_type == "electricity":
                cur.execute("""
                    SELECT reading
                    FROM rates.service_reading
                    WHERE property_id = %s
                    AND service_type = %s
                    ORDER BY date_of_reading DESC
                    LIMIT 1;
                """, (property_id,reading.service_type))

                previous_reading = cur.fetchone()

                if previous_reading:
                    if reading.reading < previous_reading["reading"]:
                        raise HTTPException(
                            status_code=400,
                            detail="New meter reading cannot be lower than the previous reading"
                        )

            cur.execute("""
                INSERT INTO rates.service_reading(
                    service_type,
                    date_of_reading,
                    reading,
                    property_id
                )
                VALUES (
                    %s,
                    CURRENT_DATE,
                    %s,
                    %s
                )
                RETURNING *
            """, (
                reading.service_type.lower(),
                reading.reading,
                property_id
            ))

            created_reading = cur.fetchone()

        conn.commit()

        return created_reading

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to create service reading"
        )

    finally:
        if conn:
            conn.close()


@app.put("/api/admin/readings/{service_reading_id}")
def update_reading(service_reading_id:int, update_reading:ReadingUpdate, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:

            cur.execute("""
                SELECT 
                    service_reading_id,
                    service_type,
                    reading,
                    property_id,
                    date_of_reading
                FROM rates.service_reading
                WHERE service_reading_id = %s;
            """, (service_reading_id,))

            service_reading = cur.fetchone()

            if not service_reading:
                raise HTTPException(
                    status_code=404,
                    detail="Service reading not found"
                )
                    
            if update_reading.reading is None:
                reading = service_reading["reading"]
            else:
                reading = update_reading.reading

            if update_reading.service_type is None:
                service_type = service_reading["service_type"].lower()
            else:
                service_type = update_reading.service_type.lower()

            #review previous service reading for electicity and water

            if service_type == "water" or service_type == "electricity":
                cur.execute("""
                    SELECT reading
                    FROM rates.service_reading
                    WHERE property_id = %s
                    AND service_type = %s
                    AND date_of_reading < %s
                    AND service_reading_id <> %s
                    ORDER BY date_of_reading DESC
                    LIMIT 1;
                """, (
                    service_reading["property_id"],
                    service_type,
                    service_reading["date_of_reading"],
                    service_reading["service_reading_id"]
                ))

                previous_reading = cur.fetchone()

                if previous_reading:
                    if reading < previous_reading["reading"]:
                        raise HTTPException(
                            status_code=400,
                            detail="New meter reading cannot be lower than the previous reading"
                        )

                cur.execute("""
                    SELECT reading
                    FROM rates.service_reading
                    WHERE property_id = %s
                    AND service_type = %s
                    AND date_of_reading > %s
                    AND service_reading_id <> %s
                    ORDER BY date_of_reading ASC
                    LIMIT 1;
                """, (
                    service_reading["property_id"],
                    service_type,
                    service_reading["date_of_reading"],
                    service_reading["service_reading_id"]
                ))

                next_reading = cur.fetchone()

                if next_reading:
                    if reading > next_reading["reading"]:
                        raise HTTPException(
                            status_code = 400,
                            detail = "New meter reading cannot be larger than the following reading"
                        )
                

            cur.execute("""
                UPDATE rates.service_reading
                SET 
                    service_type = %s,
                    reading = %s
                WHERE service_reading_id = %s
                RETURNING *;                
            """, (
                service_type,
                reading,
                service_reading_id                
            ))

            updated_reading = cur.fetchone()

        conn.commit()

        return updated_reading

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to update service reading"
        )

    finally:
        if conn:
            conn.close()


@app.post("/api/admin/properties", status_code=201)
def create_property(create_property: PropertyCreate, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT account_id
                FROM users.user
                WHERE account_id = %s;
            """, (create_property.account_owner,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )

            cur.execute("""
                INSERT INTO rates.property(
                    street_address,
                    suburb,
                    city,
                    postal_code,
                    zoning,
                    prepaid_electricity,
                    account_owner
                )
                VALUES(%s, %s, %s, %s, %s, %s, %s)
                RETURNING *;
                """, (
                    create_property.street_address,
                    create_property.suburb,
                    create_property.city,
                    create_property.postal_code,
                    create_property.zoning.lower(),
                    create_property.prepaid_electricity,
                    create_property.account_owner
                ))

            created_property = cur.fetchone()

        conn.commit()

        return created_property

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to create property"
        )

    finally:
        if conn:
            conn.close()


@app.put("/api/admin/properties/{property_id}")
def update_property(property_id:int, update_property: PropertyUpdate, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT *
                FROM rates.property
                WHERE property_id = %s;
            """, (property_id,))

            property = cur.fetchone()

            if not property:
                raise HTTPException(
                    status_code=404,
                    detail="Property not found"
                )

            if update_property.street_address is None:
                street_address = property["street_address"]
            else:
                street_address = update_property.street_address

            if update_property.suburb is None:
                suburb = property["suburb"]
            else:
                suburb = update_property.suburb

            if update_property.city is None:
                city = property["city"]
            else:
                city = update_property.city

            if update_property.postal_code is None:
                postal_code = property["postal_code"]
            else:
                postal_code = update_property.postal_code

            if update_property.zoning is None:
                zoning = property["zoning"].lower()
            else:
                zoning = update_property.zoning.lower()

            if update_property.prepaid_electricity is None:
                prepaid_electricity = property["prepaid_electricity"]
            else:
                prepaid_electricity = update_property.prepaid_electricity

            if update_property.account_owner is None:
                account_owner = property["account_owner"]
            else:
                cur.execute("""
                    SELECT account_id
                    FROM users.user
                    WHERE account_id = %s
                """, (update_property.account_owner,))

                user = cur.fetchone()

                if not user:
                    raise HTTPException(
                        status_code=404,
                        detail="User does not exist"
                    )
                
                account_owner = update_property.account_owner

            cur.execute("""
                UPDATE rates.property
                SET
                    street_address = %s,
                    suburb = %s,
                    city = %s,
                    postal_code = %s,
                    zoning = %s,
                    prepaid_electricity = %s,
                    account_owner = %s
                WHERE property_id = %s
                RETURNING *;
            """, (
                street_address,
                suburb,
                city,
                postal_code,
                zoning,
                prepaid_electricity,
                account_owner,
                property_id
            ))

            updated_property = cur.fetchone()

        conn.commit()

        return updated_property

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback() 

        raise HTTPException(
            status_code=500,
            detail="Failed to update property"
        )

    finally:
        if conn:
            conn.close()


@app.post("/api/admin/properties/{property_id}/valuations", status_code=201)
def create_valuation(property_id: int, valuation:ValuationCreate, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT property_id
                FROM rates.property
                WHERE property_id = %s;
            """, (property_id,))

            property = cur.fetchone()

            if not property:
                raise HTTPException(
                    status_code=404,
                    detail="Property not found"
                )

            cur.execute("""
                INSERT INTO rates.valuation(
                    valuation,
                    date_of_valuation,
                    property_id
                )
                VALUES(
                    %s,
                    CURRENT_DATE,
                    %s
                )
                RETURNING *
                """, (
                    valuation.valuation,
                    property_id
                ))

            created_valuation = cur.fetchone()

            cur.execute("""
                UPDATE rates.property
                SET
                    date_of_evaluation = CURRENT_DATE
                WHERE property_id = %s;
            """, (property_id,))

        conn.commit()

        return created_valuation

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to create valuation"
        )

    finally:
        if conn:
            conn.close()


@app.post("/api/admin/tariffs", status_code=201)
def create_tariff(tariff: TariffCreate, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO billing.tariff(
                    service_type,
                    description,
                    rate,
                    effective_from,
                    effective_to
                )
                VALUES(%s, %s, %s, %s, %s)
                RETURNING *;
            """,(
                tariff.service_type,
                tariff.description,
                tariff.rate,
                tariff.effective_from,
                tariff.effective_to
            ))

            created_tariff = cur.fetchone()

        conn.commit()

        return created_tariff

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to create tariff"
        )

    finally:
        if conn:
            conn.close()


@app.put("/api/admin/tariffs/{tariff_id}")
def update_tariff(tariff_id: int, update_tariff:TariffUpdate, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT *
                FROM billing.tariff
                WHERE tariff_id = %s
            """, (tariff_id,))

            tariff = cur.fetchone()

            if not tariff:
                raise HTTPException(
                    status_code=404,
                    detail="Tariff not found"
                )

            if update_tariff.service_type is None:
                service_type = tariff["service_type"]
            else:
                service_type = update_tariff.service_type

            if update_tariff.description is None:
                description = tariff["description"]
            else:
                description = update_tariff.description

            if update_tariff.rate is None:
                rate = tariff["rate"]
            else:
                rate = update_tariff.rate

            if update_tariff.effective_from is None:
                effective_from = tariff["effective_from"]
            else:
                effective_from = update_tariff.effective_from

            if update_tariff.effective_to is None:
                effective_to = tariff["effective_to"]
            else:
                effective_to = update_tariff.effective_to

            if update_tariff.current is None:
                current = tariff["current"]
            else:
                current = update_tariff.current

            if effective_to is not None and effective_to <= effective_from:
                raise HTTPException(
                    status_code=400,
                    detail="effective_to must be greater than effective_from"
                )

            cur.execute("""
                UPDATE billing.tariff
                SET
                    service_type = %s,
                    description = %s,
                    rate = %s,
                    effective_to = %s,
                    effective_from = %s,
                    current = %s
                WHERE tariff_id = %s
                RETURNING *
            """, (
                service_type,
                description,
                rate,
                effective_to,
                effective_from,
                current,
                tariff_id
            ))

            updated_tariff = cur.fetchone()

        conn.commit()

        return updated_tariff

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to update tariff"
        )

    finally:
        if conn:
            conn.close()


@app.post("/api/admin/properties/{property_id}/invoices", status_code=201)
def create_invoice(property_id:int, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            ##Confirm property exists

            cur.execute("""
                SELECT 
                    property_id,
                    prepaid_electricity
                FROM rates.property
                WHERE property_id = %s;
            """, (property_id,))

            property = cur.fetchone()

            if not property:
                raise HTTPException(
                    status_code=404,
                    detail="Property not found"
                )

            ##Check if invoice is already generated

            cur.execute("""
                SELECT invoice_id
                FROM billing.invoice
                WHERE property_id = %s
                AND generated_date >= date_trunc('month', CURRENT_DATE)
                AND generated_date < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'
            """,(property_id,))

            invoice = cur.fetchone()

            if invoice:
                raise HTTPException(
                    status_code=409,
                    detail="Invoice already generated"
                )

            ##Fetch service readings

            cur.execute("""
            SELECT
                service_type,
                reading,
                date_of_reading
            FROM rates.service_reading
            WHERE property_id = %s
            AND date_of_reading >= date_trunc('month', CURRENT_DATE) - INTERVAL '1 month'
            AND date_of_reading < date_trunc('month', CURRENT_DATE)
            ORDER BY service_type;
            """, (property_id,))

            service_readings = cur.fetchall()

            ##Confirm all service readings required are captured

            reading_counts = {}

            for service_reading in service_readings:
                service_type = service_reading["service_type"].lower()

                if service_type not in reading_counts:
                    reading_counts[service_type] = 0

                reading_counts[service_type] += 1

            required_services = {
                "water",
                "sewage",
                "waste"
            }

            if not property["prepaid_electricity"]:
                required_services.add("electricity")

            missing_services = {
                service for service in required_services
                if reading_counts.get(service, 0) == 0
            }

            if missing_services:
                raise HTTPException(
                    status_code=400,
                    detail=f"Missing service readings for billing cycle: {','.join(sorted(missing_services))}"
                )

            duplicate_services = {
                service for service in required_services
                if reading_counts.get(service, 0) > 1
            }

            if duplicate_services:
                raise HTTPException(
                    status_code=409,
                    detail=f"Multiple service readings captured for billing cycle: {', '.join(sorted(duplicate_services))}"
                )

            ##Fetch tariffs

            cur.execute("""
                SELECT
                    tariff_id,
                    service_type,
                    rate,
                    effective_from,
                    effective_to
                FROM billing.tariff
                WHERE current = TRUE
                ORDER BY service_type, effective_from;
            """)

            tariffs = cur.fetchall()

            rate_tarrifs = [
                tariff for tariff in tariffs
                if tariff["service_type"].lower() == "rate"
            ]

            if len(rate_tarrifs) != 1:
                raise HTTPException(
                    status_code = 400,
                    detail="Expected to receive one current property rates."
                )

            ##Fetch latest property valuation

            cur.execute("""
                SELECT valuation
                FROM rates.valuation
                WHERE property_id = %s
                AND date_of_valuation <= CURRENT_DATE
                ORDER BY date_of_valuation DESC;
            """, (property_id,))

            valuation = cur.fetchone()

            if not valuation:
                raise HTTPException(
                    status_code=400,
                    detail="No valuation for the property"
                )

            #Generate invoice

            cur.execute("""
                INSERT INTO billing.invoice (
                    generated_date,
                    due_date,
                    amount,
                    status,
                    property_id
                )
                VALUES (
                    CURRENT_DATE,
                    CURRENT_DATE + INTERVAL '1 month',
                    0,
                    'Unpaid',
                    %s
                )
                RETURNING *;
            """, (property_id,))

            created_invoice = cur.fetchone()

            invoice_total = 0

            for tariff in rate_tarrifs:
                amount = round(valuation["valuation"] * tariff["rate"],2)

                cur.execute("""
                    INSERT INTO billing.invoice_item (
                        date_captured,
                        service_type,
                        units_consumed,
                        rate,
                        amount,
                        invoice_id,
                        tariff_id
                    )
                    VALUES (
                        CURRENT_DATE,
                        %s,
                        1,
                        %s,
                        %s,
                        %s,
                        %s
                    )
                    RETURNING *;
                """, (
                    tariff["service_type"],
                    tariff["rate"],
                    amount,
                    created_invoice["invoice_id"],
                    tariff["tariff_id"]
                ))

                invoice_total += amount


            for service_reading in service_readings:
                service_type = service_reading["service_type"].lower()

                if service_type == "electricity" and property["prepaid_electricity"]:
                    continue

                ## Get previous water and electricity reading
                if service_type in ["water","electricity"]:
                    cur.execute("""
                        SELECT reading
                        FROM rates.service_reading
                        WHERE service_type = %s
                        AND date_of_reading < %s
                        AND property_id = %s
                        ORDER BY date_of_reading DESC
                        LIMIT 1;
                    """,(
                        service_type,
                        service_reading["date_of_reading"],
                        property_id,
                    ))

                    previous_reading = cur.fetchone()

                    if not previous_reading:
                        raise HTTPException(
                            status_code=400,
                            detail=f"No previous meter reading found for {service_type}"
        )
                    usage = service_reading["reading"] - previous_reading["reading"]
            
                    if usage < 0:
                        raise HTTPException(
                            status_code=400,
                            detail=f"Invalid cumulative reading for {service_type}"
                        )
                else:
                    usage = service_reading["reading"]

                service_tariffs = [
                    tariff for tariff in tariffs
                    if tariff["service_type"].lower() == service_type
                ]

                if not service_tariffs:
                    raise HTTPException(
                        status_code=400,
                        detail=f"No current tariff found for {service_type}"
                    )
              
                for tariff in service_tariffs:                      
                    effective_from = tariff["effective_from"]
                    effective_to = tariff["effective_to"]

                    if usage <= effective_from:
                        continue

                    if effective_to is None:
                        units_consumed = usage - effective_from
                    else:
                        units_consumed = min(usage, effective_to) - effective_from

                    if units_consumed <= 0:
                        continue

                    amount = units_consumed * tariff["rate"]

                    cur.execute("""
                        INSERT INTO billing.invoice_item (
                            date_captured,
                            service_type,
                            units_consumed,
                            rate,
                            amount,
                            invoice_id,
                            tariff_id
                        )
                        VALUES (
                            CURRENT_DATE,
                            %s,
                            %s,
                            %s,
                            %s,
                            %s,
                            %s
                        )
                        RETURNING *;
                    """, (
                        service_type,
                        units_consumed,
                        tariff["rate"],
                        amount,
                        created_invoice["invoice_id"],
                        tariff["tariff_id"]
                    ))

                    invoice_total += amount

            cur.execute("""
                UPDATE billing.invoice
                SET amount = %s
                WHERE invoice_id = %s
                RETURNING *
            """, (
                invoice_total,
                created_invoice["invoice_id"]
            ))

            completed_invoice = cur.fetchone()

        conn.commit()

        return completed_invoice

    except HTTPException:
        if conn:
            conn.rollback()

        raise

    except Exception:
        if conn:
            conn.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to generate invoice"
        )

    finally:
        if conn:
            conn.close()
        

@app.put("/api/admin/queries/{query_id}/status")
def update_query(query_id:int, updatequery: QueryUpdate, claims: dict = Depends(require_admin)):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            #Confirm if query exists

            cur.execute("""
                SELECT query_id
                FROM billing.query
                WHERE query_id = %s;
            """, (query_id,))

            query = cur.fetchone()

            if not query:
                raise HTTPException(
                    status_code=404,
                    detail="Query not found"
                )

            if updatequery.status == "Resolved":
                cur.execute("""
                    UPDATE billing.query
                    SET
                        status = %s,
                        resolved_date = CURRENT_DATE
                    WHERE query_id = %s
                    RETURNING *;
                """, (
                    updatequery.status,
                    query_id                    
                ))
            else:
                cur.execute("""
                    UPDATE billing.query
                    SET
                        status = %s,
                        resolved_date = NULL
                    WHERE query_id = %s
                    RETURNING *
                """, (
                    updatequery.status,
                    query_id                    
                ))

            updated_query = cur.fetchone()

        conn.commit()
        
        return updated_query

    except HTTPException:
        if conn:
            conn.rollback()
        raise

    except Exception:
        if conn:
            conn.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to update query"
        )

    finally:
        if conn:
            conn.close()
