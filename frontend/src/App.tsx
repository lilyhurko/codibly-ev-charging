import { useEffect, useState } from "react";
import ChargingWindow from "./ChargingWindow";
import ReservationForm from "./ReservationForm";
import MyReservations from "./MyReservations";

type EnergyDay = {
  date: string;
  intervalCount: number;
  expectedIntervalCount: number;
  cleanEnergyPercent: number | null;
  averageMix: { fuel: string; perc: number }[];
};

const percentFormat = new Intl.NumberFormat("pl-PL", {
  maximumFractionDigits: 1,
});
const fuelLabels: Record<string, string> = {
  biomass: "Biomasa",
  coal: "Węgiel",
  gas: "Gaz",
  hydro: "Energia wodna",
  imports: "Import",
  nuclear: "Energia jądrowa",
  other: "Pozostałe",
  solar: "Energia słoneczna",
  wind: "Wiatr",
};

export default function App() {
  const [days, setDays] = useState<EnergyDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reservationsVersion, setReservationsVersion] = useState(0);

  const [startsAt, setStartsAt] = useState("");
  const [hours, setHours] = useState(1);

  function applyRecommendedTime(from: string, duration: number) {
    const start = new Date(from);
    const local = new Date(start.getTime() - start.getTimezoneOffset() * 60_000);
    setStartsAt(local.toISOString().slice(0, 16));
    setHours(duration);
    document.getElementById("reservation-heading")?.focus();
  }

  function refreshReservations() {
    setReservationsVersion((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();

    async function loadDays() {
      try {
        const response = await fetch("/api/energy/daily", {
          signal: controller.signal,
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();
        setDays(data.days);
      } catch {
        if (!controller.signal.aborted) {
          setError("Nie udało się pobrać prognozy energetycznej.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadDays();
    return () => controller.abort();
  }, []);

  const completeDays = days.filter(
    (day) =>
      day.intervalCount === day.expectedIntervalCount &&
      day.cleanEnergyPercent !== null,
  );

  const highestCompletePercent =
    completeDays.length > 1
      ? Math.max(...completeDays.map((day) => day.cleanEnergyPercent ?? 0))
      : null;

  return (
    <main>
      <h1>Miks energetyczny Wielkiej Brytanii</h1>
      {loading && <p>Ładowanie prognozy…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="energy-grid">
        {days.map((day) => (
          <section key={day.date}>
            <h2>
              <time dateTime={day.date}>{day.date}</time>
            </h2>

            {highestCompletePercent !== null &&
              day.intervalCount === day.expectedIntervalCount &&
              day.cleanEnergyPercent === highestCompletePercent && (
                <p>
                  <strong>Najczystszy dzień z pełnymi danymi</strong>
                </p>
              )}

            {day.cleanEnergyPercent === null ? (
              <p>Brak danych</p>
            ) : (
              <>
                <p>
                  Udział czystej energii:{" "}
                  <strong>
                    {percentFormat.format(day.cleanEnergyPercent)}%
                  </strong>
                </p>
                <p>
                  {day.intervalCount === day.expectedIntervalCount
                    ? "Pełne dane"
                    : "Dane częściowe"}
                  {" · "}
                  {day.intervalCount} z {day.expectedIntervalCount} przedziałów
                </p>
              </>
            )}
            {day.averageMix.length > 0 && (
              <details>
                <summary>Udział źródeł energii</summary>
                <ul>
                  {[...day.averageMix]
                    .sort((a, b) => b.perc - a.perc)
                    .map(({ fuel, perc }) => (
                      <li key={fuel}>
                        {fuelLabels[fuel] ?? fuel}:{" "}
                        <strong>{percentFormat.format(perc)}%</strong>
                      </li>
                    ))}
                </ul>
              </details>
            )}
          </section>
        ))}
      </div>
      <ChargingWindow onUse={applyRecommendedTime} />
      <ReservationForm
        startsAt={startsAt} setStartsAt={setStartsAt}
        hours={hours} setHours={setHours}
        onCreated={refreshReservations}
        reservationsVersion={reservationsVersion}
      />
      <MyReservations
        onCanceled={refreshReservations}
        reservationsVersion={reservationsVersion}
      />
    </main>
  );
}
