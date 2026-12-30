const $ = (s) => document.querySelector(s);
const SOURCES = { mlh: "MLH", devpost: "Devpost", hackclub: "Hack Club", luma: "Luma", submitted: "Submitted" };
const CONTINENTS = { NA: "North America", SA: "South America", EU: "Europe", AS: "Asia", AF: "Africa", OC: "Oceania" };
const CONTINENT_ALIASES = { NA: ["na"], EU: ["eu"], SA: ["latin america"], OC: ["australia and oceania"] };
const COUNTRY_ALIASES = { GB: ["uk", "england", "scotland", "wales", "britain", "great britain"], US: ["usa", "us", "america", "united states of america"], AE: ["uae"], NL: ["holland"], KR: ["korea"] };
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
const countryName = (code) => {
  try {
    return regionNames.of(code);
  } catch {
    return code;
  }
};
// Every real ISO country code, for "any country" search. Some names have two codes
// ("France" is FR and FX): the first, the real one, wins.
const ALL_COUNTRIES = [];
const seenNames = new Set();
for (let a = 65; a <= 90; a++)
  for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    const name = countryName(code);
    if (!name || name === code || seenNames.has(name) || /^(EU|EZ|UN|QO|XA|XB|ZZ)$/.test(code)) continue;
    seenNames.add(name);
    ALL_COUNTRIES.push({ code, name });
  }
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const state = {
  cities: [],
  events: [],
  picks: loadPicks() ?? [],
  kind: localStorage.getItem("kind") || "all", // all | hackathon | event | starred | hidden
  starred: new Set(JSON.parse(localStorage.getItem("starred") || "[]")),
  hidden: new Set(JSON.parse(localStorage.getItem("hidden") || "[]")),
};

// "New" means first seen after your previous visit. The baseline holds for the whole tab session,
// so reloading doesn't clear the markers.
if (sessionStorage.getItem("baseline") == null) sessionStorage.setItem("baseline", localStorage.getItem("lastVisit") || "");
const baseline = sessionStorage.getItem("baseline");
localStorage.setItem("lastVisit", new Date().toISOString());
const isNew = (e) => !!baseline && !!e.firstSeen && e.firstSeen > baseline;

function loadPicks() {
  try {
    const p = JSON.parse(localStorage.getItem("picks") || "null");
    if (Array.isArray(p)) return p;
  } catch {}
  return null;
}
const firstVisit = localStorage.getItem("picks") == null;

function save() {
  localStorage.setItem("picks", JSON.stringify(state.picks));
  if (state.kind !== "hidden") localStorage.setItem("kind", state.kind); // the hidden list is a detour, not a tab to come back to
  localStorage.setItem("starred", JSON.stringify([...state.starred]));
  localStorage.setItem("hidden", JSON.stringify([...state.hidden]));
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function km(aLat, aLng, bLat, bLng) {
  const r = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * r) / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// ---------- Places you can pick:
// { t: "near", name, lat, lng, km } | { t: "region", name, country } | { t: "country", code } | { t: "continent", code }

const keyOf = (p) => `${p.t}:${p.t === "near" ? `${p.lat.toFixed(2)},${p.lng.toFixed(2)}` : p.t === "region" ? `${p.name}|${p.country}` : p.code}`;

function labelOf(p) {
  if (p.t === "near" && p.name === "you") return "Near you";
  if (p.t === "near" || p.t === "region") return p.name;
  if (p.t === "country") return countryName(p.code);
  return CONTINENTS[p.code];
}

function matches(e, p) {
  if (p.t === "near") return km(e.lat, e.lng, p.lat, p.lng) <= p.km;
  if (p.t === "region") return e.country === p.country && (e.region || "").toLowerCase() === p.name.toLowerCase();
  if (p.t === "country") return e.country === p.code;
  return e.continent === p.code;
}

const ofKind = (e) => ["all", "starred", "hidden"].includes(state.kind) || e.kind === state.kind;
const count = (p) => state.events.filter((e) => ofKind(e) && matches(e, p)).length;

// Starred shows everything you starred, wherever it is; the hidden list, everything you hid.
// Otherwise: your places, minus what you hid.
function visible() {
  if (state.kind === "starred") return state.events.filter((e) => state.starred.has(e.id));
  if (state.kind === "hidden") return state.events.filter((e) => state.hidden.has(e.id));
  return state.events.filter(
    (e) => ofKind(e) && !state.hidden.has(e.id) && (!state.picks.length || state.picks.some((p) => matches(e, p))),
  );
}

function addPick(p) {
  if (!state.picks.some((x) => keyOf(x) === keyOf(p))) state.picks.push(p);
  save();
  closeSearch();
  render();
}

// ---------- Links: ?near=Toronto@43.653,-79.383,75&region=Ontario|CA&country=FR&continent=EU&kind=hackathon
// Same format as src/places.ts, which the calendar feed reads.

function placesQuery(picks, kind) {
  const q = new URLSearchParams();
  for (const p of picks) {
    if (p.t === "near") q.append("near", `${p.name}@${p.lat.toFixed(3)},${p.lng.toFixed(3)},${p.km}`);
    else if (p.t === "region") q.append("region", `${p.name}|${p.country}`);
    else q.append(p.t, p.code);
  }
  if (kind === "hackathon" || kind === "event") q.set("kind", kind);
  return q.toString();
}

function picksFromQuery(q) {
  const picks = [];
  for (const v of q.getAll("near")) {
    const at = v.lastIndexOf("@");
    const [lat, lng, r] = v.slice(at + 1).split(",").map(Number);
    if (at > 0 && Number.isFinite(lat) && Number.isFinite(lng)) picks.push({ t: "near", name: v.slice(0, at), lat, lng, km: Math.min(Math.max(r || 50, 5), 500) });
  }
  for (const v of q.getAll("region")) {
    const [name, country] = v.split("|");
    if (name && /^[A-Z]{2}$/.test(country || "")) picks.push({ t: "region", name, country });
  }
  for (const v of q.getAll("country")) if (/^[A-Z]{2}$/.test(v)) picks.push({ t: "country", code: v });
  for (const v of q.getAll("continent")) if (CONTINENTS[v]) picks.push({ t: "continent", code: v });
  return picks;
}

const SITE = location.origin;

async function share() {
  const url = `${SITE}/?${placesQuery(state.picks, state.kind)}`;
  const names = state.picks.map(labelOf).join(", ");
  if (navigator.share) {
    try {
      await navigator.share({ title: "cracked events", text: `Hackathons and tech events in ${names}`, url });
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("Link copied.");
  } catch {
    prompt("Copy this link:", url);
  }
}

// ---------- Near me
// First visit: start near the visitor, going by Cloudflare's city-level guess from their connection
// (no permission prompt). "Use my exact location" asks the browser instead, for when the guess is off.

const NEAR_KM = 100;

function nearPick(lat, lng, fallbackName) {
  const hub = state.cities.find((c) => km(lat, lng, c.lat, c.lng) <= c.km);
  return { t: "near", name: hub?.name ?? fallbackName, lat, lng, km: NEAR_KM, auto: true };
}

function useNear(pick) {
  state.picks = [...state.picks.filter((p) => !p.auto), pick];
  save();
  render();
}

async function guessLocation() {
  try {
    const d = await (await fetch("/api/whereami")).json();
    if (!d.found) return false;
    const pick = nearPick(d.lat, d.lng, d.city || "you");
    useNear(pick);
    toast(`Showing events within ${NEAR_KM} km of ${esc(pick.name)}, going by your connection. <button type="button" class="link" data-exact>Use my exact location</button>`, 9000);
    return true;
  } catch {
    return false;
  }
}

function exactLocation() {
  if (!navigator.geolocation) return toast("This browser can't share its location. Search for your city instead.");
  toast("Finding you…");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const pick = nearPick(pos.coords.latitude, pos.coords.longitude, "you");
      useNear(pick);
      toast(`Showing events within ${NEAR_KM} km of ${esc(pick.name)}.`);
    },
    () => toast("Couldn't get your location. Search for your city instead."),
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
  );
}

document.addEventListener("click", (ev) => {
  if (!ev.target.closest("[data-exact]")) return;
  closeSearch();
  exactLocation();
});

// ---------- Search

let searchSeq = 0;
let remote = []; // Open-Meteo places for the current query

const cityPick = (c) => ({ t: "near", name: c.name, lat: c.lat, lng: c.lng, km: c.km });

function localSuggestions(q) {
  const out = [];
  const has = (s) => s.toLowerCase().includes(q);
  const starts = (s) => s.toLowerCase().startsWith(q);
  for (const [code, name] of Object.entries(CONTINENTS))
    if (starts(name) || (CONTINENT_ALIASES[code] || []).includes(q)) out.push({ pick: { t: "continent", code }, sub: "Continent" });
  for (const c of ALL_COUNTRIES)
    if (starts(c.name) || (q.length >= 2 && (COUNTRY_ALIASES[c.code] || []).includes(q)) || (q.length === 2 && c.code.toLowerCase() === q))
      out.push({ pick: { t: "country", code: c.code }, sub: "Country" });
  const regions = new Map();
  for (const e of state.events) if (e.region && e.country && has(e.region)) regions.set(`${e.region}|${e.country}`, { t: "region", name: e.region, country: e.country });
  for (const r of regions.values()) out.push({ pick: r, sub: `State or province, ${countryName(r.country)}` });
  for (const c of state.cities) if (has(c.name)) out.push({ pick: cityPick(c), sub: `City, ${countryName(c.country)}` });
  return out;
}

function remoteSuggestions(q) {
  // Open-Meteo also matches on other fields ("fran" finds Columbus, in Franklin County): keep name matches.
  const words = (r) => plain(r.name).split(/[\s-]+/);
  return remote
    .filter((r) => plain(r.name).startsWith(plain(q)) || words(r).some((w) => w.startsWith(plain(q))))
    .filter((r) => !state.cities.some((c) => km(c.lat, c.lng, r.latitude, r.longitude) < 25))
    .map((r) => {
      const where = [r.admin1, r.country].filter(Boolean).join(", ");
      if (r.feature_code === "PCLI" && r.country_code) return { pick: { t: "country", code: r.country_code }, sub: "Country" };
      if (r.feature_code === "ADM1" && r.country_code) return { pick: { t: "region", name: r.name, country: r.country_code }, sub: `State or province, ${r.country}` };
      return { pick: { t: "near", name: r.name, lat: r.latitude, lng: r.longitude, km: 50 }, sub: where ? `City, ${where}` : "City" };
    });
}

function renderSuggestions() {
  const q = $("#q").value.trim().toLowerCase();
  const picked = new Set(state.picks.map(keyOf));
  let items;
  let title = "";
  if (!q) {
    title = "Popular";
    items = state.cities.map((c) => ({ pick: cityPick(c), sub: countryName(c.country) }));
    items.sort((a, b) => count(b.pick) - count(a.pick));
  } else {
    items = [...localSuggestions(q), ...remoteSuggestions(q)];
  }
  const seen = new Set();
  items = items.filter((s) => !picked.has(keyOf(s.pick)) && !seen.has(keyOf(s.pick)) && seen.add(keyOf(s.pick))).slice(0, 10);
  $("#suggest").hidden = false;
  $("#suggest").innerHTML =
    (!q ? `<li><button type="button" data-exact><span><b>Use my exact location</b><small>Events within ${NEAR_KM} km of you</small></span></button></li>` : "") +
    (title ? `<li class="s-title">${title}</li>` : "") +
    (items.length
      ? items
          .map((s, i) => {
            const n = count(s.pick);
            return `<li><button type="button" data-i="${i}"><span><b>${esc(labelOf(s.pick))}</b><small>${esc(s.sub)}</small></span><span class="n">${n} ${n === 1 ? "event" : "events"}</span></button></li>`;
          })
          .join("")
      : `<li class="s-title">${q.length < 2 ? "Keep typing…" : "Looking…"}</li>`);
  $("#suggest").onclick = (ev) => {
    const b = ev.target.closest("[data-i]");
    if (b) addPick(items[Number(b.dataset.i)].pick);
  };
}

let timer;
function onType() {
  remote = [];
  renderSuggestions();
  clearTimeout(timer);
  const q = $("#q").value.trim();
  if (q.length < 2) return;
  timer = setTimeout(async () => {
    const seq = ++searchSeq;
    try {
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en`);
      const d = await res.json();
      if (seq !== searchSeq) return;
      remote = d.results || [];
      renderSuggestions();
      if (!remote.length && !$("#suggest button")) $("#suggest").innerHTML = `<li class="s-title">No places found</li>`;
    } catch {
      // offline or blocked: local suggestions still work
    }
  }, 250);
}

function closeSearch() {
  $("#q").value = "";
  remote = [];
  $("#suggest").hidden = true;
  $("#q").blur();
}

// ---------- Cards

const svg = (d, fill = "none") =>
  `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const STAR = '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>';
const ICONS = {
  cal: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  star: svg(STAR),
  starOn: svg(STAR, "currentColor"),
  show: svg('<path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7s-9-4.5-10-7z"/><circle cx="12" cy="12" r="3"/>'),
  hide: svg('<path d="M3 3l18 18"/><path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-3 4.2M6.6 6.6C4.3 8 2.7 10.2 2 12c1 2.5 5 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
};

function tzFor(e) {
  if (e.tz) return e.tz;
  const near = state.cities.find((c) => km(e.lat, e.lng, c.lat, c.lng) < 400);
  if (near) return near.tz;
  const off = Math.round(e.lng / 15); // rough, no daylight saving: only used for the date
  return off === 0 ? "UTC" : `Etc/GMT${off > 0 ? "-" : "+"}${Math.abs(off)}`;
}

function fmt(iso, tz, opts) {
  return new Intl.DateTimeFormat("en", { timeZone: tz, ...opts }).format(new Date(iso));
}

function placeLine(e) {
  let place = (e.where || "").replace(/,\s*(CA|US|USA|GB|UK)\s*$/i, "").replace(/\s+,/g, ",").replace(/[.\s]+$/, "");
  if (place && place === place.toLowerCase()) place = place.replace(/\b\p{L}/gu, (c) => c.toUpperCase()); // "nigeria"
  if (e.region && ["US", "CA"].includes(e.country)) place = place.replace(/,\s*[A-Z]{2}$/, `, ${e.region}`); // "Austin, TX"
  const low = place.toLowerCase();
  const cn = e.country ? countryName(e.country) : "";
  // "Healey Family Student Center" gets its state; "Paris, France" is already clear.
  const hasCountry = cn && (low.includes(cn.toLowerCase()) || (e.country === "GB" && /united kingdom|england|\buk\b/.test(low)));
  if (e.region && !hasCountry && !low.includes(e.region.toLowerCase())) place += place ? `, ${e.region}` : e.region;
  if (cn && !hasCountry && !["US", "CA"].includes(e.country)) place += place ? `, ${cn}` : cn;
  return place;
}

// Luma's image CDN resizes on the fly; a 64px tile doesn't need a 1000px cover.
function sized(url, px) {
  if (!url) return null;
  const m = url.match(/^https:\/\/images\.lumacdn\.com\/(?!cdn-cgi\/)(.+)$/);
  return m ? `https://images.lumacdn.com/cdn-cgi/image/format=auto,fit=cover,dpr=2,quality=75,width=${px},height=${px}/${m[1]}` : url;
}

function initials(name) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w && !/^(the|a|an|of|and|x|by|at|in|on|for)$/i.test(w));
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "?";
}

function initialsTile(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `<div class="initials" style="background:hsl(${h} 32% 42%)" aria-hidden="true">${esc(initials(name))}</div>`;
}

function thumb(e) {
  // Hackathon logos (MLH, Devpost, Hack Club) sit on white so transparent logos stay readable; Luma covers fill the tile.
  const isLogo = e.links[0].source !== "luma";
  const img = e.image
    ? `<img class="cover${isLogo ? " logo" : ""}" src="${esc(sized(e.image, 64))}" alt="" width="64" height="64" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-name="${esc(e.name)}">`
    : initialsTile(e.name);
  const org = e.hostImage
    ? `<img class="org" src="${esc(sized(e.hostImage, 26))}" alt="" width="26" height="26" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : "";
  return `<div class="thumb">${img}${org}</div>`;
}

function whenLine(e) {
  const tz = tzFor(e);
  const timed = e.tz && !e.allDay;
  const day = (iso) => fmt(iso, tz, { weekday: "short", month: "short", day: "numeric" });
  if (day(e.start) === day(e.end)) return day(e.start) + (timed ? `, ${fmt(e.start, tz, { hour: "numeric", minute: "2-digit" })}` : "");
  return `${day(e.start)} to ${day(e.end)}`;
}

// "60 km from Toronto" when it's out of town from a city you picked.
function distanceNote(e) {
  let best = null;
  for (const p of state.picks) {
    if (p.t !== "near" || !matches(e, p)) continue;
    const d = km(e.lat, e.lng, p.lat, p.lng);
    if (!best || d < best.d) best = { d, name: p.name };
  }
  return best && best.d >= 15 ? `${Math.round(best.d / 5) * 5} km from ${best.name}` : "";
}

// Opens Google Calendar on the web with the event filled in; one tap on Save adds it.
function googleCalendarLink(e) {
  const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const day = (iso, plus = 0) => {
    const d = new Date(iso);
    d.setUTCDate(d.getUTCDate() + plus);
    return d.toISOString().slice(0, 10).replace(/-/g, "");
  };
  const end = e.end > e.start ? e.end : new Date(Date.parse(e.start) + 2 * 3600_000).toISOString();
  const dates = e.allDay ? `${day(e.start)}/${day(e.end, 1)}` : `${stamp(e.start)}/${stamp(end)}`;
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.name, dates, location: placeLine(e), details: `${e.url}\n\nFound on cracked events: ${SITE}` });
  if (e.tz) q.set("ctz", e.tz);
  return `https://calendar.google.com/calendar/render?${q}`;
}

function card(e) {
  const hack = e.kind === "hackathon";
  const far = distanceNote(e);
  const prize = e.prize ? `<span>${esc(e.prize)} in prizes</span>` : "";
  const people = e.people ? `<span>${e.people.toLocaleString()} ${e.links[0].source === "luma" ? "going" : "registered"}</span>` : "";
  const host = e.host && e.host !== "MLH" ? `<span>by ${esc(e.host)}</span>` : "";
  const perkList = e.perks.map((p) => `<span>${esc(p)}</span>`);
  // Hackathons lead with what's at stake; events with who's running them.
  const extras = (hack ? [`<span class="kind">Hackathon</span>`, prize, people, ...perkList, host] : [host, people, ...perkList]).filter(Boolean);
  // a comma after each plain-text detail but the last, none after the tag
  const extraHtml = extras.map((x, i) => (i < extras.length - 1 && !x.includes('class="kind"') ? x.replace(/<\/span>$/, ",</span>") : x)).join("");
  const also = e.links.length > 1 ? `<div class="sources">Also on ${e.links.slice(1).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${SOURCES[l.source]}</a>`).join(", ")}</div>` : "";
  const starred = state.starred.has(e.id);
  const actions = `<div class="actions">
      <button type="button" data-act="star" data-id="${esc(e.id)}" aria-pressed="${starred}">${ICONS[starred ? "starOn" : "star"]}${starred ? "Starred" : "Star"}</button>
      <a href="${esc(googleCalendarLink(e))}" target="_blank" rel="noopener">${ICONS.cal}Google Calendar</a>
      ${
        state.hidden.has(e.id)
          ? `<button type="button" data-act="unhide" data-id="${esc(e.id)}">${ICONS.show}Unhide</button>`
          : `<button type="button" data-act="hide" data-id="${esc(e.id)}">${ICONS.hide}Hide</button>`
      }
    </div>`;
  return `<article class="card ${hack ? "hackathon" : "event"}">
    ${thumb(e)}
    <div class="body">
      <p class="name">${isNew(e) ? `<span class="new">New</span>` : ""}<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.name)}</a></p>
      <p class="meta">${esc(whenLine(e))}</p>
      <p class="meta">${esc(placeLine(e))}${far ? `, ${esc(far)}` : ""}, on ${SOURCES[e.links[0].source]}</p>
      ${extraHtml ? `<p class="extra">${extraHtml}</p>` : ""}
      ${also}
      ${actions}
    </div>
  </article>`;
}

// ---------- Rendering

// When your places are quiet (Ottawa often has one or two events), offer the nearest busy cities.
const QUIET = 10;
function nearbySuggestions() {
  const near = state.picks.filter((p) => p.t === "near");
  if (!near.length || ["starred", "hidden"].includes(state.kind) || visible().length >= QUIET) return [];
  const taken = (c) => state.picks.some((p) => p.t === "near" && km(p.lat, p.lng, c.lat, c.lng) < 30);
  return state.cities
    .filter((c) => !taken(c))
    .map((c) => ({ c, d: Math.min(...near.map((p) => km(p.lat, p.lng, c.lat, c.lng))), n: count(cityPick(c)) }))
    .filter((x) => x.d <= 700 && x.n >= 3)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
}

function renderMore() {
  const more = nearbySuggestions();
  $("#more").hidden = !more.length;
  $("#more").innerHTML = more.length
    ? `Not much here yet. Add a city nearby: ` +
      more.map(({ c, n }) => `<button type="button" class="chip" data-city="${esc(c.id)}">${esc(c.name)}<span class="n">${n}</span></button>`).join("")
    : "";
}

function renderPicks() {
  $("#picks").innerHTML = state.picks.length
    ? state.picks
        .map((p, i) => `<button type="button" class="chip on" data-i="${i}" aria-label="Remove ${esc(labelOf(p))}">${esc(labelOf(p))}<span class="n">${count(p)}</span><span class="x" aria-hidden="true">×</span></button>`)
        .join("")
    : `<p class="hint">Showing everywhere. <button type="button" class="link" data-exact>Show what's near me</button></p>`;
  $("#clear").hidden = !state.picks.length;
  $("#share").hidden = !state.picks.length;
  renderMore();
  const feed = `${SITE.replace(/^https?:/, "webcal:")}/api/calendar.ics?${placesQuery(state.picks, state.kind)}`;
  $("#feed").innerHTML =
    `Get ${state.picks.length ? "these places" : "everything"} in your calendar, kept up to date: ` +
    `<a href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(feed)}" target="_blank" rel="noopener">Google Calendar</a>, ` +
    `<a href="${esc(feed)}">Apple Calendar</a>, or <button type="button" class="link" id="copy-feed" data-url="${esc(feed.replace(/^webcal:/, "https:"))}">copy the link</button>.`;
  document.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.kind === state.kind));
  const stars = state.events.filter((e) => state.starred.has(e.id)).length;
  $("#starred-n").textContent = stars ? ` ${stars}` : "";
  const hidden = state.events.filter((e) => state.hidden.has(e.id)).length;
  $("#hidden-note").hidden = !hidden || state.kind === "hidden";
  $("#hidden-note").innerHTML = hidden ? `${hidden} hidden ${hidden === 1 ? "event" : "events"}. <button type="button" class="link" id="see-hidden">See them</button>` : "";
}

// "Happening now", "This week", "Next week", "Later in January", then months.
function heading(e, now) {
  const start = new Date(e.start);
  if (start <= now) return "Happening now";
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = 7 * 86_400_000;
  if (start < new Date(monday.getTime() + week)) return "This week";
  if (start < new Date(monday.getTime() + 2 * week)) return "Next week";
  const month = start.toLocaleString("en", { month: "long" });
  if (start.getFullYear() === now.getFullYear() && start.getMonth() === now.getMonth()) return `Later in ${month}`;
  return start.getFullYear() === now.getFullYear() ? month : `${month} ${start.getFullYear()}`;
}

// Draw the list a page at a time: everywhere is close to 2,000 events.
const PAGE = 150;
let shown = PAGE;

function renderList() {
  const all = visible();
  const list = all.slice(0, shown);
  const top =
    state.kind === "hidden"
      ? `<p class="hidden-head"><span>Hidden events. Unhide one to put it back in your list.</span>` +
        `<span class="links"><button type="button" class="link" id="unhide-all">Unhide all</button><button type="button" class="link" id="leave-hidden">Back to your events</button></span></p>`
      : "";
  if (!list.length) {
    $("#list").innerHTML =
      state.kind === "starred"
        ? `<p class="empty">Nothing starred yet. Star events you're thinking about and they'll wait here.</p>`
        : `<p class="empty">Nothing coming up there yet. Try a bigger area, like the state or country.</p>`;
    return;
  }
  const now = new Date();
  let last = "";
  const html = [top];
  for (const e of list) {
    const h = heading(e, now);
    if (h !== last) html.push(`<h3 class="month">${h}</h3>`), (last = h);
    html.push(card(e));
  }
  if (all.length > list.length) html.push(`<button type="button" class="more-btn" id="show-more">Show more (${all.length - list.length} left)</button>`);
  $("#list").innerHTML = html.join("");
}

function render() {
  if (render.key !== JSON.stringify([state.picks, state.kind])) {
    render.key = JSON.stringify([state.picks, state.kind]);
    shown = PAGE; // new places or tab: start from the top page again
  }
  renderPicks();
  renderList();
}

$("#picks").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-i]");
  if (!b) return;
  state.picks.splice(Number(b.dataset.i), 1);
  save();
  render();
});

$("#clear").addEventListener("click", () => {
  state.picks = [];
  save();
  render();
});

document.querySelector(".seg").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-kind]");
  if (!b) return;
  state.kind = b.dataset.kind;
  save();
  render();
});

// Image errors don't bubble, so listen while they're captured.
document.addEventListener(
  "error",
  (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (img.classList.contains("cover")) img.outerHTML = initialsTile(img.dataset.name || "");
    else if (img.classList.contains("org")) img.remove();
  },
  true,
);

let toastTimer;
function toast(html, ms = 5000) {
  const t = $("#toast");
  t.innerHTML = html;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

$("#list").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-act]");
  if (!b) return;
  const id = b.dataset.id;
  if (b.dataset.act === "star") {
    state.starred.has(id) ? state.starred.delete(id) : state.starred.add(id);
  } else if (b.dataset.act === "hide") {
    state.hidden.add(id);
    toast(`Hidden. <button type="button" class="link" data-undo="${esc(id)}">Undo</button>`);
  } else if (b.dataset.act === "unhide") {
    state.hidden.delete(id);
    if (!visible().length) leaveHidden(); // that was the last one (the set also keeps ids of past events)
  }
  save();
  render();
});

$("#toast").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-undo]");
  if (!b) return;
  state.hidden.delete(b.dataset.undo);
  $("#toast").hidden = true;
  save();
  render();
});

// The hidden list opens from the note under your events and returns to the tab you were on.
let kindBeforeHidden = "all";
function leaveHidden() {
  if (state.kind === "hidden") state.kind = kindBeforeHidden;
}

document.addEventListener("click", (ev) => {
  if (ev.target.closest("#see-hidden")) {
    kindBeforeHidden = state.kind;
    state.kind = "hidden";
    window.scrollTo(0, 0);
  } else if (ev.target.closest("#unhide-all")) {
    state.hidden.clear();
    leaveHidden();
  } else if (ev.target.closest("#leave-hidden")) {
    leaveHidden();
  } else return;
  save();
  render();
});

$("#share").addEventListener("click", share);
$("#list").addEventListener("click", (ev) => {
  if (!ev.target.closest("#show-more")) return;
  shown += PAGE;
  renderList();
});
$("#more").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-city]");
  const c = b && state.cities.find((x) => x.id === b.dataset.city);
  if (!c) return;
  state.picks.push(cityPick(c));
  save();
  render();
});
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("#copy-feed");
  if (!b) return;
  try {
    await navigator.clipboard.writeText(b.dataset.url);
    toast("Link copied. Paste it wherever your calendar app subscribes to a URL.");
  } catch {
    prompt("Copy this link:", b.dataset.url);
  }
});

$("#q").addEventListener("input", onType);
$("#q").addEventListener("focus", renderSuggestions);
$("#q").addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") closeSearch();
  if (ev.key === "Enter") $("#suggest button")?.click();
});
document.addEventListener("click", (ev) => {
  if (!ev.target.closest(".search")) $("#suggest").hidden = true;
});

try {
  const res = await fetch("/api/events");
  const d = await res.json();
  state.cities = d.cities;
  state.events = d.events;
  const shared = picksFromQuery(new URLSearchParams(location.search));
  if (shared.length) {
    const before = { picks: state.picks, kind: state.kind };
    state.picks = shared;
    state.kind = new URLSearchParams(location.search).get("kind") || "all";
    history.replaceState(null, "", "/");
    save();
    if (before.picks.length) {
      setTimeout(() => toast(`Showing the places from the link. <button type="button" class="link" id="restore">Go back to mine</button>`), 300);
      document.addEventListener("click", (ev) => {
        if (!ev.target.closest("#restore")) return;
        state.picks = before.picks;
        state.kind = before.kind;
        $("#toast").hidden = true;
        save();
        render();
      });
    }
  } else if (firstVisit) {
    // Earlier versions saved a list of city ids.
    const old = JSON.parse(localStorage.getItem("cities") || "[]");
    state.picks = d.cities.filter((c) => old.includes(c.id)).map(cityPick);
    save();
  }
  // Once, for anyone with no places yet (new visitors, and anyone who saw "everywhere" before this).
  if (!state.picks.length && !shared.length && !localStorage.getItem("located")) {
    localStorage.setItem("located", "1");
    await guessLocation(); // before the first render, so the list doesn't flash "everywhere" first
  }
  if (d.updated) {
    const mins = Math.round((Date.now() - Date.parse(d.updated)) / 60000);
    const fresh = d.events.filter(isNew).length;
    $("#updated").textContent =
      `${d.events.length} upcoming events` + (fresh ? `, ${fresh} new since your last visit` : "") + `. Updated ${mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} h`} ago.`;
  }
  render();
} catch {
  $("#list").innerHTML = `<p class="empty">Couldn't load events. Refresh to try again.</p>`;
}
