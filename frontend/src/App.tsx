import { useEffect, useState } from "react"

type EnergyDay = {
  date: string
  intervalCount: number
  expectedIntervalCount: number
  cleanEnergyPercent: number | null
}

const percentFormat = new Intl.NumberFormat("pl-PL", {
  maximumFractionDigits: 1,
})

export default function App() {
  const [days, setDays] = useState<EnergyDay[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    const controller = new AbortController()

    async function loadDays() {
      try {
        const response = await fetch("/api/energy/daily", {
          signal: controller.signal,
        })

        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const data = await response.json()
        setDays(data.days)
      } catch {
        if (!controller.signal.aborted) {
          setError("Nie udało się pobrać prognozy energetycznej.")
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadDays()
    return () => controller.abort()
  }, [])

  return (
    <main>
      <h1>Miks energetyczny Wielkiej Brytanii</h1>
      {loading && <p>Ładowanie prognozy…</p>}
      {error && <p role="alert">{error}</p>}

      {days.map((day) => (
        <section key={day.date}>
          <h2><time dateTime={day.date}>{day.date}</time></h2>

          {day.cleanEnergyPercent === null ? (
            <p>Brak danych</p>
          ) : (
            <>
              <p>
                Udział czystej energii:{" "}
                <strong>{percentFormat.format(day.cleanEnergyPercent)}%</strong>
              </p>
              <p>
                {day.intervalCount === day.expectedIntervalCount
                  ? "Pełne dane"
                  : "Dane częściowe"}
                {" · "}{day.intervalCount} z {day.expectedIntervalCount} przedziałów
              </p>
            </>
          )}
        </section>
      ))}
    </main>
  )
}