import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPrize, looksTech, nameKey, parseDevpostDates, perks, pickPlace, venueQueries, fullRegion, continentOf } from "./text.ts";
import { CITIES } from "./cities.ts";

test("devpost dates", () => {
  assert.deepEqual(parseDevpostDates("Feb 06, 2027"), { start: "2027-02-06T12:00:00.000Z", end: "2027-02-06T12:00:00.000Z" });
  assert.equal(parseDevpostDates("Dec 18 - 24, 2026")?.end, "2026-12-24T12:00:00.000Z");
  assert.equal(parseDevpostDates("Jan 25 - Feb 11, 2027")?.start, "2027-01-25T12:00:00.000Z");
  assert.equal(parseDevpostDates("Dec 28, 2026 - Jan 03, 2027")?.start, "2026-12-28T12:00:00.000Z");
  assert.equal(parseDevpostDates("Sep 09 - Dec 10, 2027")?.end, "2027-12-10T12:00:00.000Z");
  assert.equal(parseDevpostDates("whenever"), null);
});

test("name keys match across sites", () => {
  assert.equal(nameKey("Hoya Hacks 2027"), nameKey("Hoya Hacks"));
  assert.equal(nameKey("CruzHacks 2027"), nameKey("Cruzhacks"));
  assert.equal(nameKey("nwHacks 2027"), nameKey("nwHacks"));
  assert.notEqual(nameKey("McHacks 14"), nameKey("PolyHacks 2027"));
});

test("tech filter", () => {
  assert.ok(looksTech("Degrees of Freedom: Embodied AI Builders Night"));
  assert.ok(looksTech("Meetup Featuring Paul Klein (Browserbase)", "exe.dev"));
  assert.ok(!looksTech("NEW YEAR NOODLE HIKE!", "Personal"));
  assert.ok(!looksTech("Junbi Mountain View Matcha Omakase Experience"));
});

test("prizes", () => {
  assert.equal(cleanPrize('$<span data-currency-value>0</span>'), null);
  assert.equal(cleanPrize('$<span data-currency-value>11,000</span>'), "$11,000");
});

test("perks", () => {
  assert.deepEqual(perks("We offer travel reimbursement and the winners get an internship at Amplitude"), ["Travel paid", "Internship prize"]);
});

test("regions and continents", () => {
  assert.equal(fullRegion("CA", "US"), "California");
  assert.equal(fullRegion("ON", "CA"), "Ontario");
  assert.equal(fullRegion("Ontario ", "CA"), "Ontario");
  assert.equal(fullRegion("West Yorkshire", "GB"), "West Yorkshire");
  assert.equal(continentOf("FR"), "EU");
  assert.equal(continentOf("ca"), "NA");
  assert.equal(continentOf("IN"), "AS");
  assert.equal(continentOf("ZZ"), null);
  for (const c of CITIES) assert.ok(continentOf(c.country), c.id);
});

test("pick the right Hamilton", () => {
  const towns = [
    { latitude: 43.25, longitude: -79.85, admin1: "Ontario", country: "Canada", country_code: "CA", population: 569353 },
    { latitude: 39.4, longitude: -84.56, admin1: "Ohio", country: "United States", country_code: "US", population: 62407 },
  ];
  assert.equal(pickPlace(towns, ["Ohio", "US"])?.admin1, "Ohio");
  assert.equal(pickPlace(towns, [])?.admin1, "Ontario");
});

test("exact names beat bigger matches", () => {
  const places = [
    { name: "Vancouver Island", latitude: 49.65, longitude: -125.45, country: "Canada", population: 870000 },
    { name: "Vancouver", latitude: 49.25, longitude: -123.12, country: "Canada", population: 600000 },
  ];
  assert.equal(pickPlace(places, ["Canada"], "Vancouver")?.name, "Vancouver");
});

test("venue queries", () => {
  assert.deepEqual(venueQueries("Kent State University - DI Hub"), ["Kent State University - DI Hub", "Kent State University", "DI Hub"]);
  assert.deepEqual(venueQueries("Santa Clara Convention Center and Online"), ["Santa Clara Convention Center"]);
  assert.deepEqual(venueQueries("Gurugram, Delhi NCR (Exact Venue TBA)"), ["Gurugram, Delhi NCR", "Gurugram", "Delhi NCR"]);
  assert.deepEqual(venueQueries("TBD"), []);
  assert.deepEqual(venueQueries("Global Online virtual online"), []);
  assert.deepEqual(venueQueries("Rice Hall"), ["Rice Hall"]);
});

test("places from a link", async () => {
  const { parsePlaces, matches } = await import("./places.ts");
  const picks = parsePlaces(new URLSearchParams("near=Toronto@43.653,-79.383,75&region=Ontario|CA&country=FR&continent=EU&country=bad"));
  assert.deepEqual(picks.map((p) => p.t), ["near", "region", "country", "continent"]);
  const hamilton = { lat: 43.2557, lng: -79.8711, region: "Ontario", country: "CA", continent: "NA" };
  assert.ok(matches(hamilton, picks[0]));
  assert.ok(matches(hamilton, picks[1]));
  assert.ok(!matches(hamilton, picks[2]));
});

test("calendar files", async () => {
  const { ics } = await import("./ics.ts");
  const out = ics(
    [
      { id: "devpost:1", name: "Hack, the North; 2027", url: "https://x.devpost.com/", start: "2027-01-09T12:00:00.000Z", end: "2027-01-10T12:00:00.000Z", where: "Waterloo, Ontario", allDay: true },
      { id: "mlh:2", name: "DeltaHacks", url: "https://deltahacks.com", start: "2027-01-09T13:00:00Z", end: "2027-01-10T22:00:00Z", where: null, allDay: false },
    ],
    "cracked events",
  );
  assert.ok(out.includes("DTSTART;VALUE=DATE:20270109\r\nDTEND;VALUE=DATE:20270111"));
  assert.ok(out.includes("SUMMARY:Hack\\, the North\\; 2027"));
  assert.ok(out.includes("DTSTART:20270109T130000Z"));
  assert.ok(out.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75));
});

test("submitted events", async () => {
  const { checkSubmission, zonedToUtc, when } = await import("./submit.ts");
  const today = new Date("2026-12-21T12:00:00Z");
  const good = { name: " uOttaHack  9 ", url: "https://uottahack.ca", kind: "hackathon", city: "Ottawa, Ontario", startDate: "2027-01-15", startTime: "18:00", endDate: "2027-01-17", endTime: "" };
  const s = checkSubmission(good, today);
  assert.equal(typeof s, "object");
  assert.equal((s as { name: string }).name, "uOttaHack 9");
  assert.match(checkSubmission({ ...good, url: "uottahack.ca" }, today) as string, /full web address/);
  assert.match(checkSubmission({ ...good, url: "javascript:alert(1)" }, today) as string, /full web address/);
  assert.match(checkSubmission({ ...good, endDate: "2027-01-10" }, today) as string, /ends before/);
  assert.match(checkSubmission({ ...good, startDate: "2026-11-01", endDate: "2026-11-02" }, today) as string, /already over/);
  assert.match(checkSubmission({ ...good, kind: "party" }, today) as string, /hackathon or tech event/);

  assert.equal(zonedToUtc("2027-01-15", "18:00", "America/Toronto"), "2027-01-15T23:00:00.000Z");
  assert.equal(zonedToUtc("2027-07-15", "18:00", "America/Toronto"), "2027-07-15T22:00:00.000Z");
  assert.equal(zonedToUtc("2027-03-14", "12:00", "America/Toronto"), "2027-03-14T16:00:00.000Z"); // clocks went forward that night
  assert.equal(zonedToUtc("2027-01-15", "09:30", "Asia/Kolkata"), "2027-01-15T04:00:00.000Z");

  const w = when(s as never, "America/Toronto");
  assert.deepEqual(w, { starts_at: "2027-01-15T23:00:00.000Z", ends_at: "2027-01-17T23:00:00.000Z", all_day: false });
  assert.equal(when({ ...(s as object), startTime: null } as never, "America/Toronto").all_day, true);
});

test("tech filter skips lookalikes", async () => {
  const { looksTech } = await import("./text.ts");
  assert.ok(!looksTech("Real Estate & Property Investment Networking for Startups"));
  assert.ok(!looksTech("2027 Reset: Build Your Career & Personal Brand Strategy"));
  assert.ok(!looksTech("Founders Run Club"));
  assert.ok(looksTech("AI x Fashion Coffee Club"));
  assert.ok(looksTech("Munich Hardware Meetup"));
  assert.ok(looksTech("Startup Pitch Events Ottawa: 5 Founders on Stage"));
});
