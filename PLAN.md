# Plan: Persönliches Dashboard

## 1. Was in deinen beiden Apps steckt

### Abi-Rechner (`xaver-b/abi-rechner`)
- Eine einzige `index.html` mit eingebettetem CSS und JS, dazu `sw.js` (Offline-Cache) und `manifest.json`.
- Funktionen: Noten pro Halbjahr (12/1 bis 13/2) mit großen und kleinen Noten, Sport mit Praxis/Theorie,
  Kunst/Musik als Leistungsfach, W-Seminar und Seminararbeit, Abiturprüfungen inkl. Zusatzprüfung,
  **automatische Auswahl der 40 besten zulässigen Halbjahre** (dynamische Programmierung nach GSO Anlage 10),
  Optionsregel, Substitution, Zulassung (§ 44) und Bestehen (§ 54) mit Ampel, Statistik-Blatt
  (Notenverteilung, Top/Flop, Entwicklung), Streichen von Halbjahren.
- **Daten:** `localStorage`, Schlüssel `abiG9.v1`, ein JSON-Objekt
  `{v:1, subs:[…], w:{…}, opt:{…}, zul:{…}, ui:{…}}`. Export über „Daten kopieren“ (JSON in die Zwischenablage).

### Finanzen (`xaver-b/finanzen`)
- Ebenfalls eine einzelne `index.html`, Chart.js vom CDN, Schrift Archivo.
- Funktionen: Bank- und Bargeldkonto mit Startwerten, Buchungen (Ausgabe, Einnahme, Umbuchung, Korrektur)
  mit Kategorien, Monatsübersicht, Liste mit Filtern und Suche, drei Diagramme (Donut, Balken, Verlauf),
  Kontoabgleich, Backup als JSON, CSV-Export.
- **Daten:** `localStorage`, Schlüssel `haushaltsbuch_v1`, JSON `{version:1, setup:{bankStart,bankDate,cashStart,cashDate}, tx:[…]}`.
  Export über „Backup exportieren“ (JSON-Datei).

Wichtig fürs iPhone: Jede installierte Home-Bildschirm-App hat dort ihren **eigenen** Speicher. Das neue Dashboard
kann die alten Daten deshalb nicht einfach selbst lesen. Darum gibt es zwei Import-Wege (siehe 5.).

## 2. Architektur

```
iPhone-PWA ─┐                         ┌─ Postgres-Tabellen (RLS: nur du)
            ├─ HTTPS ─► Supabase ─────┼─ Auth (E-Mail + Passwort, Registrierung aus)
Windows-PWA ┘                         ├─ Edge Function `ical`    ─► fremde Kalender per Link
                                      └─ Edge Function `push`    ─► Mitteilungen aufs iPhone
GitHub Pages hostet nur die statische App (xaver-b.github.io/dashboard/)
```

- **Frontend: Vanilla JavaScript + Vite**, kein großes Framework. Begründung: Deine beiden Apps sind schon
  Vanilla-JS, so kann ich ihre erprobte Logik (vor allem die komplizierte Abi-Berechnung) fast 1:1 übernehmen,
  statt sie neu zu schreiben und neue Fehler einzubauen. Vite bündelt alles, `vite-plugin-pwa` baut den
  Service Worker. Es gibt nichts Neues zu lernen, und die App bleibt klein und schnell auf dem iPhone.
- **Offline zuerst:** Alle Daten liegen zusätzlich lokal im Gerät. Änderungen gehen in eine Warteschlange und
  werden hochgeladen, sobald Internet da ist. Beim Öffnen und beim Zurückwechseln in die App wird abgeglichen.
- **Routing über `#/…`** (Hash), damit GitHub Pages keine 404-Fehler wirft.
- **Login:** E-Mail + Passwort (kein Magic Link, weil der Link auf dem iPhone in Safari statt in der App aufgeht).

## 3. Datenmodell in Supabase

Alle Tabellen haben dieselbe Form, das hält den Sync einfach und robust:

| Spalte | Typ | Bedeutung |
|---|---|---|
| `user_id` | uuid | Besitzer, Standard `auth.uid()` |
| `id` | text | ID des Eintrags (zusammen mit `user_id` der Primärschlüssel) |
| `data` | jsonb | Inhalt |
| `deleted` | boolean | gelöscht (damit das Löschen auch aufs andere Gerät kommt) |
| `updated_at` | timestamptz | wird vom Server bei jeder Änderung gesetzt |

Tabellen: `docs` (große Dokumente: `abi`, `finanzen`, `settings`, `abi_summary`), `todos`, `lessons`
(Stundenplan), `exams` (Klausuren), `notes`, `habits`, `habit_logs`, `journal`.
Row Level Security ist überall an: Lesen und Schreiben nur, wenn `user_id = auth.uid()`.

## 4. Ordnerstruktur

```
index.html              Einstieg
vite.config.js          Build + PWA
public/                 Icons, Manifest
src/
  main.js, styles/
  lib/                  supabase, sync (store), Datum, Markdown, UI-Helfer
  modules/              home, calendar, finanzen, abi, todos, schedule, study, notes, habits, fitness, zukunft, news, settings
  sw.js                 Service Worker (Offline + Mitteilungen)
supabase/
  migrations/           001 bis 005 (Schema, Zeitpläne, Mitteilungen, Verschlüsselung)
  functions/ical/       Kalender per Link holen
  functions/push/       Mitteilungen
  functions/news/       Nachrichten
  functions/vertretung/ Vertretungsplan aus dem Schülerportal
  functions/_shared/    gemeinsamer Code (Kalender, Mitteilungen)
.github/workflows/deploy.yml   automatisches Deployment auf GitHub Pages
ANLEITUNG.md            Schritt für Schritt, was du selbst tun musst
```

## 5. Import deiner alten Daten (die alten Apps bleiben unangetastet)
1. **Automatisch:** Läuft das Dashboard unter `xaver-b.github.io/dashboard/`, hat es dieselbe Herkunft wie deine
   alten Apps. Im Browser (z. B. Edge am PC) sieht es deren `localStorage` und bietet den Import an.
2. **Manuell (iPhone):** Abi-Rechner → Tab „Fächer“ → „Daten kopieren“ → im Dashboard einfügen.
   Finanzen → „Mehr“ → „Backup exportieren“ → Datei im Dashboard auswählen.

## 6. Reihenfolge
1. Grundgerüst, PWA, Login, Sync
2. Supabase-Schema und Edge Functions
3. Kalender
4. Finanzen und Abinoten mit Import
5. To-dos, Stundenplan und Klausuren, Notizen, Habits und Tagebuch, Startseite mit Wetter
6. Mitteilungen und Verschlüsselung
7. Anleitung
