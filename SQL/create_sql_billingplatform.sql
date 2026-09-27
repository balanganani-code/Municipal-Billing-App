CREATE SCHEMA users;
CREATE SCHEMA billing;
CREATE SCHEMA rates;

CREATE TABLE IF NOT EXISTS users.user (
    account_id BIGSERIAL PRIMARY KEY,
    id_number VARCHAR(13) NOT NULL UNIQUE
        CHECK (id_number ~ '^[0-9]{13}$'),
    email VARCHAR(255) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    cellphone_number VARCHAR(10) NOT NULL
        check (cellphone_number ~ '^[0-9]{10}$')
);

CREATE TABLE IF NOT EXISTS rates.property (
    property_id BIGSERIAL PRIMARY KEY,
    street_address VARCHAR(255) NOT NULL,
    suburb VARCHAR(255)NOT NULL,
    city VARCHAR(255) NOT NULL,
    postal_code INT NOT NULL,
    zoning VARCHAR(255) NOT NULL,
    date_of_evaluation DATE NOT NULL,
    prepaid_electricity BOOLEAN NOT NULL,
    account_owner INT,
    CONSTRAINT fk_account_owner FOREIGN KEY (account_owner) REFERENCES users.user(account_id)
);

CREATE TABLE IF NOT EXISTS rates.valuation (
    valuation_id BIGSERIAL PRIMARY KEY,
    valuation FLOAT NOT NULL,
    date_of_valuation DATE NOT NULL,
    property_id INT,
    CONSTRAINT fk_property_id FOREIGN KEY (property_id) REFERENCES rates.property(property_id)
);

CREATE TABLE IF NOT EXISTS rates.service_reading (
    service_reading_id BIGSERIAL PRIMARY KEY,
    service_type VARCHAR(255) NOT NULL,
    date_of_reading DATE NOT NULL,
    reading FLOAT NOT NULL,
    property_id INT,
    CONSTRAINT fk_property_id FOREIGN KEY (property_id) REFERENCES rates.property(property_id)
);

CREATE TABLE IF NOT EXISTS billing.invoice (
    invoice_id BIGSERIAL PRIMARY KEY,
    generated_date DATE NOT NULL,
    due_date DATE NOT NULL,
    amount FLOAT NOT NULL,
    status VARCHAR(255),
    property_id INT,
    CONSTRAINT fk_property_id FOREIGN KEY (property_id) REFERENCES rates.property(property_id) 
);

CREATE TABLE IF NOT EXISTS billing.payment (
    payment_id BIGSERIAL PRIMARY KEY,
    amount FLOAT NOT NULL,
    date_paid DATE,
    invoice_id INT,
    CONSTRAINT fk_invoice_id FOREIGN KEY (invoice_id) REFERENCES billing.invoice(invoice_id)
);

CREATE TABLE IF NOT EXISTS billing.tarrif (
    tarrif_id BIGSERIAL PRIMARY KEY,
    service_type VARCHAR(255) NOT NULL,
    description VARCHAR(255),
    rate FLOAT NOT NULL,
    effective_from FLOAT NOT NULL,
    effective_to FLOAT NOT NULL
);

CREATE TABLE IF NOT EXISTS billing.invoice_item (
    invoice_item_id BIGSERIAL PRIMARY KEY,
    date_captured DATE,
    service_type VARCHAR(255) NOT NULL,
    reading INT,
    CONSTRAINT fk_reading FOREIGN KEY (reading) REFERENCES rates.service_reading(service_reading_id)
    invoice_id INT,
    CONSTRAINT fk_invoice_id FOREIGN KEY (invoice_id) REFERENCES billing.invoice(invoice_id)
    tarrif_id INT,
    CONSTRAINT fk_tarrif FOREIGN KEY (tarrif_id) REFERENCES billing.tarrif(tarrif_id)
)