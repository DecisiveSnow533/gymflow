/* GymFlow — dati demo: 3 routine, piano settimanale, ~20 settimane di sessioni (alcuni esercizi solo nelle ultime settimane:
   così i rank dei muscoli sono vari), peso corporeo delle ultime 8 settimane.
   GF_DEMO.load() sostituisce routine/piano/sessioni/peso (idempotente). GF_DEMO.clear() li rimuove. */
(function () {
  // PRNG deterministico (mulberry32): stessi dati a ogni caricamento
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const roundTo = (x, step) => Math.round(x / step) * step;
  const clean = x => Math.round(x * 100) / 100;

  // Modelli degli esercizi: slug, muscolo (per il fallback), serie, ripetizioni, carico iniziale (kg), passo, riscaldamento
  // since = settimane da cui l'esercizio è in scheda (assente = da sempre): polpacci e addome arrivati da poco
  const WEEKS = 20;
  const PLAN = [
    { id: 'demo-push', name: 'Push', color: '#FF9F0A', day: 1, notes: 'Petto, spalle e tricipiti.', ex: [
      { slug: 'panca-piana', muscle: 'Petto', sets: 4, reps: 8, w: 62.5, step: 2.5, warm: true, rest: 120 },
      { slug: 'panca-inclinata-manubri', muscle: 'Petto', sets: 3, reps: 10, w: 20, step: 2, rest: 90 },
      { slug: 'croci-cavi', muscle: 'Petto', sets: 3, reps: 12, w: 12.5, step: 2.5, rest: 60, since: 14 },
      { slug: 'military-press', muscle: 'Spalle', sets: 3, reps: 10, w: 35, step: 2.5, rest: 90 },
      { slug: 'alzate-laterali', muscle: 'Spalle', sets: 3, reps: 12, w: 7, step: 1, rest: 60, since: 12 },
      { slug: 'french-press', muscle: 'Tricipiti', sets: 3, reps: 12, w: 25, step: 2.5, rest: 75 }
    ] },
    { id: 'demo-pull', name: 'Pull', color: '#30D158', day: 3, notes: 'Schiena e bicipiti.', ex: [
      { slug: 'trazioni', muscle: 'Schiena', sets: 4, reps: 6, w: 2.5, step: 2.5, rest: 120 },
      { slug: 'lat-machine', muscle: 'Schiena', sets: 4, reps: 10, w: 47.5, step: 2.5, rest: 90 },
      { slug: 'rematore-bilanciere', muscle: 'Schiena', sets: 4, reps: 8, w: 52.5, step: 2.5, rest: 90 },
      { slug: 'face-pull', muscle: 'Schiena', sets: 3, reps: 15, w: 17.5, step: 2.5, rest: 60, since: 10 },
      { slug: 'curl-manubri', muscle: 'Bicipiti', sets: 3, reps: 12, w: 12, step: 1, rest: 60 }
    ] },
    { id: 'demo-legs', name: 'Legs', color: '#BF5AF2', day: 5, notes: 'Gambe e glutei.', ex: [
      { slug: 'squat', muscle: 'Quadricipiti', sets: 4, reps: 8, w: 70, step: 2.5, warm: true, rest: 150 },
      { slug: 'stacco-da-terra', muscle: 'Femorali', sets: 3, reps: 5, w: 90, step: 2.5, warm: true, rest: 150 },
      { slug: 'leg-press', muscle: 'Quadricipiti', sets: 3, reps: 12, w: 140, step: 5, rest: 90 },
      { slug: 'leg-curl-sdraiato', muscle: 'Femorali', sets: 3, reps: 12, w: 30, step: 2.5, rest: 75, since: 8 },
      { slug: 'calf-raise-in-piedi', muscle: 'Polpacci', sets: 3, reps: 15, w: 50, step: 5, rest: 60, since: 5 },
      { slug: 'plank', muscle: 'Addome', sets: 3, secs: 40, timed: true, rest: 60, since: 6 }
    ] }
  ];

  /** Trova un id valido nel catalogo (o lo slug se il catalogo non c'è ancora). */
  function resolveId(slug, muscle, used) {
    const cat = window.GF_EXERCISES || [];
    if (!cat.length) return slug;
    let e = cat.find(x => x.id === slug && !used.has(x.id));
    if (!e) { const first = slug.split('-')[0]; e = cat.find(x => x.muscle === muscle && x.id.indexOf(first) === 0 && !used.has(x.id)); }
    if (!e) e = cat.find(x => x.muscle === muscle && !used.has(x.id));
    if (!e) e = cat.find(x => !used.has(x.id));
    const id = e ? e.id : slug;
    used.add(id);
    return id;
  }

  function buildSession(routine, tpl, date, weekIdx, rand) {
    const factor = 1 + 0.014 * weekIdx;
    const bad = rand() < 0.12 ? 0.975 : 1;
    const entries = routine.ex.filter(t => !t.since || weekIdx >= WEEKS - t.since).map(t => {
      const exId = t.exId;
      if (t.timed) {   // serie a tempo (plank): qualche secondo in più ogni settimana
        const sec = Math.round((t.secs + 2.5 * (weekIdx - (WEEKS - t.since)) + (rand() - 0.5) * 6) / 5) * 5;
        const sets = [];
        for (let i = 0; i < t.sets; i++) sets.push({ reps: 0, weight: 0, done: true, type: 'normal', sec: Math.max(20, sec - (i === t.sets - 1 && rand() < 0.5 ? 5 : 0)) });
        return { exId, timed: true, sets };
      }
      const top = Math.max(t.step === 1 ? 1 : 0, roundTo(t.w * factor * bad + (rand() - 0.5) * t.step, t.step));
      const sets = [];
      if (t.warm) sets.push({ reps: 8, weight: clean(roundTo(top * 0.5, 2.5)), done: true, type: 'warmup' });
      for (let i = 0; i < t.sets; i++) {
        let reps = t.reps;
        if (i > 0 && rand() < 0.4) reps -= 1;
        if (i === t.sets - 1 && rand() < 0.5) reps -= 1;
        if (i === 0 && rand() < 0.2) reps += 1;
        sets.push({ reps: Math.max(1, reps), weight: clean(top), done: true, type: 'normal' });
      }
      return { exId, sets };
    });
    const start = new Date(date);
    start.setHours(18, 30 + Math.floor(rand() * 25), 0, 0);
    const durationSec = Math.round((3000 + rand() * 1800) / 10) * 10;
    const s = {
      id: Store.uid() + '-' + Math.floor(rand() * 1e6).toString(36),
      date: start.toISOString(),
      end: new Date(start.getTime() + durationSec * 1000).toISOString(),
      durationSec, routineId: routine.id, name: routine.name,
      note: rand() < 0.1 ? 'Ottime sensazioni, carichi scorrevoli.' : '',
      entries, volume: 0, prs: []
    };
    s.volume = Store.sessionVolume(s);
    return s;
  }

  function load() {
    const rand = rng(20261202);
    const used = new Set();
    const routines = PLAN.map(p => {
      const local = new Set();
      const ex = p.ex.map(t => Object.assign({}, t, { exId: resolveId(t.slug, t.muscle, local) }));
      ex.forEach(t => used.add(t.exId));
      return { id: p.id, name: p.name, color: p.color, notes: p.notes, day: p.day, ex };
    });

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const monday0 = Store.startOfWeek(today);
    const sessions = [];
    for (let w = WEEKS - 1; w >= 0; w--) {
      routines.forEach(r => {
        const date = new Date(monday0); date.setDate(date.getDate() - w * 7 + (r.day - 1));
        if (date >= today) return;
        if (!(w === WEEKS - 1 && r.day === 1) && rand() < 0.13) return; // qualche salto
        sessions.push(buildSession(r, null, date, WEEKS - 1 - w, rand));
      });
    }

    // PR: stesse regole dell'app (Store.sessionPRs: dalla seconda volta, anche le serie a tempo)
    const best = {};
    sessions.sort((a, b) => a.date.localeCompare(b.date)).forEach((s, i, arr) => {
      if (Store.sessionPRs) { s.prs = Store.sessionPRs(s, arr.slice(0, i)); return; }
      s.entries.forEach(e => {
        let e1 = 0;
        e.sets.forEach(x => { if (x.type !== 'warmup') e1 = Math.max(e1, Store.est1RM(x.weight, x.reps)); });
        if (best[e.exId] && e1 > best[e.exId] + 0.01) s.prs.push(e.exId);
        best[e.exId] = Math.max(best[e.exId] || 0, e1);
      });
    });
    sessions.sort((a, b) => b.date.localeCompare(a.date));

    const lastFactor = 1 + 0.014 * (WEEKS - 1);
    const st = Store.state;
    st.routines = routines.map(r => ({
      id: r.id, name: r.name, color: r.color, notes: r.notes,
      exercises: r.ex.map(t => t.timed
        ? { exId: t.exId, sets: t.sets, reps: 0, weight: 0, timed: true, secs: t.secs + 5 * Math.round(t.since / 2), rest: t.rest }
        : { exId: t.exId, sets: t.sets, reps: t.reps, weight: clean(roundTo(t.w * lastFactor, t.step)), rest: t.rest })
    }));
    st.schedule = {};
    routines.forEach(r => { st.schedule[String(r.day)] = { routineId: r.id, time: '18:30', alarm: true, lead: 30 }; });
    st.sessions = sessions;

    const bw = [];
    for (let w = 8; w >= 0; w--) {
      const d = new Date(monday0); d.setDate(d.getDate() - w * 7);
      if (d >= today) continue;
      const kg = 82 - 2.5 * ((8 - w) / 8) + (rand() - 0.5) * 0.5;
      bw.push({ date: Store.dayKey(d), kg: Math.round(kg * 10) / 10 });
    }
    st.bodyweight = bw;
    st.settings.onboarded = true;
    Store.save('import');
  }

  function clear() {
    const st = Store.state;
    st.sessions = []; st.routines = []; st.schedule = {}; st.bodyweight = [];
    Store.save('change');
  }

  window.GF_DEMO = { load, clear };
})();
