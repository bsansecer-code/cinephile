// 🗣️ Sofaclub – Sprachen für ganz Europa
// Deutsch ist die Grundsprache: Die deutschen Texte im Code sind gleichzeitig die Schlüssel.
// Übersetzungen liegen in js/sprachen/<code>.js (erzeugt aus tests/../i18n-Tabellen) und werden nur für die gewählte Sprache geladen.
// Neue Texte im Code mit t('…') einpacken und in jeder Sprachdatei ergänzen (fehlt eine Übersetzung, erscheint Deutsch).

// Sprache → TMDB-Sprachcode (Filmtitel, Beschreibungen, Trailer)
const SPRACHEN = {
  de: 'de-DE', en: 'en-GB', fr: 'fr-FR', it: 'it-IT', es: 'es-ES', pt: 'pt-PT', nl: 'nl-NL', pl: 'pl-PL',
  tr: 'tr-TR', sv: 'sv-SE', da: 'da-DK', nb: 'nb-NO', fi: 'fi-FI', is: 'is-IS', cs: 'cs-CZ', sk: 'sk-SK',
  hu: 'hu-HU', ro: 'ro-RO', bg: 'bg-BG', el: 'el-GR', hr: 'hr-HR', sl: 'sl-SI', sr: 'sr-RS', bs: 'bs-BA',
  mk: 'mk-MK', sq: 'sq-AL', uk: 'uk-UA', ru: 'ru-RU', et: 'et-EE', lv: 'lv-LV', lt: 'lt-LT',
};
// Name jeder Sprache in der Sprache selbst (für die Auswahl)
const SPRACHNAMEN = {
  de: 'Deutsch', en: 'English', fr: 'Français', it: 'Italiano', es: 'Español', pt: 'Português', nl: 'Nederlands',
  pl: 'Polski', tr: 'Türkçe', sv: 'Svenska', da: 'Dansk', nb: 'Norsk', fi: 'Suomi', is: 'Íslenska', cs: 'Čeština',
  sk: 'Slovenčina', hu: 'Magyar', ro: 'Română', bg: 'Български', el: 'Ελληνικά', hr: 'Hrvatski', sl: 'Slovenščina',
  sr: 'Српски', bs: 'Bosanski', mk: 'Македонски', sq: 'Shqip', uk: 'Українська', ru: 'Русский', et: 'Eesti',
  lv: 'Latviešu', lt: 'Lietuvių',
};
// Land → Standardsprache (alle europäischen Länder mit Streaming-Daten + USA)
const LAENDER = {
  AD: 'es', AL: 'sq', AT: 'de', BA: 'bs', BE: 'nl', BG: 'bg', CH: 'de', CY: 'el', CZ: 'cs', DE: 'de',
  DK: 'da', EE: 'et', ES: 'es', FI: 'fi', FR: 'fr', GB: 'en', GI: 'en', GR: 'el', HR: 'hr', HU: 'hu',
  IE: 'en', IS: 'is', IT: 'it', LI: 'de', LT: 'lt', LU: 'fr', LV: 'lv', MC: 'fr', MD: 'ro', ME: 'sr',
  MK: 'mk', MT: 'en', NL: 'nl', NO: 'nb', PL: 'pl', PT: 'pt', RO: 'ro', RS: 'sr', RU: 'ru', SE: 'sv',
  SI: 'sl', SK: 'sk', SM: 'it', TR: 'tr', UA: 'uk', VA: 'it', XK: 'sq', US: 'en',
};

const spracheFuerLand = (land) => LAENDER[land] || 'en';
function aktuelleSprache() {
  let gewaehlt = null;
  try { gewaehlt = localStorage.getItem('sprache'); } catch (e) { /* privat */ }
  if (SPRACHEN[gewaehlt]) return gewaehlt;
  let land = 'CH';
  try { land = localStorage.getItem('land') || 'CH'; } catch (e) { /* privat */ }
  return spracheFuerLand(land);
}
const SPRACHE = aktuelleSprache();
const TMDB_SPRACHE = SPRACHEN[SPRACHE];
const LOCALE = SPRACHE === 'de' ? 'de-CH' : TMDB_SPRACHE;
const spracheVeraltet = () => aktuelleSprache() !== SPRACHE;   // z.B. Land gewechselt
document.documentElement.lang = SPRACHE;

let WOERTER = {};
function spracheGeladen(woerter) {
  WOERTER = woerter;
  seiteUebersetzen(document.body);
}
// Nur die gewählte Sprache laden (blockierend, damit alle Texte von Anfang an stimmen)
if (SPRACHE !== 'de') document.write('<script src="js/sprachen/' + SPRACHE + '.js"><\/script>');

// Text übersetzen und {platzhalter} füllen: t('Hallo @{name}!', { name: 'mia' })
function t(text, werte) {
  let s = (SPRACHE !== 'de' && WOERTER[text] !== undefined) ? WOERTER[text] : text;
  if (werte) s = s.replace(/\{(\w+)\}/g, (ganz, name) => (name in werte ? String(werte[name]) : ganz));
  return s;
}

// Feste Texte in index.html übersetzen (Textknoten + placeholder/aria-label/title)
function seiteUebersetzen(wurzel) {
  const gang = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  const knoten = [];
  while (gang.nextNode()) knoten.push(gang.currentNode);
  knoten.forEach((k) => {
    if (k.parentNode && /^(SCRIPT|STYLE)$/.test(k.parentNode.nodeName)) return;
    const roh = k.nodeValue; const text = roh.trim();
    if (text && WOERTER[text] !== undefined) k.nodeValue = roh.replace(text, WOERTER[text]);
  });
  wurzel.querySelectorAll('[placeholder], [aria-label], [title]').forEach((el) => {
    ['placeholder', 'aria-label', 'title'].forEach((a) => {
      const wert = el.getAttribute(a);
      if (wert && WOERTER[wert] !== undefined) el.setAttribute(a, WOERTER[wert]);
    });
  });
}

// Auswahllisten für Land und Sprache (Namen automatisch in der eigenen Sprache)
function namenVon(typ, code, sprache) {
  try { return new Intl.DisplayNames([sprache], { type: typ }).of(code); } catch (e) { return code; }
}
const flagge = (land) => String.fromCodePoint(...[...land].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65));
(function auswahlFuellen() {
  const land = document.getElementById('land');
  Object.keys(LAENDER)
    .map((code) => [code, namenVon('region', code, LOCALE)])
    .sort((a, b) => a[1].localeCompare(b[1], LOCALE))
    .forEach(([code, name]) => land.append(new Option(flagge(code) + ' ' + name, code)));
  const sprache = document.getElementById('sprache');
  Object.entries(SPRACHNAMEN)
    .sort((a, b) => a[1].localeCompare(b[1]))
    .forEach(([code, name]) => sprache.append(new Option(name, code)));
})();
