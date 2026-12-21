# cracked events

Every in-person hackathon and tech event in the places you'd actually go to.

Live at https://crackedevents.pages.dev

## Why
The best hackathons and events (the ones where you meet cracked people, win an internship or get hired at a startup) usually reach you through a friend, if at all. This puts them in one list: pick the places you'd go to, see what's coming up.

## How it works
- On your first visit it starts within 100 km of you, going by Cloudflare's city-level guess from your connection (`/api/whereami`, never stored or cached). "Use my exact location" asks the browser instead, for when the guess is off.
- If your places are quiet (under 10 events, like Ottawa), it offers the nearest busy cities with one tap. Your places stay saved in your browser.
- Search for any city, state or province, country or continent, and pick as many as you like. A city means anything within about 50 km of it (more for big metros: the SF Bay Area takes in Stanford and San Jose). Nothing picked shows everything. Your picks are saved in the browser.
- City search uses [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api) from the browser; country names come from the browser itself.
- Hackathons come from [MLH](https://www.mlh.com/seasons), [Devpost](https://devpost.com/hackathons) (in person only) and [Hack Club](https://hackathons.hackclub.com). Tech events come from [Luma](https://luma.com/discover): everything Luma has around each of about 50 cities (`src/cities.ts`), paged to the end, then filtered to tech by name and organizer. Luma's own city pages are a short hand-picked list, so the search goes by coordinates instead. Some places just have few public Luma events (Ottawa has about 5).
- The same hackathon on two sites shows once, with links to both.
- Add any event to Google Calendar in one tap (it opens Google Calendar on the web with the event filled in), or subscribe to a feed of your places (`/api/calendar.ics`) in Google or Apple Calendar. Share your places as a link; it carries places only.
- Star events (they wait in the Starred tab), hide ones you don't care about (with undo, and a list of what you hid where you can unhide any one), and see what's new since your last visit. All of it stays in your browser.
- Each card shows the event's logo or cover (MLH, Devpost and Hack Club logos, Luma covers resized by Luma's image CDN, with the organizer's logo as a badge), or the event's initials when there's none.
- Each event gets coordinates, its state or province, country and time zone. Places are looked up with [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api) (and [Nominatim](https://nominatim.org) for venue names, skipping names that match places far apart), cached so each place is looked up once.

## Stack
- Cloudflare Pages for the site (plain HTML, CSS and JS in `public/`), Pages Functions (TypeScript, [Hono](https://hono.dev)) for `/api/*`
- Cloudflare D1 (SQLite) for events
- A GitHub Actions cron (`.github/workflows/refresh.yml`) runs every 4 hours. MLH, Devpost's list and Hack Club are fetched by the site itself (`/api/refresh`, one source per call, since free Workers get 50 outside fetches per request). Luma rate-limits Cloudflare and Devpost refuses it event pages, so `scripts/collect.mjs` fetches those from the Actions runner (Luma slowly, 1.2 s between requests, backing off when it refuses) and posts the raw data to `/api/ingest`, where the site parses and saves it.

## Run it locally
```sh
npm install
echo "REFRESH_SECRET=localtest" > .dev.vars
npm run db:migrate:local
npm run dev   # http://localhost:8788
# fill it:
for s in mlh hackclub devpost; do
  curl -X POST -H "Authorization: Bearer localtest" "http://localhost:8788/api/refresh?source=$s"; echo
done
SITE=http://localhost:8788 REFRESH_SECRET=localtest node scripts/collect.mjs
curl -X POST -H "Authorization: Bearer localtest" "http://localhost:8788/api/refresh?source=geocode"
```
Devpost blocks event page requests from most laptops, so Devpost addresses only fill in on the deployed site.

`npm test` runs the parsing tests, `npm run typecheck` checks types.

## Deploy
Merging to `main` deploys (the Pages project is connected to this repo). Schema changes: `npm run db:migrate:remote`. The refresh secret lives in the Pages project (`wrangler pages secret put REFRESH_SECRET --project-name crackedevents`) and in the repo's Actions secrets.

## Coming next
- Submit an event (for the word-of-mouth ones), approved before it shows
- Application deadlines and perks (travel paid, internship prizes) on each hackathon
- Calendar feed (.ics) and a weekly email for your cities

## Submitted events

Anyone can send one in at `/submit.html`. It waits in the `submissions` table until approved at `/review.html` (sign in there with the `REFRESH_SECRET`). Every refresh run opens a GitHub issue when something is waiting and closes it once nothing is. Spam control: a hidden field bots fill in, at most 5 a day per sender (a salted hash of the IP, nothing else is kept), and nothing shows without approval.
