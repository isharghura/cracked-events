import { UA } from "./env";
import { km } from "./cities";
import { pickPlace, type Place } from "./text";

// Coordinates for a place name, cached in D1 so each place is looked up once.
// Open-Meteo's city search first (free, no key, reliable), then Nominatim for venue names
// ("Healey Family Student Center"). A venue name that matches places far apart ("Rice Hall")
// counts as not found, so an event never lands in the wrong city.
// undefined: the lookup services failed, try again next run.
export async function geocode(db: D1Database, query: string): Promise<{ lat: number; lng: number } | null | undefined> {
  const key = query.toLowerCase().trim();
  const hit = await db.prepare("SELECT lat, lng FROM geocache WHERE query = ?").bind(key).first<{ lat: number | null; lng: number | null }>();
  if (hit) return hit.lat == null || hit.lng == null ? null : { lat: hit.lat, lng: hit.lng };

  let out = await openMeteo(query);
  if (!out) {
    const p = await nominatim(query);
    if (p === undefined) return undefined;
    out = p;
  }
  await db.prepare("INSERT OR REPLACE INTO geocache (query, lat, lng) VALUES (?, ?, ?)").bind(key, out?.lat ?? null, out?.lng ?? null).run();
  return out;
}

// undefined: the service failed. null: it answered with nothing.
async function openMeteo(query: string) {
  const [name, ...rest] = query.split(",");
  try {
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name.trim())}&count=10&language=en`, {
      headers: UA,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return undefined;
    const p = pickPlace(((await res.json()) as { results?: Place[] }).results ?? [], rest, name);
    return p ? { lat: p.latitude, lng: p.longitude } : null;
  } catch {
    return undefined;
  }
}

// Nominatim's usage policy: at most one request a second, a User-Agent naming the app, cache results.
let lastNominatim = 0;

async function nominatim(query: string) {
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5`, {
      headers: UA,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return undefined;
    const pts = ((await res.json()) as { lat: string; lon: string }[]).map((p) => ({ lat: Number(p.lat), lng: Number(p.lon) }));
    if (!pts.length || pts.some((p) => km(p.lat, p.lng, pts[0].lat, pts[0].lng) > 100)) return null;
    return pts[0];
  } catch {
    return undefined;
  }
}
