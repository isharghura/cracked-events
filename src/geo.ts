import { UA } from "./env";
import { pickPlace, type Place } from "./text";

// Coordinates for a place name, cached in D1 so each place is looked up once.
// Open-Meteo's city search first (free, no key, reliable), then Photon for venue names.
// undefined: the lookup services failed, try again next run.
export async function geocode(db: D1Database, query: string): Promise<{ lat: number; lng: number } | null | undefined> {
  const key = query.toLowerCase().trim();
  const hit = await db.prepare("SELECT lat, lng FROM geocache WHERE query = ?").bind(key).first<{ lat: number | null; lng: number | null }>();
  if (hit) return hit.lat == null || hit.lng == null ? null : { lat: hit.lat, lng: hit.lng };

  let out = await openMeteo(query);
  if (!out) {
    const p = await photon(query);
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
    const p = pickPlace(((await res.json()) as { results?: Place[] }).results ?? [], rest);
    return p ? { lat: p.latitude, lng: p.longitude } : null;
  } catch {
    return undefined;
  }
}

async function photon(query: string) {
  try {
    const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&lang=en`, {
      headers: UA,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return undefined;
    const f = ((await res.json()) as { features: { geometry: { coordinates: [number, number] } }[] }).features[0];
    return f ? { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] } : null;
  } catch {
    return undefined;
  }
}
