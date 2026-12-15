import { expect, it } from "vitest";
import { reservationCalendar } from "./calendar";

it("eksportuje termin przez północ w UTC i zachowuje lokalizację z przecinkiem", () => {
  const event = reservationCalendar({
    id: 12, chargerCode: "BRI-01", location: "Bristol, Temple Quarter",
    startsAt: "2026-12-18T23:30:00+01:00", endsAt: "2026-12-19T01:30:00+01:00",
  });
  const lines = event.split("\r\n");
  expect(lines).toContain("DTSTART:20261218T223000Z");
  expect(lines).toContain("DTEND:20261219T003000Z");
  expect(lines).toContain("LOCATION:Bristol\\, Temple Quarter");
  expect(lines).toContain("UID:reservation-12@codibly-ev-charging.vercel.app");
});
