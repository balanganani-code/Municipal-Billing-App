from fastapi import FastAPI, HTTPException
from database import get_connection
from pydantic import BaseModel, Field, EmailStr
from typing import Literal

app = FastAPI(title="Billing Platform API", version="1.0")

##PUT API JSON HANDLING

class QueryCreate(BaseModel):
    account_id: int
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


##HEALTH CHECKS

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


##USERS


@app.get("/api/users")
def get_users():
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
                FROM users.user
                ORDER BY account_id DESC;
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


@app.get("/api/users/{account_id}")
def get_user(account_id:int):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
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


@app.get("/api/users/{account_id}/properties")
def get_user_properties(account_id:int):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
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


@app.get("/api/users/{account_id}/invoices")
def get_user_invoices(account_id:int):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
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


@app.get("/api/users/{account_id}/payments")
def get_user_payments(account_id:int):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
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


@app.get("/api/users/{account_id}/queries")
def get_user_queries(account_id:int):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT * 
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


@app.get("/api/users/{account_id}/summary")
def get_user_summary(account_id: int):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            # Get user
            cur.execute("""
                SELECT *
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
                    billing.invoice.status
                FROM rates.property
                JOIN billing.invoice
                    ON rates.property.property_id = billing.invoice.property_id
                WHERE rates.property.account_owner = %s
                AND billing.invoice.status = 'Unpaid'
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
            current_balance += invoice["amount"]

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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve user summary"
        )

    finally:
        if conn:
            conn.close()


@app.get("/api/users/{account_id}/profile")
def get_user_profile(account_id: int):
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


@app.put("/api/users/{account_id}/profile")
def update_profile(account_id:int, profile:ProfileUpdate):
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
 

##PROPERTIES

@app.get("/api/properties")
def get_properties():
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


@app.get("/api/properties/{property_id}")
def get_property(property_id:int):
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


@app.get("/api/properties/{property_id}/valuations")
def get_valuations(property_id:int):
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
        

@app.get("/api/properties/{property_id}/readings")
def get_readings(property_id:int):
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


@app.get("/api/properties/{property_id}/readings/{service_type}")
def get_service_reading(property_id:int, service_type:str):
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


@app.get("/api/properties/{property_id}/invoices")
def get_property_invoices(property_id:int):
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


@app.get("/api/invoices")
def get_invoices():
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


@app.get("/api/invoices/{invoice_id}")
def get_invoice(invoice_id:int):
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


@app.get("/api/invoices/{invoice_id}/payments")
def get_invoice_payments(invoice_id:int):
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


@app.post("/api/invoices/{invoice_id}/payments", status_code=201)
def create_payment(invoice_id: int, payment: PaymentCreate):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            # Check if invoice exists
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


##PAYMENTS

@app.get("/api/payments")
def get_payments():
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


@app.get("/api/payments/{payment_id}")
def get_payment(payment_id:int):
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

@app.get("/api/queries")
def get_queries():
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


@app.get("/api/queries/{query_id}")
def get_query(query_id:int):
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


@app.post("/api/queries", status_code=201)
def create_query(query: QueryCreate):
    conn = None

    try:
        conn = get_connection()

        with conn.cursor() as cur:
            cur.execute("""
                SELECT account_id
                FROM users.user
                WHERE account_id = %s;
            """, (query.account_id,))

            user = cur.fetchone()

            if not user:
                raise HTTPException(
                    status_code=404,
                    detail="User not found"
                )
            
            #Confirm if invoice exists
            if query.invoice_id is not None:
                cur.execute("""
                    SELECT invoice_id
                    FROM billing.invoice
                    WHERE invoice_id = %s;
                """, (query.invoice_id,))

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
                query.account_id,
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


@app.put("/api/queries/{query_id}/status")
def update_query(query_id:int, updatequery: QueryUpdate):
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
        

##TARIFF

@app.get("/api/tariffs")
def get_tariffs():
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


@app.get("/api/tariffs/{tariff_id}")
def get_tariff(tariff_id:int):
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