/* GymFlow — dati per i widget Android e rotta di apertura (tocco su un widget).
   Si attiva SOLO dentro l'app nativa (Capacitor + plugin GymNative); nel browser buildData() funziona ma push() non fa nulla.

   Formato inviato al lato nativo (WidgetsHelper.java calcola da solo oggi / prossimo / settimana / costanza, così i widget
   restano corretti dopo mezzanotte anche senza aprire l'app):
   {"v":1, "name":"Marco",
    "schedule":{"0":null,"1":{"id":"ab","name":"Push","time":"18:30","count":6,"mins":40}, ...},   // chiave = Date.getDay(), 0 = Dom
    "sessions":["2026-12-02", ...],                                                                  // data locale di OGNI sessione salvata (ultimi ~400 gg)
    "active":{"name":"Push","startedAt":1700000000000} | null} */
(function () {
  const HISTORY_DAYS = 400;   // abbastanza per una costanza lunga senza inviare tutta la cronologia

  function native() {
    const c = window.Capacitor;
    if (c && c.isNativePlatform && c.isNativePlatform() && c.Plugins && c.Plugins.GymNative) return c.Plugins.GymNative;
    return null;
  }

  /** durata stimata di una scheda: stessa formula della Home (~40 s per serie + recupero tra le serie e tra gli esercizi) */
  function estMinutes(r) {
    const st = (window.Store && Store.state && Store.state.settings) || {}, rs = st.restDefault ?? 90, rx = st.restExercise ?? 120, ex = r.exercises || [];
    const sec = ex.reduce((t, e) => { const n = e.sets || 3; return t + n * 40 + (n - 1) * rs; }, 0) + Math.max(0, ex.length - 1) * rx;
    return Math.max(5, Math.round(sec / 300) * 5);
  }

  function buildData() {
    const st = (window.Store && Store.state) || {};
    const routines = st.routines || [];
    const sch = st.schedule || {};

    const schedule = {};
    for (let d = 0; d < 7; d++) {
      const e = sch[d] || sch[String(d)];
      const r = e && routines.find(x => x.id === e.routineId);
      schedule[d] = r
        ? { id: r.id, name: r.name || 'Allenamento', time: e.time || '', count: (r.exercises || []).length, mins: estMinutes(r) }
        : null;
    }

    const cutoff = Date.now() - HISTORY_DAYS * 86400000;
    const sessions = [];
    (st.sessions || []).forEach(s => {
      const t = Date.parse(s && s.date);
      if (!isFinite(t) || t < cutoff) return;
      sessions.push(Store.dayKey(new Date(t)));
    });

    let active = null;
    const a = st.active;
    if (a) {
      const r = a.routineId && routines.find(x => x.id === a.routineId);
      active = { name: a.name || (r && r.name) || 'Allenamento libero', startedAt: a.startedAt || Date.parse(a.date) || 0 };
    }

    // eccezioni di un giorno preciso (settimana scorsa e prossime 4 settimane): null = riposo solo quel giorno
    const overrides = {}, ov = st.overrides || {};
    for (let i = -7; i <= 28; i++) {
      const dt = new Date(); dt.setDate(dt.getDate() + i);
      const k = Store.dayKey(dt); const o = ov[k]; if (!o) continue;
      const r = !o.skip && o.routineId && routines.find(x => x.id === o.routineId);
      overrides[k] = r ? { id: r.id, name: r.name || 'Allenamento', time: o.time || '', count: (r.exercises || []).length, mins: estMinutes(r) } : null;
    }

    return { v: 1, name: (st.settings && st.settings.name) || '', schedule, overrides, sessions, active };
  }

  function push() {
    const GN = native();
    if (!GN) return;
    try {
      const p = GN.updateWidgets({ json: JSON.stringify(buildData()) });
      if (p && p.catch) p.catch(() => { });
    } catch (e) { console.warn('GFWidgets.push', e); }
  }

  // ---------- rotta di apertura: "workout?routineId=ab" -> App.navigate('workout', {routineId:'ab'}) ----------
  function applyRoute(route) {
    if (!route || !window.App) return;
    const i = route.indexOf('?');
    const name = (i < 0 ? route : route.slice(0, i)).replace(/^#?\/?/, '') || 'home';
    const params = Object.fromEntries(new URLSearchParams(i < 0 ? '' : route.slice(i + 1)));
    if (App.current) App.navigate(name, params);                      // app già avviata
    else location.hash = '#/' + name + (i < 0 ? '' : route.slice(i)); // avvio a freddo: la prima route() leggerà l'hash
  }

  function consumeRoute() {
    const GN = native();
    if (!GN || !GN.consumeRoute) return;
    try {
      const p = GN.consumeRoute();
      if (p && p.then) p.then(r => { if (r && r.route) applyRoute(r.route); }).catch(() => { });
    } catch (e) { }
  }

  window.GFWidgets = { buildData, push, consumeRoute };

  if (!native()) return;   // fuori da Android: nessun listener, nessun errore

  let timer = null;
  const later = () => { clearTimeout(timer); timer = setTimeout(push, 800); };
  if (window.Store && Store.on) Store.on(later);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(timer); push(); }   // esco dall'app: i widget si aggiornano subito
    else consumeRoute();
  });
  document.addEventListener('resume', consumeRoute);        // evento Capacitor/Cordova al ritorno in primo piano

  consumeRoute();                                           // avvio a freddo da un widget
  setTimeout(push, 600);                                    // dopo App.start
})();
