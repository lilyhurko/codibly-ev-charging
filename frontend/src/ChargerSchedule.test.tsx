// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ChargerSchedule from "./ChargerSchedule";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("pokazuje nową rezerwację po zmianie wersji grafiku", async () => {
  const start = new Date();
  start.setHours(10, 0, 0, 0);
  const end = new Date(start);
  end.setHours(11);

  const fetchSchedule = vi.fn()
    .mockResolvedValueOnce(Response.json({ slots: [] }))
    .mockResolvedValueOnce(Response.json({
      slots: [{
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
      }],
    }));

  vi.stubGlobal("fetch", fetchSchedule);

  const { rerender } = render(
    <ChargerSchedule chargerId="3" reservationsVersion={0} />,
  );

  expect(await screen.findByText("Brak rezerwacji w tym dniu.")).toBeTruthy();

  rerender(<ChargerSchedule chargerId="3" reservationsVersion={1} />);

  expect(await screen.findByText("10:00–11:00")).toBeTruthy();
  expect(screen.queryByText("Brak rezerwacji w tym dniu.")).toBeNull();
  expect(fetchSchedule).toHaveBeenCalledTimes(2);
});