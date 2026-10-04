CREATE SCHEMA IF NOT EXISTS users;
CREATE SCHEMA IF NOT EXISTS billing;
CREATE SCHEMA IF NOT EXISTS rates;

CREATE TABLE IF NOT EXISTS users.user (
    account_id BIGSERIAL PRIMARY KEY,
    id_number VARCHAR(13) NOT NULL UNIQUE
        CHECK (id_number ~ '^[0-9]{13}$'),
    email VARCHAR(255) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    cellphone_number VARCHAR(10) NOT NULL
        check (cellphone_number ~ '^[0-9]{10}$'),
    external_object_id VARCHAR(255) UNIQUE
);

CREATE TABLE IF NOT EXISTS rates.property (
    property_id BIGSERIAL PRIMARY KEY,
    street_address VARCHAR(255) NOT NULL,
    suburb VARCHAR(255)NOT NULL,
    city VARCHAR(255) NOT NULL,
    postal_code INT NOT NULL,
    zoning VARCHAR(255) NOT NULL
        CHECK(
            zoning IN(
                'residential',
                'commercial',
                'industrial',
                'agricultural'
            )
        ),
    date_of_evaluation DATE,
    prepaid_electricity BOOLEAN NOT NULL,
    account_owner BIGINT,
    CONSTRAINT fk_account_owner FOREIGN KEY (account_owner) REFERENCES users.user(account_id)
);

CREATE TABLE IF NOT EXISTS rates.valuation (
    valuation_id BIGSERIAL PRIMARY KEY,
    valuation FLOAT NOT NULL,
    date_of_valuation DATE NOT NULL,
    property_id BIGINT,
    CONSTRAINT fk_property_id FOREIGN KEY (property_id) REFERENCES rates.property(property_id)
);

CREATE TABLE IF NOT EXISTS rates.service_reading (
    service_reading_id BIGSERIAL PRIMARY KEY,
    service_type VARCHAR(50) NOT NULL
        CHECK (
            service_type IN(
                'water',
                'electricity',
                'sewage',
                'waste'
            )
        ),
    date_of_reading DATE NOT NULL,
    reading FLOAT NOT NULL,
    property_id BIGINT,
    CONSTRAINT fk_property_id FOREIGN KEY (property_id) REFERENCES rates.property(property_id)
);

CREATE TABLE IF NOT EXISTS billing.invoice (
    invoice_id BIGSERIAL PRIMARY KEY,
    generated_date DATE NOT NULL,
    due_date DATE NOT NULL,
    amount FLOAT NOT NULL,
    status VARCHAR(255),
    property_id BIGINT,
    CONSTRAINT fk_property_id FOREIGN KEY (property_id) REFERENCES rates.property(property_id) 
);

CREATE TABLE IF NOT EXISTS billing.payment (
    payment_id BIGSERIAL PRIMARY KEY,
    amount FLOAT NOT NULL,
    date_paid DATE,
    invoice_id BIGINT,
    CONSTRAINT fk_invoice_id FOREIGN KEY (invoice_id) REFERENCES billing.invoice(invoice_id)
);

CREATE TABLE IF NOT EXISTS billing.tariff (
    tariff_id BIGSERIAL PRIMARY KEY,
    service_type VARCHAR(50) NOT NULL
        CHECK (
            service_type IN(
                'water',
                'electricity',
                'sewage',
                'waste'
            )
        ),
    description VARCHAR(255),
    rate FLOAT NOT NULL,
    effective_from FLOAT NOT NULL,
    effective_to FLOAT NOT NULL,
    current BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS billing.invoice_item (
    invoice_item_id BIGSERIAL PRIMARY KEY,
    date_captured DATE,
    service_type VARCHAR(255) NOT NULL,
    service_reading BIGINT,
    CONSTRAINT fk_service_reading FOREIGN KEY (service_reading) REFERENCES rates.service_reading(service_reading_id),
    invoice_id BIGINT,
    CONSTRAINT fk_invoice_id FOREIGN KEY (invoice_id) REFERENCES billing.invoice(invoice_id),
    tariff_id BIGINT,
    CONSTRAINT fk_tariff_id FOREIGN KEY (tariff_id) REFERENCES billing.tariff(tariff_id)
);

CREATE TABLE IF NOT EXISTS billing.query (
    query_id BIGSERIAL PRIMARY KEY,
    account_id BIGINT,
    CONSTRAINT fk_account_id FOREIGN KEY (account_id) REFERENCES users.user(account_id),
    invoice_id BIGINT,
    CONSTRAINT fk_invoice_id FOREIGN KEY (invoice_id) REFERENCES billing.invoice(invoice_id),
    category VARCHAR(100) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Open',
    created_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_date TIMESTAMP
);