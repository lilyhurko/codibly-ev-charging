import { useState, type FormEvent } from "react"

type ChargingWindowResult = {
  from: string
  to: string
  cleanEnergyPercent: number
}

const ukTime = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "Europe/London",
  dateStyle: "short",
  timeStyle: "short",
})

export default function ChargingWindow({ onUse }: { onUse: (from: string, hours: number) => void }) {
  const [hours, setHours] = useState(2)
  const [result, setResult] = useState<ChargingWindowResult | null>(null)
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(false)

  async function findWindow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setResult(null)
    setMessage("")

    try {
      const response = await fetch(`/api/energy/best-window?hours=${hours}`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      const data = await response.json()
      if (data.window) {
        setResult(data.window)
      } else {
        setMessage("Prognoza nie zawiera ciągłego przedziału o wybranej długości.")
      }
    } catch {
      setMessage("Nie udało się pobrać prognozy. Spróbuj ponownie.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <section>
      <h2>Kiedy naładować auto?</h2>

      <form onSubmit={findWindow}>
        <label>
          Czas ładowania{" "}
          <select
            value={hours}
            disabled={loading}
            onChange={(event) => {
              setHours(Number(event.target.value))
              setResult(null)
              setMessage("")
            }}
          >
            {[1, 2, 3, 4, 5, 6].map((value) => (
              <option key={value} value={value}>{value} h</option>
            ))}
          </select>
        </label>{" "}
        <button type="submit" disabled={loading}>
          {loading ? "Szukam…" : "Znajdź najlepszy termin"}
        </button>
      </form>

      <div aria-live="polite">
        {message && <p>{message}</p>}
        {result && (
          <>
            <p>
              <strong>{ukTime.formatRange(new Date(result.from), new Date(result.to))}</strong>
              {" · czas brytyjski"}
            </p>
            <p>
              Średni udział czystej energii:{" "}
              <strong>{result.cleanEnergyPercent.toLocaleString("pl-PL")}%</strong>
            </p>
            <button type="button" onClick={() => onUse(result.from, hours)}>Użyj tego terminu</button>
          </>
        )}
      </div>
    </section>
  )
}