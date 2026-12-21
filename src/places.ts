import { km } from "./cities.ts";

// Your places, as a link: ?near=Toronto@43.653,-79.383,75&region=Ontario|CA&country=FR&continent=EU&kind=hackathon
// The page (public/static/app.js) reads and writes the same format.
export type Pick =
  | { t: "near"; name: string; lat: number; lng: number; km: number }
  | { t: "region"; name: string; country: string }
  | { t: "country"; code: string }
  | { t: "continent"; code: string };

export function parsePlaces(q: URLSearchParams): Pick[] {
  const picks: Pick[] = [];
  for (const v of q.getAll("near")) {
    const at = v.lastIndexOf("@");
    const [lat, lng, r] = v.slice(at + 1).split(",").map(Number);
    if (at > 0 && Number.isFinite(lat) && Number.isFinite(lng)) picks.push({ t: "near", name: v.slice(0, at), lat, lng, km: Math.min(Math.max(r || 50, 5), 500) });
  }
  for (const v of q.getAll("region")) {
    const [name, country] = v.split("|");
    if (name && /^[A-Z]{2}$/.test(country ?? "")) picks.push({ t: "region", name, country });
  }
  for (const v of q.getAll("country")) if (/^[A-Z]{2}$/.test(v)) picks.push({ t: "country", code: v });
  for (const v of q.getAll("continent")) if (/^(NA|SA|EU|AS|AF|OC)$/.test(v)) picks.push({ t: "continent", code: v });
  return picks;
}

type Placed = { lat: number; lng: number; region: string | null; country: string | null; continent: string | null };

export function matches(e: Placed, p: Pick): boolean {
  if (p.t === "near") return km(e.lat, e.lng, p.lat, p.lng) <= p.km;
  if (p.t === "region") return e.country === p.country && (e.region ?? "").toLowerCase() === p.name.toLowerCase();
  if (p.t === "country") return e.country === p.code;
  return e.continent === p.code;
}
