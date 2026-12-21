// Fetches what Cloudflare can't (Luma rate-limits it, Devpost refuses it event pages)
// and posts the raw data to the site, which parses and saves it. Run by .github/workflows/refresh.yml.
//   SITE=https://crackedevents.pages.dev REFRESH_SECRET=... node scripts/collect.mjs

const SITE = process.env.SITE ?? "https://crackedevents.pages.dev";
const auth = { Authorization: `Bearer ${process.env.REFRESH_SECRET}`, "Content-Type": "application/json" };
const UA = { "User-Agent": "crackedevents (+https://crackedevents.pages.dev)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;

async function post(body) {
  const res = await fetch(`${SITE}/api/ingest`, { method: "POST", headers: auth, body: JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) failures++;
  return `${res.status} ${text.slice(0, 200)}`;
}

const pending = await (await fetch(`${SITE}/api/pending`, { headers: auth })).json();

for (const { city, place, lat, lng } of pending.luma) {
  const where = place ? `discover_place_api_id=${place}` : `latitude=${lat}&longitude=${lng}`;
  const entries = [];
  let cursor = "";
  try {
    for (let page = 0; page < 4; page++) {
      const url = `https://api.lu.ma/discover/get-paginated-events?${where}&pagination_limit=50${cursor ? `&pagination_cursor=${encodeURIComponent(cursor)}` : ""}`;
      const res = await fetch(url, { headers: { ...UA, Accept: "application/json" } });
      if (!res.ok) throw new Error(`Luma ${res.status}`);
      const d = await res.json();
      entries.push(...d.entries);
      if (!d.has_more || !d.next_cursor) break;
      cursor = d.next_cursor;
      await sleep(500);
    }
    console.log(`luma ${city}: ${entries.length} listed,`, await post({ source: "luma", city, entries }));
  } catch (e) {
    failures++;
    console.log(`luma ${city}: ${e.message}`);
  }
  await sleep(500);
}

const blocked = {};
for (const { id, url } of pending.devpost) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) {
    blocked[res.status] = (blocked[res.status] ?? 0) + 1;
    continue;
  }
  const html = await res.text();
  // Only the schema.org blocks: the address and description are in there.
  const blocks = html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) ?? [];
  console.log(`devpost ${url}:`, await post({ source: "devpost-page", id, html: blocks.join("\n") }));
  await sleep(300);
}
// Devpost shows a bot check to most automated clients, so this is expected and not a failure:
// those events are placed from their venue name instead.
if (Object.keys(blocked).length) console.log("devpost pages that didn't load, by status:", blocked);

process.exit(failures ? 1 : 0);
