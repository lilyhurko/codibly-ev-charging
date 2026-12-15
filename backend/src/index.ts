import express from "express";
import { DateTime } from "luxon"
import { pool } from "./db"
import {
  calculateCleanEnergyPercent,
  findBestChargingWindow,
  summarizeDay,
  type EnergyInterval,
} from "./energy"
import cookieParser from "cookie-parser"
import { randomUUID } from "node:crypto"
const app = express();
app.use(express.json())
app.use(cookieParser())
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

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function readOwnerId(cookie: unknown): string | null {
  return typeof cookie === "string" && uuidV4.test(cookie) ? cookie : null
}

app.post("/api/reservations", async (req, res) => {
  const { chargerId, startsAt, hours } = req.body ?? {}

  if (!Number.isSafeInteger(chargerId) || chargerId < 1 || chargerId > 2147483647) {
    return res.status(400).json({ error: "Podaj poprawny identyfikator ładowarki." })
  }

  if (!Number.isInteger(hours) || hours < 1 || hours > 6) {
    return res.status(400).json({ error: "Wybierz od 1 do 6 pełnych godzin." })
  }

  if (typeof startsAt !== "string" || !/(Z|[+-]\d{2}:\d{2})$/i.test(startsAt)) {
    return res.status(400).json({ error: "Podaj datę i godzinę ze strefą czasową." })
  }

  const start = DateTime.fromISO(startsAt, { setZone: true })

  if (!start.isValid || start.toMillis() <= Date.now()) {
    return res.status(400).json({ error: "Wybierz poprawny termin w przyszłości." })
  }

const ownerId = readOwnerId(req.cookies.reservationOwner) ?? randomUUID()
  const end = start.plus({ hours })

  try {
    const result = await pool.query(
      `INSERT INTO reservations (charger_id, owner_id, starts_at, ends_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id, charger_id AS "chargerId",
                 starts_at AS "startsAt", ends_at AS "endsAt"`,
      [chargerId, ownerId, start.toUTC().toISO(), end.toUTC().toISO()],
    )

    res.cookie("reservationOwner", ownerId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api",
      maxAge: 90 * 24 * 60 * 60 * 1000,
    })

    return res.status(201).json({ reservation: result.rows[0] })
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined

    if (code === "23P01") {
      return res.status(409).json({ error: "Ta ładowarka jest już zajęta w wybranym terminie." })
    }

    if (code === "23503") {
      return res.status(404).json({ error: "Nie znaleziono wybranej ładowarki." })
    }

    console.error("Błąd tworzenia rezerwacji:", code)
    return res.status(500).json({ error: "Nie udało się utworzyć rezerwacji." })
  }
})

app.get("/api/reservations", async (req, res) => {
  res.set("Cache-Control", "private, no-store")

  const ownerId = readOwnerId(req.cookies.reservationOwner)
  if (!ownerId) return res.json({ reservations: [] })

  try {
    const result = await pool.query(
      `SELECT r.id, r.charger_id AS "chargerId",
              c.code AS "chargerCode", c.location,
              r.starts_at AS "startsAt", r.ends_at AS "endsAt"
       FROM reservations r
       JOIN chargers c ON c.id = r.charger_id
       WHERE r.owner_id = $1
       ORDER BY r.starts_at, r.id`,
      [ownerId],
    )

    return res.json({ reservations: result.rows })
  } catch (error) {
    console.error("Błąd pobierania rezerwacji:", error)
    return res.status(500).json({ error: "Nie udało się pobrać rezerwacji." })
  }
})

app.delete("/api/reservations/:id", async (req, res) => {
  const id = Number(req.params.id)

  if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    return res.status(400).json({ error: "Niepoprawny identyfikator rezerwacji." })
  }

  const ownerId = readOwnerId(req.cookies.reservationOwner)
  if (!ownerId) {
    return res.status(404).json({ error: "Nie znaleziono rezerwacji." })
  }

  try {
    const result = await pool.query(
      `DELETE FROM reservations
       WHERE id = $1 AND owner_id = $2`,
      [id, ownerId],
    )

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Nie znaleziono rezerwacji." })
    }

    return res.status(204).end()
  } catch (error) {
    console.error("Błąd anulowania rezerwacji:", error)
    return res.status(500).json({ error: "Nie udało się anulować rezerwacji." })
  }
})

app.get("/api/chargers/:id/schedule", async (req, res) => {
  const chargerId = Number(req.params.id);
  const { date, zone = "Europe/London" } = req.query;

  if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(chargerId) ||
      chargerId < 1 || chargerId > 2147483647) {
    return res.status(400).json({ error: "Niepoprawny identyfikator ładowarki." });
  }

  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      typeof zone !== "string") {
    return res.status(400).json({ error: "Podaj datę w formacie RRRR-MM-DD i strefę czasową." });
  }

  const start = DateTime.fromISO(date, { zone }).startOf("day");
  if (!start.isValid) {
    return res.status(400).json({ error: "Niepoprawna data lub strefa czasowa." });
  }
  const end = start.plus({ days: 1 });

  try {
    const charger = await pool.query(
      "SELECT id, code FROM chargers WHERE id = $1",
      [chargerId],
    );

    if (charger.rowCount === 0) {
      return res.status(404).json({ error: "Nie znaleziono ładowarki." });
    }

    const result = await pool.query(
      `SELECT starts_at AS "startsAt", ends_at AS "endsAt"
       FROM reservations
       WHERE charger_id = $1
         AND starts_at < $3
         AND ends_at > $2
       ORDER BY starts_at`,
      [chargerId, start.toUTC().toISO(), end.toUTC().toISO()],
    );

    res.set("Cache-Control", "no-store");
    return res.json({ charger: charger.rows[0], date, zone, slots: result.rows });
  } catch {
    return res.status(500).json({ error: "Nie udało się pobrać zajętych terminów." });
  }
});

app.listen(port, () => {
  console.log(`Backend działa na http://localhost:${port}`);
});
