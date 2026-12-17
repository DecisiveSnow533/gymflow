/* GymFlow — dati per i widget Android e rotta di apertura (tocco su un widget).
   Si attiva SOLO dentro l'app nativa (Capacitor + plugin GymNative); nel browser buildData() funziona ma push() non fa nulla.

   Formato inviato al lato nativo (WidgetsHelper.java calcola da solo oggi / prossimo / settimana / costanza, così i widget
   restano corretti dopo mezzanotte anche senza aprire l'app):
   {"v":1, "name":"Marco",
    "schedule":{"0":null,"1":{"id":"ab","name":"Push","time":"18:30","count":6,"mins":40}, ...},   // chiave = Date.getDay(), 0 = Dom
    "sessions":["2026-12-02", ...],                                                                  // data locale di OGNI sessione salvata (ultimi ~400 gg)
    "active":{"name":"Push","startedAt":1700000000000} | null,
    "look":{"mode":"light|dark|auto","light":{a,a2,l,on,t,b},"dark":{…}}}                              // colori dell'app (Theme.palette)
   v5.4: ogni allenamento porta anche "icon" (interno dell'SVG 24x24 dell'icona della scheda) e "ex" (primi esercizi: [nome, "4 × 8"]).
   v5.5: "rank" (rank atleta + colore di ogni muscolo) e "vol" (carico per giorno, ultime 9 settimane, nell'unità scelta). */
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

  /** un allenamento in programma, con l'icona della scheda e i primi esercizi (li mostra il widget grande, come la Home) */
  function entry(r, time) {
    const out = { id: r.id, name: r.name || 'Allenamento', time: time || '', count: (r.exercises || []).length, mins: estMinutes(r) };
    try {
      out.icon = App.routineIcon(r, 24).replace(/^<svg[^>]*>|<\/svg>$/g, '');
      out.ex = (r.exercises || []).slice(0, 4).map(e => [Store.exercise(e.exId).name, (e.sets || 3) + (e.timed ? ' × ' + (e.secs || 30) + 's' : ' × ' + (e.reps || 10))]);
    } catch (e) { }
    return out;
  }
  /** aspetto dell'app: i widget usano lo stesso accento e lo stesso tema ("auto" = segue il telefono) */
  function look() {
    try {
      const t = ((Store.state || {}).settings || {}).theme;
      return { mode: t === 'light' || t === 'dark' ? t : 'auto', light: Theme.palette('light'), dark: Theme.palette('dark') };
    } catch (e) { return null; }
  }

  /** rank atleta e colori dei muscoli (widget "Rank"): stessi calcoli della pagina Rank */
  function rank() {
    try {
      const G = window.GF_RANKS, o = G.overall(), body = {}, all = G.list(null, true);
      all.forEach(m => { body[m.muscleId] = [m.rank.color, m.rank.color2]; });
      const top = all.filter(m => m.points > 0).slice(0, 3).map(m => [m.label, m.rank.name, m.rank.color, m.rank.color2]);
      return { name: o.name, tier: o.tierId, div: o.div || 0, c1: o.color, c2: o.color2, p: +o.progress.toFixed(3), next: o.nextName || '', miss: o.nextAt ? Math.max(1, Math.ceil(o.nextAt - o.points)) : 0, body, top };
    } catch (e) { return null; }
  }
  /** carico sollevato giorno per giorno (widget "Volume"): le settimane le somma il lato nativo, così resta giusto anche dopo lunedì */
  function volume() {
    const days = {}, from = Date.now() - 64 * 86400000;
    ((Store.state || {}).sessions || []).forEach(s => {
      const t = Date.parse(s && s.date); if (!isFinite(t) || t < from) return;
      const k = Store.dayKey(new Date(t)); days[k] = (days[k] || 0) + (Store.sessionVolume(s) || 0);
    });
    Object.keys(days).forEach(k => { days[k] = Math.round(Store.toDisplay(days[k])); });
    return { unit: Store.unit(), days };
  }

  function buildData() {
    const st = (window.Store && Store.state) || {};
    const routines = st.routines || [];
    const sch = st.schedule || {};

    const schedule = {};
    for (let d = 0; d < 7; d++) {
      const e = sch[d] || sch[String(d)];
      const r = e && routines.find(x => x.id === e.routineId);
      schedule[d] = r ? entry(r, e.time) : null;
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
      overrides[k] = r ? entry(r, o.time) : null;
    }

    return { v: 1, name: (st.settings && st.settings.name) || '', schedule, overrides, sessions, active, look: look(), rank: rank(), vol: volume() };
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
