import { km } from "./cities";
import { UA } from "./env";
import { fullRegion, pickPlace, type Place } from "./text";

export type Spot = { lat: number; lng: number; region: string | null; country: string | null; tz: string | null };

// Coordinates (plus state/province, country and time zone) for a place name, cached in D1.
// Open-Meteo's city search first (free, no key, reliable), then Nominatim for venue names
// ("Healey Family Student Center"). A venue name that matches places far apart ("Rice Hall")
// counts as not found, so an event never lands in the wrong city.
// undefined: the lookup services failed, try again next run.
export async function geocode(db: D1Database, query: string): Promise<Spot | null | undefined> {
  const key = query.toLowerCase().trim();
  const hit = await db.prepare("SELECT lat, lng, region, country, tz FROM geocache WHERE query = ?").bind(key).first<Spot>();
  if (hit) return hit.lat == null || hit.lng == null ? null : hit;

  let out = await openMeteo(query);
  if (!out) {
    const p = await nominatim(query);
    if (p === undefined) return undefined;
    out = p;
  }
  await db
    .prepare("INSERT OR REPLACE INTO geocache (query, lat, lng, region, country, tz) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(key, out?.lat ?? null, out?.lng ?? null, out?.region ?? null, out?.country ?? null, out?.tz ?? null)
    .run();
  return out;
}

// undefined: the service failed. null: it answered with nothing.
async function openMeteo(query: string): Promise<Spot | null | undefined> {
  const [name, ...rest] = query.split(",");
  try {
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name.trim())}&count=10&language=en`, {
      headers: UA,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return undefined;
    const p = pickPlace(((await res.json()) as { results?: Place[] }).results ?? [], rest, name);
    if (!p) return null;
    const country = p.country_code?.toUpperCase() ?? null;
    return { lat: p.latitude, lng: p.longitude, region: fullRegion(p.admin1, country), country, tz: p.timezone ?? null };
  } catch {
    return undefined;
  }
}

// Nominatim's usage policy: at most one request a second, a User-Agent naming the app, cache results.
let lastNominatim = 0;

type NominatimHit = { lat: string; lon: string; address?: { state?: string; province?: string; region?: string; country_code?: string } };

async function nominatim(query: string): Promise<Spot | null | undefined> {
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5&addressdetails=1&accept-language=en`,
      { headers: UA, signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return undefined;
    const hits = (await res.json()) as NominatimHit[];
    const pts = hits.map((h) => ({ lat: Number(h.lat), lng: Number(h.lon) }));
    if (!pts.length || pts.some((p) => km(p.lat, p.lng, pts[0].lat, pts[0].lng) > 100)) return null;
    const a = hits[0].address ?? {};
    const country = a.country_code?.toUpperCase() ?? null;
    return { ...pts[0], region: fullRegion(a.state ?? a.province ?? a.region, country), country, tz: null };
  } catch {
    return undefined;
  }
}
