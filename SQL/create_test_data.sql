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
    ('9001015009087', 'john.smith@test.com', 'John',    'Smith', '0821234567'),
    ('9203056001088', 'sarah.jones@test.com',   'Sarah',   'Jones', '0832345678'),
    ('9507105009089', 'michael.brown@test.com', 'Michael', 'Brown', '0843456789');


-- PROPERTIES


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
    ('12 Main Road',  'Bellville',   'Cape Town', 7530, 'residential', '2026-01-10', FALSE, 1),
    ('25 Oak Street', 'Durbanville', 'Cape Town', 7550, 'residential', '2026-02-15', TRUE,  1),
    ('8 Pine Road',   'Claremont',   'Cape Town', 7708, 'residential', '2026-03-20', FALSE, 2),
    ('40 Beach Road', 'Milnerton',   'Cape Town', 7441, 'residential', '2026-04-10', TRUE,  3);


-- VALUATIONS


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
    ('water', 'Water 0 to 10 units',     10.00,   0,  10, TRUE),
    ('water', 'Water 10 to 20 units',    15.00,  10,  20, TRUE),
    ('water', 'Water above 20 units',    20.00,  20, NULL, TRUE),

    -- Electricity
    ('electricity', 'Electricity 0 to 100 units',   2.00,   0, 100, TRUE),
    ('electricity', 'Electricity above 100 units',  3.00, 100, NULL, TRUE),

    -- Flat monthly charges
    ('sewage', 'Monthly sewage charge', 100.00, 0, NULL, TRUE),
    ('waste',  'Monthly waste charge',  150.00, 0, NULL, TRUE);


-- SERVICE READINGS - JULY AND AUGUST 2026


INSERT INTO rates.service_reading
    (service_type, date_of_reading, reading, property_id)
VALUES
    ('water',       '2026-07-31',  15, 1),
    ('electricity', '2026-07-31', 120, 1),
    ('sewage',      '2026-07-31',   1, 1),
    ('waste',       '2026-07-31',   1, 1),

    ('water',       '2026-08-31',  22, 1),
    ('electricity', '2026-08-31', 140, 1),
    ('sewage',      '2026-08-31',   1, 1),
    ('waste',       '2026-08-31',   1, 1);

INSERT INTO rates.service_reading
    (service_type, date_of_reading, reading, property_id)
VALUES
    ('water',  '2026-07-31',  8, 2),
    ('sewage', '2026-07-31',  1, 2),
    ('waste',  '2026-07-31',  1, 2),

    ('water',  '2026-08-31', 12, 2),
    ('sewage', '2026-08-31',  1, 2),
    ('waste',  '2026-08-31',  1, 2);

INSERT INTO rates.service_reading
    (service_type, date_of_reading, reading, property_id)
VALUES
    ('water',       '2026-07-31', 18, 3),
    ('electricity', '2026-07-31', 90, 3),
    ('sewage',      '2026-07-31',  1, 3),
    ('waste',       '2026-07-31',  1, 3),

    ('water',       '2026-08-31',  20, 3),
    ('electricity', '2026-08-31', 110, 3),
    ('sewage',      '2026-08-31',   1, 3),
    ('waste',       '2026-08-31',   1, 3);

INSERT INTO rates.service_reading
    (service_type, date_of_reading, reading, property_id)
VALUES
    ('water',  '2026-07-31', 25, 4),
    ('sewage', '2026-07-31',  1, 4),
    ('waste',  '2026-07-31',  1, 4),

    ('water',  '2026-08-31',  9, 4),
    ('sewage', '2026-08-31',  1, 4),
    ('waste',  '2026-08-31',  1, 4);


INSERT INTO rates.service_reading
    (
        service_type,
        date_of_reading,
        reading,
        property_id
    )
VALUES
    ('water',       '2026-09-30', 27,  1),
    ('electricity', '2026-09-30', 150, 1),
    ('sewage',      '2026-09-30', 1,   1),
    ('waste',       '2026-09-30', 1,   1);


-- INVOICES


INSERT INTO billing.invoice
    (generated_date, due_date, amount, status, property_id)
VALUES
    ('2026-07-31', '2026-08-15', 685.00, 'Paid',   1),
    ('2026-07-31', '2026-08-15', 330.00, 'Paid',   2),
    ('2026-07-31', '2026-08-15', 650.00, 'Paid',   3),
    ('2026-07-31', '2026-08-15', 600.00, 'Paid',   4),

    ('2026-08-31', '2026-09-15', 860.00, 'Unpaid', 1),
    ('2026-08-31', '2026-09-15', 380.00, 'Unpaid', 2),
    ('2026-08-31', '2026-09-15', 730.00, 'Unpaid', 3),
    ('2026-08-31', '2026-09-15', 340.00, 'Unpaid', 4);

-- INVOICE ITEMS - JULY

INSERT INTO billing.invoice_item
    (
        date_captured,
        service_type,
        units_consumed,
        rate,
        amount,
        invoice_id,
        tariff_id
    )
VALUES
    ('2026-07-31', 'water',       10,  10.00, 100.00, 1, 1),
    ('2026-07-31', 'water',        5,  15.00,  75.00, 1, 2),
    ('2026-07-31', 'electricity',100,   2.00, 200.00, 1, 4),
    ('2026-07-31', 'electricity', 20,   3.00,  60.00, 1, 5),
    ('2026-07-31', 'sewage',       1, 100.00, 100.00, 1, 6),
    ('2026-07-31', 'waste',        1, 150.00, 150.00, 1, 7),
    ('2026-07-31', 'water',        8,  10.00,  80.00, 2, 1),
    ('2026-07-31', 'sewage',       1, 100.00, 100.00, 2, 6),
    ('2026-07-31', 'waste',        1, 150.00, 150.00, 2, 7),
    ('2026-07-31', 'water',       10,  10.00, 100.00, 3, 1),
    ('2026-07-31', 'water',        8,  15.00, 120.00, 3, 2),
    ('2026-07-31', 'electricity', 90,   2.00, 180.00, 3, 4),
    ('2026-07-31', 'sewage',       1, 100.00, 100.00, 3, 6),
    ('2026-07-31', 'waste',        1, 150.00, 150.00, 3, 7),
    ('2026-07-31', 'water',       10,  10.00, 100.00, 4, 1),
    ('2026-07-31', 'water',       10,  15.00, 150.00, 4, 2),
    ('2026-07-31', 'water',        5,  20.00, 100.00, 4, 3),
    ('2026-07-31', 'sewage',       1, 100.00, 100.00, 4, 6),
    ('2026-07-31', 'waste',        1, 150.00, 150.00, 4, 7);

-- INVOICE ITEMS - AUGUST

INSERT INTO billing.invoice_item
    (
        date_captured,
        service_type,
        units_consumed,
        rate,
        amount,
        invoice_id,
        tariff_id
    )
VALUES
    ('2026-08-31', 'water',       10,  10.00, 100.00, 5, 1),
    ('2026-08-31', 'water',       10,  15.00, 150.00, 5, 2),
    ('2026-08-31', 'water',        2,  20.00,  40.00, 5, 3),
    ('2026-08-31', 'electricity',100,   2.00, 200.00, 5, 4),
    ('2026-08-31', 'electricity', 40,   3.00, 120.00, 5, 5),
    ('2026-08-31', 'sewage',       1, 100.00, 100.00, 5, 6),
    ('2026-08-31', 'waste',        1, 150.00, 150.00, 5, 7),
    ('2026-08-31', 'water',       10,  10.00, 100.00, 6, 1),
    ('2026-08-31', 'water',        2,  15.00,  30.00, 6, 2),
    ('2026-08-31', 'sewage',       1, 100.00, 100.00, 6, 6),
    ('2026-08-31', 'waste',        1, 150.00, 150.00, 6, 7),
    ('2026-08-31', 'water',       10,  10.00, 100.00, 7, 1),
    ('2026-08-31', 'water',       10,  15.00, 150.00, 7, 2),
    ('2026-08-31', 'electricity',100,   2.00, 200.00, 7, 4),
    ('2026-08-31', 'electricity', 10,   3.00,  30.00, 7, 5),
    ('2026-08-31', 'sewage',       1, 100.00, 100.00, 7, 6),
    ('2026-08-31', 'waste',        1, 150.00, 150.00, 7, 7),
    ('2026-08-31', 'water',        9,  10.00,  90.00, 8, 1),
    ('2026-08-31', 'sewage',       1, 100.00, 100.00, 8, 6),
    ('2026-08-31', 'waste',        1, 150.00, 150.00, 8, 7);


-- PAYMENTS


INSERT INTO billing.payment
    (amount, date_paid, invoice_id)
VALUES
    (300.00, '2026-08-05', 1),
    (385.00, '2026-08-10', 1),
    (330.00, '2026-08-07', 2),
    (650.00, '2026-08-08', 3),
    (600.00, '2026-08-09', 4);


-- CUSTOMER QUERIES


INSERT INTO billing.query
    (
        account_id,
        invoice_id,
        category,
        description,
        status,
        created_date,
        resolved_date
    )
VALUES
    (1, 1,
     'Incorrect Water Reading',
     'The water usage on the invoice appears higher than expected.',
     'Open',
     '2026-08-10 09:30:00',
     NULL),
    (2, 3,
     'Payment Missing',
     'A payment was made but does not appear correctly on the invoice.',
     'Under Review',
     '2026-08-12 11:15:00',
     NULL),
    (3, 8,
     'Incorrect Charge',
     'The waste charge on the invoice needs clarification.',
     'Resolved',
     '2026-09-05 14:00:00',
     '2026-09-07 10:30:00');
