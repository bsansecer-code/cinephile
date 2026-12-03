// 📥 Sofaclub – Import von Letterboxd (ZIP-Export oder einzelne CSV-Dateien)
// Letterboxd: Einstellungen → Import & Export → «Export your data» → ZIP hier auswählen.

// CSV mit Anführungszeichen, Kommas und Zeilenumbrüchen in Feldern
function csvLesen(text) {
  const zeilen = []; let zeile = []; let feld = ''; let inQuote = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuote) {
      if (c === '"' && text[i + 1] === '"') { feld += '"'; i++; }
      else if (c === '"') inQuote = false;
      else feld += c;
    } else if (c === '"') inQuote = true;
    else if (c === ',') { zeile.push(feld); feld = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      zeile.push(feld); feld = '';
      if (zeile.length > 1 || zeile[0] !== '') zeilen.push(zeile);
      zeile = [];
    } else feld += c;
  }
  if (feld !== '' || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  if (!zeilen.length) return [];
  const kopf = zeilen[0].map((k) => k.trim());
  return zeilen.slice(1).map((z) => Object.fromEntries(kopf.map((k, i) => [k, (z[i] || '').trim()])));
}

function fflateLaden() {
  if (window.fflate) return Promise.resolve();
  return new Promise((ok, nein) => {
    const s = document.createElement('script');
    s.src = 'js/bibliothek/fflate.js'; s.onload = ok; s.onerror = () => nein(new Error(t('Datei konnte nicht gelesen werden.')));
    document.head.append(s);
  });
}

// Dateien → { name.csv: Zeilen }
async function letterboxdDateienLesen(dateien) {
  const tabellen = {};
  for (const datei of dateien) {
    if (/\.zip$/i.test(datei.name)) {
      await fflateLaden();
      const inhalt = fflate.unzipSync(new Uint8Array(await datei.arrayBuffer()), {
        filter: (f) => /^[^/]*\.csv$/i.test(f.name),       // nur CSVs im Hauptordner (nicht deleted/, orphaned/)
      });
      for (const [name, bytes] of Object.entries(inhalt)) tabellen[name.toLowerCase()] = csvLesen(new TextDecoder().decode(bytes));
    } else if (/\.csv$/i.test(datei.name)) {
      tabellen[datei.name.toLowerCase()] = csvLesen(await datei.text());
    }
  }
  return tabellen;
}

// Letterboxd-Tabellen → eine Liste pro Film (gesehen/merken, Sterne, Datum, Review)
function letterboxdZusammenfuehren(tab) {
  const filme = new Map();
  const key = (z) => (z.Name || '').toLowerCase() + '|' + (z.Year || '');
  const holen = (z) => {
    const k = key(z);
    if (!filme.has(k)) filme.set(k, { name: z.Name, jahr: z.Year, gesehen: false, merken: false, sterne: null, datum: null, gesehenAm: null, notiz: null });
    return filme.get(k);
  };
  const datum = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : null);
  const sterne = (r) => { const n = Number(r); return n >= 0.5 && n <= 5 ? Math.round(n * 2) / 2 : null; };
  const spaeter = (a, b) => (!a || (b && b > a) ? b : a);
  (tab['watched.csv'] || []).forEach((z) => { const f = holen(z); f.gesehen = true; f.datum = spaeter(f.datum, datum(z.Date)); });
  (tab['ratings.csv'] || []).forEach((z) => { const f = holen(z); f.gesehen = true; f.sterne = sterne(z.Rating) ?? f.sterne; f.datum = spaeter(f.datum, datum(z.Date)); });
  (tab['diary.csv'] || []).forEach((z) => {
    const f = holen(z); f.gesehen = true;
    f.gesehenAm = spaeter(f.gesehenAm, datum(z['Watched Date']));
    if (f.sterne == null) f.sterne = sterne(z.Rating);
  });
  (tab['reviews.csv'] || []).forEach((z) => {
    const f = holen(z); f.gesehen = true;
    f.gesehenAm = spaeter(f.gesehenAm, datum(z['Watched Date']));
    if (z.Review) f.notiz = z.Review.replace(/<[^>]+>/g, '').slice(0, 5000);
    if (f.sterne == null) f.sterne = sterne(z.Rating);
  });
  (tab['watchlist.csv'] || []).forEach((z) => { const f = holen(z); if (!f.gesehen) f.merken = true; f.datum = f.datum || datum(z.Date); });
  return [...filme.values()].filter((f) => f.name && (f.gesehen || f.merken));
}

async function letterboxdImport(dateien) {
  const inhalt = ebeneOeffnen();
  const nr = ebeneNr;
  inhalt.append(element('h2', '', t('📥 Import von Letterboxd')));
  const status = element('div', 'klein', t('Lese Dateien …'));
  const spur = element('div', 'spur'); const balken = element('div', 'balken'); spur.append(balken);
  inhalt.append(status, spur);
  try {
    const filme = letterboxdZusammenfuehren(await letterboxdDateienLesen(dateien));
    if (!filme.length) throw new Error(t('Keine Filme gefunden. Wähle die ZIP-Datei aus dem Letterboxd-Export.'));
    listenUebernehmen(await listen());                    // aktueller Stand, damit nichts überschrieben wird
    const vorhanden = new Set([...gesehen, ...merkliste].map((f) => schluessel(f)));
    const g = []; const m = []; const nichtGefunden = [];
    let fertigAnzahl = 0;
    for (let i = 0; i < filme.length; i += 120) {
      if (nr !== ebeneNr) return;                         // abgebrochen
      const paket = filme.slice(i, i + 120);
      // 3 Anfragen à 40 Titel gleichzeitig
      const teile = [0, 40, 80].map((s) => paket.slice(s, s + 40)).filter((x) => x.length);
      const antworten = await Promise.all(teile.map((x) => server({ aktion: 'abgleich', liste: x.map((f) => ({ name: f.name, jahr: f.jahr })) })));
      const treffer = antworten.flatMap((a) => a.treffer);
      paket.forEach((f, j) => {
        const r = treffer[j];
        if (!r) { nichtGefunden.push(f.name + (f.jahr ? ' (' + f.jahr + ')' : '')); return; }
        const zeile = { tmdb_id: r.id, typ: r.typ, titel: r.titel, jahr: r.jahr, poster: r.poster };
        if (vorhanden.has(r.typ + ':' + r.id)) return;      // schon in Sofaclub → nicht überschreiben
        vorhanden.add(r.typ + ':' + r.id);
        if (f.gesehen) g.push({ ...zeile, sterne: f.sterne, notiz: f.notiz, gesehen_am: f.gesehenAm, datum: f.datum ? f.datum + 'T12:00:00Z' : new Date().toISOString() });
        else m.push({ ...zeile, datum: f.datum ? f.datum + 'T12:00:00Z' : new Date().toISOString() });
      });
      fertigAnzahl += paket.length;
      balken.style.width = Math.round((fertigAnzahl / filme.length) * 100) + '%';
      status.textContent = t('Gleiche Titel ab: {a} von {b}', { a: fertigAnzahl, b: filme.length });
    }
    status.textContent = t('Speichere …');
    for (let i = 0; i < g.length; i += 500) await pruefen(sb.from('gesehen').upsert(g.slice(i, i + 500), { ignoreDuplicates: true }));
    for (let i = 0; i < m.length; i += 500) await pruefen(sb.from('merkliste').upsert(m.slice(i, i + 500), { ignoreDuplicates: true }));
    listenUebernehmen(await listen());
    allesNeuZeichnen();
    if (nr !== ebeneNr) return;
    inhalt.innerHTML = '';
    inhalt.append(element('h2', '', t('✅ Import fertig')));
    inhalt.append(element('div', 'meldung', t('{g} gesehene Titel und {m} auf der Merkliste übernommen.', { g: g.length, m: m.length })));
    if (nichtGefunden.length) {
      inhalt.append(element('div', 'abschnitt', t('Nicht gefunden ({n})', { n: nichtGefunden.length })));
      inhalt.append(element('div', 'klein', nichtGefunden.slice(0, 200).join(' · ')));
    }
    inhalt.append(knopf(t('Zum Profil'), 'grosserKnopf', () => { ebeneSchliessen(); tabZeigen('Profil'); }));
  } catch (fehler) {
    inhalt.append(element('div', 'meldung fehler', '❌ ' + fehler.message));
  }
}

function letterboxdWaehlen() {
  const eingabe = document.createElement('input');
  eingabe.type = 'file';
  eingabe.accept = '.zip,.csv,application/zip,text/csv';
  eingabe.multiple = true;
  eingabe.addEventListener('change', async () => {
    if (!eingabe.files.length) return;
    if (!$('einstellungen').classList.contains('versteckt')) await einstellungenSchliessen();
    letterboxdImport([...eingabe.files]);
  });
  eingabe.click();
}
$('importKnopf').addEventListener('click', letterboxdWaehlen);
