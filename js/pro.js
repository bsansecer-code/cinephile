// 💛 Sofaclub – Vorbereitung fürs Geldverdienen: aktive Nutzer zählen, Feedback, Interesse an Sofaclub Pro
// Es wird nichts verkauft: Pro ist eine ehrliche Interessenliste („kommt bald“).

// 📈 Einmal pro Tag „ich war da“ (kein Klick-Tracking, nur Datum)
async function aktivMelden() {
  const heute = new Date().toISOString().slice(0, 10);
  try { if (localStorage.getItem('aktivTag') === heute) return; } catch (e) { /* egal */ }
  try {
    const { error } = await sb.from('aktivitaet').insert({});
    if (!error || /duplicate/i.test(error.message)) localStorage.setItem('aktivTag', heute);
  } catch (e) { /* offline – egal */ }
}

// 💬 Feedback
async function feedbackSenden() {
  const text = await eingabe({
    titel: t('💬 Feedback'),
    text: t('Was fehlt dir, was stört dich, was gefällt dir? Wir lesen alles.'),
    platzhalter: t('Deine Nachricht …'), max: 2000, mehrzeilig: true, ok: t('Senden'),
  });
  if (!text) return;
  if (text.length < 3) return toast(t('Bitte etwas ausführlicher 🙂'));
  try {
    await pruefen(sb.from('feedback').insert({ text }));
    toast(t('💛 Danke für dein Feedback!'));
  } catch (f) { toast('❌ ' + (/row-level security/i.test(f.message) ? t('Heute schon genug Feedback – danke! Morgen gerne wieder.') : f.message)); }
}

// ⭐ Sofaclub Pro – kommt bald
const waehrung = () => (['CH', 'LI'].includes(profil.land) ? 'CHF' : profil.land === 'GB' ? '£' : '€');
async function proOeffnen() {
  const inhalt = ebeneOeffnen();
  const w = waehrung();
  inhalt.append(element('h2', '', t('⭐ Sofaclub Pro – kommt bald')),
    element('div', 'beschreibung', t('Sofaclub bleibt gratis – ohne Werbung, die nervt. Mit Pro unterstützt du die App und bekommst Extras:')));
  const liste = element('div', 'proListe');
  [t('📊 Erweiterte Statistiken & Jahresrückblicke'), t('🔔 Dienst-Alarm sofort statt einmal am Tag'), t('🎨 Eigene Farben & App-Symbol'),
    t('🎬 Unbegrenzt viele Clubs'), t('💛 Supporter-Abzeichen im Profil')].forEach((x) => liste.append(element('div', 'proPunkt', x)));
  inhalt.append(liste);
  inhalt.append(element('div', 'abschnitt', t('Was wäre es dir wert?')));
  const id = await meineId();
  const [alt] = await pruefen(sb.from('pro_interesse').select('*').eq('user_id', id)).catch(() => []);
  const wahl = element('div', 'chips proWahl');
  const optionen = [['2', w + ' 2 / ' + t('Monat')], ['3', w + ' 3 / ' + t('Monat')], ['5', w + ' 5 / ' + t('Monat')], ['jahr25', w + ' 25 / ' + t('Jahr')], ['nein', t('Eher nicht')]];
  const danke = element('div', 'klein', '');
  optionen.forEach(([wert, text]) => {
    const c = element('button', 'chip' + (alt && alt.preis === wert ? ' aktiv' : ''), text);
    c.addEventListener('click', async () => {
      try {
        await pruefen(sb.from('pro_interesse').upsert({ preis: wert }));
        wahl.querySelectorAll('.chip').forEach((k) => k.classList.toggle('aktiv', k === c));
        danke.textContent = wert === 'nein' ? t('Danke für deine Ehrlichkeit! Sofaclub bleibt für dich gratis.') : t('💛 Danke! Wir melden uns, sobald Pro startet.');
      } catch (f) { toast('❌ ' + f.message); }
    });
    wahl.append(c);
  });
  inhalt.append(wahl, danke);
  inhalt.append(knopf(t('💬 Was wünschst du dir von Pro?'), 'nebenKnopf', feedbackSenden));
  inhalt.append(element('div', 'klein', t('Es wird nichts abgebucht. Wir möchten nur wissen, ob sich Pro lohnt.')));
}

// Einstellungen: Bereich „💛 Sofaclub“
(function sofaclubBereich() {
  const ziel = $('sofaclubBereich');
  if (!ziel) return;
  ziel.append(knopf(t('💬 Feedback senden'), 'nebenKnopf', feedbackSenden), knopf(t('⭐ Sofaclub Pro – kommt bald'), 'nebenKnopf', proOeffnen));
})();
