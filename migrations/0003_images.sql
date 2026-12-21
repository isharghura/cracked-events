-- Organizer logos (Luma calendars) and MLH's banner image, for event cards.
ALTER TABLE events ADD COLUMN host_image TEXT;
ALTER TABLE events ADD COLUMN banner_url TEXT;
