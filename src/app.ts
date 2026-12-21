import { Hono } from "hono";
import { CITIES, km } from "./cities";
import { now, type Bindings, type EventRow } from "./env";
import { geocode, type Spot } from "./geo";
import { ics, type CalEvent } from "./ics";
import { checkSubmission, when } from "./submit";
import { matches, parsePlaces } from "./places";
import { devpost, hackclub, mlh, parseDevpostPage, parseLuma, type LumaEntry } from "./sources";
import { continentOf, nameKey, perks, venueQueries } from "./text";

const app = new Hono<{ Bindings: Bindings }>();

// These need the shared secret. Registered first, since Hono only guards routes added after it.
for (const path of ["/api/refresh", "/api/pending", "/api/ingest", "/api/submissions", "/api/submissions/*"]) {
  app.use(path, async (c, next) => {
    const auth = c.req.header("Authorization") ?? "";
    if (!c.env.REFRESH_SECRET || auth !== `Bearer ${c.env.REFRESH_SECRET}`) return c.json({ error: "unauthorized" }, 401);
    await next();
  });
}

// ---------- Reading

const PRIORITY = ["mlh", "devpost", "hackclub", "luma", "submitted"];
const DAY = 86_400_000;

type Out = {
  id: string; kind: string; name: string; url: string; start: string; end: string; where: string | null;
  lat: number; lng: number; region: string | null; country: string | null; continent: string | null; tz: string | null;
  prize: string | null; people: number | null; host: string | null; image: string | null; hostImage: string | null; banner: string | null; firstSeen: string | null; allDay: boolean;
  perks: string[]; links: { source: string; url: string }[];
};

// Every upcoming event we could place on the map, merged across sites.
async function listEvents(db: D1Database): Promise<Out[]> {
  const t = Date.now();
  const { results } = await db.prepare(
    // Scraped events drop off once their site stops listing them; approved submissions stay until they end.
    `SELECT * FROM events WHERE ends_at >= ? AND (last_seen >= ? OR source = 'submitted') AND lat IS NOT NULL ORDER BY starts_at`,
  )
    .bind(new Date(t - 6 * 3600_000).toISOString(), new Date(t - 4 * DAY).toISOString())
    .all<EventRow & { lat: number; lng: number }>();

  const rows = results.sort((a, b) => PRIORITY.indexOf(a.source) - PRIORITY.indexOf(b.source));

  // The same hackathon listed on several sites: same name, close dates, close by.
  const out: Out[] = [];
  const byKey = new Map<string, { start: number; ev: Out }[]>(); // by name, so this stays fast with thousands of events
  for (const r of rows) {
    const key = nameKey(r.name);
    const start = Date.parse(r.starts_at);
    const same = byKey.get(key) ?? [];
    const twin = key.length > 2 ? same.find((m) => Math.abs(m.start - start) < 4 * DAY && km(m.ev.lat, m.ev.lng, r.lat, r.lng) < 60) : undefined;
    if (twin) {
      const e = twin.ev;
      if (!e.links.some((l) => l.source === r.source)) e.links.push({ source: r.source, url: r.url });
      e.prize ??= r.prize;
      e.people = Math.max(e.people ?? 0, r.people ?? 0) || null;
      e.image ??= r.image_url;
      e.hostImage ??= r.host_image;
      if (r.first_seen && (!e.firstSeen || r.first_seen < e.firstSeen)) e.firstSeen = r.first_seen;
      e.banner ??= r.banner_url;
      e.region ??= r.region;
      e.tz ??= r.tz;
      e.perks = [...new Set([...e.perks, ...perks(r.description)])];
      continue;
    }
    const ev: Out = {
      id: r.id, kind: r.kind, name: r.name, url: r.url, start: r.starts_at, end: r.ends_at,
      where: r.address || r.location_text,
      lat: Math.round(r.lat * 1e4) / 1e4, lng: Math.round(r.lng * 1e4) / 1e4,
      region: r.region, country: r.country, continent: continentOf(r.country), tz: r.tz,
      prize: r.prize, people: r.people, host: r.host,
      image: r.image_url, hostImage: r.host_image, banner: r.banner_url, firstSeen: r.first_seen ?? null, allDay: r.source === "devpost" || !!r.all_day, perks: perks(r.description), links: [{ source: r.source, url: r.url }],
    };
    same.push({ start, ev });
    byKey.set(key, same);
    out.push(ev);
  }
  out.sort((a, b) => a.start.localeCompare(b.start));
  return out;
}

// The page filters by place itself.
// Cached at Cloudflare for 5 minutes, so the database is read a few times an hour, not on every visit.
app.get("/api/events", async (c) => {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(new URL("/api/events", c.req.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = await eventsResponse(c.env.DB);
  c.executionCtx.waitUntil(cache.put(key, res.clone()));
  return res;
});

async function eventsResponse(db: D1Database): Promise<Response> {
  const out = await listEvents(db);
  const updated = await db.prepare("SELECT MAX(last_seen) AS t FROM events").first<{ t: string | null }>();
  return Response.json(
    {
      cities: CITIES.map(({ id, name, country, lat, lng, km, tz }) => ({ id, name, country, lat, lng, km, tz })),
      updated: updated?.t ?? null,
      events: out,
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}

// Roughly where the visitor is, from Cloudflare's lookup of their connection (city level), so the
// page can start near them. Nothing is stored, and it's never cached: it differs for every visitor.
app.get("/api/whereami", (c) => {
  const cf = (c.req.raw as Request & { cf?: IncomingRequestCfProperties }).cf;
  c.header("Cache-Control", "private, no-store");
  const lat = Number(cf?.latitude);
  const lng = Number(cf?.longitude);
  if (!cf || !Number.isFinite(lat) || !Number.isFinite(lng)) return c.json({ found: false });
  return c.json({ found: true, city: cf.city ?? null, region: cf.region ?? null, country: cf.country ?? null, lat, lng });
});

// ---------- Calendars

// "Hamilton, Ontario, CA" reads as "Hamilton, Ontario"; a bare venue gets its region.
function placeText(e: Out): string | null {
  const where = (e.where ?? "").replace(/,\s*(CA|US|USA|GB|UK)\s*$/i, "").trim();
  if (!where) return e.region;
  return e.region && !where.toLowerCase().includes(e.region.toLowerCase()) ? `${where}, ${e.region}` : where;
}

const toCal = (e: Out): CalEvent => ({
  id: e.id, name: e.name, url: e.url, start: e.start, end: e.end,
  where: placeText(e),
  allDay: e.allDay,
});

function calendarResponse(body: string, filename: string, maxAge: number) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": `public, max-age=${maxAge}`,
    },
  });
}

// One event, for "Add to calendar".
app.get("/api/event.ics", async (c) => {
  const id = c.req.query("id") ?? "";
  const e = (await listEvents(c.env.DB)).find((x) => x.id === id);
  if (!e) return c.text("That event isn't listed anymore.", 404);
  return calendarResponse(ics([toCal(e)], e.name), "event.ics", 300);
});

// A feed of everything in your places, to subscribe to: same link format as the page.
app.get("/api/calendar.ics", async (c) => {
  const q = new URL(c.req.url).searchParams;
  const picks = parsePlaces(q);
  const kind = q.get("kind");
  const events = (await listEvents(c.env.DB))
    .filter((e) => (kind === "hackathon" || kind === "event" ? e.kind === kind : true))
    .filter((e) => !picks.length || picks.some((p) => matches(e, p)))
    .slice(0, 500);
  return calendarResponse(ics(events.map(toCal), "cracked events"), "cracked-events.ics", 3600);
});

// ---------- Submitted events
// Anyone can send one in; it shows up only after approval (/review.html).

app.post("/api/submit", async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body) return c.json({ error: "Something went wrong sending that. Try again." }, 400);
  if (body.website) return c.json({ ok: true }); // a field people can't see, that only bots fill in

  const s = checkSubmission(body);
  if (typeof s === "string") return c.json({ error: s }, 400);

  const db = c.env.DB;
  const ip = c.req.header("CF-Connecting-IP") ?? "local";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}:${c.env.REFRESH_SECRET}`));
  const sender = [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
  const recent = await db
    .prepare("SELECT COUNT(*) AS n FROM submissions WHERE sender = ? AND created_at >= ?")
    .bind(sender, new Date(Date.now() - DAY).toISOString())
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= 5) return c.json({ error: "That's a lot of events for one day. Try again tomorrow." }, 429);

  const listed = await db.prepare("SELECT 1 FROM events WHERE url = ? AND ends_at >= ?").bind(s.url, now()).first();
  if (listed) return c.json({ error: "That one's already listed." }, 409);
  const waiting = await db.prepare("SELECT 1 FROM submissions WHERE url = ? AND status = 'pending'").bind(s.url).first();
  if (waiting) return c.json({ error: "Someone already sent that one in. It'll show up once it's checked." }, 409);

  const spot = await geocode(db, s.city);
  if (spot === undefined) return c.json({ error: "Couldn't look up the city just now. Try again in a minute." }, 503);
  if (!spot) return c.json({ error: "Couldn't find that city. Try adding the province, state or country, like \"Ottawa, Ontario\"." }, 400);

  const w = when(s, spot.tz);
  await db
    .prepare(
      `INSERT INTO submissions (name, url, kind, starts_at, ends_at, all_day, city, venue, note, lat, lng, region, country, tz, sender, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(s.name, s.url, s.kind, w.starts_at, w.ends_at, w.all_day ? 1 : 0, s.city, s.venue, s.note, spot.lat, spot.lng, spot.region, spot.country, spot.tz, sender, now())
    .run();
  return c.json({ ok: true });
});

type SubmissionRow = {
  id: number; name: string; url: string; kind: string; starts_at: string; ends_at: string; all_day: number;
  city: string; venue: string | null; note: string | null; lat: number; lng: number;
  region: string | null; country: string | null; tz: string | null; status: string; created_at: string;
};

// For review: what's waiting, then the last few decided. Never returns the sender hash.
app.get("/api/submissions", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, name, url, kind, starts_at, ends_at, all_day, city, venue, note, region, country, tz, status, created_at
     FROM submissions ORDER BY status != 'pending', created_at DESC LIMIT 60`,
  ).all<SubmissionRow>();
  return c.json({ submissions: results });
});

app.post("/api/submissions/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const { action } = await c.req.json<{ action?: string }>().catch(() => ({ action: undefined }));
  const db = c.env.DB;
  const s = await db.prepare("SELECT * FROM submissions WHERE id = ?").bind(id).first<SubmissionRow>();
  if (!s) return c.json({ error: "not found" }, 404);

  if (action === "approve") {
    const t = now();
    await db.batch([
      db
        .prepare(
          `INSERT OR REPLACE INTO events (id, source, kind, name, url, starts_at, ends_at, location_text, city, lat, lng, region, country, tz, all_day, last_seen, first_seen)
           VALUES (?, 'submitted', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(`submitted:${s.id}`, s.kind, s.name, s.url, s.starts_at, s.ends_at, s.venue ? `${s.venue}, ${s.city}` : s.city, s.city, s.lat, s.lng, s.region, s.country, s.tz, s.all_day, t, t),
      db.prepare("UPDATE submissions SET status = 'approved' WHERE id = ?").bind(id),
    ]);
  } else if (action === "reject") {
    await db.batch([
      db.prepare("DELETE FROM events WHERE id = ?").bind(`submitted:${id}`),
      db.prepare("UPDATE submissions SET status = 'rejected' WHERE id = ?").bind(id),
    ]);
  } else return c.json({ error: "action should be approve or reject" }, 400);
  return c.json({ ok: true });
});

// ---------- Refreshing (called by .github/workflows/refresh.yml)
// Free Workers get 50 outside fetches per request, so each source is its own call.


// Sources Cloudflare can fetch itself.
app.post("/api/refresh", async (c) => {
  const source = c.req.query("source") ?? "";
  if (source === "geocode") return c.json(await fillCoordinates(c.env.DB));
  let rows;
  try {
    if (source === "mlh") rows = await mlh();
    else if (source === "hackclub") rows = await hackclub();
    else if (source === "devpost") rows = await devpost();
    else return c.json({ error: "unknown source" }, 400);
  } catch (e) {
    return c.json({ source, error: String(e) }, 502);
  }
  return c.json({ source, saved: await save(c.env.DB, rows) });
});

// What scripts/collect.mjs should fetch for us: Luma city listings and Devpost pages without an address yet.
app.get("/api/pending", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, url FROM events WHERE source = 'devpost' AND details_fetched = 0 AND ends_at >= ? LIMIT 80",
  )
    .bind(now())
    .all<{ id: string; url: string }>();
  // Luma's city pages are a short hand-picked list (35 events for San Francisco), so search around each
  // city's point instead, which pages through everything nearby (650+ for San Francisco).
  const luma = CITIES.map((x) => ({ city: x.id, lat: x.lat, lng: x.lng }));
  return c.json({ luma, devpost: results });
});

// Data scripts/collect.mjs fetched: { source: "luma", city, entries } or { source: "devpost-page", id, html }.
app.post("/api/ingest", async (c) => {
  const body = await c.req.json<{ source: string; city?: string; entries?: LumaEntry[]; id?: string; html?: string }>();
  if (body.source === "luma") {
    try {
      return c.json({ source: "luma", city: body.city, saved: await save(c.env.DB, parseLuma(body.city ?? "", body.entries ?? [])) });
    } catch (e) {
      return c.json({ error: String(e) }, 400);
    }
  }
  if (body.source === "devpost-page" && body.id?.startsWith("devpost:")) {
    const d = parseDevpostPage(body.html ?? "");
    await c.env.DB.prepare(
      `UPDATE events SET details_fetched = 1, address = ?1, description = ?2,
         lat = CASE WHEN ?1 IS NULL THEN lat END, lng = CASE WHEN ?1 IS NULL THEN lng END,
         geocode_tried = CASE WHEN ?1 IS NULL THEN geocode_tried ELSE 0 END
       WHERE id = ?3`,
    )
      .bind(d.address, d.description, body.id)
      .run();
    return c.json({ id: body.id, address: d.address });
  }
  return c.json({ error: "unknown source" }, 400);
});

async function save(db: D1Database, rows: Awaited<ReturnType<typeof mlh>>) {
  const seen = now();
  const upsert = db.prepare(
    `INSERT INTO events (id, source, kind, name, url, starts_at, ends_at, location_text, lat, lng, region, country, tz, prize, people, host, image_url, host_image, banner_url, last_seen, first_seen)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       kind = excluded.kind, name = excluded.name, url = excluded.url, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
       lat = CASE WHEN excluded.lat IS NOT NULL THEN excluded.lat WHEN events.location_text IS excluded.location_text THEN events.lat END,
       lng = CASE WHEN excluded.lng IS NOT NULL THEN excluded.lng WHEN events.location_text IS excluded.location_text THEN events.lng END,
       geocode_tried = CASE WHEN excluded.lat IS NOT NULL OR events.location_text IS excluded.location_text THEN events.geocode_tried ELSE 0 END,
       -- the source's own region/country/tz when it gives them, else what geocoding found (if the place didn't change)
       region = CASE WHEN excluded.region IS NOT NULL OR events.location_text IS NOT excluded.location_text THEN excluded.region ELSE events.region END,
       country = CASE WHEN excluded.country IS NOT NULL OR events.location_text IS NOT excluded.location_text THEN excluded.country ELSE events.country END,
       tz = CASE WHEN excluded.tz IS NOT NULL OR events.location_text IS NOT excluded.location_text THEN excluded.tz ELSE events.tz END,
       location_text = excluded.location_text,
       prize = excluded.prize, people = excluded.people, host = excluded.host, image_url = excluded.image_url,
       host_image = excluded.host_image, banner_url = excluded.banner_url, last_seen = excluded.last_seen`,
  );
  const stmts = rows.map((r) =>
    upsert.bind(
      r.id, r.source, r.kind, r.name, r.url, r.starts_at, r.ends_at, r.location_text, r.lat, r.lng,
      r.region, r.country, r.tz, r.prize, r.people, r.host, r.image_url, r.host_image, r.banner_url, seen, seen,
    ),
  );
  for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
  await db.prepare("DELETE FROM events WHERE ends_at < ?").bind(new Date(Date.now() - 30 * DAY).toISOString()).run();
  return rows.length;
}

async function fillCoordinates(db: D1Database) {
  const { results } = await db
    .prepare(`SELECT id, name, source, location_text, address FROM events WHERE lat IS NULL AND geocode_tried = 0 AND ends_at >= ? LIMIT 40`)
    .bind(now())
    .all<{ id: string; name: string; source: string; location_text: string | null; address: string | null }>();
  let placed = 0;
  const started = Date.now();
  for (const r of results) {
    // Devpost's location is often a venue, not a city: see venueQueries.
    let p: Spot | null | undefined = null;
    for (const q of r.address ? [r.address] : venueQueries(r.location_text)) {
      p = await geocode(db, q);
      if (p !== null) break; // found, or the services are down
    }
    // "Agentic Payments Hackathon Toronto 2.0" at "Highline Beta Hub"
    if (p === null) {
      const named = CITIES.find((x) => new RegExp(`\\b${x.name.split(" ")[0]}\\b`, "i").test(r.name));
      if (named) p = { lat: named.lat, lng: named.lng, region: null, country: named.country, tz: named.tz };
    }
    if (p) placed++;
    // What the source said wins; the lookup fills gaps.
    if (p !== undefined)
      await db
        .prepare(
          "UPDATE events SET geocode_tried = 1, lat = ?, lng = ?, region = COALESCE(region, ?), country = COALESCE(country, ?), tz = COALESCE(tz, ?) WHERE id = ?",
        )
        .bind(p?.lat ?? null, p?.lng ?? null, p?.region ?? null, p?.country ?? null, p?.tz ?? null, r.id)
        .run();
    if (Date.now() - started > 20_000) break; // stay well inside the request time limit
  }
  return { source: "geocode", checked: results.length, placed };
}

export default app;
