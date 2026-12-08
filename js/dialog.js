// 💬 Sofaclub – eigener Eingabe-Dialog (statt des grauen Browser-Fensters prompt())
// eingabe({ titel, text, wert, platzhalter, ok, max, pruefen }) → Promise<string | null>
// pruefen(wert) darf einen Fehlertext zurückgeben (oder ein Promise davon) – dann bleibt der Dialog offen.
function eingabe({ titel, text = '', wert = '', platzhalter = '', ok, max = 200, pruefen: pruefe, mehrzeilig = false } = {}) {
  return new Promise((fertig) => {
    const huelle = element('div', 'dialogHuelle');
    huelle.id = 'dialog';
    const box = element('form', 'dialogBox');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    if (titel) box.append(element('h3', '', titel));
    if (text) box.append(element('div', 'klein', text));
    const feld = element(mehrzeilig ? 'textarea' : 'input', '');
    feld.value = wert; feld.placeholder = platzhalter; feld.maxLength = max;
    feld.autocapitalize = 'off'; feld.autocomplete = 'off'; feld.enterKeyHint = 'done';
    const fehler = element('div', 'dialogFehler');
    const reihe = element('div', 'knopfReihe');
    const abbrechen = element('button', 'nebenKnopf', t('Abbrechen'));
    abbrechen.type = 'button';
    const okKnopf = element('button', 'grosserKnopf', ok || t('OK'));
    okKnopf.type = 'submit';
    reihe.append(abbrechen, okKnopf);
    box.append(feld, fehler, reihe);
    huelle.append(box);
    document.body.append(huelle);
    setTimeout(() => { feld.focus(); feld.select(); }, 50);

    const schliessen = (ergebnis) => { huelle.remove(); document.removeEventListener('keydown', taste); fertig(ergebnis); };
    const taste = (e) => { if (e.key === 'Escape') schliessen(null); };
    document.addEventListener('keydown', taste);
    abbrechen.addEventListener('click', () => schliessen(null));
    huelle.addEventListener('click', (e) => { if (e.target === huelle) schliessen(null); });
    box.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = feld.value.trim();
      if (!v) { feld.focus(); return; }
      if (pruefe) {
        okKnopf.disabled = true;
        const f = await pruefe(v);
        okKnopf.disabled = false;
        if (f) { fehler.textContent = f; feld.focus(); return; }
      }
      schliessen(v);
    });
  });
}
