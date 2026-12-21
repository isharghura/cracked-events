// Small pure helpers, kept free of Workers APIs so `npm test` runs them in Node.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// Devpost's submission_period_dates: "Feb 06, 2027", "Dec 18 - 24, 2026",
// "Jan 25 - Feb 11, 2027" or "Dec 28, 2026 - Jan 03, 2027". Times are noon UTC so the day reads the same in every time zone from Hawaii to New Zealand.
export function parseDevpostDates(text: string): { start: string; end: string } | null {
  const t = text.replace(/\s+/g, " ").trim();
  const m = t.match(
    /^([A-Za-z]{3}) (\d{1,2})(?:, (\d{4}))?(?: - (?:([A-Za-z]{3}) )?(\d{1,2})(?:, (\d{4}))?)?$/,
  );
  if (!m) return null;
  const [, m1, d1, y1, m2, d2, y2] = m;
  const endYear = Number(y2 ?? y1);
  const startYear = Number(y1 ?? y2);
  if (!endYear) return null;
  const sm = MONTHS.indexOf(m1.toLowerCase());
  const em = m2 ? MONTHS.indexOf(m2.toLowerCase()) : sm;
  if (sm < 0 || em < 0) return null;
  const start = new Date(Date.UTC(startYear, sm, Number(d1), 12));
  const end = new Date(Date.UTC(endYear, em, Number(d2 ?? d1), 12));
  if (end < start) start.setUTCFullYear(start.getUTCFullYear() - 1); // "Dec 28 - Jan 03, 2027"
  return { start: start.toISOString(), end: end.toISOString() };
}

// "Hoya Hacks 2027" and "Hoya Hacks" are the same event on two sites.
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b20\d\d\b|'\d\d\b/g, "")
    .replace(/\b(the|hackathon)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Luma city listings mix tech with hikes and concerts. Keep what looks like tech.
const TECH =
  /\b(hack\w*|ai|a\.i\.|ml|llms?|gpt|agents?|agentic|startups?|founders?|vcs?|venture|demo ?day|builders?|build|developers?|devs?|engineer\w*|cod(e|ing)|tech\w*|robot\w*|hardware|product|yc|y combinator|launch|pitch|data|cloud|crypto|web3|gpu|open[- ]source|software|saas|infra\w*|devtools?|cursor|claude|openai|anthropic|python|rust|javascript|typescript|research|quant\w*|fintech|biotech|deep ?tech)\b/i;

export function looksTech(...texts: (string | null | undefined)[]): boolean {
  return texts.some((t) => !!t && TECH.test(t));
}

export function looksHackathon(name: string): boolean {
  return /hack|buildathon|build day|makeathon|ideathon|game jam|\bjam\b/i.test(name);
}

export function cleanPrize(html: string | null | undefined): string | null {
  if (!html) return null;
  const n = html.replace(/<[^>]*>/g, "").trim();
  return /^\$?0$|^\D*0$/.test(n.replace(/[^\d$]/g, "")) ? null : n;
}

export function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

// Phrases worth surfacing on a card. Read from the description when a source gives one.
const PERKS: [string, RegExp][] = [
  ["Travel paid", /travel (reimburse|stipend|grant|bursar|support|covered)|reimburse\w* (your )?travel|flights? (are )?covered|bus(es)? (from|to)/i],
  ["Internship prize", /internship|interview|job offer|return offer/i],
  ["Free food", /free (food|meals)|meals (are )?provided/i],
  ["Beginner friendly", /beginners? (are )?(welcome|friendly)|no experience/i],
  ["Students", /students? only|university students|high school/i],
];

export function perks(text: string | null | undefined): string[] {
  if (!text) return [];
  return PERKS.filter(([, re]) => re.test(text)).map(([p]) => p);
}

// Open-Meteo returns every town with the name. Prefer the one whose state or country
// matches the rest of the location ("Hamilton, Ontario"), then the biggest.
export type Place = { name?: string; latitude: number; longitude: number; admin1?: string; country?: string; country_code?: string; population?: number };

export function pickPlace(results: Place[], rest: string[], name = ""): Place | null {
  const want = rest.map((s) => s.toLowerCase().trim()).filter(Boolean);
  let best: Place | null = null;
  let bestScore = -1;
  for (const r of results) {
    const have = [r.admin1, r.country, r.country_code].filter(Boolean).map((s) => s!.toLowerCase());
    const exact = r.name?.toLowerCase() === name.toLowerCase().trim() ? 1e12 : 0; // "Vancouver", not "Vancouver Island"
    const score = exact + want.filter((w) => have.includes(w)).length * 1e9 + (r.population ?? 0);
    if (score > bestScore) (best = r), (bestScore = score);
  }
  return best;
}

// Devpost venues: "Kent State University - DI Hub", "Applied Sciences Building - SFU Burnaby".
// The whole string first, then each part, skipping placeholders.
export function venueQueries(location: string | null): string[] {
  if (!location) return [];
  const v = location.replace(/\s*(\+|and)\s*online.*$/i, "").replace(/\(.*?\)/g, "").replace(/[.\s]+$/, "").trim();
  if (!v || /^(tbd|tba|online|virtual)\b|\bonline$/i.test(v)) return [];
  const parts = v.split(/\s+-\s*|\s*-\s+|,\s*/).map((x) => x.trim()).filter((x) => x.length > 3);
  return [...new Set([v, ...(parts.length > 1 ? parts : [])])];
}
