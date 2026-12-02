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
| `sw.js` | Offline & schneller Start |
| `supabase/` | Datenbank-Schema und Server-Funktion |
| `tests/` | Automatische Tests (`npm test`) |
