const $ = (s) => document.querySelector(s);
const form = $("#form");

// Dates can't be in the past.
const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
form.startDate.min = today;
form.endDate.min = today;
form.startDate.addEventListener("change", () => (form.endDate.min = form.startDate.value || today));

form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const body = Object.fromEntries(new FormData(form));
  if (body.url && !/^https?:\/\//i.test(body.url)) body.url = `https://${body.url}`;
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  button.textContent = "Sending…";
  $("#error").hidden = true;
  try {
    const res = await fetch("/api/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || "Something went wrong sending that. Try again.");
    form.hidden = true;
    $("#done").hidden = false;
    scrollTo(0, 0);
  } catch (err) {
    $("#error").textContent = err.message;
    $("#error").hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Send it in";
  }
});

$("#another").addEventListener("click", () => {
  form.reset();
  form.hidden = false;
  $("#done").hidden = true;
});
