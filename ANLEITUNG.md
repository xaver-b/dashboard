# Anleitung: Dashboard einrichten (Schritt für Schritt)

Der Code ist fertig. Ein paar Dinge kann nur **du** erledigen, weil sie deine Konten betreffen.
Plane dafür etwa 45 Minuten ein. Arbeite die Schritte der Reihe nach ab und hake sie ab.

> **Wichtig:** Passwörter und Tokens gibst du nur auf den Seiten von Supabase oder GitHub ein,
> nie im Code und nie in einem Chat. Geheime Schlüssel liegen nur als „Secret“ auf dem Supabase-Server.

## Stand: Was schon erledigt ist

- ✅ Alles ist eingerichtet und läuft. Du brauchst die Schritte nur, wenn du das Dashboard noch einmal neu aufsetzt. Bestehend: Supabase-Projekt `dashboard` (Ref `byfpgweisrjnhxixupkk`),
  Datenbank mit Row Level Security, Server-Funktionen `ical`, `push` und `vertretung`, App online unter
  **https://xaver-b.github.io/dashboard/**
- Die Registrierung ist gesperrt, es kann sich also niemand sonst ein Konto anlegen. Überall, wo `DEINE_REF` steht, setzt du `byfpgweisrjnhxixupkk` ein.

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

1. In Supabase: **Edge Functions** → **Secrets** (oder **Project Settings → Edge Functions**) → **Add new secret**.
   Leg diese Einträge an:

   | Name | Wert |
   |---|---|
   | `OWNER_USER_ID` | die User UID aus Schritt 3 |
   | `OWNER_EMAIL` | deine Dashboard-Login-E-Mail (zusätzliche Sicherung) |
   | `INFOPORTAL_EMAIL` | deine Anmelde-E-Mail beim Schülerportal (für den Vertretungsplan) |
   | `INFOPORTAL_PASSWORD` | dein Passwort beim Schülerportal |

   Der Zeitplan für Vertretungsplan und Mitteilungen kommt aus `supabase/migrations/002_vertretung_zeitplan.sql` und
   `004_benachrichtigungen.sql`. Er braucht einen geheimen Token im Supabase-Tresor, die Zeile dafür steht oben in Datei 002.

2. **Save**.

## Schritt 7: Server-Funktionen hochladen (10 Min.)

Du brauchst Node.js (ist auf deinem PC schon installiert).

1. Öffne PowerShell **im Projektordner** (im Explorer in den Ordner gehen, oben in die Adressleiste `powershell` tippen, Enter).
2. Bei Supabase anmelden (öffnet den Browser, dort bestätigen):
   ```powershell
   npx supabase login
   ```
3. Deine **Project Ref** findest du in der Project URL: bei `https://abcdefghijkl.supabase.co` ist sie `abcdefghijkl`.
   Dann die Funktionen hochladen (`DEINE_REF` ersetzen):
   ```powershell
   npx supabase functions deploy ical --project-ref DEINE_REF --use-api
   ```
   Bei `push` und `vertretung` gehört am Ende noch `--no-verify-jwt` dazu, denn sie prüfen selbst, wer sie aufruft.
   `--use-api` heißt: Du brauchst kein Docker.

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

Danach öffnest du einmal **Abinoten**, damit der Schnitt für die Startseite berechnet wird.

## Schritt 11: Verschlüsselung einschalten

Verschlüsselt werden Finanzen, Abi, Journal, Habits, Notizen, Zukunft, eigene Bereiche und der Kalender samt Klausuren. Auf dem Server liegt davon dann nur noch Zeichensalat, lesen kannst du es nur auf deinen Geräten.

1. Einmalig: `supabase/migrations/005_verschluesselung.sql` und danach `007_abi_habits.sql` im SQL Editor ausführen (wie in Schritt 2).
2. Die App auf **allen Geräten** einmal neu öffnen, damit überall die neue Version läuft.
3. **Einstellungen → Verschlüsselung → Einschalten**, ein Passwort mit mindestens 10 Zeichen festlegen (nicht das vom Login).
4. Den **Notfall-Code** aufschreiben. Ohne Passwort und ohne Code kann niemand die Daten zurückholen, wenn kein Gerät mehr entsperrt ist.
5. Auf den anderen Geräten das Passwort einmal eingeben.

Nicht verschlüsselt sind To-dos, Stundenplan, Fitness und Einstellungen. Sichtbar bleibt auch, wie viele Einträge es gibt, wann sie geändert wurden und an welchen Tagen ein Foto unter „Entwicklung“ oder ein Journaleintrag existiert und an welchen Tagen du einen Habit abgehakt hast (aber nicht welchen).
Auf dem Gerät selbst liegen die Daten lesbar, dort schützt sie deine Gerätesperre.

## Schritt 12: Diktieren

Bei **To-dos** (im Feld oben und beim Bearbeiten) und in jeder **Notiz** gibt es ein Mikrofon. Antippen, sprechen, der Text steht im Feld. Noch einmal antippen beendet das Diktat.
Beim ersten Mal fragt das Gerät, ob es das Mikrofon benutzen darf. Geht es am iPhone nicht, nimm das Mikrofon der Tastatur.

---

## Schritt 13: Mitteilungen aufs iPhone

1. Dashboard vom **Home-Bildschirm** öffnen (nicht in Safari). Du brauchst mindestens iOS 16.4.
2. **Einstellungen → Mitteilungen → Einschalten** und dann **Erlauben**.
3. **Test schicken** antippen.

Es kommen: Vertretungsplan um 7 Uhr (für heute) und um 18 Uhr (für morgen), jeweils nur wenn Schule ist, To-dos zur eingestellten Uhrzeit und Training kurz vor Beginn.
Auf dem Server gehören dazu die Funktion `push` (mit `--no-verify-jwt`) und `supabase/migrations/004_benachrichtigungen.sql`.

## Aussehen und Ordnung

- **Themen** (Knopf unten bzw. links unten): Wie System, Hell, Warm, Schwarz mit eigener Farbe, Loft. Loft wechselt mit Sonnenauf- und -untergang zwischen Tag und Abend, oder du legst es fest.
- **Reihenfolge der Bereiche:** am iPhone unter den Symbolen **Ordnen** antippen (oder ein Symbol lange drücken) und die Symbole verschieben.
- **Eigene Bereiche:** Tippe auf **+ Bereich** (am PC und iPad links unter **Ordnen**, am iPhone unter den Symbolen). Gib einen Namen ein, such ein Symbol aus und wähle, was hineinkommt: Textfeld, Liste zum Abhaken, Tabelle oder Links. Mit dem Stift oben rechts änderst du den Bereich später. Alles darin wird verschlüsselt abgeglichen.
- **To-dos wiederholen:** Beim To-do unter **Wiederholen** zum Beispiel „Jede Woche“ wählen. Sobald du es abhakst, kommt das nächste von selbst.
- **Leiste am PC und iPad:** Home steht immer oben, darunter sind Gruppen. Ein Klick auf den Namen klappt eine Gruppe auf oder zu. Unter **Ordnen** benennst du Gruppen um, legst neue an und verschiebst Bereiche.
- **Startseite am iPhone:** oben, was als Nächstes kommt, dann To-dos und Termine von heute, darunter alle Bereiche als Symbole.
- **Widgets (PC und iPad):** auf „Home“ auf **⋯** tippen, dann verschieben, entfernen oder unten rechts zwischen Klein, Mittel und Groß wechseln.

## Training

- **Training starten:** zeigt immer nur eine Übung. Mit − und + trägst du ein, wie viele du wirklich geschafft hast, dann **Satz geschafft**. Die Pause läuft von selbst, mit **−15** und **+15** machst du sie kürzer oder länger.
- **Muskelgruppen:** In den Fitness-Einstellungen stellst du mit Reglern ein, was mehr oder weniger drankommt (Aus, Wenig, Normal, Mehr, Viel). Das Training bleibt gleich lang.
- **Übungen auswählen:** Auch in den Fitness-Einstellungen. Über 250 Übungen mit Suche. Mit **+** ausgewählte Übungen kommen bevorzugt dran und wechseln sich ab. Tippst du auf den Namen, siehst du die Erklärung und kannst sie mit „Nie vorschlagen“ sperren.
- **Ablauf:** Unter der Uhr steht eine Liste mit allen Übungen: ✓ ist geschafft, hervorgehoben ist, wo du gerade bist, und beim Rest steht, in wie vielen Minuten er ungefähr drankommt. Die Zeiten sind geschätzt.
- **Fertig:** Bist du mit allen Übungen durch, ist das Training sofort gespeichert und zählt als Einheit der Woche. Die Punkte zeigen, wie viele Einheiten du schon hast.
- **Bewerten:** *Leicht* macht das nächste Training etwas schwerer, *Schwer* etwas leichter. Bei *Perfekt* geht es weiter wie geplant, bei *Mittel* bleibt es gleich. Das geht auch später, mit „Training bewerten“ oder „Ändern“.
- **Nur 15 Minuten Zeit:** macht daraus eine kurze Fassung. Sie zählt für die Woche, macht den Plan aber nicht schwerer.
- **Tauschen:** solange noch kein Satz abgehakt ist. Auf Wunsch kommt die Übung nie wieder; zurückholen unter Fitness → Einstellungen.
- **Ich war heute krank / keine Zeit / was anderes gemacht:** Der Plan passt sich an. Bei „keine Zeit“ rückt das Training auf einen anderen Tag, wenn es in die Woche passt.

## Traumlebenslauf (Zukunft)

Unter **Zukunft → Lebenslauf** ist ein freies Textfeld. Es speichert beim Schreiben von selbst und wird wie der Rest von Zukunft verschlüsselt abgeglichen.

## Entwicklung (Zukunft)

Ein Foto pro Tag, verschlüsselt gespeichert. Dafür muss die Verschlüsselung eingeschaltet sein. Auf dem Server gehört dazu `supabase/migrations/006_entwicklung.sql`.

## Kalender

Termine und Geburtstage trägst du über das **+** im Kalender ein. Antippen zum Ändern oder Löschen.
Unter **Einstellungen → Kalender** kannst du Ferien, Geburtstage und Formel 1 ein- und ausschalten, fremde Kalender per iCal-Link einfügen (Funktion `ical`) und alles als `.ics`-Datei exportieren.
Farben änderst du unter der Monatsansicht oder in den Einstellungen über **Farben ändern**.
Eine Verbindung zu Apple gibt es nicht mehr. Was am Anfang übernommen wurde, kannst du in den Einstellungen auf einmal löschen.

## Startseite am iPhone

Oben stehen deine **To-dos** für heute, darunter die **Habits** zum Antippen, dann ein Ausschnitt aus dem **Kalender** von heute und alle Bereiche.
- **Wetter antippen** (oben rechts, auch am iPad und PC): Vorhersage für 5 Tage. Dort änderst du auch den Ort.
- **Lupe** (daneben): sucht in Notizen, To-dos, Terminen, Klausuren, Journal, Buchungen und deinen eigenen Bereichen.

## Journal: Mein Jahr in Pixeln

Bewerte deinen Tag von 1 (rot) bis 10 (grün). Unter dem Journal hat jeder Tag ein Kästchen in dieser Farbe, nicht bewertete Tage bleiben grau. Tippst du auf ein Kästchen, wählst du den Tag aus; **Zum Eintrag** springt nach oben. Mit den Pfeilen wechselst du das Jahr.

## Fokus-Timer

Unter **To-dos** oben rechts auf die Uhr tippen, Dauer wählen, **Los**. Auf Wunsch wählst du, woran du arbeitest, und hakst es danach gleich ab. Lass die App dabei offen: Ist das iPhone gesperrt, kann sie am Ende nicht klingeln. Die Zeit läuft aber richtig weiter.

## Backup

**Einstellungen → Backup → Jetzt sichern**. Die Datei ist nicht verschlüsselt, also gut aufheben. **Zurückholen** ergänzt nur, was fehlt.

## Buchungen wiederholen

Trag die Ausgabe oder Einnahme ganz normal über das **+** ein und wähle bei **Wiederholen**, wie oft (jede Woche bis jedes Jahr). Ab dann wird sie am richtigen Tag von selbst gebucht, sobald du die App öffnest.
Unter **Wiederholt sich** auf der Übersicht siehst du alles auf einen Blick und kannst es ändern, pausieren oder beenden.

## Fertig-Checkliste

- [ ] App auf iPhone und Windows installiert, Login klappt (Schritt 9)
- [ ] Auf dem PC ein To-do anlegen → am iPhone die App neu öffnen → To-do ist da (oben rechts steht „Synchron“)
- [ ] Neuer Termin am PC → erscheint nach dem Synchronisieren auch am iPhone
- [ ] Alte Noten und Buchungen sind importiert (Schritt 10)
- [ ] Verschlüsselung ist eingeschaltet, der Notfall-Code ist aufgeschrieben (Schritt 11)

## Wenn etwas nicht geht

| Problem | Lösung |
|---|---|
| „E-Mail oder Passwort falsch“ | Nutzer in Supabase → Authentication → Users prüfen. Ist er „confirmed“? |
| Oben rechts „Sync-Fehler“ | Draufklicken, die Fehlermeldung lesen. Meist wurde Schritt 2 (SQL) nicht ausgeführt. |
| Kalender per Link: „Keine Verbindung zum Server“ | Funktion `ical` nicht hochgeladen (Schritt 7) oder kein Internet. |
| „Dieser Bereich ist verschlüsselt“ | Auf diesem Gerät läuft noch eine alte Version: App ganz schließen und zweimal neu öffnen. |
| App zeigt alte Version | App ganz schließen und neu öffnen; nach einem Update erscheint unten der Hinweis „Update geladen“. |
| Offline | Alles außer Wetter und Kalendern per Link funktioniert offline. Änderungen werden später hochgeladen. |

## Lokal ausprobieren (optional)

```powershell
npm install
```
```powershell
npm run dev
```
Dann `http://localhost:5173/?demo` öffnen: Das ist der Demo-Modus ohne Login und ohne Server, nur auf diesem PC.
