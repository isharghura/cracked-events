export type Bindings = {
  DB: D1Database;
  // Shared with the GitHub Actions cron that calls /api/refresh.
  REFRESH_SECRET: string;
};

export type EventRow = {
  id: string;
  source: "mlh" | "devpost" | "hackclub" | "luma" | "submitted";
  kind: "hackathon" | "event";
  name: string;
  url: string;
  starts_at: string;
  ends_at: string;
  location_text: string | null;
  address?: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  region: string | null;
  country: string | null;
  tz: string | null;
  prize: string | null;
  people: number | null;
  host: string | null;
  image_url: string | null;
  host_image: string | null;
  banner_url: string | null;
  first_seen?: string | null;
  all_day?: number | null;
  description: string | null;
};

export const UA = { "User-Agent": "crackedevents (+https://crackedevents.pages.dev)" };
export const now = () => new Date().toISOString();
