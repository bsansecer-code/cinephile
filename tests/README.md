# 🧪 Tests

Die Tests öffnen die App wie auf einem iPhone (Playwright) und benutzen die echte Datenbank mit
**eigenen Testkonten**, die vorher angelegt und danach wieder gelöscht werden.

```bash
npm install
npm test
```

- `alle.sh` – führt alle `test-*.js` aus
- `konten.sh` – Testkonten anlegen/löschen (braucht den Supabase-Schlüssel, nie im Code speichern)
- `hilfe.js` – gemeinsame Hilfsfunktionen

| Test | Prüft |
|---|---|
| `test-wischen.js` | Entdecken: Gesehen + Sterne (halbe Sterne), Will ich sehen, Nicht für mich, Später, Rückgängig |
| `test-sozial.js` | Profil, Statistik, Tagebuch, Listen, Freunde, Feed, Privatsphäre, Gemeinsam wischen, Export, Konto löschen |
| `test-neu.js` | Start-Assistent, Personen-Seiten, ähnliche Titel, Sofort-Start aus dem Speicher |
