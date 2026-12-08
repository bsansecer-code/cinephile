# 🛋️ Sofaclub

Filme & Serien entdecken, bewerten und mit Freunden teilen.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Grundgerüst der App (alle Bildschirme) |
| `css/basis.css`, `css/extra.css`, `css/neu.css` | Design |
| `js/sprache.js` | 48 Länder Europas + 31 Sprachen: `t('…')`, Sprache automatisch nach Land |
| `js/sprachen/*.js` | Wörterbücher je Sprache (gebaut, nicht von Hand ändern) |
| `i18n/` | Übersetzungen als Tabellen: `basis.tsv` (DE/EN) + `xx.tsv`; nach Änderungen `python3 i18n/bauen.py` |
| `js/kern.js` | Anmeldung, Einstellungen, Start, Datenbank, Tabs |
| `js/entdecken.js` | Wischen, Sterne-Blatt |
| `js/listen.js` | Suche, Merkliste, Gesehen, Sterne, Karten |
| `js/details.js` | Detailseite |
| `js/profil.js` | Profil, Tagebuch, Statistik, Serien, eigene Listen |
| `js/freunde.js` | Freunde, Feed, Geschmacks-Match, Gemeinsam wischen |
| `js/extras.js` | Ebenen, Trailer, Erweiterungen der Detailseite, Datenschutz |
| `js/personen.js` | Besetzung, Personen-Seiten, ähnliche Titel |
| `js/start.js` | Start-Assistent, Lade-Platzhalter |
| `js/reaktionen.js` | ❤️ Likes & 💬 Kommentare zu Bewertungen (Feed, Profile, eigene Detailseite) |
| `js/glocke.js` | 🔔 Benachrichtigungen (neue Follower, Likes, Kommentare) |
| `js/schutz.js` | 🛡️ Blockieren & Melden (Meldungen im Supabase-Dashboard: Table Editor → `meldungen`) |
| `supabase/functions/dienstalarm` | 🍿 Täglich 16:17 UTC (pg_cron): Merkliste-Titel neu im Abo → Tabelle `dienst_alarm` → Glocke + Push. Von Hand: `select privat.dienstalarm_starten(true)` |
| `js/favoriten.js` | ⭐ Top 4 im Profil (Tabelle `favoriten`, sichtbar wie Bewertungen), 🔁 Nochmal geschaut (`gesehen.nochmal`), 🌙 Filter „Heute Abend“ in der Merkliste |
| `js/teilen.js` | 📤 Einladungslink (`?einladung=name` → automatisch folgen), Bewertung & Jahresrückblick als Story-Bild (1080×1920) |
| `js/runde.js` | 🎉 Gemeinsam wischen: Wartezimmer (Film/Serie, Stimmung, Dienste; jedes Mitglied kann starten), Beitritt per Link `?runde=CODE`, ein Stapel für alle (max. 30: Merklisten zuerst, ohne Gesehenes; RPCs `runde_vorbereiten`, `runde_starten`, `runde_waehlen`), Match, Top 3, Heute Abend |
| `js/version.js`, `version.json` | ✨ App-Version. Vor jedem Veröffentlichen `bash tests/version.sh` (läuft automatisch in `tests/alle.sh`); offene Apps laden dann beim Zurückkommen neu |
| `js/dialog.js` | 💬 Eigene Eingabe-Dialoge statt `prompt()` (`eingabe({...})` → Promise) |
| `js/sozial.js` | 👥 Freunde zum Titel auf der Detailseite, Sofaclub-Schnitt (RPC `titel_schnitt`, ab 3 Bewertungen), 🔗 Titel-Links `?titel=film-ID` |
| `js/clubs.js` | 🎬 Clubs: gemeinsame Liste, Abstimmen, Zusammen geschaut, Club-Feed, Beitritt per `?club=CODE` (Tabellen `clubs`, `club_mitglieder`, `club_titel`, `club_stimmen`) |
| `js/pro.js` | 💛 Aktive Tage (`aktivitaet`), Feedback (`feedback`), Pro-Interessenliste (`pro_interesse`). Kennzahlen: im SQL-Editor `select * from privat.kennzahlen` |
| `js/push.js` | 📲 Push-Nachrichten (Abo im Gerät + Tabelle `push_abos`); Versand: `supabase/functions/push` |
| `js/import.js` | Import von Letterboxd (ZIP oder CSV): Bewertungen, Reviews, Merkliste |
| `js/bibliothek/` | Eigene Kopien von supabase-js 2.45.4 und fflate 0.8.2 (ZIP lesen), beide MIT, damit die App keinem fremden Server (CDN) vertrauen muss |
| `sw.js` | Offline & schneller Start |
| `supabase/` | Datenbank-Schema und Server-Funktion |
| `tests/` | Automatische Tests (`npm test`) |

## 🔒 Privatsphäre

Neue Profile sind **privat**: Nur Leute, denen du selbst folgst, sehen deine Bewertungen, Reviews und Listen. Wer sein Profil öffentlich schaltet (⚙️ → Privates Profil aus), ist für alle angemeldeten Nutzer sichtbar. Die Regeln dafür stehen in der Datenbank (Row Level Security, `supabase/schema.sql`), nicht nur in der App.
