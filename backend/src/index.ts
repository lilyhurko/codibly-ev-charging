import express from "express";
import { DateTime } from "luxon"
import { pool } from "./db"
import {
  calculateCleanEnergyPercent,
  findBestChargingWindow,
  summarizeDay,
  type EnergyInterval,
} from "./energy"
const app = express();
const port = Number(process.env.PORT ?? 3001);

async function fetchEnergyIntervals(
  start: DateTime,
  end: DateTime,
): Promise<EnergyInterval[]> {
  const formatForApi = (date: DateTime) =>
    date.toUTC().toFormat("yyyy-MM-dd'T'HH:mm'Z'")

  const url = `https://api.carbonintensity.org.uk/generation/${formatForApi(start)}/${formatForApi(end)}`
  const response = await fetch(url, {
    signal: AbortSignal.timeout(10_000),
  })

  if (!response.ok) {
    throw new Error(`Carbon Intensity API: HTTP ${response.status}`)
  }

  const result = await response.json()

  if (!Array.isArray(result.data)) {
    throw new Error("Brak tablicy przedziałów w odpowiedzi API")
  }

  const intervals: EnergyInterval[] = result.data

  return intervals.filter((interval) =>
    Date.parse(interval.from) >= start.toMillis() &&
    Date.parse(interval.to) <= end.toMillis()
  )
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/energy/current", async (_req, res) => {
  try {
    const response = await fetch(
      "https://api.carbonintensity.org.uk/generation",
      {
        signal: AbortSignal.timeout(10_000),
      },
    );

    if (!response.ok) {
      console.error("Carbon Intensity API zwróciło status", response.status);
      res
        .status(502)
        .json({ error: "Nie udało się pobrać miksu energetycznego." });
      return;
    }

    const result = await response.json();
    const interval = result.data;

    res.json({
      data: {
        ...interval,
        cleanEnergyPercent: calculateCleanEnergyPercent(interval.generationmix),
      },
    });
  } catch (error) {
    console.error("Błąd połączenia z Carbon Intensity API", error);
    res
      .status(502)
      .json({ error: "Brak połączenia z dostawcą danych energetycznych." });
  }
});

app.get("/api/energy/daily", async (_req, res) => {
  const today = DateTime.now().setZone("Europe/London").startOf("day")
  const end = today.plus({ days: 3 })

  try {
    const intervals = await fetchEnergyIntervals(today, end)

    const days = [0, 1, 2].map((offset) => {
      const start = today.plus({ days: offset })
      const nextDay = start.plus({ days: 1 })

      const slots = intervals.filter((interval) => {
        const time = Date.parse(interval.from)
        return time >= start.toMillis() && time < nextDay.toMillis()
      })

      return {
        ...summarizeDay(start.toFormat("yyyy-MM-dd"), slots),
        expectedIntervalCount: nextDay.diff(start, "minutes").minutes / 30,
      }
    })

    res.json({ days })
  } catch (error) {
    console.error("Błąd pobierania dziennego miksu", error)
    res.status(502).json({ error: "Nie udało się pobrać danych o miksie energetycznym." })
  }
})

app.get("/api/energy/best-window", async (req, res) => {
  const hoursParam = req.query.hours

  if (typeof hoursParam !== "string" || !/^[1-6]$/.test(hoursParam)) {
    res.status(400).json({ error: "Podaj czas ładowania od 1 do 6 pełnych godzin." })
    return
  }

  const hours = Number(hoursParam)
  const tomorrow = DateTime.now()
    .setZone("Europe/London")
    .startOf("day")
    .plus({ days: 1 })

  try {
    const intervals = await fetchEnergyIntervals(tomorrow, tomorrow.plus({ days: 2 }))
    const window = findBestChargingWindow(intervals, hours)

    res.json({ hours, window })
  } catch (error) {
    console.error("Błąd pobierania prognozy ładowania", error)
    res.status(502).json({ error: "Nie udało się pobrać prognozy energetycznej." })
  }
})

app.get("/api/chargers", async (_req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, code, location FROM chargers ORDER BY code"
    )

    res.json({ chargers: result.rows })
  } catch (error) {
    console.error("Błąd pobierania ładowarek:", error)
    res.status(503).json({ error: "Nie udało się pobrać listy ładowarek." })
  }
})

app.listen(port, () => {
  console.log(`Backend działa na http://localhost:${port}`);
});
