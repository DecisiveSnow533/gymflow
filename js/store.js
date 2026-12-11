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
    est1RM(w, r) { return !w || !r ? 0 : r === 1 ? w : w * (1 + r / 30); },
    /** Record personali (kg): {weight, e1rm}; excludeSessionId per confrontare una sessione appena fatta */
    records(exId, excludeSessionId) {
      let weight = 0, e1rm = 0, bwReps = 0, sec = 0;   // bwReps = max ripetizioni a corpo libero (peso 0); sec = serie a tempo più lunga
      this.history(exId).forEach(h => { if (h.sessionId === excludeSessionId) return; h.sets.forEach(x => { if (x.type === 'warmup') return; if (x.sec && !x.reps) { sec = Math.max(sec, x.sec); return; } weight = Math.max(weight, x.weight || 0); e1rm = Math.max(e1rm, this.est1RM(x.weight, x.reps)); if (!x.weight) bwReps = Math.max(bwReps, x.reps || 0); }); });
      return { weight, e1rm, bwReps, sec };
    },
    /** Esercizi in cui la sessione ha stabilito un record. La prima volta che si fa un esercizio non c'è nulla da battere:
        serve almeno una sessione precedente con una serie vera completata dello stesso tipo (a tempo / a ripetizioni). */
    sessionPRs(s, before) {
      const out = [];
      s.entries.forEach(e => {
        let bw = 0, be = 0, br = 0, bs = 0, hit = false, prevT = false, prevR = false;   // prevT/prevR = già fatto prima (a tempo / a ripetizioni)
        before.forEach(h => h.entries.filter(x => x.exId === e.exId).forEach(x => x.sets.forEach(y => {
          if (y.done === false || y.type === 'warmup') return;
          if (y.sec && !y.reps) { prevT = true; bs = Math.max(bs, y.sec); return; }
          if (y.reps) prevR = true;
          bw = Math.max(bw, y.weight || 0); be = Math.max(be, this.est1RM(y.weight, y.reps)); if (!y.weight) br = Math.max(br, y.reps || 0);
        })));
        e.sets.forEach(y => {
          if (y.done === false || y.type === 'warmup') return;
          if (y.sec && !y.reps) { if (prevT && y.sec > bs) { hit = true; bs = y.sec; } return; }   // serie a tempo: record = più lunga
          if (!y.reps || !prevR) return;
          if (y.weight) { const v = this.est1RM(y.weight, y.reps); if (y.weight > bw + 1e-6 || v > be + 1e-6) { hit = true; bw = Math.max(bw, y.weight); be = Math.max(be, v); } }
          else if (y.reps > br) { hit = true; br = y.reps; }
        });
        if (hit && !out.includes(e.exId)) out.push(e.exId);
      });
      return out;
    },
    /** Ricalcola s.prs di tutte le sessioni in ordine cronologico (una tantum, per i dati salvati prima della correzione;
        prsV3: niente record la prima volta che si fa un esercizio) */
    recomputePRs() {
      const asc = [...state.sessions].sort((a, b) => a.date.localeCompare(b.date));
      asc.forEach((s, i) => { s.prs = this.sessionPRs(s, asc.slice(0, i)); });
      state.settings.prsV2 = true; state.settings.prsV3 = true; this.save('change');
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
    importJSON(str) { const s = JSON.parse(str); if (!s || typeof s !== 'object' || !Array.isArray(s.sessions)) throw new Error('File non valido'); const d = DEFAULTS(); state = { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } }; this.save('import'); },
    reset() { state = DEFAULTS(); this.save('reset'); }
  };
  window.Store = Store;
})();
