# 🛋️ Sofaclub

Filme & Serien entdecken, bewerten und mit Freunden teilen.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Grundgerüst der App (alle Bildschirme) |
| `css/basis.css`, `css/extra.css`, `css/neu.css` | Design |
| `js/sprache.js` | Sprachen DE/EN/TR: `t('…')` + Wörterbuch (Sprache automatisch nach Land) |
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
