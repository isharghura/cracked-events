// Cities you can pick. An event shows under every city whose circle it falls in,
// so DeltaHacks in Hamilton shows under Toronto and Stanford shows under the Bay Area.
export type City = {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  km: number;
  tz: string;
  luma?: string; // Luma "discover place" id, for city event listings
};

export const CITIES: City[] = [
  { id: "ottawa", name: "Ottawa", country: "Canada", lat: 45.4215, lng: -75.6972, km: 50, tz: "America/Toronto" },
  { id: "toronto", name: "Toronto", country: "Canada", lat: 43.6532, lng: -79.3832, km: 75, tz: "America/Toronto", luma: "discplace-Cx3JMS6vXKAbhV5" },
  { id: "waterloo", name: "Waterloo", country: "Canada", lat: 43.4643, lng: -80.5204, km: 35, tz: "America/Toronto" },
  { id: "montreal", name: "Montreal", country: "Canada", lat: 45.5017, lng: -73.5673, km: 50, tz: "America/Toronto", luma: "discplace-CXKKcJmNkbj6ikW" },
  { id: "kingston", name: "Kingston", country: "Canada", lat: 44.2312, lng: -76.486, km: 30, tz: "America/Toronto" },
  { id: "vancouver", name: "Vancouver", country: "Canada", lat: 49.2827, lng: -123.1207, km: 50, tz: "America/Vancouver", luma: "discplace-4fa7ldlAkBTTivm" },
  { id: "bay", name: "SF Bay Area", country: "USA", lat: 37.6, lng: -122.2, km: 80, tz: "America/Los_Angeles", luma: "discplace-BDj7GNbGlsF7Cka" },
  { id: "la", name: "Los Angeles", country: "USA", lat: 34.0522, lng: -118.2437, km: 70, tz: "America/Los_Angeles", luma: "discplace-OgfEAh5KgfMzise" },
  { id: "seattle", name: "Seattle", country: "USA", lat: 47.6061, lng: -122.3328, km: 50, tz: "America/Los_Angeles", luma: "discplace-FQ4E58PeBMHGTKK" },
  { id: "nyc", name: "New York", country: "USA", lat: 40.7128, lng: -74.006, km: 60, tz: "America/New_York", luma: "discplace-Izx1rQVSh8njYpP" },
  { id: "boston", name: "Boston", country: "USA", lat: 42.3601, lng: -71.0589, km: 65, tz: "America/New_York", luma: "discplace-VWeZ1zUvnawYHMj" },
  { id: "philly", name: "Philadelphia", country: "USA", lat: 39.9526, lng: -75.1652, km: 50, tz: "America/New_York" },
  { id: "dc", name: "Washington DC", country: "USA", lat: 38.9072, lng: -77.0369, km: 50, tz: "America/New_York" },
  { id: "chicago", name: "Chicago", country: "USA", lat: 41.8781, lng: -87.6298, km: 60, tz: "America/Chicago", luma: "discplace-NdGm35qFD0vaXNF" },
  { id: "austin", name: "Austin", country: "USA", lat: 30.2672, lng: -97.7431, km: 50, tz: "America/Chicago", luma: "discplace-0tPy8KGz3xMycnt" },
  { id: "london", name: "London UK", country: "UK", lat: 51.5072, lng: -0.1276, km: 50, tz: "Europe/London", luma: "discplace-QCcNk3HXowOR97j" },
];

export function km(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = Math.PI / 180;
  const dLat = (bLat - aLat) * r;
  const dLng = (bLng - aLng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function citiesFor(lat: number | null, lng: number | null): string[] {
  if (lat == null || lng == null) return [];
  return CITIES.filter((c) => km(lat, lng, c.lat, c.lng) <= c.km).map((c) => c.id);
}
