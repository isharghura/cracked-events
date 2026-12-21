import { CITIES } from "./cities";
import { UA, type EventRow } from "./env";
import { cleanPrize, fullRegion, looksHackathon, looksTech, parseDevpostDates, stripHtml } from "./text";

// Each scraper returns rows to upsert. Coordinates are filled when the source has them,
// otherwise location_text is geocoded later (see geo.ts).

type Row = Omit<EventRow, "city"> & { city?: string | null };

const base = { lat: null, lng: null, region: null, country: null, tz: null, prize: null, people: null, host: null, image_url: null, host_image: null, banner_url: null, description: null, location_text: null };

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { ...UA, Accept: "application/json" } });
  if (!res.ok) throw new Error(`${url}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<T>;
}

// ---- MLH: the season page embeds its data as an Inertia JSON blob, 24 events a page.
type MlhEvent = {
  id: string; slug: string; name: string; startsAt: string; endsAt: string; location: string;
  formatType: string; websiteUrl: string | null; logoUrl: string | null; backgroundUrl: string | null;
  venueAddress: { city?: string; state?: string; country?: string } | null;
};

export async function mlh(): Promise<Row[]> {
  const d = new Date();
  const season = d.getUTCMonth() >= 6 ? d.getUTCFullYear() + 1 : d.getUTCFullYear();
  const rows: Row[] = [];
  for (let page = 1; page <= 8; page++) {
    const res = await fetch(`https://www.mlh.com/seasons/${season}/events?upcoming_page=${page}`, { headers: UA });
    if (!res.ok) throw new Error(`mlh page ${page}: ${res.status}`);
    const html = await res.text();
    const m = html.match(/<script data-page="app" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) throw new Error("mlh: no page data");
    const data = JSON.parse(m[1]);
    const events: MlhEvent[] = data.props.upcomingEvents ?? [];
    for (const e of events) {
      if (e.formatType === "digital") continue;
      const v = e.venueAddress ?? {};
      rows.push({
        ...base,
        id: `mlh:${e.id}`,
        source: "mlh",
        kind: "hackathon",
        name: e.name.trim(),
        url: e.websiteUrl || `https://www.mlh.com/events/${e.slug}`,
        starts_at: e.startsAt,
        ends_at: e.endsAt,
        location_text: [v.city, v.state, v.country].filter(Boolean).join(", ") || e.location,
        region: fullRegion(v.state, v.country),
        country: v.country?.toUpperCase() || null,
        image_url: e.logoUrl,
        banner_url: e.backgroundUrl,
        host: "MLH",
      });
    }
    if (!data.scrollProps?.upcomingEvents?.nextPage) break;
  }
  return rows;
}

// ---- Hack Club's public hackathon list. Has coordinates.
type HcEvent = {
  id: string; name: string; website: string; start: string; end: string; logo: string | null;
  city: string | null; state: string | null; country: string | null; countryCode: string | null;
  latitude: number | null; longitude: number | null; virtual: boolean;
};

export async function hackclub(): Promise<Row[]> {
  const events = await json<HcEvent[]>("https://hackathons.hackclub.com/api/events/upcoming");
  return events
    .filter((e) => !e.virtual)
    .map((e) => ({
      ...base,
      id: `hackclub:${e.id}`,
      source: "hackclub" as const,
      kind: "hackathon" as const,
      name: e.name.trim(),
      url: e.website,
      starts_at: e.start,
      ends_at: e.end,
      location_text: [e.city, e.state, e.country].filter(Boolean).join(", "),
      lat: e.latitude,
      lng: e.longitude,
      region: fullRegion(e.state, e.countryCode),
      country: e.countryCode?.toUpperCase() || null,
      image_url: e.logo,
    }));
}

// ---- Devpost's hackathon search, in-person only. Locations are venue names ("Rice Hall"),
// so devpostDetails() later reads each page's address.
type DpHackathon = {
  id: number; title: string; url: string; displayed_location: { location: string };
  submission_period_dates: string; prize_amount: string; registrations_count: number;
  organization_name: string | null; thumbnail_url: string | null; invite_only: boolean;
};

export async function devpost(): Promise<Row[]> {
  const rows: Row[] = [];
  for (let page = 1; page <= 6; page++) {
    const d = await json<{ hackathons: DpHackathon[]; meta: { total_count: number; per_page: number } }>(
      `https://devpost.com/api/hackathons?challenge_type[]=in-person&status[]=upcoming&status[]=open&page=${page}`,
    );
    for (const h of d.hackathons) {
      const dates = parseDevpostDates(h.submission_period_dates);
      if (!dates || h.invite_only || /\btest\b/i.test(h.title)) continue; // "hacks test"
      const thumb = h.thumbnail_url?.startsWith("//") ? `https:${h.thumbnail_url}` : h.thumbnail_url;
      rows.push({
        ...base,
        id: `devpost:${h.id}`,
        source: "devpost",
        kind: "hackathon",
        name: h.title.trim(),
        url: h.url,
        starts_at: dates.start,
        ends_at: dates.end,
        location_text: h.displayed_location.location.trim(),
        prize: cleanPrize(h.prize_amount),
        people: h.registrations_count,
        host: h.organization_name,
        image_url: thumb && !thumb.includes("placeholder") ? thumb : null,
      });
    }
    if (page * d.meta.per_page >= d.meta.total_count) break;
  }
  return rows;
}

// A Devpost hackathon page has schema.org Event data with the address and description.
// Devpost refuses these pages to Cloudflare, so scripts/collect.mjs (GitHub Actions) fetches
// them and posts the <script type="application/ld+json"> blocks here.
export function parseDevpostPage(html: string): { address: string | null; description: string | null } {
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(m[1]);
      const a = d?.location?.address;
      if (!a && !d?.description) continue;
      const address = a ? [a.addressLocality, a.addressRegion, a.addressCountry].filter(Boolean).join(", ") || a.streetAddress : null;
      return { address: address || null, description: d.description ? stripHtml(d.description).slice(0, 1500) : null };
    } catch {
      // not the block we want
    }
  }
  return { address: null, description: null };
}

// ---- Luma city listings, mixed with non-tech events, so filtered by name and host.
// Luma rate-limits Cloudflare, so scripts/collect.mjs fetches the listing and posts its entries here.
export type LumaEntry = {
  api_id: string; guest_count: number;
  calendar: { name: string | null; avatar_url?: string | null } | null;
  hosts: { name: string }[] | null;
  event: {
    name: string; url: string; start_at: string; end_at: string; location_type: string; cover_url: string | null; timezone?: string;
    coordinate: { latitude: number; longitude: number } | null;
    geo_address_info: { city_state?: string; region?: string; country_code?: string } | null;
  };
};

export function parseLuma(cityId: string, entries: LumaEntry[]): Row[] {
  const city = CITIES.find((c) => c.id === cityId);
  if (!city) throw new Error(`unknown city ${cityId}`);
  const rows: Row[] = [];
  for (const x of entries) {
    const e = x.event;
    if (!e?.name || !e.start_at || e.location_type !== "offline" || !looksTech(e.name, x.calendar?.name)) continue;
    const org = x.calendar?.name && x.calendar.name !== "Personal" ? x.calendar : null; // a real organizer, not someone's own page
    const host = org?.name ?? x.hosts?.[0]?.name ?? null;
    rows.push({
      ...base,
      id: `luma:${x.api_id}`,
      source: "luma",
      kind: looksHackathon(e.name) ? "hackathon" : "event",
      name: e.name.trim(),
      url: `https://luma.com/${e.url}`,
      starts_at: e.start_at,
      ends_at: e.end_at || e.start_at,
      location_text: e.geo_address_info?.city_state ?? city.name,
      lat: e.coordinate?.latitude ?? city.lat,
      lng: e.coordinate?.longitude ?? city.lng,
      country: e.geo_address_info?.country_code?.toUpperCase() || city.country,
      region: fullRegion(e.geo_address_info?.region, e.geo_address_info?.country_code?.toUpperCase() || city.country),
      tz: e.timezone || city.tz,
      people: x.guest_count || null,
      host,
      image_url: e.cover_url,
      host_image: org?.avatar_url || null,
    });
  }
  return rows;
}
