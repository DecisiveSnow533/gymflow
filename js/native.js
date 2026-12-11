/* GymFlow — ponte con Android (Capacitor). Si attiva SOLO dentro l'app nativa; nel browser non fa nulla.
   - Sveglie del piano: notifiche settimanali ripetute, gestite dal sistema (suonano anche ad app chiusa)
   - Timer di recupero: lo gestisce il plugin GymNative (notifica con conto alla rovescia + vibrazione), chiamato da rest-timer.js
   - Sostituisce Notification del browser (che nel WebView Android non esiste) così il resto del codice resta invariato */
(function () {
  const cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;

  // ---------- tutto schermo: misure reali delle barre di sistema / incavo fotocamera (le manda MainActivity) ----------
  const GN = cap.Plugins && cap.Plugins.GymNative;
  window.GFApplyInsets = (t, r, b, l, ime) => {
    const s = document.documentElement.style;
    s.setProperty('--safe-t', t + 'px'); s.setProperty('--safe-r', r + 'px');
    s.setProperty('--safe-l', l + 'px'); s.setProperty('--safe-b', (ime ? 0 : b) + 'px');
    document.documentElement.dataset.ime = ime ? 'on' : 'off';
  };
  if (GN) {
    GN.getInsets().then(i => window.GFApplyInsets(i.top, i.right, i.bottom, i.left, i.ime)).catch(() => { });
    // icone della barra di stato scure sul tema chiaro, chiare sullo scuro
    const bars = () => GN.setBars({ light: document.documentElement.dataset.theme !== 'dark' }).catch(() => { });
    new MutationObserver(bars).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    bars();
    // recupero (5.3): alla chiamata restStart di rest-timer.js si aggiunge la prossima serie ({set, sets} → "Serie 3 di 4"
    // nella notifica), letta dall'allenamento in corso. Facoltativo: se non si trova, la notifica ne fa a meno.
    const restStart = GN.restStart;
    const setInfo = o => {
      try {
        const A = window.Store && Store.state && Store.state.active, name = o.label || String(o.next || '').replace(/^Poi: /, '');
        if (!A || !Array.isArray(A.entries) || !name) return null;
        const work = A.entries.filter(e => { const x = Store.exercise(e.exId); return x && x.name === name; })
          .map(e => (e.sets || []).filter(x => x.type !== 'warmup')).find(w => w.some(x => !x.done));
        return work ? { set: work.findIndex(x => !x.done) + 1, sets: work.length } : null;
      } catch (e) { return null; }
    };
    if (typeof restStart === 'function') GN.restStart = o => restStart.call(GN, Object.assign({}, setInfo(o || {}), o));
  }

  const LN = cap.Plugins && cap.Plugins.LocalNotifications;
  if (!LN) { console.warn('LocalNotifications non disponibile'); return; }

  const CH_ALARM = 'gymflow-alarms', CH_REST = 'gymflow-rest';
  const ALARM_BASE = 101;                      // sveglie: 101..107 (giorno+101)
  let perm = 'default';

  // ---------- Notification (polyfill per il WebView) ----------
  function mapPerm(p) { return p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'default'; }
  async function refreshPerm() { try { perm = mapPerm((await LN.checkPermissions()).display); } catch (e) { } return perm; }

  async function ensureExactAlarms() {
    try {
      const r = await LN.checkExactNotificationSetting();
      if (r && r.exact_alarm !== 'granted') {
        if (window.App) App.toast('Per sveglie puntuali consenti "Sveglie e promemoria"', { ms: 4500 });
        await LN.changeExactNotificationSetting();
      }
    } catch (e) { }
  }

  function Poly(title, opts) {
    opts = opts || {};
    LN.schedule({ notifications: [{ id: 300 + Math.floor(Math.random() * 600), title: String(title), body: opts.body || '', channelId: CH_REST, schedule: { at: new Date(Date.now() + 500) } }] }).catch(() => { });
  }
  Object.defineProperty(Poly, 'permission', { get: () => perm });
  Poly.requestPermission = async function (cb) {
    let p = 'default';
    try { p = mapPerm((await LN.requestPermissions()).display); } catch (e) { }
    perm = p; if (p === 'granted') { await ensureExactAlarms(); syncAlarms(); }
    if (typeof cb === 'function') cb(p);
    return p;
  };
  try { window.Notification = Poly; } catch (e) { Object.defineProperty(window, 'Notification', { value: Poly, configurable: true }); }

  // ---------- canali ----------
  async function setup() {
    try {
      await LN.createChannel({ id: CH_ALARM, name: 'Sveglie allenamento', description: 'Promemoria prima dell\'allenamento', importance: 5, visibility: 1, vibration: true });
      await LN.createChannel({ id: CH_REST, name: 'Recupero e avvisi', description: 'Fine del tempo di recupero', importance: 5, visibility: 1, vibration: true });
    } catch (e) { }
    await refreshPerm();
    syncAlarms();
  }

  // ---------- sveglie del piano ----------
  const pad = n => String(n).padStart(2, '0');
  let syncTimer = null;
  function syncAlarms() { clearTimeout(syncTimer); syncTimer = setTimeout(doSync, 400); }

  const ONCE_BASE = 1000, HORIZON = 35;   // avvisi singoli: id 1000..1034 (prossime 5 settimane)
  async function doSync() {
    try {
      const ids = [0, 1, 2, 3, 4, 5, 6].map(d => ({ id: ALARM_BASE + d }));
      for (let i = 0; i < HORIZON; i++) ids.push({ id: ONCE_BASE + i });
      await LN.cancel({ notifications: ids });
      if (perm !== 'granted' || Store.state.settings.notify === false) return;   // spenti dall'utente: restano cancellati
      const S = Store.state, routines = S.routines || [], list = [];
      const today = new Date(); today.setHours(0, 0, 0, 0);
      // giorni della settimana toccati da un'eccezione "solo quel giorno" nelle prossime 5 settimane: per questi niente ripetizione
      const special = new Set();
      Object.keys(S.overrides || {}).forEach(k => { const d = new Date(k + 'T12:00:00'); if (d >= today && d < new Date(today.getTime() + HORIZON * 864e5)) special.add(d.getDay()); });
      const hhmm = (h, m) => pad(h) + ':' + pad(m);
      const body = (lead, t) => lead ? `Tra ${lead} min (${t}) · Pronto ad allenarti?` : `È ora (${t}) · Pronto ad allenarti?`;
      // piano settimanale: notifica che si ripete ogni settimana
      for (let d = 0; d < 7; d++) {
        if (special.has(d)) continue;
        const e = (S.schedule || {})[d]; if (!e || !e.alarm || !e.routineId) continue;
        const routine = routines.find(r => r.id === e.routineId); if (!routine) continue;
        const m = /^(\d{1,2}):(\d{2})/.exec(e.time || '18:00'); if (!m) continue;
        const lead = Math.max(0, parseInt(e.lead, 10) || 0);
        let mins = (+m[1]) * 60 + (+m[2]) - lead, day = d;
        if (mins < 0) { mins += 1440; day = (d + 6) % 7; }
        list.push({
          id: ALARM_BASE + d, title: 'Palestra — ' + routine.name, body: body(lead, hhmm(+m[1], +m[2])),
          channelId: CH_ALARM, extra: { routineId: routine.id },
          schedule: { on: { weekday: day + 1, hour: Math.floor(mins / 60), minute: mins % 60 }, allowWhileIdle: true, repeats: true }
        });
      }
      // giorni con eccezioni: avvisi singoli sulle date precise (rispettano "solo questo giorno" e "riposo solo questo giorno")
      const now = Date.now();
      for (let i = 0; i < HORIZON; i++) {
        const date = new Date(today.getTime() + i * 864e5);
        if (!special.has(date.getDay())) continue;
        const e = Store.entryOn(date); if (!e || !e.alarm || !e.routineId) continue;
        const routine = routines.find(r => r.id === e.routineId); if (!routine) continue;
        const m = /^(\d{1,2}):(\d{2})/.exec(e.time || '18:00'); if (!m) continue;
        const lead = Math.max(0, parseInt(e.lead, 10) || 0);
        const fire = new Date(date); fire.setHours(+m[1], +m[2], 0, 0); fire.setTime(fire.getTime() - lead * 60000);
        if (fire.getTime() <= now) continue;
        list.push({
          id: ONCE_BASE + i, title: 'Palestra — ' + routine.name, body: body(lead, hhmm(+m[1], +m[2])),
          channelId: CH_ALARM, extra: { routineId: routine.id }, schedule: { at: fire, allowWhileIdle: true }
        });
      }
      if (list.length) await LN.schedule({ notifications: list });
    } catch (e) { console.warn('syncAlarms', e); }
  }
  // (timer di recupero: notifica con conto alla rovescia e vibrazione finale le gestisce GymNative, vedi rest-timer.js)

  // ---------- tap sulla notifica → apre l'app sulla scheda giusta ----------
  try {
    LN.addListener('localNotificationActionPerformed', ev => {
      const id = ev && ev.notification && ev.notification.id;
      const rid = ev && ev.notification && ev.notification.extra && ev.notification.extra.routineId;
      if (window.App && ((id >= ALARM_BASE && id < ALARM_BASE + 7) || (id >= 1000 && id < 1100))) App.navigate('workout', rid ? { routineId: rid } : {});
    });
  } catch (e) { }

  // ---------- file (backup JSON, .ics): il WebView non scarica da <a download>, usiamo il menu Condividi di Android ----------
  const FS = cap.Plugins.Filesystem, SH = cap.Plugins.Share;
  if (FS && SH) {
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download && /^blob:/.test(this.href)) {
        const name = this.download;
        fetch(this.href).then(r => r.blob()).then(b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(b); }))
          .then(data => FS.writeFile({ path: name, data, directory: 'CACHE' }))
          .then(f => SH.share({ title: name, files: [f.uri], dialogTitle: 'Salva o condividi' }))
          .catch(e => { if (window.App && !/cancel/i.test(String(e && e.message))) App.toast('Impossibile salvare il file'); });
        return;
      }
      return origClick.apply(this, arguments);
    };
  }

  window.GFNative = { isNative: true, syncAlarms };
  Store.on((s, reason) => { if (reason === 'change' || reason === 'import' || reason === 'reset') syncAlarms(); });
  document.addEventListener('DOMContentLoaded', setup);
  if (document.readyState !== 'loading') setup();
})();
