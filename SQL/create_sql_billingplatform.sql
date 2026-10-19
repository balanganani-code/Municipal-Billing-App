CREATE SCHEMA users
CREATE SCHEMA billing
CREATE SCHEMA rates

create TABLE IF NOT EXISTS users.user (
    account_id BIGSERIAL PRIMARY KEY,
    id_number VARCHAR(13) NOT NULL UNIQUE
        CHECK (id_number ~ '^[0-9]{13}$',
    email VARCHAR(255) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    cellphone_number VARCHAR(10) NOT NULL
        check (cellphone_number ~ '^[0-9]{10}$'
)

create TABLE IF NOT EXISTS rates.property (
    property_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

)