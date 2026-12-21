// Suggested places, and the cities whose Luma listings we pull. Anyone can also search any
// city, state, province, country or continent: these are only the shortcuts.
export type City = {
  id: string;
  name: string;
  country: string; // ISO 3166 code
  lat: number;
  lng: number;
  km: number; // how far out counts as "in" it: the Bay Area takes in Stanford and San Jose
  tz: string;
  luma?: string; // Luma "discover place" id
};

export const CITIES: City[] = [
  { id: "ottawa", name: "Ottawa", country: "CA", lat: 45.4215, lng: -75.6972, km: 50, tz: "America/Toronto" },
  { id: "toronto", name: "Toronto", country: "CA", lat: 43.6532, lng: -79.3832, km: 75, tz: "America/Toronto", luma: "discplace-Cx3JMS6vXKAbhV5" },
  { id: "waterloo", name: "Waterloo", country: "CA", lat: 43.4643, lng: -80.5204, km: 35, tz: "America/Toronto" },
  { id: "montreal", name: "Montreal", country: "CA", lat: 45.5017, lng: -73.5673, km: 50, tz: "America/Toronto", luma: "discplace-CXKKcJmNkbj6ikW" },
  { id: "kingston", name: "Kingston", country: "CA", lat: 44.2312, lng: -76.486, km: 30, tz: "America/Toronto" },
  { id: "vancouver", name: "Vancouver", country: "CA", lat: 49.2827, lng: -123.1207, km: 50, tz: "America/Vancouver", luma: "discplace-4fa7ldlAkBTTivm" },
  { id: "calgary", name: "Calgary", country: "CA", lat: 51.05, lng: -114.0667, km: 50, tz: "America/Edmonton", luma: "discplace-7AxSBoZHQy3igIZ" },
  { id: "edmonton", name: "Edmonton", country: "CA", lat: 53.5344, lng: -113.4903, km: 50, tz: "America/Edmonton", luma: "discplace-Boo0oZU0eJQMr24" },
  { id: "bay", name: "SF Bay Area", country: "US", lat: 37.6, lng: -122.2, km: 80, tz: "America/Los_Angeles", luma: "discplace-BDj7GNbGlsF7Cka" },
  { id: "la", name: "Los Angeles", country: "US", lat: 34.0522, lng: -118.2437, km: 70, tz: "America/Los_Angeles", luma: "discplace-OgfEAh5KgfMzise" },
  { id: "seattle", name: "Seattle", country: "US", lat: 47.6061, lng: -122.3328, km: 50, tz: "America/Los_Angeles", luma: "discplace-FQ4E58PeBMHGTKK" },
  { id: "nyc", name: "New York", country: "US", lat: 40.7128, lng: -74.006, km: 60, tz: "America/New_York", luma: "discplace-Izx1rQVSh8njYpP" },
  { id: "boston", name: "Boston", country: "US", lat: 42.3601, lng: -71.0589, km: 65, tz: "America/New_York", luma: "discplace-VWeZ1zUvnawYHMj" },
  { id: "philly", name: "Philadelphia", country: "US", lat: 39.9526, lng: -75.1652, km: 50, tz: "America/New_York", luma: "discplace-VGLZZfVwOKRD1Yd" },
  { id: "dc", name: "Washington DC", country: "US", lat: 38.9072, lng: -77.0369, km: 50, tz: "America/New_York", luma: "discplace-AANPgOymN6bqFn8" },
  { id: "chicago", name: "Chicago", country: "US", lat: 41.8781, lng: -87.6298, km: 60, tz: "America/Chicago", luma: "discplace-NdGm35qFD0vaXNF" },
  { id: "austin", name: "Austin", country: "US", lat: 30.2672, lng: -97.7431, km: 50, tz: "America/Chicago", luma: "discplace-0tPy8KGz3xMycnt" },
  { id: "london", name: "London UK", country: "GB", lat: 51.5072, lng: -0.1276, km: 50, tz: "Europe/London", luma: "discplace-QCcNk3HXowOR97j" },
  { id: "miami", name: "Miami", country: "US", lat: 25.784, lng: -80.2101, km: 50, tz: "America/New_York", luma: "discplace-fSrrRYurTwydAGK" },
  { id: "denver", name: "Denver", country: "US", lat: 39.762, lng: -104.8758, km: 50, tz: "America/Denver", luma: "discplace-I94ZmQKKyVnCQKv" },
  { id: "atlanta", name: "Atlanta", country: "US", lat: 33.7628, lng: -84.422, km: 50, tz: "America/New_York", luma: "discplace-C6hWuH5suHJIUqC" },
  { id: "portland", name: "Portland", country: "US", lat: 45.5231, lng: -122.6765, km: 50, tz: "America/Los_Angeles", luma: "discplace-HthnjGVBzGh90sQ" },
  { id: "houston", name: "Houston", country: "US", lat: 29.786, lng: -95.3885, km: 50, tz: "America/Chicago", luma: "discplace-aQeJaEtqg3shHZ1" },
  { id: "dallas", name: "Dallas", country: "US", lat: 32.7935, lng: -96.7667, km: 50, tz: "America/Chicago", luma: "discplace-Ez9iuaZfs6AZDls" },
  { id: "phoenix", name: "Phoenix", country: "US", lat: 33.5722, lng: -112.0892, km: 50, tz: "America/Phoenix", luma: "discplace-Vk9M1gTb4AMVXuD" },
  { id: "slc", name: "Salt Lake City", country: "US", lat: 40.7776, lng: -111.9311, km: 50, tz: "America/Denver", luma: "discplace-gxZJbB572Ls8RRu" },
  { id: "pittsburgh", name: "Pittsburgh", country: "US", lat: 40.4397, lng: -79.9763, km: 50, tz: "America/New_York", luma: "discplace-Dt211oc2OdbLhnS" },
  { id: "cdmx", name: "Mexico City", country: "MX", lat: 19.4326, lng: -99.1332, km: 50, tz: "America/Mexico_City", luma: "discplace-ntiNB0E437TyRqt" },
  { id: "paris", name: "Paris", country: "FR", lat: 48.8566, lng: 2.3522, km: 50, tz: "Europe/Paris", luma: "discplace-NdLrh1xJfeotJZC" },
  { id: "berlin", name: "Berlin", country: "DE", lat: 52.52, lng: 13.405, km: 50, tz: "Europe/Berlin", luma: "discplace-gCfX0s3E9Hgo3rG" },
  { id: "amsterdam", name: "Amsterdam", country: "NL", lat: 52.3728, lng: 4.8936, km: 50, tz: "Europe/Amsterdam", luma: "discplace-FC4SDMUVXiFtMOr" },
  { id: "lisbon", name: "Lisbon", country: "PT", lat: 38.7253, lng: -9.15, km: 50, tz: "Europe/Lisbon", luma: "discplace-mgGFFo5EDdyekyE" },
  { id: "barcelona", name: "Barcelona", country: "ES", lat: 41.3874, lng: 2.1686, km: 50, tz: "Europe/Madrid", luma: "discplace-WcS4REeayDPXV4n" },
  { id: "madrid", name: "Madrid", country: "ES", lat: 40.4168, lng: -3.7038, km: 50, tz: "Europe/Madrid", luma: "discplace-03jiEcS4mvwJuDa" },
  { id: "munich", name: "Munich", country: "DE", lat: 48.1375, lng: 11.575, km: 50, tz: "Europe/Berlin", luma: "discplace-P00kEGGGHNLEYGe" },
  { id: "zurich", name: "Zurich", country: "CH", lat: 47.3769, lng: 8.5417, km: 50, tz: "Europe/Zurich", luma: "discplace-tSRc3NkTycobe0w" },
  { id: "stockholm", name: "Stockholm", country: "SE", lat: 59.3294, lng: 18.0686, km: 50, tz: "Europe/Stockholm", luma: "discplace-e7EG0Ef6S2aQnvN" },
  { id: "dublin", name: "Dublin", country: "IE", lat: 53.35, lng: -6.2603, km: 50, tz: "Europe/Dublin", luma: "discplace-ffI8KmAB4gC5LMC" },
  { id: "copenhagen", name: "Copenhagen", country: "DK", lat: 55.6761, lng: 12.5683, km: 50, tz: "Europe/Copenhagen", luma: "discplace-CmmHAjPdBSsqmJf" },
  { id: "milan", name: "Milan", country: "IT", lat: 45.4669, lng: 9.19, km: 50, tz: "Europe/Rome", luma: "discplace-9AyCYUvGH7xiqhh" },
  { id: "warsaw", name: "Warsaw", country: "PL", lat: 52.2297, lng: 21.0122, km: 50, tz: "Europe/Warsaw", luma: "discplace-PTcuEQVHuySJe8N" },
  { id: "prague", name: "Prague", country: "CZ", lat: 50.0875, lng: 14.4214, km: 50, tz: "Europe/Prague", luma: "discplace-6xx9LRci5NFgdJ5" },
  { id: "vienna", name: "Vienna", country: "AT", lat: 48.2081, lng: 16.3713, km: 50, tz: "Europe/Vienna", luma: "discplace-3YgdIjqj7Pveid3" },
  { id: "helsinki", name: "Helsinki", country: "FI", lat: 60.1708, lng: 24.9375, km: 50, tz: "Europe/Helsinki", luma: "discplace-gEii5B2Ju5KKRNH" },
  { id: "singapore", name: "Singapore", country: "SG", lat: 1.2903, lng: 103.852, km: 50, tz: "Asia/Singapore", luma: "discplace-mUbtdfNjfWaLQ72" },
  { id: "tokyo", name: "Tokyo", country: "JP", lat: 35.6764, lng: 139.65, km: 50, tz: "Asia/Tokyo", luma: "discplace-9H7asQEvWiv6DA9" },
  { id: "seoul", name: "Seoul", country: "KR", lat: 37.5519, lng: 126.9918, km: 50, tz: "Asia/Seoul", luma: "discplace-eQieweHXBFCWbCj" },
  { id: "sydney", name: "Sydney", country: "AU", lat: -33.8678, lng: 151.21, km: 50, tz: "Australia/Sydney", luma: "discplace-TPdKGPI56hGfOdi" },
  { id: "melbourne", name: "Melbourne", country: "AU", lat: -37.8142, lng: 144.9631, km: 50, tz: "Australia/Melbourne", luma: "discplace-DlA8FnyHTxhIkN2" },
  { id: "dubai", name: "Dubai", country: "AE", lat: 25.2048, lng: 55.2708, km: 50, tz: "Asia/Dubai", luma: "discplace-d3kg1aLIJ5ROF6S" },
  { id: "telaviv", name: "Tel Aviv", country: "IL", lat: 32.08, lng: 34.78, km: 50, tz: "Asia/Jerusalem", luma: "discplace-fHkSoyCyugTZSbr" },
];

export function km(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = Math.PI / 180;
  const dLat = (bLat - aLat) * r;
  const dLng = (bLng - aLng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
