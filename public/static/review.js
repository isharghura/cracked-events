const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
let secret = localStorage.getItem("reviewSecret");

async function api(path, init = {}) {
  const res = await fetch(path, { ...init, headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" } });
  if (res.status === 401) {
    localStorage.removeItem("reviewSecret");
    secret = null;
    show();
    throw new Error("That secret didn't work.");
  }
  return res.json();
}

function when(s) {
  const opts = s.all_day
    ? { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }
    : { timeZone: s.tz || "UTC", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
  const f = new Intl.DateTimeFormat("en-US", opts);
  return `${f.format(new Date(s.starts_at))} to ${f.format(new Date(s.ends_at))}${s.all_day ? "" : ` (${s.tz})`}`;
}

async function load() {
  const { submissions } = await api("/api/submissions");
  const waiting = submissions.filter((s) => s.status === "pending").length;
  $("#list").innerHTML =
    `<p class="tag-line">${waiting ? `${waiting} waiting.` : "Nothing waiting."}</p>` +
    submissions
      .map(
        (s) => `<article class="card review ${s.status}">
          <div class="body">
            <p class="name"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a></p>
            <p class="meta">${esc(s.kind === "hackathon" ? "Hackathon" : "Tech event")} · ${esc(when(s))}</p>
            <p class="meta">${esc([s.venue, s.city].filter(Boolean).join(", "))} → placed in ${esc([s.region, s.country].filter(Boolean).join(", "))}</p>
            <p class="meta">${esc(s.url)}</p>
            ${s.note ? `<p class="meta">“${esc(s.note)}”</p>` : ""}
            <div class="actions">
              ${s.status === "pending"
                ? `<button type="button" data-id="${s.id}" data-act="approve">Approve</button><button type="button" data-id="${s.id}" data-act="reject">Reject</button>`
                : `<span class="status">${esc(s.status)}</span>${s.status === "approved" ? `<button type="button" data-id="${s.id}" data-act="reject">Take it down</button>` : `<button type="button" data-id="${s.id}" data-act="approve">Approve after all</button>`}`}
            </div>
          </div>
        </article>`,
      )
      .join("");
}

function show() {
  $("#key").hidden = !!secret;
  $("#forget").hidden = !secret;
  if (secret) load().catch((err) => ($("#list").innerHTML = `<p class="error">${esc(err.message)}</p>`));
  else $("#list").innerHTML = "";
}

$("#key").addEventListener("submit", (ev) => {
  ev.preventDefault();
  secret = ev.target.secret.value.trim();
  localStorage.setItem("reviewSecret", secret);
  ev.target.reset();
  show();
});

$("#forget").addEventListener("click", () => {
  localStorage.removeItem("reviewSecret");
  secret = null;
  show();
});

$("#list").addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-act]");
  if (!b) return;
  b.disabled = true;
  await api(`/api/submissions/${b.dataset.id}`, { method: "POST", body: JSON.stringify({ action: b.dataset.act }) });
  load();
});

show();
