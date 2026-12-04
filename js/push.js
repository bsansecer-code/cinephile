// 📲 Sofaclub – Push-Nachrichten aufs Handy (auch wenn die App zu ist)
// iPhone: geht nur, wenn Sofaclub auf dem Home-Bildschirm liegt (ab iOS 16.4).

const pushMoeglich = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const istIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const imHomeBildschirm = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function schluesselAlsBytes(b64) {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function pushAbo() {
  if (!pushMoeglich()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

// Texte in meiner Sprache mitschicken – der Server setzt nur noch Name, Titel und Dienst ein
const pushVorlagen = () => ({
  like: '{name} ' + t('mag deine Bewertung von {titel}'),
  kommentar: '{name} ' + t('hat {titel} kommentiert:') + ' {text}',
  folgt: '{name} ' + t('folgt dir jetzt'),
  dienst: '🍿 ' + t('{titel} läuft jetzt auf {dienst}'),
});
async function aboSpeichern(abo) {
  const j = abo.toJSON();
  await pruefen(sb.from('push_abos').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, vorlagen: pushVorlagen() }));
}
// Beim Start: bestehendes Abo mit aktuellen Texten (Sprache, neue Arten) auffrischen
async function pushAuffrischen() {
  try {
    const abo = await pushAbo();
    if (abo && Notification.permission === 'granted' && (await meineId())) await aboSpeichern(abo);
  } catch (e) { /* egal */ }
}

async function pushEinschalten() {
  if (!pushMoeglich()) {
    toast(istIos() && !imHomeBildschirm()
      ? t('📲 Lege Sofaclub zuerst auf den Home-Bildschirm (Teilen → „Zum Home-Bildschirm“) und öffne es von dort.')
      : t('Dieses Gerät unterstützt keine Push-Nachrichten.'));
    return false;
  }
  const erlaubnis = await Notification.requestPermission();
  if (erlaubnis !== 'granted') { toast(t('Push-Nachrichten sind in den Geräte-Einstellungen ausgeschaltet.')); return false; }
  try {
    const reg = await navigator.serviceWorker.ready;
    const abo = (await reg.pushManager.getSubscription()) ||
      await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluesselAlsBytes(VAPID_OEFFENTLICH) });
    await aboSpeichern(abo);
    toast(t('🔔 Push-Nachrichten sind an'));
    return true;
  } catch (f) { toast('❌ ' + f.message); return false; }
}

async function pushAusschalten() {
  try {
    const abo = await pushAbo();
    if (abo) {
      await pruefen(sb.from('push_abos').delete().eq('endpoint', abo.endpoint));
      await abo.unsubscribe();
    }
    toast(t('🔕 Push-Nachrichten sind aus'));
  } catch (f) { toast('❌ ' + f.message); }
}

// Schalter in den Einstellungen
async function pushBereichZeichnen() {
  const ziel = $('pushBereich');
  if (!ziel) return;
  ziel.innerHTML = '';
  const zeile = element('label', 'umschalter');
  const text = element('div', '');
  text.append(element('b', '', t('📲 Push-Nachrichten')),
    element('div', 'klein', t('Bei neuen Followern, Likes und Kommentaren – auch wenn die App zu ist.')),
    element('div', 'klein', t('🍿 Und wenn ein Titel deiner Merkliste neu bei deinen Abos läuft.')));
  const schalter = element('input', '');
  schalter.type = 'checkbox';
  schalter.checked = !!(await pushAbo().catch(() => null)) && Notification.permission === 'granted';
  schalter.addEventListener('change', async () => {
    schalter.disabled = true;
    if (schalter.checked) schalter.checked = await pushEinschalten();
    else await pushAusschalten();
    schalter.disabled = false;
  });
  zeile.append(text, schalter);
  ziel.append(zeile);
  if (istIos() && !imHomeBildschirm()) ziel.append(element('div', 'klein', t('📲 Lege Sofaclub zuerst auf den Home-Bildschirm (Teilen → „Zum Home-Bildschirm“) und öffne es von dort.')));
}
$('kontoKnopf').addEventListener('click', () => pushBereichZeichnen());

// Tipp auf eine Push-Nachricht öffnet die Benachrichtigungen
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.aktion === 'glocke') glockeOeffnen(); });
}
if (new URLSearchParams(location.search).get('glocke')) {
  history.replaceState(null, '', location.pathname);
  window.addEventListener('load', () => setTimeout(() => { if (!$('glockeKnopf').classList.contains('versteckt')) glockeOeffnen(); }, 1500));
}
