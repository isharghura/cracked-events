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

// Luma: everything around each city, page by page, slowly. Luma refuses clients that ask too fast,
// so wait between requests and back off when it pushes back.
const LUMA_GAP = 1200;
const sentLuma = new Set(); // cities overlap (Toronto and Waterloo); send each event once
let lumaBlocked = 0;

async function lumaPage(q) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://api.lu.ma/discover/get-paginated-events?${q}`, { headers: { ...UA, Accept: "application/json" } });
    if (res.ok) return res.json();
    if (res.status !== 403 && res.status !== 429) throw new Error(`Luma ${res.status}`);
    console.log(`  Luma ${res.status}, waiting a minute`);
    await sleep(60_000);
  }
  throw new Error("Luma kept refusing");
}

// Only what parseLuma in src/sources.ts reads.
const slim = (x) => ({
  api_id: x.api_id,
  guest_count: x.guest_count,
  calendar: x.calendar && { name: x.calendar.name, avatar_url: x.calendar.avatar_url },
  hosts: x.hosts?.slice(0, 1).map((h) => ({ name: h.name })) ?? null,
  event: {
    name: x.event.name, url: x.event.url, start_at: x.event.start_at, end_at: x.event.end_at, location_type: x.event.location_type,
    cover_url: x.event.cover_url, timezone: x.event.timezone, coordinate: x.event.coordinate,
    geo_address_info: x.event.geo_address_info && {
      city_state: x.event.geo_address_info.city_state, region: x.event.geo_address_info.region, country_code: x.event.geo_address_info.country_code,
    },
  },
});

for (const { city, lat, lng } of pending.luma) {
  const entries = [];
  let cursor = "", pages = 0;
  try {
    for (; pages < 25; pages++) {
      const q = new URLSearchParams({ latitude: lat, longitude: lng, pagination_limit: "50" });
      if (cursor) q.set("pagination_cursor", cursor);
      const d = await lumaPage(q);
      for (const x of d.entries ?? []) {
        if (x.event?.location_type !== "offline" || sentLuma.has(x.api_id)) continue;
        sentLuma.add(x.api_id);
        entries.push(slim(x));
      }
      await sleep(LUMA_GAP);
      if (!d.has_more || !d.next_cursor) break;
      cursor = d.next_cursor;
    }
    const results = [];
    for (let i = 0; i < entries.length; i += 150) results.push(await post({ source: "luma", city, entries: entries.slice(i, i + 150) }));
    console.log(`luma ${city}: ${entries.length} new in person over ${pages + 1} pages,`, results.join(" | ") || "nothing to send");
  } catch (e) {
    lumaBlocked++;
    console.log(`luma ${city}: ${e.message}`);
  }
}
// A city or two refused is normal; most of them refused means something changed.
if (lumaBlocked > pending.luma.length / 2) failures++;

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
