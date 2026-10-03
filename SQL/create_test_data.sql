-- CLEAR DB
TRUNCATE TABLE
    billing.payment,
    billing.query,
    billing.invoice_item,
    billing.invoice,
    billing.tariff,
    rates.service_reading,
    rates.valuation,
    rates.property,
    users.user
RESTART IDENTITY CASCADE;

-- USERS

INSERT INTO users.user
    (id_number, email, first_name, last_name, cellphone_number)
VALUES
    ('9001015009087', 'john.smith@test.com', 'John', 'Smith', '0821234567'),
    ('9203056001088', 'sarah.jones@test.com', 'Sarah', 'Jones', '0832345678'),
    ('9507105009089', 'michael.brown@test.com', 'Michael', 'Brown', '0843456789');



-- PROPERTIES
-- John owns 2 properties
-- Sarah owns 1
-- Michael owns 1
-- Property 2 and 4 use prepaid electricity


INSERT INTO rates.property
    (
        street_address,
        suburb,
        city,
        postal_code,
        zoning,
        date_of_evaluation,
        prepaid_electricity,
        account_owner
    )
VALUES
    ('12 Main Road', 'Bellville', 'Cape Town', 7530, 'Residential', '2026-01-10', FALSE, 1),
    ('25 Oak Street', 'Durbanville', 'Cape Town', 7550, 'Residential', '2026-02-15', TRUE, 1),
    ('8 Pine Road', 'Claremont', 'Cape Town', 7708, 'Residential', '2026-03-20', FALSE, 2),
    ('40 Beach Road', 'Milnerton', 'Cape Town', 7441, 'Residential', '2026-04-10', TRUE, 3);


-- VALUATIONS
-- Property 1 has two valuations

INSERT INTO rates.valuation
    (valuation, date_of_valuation, property_id)
VALUES
    (1500000, '2025-01-10', 1),
    (1650000, '2026-01-10', 1),
    (1800000, '2026-02-15', 2),
    (1400000, '2026-03-20', 3),
    (2200000, '2026-04-10', 4);


-- TARIFFS

INSERT INTO billing.tariff
    (
        service_type,
        description,
        rate,
        effective_from,
        effective_to,
        current
    )
VALUES

    -- Water
    ('Water', 'Water 0 to 10 units', 10.00, 0, 10, TRUE),
    ('Water', 'Water 10 to 20 units', 15.00, 10, 20, TRUE),
    ('Water', 'Water above 20 units', 20.00, 20, NULL, TRUE),

    -- Electricity
    ('Electricity', 'Electricity 0 to 100 units', 2.00, 0, 100, TRUE),
    ('Electricity', 'Electricity above 100 units', 3.00, 100, NULL, TRUE),

    -- Flat tariffs
    ('Sewage', 'Monthly sewage charge', 100.00, 0, NULL, TRUE),
    ('Waste Management', 'Monthly waste charge', 150.00, 0, NULL, TRUE);


-- SERVICE READINGS

-- Property 1 - Postpaid electricity
INSERT INTO rates.service_reading
    (service_type, date_of_reading, reading, property_id)
VALUES
    ('Water', '2026-07-31', 15, 1),
    ('Electricity', '2026-07-31', 120, 1),
    ('Sewage', '2026-07-31', 1, 1),
    ('Waste Management', '2026-07-31', 1, 1),

    ('Water', '2026-08-31', 22, 1),
    ('Electricity', '2026-08-31', 140, 1),
    ('Sewage', '2026-08-31', 1, 1),
    ('Waste Management', '2026-08-31', 1, 1);


-- Property 2 - Prepaid electricity
INSERT INTO rates.service_reading
    (service_type, date_of_reading, reading, property_id)
VALUES
    ('Water', '2026-07-31', 8, 2),
    ('Sewage', '2026-07-31', 1, 2),
    ('Waste Management', '2026-07-31', 1, 2),

    ('Water', '2026-08-31', 12, 2),
    ('Sewage', '2026-08-31', 1, 2),
    ('Waste Management', '2026-08-31', 1, 2);


-- Property 3 - Postpaid electricity
INSERT INTO rates.service_reading
    (service_type, date_of_reading, reading, property_id)
VALUES
    ('Water', '2026-07-31', 18, 3),
    ('Electricity', '2026-07-31', 90, 3),
    ('Sewage', '2026-07-31', 1, 3),
    ('Waste Management', '2026-07-31', 1, 3),

    ('Water', '2026-08-31', 20, 3),
    ('Electricity', '2026-08-31', 110, 3),
    ('Sewage', '2026-08-31', 1, 3),
    ('Waste Management', '2026-08-31', 1, 3);


-- Property 4 - Prepaid electricity
INSERT INTO rates.service_reading
    (service_type, date_of_reading, reading, property_id)
VALUES
    ('Water', '2026-07-31', 25, 4),
    ('Sewage', '2026-07-31', 1, 4),
    ('Waste Management', '2026-07-31', 1, 4),

    ('Water', '2026-08-31', 9, 4),
    ('Sewage', '2026-08-31', 1, 4),
    ('Waste Management', '2026-08-31', 1, 4);


-- INVOICES

INSERT INTO billing.invoice
    (generated_date, due_date, amount, status, property_id)
VALUES
    ('2026-07-31', '2026-08-15', 0, 'Unpaid', 1),
    ('2026-07-31', '2026-08-15', 0, 'Unpaid', 2),
    ('2026-07-31', '2026-08-15', 0, 'Unpaid', 3),
    ('2026-07-31', '2026-08-15', 0, 'Unpaid', 4),

    ('2026-08-31', '2026-09-15', 0, 'Unpaid', 1),
    ('2026-08-31', '2026-09-15', 0, 'Unpaid', 2),
    ('2026-08-31', '2026-09-15', 0, 'Unpaid', 3),
    ('2026-08-31', '2026-09-15', 0, 'Unpaid', 4);



-- INVOICE ITEMS

-- JULY

INSERT INTO billing.invoice_item
    (date_captured, service_type, service_reading, invoice_id, tariff_id)
VALUES

    -- Property 1
    ('2026-07-31', 'Water', 1, 1, 1),
    ('2026-07-31', 'Water', 1, 1, 2),

    ('2026-07-31', 'Electricity', 2, 1, 4),
    ('2026-07-31', 'Electricity', 2, 1, 5),

    ('2026-07-31', 'Sewage', 3, 1, 6),
    ('2026-07-31', 'Waste Management', 4, 1, 7),

    -- Property 2
    ('2026-07-31', 'Water', 9, 2, 1),
    ('2026-07-31', 'Sewage', 10, 2, 6),
    ('2026-07-31', 'Waste Management', 11, 2, 7),

    -- Property 3
    ('2026-07-31', 'Water', 15, 3, 1),
    ('2026-07-31', 'Water', 15, 3, 2),

    ('2026-07-31', 'Electricity', 16, 3, 4),

    ('2026-07-31', 'Sewage', 17, 3, 6),
    ('2026-07-31', 'Waste Management', 18, 3, 7),

    -- Property 4
    ('2026-07-31', 'Water', 23, 4, 1),
    ('2026-07-31', 'Water', 23, 4, 2),
    ('2026-07-31', 'Water', 23, 4, 3),

    ('2026-07-31', 'Sewage', 24, 4, 6),
    ('2026-07-31', 'Waste Management', 25, 4, 7);


-- AUGUST

INSERT INTO billing.invoice_item
    (date_captured, service_type, service_reading, invoice_id, tariff_id)
VALUES

    -- Property 1
    ('2026-08-31', 'Water', 5, 5, 1),
    ('2026-08-31', 'Water', 5, 5, 2),
    ('2026-08-31', 'Water', 5, 5, 3),

    ('2026-08-31', 'Electricity', 6, 5, 4),
    ('2026-08-31', 'Electricity', 6, 5, 5),

    ('2026-08-31', 'Sewage', 7, 5, 6),
    ('2026-08-31', 'Waste Management', 8, 5, 7),

    -- Property 2
    ('2026-08-31', 'Water', 12, 6, 1),
    ('2026-08-31', 'Water', 12, 6, 2),
    ('2026-08-31', 'Sewage', 13, 6, 6),
    ('2026-08-31', 'Waste Management', 14, 6, 7),

    -- Property 3
    ('2026-08-31', 'Water', 19, 7, 1),
    ('2026-08-31', 'Water', 19, 7, 2),

    ('2026-08-31', 'Electricity', 20, 7, 4),
    ('2026-08-31', 'Electricity', 20, 7, 5),

    ('2026-08-31', 'Sewage', 21, 7, 6),
    ('2026-08-31', 'Waste Management', 22, 7, 7),

    -- Property 4
    ('2026-08-31', 'Water', 26, 8, 1),
    ('2026-08-31', 'Sewage', 27, 8, 6),
    ('2026-08-31', 'Waste Management', 28, 8, 7);


-- INVOICE TOTALS

-- July Property 1
-- Water:
-- 10 x 10 = 100
-- 5 x 15 = 75

-- Electricity:
-- 100 x 2 = 200
-- 20 x 3 = 60

-- Sewage = 100
-- Waste = 150

-- Total = 685

UPDATE billing.invoice
SET amount = 685
WHERE invoice_id = 1;


-- July Property 2
-- Water:
-- 8 x 10 = 80

-- Sewage = 100
-- Waste = 150

-- Total = 330

UPDATE billing.invoice
SET amount = 330
WHERE invoice_id = 2;


-- July Property 3
-- Water:
-- 10 x 10 = 100
-- 8 x 15 = 120

-- Electricity:
-- 90 x 2 = 180

-- Sewage = 100
-- Waste = 150

-- Total = 650

UPDATE billing.invoice
SET amount = 650
WHERE invoice_id = 3;


-- July Property 4
-- Water:
-- 10 x 10 = 100
-- 10 x 15 = 150
-- 5 x 20 = 100

-- Sewage = 100
-- Waste = 150

-- Total = 600

UPDATE billing.invoice
SET amount = 600
WHERE invoice_id = 4;


-- August Property 1
-- Water 22:
-- 100 + 150 + 40 = 290

-- Electricity 140:
-- 200 + 120 = 320

-- Sewage 100
-- Waste 150

-- Total = 860

UPDATE billing.invoice
SET amount = 860
WHERE invoice_id = 5;


-- August Property 2
-- Water 12:
-- 100 + 30 = 130

-- Sewage 100
-- Waste 150

-- Total = 380

UPDATE billing.invoice
SET amount = 380
WHERE invoice_id = 6;


-- August Property 3
-- Water 20:
-- 100 + 150 = 250

-- Electricity 110:
-- 200 + 30 = 230

-- Sewage 100
-- Waste 150

-- Total = 730

UPDATE billing.invoice
SET amount = 730
WHERE invoice_id = 7;


-- August Property 4
-- Water 9:
-- 9 x 10 = 90

-- Sewage 100
-- Waste 150

-- Total = 340

UPDATE billing.invoice
SET amount = 340
WHERE invoice_id = 8;


-- JULY PAYMENTS
-- Invoice 1 is paid using two payments.


INSERT INTO billing.payment
    (amount, date_paid, invoice_id)
VALUES
    (300, '2026-08-05', 1),
    (385, '2026-08-10', 1),

    (330, '2026-08-07', 2),
    (650, '2026-08-08', 3),
    (600, '2026-08-09', 4);


-- Mark July invoices as paid

UPDATE billing.invoice
SET status = 'Paid'
WHERE invoice_id IN (1, 2, 3, 4);


-- QUERIES

INSERT INTO billing.query 
    (account_id, invoice_id, category, description, status, created_date, resolved_date)
VALUES
    (1, 1, 'Incorrect Water Reading', 'The water usage on the invoice appears higher than the meter reading.', 'Open', '2026-08-10 09:30:00', NULL),
    (2, 3, 'Payment Missing', 'A payment was made but does not appear on the invoice.', 'Under Review', '2026-08-12 11:15:00', NULL),
    (3, 5, 'Incorrect Charge', 'The refuse removal charge appears to be incorrect.', 'Resolved', '2026-07-15 14:00:00', '2026-07-18 10:30:00');