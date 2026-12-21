-- Search by state/province, country and continent, and show times in the event's own time zone.
ALTER TABLE events ADD COLUMN region TEXT;   -- "Ontario", "California", "Île-de-France"
ALTER TABLE events ADD COLUMN country TEXT;  -- ISO code: "CA", "US", "FR"
ALTER TABLE events ADD COLUMN tz TEXT;       -- "America/Toronto", when known

ALTER TABLE geocache ADD COLUMN region TEXT;
ALTER TABLE geocache ADD COLUMN country TEXT;
ALTER TABLE geocache ADD COLUMN tz TEXT;

-- Look everything up again so cached places get their region, country and time zone.
DELETE FROM geocache;
UPDATE events SET lat = NULL, lng = NULL, geocode_tried = 0 WHERE source IN ('mlh', 'devpost');
