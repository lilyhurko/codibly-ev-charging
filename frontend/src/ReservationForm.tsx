import { useEffect, useState, type FormEvent } from "react";
import ChargerSchedule from "./ChargerSchedule";

type Charger = {
  id: number;
  code: string;
  location: string;
};

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export default function ReservationForm({
  startsAt, setStartsAt, hours, setHours,
  onCreated,
  reservationsVersion,
}: {
  startsAt: string;
  setStartsAt: (value: string) => void;
  hours: number;
  setHours: (value: number) => void;
  onCreated: () => void;
  reservationsVersion: number;
}) {
  const [chargers, setChargers] = useState<Charger[]>([]);
  const [chargerId, setChargerId] = useState("");
  const [loadingChargers, setLoadingChargers] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadChargers() {
      try {
        const response = await fetch("/api/chargers", {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();

        const data = await response.json();
        setChargers(data.chargers);
      } catch {
        if (!controller.signal.aborted) {
          setMessage("Nie udało się pobrać listy ładowarek.");
        }
      } finally {
        if (!controller.signal.aborted) setLoadingChargers(false);
      }
    }

    void loadChargers();
    return () => controller.abort();
  }, []);

  async function reserve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = new Date(startsAt);

    if (!Number.isFinite(start.getTime()) || start.getTime() <= Date.now()) {
      setMessage("Wybierz termin w przyszłości.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chargerId: Number(chargerId),
          startsAt: start.toISOString(),
          hours,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        setMessage(data.error ?? "Nie udało się utworzyć rezerwacji.");
        return;
      }

      const charger = chargers.find((item) => item.id === Number(chargerId));
      setMessage(
        `Zarezerwowano ${charger?.code} na ${start.toLocaleString("pl-PL")} (${timeZone}), czas ładowania: ${hours} h.`,
      );
      setStartsAt("");
      onCreated();
    } catch {
      setMessage("Nie udało się potwierdzić rezerwacji. Sprawdź połączenie.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <h2 id="reservation-heading" tabIndex={-1}>Zarezerwuj ładowarkę</h2>

      <form onSubmit={reserve}>
        <fieldset disabled={saving || loadingChargers || chargers.length === 0}>
          <legend>Termin rezerwacji</legend>

          <label>
            Ładowarka{" "}
            <select
              required
              value={chargerId}
              onChange={(event) => setChargerId(event.target.value)}
            >
              <option value="">
                {loadingChargers ? "Ładowanie…" : "Wybierz ładowarkę"}
              </option>
              {chargers.map((charger) => (
                <option key={charger.id} value={charger.id}>
                  {charger.code} — {charger.location}
                </option>
              ))}
            </select>
          </label>

          <label>
            Początek ({timeZone}){" "}
            <input
              type="datetime-local"
              required
              value={startsAt}
              onChange={(event) => setStartsAt(event.target.value)}
            />
          </label>

          <label>
            Czas ładowania{" "}
            <select
              value={hours}
              onChange={(event) => setHours(Number(event.target.value))}
            >
              {[1, 2, 3, 4, 5, 6].map((value) => (
                <option key={value} value={value}>
                  {value} h
                </option>
              ))}
            </select>
          </label>

          <button type="submit">{saving ? "Rezerwuję…" : "Zarezerwuj"}</button>
        </fieldset>
      </form>

      <p role="status">{message}</p>
      <ChargerSchedule
        chargerId={chargerId}
        reservationsVersion={reservationsVersion}
      />
    </section>
  );
}
