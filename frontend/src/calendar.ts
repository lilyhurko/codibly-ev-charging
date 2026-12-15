export type CalendarReservation = {
  id: number;
  chargerCode: string;
  location: string;
  startsAt: string;
  endsAt: string;
};

function stamp(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeText(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/[,;]/g, "\\$&");
}

function fold(line: string) {
  const encoder = new TextEncoder();
  let bytes = 0;
  let output = "";
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      output += "\r\n ";
      bytes = 1;
    }
    output += char;
    bytes += size;
  }
  return output;
}

export function reservationCalendar(item: CalendarReservation, now = new Date()) {
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Codibly EV Charging//Reservations//PL",
    "BEGIN:VEVENT",
    `UID:reservation-${item.id}@codibly-ev-charging.vercel.app`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(new Date(item.startsAt))}`,
    `DTEND:${stamp(new Date(item.endsAt))}`,
    `SUMMARY:${escapeText("Ładowanie auta — " + item.chargerCode)}`,
    `LOCATION:${escapeText(item.location)}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
