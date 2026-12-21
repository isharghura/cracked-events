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

// Words that mean it isn't for builders, even when "startup" or "build" shows up. A clearly technical word still wins.
const NOT_TECH = /\b(real estate|property|mortgage|personal brand\w*|career reset|fashion|beauty|wellness|yoga|meditation|astrology|dating|singles|wine|cooking|supper club|book club|run club|running)\b/i;
const CLEARLY_TECH = /\b(hack\w*|ai|llms?|developers?|engineer\w*|cod(e|ing)|software|robot\w*|hardware|open[- ]source|python|rust|typescript)\b/i;

export function looksTech(...texts: (string | null | undefined)[]): boolean {
  const all = texts.filter(Boolean).join(" · ");
  if (NOT_TECH.test(all) && !CLEARLY_TECH.test(all)) return false;
  return TECH.test(all);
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
export type Place = { name?: string; latitude: number; longitude: number; admin1?: string; country?: string; country_code?: string; population?: number; timezone?: string };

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

// MLH and others write "CA", "TX", "ON". Spelled out so "California" and "Ontario" searches match.
const US: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah",
  VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico",
};
const CA: Record<string, string> = {
  AB: "Alberta", BC: "British Columbia", MB: "Manitoba", NB: "New Brunswick", NL: "Newfoundland and Labrador",
  NS: "Nova Scotia", NT: "Northwest Territories", NU: "Nunavut", ON: "Ontario", PE: "Prince Edward Island",
  QC: "Quebec", SK: "Saskatchewan", YT: "Yukon",
};

export function fullRegion(region: string | null | undefined, country: string | null | undefined): string | null {
  const r = region?.trim().replace(/\.$/, "");
  if (!r) return null;
  const table = country === "US" ? US : country === "CA" ? CA : null;
  const named = table?.[r.toUpperCase()];
  if (named) return named;
  if (/^(québec)$/i.test(r)) return "Quebec";
  if (/^washington,? d\.?c\.?$/i.test(r)) return "District of Columbia";
  return r;
}

// ISO country code to continent: NA, SA, EU, AS, AF, OC.
const CONTINENTS: Record<string, string> = {
  NA: "US CA MX GT BZ SV HN NI CR PA CU JM HT DO PR BS BB TT AG DM GD KN LC VC BM GL KY TC VG VI AW CW SX BQ MQ GP BL MF PM AI MS",
  SA: "AR BO BR CL CO EC GY PY PE SR UY VE FK GF",
  EU: "AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA FO GI GG JE IM AX",
  AS: "AF AM AZ BH BD BT BN KH CN GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE",
  AF: "DZ AO BJ BW BF BI CV CM CF TD KM CD CG CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW RE YT EH",
  OC: "AU NZ FJ PG SB VU WS TO KI TV NR FM MH PW NC PF GU AS MP CK NU",
};
const CONTINENT_OF: Record<string, string> = {};
for (const [k, list] of Object.entries(CONTINENTS)) for (const c of list.split(" ")) CONTINENT_OF[c] = k;

export function continentOf(country: string | null | undefined): string | null {
  return (country && CONTINENT_OF[country.toUpperCase()]) || null;
}
