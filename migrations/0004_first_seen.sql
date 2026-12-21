-- When an event first showed up, for "new since your last visit".
ALTER TABLE events ADD COLUMN first_seen TEXT;
UPDATE events SET first_seen = last_seen;
