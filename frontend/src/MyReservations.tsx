import { useEffect, useState } from "react";

type Reservation = {
  id: number;
  chargerCode: string;
  location: string;
  startsAt: string;
  endsAt: string;
};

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
          <ul>
            {reservations.map((item) => (
              <li key={item.id}>
                <strong>{item.chargerCode}</strong> — {item.location}
                <br />
                {dateFormat.formatRange(
                  new Date(item.startsAt),
                  new Date(item.endsAt),
                )}{" "}
                <button
                  type="button"
                  disabled={cancelingId !== null}
                  onClick={() => cancelReservation(item.id)}
                >
                  {cancelingId === item.id ? "Anulowanie…" : "Anuluj"}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <p role="status">{message}</p>
    </section>
  );
}
