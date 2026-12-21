const $ = (s) => document.querySelector(s);
const SOURCES = { mlh: "MLH", devpost: "Devpost", hackclub: "Hack Club", luma: "Luma" };

const state = {
  cities: [],
  events: [],
  picked: new Set(JSON.parse(localStorage.getItem("cities") || "[]")),
  kind: localStorage.getItem("kind") || "all",
};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function save() {
  localStorage.setItem("cities", JSON.stringify([...state.picked]));
  localStorage.setItem("kind", state.kind);
}

function visible() {
  return state.events.filter(
    (e) => (state.kind === "all" || e.kind === state.kind) && (!state.picked.size || e.cities.some((c) => state.picked.has(c))),
  );
}

function renderChips() {
  const counts = {};
  for (const e of state.events) if (state.kind === "all" || e.kind === state.kind) for (const c of e.cities) counts[c] = (counts[c] || 0) + 1;
  $("#cities").innerHTML = state.cities
    .map(
      (c) => `<button type="button" class="chip${state.picked.has(c.id) ? " on" : ""}" data-city="${c.id}" aria-pressed="${state.picked.has(c.id)}">${esc(c.name)}<span class="n">${counts[c.id] || 0}</span></button>`,
    )
    .join("");
  $("#clear").hidden = !state.picked.size;
  document.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.kind === state.kind));
}

function fmt(iso, tz, opts) {
  return new Intl.DateTimeFormat("en", { timeZone: tz, ...opts }).format(new Date(iso));
}

function card(e) {
  const city = state.cities.find((c) => c.id === e.cities[0]);
  const tz = city?.tz;
  const sameDay = fmt(e.start, tz, { dateStyle: "medium" }) === fmt(e.end, tz, { dateStyle: "medium" });
  const when = sameDay
    ? fmt(e.start, tz, { weekday: "short" }) + (e.links[0].source !== "devpost" ? ", " + fmt(e.start, tz, { hour: "numeric", minute: "2-digit" }) : "")
    : `${fmt(e.start, tz, { weekday: "short" })} to ${fmt(e.end, tz, { weekday: "short", month: "short", day: "numeric" })}`;
  const cityNames = e.cities.map((id) => state.cities.find((c) => c.id === id)?.name).join(", ");
  // "Hamilton, Ontario, CA" reads as "Hamilton, Ontario · near Toronto"
  const place = (e.where || "").replace(/,\s*(CA|US|USA|GB|UK)$/i, "").replace(/\s+,/g, ",");
  const town = (city?.name || "").split(" ")[0].toLowerCase();
  const where = !place ? cityNames : place.toLowerCase().includes(town) ? place : `${place} · near ${cityNames}`;
  const badges = [
    `<span class="badge ${e.kind}">${e.kind === "hackathon" ? "Hackathon" : "Event"}</span>`,
    e.prize ? `<span class="badge prize">${esc(e.prize)} in prizes</span>` : "",
    ...e.perks.map((p) => `<span class="badge perk">${esc(p)}</span>`),
    e.people ? `<span class="badge">${e.people.toLocaleString()} ${e.links[0].source === "luma" ? "going" : "registered"}</span>` : "",
    e.host && e.host !== "MLH" ? `<span class="badge">by ${esc(e.host)}</span>` : "",
  ].join("");
  const also = e.links.length > 1 ? `<div class="sources">Also on ${e.links.slice(1).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${SOURCES[l.source]}</a>`).join(", ")}</div>` : "";
  return `<article class="card">
    <div class="date"><small>${fmt(e.start, tz, { month: "short" })}</small><b>${fmt(e.start, tz, { day: "numeric" })}</b></div>
    <div class="body">
      <p class="name"><a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.name)}</a></p>
      <p class="meta">${esc(when)} · ${esc(where)} · ${SOURCES[e.links[0].source]}</p>
      <div class="badges">${badges}</div>
      ${also}
    </div>
  </article>`;
}

function renderList() {
  const list = visible();
  if (!list.length) {
    $("#list").innerHTML = `<p class="empty">Nothing coming up here yet. Try more cities.</p>`;
    return;
  }
  let month = "";
  const html = [];
  for (const e of list) {
    const tz = state.cities.find((c) => c.id === e.cities[0])?.tz;
    const m = fmt(e.start, tz, { month: "long", year: "numeric" });
    if (m !== month) html.push(`<h3 class="month">${m}</h3>`), (month = m);
    html.push(card(e));
  }
  $("#list").innerHTML = html.join("");
}

function render() {
  renderChips();
  renderList();
}

$("#cities").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-city]");
  if (!b) return;
  const id = b.dataset.city;
  state.picked.has(id) ? state.picked.delete(id) : state.picked.add(id);
  save();
  render();
});

$("#clear").addEventListener("click", () => {
  state.picked.clear();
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

try {
  const res = await fetch("/api/events");
  const d = await res.json();
  state.cities = d.cities;
  state.events = d.events;
  for (const id of state.picked) if (!d.cities.some((c) => c.id === id)) state.picked.delete(id);
  if (d.updated) {
    const mins = Math.round((Date.now() - Date.parse(d.updated)) / 60000);
    $("#updated").textContent = `Updated ${mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} h`} ago.`;
  }
  render();
} catch {
  $("#list").innerHTML = `<p class="empty">Couldn't load events. Refresh to try again.</p>`;
}
