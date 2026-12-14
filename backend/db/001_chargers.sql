BEGIN;

CREATE TABLE IF NOT EXISTS chargers (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code text NOT NULL UNIQUE,
    location text NOT NULL
);

INSERT INTO chargers (code, location)
VALUES
    ('LON-01', 'London, Camden'),
    ('MAN-01', 'Manchester, City Centre'),
    ('BRI-01', 'Bristol, Temple Quarter')
ON CONFLICT (code) DO NOTHING;

COMMIT;

SELECT id, code, location
FROM chargers
ORDER BY code;