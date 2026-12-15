# Miks energetyczny Wielkiej Brytanii i rezerwacje ładowarek

Aplikacja pomaga kierowcy samochodu elektrycznego wybrać porę ładowania na podstawie prognozowanego udziału czystej energii. Kierowca może porównać trzy dni, sprawdzić najkorzystniejszy przedział dla ładowania trwającego od 1 do 6 godzin i zarezerwować ładowarkę w wybranym przez siebie terminie.

[Otwórz aplikację](https://codibly-ev-charging.vercel.app/)

## Jak sprawdzić działanie

1. Rozwiń „Udział źródeł energii” przy jednym z dni. Liczba dostępnych przedziałów pokazuje, jaką część doby obejmuje średnia.
2. W sekcji „Kiedy naładować auto?” wybierz czas ładowania. Wynik zawiera początek, koniec i średni udział czystej energii w rekomendowanym przedziale.
3. Kliknij „Użyj tego terminu”, żeby przenieść początek i czas ładowania do formularza. Sprawdź godzinę w strefie swojej przeglądarki.
4. Wybierz jedną z trzech przykładowych ładowarek w Londynie, Manchesterze lub Bristolu. Sprawdź jej grafik na wybrany dzień i zarezerwuj wolny termin. Formularz pozwala wskazać termin niezależnie od rekomendacji.
5. W sekcji „Moje rezerwacje” kliknij ikonę kalendarza obok wpisu. Pobierz plik `.ics` i otwórz go w swojej aplikacji kalendarza.
6. Aby anulować rezerwację, kliknij ikonę kosza. Grafik i lista rezerwacji odświeżą się po zmianie.

## Uruchomienie lokalne

Projekt zawiera dwie osobne aplikacje. Frontend używa Reacta, TypeScriptu i Vite, a backend korzysta z Expressa, TypeScriptu i sterownika PostgreSQL `pg`. Wersja demonstracyjna działa na Vercel (frontend), Render (API) i Neon (PostgreSQL).

Do uruchomienia potrzebujesz Node.js (projekt uruchamiany na 22.19.0), npm i własnej bazy PostgreSQL z możliwością włączenia rozszerzenia `btree_gist`. Prognoza wymaga dostępu do publicznego Carbon Intensity API.

### 1. Przygotuj bazę

Z katalogu głównego repozytorium utwórz plik `backend/.env` z adresem swojej bazy. Przykład dla lokalnej instancji:

```dotenv
DATABASE_URL="postgresql://user:password@localhost:5432/ev_charging"
```

Dla Neon wstaw pełny adres z panelu połączenia, razem z parametrami SSL. Plik `.env` jest pomijany przez Git.

W edytorze SQL wybranej bazy uruchom kolejno:

1. [001_chargers.sql](backend/db/001_chargers.sql) — tworzy tabelę ładowarek i dodaje trzy przykładowe lokalizacje.
2. [002_reservations.sql](backend/db/002_reservations.sql) — tworzy tabelę rezerwacji i ograniczenia dotyczące czasu oraz kolizji.

### 2. Uruchom backend

W pierwszym terminalu, zaczynając w katalogu głównym repozytorium:

```bash
cd backend
npm ci
npm run dev
```

[Lista ładowarek lokalnego API](http://localhost:3001/api/chargers) powinna zwrócić trzy rekordy. Ten odczyt sprawdza jednocześnie połączenie z PostgreSQL.

### 3. Uruchom frontend

W drugim terminalu, również z katalogu głównego:

```bash
cd frontend
npm ci
npm run dev
```

Otwórz adres podany przez Vite, zwykle [localhost:5173](http://localhost:5173). W trybie lokalnym Vite przekazuje żądania `/api` do backendu na porcie 3001. Na produkcji tę rolę pełni reguła w [vercel.json](frontend/vercel.json).

## Decyzje projektowe

**Obliczanie miksu.** Dane pochodzą z półgodzinnych przedziałów. Dla każdej doby w strefie `Europe/London` aplikacja liczy średni udział poszczególnych źródeł. Zgodnie z treścią zadania do czystej energii zalicza biomasę, energię jądrową, wodną, wiatrową i słoneczną. Przy niepełnym dniu średnia obejmuje dostępne przedziały. Pusty dzień ma wartość `null`, dzięki czemu interfejs odróżnia brak danych od rzeczywistego wyniku 0%. Wyróżnienie najczystszego dnia wymaga co najmniej dwóch pełnych dni do porównania. [Dokumentacja Carbon Intensity API](https://carbon-intensity.github.io/api-definitions/)

**Wybór okna ładowania.** „Dwa kolejne dni” oznaczają jutro i pojutrze według czasu brytyjskiego. Dla ładowania przez 2 godziny algorytm szuka czterech kolejnych półgodzinnych przedziałów z najwyższą średnią. Okno może przechodzić przez północ. Luka w prognozie przerywa ciąg, a przy remisie wygrywa wcześniejszy termin. Gdy brakuje dostatecznie długiego ciągu, API zwraca `window: null`.

**Kolizje rezerwacji.** PostgreSQL sprawdza nakładanie się terminów przy zapisie przez ograniczenie `EXCLUDE USING gist` dla identyfikatora ładowarki i zakresu czasu `[start, end)`. Chroni to również przed równoczesnymi próbami zapisu. Na jednej ładowarce rezerwacje 10:00–12:00 i 12:00–13:00 są dozwolone. Próba zarezerwowania 11:00–13:00 przy zajętym terminie 10:00–12:00 zwraca HTTP 409.

**Własność rezerwacji.** Po pierwszej udanej rezerwacji przeglądarka dostaje losowy identyfikator w ciasteczku `HttpOnly`. Backend używa go przy pobieraniu własnych rezerwacji i anulowaniu. Pozwala to wypróbować aplikację bez zakładania konta. Usunięcie ciasteczka powoduje utratę dostępu do wcześniejszych rezerwacji z tej przeglądarki. Publiczny grafik pokazuje wyłącznie zajęte przedziały wybranej ładowarki.

**Strefy czasowe.** Rekomendacja używa czasu brytyjskiego, a formularz rezerwacji i grafik pokazują strefę przeglądarki. Jej nazwa jest widoczna przy godzinach. Baza zapisuje terminy jako `timestamptz`. Rezerwacja przechodząca przez północ pojawia się w grafiku obu dni, za każdym razem z godzinami przypadającymi na wybrany dzień.

## Testy

Po instalacji zależności wykonaj z katalogu głównego:

```bash
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run build
```

| Zakres | Co sprawdzają testy automatyczne |
| --- | --- |
| Backend — 4 testy | Wybór okna przez północ, przerwanie okna przez lukę, średnią dla niepełnego dnia i rozróżnienie braku danych od 0%. Te przypadki wpływają na wynik pokazywany kierowcy. |
| Frontend — 2 testy | Pierwszy test sprawdza odświeżenie grafiku po zmianie rezerwacji. Drugi sprawdza eksport wydarzenia przechodzącego przez północ: początek i koniec w UTC, identyfikator wydarzenia oraz zapis lokalizacji zawierającej przecinek. |

Ręcznie w Postmanie i przeglądarce sprawdzono również tworzenie, odczyt i anulowanie rezerwacji, zwolnienie terminu po anulowaniu, konflikt na jednej ładowarce, sąsiadujące terminy oraz równoczesne rezerwacje różnych ładowarek. Publiczne wdrożenie sprawdzono przez pełny cykl utworzenia, odczytu i anulowania rezerwacji w tej samej sesji.

## Dodatki

- Przycisk „Użyj tego terminu” przelicza rekomendację na czas lokalny i uzupełnia formularz. Kierowca wybiera ładowarkę i zatwierdza rezerwację.
- Eksport pojedynczej rezerwacji do iCalendar (`.ics`) z kodem ładowarki, lokalizacją i godzinami. Po anulowaniu rezerwacji zaimportowany wpis trzeba usunąć z kalendarza osobno.
- Responsywny układ kart prognozy i formularza rezerwacji.
- Oznaczenie pokrycia prognozy, np. „19 z 48 przedziałów”, oraz porównanie pełnych dni.
- Automatyczne odświeżanie listy i grafiku po utworzeniu lub anulowaniu rezerwacji.
