// Checking an event someone sends in, before it waits for review.

export type Submission = {
  name: string; url: string; kind: "hackathon" | "event";
  city: string; venue: string | null; note: string | null;
  startDate: string; startTime: string | null; endDate: string; endTime: string | null;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

// A plain-language problem for the form to show, or the cleaned-up submission.
export function checkSubmission(body: Record<string, unknown>, today = new Date()): string | Submission {
  const name = text(body.name, 150);
  const url = text(body.url, 500);
  const city = text(body.city, 100);
  const venue = text(body.venue, 150) || null;
  const note = text(body.note, 500) || null;
  const kind = body.kind === "hackathon" ? "hackathon" : body.kind === "event" ? "event" : null;
  const startDate = text(body.startDate, 10);
  const endDate = text(body.endDate, 10) || startDate;
  const startTime = text(body.startTime, 5) || null;
  const endTime = text(body.endTime, 5) || null;

  if (name.length < 3) return "Add the event's name.";
  let link: URL;
  try {
    link = new URL(url);
  } catch {
    return "The link should be a full web address, starting with https://";
  }
  if (!/^https?:$/.test(link.protocol)) return "The link should be a full web address, starting with https://";
  if (!kind) return "Pick hackathon or tech event.";
  if (city.length < 2) return "Add the city it's in.";
  if (!DATE.test(startDate) || !DATE.test(endDate)) return "Add the date it starts.";
  if ((startTime && !TIME.test(startTime)) || (endTime && !TIME.test(endTime))) return "Times look off. Use hours and minutes, like 18:30.";
  if (endDate < startDate || (endDate === startDate && startTime && endTime && endTime <= startTime)) return "It ends before it starts.";
  const day = today.toISOString().slice(0, 10);
  const inTwoYears = new Date(today.getTime() + 730 * 86_400_000).toISOString().slice(0, 10);
  if (endDate < day) return "That one's already over. This list is for upcoming events.";
  if (startDate > inTwoYears) return "That's more than two years out.";
  if (Date.parse(endDate) - Date.parse(startDate) > 14 * 86_400_000) return "Events here last two weeks at most.";
  return { name, url: link.toString(), kind, city, venue, note, startDate, startTime, endDate, endTime };
}

// Minutes the zone is ahead of UTC at that moment.
function offset(ms: number, tz: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  return (Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute) - ms) / 60000;
}

// "2027-01-15" "18:30" in America/Toronto -> the UTC moment.
export function zonedToUtc(date: string, time: string, tz: string): string {
  const guess = Date.parse(`${date}T${time}:00Z`);
  let ms = guess - offset(guess, tz) * 60000;
  ms = guess - offset(ms, tz) * 60000; // once more, for days the clocks change
  return new Date(ms).toISOString();
}

// Start and end as stored: real times when given (in the event's zone), otherwise noon UTC dates like Devpost.
export function when(s: Submission, tz: string | null): { starts_at: string; ends_at: string; all_day: boolean } {
  if (s.startTime && tz) {
    const starts_at = zonedToUtc(s.startDate, s.startTime, tz);
    const ends_at = s.endTime
      ? zonedToUtc(s.endDate, s.endTime, tz)
      : s.endDate === s.startDate
        ? new Date(Date.parse(starts_at) + 3 * 3600_000).toISOString()
        : zonedToUtc(s.endDate, "18:00", tz);
    return { starts_at, ends_at, all_day: false };
  }
  return { starts_at: `${s.startDate}T12:00:00.000Z`, ends_at: `${s.endDate}T12:00:00.000Z`, all_day: true };
}
