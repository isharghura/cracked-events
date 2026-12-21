-- Events people send in through /submit.html. They wait here until approved.
CREATE TABLE submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  kind TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  all_day INTEGER NOT NULL,
  city TEXT NOT NULL,
  venue TEXT,
  note TEXT,
  lat REAL, lng REAL, region TEXT, country TEXT, tz TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  sender TEXT,                            -- salted hash of the sender's IP, only to limit how often one person submits
  created_at TEXT NOT NULL
);
CREATE INDEX submissions_status ON submissions (status, created_at);

-- Sources that only give dates (Devpost, submissions without a time) show as all-day.
ALTER TABLE events ADD COLUMN all_day INTEGER;
