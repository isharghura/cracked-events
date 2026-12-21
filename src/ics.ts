// iCalendar (RFC 5545) for one event or a feed.

export type CalEvent = {
  id: string; name: string; url: string; start: string; end: string; where: string | null;
  allDay: boolean; // Devpost only gives dates
};

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d+/, "");
const day = (iso: string, plus = 0) => {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + plus);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
};

// Lines over 75 octets continue on the next line after a space.
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) {
      out.push(cur);
      cur = " ";
    }
    cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
}

export function ics(events: CalEvent[], name: string): string {
  const now = stamp(new Date().toISOString());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//cracked events//crackedevents.pages.dev//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${esc(name)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}@crackedevents.pages.dev`,
      `DTSTAMP:${now}`,
      ...(e.allDay
        ? [`DTSTART;VALUE=DATE:${day(e.start)}`, `DTEND;VALUE=DATE:${day(e.end, 1)}`]
        : [`DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end > e.start ? e.end : new Date(Date.parse(e.start) + 2 * 3600_000).toISOString())}`]),
      `SUMMARY:${esc(e.name)}`,
      ...(e.where ? [`LOCATION:${esc(e.where)}`] : []),
      `URL:${e.url}`,
      `DESCRIPTION:${esc(e.url)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
