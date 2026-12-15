import { useEffect, useState } from "react";

type Slot = {
  startsAt: string;
  endsAt: string;
};

const clock = new Intl.DateTimeFormat("pl-PL", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const zone = clock.resolvedOptions().timeZone;

function localDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function ChargerSchedule({
  chargerId,
  reservationsVersion,
}: {
  chargerId: string;
  reservationsVersion: number;
}) {
  const [date, setDate] = useState(() => localDate(new Date()));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!chargerId || !date) return;

    const controller = new AbortController();

    async function loadSchedule() {
      setStatus("loading");

      try {
        const query = new URLSearchParams({ date, zone });
        const response = await fetch(
          `/api/chargers/${chargerId}/schedule?${query}`,
          {
            signal: controller.signal,
          },
        );
        if (!response.ok) throw new Error();

        const data = await response.json();
        if (controller.signal.aborted) return;
        setSlots(data.slots);
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }

    void loadSchedule();
    return () => controller.abort();
  }, [chargerId, date, refresh, reservationsVersion]);

  if (!chargerId) return null;

  return (
    <section>
      <h3>Grafik wybranej ładowarki</h3>
      <div className="schedule-controls">
        <label>
          Dzień
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>

        <button
          type="button"
          className="refresh-schedule"
          aria-label="Odśwież grafik"
          title="Odśwież grafik"
          disabled={!date || status === "loading"}
          onClick={() => setRefresh((value) => value + 1)}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 7v5h-5M4 17v-5h5" />
            <path d="M5.2 8a7.5 7.5 0 0 1 12.4-2L20 9M4 15l2.4 3A7.5 7.5 0 0 0 18.8 16" />
          </svg>
        </button>
      </div>
      {date && (
        <div aria-live="polite">
          {status === "loading" && <p>Ładowanie grafiku…</p>}
          {status === "error" && (
            <p>Nie udało się pobrać grafiku. Spróbuj odświeżyć.</p>
          )}
          {status === "ready" && slots.length === 0 && (
            <p>Brak rezerwacji w tym dniu.</p>
          )}
          {status === "ready" && slots.length > 0 && (
            <>
              <p>Zajęte godziny ({zone})</p>
              <ul>
                {slots.map((slot) => {
                  const start = new Date(slot.startsAt);
                  const end = new Date(slot.endsAt);
                  const from =
                    localDate(start) < date ? "00:00" : clock.format(start);
                  const to =
                    localDate(end) > date ? "24:00" : clock.format(end);

                  return (
                    <li key={slot.startsAt}>
                      {from}–{to}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
