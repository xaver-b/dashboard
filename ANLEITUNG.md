# Anleitung: Dashboard einrichten (Schritt für Schritt)

Der Code ist fertig. Ein paar Dinge kann nur **du** erledigen, weil sie deine Konten betreffen.
Plane dafür etwa 45 Minuten ein. Arbeite die Schritte der Reihe nach ab und hake sie ab.

> **Wichtig:** Passwörter und Tokens gibst du nur auf den Seiten von Supabase, Apple oder GitHub ein,
> nie im Code und nie in einem Chat. Geheime Schlüssel liegen nur als „Secret“ auf dem Supabase-Server.

## Stand: Was schon erledigt ist

- ✅ Schritt 1, 2, 4, 7 und 8 hat Claude erledigt: Supabase-Projekt `dashboard` (Ref `byfpgweisrjnhxixupkk`),
  Datenbank mit Row Level Security, Server-Funktionen `caldav` und `summary`, App online unter
  **https://xaver-b.github.io/dashboard/**
- ⬜ **Du musst noch:** Schritt 3 (Login anlegen, Registrierung sperren), Schritt 6 (Secrets),
  danach Schritt 9 bis 11. Überall, wo `DEINE_REF` steht, setzt du `byfpgweisrjnhxixupkk` ein.

---

## Schritt 1: Supabase-Projekt anlegen (5 Min.)

1. Geh auf **https://supabase.com** → **Start your project** → mit GitHub anmelden.
2. **New project** klicken.
   - Name: `dashboard`
   - Database Password: auf **Generate a password** klicken und das Passwort in deinem Passwort-Manager speichern
     (du brauchst es fast nie, aber verlier es nicht).
   - Region: **Central EU (Frankfurt)**
   - Plan: **Free**
3. **Create new project**, dann 1–2 Minuten warten, bis das Projekt fertig ist.

## Schritt 2: Datenbank anlegen (3 Min.)

1. Links im Menü **SQL Editor** öffnen → **New query**.
2. Die Datei `supabase/migrations/001_schema.sql` aus diesem Projekt öffnen, **alles** kopieren und einfügen.
3. Unten rechts **Run** klicken.
4. Unten sollten 8 Zeilen erscheinen (`docs`, `todos`, …), jeweils mit `rowsecurity = true`.
   Das heißt: Row Level Security ist an, nur du kommst an deine Daten.

## Schritt 3: Deinen Login anlegen und Registrierung sperren (3 Min.)

1. Links **Authentication** → **Users** → **Add user** → **Create new user**.
   - E-Mail und ein **neues, starkes Passwort** eingeben (das ist dein Dashboard-Login).
   - Haken bei **Auto Confirm User** setzen → **Create user**.
2. Klick auf den neuen Nutzer und kopier die **User UID** (sieht aus wie `1b2c3d4e-…`). Du brauchst sie in Schritt 6.
3. **Authentication** → **Sign In / Providers** (bei manchen Versionen: **Providers** → **Email**):
   **Allow new users to sign up** **ausschalten** → **Save**.
   Jetzt kann sich niemand außer dir ein Konto anlegen.

## Schritt 4: Supabase-Adresse in die App eintragen (2 Min.)

1. **Project Settings** (Zahnrad unten links) → **Data API**: die **Project URL** kopieren
   (z. B. `https://abcdefghijkl.supabase.co`).
2. **Project Settings** → **API Keys**: den **Publishable key** (`sb_publishable_…`) kopieren.
   Falls es den nicht gibt: unter „Legacy API Keys“ den **anon public** Key nehmen.
3. Die Datei `src/config.js` öffnen und beide Werte eintragen:
   ```js
   export const SUPABASE_URL = 'https://abcdefghijkl.supabase.co';
   export const SUPABASE_KEY = 'sb_publishable_…';
   ```
   Diese beiden Werte sind öffentlich und dürfen ins Repo, geschützt wird alles durch Login und Row Level Security.
   (Lässt du die Datei leer, fragt die App beim ersten Start nach den Werten, dann aber auf jedem Gerät einzeln.)

## Schritt 5: entfällt

Das Dashboard hat einen eigenen Kalender. Ein Passwort von Apple brauchst du nicht mehr.

## Schritt 6: Secrets in Supabase setzen (5 Min.)

1. Zuerst einen zufälligen **Widget-Token** erzeugen. Öffne PowerShell und führ aus:
   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ($b | ForEach-Object { $_.ToString('x2') }) -join ''
   ```
   Das Ergebnis (64 Zeichen) in deinem Passwort-Manager speichern.
2. In Supabase: **Edge Functions** → **Secrets** (oder **Project Settings → Edge Functions**) → **Add new secret**.
   Leg diese Einträge an:

   | Name | Wert |
   |---|---|
   | `WIDGET_TOKEN` | der Token aus 6.1 |
   | `OWNER_USER_ID` | die User UID aus Schritt 3 |
   | `OWNER_EMAIL` | deine Dashboard-Login-E-Mail (zusätzliche Sicherung) |
   | `TIMEZONE` | `Europe/Berlin` (optional, das ist der Standard) |

3. **Save**.

## Schritt 7: Server-Funktionen hochladen (10 Min.)

Du brauchst Node.js (ist auf deinem PC schon installiert).

1. Öffne PowerShell **im Projektordner** (im Explorer in den Ordner gehen, oben in die Adressleiste `powershell` tippen, Enter).
2. Bei Supabase anmelden (öffnet den Browser, dort bestätigen):
   ```powershell
   npx supabase login
   ```
3. Deine **Project Ref** findest du in der Project URL: bei `https://abcdefghijkl.supabase.co` ist sie `abcdefghijkl`.
   Dann beide Funktionen hochladen (`DEINE_REF` ersetzen):
   ```powershell
   npx supabase functions deploy ical --project-ref DEINE_REF --use-api
   ```
   ```powershell
   npx supabase functions deploy summary --project-ref DEINE_REF --use-api --no-verify-jwt
   ```
   `--use-api` heißt: Du brauchst kein Docker. `--no-verify-jwt` ist nur beim Widget-Endpunkt richtig, denn der prüft selbst den geheimen Token.
4. **Test des Widget-Endpunkts** (Token und Ref einsetzen):
   ```powershell
   Invoke-RestMethod "https://DEINE_REF.supabase.co/functions/v1/summary?token=DEIN_WIDGET_TOKEN" | ConvertTo-Json -Depth 6
   ```
   Es sollte JSON mit `generatedAt`, `events`, `todos`, `nextExam`, `grades` und `habits` kommen.
   Ist `calendarError` gesetzt, konnte der Server den Kalender nicht lesen.

## Schritt 8: Auf GitHub Pages veröffentlichen (10 Min.)

1. Auf **https://github.com/new** ein neues Repository anlegen:
   - Name: **`dashboard`** (genau so, dann läuft die App unter `https://xaver-b.github.io/dashboard/`)
   - **Public** (GitHub Pages ist in der kostenlosen Version nur für öffentliche Repos; im Code stehen keine Geheimnisse)
   - **ohne** README, .gitignore oder Lizenz → **Create repository**
2. In PowerShell im Projektordner:
   ```powershell
   git init -b main
   ```
   ```powershell
   git add .
   ```
   ```powershell
   git commit -m "Dashboard"
   ```
   ```powershell
   git remote add origin https://github.com/xaver-b/dashboard.git
   ```
   ```powershell
   git push -u origin main
   ```
   Beim ersten Push öffnet sich ein Fenster für den GitHub-Login, einfach anmelden.
3. Im Repo auf GitHub: **Settings** → **Pages** → bei **Source** „**GitHub Actions**“ wählen.
4. **Actions**-Tab öffnen: Der Lauf „Deploy“ dauert ca. 1 Minute. Danach ist die App online unter
   **https://xaver-b.github.io/dashboard/**

Ab jetzt gilt: Jede Änderung, die du pushst, wird automatisch veröffentlicht.

> Warum genau dieser Name? Weil das Dashboard dann auf derselben Adresse (`xaver-b.github.io`) liegt wie deine alten Apps.
> So kann es am PC im Browser deine alten Daten automatisch finden (Schritt 10).

## Schritt 9: Installieren

**iPhone**
1. `https://xaver-b.github.io/dashboard/` in **Safari** öffnen (nicht in WhatsApp oder Instagram).
2. Unten **Teilen** (□↑) → **Zum Home-Bildschirm** → **Hinzufügen**.
3. Die App über das neue Symbol öffnen und anmelden.

**Windows**
1. Die Adresse in **Edge** (oder Chrome) öffnen.
2. Rechts in der Adressleiste auf das App-Symbol klicken, oder Menü **⋯** → **Apps** → **Diese Website als App installieren**.
3. Anmelden. Die App liegt jetzt im Startmenü und kann an die Taskleiste geheftet werden.

## Schritt 10: Alte Daten übernehmen

Die alten Apps werden dabei **nur gelesen**, nie verändert.

**Am einfachsten am PC (Edge):** Hast du die alten Apps auch im Browser am PC benutzt, findet das Dashboard die Daten
selbst. Öffne **Abinoten** bzw. **Finanzen** und klick auf **„Jetzt übernehmen“**
(oder unter **Einstellungen → Alte Daten übernehmen**).

**Vom iPhone** (dort hat jede installierte App ihren eigenen Speicher, deshalb geht es nur über Kopieren):
- **Abi-Rechner:** alte App öffnen → Tab **„Fächer“** → ganz unten **„Daten kopieren“** →
  im Dashboard **Abinoten** öffnen → in das Feld einfügen → **Übernehmen**.
- **FINANZEN:** alte App öffnen → **„Mehr“** → **„Backup exportieren“** → **In Dateien sichern** →
  im Dashboard **Finanzen** → **Mehr** → **Backup importieren** (oder **Einstellungen → Backup-Datei wählen**) → Datei auswählen.

Danach öffnest du einmal **Abinoten**, damit der Schnitt für Startseite und Widget berechnet wird.

## Schritt 11: Widgets

### iPhone-Widget (Claude-App)
Der Endpunkt ist fertig:
```
https://DEINE_REF.supabase.co/functions/v1/summary?token=DEIN_WIDGET_TOKEN
```
Er liefert nur lesbares JSON (Termine der nächsten 7 Tage, offene To-dos, nächste Klausur, Abi-Schnitt, Habits von heute, Kontostand).
Diese Adresse gibst du später beim Bau des Claude-Widgets an. Behandle sie wie ein Passwort: Wer sie kennt, sieht diese Zusammenfassung.
Neuen Token gewünscht? Einfach `WIDGET_TOKEN` in Supabase ändern, dann funktioniert der alte nicht mehr.

### Windows-11-Widget (Widgets-Board, Win + W)
**Eingebaut ist es:** Manifest-Eintrag, Adaptive-Card-Vorlage (`public/widgets/heute-template.json`) und Service-Worker-Code
nach der Microsoft-Dokumentation. Es zeigt Termine, To-dos, nächste Klausur, Habits und Abi-Schnitt.

**Der Haken (ehrlich):** Microsoft zeigt PWA-Widgets im Widgets-Board nur in zwei Fällen an:
1. **Zum Testen:** Windows-Einstellungen → **System → Für Entwickler → Entwicklermodus** einschalten und die
   **Windows App SDK Runtime** (Version 1.2 oder neuer) von Microsoft installieren. Dann die App in Edge installieren
   und im Widgets-Board (Win + W) über **+** das Widget „Dashboard – Heute“ hinzufügen.
2. **Dauerhaft ohne Entwicklermodus:** Die App mit **PWABuilder** (pwabuilder.com) als Windows-App verpacken und über den
   Microsoft Store installieren. Dafür braucht man ein Entwicklerkonto (einmalig ca. 19 $), das ist nicht kostenlos.

Damit das Widget aktuelle Daten vom Server holt (statt nur den Stand vom letzten Öffnen der App):
im Dashboard **Einstellungen → Widgets** den Widget-Token eintragen (nur auf diesem PC gespeichert).
Ich konnte das Widget nicht selbst im Widgets-Board testen. Wenn Variante 1 bei dir nicht klappt, sag Bescheid.

## Schritt 12: Sprechen – Mikrofon in der App und „Hey Siri, Dashboard“

### In der App
Oben rechts ist der Knopf **🎙️ Sag was** (am PC auch die Taste **/**). Beispiele:

| Du sagst | Das passiert |
|---|---|
| „Mathe Hausaufgabe Seite 42 bis morgen“ | Hausaufgabe in Mathematik, fällig morgen |
| „Bio Ex am Dienstag“ | Ex in Biologie (erscheint bei Klausuren und auf der Startseite) |
| „Schulaufgabe Deutsch 20.1. über Faust“ | Schulaufgabe mit Datum und Thema |
| „Termin Freitag um 15 Uhr Zahnarzt“ | Termin in deinem Kalender |
| „Notiz: Geschenkidee für Lisa“ | neue Notiz |
| „Müll rausbringen“ | normales To-do |
| „Was steht heute an?“ / „Was hab ich morgen?“ / „Welche Klausuren kommen?“ | Antwort, wird vorgelesen |

Am iPhone kann es sein, dass das App-Mikrofon nicht geht. Dann tippst du ins Feld und nutzt das 🎙️ der Tastatur.

### Siri-Kurzbefehl (einmal einrichten, ca. 5 Min.)
1. **Neuen Schlüssel erzeugen** (wie in Schritt 6.1, mit dem PowerShell-Befehl) und in Supabase als Secret anlegen:
   Name **`VOICE_TOKEN`**, Wert = der neue Schlüssel. **Nicht** denselben wie `WIDGET_TOKEN` nehmen: Dieser darf schreiben.
   Optional: Secret `VOICE_CALENDAR` = Name des Kalenders für neue Termine (sonst der erste).
2. Am iPhone die App **Kurzbefehle** öffnen → **+** (neuer Kurzbefehl) → oben auf den Namen tippen → **Dashboard** nennen.
3. **Aktion hinzufügen** → suchen: **Text diktieren**. (Optional: auf den Pfeil tippen → „Zuhören beenden: Nach Pause“.)
4. **Aktion hinzufügen** → **Inhalte von URL abrufen**:
   - URL: `https://byfpgweisrjnhxixupkk.supabase.co/functions/v1/voice?format=text`
   - Auf den Pfeil **›** tippen → **Methode: POST**
   - **Header** → „Neuer Header“: Schlüssel `Authorization`, Text `Bearer ` + dein VOICE_TOKEN (mit Leerzeichen nach Bearer)
   - **Anfragetext: JSON** → „Neues Feld“ → **Text**: Schlüssel `text`, als Wert die Variable **Diktierter Text** auswählen
5. **Aktion hinzufügen** → **Text sprechen** → als Text **Inhalte der URL** wählen.
6. Fertig. Jetzt: **„Hey Siri, Dashboard“** → Siri hört zu → du sagst z. B. „Mathe Hausaufgabe Seite 42 bis morgen“ → Siri antwortet „Hausaufgabe Mathematik … eingetragen“.

Tipp: Den Kurzbefehl kannst du auch auf den Home-Bildschirm legen, auf die **Aktionstaste** (iPhone 15 Pro und neuer) oder als **Rückseiten-Tippen** (Einstellungen → Bedienungshilfen → Tippen → Auf Rückseite tippen).

---

## Schritt 13: Mitteilungen aufs iPhone

1. Dashboard vom **Home-Bildschirm** öffnen (nicht in Safari). Du brauchst mindestens iOS 16.4.
2. **Einstellungen → Mitteilungen → Einschalten** und dann **Erlauben**.
3. **Test schicken** antippen.

Es kommen: Tagesüberblick um 7 Uhr, Vertretungsplan um 18 Uhr (vor Schultagen), To-dos zur eingestellten Uhrzeit, Training kurz vor Beginn, um 18 Uhr die „tagesschau in 100 Sekunden“ und um 21 Uhr die News vom Tag.
Auf dem Server gehören dazu die Funktion `push` (mit `--no-verify-jwt`) und `supabase/migrations/004_benachrichtigungen.sql`.

## News

Die News kommen von der Tagesschau (nur privat nutzen, nicht veröffentlichen). Auf dem Server gehört dazu die Funktion `news`.
Mobile Daten sparen: **Einstellungen → News und mobile Daten → News nur im WLAN laden**.

## Kalender

Termine und Geburtstage trägst du über das **+** im Kalender ein. Antippen zum Ändern oder Löschen.
Unter **Einstellungen → Kalender** kannst du Ferien, Geburtstage und Formel 1 ein- und ausschalten, fremde Kalender per iCal-Link einfügen (Funktion `ical`) und alles als `.ics`-Datei exportieren.
Farben änderst du unter der Monatsansicht oder in den Einstellungen über **Farben ändern**.
Einmalige Übernahme aus Apple: Kalender öffnen → **Jetzt übernehmen**. Danach die Secrets `ICLOUD_USERNAME` und `ICLOUD_APP_PASSWORD` in Supabase löschen und das app-spezifische Passwort bei Apple widerrufen.

## Buchungen wiederholen

Trag die Ausgabe oder Einnahme ganz normal über das **+** ein und wähle bei **Wiederholen**, wie oft (jede Woche bis jedes Jahr). Ab dann wird sie am richtigen Tag von selbst gebucht, sobald du die App öffnest.
Unter **Wiederholt sich** auf der Übersicht siehst du alles auf einen Blick und kannst es ändern, pausieren oder beenden.

## Fertig-Checkliste

- [ ] App auf iPhone und Windows installiert, Login klappt (Schritt 9)
- [ ] Auf dem PC ein To-do anlegen → am iPhone die App neu öffnen → To-do ist da (oben rechts steht „Synchron“)
- [ ] Neuer Termin am PC → erscheint nach dem Synchronisieren auch am iPhone
- [ ] Alte Noten und Buchungen sind importiert (Schritt 10)
- [ ] Der Widget-Test aus Schritt 7.4 liefert JSON

## Wenn etwas nicht geht

| Problem | Lösung |
|---|---|
| „E-Mail oder Passwort falsch“ | Nutzer in Supabase → Authentication → Users prüfen. Ist er „confirmed“? |
| Oben rechts „Sync-Fehler“ | Draufklicken, die Fehlermeldung lesen. Meist wurde Schritt 2 (SQL) nicht ausgeführt. |
| Kalender per Link: „Failed to send a request to the Edge Function“ | Funktion `ical` nicht hochgeladen (Schritt 7) oder kein Internet. |
| Widget-Endpunkt: „Token ungültig“ | Token in der URL und Secret `WIDGET_TOKEN` vergleichen (mindestens 16 Zeichen). |
| App zeigt alte Version | App ganz schließen und neu öffnen; nach einem Update erscheint unten der Hinweis „Update geladen“. |
| Offline | Alles außer News, Wetter und Kalendern per Link funktioniert offline. Änderungen werden später hochgeladen. |

## Lokal ausprobieren (optional)

```powershell
npm install
```
```powershell
npm run dev
```
Dann `http://localhost:5173/?demo` öffnen: Das ist der Demo-Modus ohne Login und ohne Server, nur auf diesem PC.
