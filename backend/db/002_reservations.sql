BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS reservations (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    charger_id integer NOT NULL REFERENCES chargers(id),
    owner_id uuid NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,

    CONSTRAINT reservation_duration CHECK (
        ends_at - starts_at IN (
            INTERVAL '1 hour', INTERVAL '2 hours', INTERVAL '3 hours',
            INTERVAL '4 hours', INTERVAL '5 hours', INTERVAL '6 hours'
        )
    ),

    CONSTRAINT no_overlapping_reservations
        EXCLUDE USING gist (
            charger_id WITH =,
            tstzrange(starts_at, ends_at, '[)') WITH &&
        )
);

COMMIT;