import assert from "node:assert/strict"
import { test } from "node:test"
import {
  findBestChargingWindow,
  summarizeDay,
  type EnergyInterval,
} from "./energy"

function slot(from: string, to: string, wind: number): EnergyInterval {
  return {
    from,
    to,
    generationmix: [
      { fuel: "wind", perc: wind },
      { fuel: "gas", perc: 100 - wind },
    ],
  }
}

const intervals = [
  slot("2026-12-13T23:00Z", "2026-12-13T23:30Z", 20),
  slot("2026-12-13T23:30Z", "2026-12-14T00:00Z", 80),
  slot("2026-12-14T00:00Z", "2026-12-14T00:30Z", 90),
  slot("2026-12-14T01:00Z", "2026-12-14T01:30Z", 100),
]

const now = new Date("2026-12-13T22:00Z")

test("wybiera najczystsze godzinne okno przechodzące przez północ", () => {
  assert.deepEqual(findBestChargingWindow(intervals, 1, now), {
    from: "2026-12-13T23:30:00.000Z",
    to: "2026-12-14T00:30:00.000Z",
    cleanEnergyPercent: 85,
  })
})

test("zwraca null, gdy luka przerywa dwugodzinne okno", () => {
  assert.equal(findBestChargingWindow(intervals, 2, now), null)
})

test("dla niepełnego dnia liczy średnią z dostępnych przedziałów", () => {
  const sunday = intervals.slice(0, 2)
  const result = summarizeDay("2026-12-13", sunday)

  assert.equal(result.intervalCount, 2)
  assert.equal(result.cleanEnergyPercent, 50)
})

test("rozróżnia brak danych od rzeczywistego wyniku 0%", () => {
  const gasOnly = slot("2026-12-15T00:00Z", "2026-12-15T00:30Z", 0)

  assert.equal(summarizeDay("2026-12-15", []).cleanEnergyPercent, null)
  assert.equal(summarizeDay("2026-12-15", [gasOnly]).cleanEnergyPercent, 0)
})