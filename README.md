# cracked events

Every in-person hackathon and tech event in the cities you'd actually go to.

Live at https://crackedevents.pages.dev

## Why
The best hackathons and events (the ones where you meet cracked people, win an internship or get hired at a startup) usually reach you through a friend, if at all. This puts them in one list: pick your cities, see what's coming up.

## How it works
- Pick any of the cities (Ottawa, Toronto, Waterloo, Montreal, Kingston, Vancouver, SF Bay Area, LA, Seattle, New York, Boston, Philadelphia, DC, Chicago, Austin, London UK). An event shows under every city it's close to, so DeltaHacks in Hamilton shows under Toronto and Stanford under the Bay Area. Your picks are saved in the browser.
- Hackathons come from [MLH](https://www.mlh.com/seasons), [Devpost](https://devpost.com/hackathons) (in person only) and [Hack Club](https://hackathons.hackclub.com). Tech events come from [Luma](https://luma.com/discover) city listings, filtered to tech.
- The same hackathon on two sites shows once, with links to both.
- Places are turned into coordinates with [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api) (and [Photon](https://photon.komoot.io) for venue names), cached so each place is looked up once.

## Stack
- Cloudflare Pages for the site (plain HTML, CSS and JS in `public/`), Pages Functions (TypeScript, [Hono](https://hono.dev)) for `/api/*`
- Cloudflare D1 (SQLite) for events
- A GitHub Actions cron (`.github/workflows/refresh.yml`) calls `/api/refresh` every 4 hours, one source per call, since free Workers get 50 outside fetches per request

## Run it locally
```sh
npm install
echo "REFRESH_SECRET=localtest" > .dev.vars
npm run db:migrate:local
npm run dev   # http://localhost:8788
# fill it:
for s in mlh hackclub devpost "luma&city=toronto" geocode; do
  curl -X POST -H "Authorization: Bearer localtest" "http://localhost:8788/api/refresh?source=$s"; echo
done
```
Devpost blocks event page requests from most laptops, so Devpost addresses only fill in on the deployed site.

`npm test` runs the parsing tests, `npm run typecheck` checks types.

## Deploy
Merging to `main` deploys (the Pages project is connected to this repo). Schema changes: `npm run db:migrate:remote`. The refresh secret lives in the Pages project (`wrangler pages secret put REFRESH_SECRET --project-name crackedevents`) and in the repo's Actions secrets.

## Coming next
- Submit an event (for the word-of-mouth ones), approved before it shows
- Application deadlines and perks (travel paid, internship prizes) on each hackathon
- Calendar feed (.ics) and a weekly email for your cities
