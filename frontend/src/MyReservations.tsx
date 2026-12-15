import { useEffect, useState } from "react";

import { reservationCalendar, type CalendarReservation as Reservation } from "./calendar";

const dateFormat = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "short",
  timeStyle: "short",
});

export default function MyReservations({
  onCanceled,
  reservationsVersion,
}: {
  onCanceled: () => void;
  reservationsVersion: number;
}) {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [cancelingId, setCancelingId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadReservations() {
      setLoadError("");
      try {
        const response = await fetch("/api/reservations", {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();

        const data = await response.json();
        setReservations(data.reservations);
      } catch {
        if (!controller.signal.aborted) {
          setLoadError("Nie udało się pobrać Twoich rezerwacji.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadReservations();
    return () => controller.abort();
  }, [reservationsVersion]);

  async function cancelReservation(id: number) {
    setCancelingId(id);
    setMessage("");

    try {
      const response = await fetch(`/api/reservations/${id}`, {
        method: "DELETE",
      });

      if (!response.ok && response.status !== 404) throw new Error();

      setReservations((current) => current.filter((item) => item.id !== id));
      onCanceled();
      setMessage(
        response.status === 404
          ? "Tej rezerwacji nie ma już na Twojej liście."
          : "Rezerwacja została anulowana.",
      );
    } catch {
      setMessage(
        "Nie udało się potwierdzić anulowania. Odśwież listę i sprawdź termin.",
      );
    } finally {
      setCancelingId(null);
    }
  }

  return (
    <section>
      <h2>Moje rezerwacje</h2>

      {loading && <p>Ładowanie rezerwacji…</p>}
      {loadError && <p role="alert">{loadError}</p>}
      {!loading && !loadError && reservations.length === 0 && (
        <p>Nie masz jeszcze rezerwacji.</p>
      )}

      {reservations.length > 0 && (
        <>
          <p>Godziny w strefie {dateFormat.resolvedOptions().timeZone}</p>
          <ul className="reservation-list">
            {reservations.map((item) => {
              const term = dateFormat.formatRange(
                new Date(item.startsAt),
                new Date(item.endsAt),
              );

              return (
                <li key={item.id} className="reservation-row">
                  <div>
                    <strong>{item.chargerCode}</strong> — {item.location}
                    <div className="reservation-time">{term}</div>
                  </div>

                  <a
                    className="calendar-export"
                    href={`data:text/calendar;charset=utf-8,${encodeURIComponent(reservationCalendar(item))}`}
                    download={`rezerwacja-${item.chargerCode}-${item.id}.ics`}
                    title="Dodaj do kalendarza (.ics)"
                    aria-label={`Dodaj rezerwację ${item.chargerCode}, ${term} do kalendarza`}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="5" width="18" height="16" rx="3" />
                      <path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5" />
                    </svg>
                  </a>

                  <button
                    type="button"
                    className="cancel-reservation"
                    aria-label={`Anuluj rezerwację ${item.chargerCode}, ${term}`}
                    title="Anuluj rezerwację"
                    disabled={cancelingId !== null}
                    onClick={() => cancelReservation(item.id)}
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
                      <path d="M3 6h18M9 6V4h6v2M6 6l1 14h10l1-14M10 10v6m4-6v6" />
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p role="status">{message}</p>
    </section>
  );
}
