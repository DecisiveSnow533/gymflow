/* GymFlow — data layer. Tutti i pesi sono salvati SEMPRE in kg. */
(function () {
  const KEY = 'gymflow.v1';
  const DEFAULTS = () => ({
    v: 1,
    settings: { theme: 'light', accent: '#0A84FF', radius: 'lg', font: 'system', glass: true, unit: 'kg', restDefault: 90, restExercise: 120, haptics: true, sound: true, name: '' },
    // recupero: restDefault = tra le serie, restExercise = tra un esercizio e il successivo (secondi, 0 = nessun timer)
    routines: [],          // {id,name,color,notes,exercises:[{exId,sets,reps,weight,timed?,secs?,warm?}]} (vecchi campi rest/restNext ignorati)
    customExercises: [],   // {id,name,muscle,equipment,custom:true}
    schedule: {},          // chiave = getDay() "0".."6" (0=Dom) -> {routineId,time:"18:30",alarm:true,lead:30}  (piano che si ripete ogni settimana)
    overrides: {},         // chiave = "YYYY-MM-DD" -> {routineId,time,alarm,lead} (solo quel giorno) oppure {skip:true} (riposo solo quel giorno)
    sessions: [],          // vedi CONTRACT.md
    bodyweight: [],        // {date:"YYYY-MM-DD", kg}
    active: null           // allenamento in corso (vedi CONTRACT.md)
  });

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const s = JSON.parse(raw), d = DEFAULTS(); return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } }; }
    } catch (e) { console.warn('Store load', e); }
    return DEFAULTS();
  }

  let state = load();
  const subs = new Set();

  const Store = {
    get state() { return state; },
    save(reason = 'change') {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Store save', e); }
      subs.forEach(fn => { try { fn(state, reason); } catch (e) { console.error(e); } });
    },
    /** Sottoscrive i cambiamenti. Ritorna la funzione per annullare. */
    on(fn) { subs.add(fn); return () => subs.delete(fn); },
    uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },

    // ---------- esercizi ----------
    allExercises() { return [...(window.GF_EXERCISES || []), ...state.customExercises]; },
    exercise(id) { return this.allExercises().find(e => e.id === id) || { id, name: id, muscle: 'Altro', equipment: '' }; },
    /** l'esercizio di solito si misura a tempo (plank, cardio...) */
    isTimed(id) { return !!this.exercise(id).timed; },

    // ---------- sessioni ----------
    addSession(s) { state.sessions.push(s); state.sessions.sort((a, b) => b.date.localeCompare(a.date)); this.save('session'); },
    deleteSession(id) { state.sessions = state.sessions.filter(s => s.id !== id); this.save('session'); },
    /** Drop set (5.3): segmenti extra della serie dopo peso/ripetizioni principali, x.drops = [{weight (kg), reps}].
        Solo per serie a ripetizioni e non di riscaldamento: negli altri casi (e nei dati vecchi) → []. */
    setDrops(x) { return x && Array.isArray(x.drops) && x.type !== 'warmup' && !(x.sec && !x.reps) ? x.drops.filter(d => d && d.reps > 0) : []; },
    /** carico di UNA serie = peso × ripetizioni + ogni segmento drop (peso × ripetizioni). Non guarda done/tipo: lo decide chi somma */
    setVolume(x) { if (!x) return 0; return (x.weight || 0) * (x.reps || 0) + this.setDrops(x).reduce((t, d) => t + (d.weight || 0) * (d.reps || 0), 0); },
    // carico totale = somma di setVolume delle serie vere (il riscaldamento non conta, coerente con i confronti)
    sessionVolume(s) { return s.entries.reduce((t, e) => t + e.sets.reduce((u, x) => u + (x.done === false || x.type === 'warmup' ? 0 : this.setVolume(x)), 0), 0); },
    /** Storico di un esercizio, dal più recente: [{sessionId,date,sets:[...]}] */
    history(exId) {
      return [...state.sessions].sort((a, b) => b.date.localeCompare(a.date)).flatMap(s => {
        const sets = s.entries.filter(e => e.exId === exId).flatMap(e => e.sets.filter(x => x.done !== false));
        return sets.length ? [{ sessionId: s.id, date: s.date, sets }] : [];
      });
    },
    lastSets(exId) { const h = this.history(exId); return h.length ? h[0].sets : []; },
    /** Forza stimata (e1RM, kg) — record bilanciati (5.3.2).
        1 ripetizione = il peso stesso; 2–10 ripetizioni = media di Epley (w·(1 + r/30)) e Brzycki (w·36/(37 − r)), che a 10
        coincidono (×1,333); oltre 10 le ripetizioni in più contano sempre meno, con l'esponente della formula di Lombardi
        (w·r^0,10): stima(10) × (r/10)^0,10. Così 100 × 10 kg ≈ 16,8 kg (Epley puro: 43 kg), ma batte comunque 1 × 10,5 kg. */
    est1RM(w, r) {
      if (!w || !r || r < 1) return 0;
      if (r <= 1) return w;
      const k = n => (1 + n / 30 + 36 / (37 - n)) / 2;
      return r <= 10 ? w * k(r) : w * k(10) * Math.pow(r / 10, 0.1);
    },
    /** margine minimo per un nuovo record di forza stimata (+0,25%): niente record per l'arrotondamento */
    REC_GAIN: 0.0025,
    /** v batte il meglio precedente "best" (forza stimata)? */
    beats(v, best) { return v > (best || 0) * (1 + this.REC_GAIN) + 1e-6; },
    /** Record personali (kg): {weight, e1rm}; excludeSessionId per confrontare una sessione appena fatta */
    records(exId, excludeSessionId) {
      let weight = 0, e1rm = 0, bwReps = 0, sec = 0;   // bwReps = max ripetizioni a corpo libero (peso 0); sec = serie a tempo più lunga
      this.history(exId).forEach(h => { if (h.sessionId === excludeSessionId) return; h.sets.forEach(x => { if (x.type === 'warmup') return; if (x.sec && !x.reps) { sec = Math.max(sec, x.sec); return; } weight = Math.max(weight, x.weight || 0); e1rm = Math.max(e1rm, this.est1RM(x.weight, x.reps)); if (!x.weight) bwReps = Math.max(bwReps, x.reps || 0); }); });
      return { weight, e1rm, bwReps, sec };
    },
    /* ---------- record e segni (5.3.2) ----------
       Per ogni esercizio di un allenamento, confrontando con gli allenamenti PRIMA (dalla seconda volta, stessa misura):
       - pr     = RECORD vero (conta in "Nuovi record", elenco Record, +3 nel rank): forza stimata che batte la migliore di
                  almeno REC_GAIN; a corpo libero più ripetizioni; a tempo la serie più lunga;
       - heavy  = "Peso massimo": peso principale mai sollevato prima (anche 1 ripetizione). NON è un record;
       - reps   = "Più ripetizioni": più ripetizioni di ogni serie precedente fatta con lo stesso peso o di più. NON è un record.
       Riscaldamento, serie non fatte e segmenti dei drop set non contano. */
    _acc() { return { r: false, t: false, w: 0, e1: 0, bw: 0, sec: 0, sets: [] }; },
    _feed(a, y) {   // aggiunge una serie al "meglio precedente"
      if (!y || y.done === false || y.type === 'warmup') return;
      if (y.sec && !y.reps) { a.t = true; a.sec = Math.max(a.sec, y.sec); return; }
      if (!y.reps) return;
      a.r = true;
      if (y.weight) { a.w = Math.max(a.w, y.weight); a.e1 = Math.max(a.e1, this.est1RM(y.weight, y.reps)); a.sets.push([y.weight, y.reps]); }
      else a.bw = Math.max(a.bw, y.reps);
    },
    _mark(a, sets) {   // segni di un esercizio (tutte le sue serie in questo allenamento) rispetto al meglio precedente a
      const m = { pr: false, heavy: false, reps: false };
      sets.forEach(y => {
        if (!y || y.done === false || y.type === 'warmup') return;
        if (y.sec && !y.reps) { if (a.t && y.sec > a.sec) m.pr = true; return; }
        if (!y.reps || !a.r) return;
        if (!y.weight) { if (y.reps > a.bw) m.pr = true; return; }
        if (this.beats(this.est1RM(y.weight, y.reps), a.e1)) m.pr = true;
        if (y.weight > a.w + 1e-6) m.heavy = true;
        else {
          let top = 0;
          a.sets.forEach(p => { if (p[0] >= y.weight - 1e-6 && p[1] > top) top = p[1]; });
          if (top && y.reps > top) m.reps = true;
        }
      });
      return m;
    },
    _marksOf(s, accs) {   // {exId: {pr, heavy, reps}} per gli esercizi della sessione s; accs = {exId: meglio precedente}
      const by = {};
      (s.entries || []).forEach(e => { if (e && Array.isArray(e.sets)) (by[e.exId] = by[e.exId] || []).push(...e.sets); });
      const out = {};
      Object.keys(by).forEach(id => { out[id] = this._mark(accs[id] || this._acc(), by[id]); });
      return { out, by };
    },
    /** segni di un allenamento: {exId: {pr, heavy, reps}}. before = sessioni precedenti (default: quelle salvate prima di s) */
    sessionMarks(s, before) {
      if (!s) return {};
      if (!before) before = state.sessions.filter(x => x.id !== s.id && x.date < s.date);
      const accs = {};
      before.forEach(h => (h.entries || []).forEach(e => { if (!e || !Array.isArray(e.sets)) return; const a = accs[e.exId] || (accs[e.exId] = this._acc()); e.sets.forEach(y => this._feed(a, y)); }));
      return this._marksOf(s, accs).out;
    },
    /** Esercizi in cui la sessione ha stabilito un RECORD (vedi sopra). La prima volta che si fa un esercizio non c'è nulla
        da battere: serve almeno una sessione precedente con una serie vera completata dello stesso tipo (a tempo / a ripetizioni). */
    sessionPRs(s, before) {
      const m = this.sessionMarks(s, before || []);
      return (s.entries || []).map(e => e.exId).filter((id, i, arr) => arr.indexOf(id) === i && m[id] && m[id].pr);
    },
    /** segni di un esercizio in ogni allenamento: {sessionId: {pr, heavy, reps}} (un passaggio cronologico) */
    exerciseMarks(exId) {
      const a = this._acc(), out = {};
      [...state.sessions].sort((x, y) => x.date.localeCompare(y.date)).forEach(s => {
        const sets = (s.entries || []).filter(e => e && e.exId === exId && Array.isArray(e.sets)).flatMap(e => e.sets);
        if (!sets.length) return;
        out[s.id] = this._mark(a, sets);
        sets.forEach(y => this._feed(a, y));
      });
      return out;
    },
    /** Ricalcola s.prs di tutte le sessioni in ordine cronologico (una tantum quando cambiano le regole;
        prsV3: niente record la prima volta; prsV4: record bilanciati 5.3.2, il solo peso più alto non è più un record) */
    recomputePRs(silent) {
      const asc = [...state.sessions].sort((a, b) => a.date.localeCompare(b.date)), accs = {};
      asc.forEach(s => {
        const r = this._marksOf(s, accs);
        s.prs = (s.entries || []).map(e => e.exId).filter((id, i, arr) => arr.indexOf(id) === i && r.out[id] && r.out[id].pr);
        Object.keys(r.by).forEach(id => { const a = accs[id] || (accs[id] = this._acc()); r.by[id].forEach(y => this._feed(a, y)); });
      });
      state.settings.prsV2 = true; state.settings.prsV3 = true; state.settings.prsV4 = true;
      if (!silent) this.save('change');
    },

    // ---------- piano: cosa c'è in una data ----------
    /** Allenamento previsto in una data: prima l'eccezione di quel giorno, poi il piano settimanale. Ritorna {routineId,time,alarm,lead,once?} o null (riposo). */
    entryOn(date) {
      const d = new Date(date), o = state.overrides && state.overrides[this.dayKey(d)];
      if (o) return o.skip || !o.routineId ? null : { ...o, once: true };
      const e = state.schedule && state.schedule[String(d.getDay())];
      return e && e.routineId ? e : null;
    },
    /** Imposta l'allenamento di un solo giorno. entry = {routineId,time,alarm,lead} | 'rest' (riposo solo quel giorno) | null (torna al piano settimanale) */
    setOverride(date, entry) {
      state.overrides = state.overrides || {}; const k = this.dayKey(date);
      if (entry === null || entry === undefined) delete state.overrides[k];
      else state.overrides[k] = entry === 'rest' ? { skip: true } : { routineId: entry.routineId, time: entry.time || '18:00', alarm: !!entry.alarm, lead: entry.lead || 0 };
      this.pruneOverrides(); this.save('change');
    },
    hasOverride(date) { return !!(state.overrides && state.overrides[this.dayKey(date)]); },
    /** Toglie le eccezioni più vecchie di 14 giorni */
    pruneOverrides() {
      if (!state.overrides) return; const lim = this.dayKey(new Date(Date.now() - 14 * 864e5));
      Object.keys(state.overrides).forEach(k => { if (k < lim) delete state.overrides[k]; });
    },
    /** Esiste almeno un allenamento previsto (settimanale o di un giorno preciso)? */
    hasAnyPlan() {
      const ok = e => e && e.routineId && state.routines.some(r => r.id === e.routineId);
      return Object.values(state.schedule || {}).some(ok) || Object.values(state.overrides || {}).some(ok);
    },

    // ---------- unità ----------
    unit() { return state.settings.unit === 'lb' ? 'lb' : 'kg'; },
    toDisplay(kg) { if (kg == null) return 0; return this.unit() === 'lb' ? Math.round(kg * 2.20462 * 10) / 10 : Math.round(kg * 100) / 100; },
    fromDisplay(v) { v = parseFloat(String(v).replace(',', '.')) || 0; return this.unit() === 'lb' ? Math.round(v / 2.20462 * 100) / 100 : v; },

    // ---------- date ----------
    dayKey(d = new Date()) { d = new Date(d); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
    /** Lunedì 00:00 della settimana di d */
    startOfWeek(d = new Date()) { d = new Date(d); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; },

    // ---------- backup ----------
    exportJSON() { return JSON.stringify(state, null, 2); },
    importJSON(str) { const s = JSON.parse(str); if (!s || typeof s !== 'object' || !Array.isArray(s.sessions)) throw new Error('File non valido'); const d = DEFAULTS(); state = { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } }; if (!state.settings.prsV4) try { this.recomputePRs(true); } catch (e) { console.warn('PR', e); } this.save('import'); },
    reset() { state = DEFAULTS(); this.save('reset'); }
  };
  window.Store = Store;
  // migrazione 5.3.2 (prsV4): i record salvati si ricalcolano con le regole bilanciate (una volta sola)
  try { if (!state.settings.prsV4 && state.sessions && state.sessions.length) Store.recomputePRs(); } catch (e) { console.warn('PR', e); }
})();
