-- One row per event per source. The same hackathon on MLH and Devpost is two rows, merged when served.
CREATE TABLE events (
  id TEXT PRIMARY KEY,              -- '<source>:<id at the source>'
  source TEXT NOT NULL,             -- mlh | devpost | hackclub | luma
  kind TEXT NOT NULL,               -- hackathon | event
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  starts_at TEXT NOT NULL,          -- ISO
  ends_at TEXT NOT NULL,
  location_text TEXT,               -- what the source lists (a venue name on Devpost)
  address TEXT,                     -- Devpost only: city and region from the event page
  city TEXT,
  lat REAL,
  lng REAL,
  geocode_tried INTEGER NOT NULL DEFAULT 0,
  prize TEXT,                       -- e.g. '$11,000'
  people INTEGER,                   -- registrations (Devpost) or guests (Luma)
  host TEXT,
  image_url TEXT,
  description TEXT,
  details_fetched INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT NOT NULL           -- last refresh that still listed it
);
CREATE INDEX events_ends ON events (ends_at);
CREATE INDEX events_geocode ON events (geocode_tried, lat);

CREATE TABLE geocache (
  query TEXT PRIMARY KEY,
  lat REAL,
  lng REAL,
  city TEXT
);
