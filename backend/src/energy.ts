type FuelShare = {
  fuel: string
  perc: number
}

const cleanSources = new Set(["biomass", "nuclear", "hydro", "wind", "solar"])

export function calculateCleanEnergyPercent(mix: FuelShare[]): number {
  const total = mix.reduce((sum, source) => {
    return cleanSources.has(source.fuel) ? sum + source.perc : sum
  }, 0)

  return Number(total.toFixed(1))
}
export type EnergyInterval = {
  from: string
  to: string
  generationmix: FuelShare[]
}

export function summarizeDay(date: string, intervals: EnergyInterval[]) {
  const count = intervals.length

  if (count === 0) {
    return {
      date,
      intervalCount: 0,
      averageMix: [],
      cleanEnergyPercent: null,
    }
  }

  const totals = new Map<string, number>()

  for (const interval of intervals) {
    for (const { fuel, perc } of interval.generationmix) {
      totals.set(fuel, (totals.get(fuel) ?? 0) + perc)
    }
  }

  const averages = Array.from(totals, ([fuel, total]) => ({
    fuel,
    perc: total / count,
  }))

  return {
    date,
    intervalCount: count,
    averageMix: averages.map(({ fuel, perc }) => ({
      fuel,
      perc: Number(perc.toFixed(1)),
    })),
    cleanEnergyPercent: calculateCleanEnergyPercent(averages),
  }
}

export function findBestChargingWindow(
  intervals: EnergyInterval[],
  hours: number,
  now = new Date(),
) {
  if (!Number.isInteger(hours) || hours < 1 || hours > 6) {
    throw new Error("Czas ładowania musi wynosić od 1 do 6 pełnych godzin.")
  }

  const halfHourMs = 30 * 60 * 1000
  const requiredSlots = hours * 2

  const slots = intervals
    .map((interval) => ({
      start: Date.parse(interval.from),
      end: Date.parse(interval.to),
      cleanPercent: calculateCleanEnergyPercent(interval.generationmix),
    }))
    .filter((slot) => slot.start >= now.getTime() && slot.end - slot.start === halfHourMs)
    .sort((a, b) => a.start - b.start)

  let best: { start: number; end: number; average: number } | null = null

  for (let i = 0; i + requiredSlots <= slots.length; i++) {
    const window = slots.slice(i, i + requiredSlots)
    const isContinuous = window.every(
      (slot, index) => index === 0 || slot.start === window[index - 1].end,
    )

    if (!isContinuous) continue

    const total = window.reduce((sum, slot) => sum + slot.cleanPercent, 0)
    const average = total / requiredSlots

    if (best === null || average > best.average) {
      best = { start: window[0].start, end: window[requiredSlots - 1].end, average }
    }
  }

  if (best === null) return null

  return {
    from: new Date(best.start).toISOString(),
    to: new Date(best.end).toISOString(),
    cleanEnergyPercent: Number(best.average.toFixed(1)),
  }
}
