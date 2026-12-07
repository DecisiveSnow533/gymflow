/* GymFlow — vista "workout": avvio, allenamento in corso, riepilogo. */
(function () {
  const { h, icon, fmt } = App;
  const ic = (n, s = 20) => h('span', { class: 'icon', html: icon(n, s) });
  const unit = () => Store.unit();
  const wDisp = kg => Store.toDisplay(kg || 0);
  const numStr = v => (!v || isNaN(v)) ? '' : String(Math.round(v * 100) / 100).replace('.', ',');
  const wTxt = kg => fmt.num(wDisp(kg), 1) + ' ' + unit();
  const volTxt = kg => fmt.num(wDisp(kg), 0) + ' ' + unit();
  // recupero: solo nelle impostazioni, letto al momento in cui si completa la serie. 0 = nessun timer
  const restSetting = (key, def) => { const v = parseInt(Store.state.settings[key], 10); return Number.isFinite(v) && v >= 0 ? v : def; };
  const restSets = () => restSetting('restDefault', 90);        // tra le serie dello stesso esercizio
  const restExercise = () => restSetting('restExercise', 120);  // tra un esercizio e il successivo
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mmss = s => fmt.time(s);
  // serie a tempo: nel campo si scrivono solo cifre, come su un timer ("130" = 1:30)
  const secStr = s => s > 0 ? fmt.time(s) : '';
  const digitsToSec = d => { d = String(d || '').replace(/\D/g, '').slice(-4); if (!d) return 0; const n = d.padStart(3, '0'); return (parseInt(n.slice(0, -2), 10) || 0) * 60 + (parseInt(n.slice(-2), 10) || 0); };
  const digitsView = d => { d = String(d || '').replace(/\D/g, '').replace(/^0+/, '').slice(-4); if (!d) return ''; const n = d.padStart(3, '0'); return (parseInt(n.slice(0, -2), 10) || 0) + ':' + n.slice(-2); };
  /** "60 kg × 8", "8 rip.", "0:45", "20 kg × 0:45" */
  const setLabel = (s, withUnit) => {
    const w = s.weight ? fmt.num(wDisp(s.weight), 1) + (withUnit ? ' ' + unit() : '') : '';
    if (s.sec && !s.reps) return w ? w + ' × ' + fmt.time(s.sec) : fmt.time(s.sec);
    return w ? w + ' × ' + (s.reps || 0) : (s.reps || 0) + ' rip.';
  };

  function ago(iso) {
    if (!iso) return null;
    const d = new Date(iso), t = new Date();
    d.setHours(0, 0, 0, 0); t.setHours(0, 0, 0, 0);
    const n = Math.round((t - d) / 864e5);
    if (n <= 0) return 'oggi'; if (n === 1) return 'ieri'; if (n < 14) return n + ' giorni fa';
    if (n < 60) return Math.round(n / 7) + ' settimane fa';
    return fmt.date(iso, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  const lastDone = routineId => { const s = Store.state.sessions.find(x => x.routineId === routineId); return s ? s.date : null; };

  // ---------------------------------------------------------------- creazione allenamento
  /** o = {timed, secs, warm (n. serie di riscaldamento)}. Il recupero non è più per esercizio: vedi restSets / restExercise */
  function entryFrom(exId, n, reps, weight, o) {
    o = o || {};
    const timed = o.timed != null ? !!o.timed : Store.isTimed(exId);
    const hist = Store.lastSets(exId);
    const last = hist.filter(s => s.type !== 'warmup' && (timed ? s.sec > 0 && !s.reps : s.reps > 0));
    const lastW = hist.filter(s => s.type === 'warmup');
    const work = [];
    for (let i = 0; i < (n || 3); i++) {
      const ls = last.length ? (last[i] || last[last.length - 1]) : null;
      const st = { reps: timed ? 0 : (ls ? ls.reps : (reps || 0)), weight: ls ? ls.weight : (weight || 0), done: false, type: 'normal' };
      if (timed) st.sec = ls ? ls.sec : (o.secs || (Store.exercise(exId).muscle === 'Cardio' ? 600 : 30));
      work.push(st);
    }
    // serie di riscaldamento previste nella scheda: carico a salire (40% -> 70% della prima serie), oppure quelle della volta scorsa
    const nW = Math.max(0, Math.min(5, parseInt(o.warm, 10) || 0)), warm = [];
    const top = work[0] ? work[0].weight : 0, stepW = unit() === 'lb' ? 5 : 2.5;
    for (let k = 0; k < nW; k++) {
      const lw = lastW.length >= nW ? lastW[k] : null;
      const pct = nW === 1 ? 0.5 : 0.4 + 0.3 * k / (nW - 1);
      const w = lw ? lw.weight : (top ? Store.fromDisplay(Math.max(0, Math.round(wDisp(top) * pct / stepW) * stepW)) : 0);
      const st = { reps: timed ? 0 : (lw && lw.reps ? lw.reps : Math.max(5, Math.min(12, (work[0] && work[0].reps) || reps || 10))), weight: w, done: false, type: 'warmup' };
      if (timed) st.sec = lw && lw.sec ? lw.sec : Math.max(10, Math.round(((work[0] && work[0].sec) || 30) / 2));
      warm.push(st);
    }
    const e = { exId, note: '', sets: warm.concat(work) };
    if (timed) e.timed = true;
    return e;
  }

  function startWorkout(routine) {
    Store.state.active = {
      id: Store.uid(), date: new Date().toISOString(), startedAt: Date.now(),
      routineId: routine ? routine.id : null, name: routine ? routine.name : 'Allenamento libero', note: '',
      entries: routine ? (routine.exercises || []).map(re => entryFrom(re.exId, re.sets, re.reps, re.weight, { timed: re.timed, secs: re.secs, warm: re.warm })) : []
    };
    Store.save('active');
  }

  // ---------------------------------------------------------------- utilità UI
  function menuSheet(title, items) {
    let sh;
    const list = h('div', { class: 'list wk-menu' }, items.filter(Boolean).map(it =>
      h('button', {
        class: 'list-item' + (it.danger ? ' wk-danger' : ''), type: 'button', disabled: it.disabled,
        onClick: () => { sh.close(); setTimeout(it.onClick, 80); }
      }, h('span', { class: 'li-icon' }, ic(it.icon || 'dots', 20)), h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, it.label)), it.sub ? h('span', { class: 'li-trailing muted' }, it.sub) : null)));
    sh = App.sheet({ title, body: list, actions: [{ label: 'Chiudi', kind: 'ghost' }] });
    return sh;
  }

  function textSheet({ title, value, multiline, placeholder, onSave }) {
    const f = multiline ? h('textarea', { class: 'input wk-ta', rows: 4, placeholder }) : h('input', { class: 'input', type: 'text', placeholder });
    f.value = value || '';
    App.sheet({ title, body: f, actions: [{ label: 'Salva', kind: 'primary', onClick: () => { onSave(f.value.trim()); } }, { label: 'Annulla', kind: 'ghost' }] });
    setTimeout(() => { try { f.focus(); } catch (e) { } }, 380);
  }

  function pick(opts) {
    if (typeof App.pickExercise === 'function') return App.pickExercise(opts);
    // fallback minimale se il selettore del PIANO non è disponibile
    const chosen = new Set(opts.selected || []);
    const q = h('input', { class: 'input', type: 'text', placeholder: 'Cerca esercizio…' });
    const list = h('div', { class: 'list wk-menu' });
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      list.replaceChildren(...Store.allExercises().filter(e => !t || (e.name + ' ' + e.muscle).toLowerCase().includes(t)).slice(0, 60).map(e =>
        h('button', {
          class: 'list-item', type: 'button', onClick: () => {
            if (!opts.multi) { sh.close(); opts.onPick([e.id]); return; }
            chosen.has(e.id) ? chosen.delete(e.id) : chosen.add(e.id); draw();
          }
        }, h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, e.name), h('span', { class: 'li-sub' }, e.muscle || '')),
          chosen.has(e.id) ? h('span', { class: 'li-trailing' }, ic('check', 18)) : null)));
    };
    q.addEventListener('input', draw); draw();
    const sh = App.sheet({
      title: opts.title || 'Esercizi', body: h('div', { class: 'stack' }, q, list),
      actions: opts.multi ? [{ label: 'Aggiungi', kind: 'primary', onClick: () => { opts.onPick([...chosen]); } }, { label: 'Annulla', kind: 'ghost' }] : [{ label: 'Annulla', kind: 'ghost' }]
    });
  }

  // ---------------------------------------------------------------- calcolatore dischi
  function platesSheet(startKg) {
    const lb = unit() === 'lb';
    const plates = lb ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25];
    const bars = lb ? [45, 35, 25] : [20, 15, 10];
    let bar = bars[0];
    let w = startKg > 0 ? wDisp(startKg) : (lb ? 135 : 60);
    const step = lb ? 5 : 2.5;
    const input = h('input', { class: 'wk-in num', type: 'text', inputMode: 'decimal', 'aria-label': 'Peso totale' });
    const visual = h('div', { class: 'wk-bar-vis' });
    const summary = h('div', { class: 'wk-plate-list' });
    const note = h('div', { class: 'wk-plate-note muted' });

    const calc = () => {
      let rem = (w - bar) / 2; const out = [];
      if (rem < 0) return { out, rem: 0, under: true };
      plates.forEach((p, i) => { const n = Math.floor(rem / p + 1e-9); if (n > 0) { out.push({ p, n, i }); rem -= n * p; } });
      return { out, rem: Math.round(rem * 100) / 100, under: false };
    };
    const draw = () => {
      input.value = numStr(w);
      const { out, rem, under } = calc();
      const sleeve = h('div', { class: 'wk-sleeve' });
      out.forEach(o => { for (let k = 0; k < o.n; k++) sleeve.append(h('div', { class: 'wk-plate wk-pl-' + o.i, style: `height:${28 + (plates.length - o.i) * 9}px`, title: o.p + ' ' + unit() })); });
      visual.replaceChildren(h('div', { class: 'wk-barbell' }, h('div', { class: 'wk-bar-end' }), h('div', { class: 'wk-collar' }), sleeve, h('div', { class: 'wk-bar-tip' })));
      summary.replaceChildren(...(out.length ? out.map(o => h('div', { class: 'wk-plate-chip' }, h('span', { class: 'wk-dot wk-pl-' + o.i }), h('b', {}, o.n + ' × ' + fmt.num(o.p, 2)), h('span', { class: 'muted' }, ' ' + unit()))) : [h('div', { class: 'muted' }, under ? 'Il peso è inferiore al bilanciere.' : 'Solo bilanciere.')]));
      note.textContent = under ? '' : ('Per lato' + (rem > 0.01 ? ` · mancano ${fmt.num(rem * 2, 2)} ${unit()} (dischi non disponibili)` : ' · peso esatto') + ` · bilanciere ${bar} ${unit()}`);
    };
    const bump = d => { w = Math.min(999, Math.max(0, Math.round((w + d * step) * 100) / 100)); draw(); };
    input.addEventListener('focus', () => setTimeout(() => { try { input.select(); } catch (e) { } }, 0));
    input.addEventListener('input', () => {
      const v = input.value.replace(/[^0-9.,]/g, '');   // solo cifre: niente "abc", "1e5", "-5"
      w = Math.min(999, parseFloat(v.replace(',', '.')) || 0);
      draw(); input.value = v;
    });
    const barChips = h('div', { class: 'wk-chips' }, bars.map(b => {
      const c = h('button', { class: 'chip' + (b === bar ? ' active' : ''), type: 'button', onClick: () => { bar = b; barChips.querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === c)); draw(); } }, b + ' ' + unit());
      return c;
    }));
    const body = h('div', { class: 'stack wk-plates' },
      h('div', { class: 'wk-plate-top' },
        h('button', { class: 'btn secondary wk-stepbtn', type: 'button', onClick: () => bump(-1), 'aria-label': 'Meno' }, '−'),
        h('div', { class: 'wk-plate-inwrap' }, input, h('span', { class: 'muted' }, unit())),
        h('button', { class: 'btn secondary wk-stepbtn', type: 'button', onClick: () => bump(1), 'aria-label': 'Più' }, '+')),
      h('div', { class: 'row wk-bar-pick' }, h('span', { class: 'muted' }, 'Bilanciere'), barChips),
      visual, summary, note);
    draw();
    App.sheet({ title: 'Dischi', body, actions: [{ label: 'Chiudi', kind: 'ghost' }] });
  }

  // ---------------------------------------------------------------- confronto con l'ultima volta (condiviso: fine allenamento e riepilogo dallo storico)
  const workOf = sets => {
    const n = sets.filter(s => s.type !== 'warmup');
    if (n.length && n.every(s => s.sec && !s.reps)) return { v: n.reduce((t, s) => t + (s.sec || 0), 0), bw: false, t: true };   // a tempo: secondi totali
    const w = n.reduce((t, s) => t + (s.weight || 0) * (s.reps || 0), 0); return w > 0 ? { v: w, bw: false } : { v: n.reduce((t, s) => t + (s.reps || 0), 0), bw: true };
  };
  const bestE1 = sets => sets.filter(s => s.type !== 'warmup').reduce((m, s) => Math.max(m, Store.est1RM(s.weight, s.reps)), 0);
  /** date = data della sessione (per rivedere un allenamento passato: si confronta con quelli PRIMA di lui); null = adesso */
  function buildCompare(entries, date, prList) {
    return entries.map(e => {
      const before = Store.history(e.exId).filter(x => !date || x.date < date);
      const last = before[0];
      const cur = workOf(e.sets), pw = last ? workOf(last.sets) : null;
      const pct = pw && pw.v > 0 && pw.bw === cur.bw && !!pw.t === !!cur.t ? Math.round((cur.v - pw.v) / pw.v * 100) : null;
      const e1 = bestE1(e.sets), pe1 = last ? bestE1(last.sets) : 0;
      return {
        exId: e.exId, sets: e.sets, work: cur, prevWork: pw, pct, first: !last, lastDate: last && last.date,
        e1, pe1, pctStrength: pe1 > 0 && e1 > 0 ? Math.round((e1 - pe1) / pe1 * 100) : null,
        pr: prList.find(p => p.exId === e.exId) || null, prevRecE1: before.reduce((m, x) => Math.max(m, bestE1(x.sets)), 0)
      };
    });
  }
  /** dati del riepilogo per un allenamento già salvato */
  function dataForSession(s) {
    const prList = (s.prs || []).map(exId => {
      const e = s.entries.find(x => x.exId === exId); if (!e) return null;
      let best = null;
      e.sets.filter(x => x.type !== 'warmup' && x.done !== false).forEach(x => { const e1 = Store.est1RM(x.weight, x.reps); if (!best || e1 > best.e1 || (!x.weight && !best.e1 && x.reps > best.reps)) best = { weight: x.weight, reps: x.reps, e1 }; });
      return best && { exId, weight: best.weight, reps: best.reps, e1rm: best.e1 };
    }).filter(Boolean);
    const prev = s.routineId ? Store.state.sessions.find(x => x.routineId === s.routineId && x.date < s.date) : null;
    return { session: s, prList, prevVol: prev ? (prev.volume || Store.sessionVolume(prev)) : null, prevName: prev && prev.name, compare: buildCompare(s.entries, s.date, prList), fromHistory: true };
  }

  // ---------------------------------------------------------------- vista
  App.registerView('workout', {
    render(container, params) {
      params = params || {};
      let cleanup = null;
      const setMode = fn => {
        if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
        container.innerHTML = '';
        cleanup = fn() || null;
        window.scrollTo(0, 0);
      };
      const api = {
        showStart: () => setMode(() => renderStart(container, api)),
        showActive: () => setMode(() => renderActive(container, api)),
        showSummary: data => setMode(() => renderSummary(container, data, api)),
        start(routine) { startWorkout(routine); api.showActive(); if (!routine) setTimeout(() => api.addExercises && api.addExercises(), 350); }
      };
      // riepilogo di un allenamento già fatto (#/workout?summary=ID): stessa schermata di fine allenamento
      if (params.summary) {
        const s = Store.state.sessions.find(x => x.id === params.summary);
        if (s) { api.showSummary(dataForSession(s)); return () => { if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; } }; }
      }
      if (!Store.state.active && params.routineId) {
        const r = Store.state.routines.find(x => x.id === params.routineId);
        try { history.replaceState(null, '', location.pathname + location.search + '#/workout'); } catch (e) { }
        if (r) startWorkout(r);
      }
      if (Store.state.active) api.showActive(); else api.showStart();
      return () => { if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; } };
    }
  });

  // ================================================================ AVVIO
  function renderStart(container, api) {
    const S = Store.state;
    const root = h('div', { class: 'wk-root wk-start' });
    root.append(h('div', { class: 'wk-start-top' },
      h('button', { class: 'icon-btn wk-min', type: 'button', 'aria-label': 'Indietro', onClick: () => App.goBack('home') }, ic('chevron-left', 22))));
    const sched = Store.entryOn(new Date());   // eccezione di oggi oppure piano settimanale
    const tr = sched && S.routines.find(r => r.id === sched.routineId);
    const setsOf = r => (r.exercises || []).reduce((t, e) => t + (e.sets || 0), 0);
    const exName = id => { const e = Store.exercise(id); return e ? e.name : ''; };

    root.append(h('h1', { class: 'large-title wk-start-title' }, 'Cosa alleni oggi?'));

    if (tr) {
      const doneToday = S.sessions.some(s => s.routineId === tr.id && Store.dayKey(s.date) === Store.dayKey());
      const names = (tr.exercises || []).slice(0, 4).map(e => exName(e.exId)).filter(Boolean).join(' · ');
      root.append(h('div', { class: 'hero wk-today', style: '--wk-color:' + (tr.color || 'var(--accent)') },
        h('div', { class: 'eyebrow wk-today-kicker' }, h('span', { class: 'wk-pip' }), doneToday ? 'Oggi · già fatto' : 'Previsto oggi'),
        h('div', { class: 'wk-today-name' }, tr.name),
        h('div', { class: 'wk-today-meta' }, `${(tr.exercises || []).length} esercizi · ${setsOf(tr)} serie` + (sched.time ? ' · ore ' + sched.time : '')),
        names ? h('div', { class: 'wk-today-ex' }, names) : null,
        h('button', { class: 'btn primary block wk-today-btn', type: 'button', onClick: () => api.start(tr) }, ic('play', 18), (doneToday ? 'Rifai ' : 'Inizia ') + tr.name)));
    }

    const others = S.routines.filter(r => !tr || r.id !== tr.id);
    if (!S.routines.length) {
      root.append(h('div', { class: 'empty wk-empty' },
        h('div', { class: 'empty-icon' }, ic('dumbbell', 26)),
        h('div', { class: 'empty-title' }, 'Nessuna scheda'),
        h('p', {}, 'Crea una scheda nel Piano oppure parti subito con un allenamento libero.'),
        h('button', { class: 'btn secondary', type: 'button', onClick: () => App.navigate('plan') }, ic('calendar', 18), 'Vai al Piano')));
    }
    const rows = [];
    others.forEach(r => {
      const la = lastDone(r.id);
      rows.push(h('button', { class: 'list-item wk-routine', type: 'button', style: '--wk-color:' + (r.color || 'var(--accent)'), 'aria-label': 'Inizia ' + r.name, onClick: () => api.start(r) },
        h('span', { class: 'wk-pip' }),
        h('span', { class: 'li-main' }, h('span', { class: 'li-title wk-routine-name' }, r.name),
          h('span', { class: 'li-sub num' }, `${(r.exercises || []).length} esercizi` + (la ? ' · ' + ago(la) : ''))),
        h('span', { class: 'wk-routine-go' }, ic('play', 16))));
    });
    rows.push(h('button', { class: 'list-item wk-routine wk-free', type: 'button', onClick: () => api.start(null) },
      h('span', { class: 'wk-free-ic' }, ic('plus', 18)),
      h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Allenamento libero'),
        h('span', { class: 'li-sub' }, 'Scegli gli esercizi mentre ti alleni')),
      h('span', { class: 'li-trailing' }, ic('chevron-right', 18))));
    if (others.length) root.append(h('h2', { class: 'section-title wk-sec' }, tr ? 'Altre schede' : 'Le tue schede'));
    root.append(h('div', { class: 'list wk-routines' }, rows));
    container.append(root);
    return null;
  }

  // ================================================================ IN CORSO
  function renderActive(container, api) {
    const act = () => Store.state.active;
    const recCache = new Map(), prevCache = new Map(), seenCache = new Map(), refs = new WeakMap(), cards = new Map();
    let alive = true, wl = null, clockId = null;

    const prevSets = exId => { if (!prevCache.has(exId)) prevCache.set(exId, Store.lastSets(exId)); return prevCache.get(exId); };
    const records = exId => { if (!recCache.has(exId)) recCache.set(exId, Store.records(exId, act().id)); return recCache.get(exId); };
    /** l'esercizio è già stato fatto in un allenamento precedente, con la stessa misura (a tempo / a ripetizioni)? */
    const doneBefore = (exId, timed) => {
      const k = exId + (timed ? '|t' : '|r');
      if (!seenCache.has(k)) seenCache.set(k, Store.history(exId).some(x => x.sessionId !== act().id && x.sets.some(s =>
        s.type !== 'warmup' && s.done !== false && (timed ? s.sec > 0 && !s.reps : s.reps > 0))));
      return seenCache.get(k);
    };
    function prevFor(entry, set) {
      const warm = set.type === 'warmup';
      const k = entry.sets.filter(s => (s.type === 'warmup') === warm).indexOf(set);
      return prevSets(entry.exId).filter(s => (s.type === 'warmup') === warm)[k] || null;
    }
    /** set (Set) che battono lo storico (e i set precedenti della sessione) */
    function prInfo(entry) {
      // La prima volta che si fa un esercizio non c'è niente da battere: nessun record. Dalla seconda in poi
      // si confronta con il meglio di tutti gli allenamenti precedenti (e con le serie già fatte in questo).
      const res = new Set();
      if (!doneBefore(entry.exId, !!entry.timed)) return res;
      const rec = records(entry.exId);
      let bw = rec.weight || 0, be = rec.e1rm || 0, br = rec.bwReps || 0, bs = rec.sec || 0;
      entry.sets.forEach(s => {
        if (!s.done || s.type === 'warmup') return;
        if (entry.timed) { if (s.sec > bs) { res.add(s); bs = s.sec; } return; }   // a tempo: record = serie più lunga
        if (!s.reps) return;
        if (s.weight) {
          const e = Store.est1RM(s.weight, s.reps);
          if (s.weight > bw + 1e-6 || e > be + 1e-6) { res.add(s); bw = Math.max(bw, s.weight); be = Math.max(be, e); }
        } else if (s.reps > br) {      // corpo libero: record = più ripetizioni
          res.add(s); br = s.reps;
        }
      });
      return res;
    }

    // ---------- header
    const nameEl = h('span', {}, act().name || 'Allenamento');
    const statEl = h('span', { class: 'wk-head-stat num' });
    const clockTxt = h('span', { class: 'wk-clock-t' }, '0:00');
    const clockEl = h('div', { class: 'wk-clock num' }, clockTxt);
    const barEl = h('div', { class: 'wk-prog-bar' });
    // barra in basso "Tutte le serie fatte · Termina": compare quando hai finito tutto, al posto del vecchio avviso che copriva il pulsante
    const doneSub = h('span', { class: 'wk-donebar-sub' });
    const finBottom = h('div', { class: 'wk-donebar glass-strong', role: 'status', 'aria-live': 'polite' },
      h('span', { class: 'wk-donebar-ic', 'aria-hidden': 'true' }, ic('check', 18)),
      h('div', { class: 'wk-donebar-txt' }, h('span', { class: 'wk-donebar-t' }, 'Tutte le serie fatte'), doneSub),
      h('button', { class: 'btn primary sm wk-donebar-btn', type: 'button', onClick: finish }, 'Termina'));
    document.body.append(finBottom);
    const finTop = h('button', { class: 'wk-finish', type: 'button', onClick: finish }, 'Termina');
    // intestazione flottante di vetro: minimizza · nome + tempo · Termina (si compatta con html.scrolled)
    const head = h('header', { class: 'wk-head glass' },
      h('button', { class: 'wk-min', type: 'button', 'aria-label': 'Minimizza: l\'allenamento resta attivo', onClick: () => App.goBack('home') }, ic('chevron-down', 22)),
      h('div', { class: 'wk-head-title' }, h('div', { class: 'wk-head-name' }, h('span', { class: 'wk-pip' }), nameEl, statEl), clockEl),
      finTop,
      h('div', { class: 'wk-prog', role: 'progressbar', 'aria-label': 'Avanzamento serie' }, barEl));

    function refreshHeader() {
      const a = act(); if (!a) return;
      let total = 0, done = 0;
      a.entries.forEach(e => e.sets.forEach(s => { total++; if (s.done) done++; }));
      statEl.textContent = total ? ` · ${done}/${total}` : '';
      barEl.style.width = (total ? done / total * 100 : 0) + '%';
      barEl.parentNode.setAttribute('aria-valuenow', String(total ? Math.round(done / total * 100) : 0));
      const all = total > 0 && done === total;
      const nEx = a.entries.filter(e => e.sets.length).length;
      doneSub.textContent = `${nEx} ${nEx === 1 ? 'esercizio' : 'esercizi'} · ${total} serie`;
      finBottom.classList.toggle('show', all);
      finTop.classList.toggle('ready', all);
      document.body.classList.toggle('wk-all-done', all);
      return { total, done };
    }
    function tickClock() {
      const a = act(); if (!a) return;
      clockTxt.textContent = mmss((Date.now() - (a.startedAt || Date.parse(a.date))) / 1000);
    }

    // ---------- righe serie
    /** badge "Nuovo record": coppa lineare in accento (salta dentro solo quando la serie è appena spuntata) */
    const prBadge = () => h('span', { class: 'wk-pr-badge' }, h('span', { class: 'wk-pr-cup', 'aria-hidden': 'true' }, ic('trophy', 14)), 'Nuovo record');
    function refreshRow(entry, set, pop, prs) {
      const r = refs.get(set); if (!r) return;
      prs = prs || prInfo(entry);
      const warm = set.type === 'warmup', isPr = prs.has(set);
      r.row.classList.toggle('done', !!set.done);
      r.row.classList.toggle('warmup', warm);
      r.row.classList.toggle('pr', isPr);
      // serie "attuale" (la prima ancora da fare): evidenziata come nella lista serie del sito
      r.row.classList.toggle('current', entry.sets.find(s => !s.done) === set);
      r.chk.setAttribute('aria-pressed', set.done ? 'true' : 'false');
      if (pop && set.done && !reduceMotion()) {
        r.row.classList.remove('pop'); void r.row.offsetWidth; r.row.classList.add('pop');
        clearTimeout(r.pt); r.pt = setTimeout(() => r.row.classList.remove('pop'), 900);
      }
      const num = entry.sets.filter(s => s.type !== 'warmup').indexOf(set) + 1;
      r.sn.textContent = warm ? 'R' : String(num);
      r.sn.setAttribute('aria-label', (warm ? 'Serie di riscaldamento' : 'Serie ' + num) + ': opzioni');
      r.del.setAttribute('aria-label', 'Elimina ' + (warm ? 'serie di riscaldamento' : 'serie ' + num));
      const p = prevFor(entry, set);
      const pOk = p && (entry.timed ? p.sec > 0 && !p.reps : p.reps > 0);
      r.prev.textContent = pOk ? (entry.timed ? (p.weight ? numStr(wDisp(p.weight)) + ' × ' : '') + fmt.time(p.sec) : `${numStr(wDisp(p.weight)) || 0} × ${p.reps}`) : '—';
      r.prev.disabled = !pOk;
      r.meta.replaceChildren();
      if (set.done && !warm) {
        // il traguardo si vede qui, sulla riga (niente avviso a comparsa)
        if (isPr) r.meta.append(prBadge());
        if (!entry.timed && set.weight && set.reps) r.meta.append(h('span', {}, `Forza stimata ${fmt.num(wDisp(Store.est1RM(set.weight, set.reps)), 1)} ${unit()}`));
      }
    }
    const refreshEntry = entry => { const prs = prInfo(entry); entry.sets.forEach(s => refreshRow(entry, s, false, prs)); updateSummary(entry); };

    // ---------- stato aperto/compatto delle card
    const openMap = new Map(), cardRefs = new Map(), delMode = new Set();   // delMode: esercizi con il "−" rosso su ogni serie
    const isComplete = e => e.sets.length > 0 && e.sets.every(s => s.done);
    const currentEntry = () => act().entries.find(e => e.sets.some(s => !s.done)) || null;
    const isOpen = entry => { if (!openMap.has(entry)) openMap.set(entry, entry === currentEntry()); return openMap.get(entry); };
    function setOpen(entry, v) {
      openMap.set(entry, !!v);
      const r = cardRefs.get(entry); if (!r) return;
      r.card.classList.toggle('open', !!v);
      r.head.setAttribute('aria-expanded', v ? 'true' : 'false');
      r.body.inert = !v;
    }
    function updateSummary(entry) {
      const r = cardRefs.get(entry); if (!r) return;
      const done = entry.sets.filter(s => s.done).length, comp = isComplete(entry);
      r.count.replaceChildren(...(comp ? [ic('check', 14)] : []), `${done}/${entry.sets.length}`);
      r.card.classList.toggle('complete', comp);
    }
    function changed(entry) { Store.save('active'); refreshEntry(entry); refreshHeader(); }

    function syncInputs(set) {
      const r = refs.get(set); if (!r) return;
      r.wIn.value = numStr(wDisp(set.weight)); r.rIn.value = r.entry && r.entry.timed ? secStr(set.sec) : numStr(set.reps);
      fit(r.wIn); fit(r.rIn);
    }
    /** numeri lunghi (es. 187,5 o 1000): carattere più piccolo, così non vengono tagliati nel campo */
    function fit(input) { input.classList.toggle('long', input.value.length >= 5); }

    function cell(entry, set, field) {
      const isW = field === 'weight', isT = field === 'sec';
      const input = h('input', {
        class: 'wk-in num' + (isT ? ' time' : ''), type: 'text', inputMode: isW ? 'decimal' : 'numeric', placeholder: isT ? '0:00' : '0',
        value: isW ? numStr(wDisp(set.weight)) : isT ? secStr(set.sec) : numStr(set.reps), 'aria-label': isW ? 'Peso' : isT ? 'Tempo (minuti e secondi)' : 'Ripetizioni', autocomplete: 'off', enterkeyhint: isW ? 'next' : 'done', maxlength: isW ? '7' : isT ? '6' : '4'
      });
      fit(input);
      input.addEventListener('focus', () => { const sel = () => { try { input.select(); input.setSelectionRange(0, 99); } catch (e) { } }; sel(); setTimeout(sel, 30); });
      input.addEventListener('input', () => {
        if (isT) {
          const view = digitsView(input.value);
          input.value = view; try { input.setSelectionRange(view.length, view.length); } catch (e) { }
          set.sec = digitsToSec(view);
          fit(input); changed(entry); return;
        }
        const v = input.value.replace(isW ? /[^0-9.,]/g : /[^0-9]/g, '');
        if (v !== input.value) input.value = v;
        if (isW) set.weight = Store.fromDisplay(v); else set.reps = parseInt(v, 10) || 0;
        fit(input); changed(entry);
      });
      if (isT) input.addEventListener('blur', () => { input.value = secStr(set.sec); });   // "0:90" diventa "1:30"
      input.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const r = refs.get(set);
        if (isW && r) r.rIn.focus(); else input.blur();
      });
      const inc = isW ? (unit() === 'lb' ? '5' : '2,5') : isT ? '15s' : '1';
      const step = (dir, label) => h('button', {
        class: 'wk-step', type: 'button', tabindex: '-1', 'aria-label': label,
        onMousedown: e => e.preventDefault(), onClick: () => bump(entry, set, field, dir)
      }, (dir < 0 ? '−' : '+') + inc);
      const nm = isW ? 'Peso' : isT ? 'Tempo' : 'Ripetizioni';
      return { input, el: h('div', { class: 'wk-cell' }, input), steps: h('div', { class: 'wk-stepgrp wk-stepgrp-' + (isW ? 'weight' : 'reps') }, step(-1, nm + ' meno'), step(1, nm + ' più')) };
    }

    function bump(entry, set, field, dir) {
      if (field === 'weight') {
        const st = unit() === 'lb' ? 5 : 2.5;
        const nd = Math.max(0, Math.round((wDisp(set.weight) + dir * st) * 100) / 100);
        set.weight = Store.fromDisplay(nd);
      } else if (field === 'sec') set.sec = Math.max(0, (set.sec || 0) + dir * 15);
      else set.reps = Math.max(0, (set.reps || 0) + dir);
      syncInputs(set); App.haptic(6); changed(entry);
    }

    function attachSwipe(row, main, onDelete) {
      let id = null, sx = 0, sy = 0, dx = 0, lock = null;
      row.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0; lock = null; });
      row.addEventListener('pointermove', e => {
        if (e.pointerId !== id) return;
        const mx = e.clientX - sx, my = e.clientY - sy;
        if (lock === null) { if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.5) lock = 'x'; else if (Math.abs(my) > 10) lock = 'y'; }
        if (lock === 'x') { dx = Math.min(0, mx); row.classList.add('swiping'); main.style.transition = 'none'; main.style.transform = `translateX(${dx}px)`; row.classList.toggle('arm', dx < -90); }
      });
      const end = e => {
        if (e.pointerId !== id) return; id = null;
        main.style.transition = '';
        if (lock === 'x' && dx < -90) { main.style.transform = 'translateX(-110%)'; onDelete(); } else main.style.transform = '';
        row.classList.remove('arm'); lock = null;
        if (!row.classList.contains('removing')) setTimeout(() => row.classList.remove('swiping'), 250);
      };
      row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end);
    }

    function buildRow(entry, set) {
      const sn = h('button', { class: 'wk-sn', type: 'button', onClick: () => setMenu(entry, set) });
      const del = h('button', { class: 'wk-sdel', type: 'button', onClick: () => deleteSet(entry, set, refs.get(set) && refs.get(set).row) }, ic('minus', 16));
      const snw = h('div', { class: 'wk-snw' }, sn, del);
      const prev = h('button', { class: 'wk-prev num', type: 'button', 'aria-label': 'Copia dalla volta scorsa', onClick: () => copyPrev(entry, set) });
      const cw = cell(entry, set, 'weight'), cr = cell(entry, set, entry.timed ? 'sec' : 'reps');
      const chk = h('button', { class: 'wk-chk', type: 'button', 'aria-label': 'Completa serie', onClick: () => toggleDone(entry, set) }, h('span', { class: 'icon', html: icon('check', 22) }));
      const meta = h('div', { class: 'wk-meta' });
      const steps = h('div', { class: 'wk-steps' }, cw.steps, cr.steps);
      const main = h('div', { class: 'wk-set-main' }, snw, prev, cw.el, cr.el, chk, steps, meta);
      const bg = h('div', { class: 'wk-set-bg' }, ic('trash', 22));
      const row = h('div', { class: 'wk-set' }, bg, main);
      // gli stepper ± compaiono solo mentre un campo è a fuoco
      row.addEventListener('focusin', e => { if (e.target.classList && e.target.classList.contains('wk-in')) row.classList.add('editing'); });
      row.addEventListener('focusout', e => { const n = e.relatedTarget; if (!(n && n.classList && n.classList.contains('wk-in') && row.contains(n))) row.classList.remove('editing'); });
      refs.set(set, { row, main, sn, del, prev, wIn: cw.input, rIn: cr.input, chk, meta, entry });
      attachSwipe(row, main, () => deleteSet(entry, set, row));
      return row;
    }

    // ---------- azioni sulle serie
    function toggleDone(entry, set) {
      const before = prInfo(entry);
      if (!set.done && (entry.timed ? !set.sec : !set.reps)) {
        const p = prevFor(entry, set);
        if (p && entry.timed && p.sec) { set.sec = p.sec; if (!set.weight) set.weight = p.weight; syncInputs(set); }
        else if (p && !entry.timed && p.reps) { set.reps = p.reps; if (!set.weight) set.weight = p.weight; syncInputs(set); }
      }
      set.done = !set.done;
      Store.save('active');
      const prs = prInfo(entry);
      entry.sets.forEach(s => refreshRow(entry, s, s === set, prs));
      updateSummary(entry);
      const prog = refreshHeader();
      if (!set.done) { App.haptic(8); return; }
      const ex = Store.exercise(entry.exId);
      // record: vibrazione + coppa sulla riga (niente più avviso a comparsa sopra l'allenamento)
      if (prs.has(set) && !before.has(set)) App.haptic([30, 50, 30, 50, 80]); else App.haptic(18);
      const last = entry.sets.indexOf(set) === entry.sets.length - 1;
      if (window.RestTimer) {
        // recupero dalle impostazioni (letto adesso: se lo cambi a metà allenamento vale subito); 0 = nessun timer
        if (!last) { const rest = restSets(); if (rest > 0) RestTimer.start(rest, { label: ex.name }); }
        else {
          // ultima serie dell'esercizio: pausa "tra gli esercizi" prima del prossimo ancora da fare
          const es = act().entries, at = es.indexOf(entry);
          const nx = es.slice(at + 1).concat(es.slice(0, at)).find(e => e.sets.some(s => !s.done));
          const pause = restExercise();
          if (nx && pause > 0) RestTimer.start(pause, { label: 'Poi: ' + Store.exercise(nx.exId).name });
        }
      }
      // tutto fatto: compare la barra in basso con "Termina" (niente avviso sopra al pulsante)
      // e il recupero non serve più: si ferma il timer, che occuperebbe lo stesso spazio della barra
      if (prog && prog.total && prog.done === prog.total) { App.haptic([20, 40, 20]); if (window.RestTimer) RestTimer.stop(); }
      // esercizio finito: si richiude e si apre il successivo, scorrendo in vista
      if (isComplete(entry) && isOpen(entry)) {
        setOpen(entry, false);
        const next = currentEntry();
        if (next && next !== entry) {
          setOpen(next, true);
          setTimeout(() => { const c = cards.get(next); if (alive && c) c.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' }); }, 380);
        }
      }
    }
    function cycleType(entry, set) {
      set.type = set.type === 'warmup' ? 'normal' : 'warmup';
      App.haptic(8); changed(entry);
    }
    /** tocco sul numero della serie: tipo di serie, duplica oppure elimina */
    function setMenu(entry, set) {
      const warm = set.type === 'warmup';
      const n = entry.sets.filter(s => s.type !== 'warmup').indexOf(set) + 1;
      menuSheet(warm ? 'Serie di riscaldamento' : 'Serie ' + n, [
        warm ? { icon: 'layers', label: 'Rendi serie normale', onClick: () => cycleType(entry, set) } : { icon: 'flame', label: 'Rendi riscaldamento', sub: 'Non conta nei record', onClick: () => cycleType(entry, set) },
        { icon: 'copy', label: 'Duplica serie', onClick: () => { const i = entry.sets.indexOf(set); if (i < 0) return; entry.sets.splice(i + 1, 0, { ...set, done: false }); Store.save('active'); rebuildCard(entry); refreshHeader(); App.haptic(8); } },
        { icon: 'trash', label: 'Elimina serie', danger: true, onClick: () => deleteSet(entry, set, refs.get(set) && refs.get(set).row) }
      ]);
    }
    function copyPrev(entry, set) {
      const p = prevFor(entry, set); if (!p) return;
      set.weight = p.weight; set.reps = p.reps; syncInputs(set); App.haptic(10); changed(entry);
      const r = refs.get(set);
      if (r) [r.wIn, r.rIn].forEach(i => { i.parentNode.classList.remove('flash'); void i.offsetWidth; i.parentNode.classList.add('flash'); });
    }
    function addSet(entry) {
      const l = entry.sets[entry.sets.length - 1];
      const ns = { reps: entry.timed ? 0 : (l ? l.reps : 10), weight: l ? l.weight : 0, done: false, type: 'normal' };
      if (entry.timed) ns.sec = l && l.sec ? l.sec : 30;
      entry.sets.push(ns);
      Store.save('active'); rebuildCard(entry); refreshHeader(); App.haptic(8);
    }
    function deleteSet(entry, set, row) {
      const run = () => {
        const i = entry.sets.indexOf(set); if (i < 0) return;
        entry.sets.splice(i, 1);
        if (!entry.sets.length) delMode.delete(entry);
        Store.save('active'); rebuildCard(entry); refreshHeader();
      };
      App.haptic(12);
      if (row && !reduceMotion()) { row.classList.add('removing'); setTimeout(run, 200); } else run();
    }

    // ---------- card esercizio
    function buildCard(entry) {
      const ex = Store.exercise(entry.exId);
      const open = isOpen(entry);
      const setsEl = h('div', { class: 'wk-sets' }, entry.sets.map(s => buildRow(entry, s)));
      const count = h('span', { class: 'wk-ex-count num' });
      const deleting = delMode.has(entry);
      const delBtn = h('button', {
        class: 'wk-del-mode', type: 'button', 'aria-pressed': deleting ? 'true' : 'false', disabled: !entry.sets.length && !deleting,
        onClick: () => { if (delMode.has(entry)) delMode.delete(entry); else delMode.add(entry); App.haptic(8); rebuildCard(entry); }
      }, deleting ? 'Fine' : [ic('trash', 16), h('span', { class: 'wk-del-lab' }, 'Elimina')]);
      const head = h('div', {
        class: 'wk-ex-head', role: 'button', tabindex: '0', 'aria-expanded': open ? 'true' : 'false',
        onClick: () => setOpen(entry, !openMap.get(entry)),
        onKeydown: e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === head) { e.preventDefault(); setOpen(entry, !openMap.get(entry)); } }
      },
        h('span', { class: 'wk-ex-ic' }, ic(App.exIconName(ex), 20)),
        h('div', { class: 'wk-ex-title' },
          h('div', { class: 'wk-ex-name' }, ex.name),
          h('div', { class: 'wk-ex-sub' }, h('span', {}, [ex.equipment, ex.muscle].filter(Boolean).join(' · ')), entry.timed ? h('span', { class: 'wk-tag-time' }, ic('clock', 12), 'A tempo') : null)),
        count,
        h('button', { class: 'wk-dots', type: 'button', 'aria-label': 'Altre opzioni esercizio', onClick: e => { e.stopPropagation(); exMenu(entry); } }, ic('dots', 20)),
        h('span', { class: 'wk-chev', html: icon('chevron-down', 18) }));
      const body = h('div', { class: 'wk-ex-body' }, h('div', { class: 'wk-ex-inner' },
        entry.note ? h('div', { class: 'wk-ex-note', onClick: () => noteEdit(entry) }, ic('notes', 14), h('span', {}, entry.note)) : null,
        h('div', { class: 'wk-set-head', 'aria-hidden': 'true' }, h('span', {}, 'Serie'), h('span', {}, h('span', { class: 'wk-l-long' }, 'Precedente'), h('span', { class: 'wk-l-short' }, 'Prec.')), h('span', {}, unit()), h('span', {}, entry.timed ? 'Tempo' : 'Rip.'), h('span', {})),
        setsEl,
        h('div', { class: 'wk-set-actions' },
          h('button', { class: 'btn secondary wk-add-set', type: 'button', onClick: () => addSet(entry) }, ic('plus', 16), 'Aggiungi serie'),
          delBtn)));
      body.inert = !open;
      const card = h('div', { class: 'wk-ex' + (open ? ' open' : '') + (deleting ? ' deleting' : '') }, head, body);
      cards.set(entry, card);
      cardRefs.set(entry, { card, head, body, count });
      const prs = prInfo(entry);
      entry.sets.forEach(s => refreshRow(entry, s, false, prs));
      updateSummary(entry);
      return card;
    }
    function rebuildCard(entry) {
      const old = cards.get(entry), nu = buildCard(entry);
      if (old && old.isConnected) old.replaceWith(nu);
    }
    function addWarmup(entry) {
      const first = entry.sets.find(s => s.type !== 'warmup');
      const st = unit() === 'lb' ? 5 : 2.5;
      const w = first && first.weight ? Store.fromDisplay(Math.max(0, Math.round(wDisp(first.weight) * 0.5 / st) * st)) : 0;
      const ws = { reps: entry.timed ? 0 : (first ? first.reps : 10), weight: w, done: false, type: 'warmup' };
      if (entry.timed) ws.sec = first && first.sec ? Math.max(10, Math.round(first.sec / 2)) : 15;
      entry.sets.unshift(ws);
      Store.save('active'); rebuildCard(entry); refreshHeader(); App.haptic(8);
    }
    const plateWeight = entry => { const s = entry.sets.find(x => x.type !== 'warmup' && x.weight) || entry.sets.find(x => x.weight); return s ? s.weight : 0; };

    // ---------- menu e sheet
    function exMenu(entry) {
      const es = act().entries, i = es.indexOf(entry);
      menuSheet(Store.exercise(entry.exId).name, [
        { icon: 'notes', label: entry.note ? 'Modifica nota' : 'Aggiungi nota', onClick: () => noteEdit(entry) },
        { icon: entry.timed ? 'refresh' : 'clock', label: entry.timed ? 'Misura a ripetizioni' : 'Misura a tempo', onClick: () => toggleTimed(entry) },
        { icon: 'scale', label: 'Calcolatore dischi', onClick: () => platesSheet(plateWeight(entry)) },
        { icon: 'flame', label: 'Aggiungi riscaldamento', onClick: () => addWarmup(entry) },
        { icon: 'trash', label: 'Elimina serie', disabled: !entry.sets.length, onClick: () => { delMode.add(entry); setOpen(entry, true); rebuildCard(entry); } },
        { icon: 'arrow-up', label: 'Sposta su', disabled: i <= 0, onClick: () => move(entry, -1) },
        { icon: 'arrow-down', label: 'Sposta giù', disabled: i >= es.length - 1, onClick: () => move(entry, 1) },
        { icon: 'refresh', label: 'Sostituisci esercizio', onClick: () => replaceEx(entry) },
        { icon: 'trash', label: 'Rimuovi esercizio', danger: true, onClick: () => removeEx(entry) }
      ]);
    }
    function noteEdit(entry) {
      textSheet({ title: 'Nota esercizio', value: entry.note, multiline: true, placeholder: 'Es. presa stretta, cedimento…', onSave: v => { entry.note = v; Store.save('active'); rebuildCard(entry); } });
    }
    /** passa da ripetizioni a tempo (e viceversa); le serie già fatte restano come sono */
    function toggleTimed(entry) {
      const t = !entry.timed;
      entry.sets.forEach(s => { if (s.done) return; if (t) { s.sec = s.sec || 30; s.reps = 0; } else { delete s.sec; s.reps = s.reps || 10; } });
      if (t) entry.timed = true; else delete entry.timed;
      Store.save('active'); rebuildCard(entry); refreshHeader();
    }
    function move(entry, d) {
      const es = act().entries, i = es.indexOf(entry), j = i + d;
      if (i < 0 || j < 0 || j >= es.length) return;
      [es[i], es[j]] = [es[j], es[i]];
      Store.save('active'); renderList();
      const c = cards.get(entry); if (c) c.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
    }
    function removeEx(entry) {
      App.confirm({ title: 'Rimuovere l\'esercizio?', message: Store.exercise(entry.exId).name + ' verrà tolto dall\'allenamento con le sue serie.', confirmLabel: 'Rimuovi', danger: true }).then(ok => {
        if (!ok || !alive) return;
        const es = act().entries, i = es.indexOf(entry); if (i < 0) return;
        es.splice(i, 1); Store.save('active'); renderList(); refreshHeader();
      });
    }
    function replaceEx(entry) {
      pick({
        title: 'Sostituisci esercizio', multi: false, selected: [entry.exId], onPick: ids => {
          ids = [].concat(ids || []); const id = ids.find(x => x !== entry.exId) || ids[0];
          if (!id || id === entry.exId || !alive) return;
          const ne = entryFrom(id, entry.sets.filter(s => s.type !== 'warmup').length || 3, (entry.sets.find(s => s.reps) || {}).reps || 10, 0);
          entry.exId = id; entry.sets = ne.sets; if (ne.timed) entry.timed = true; else delete entry.timed;
          Store.save('active'); rebuildCard(entry); refreshHeader();
        }
      });
    }
    function addExercises() {
      pick({
        title: 'Aggiungi esercizi', multi: true, selected: [], onPick: ids => {
          ids = [].concat(ids || []); if (!ids.length || !alive) return;
          const first = act().entries.length;
          ids.forEach(id => act().entries.push(entryFrom(id, 3, 10, 0)));
          Store.save('active'); renderList(); refreshHeader();
          const c = cards.get(act().entries[first]); if (c) setTimeout(() => c.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' }), 50);
        }
      });
    }
    api.addExercises = () => { if (alive) addExercises(); };

    function headerMenu() {
      menuSheet(act().name || 'Allenamento', [
        { icon: 'scale', label: 'Calcolatore dischi', onClick: () => platesSheet(0) },
        { icon: 'notes', label: 'Nota dell\'allenamento', onClick: () => textSheet({ title: 'Nota allenamento', value: act().note, multiline: true, placeholder: 'Sensazioni, energia…', onSave: v => { act().note = v; Store.save('active'); } }) },
        { icon: 'edit', label: 'Rinomina allenamento', onClick: () => textSheet({ title: 'Nome allenamento', value: act().name, placeholder: 'Nome', onSave: v => { if (v) { act().name = v; nameEl.textContent = v; Store.save('active'); } } }) },
        { icon: 'x', label: 'Annulla allenamento', danger: true, onClick: cancelWorkout }
      ]);
    }

    // ---------- fine / annulla
    async function cancelWorkout() {
      const ok = await App.confirm({ title: 'Annullare l\'allenamento?', message: 'Tutti i dati di questa sessione andranno persi.', confirmLabel: 'Annulla allenamento', danger: true });
      if (!ok || !alive || !act()) return;
      Store.state.active = null; Store.save('active');
      if (window.RestTimer) RestTimer.stop();
      api.showStart();
    }

    async function finish() {
      const a = act(); if (!a) return;
      let total = 0, done = 0;
      a.entries.forEach(e => e.sets.forEach(s => { total++; if (s.done) done++; }));
      if (!done) {
        const ok = await App.confirm({ title: 'Nessuna serie completata', message: 'Non c\'è nulla da salvare. Vuoi annullare l\'allenamento?', confirmLabel: 'Annulla allenamento', danger: true });
        if (!ok || !alive || !act()) return;
        Store.state.active = null; Store.save('active'); if (window.RestTimer) RestTimer.stop(); api.showStart(); return;
      }
      const left = total - done;
      const ok = await App.confirm(left
        ? { title: 'Terminare l\'allenamento?', message: `Hai ${left} ${left === 1 ? 'serie non completata' : 'serie non completate'}: ${left === 1 ? 'verrà scartata' : 'verranno scartate'}. Le serie completate vengono salvate.`, confirmLabel: 'Termina e salva' }
        : { title: 'Terminare l\'allenamento?', message: 'Ottimo lavoro! Salvo la sessione.', confirmLabel: 'Termina' });
      if (!ok || !alive || !act()) return;

      const now = Date.now();
      const entries = a.entries.map(e => ({
        exId: e.exId, ...(e.note ? { note: e.note } : {}), ...(e.timed ? { timed: true } : {}),
        sets: e.sets.filter(s => s.done).map(s => ({ reps: e.timed ? 0 : (s.reps || 0), weight: s.weight || 0, done: true, type: s.type === 'warmup' ? 'warmup' : 'normal', ...(e.timed ? { sec: s.sec || 0 } : {}) }))
      })).filter(e => e.sets.length);
      const prList = [];
      a.entries.forEach(e => {
        const pr = prInfo(e); if (!pr.size) return;
        let best = null;
        pr.forEach(s => { const e1 = Store.est1RM(s.weight, s.reps); if (!best || e1 > best.e1) best = { s, e1 }; });
        if (!prList.some(p => p.exId === e.exId)) prList.push({ exId: e.exId, weight: best.s.weight, reps: best.s.reps, e1rm: best.e1 });
      });
      // confronto con l'ultima volta, esercizio per esercizio (calcolato PRIMA di salvare la sessione)
      const compare = buildCompare(entries, null, prList);
      const prev = a.routineId ? Store.state.sessions.find(s => s.routineId === a.routineId) : null;
      const session = {
        id: a.id, date: a.date, end: new Date(now).toISOString(), durationSec: Math.max(1, Math.round((now - (a.startedAt || Date.parse(a.date))) / 1000)),
        routineId: a.routineId || null, name: a.name, note: a.note || '', entries, volume: 0, prs: prList.map(p => p.exId)
      };
      session.volume = Store.sessionVolume(session);
      const prevVol = prev ? (prev.volume || Store.sessionVolume(prev)) : null;
      Store.addSession(session);
      Store.state.active = null; Store.save('active');
      if (window.RestTimer) RestTimer.stop();
      App.haptic([30, 60, 30, 60, 120]);
      api.showSummary({ session, prList, prevVol, prevName: prev && prev.name, compare });
    }

    // ---------- lista + montaggio
    const listEl = h('div', { class: 'wk-list' });
    function renderList() {
      const y = window.scrollY;
      cards.clear(); cardRefs.clear();
      const es = act().entries;
      listEl.replaceChildren(...(es.length ? es.map(buildCard) : [h('div', { class: 'empty wk-empty' },
        h('div', { class: 'empty-icon' }, ic('dumbbell', 26)), h('div', { class: 'empty-title' }, 'Nessun esercizio'),
        h('p', {}, 'Aggiungi il primo esercizio per iniziare.'))]));
      window.scrollTo(0, y);
    }

    const root = h('div', { class: 'wk-root wk-active', style: '--wk-color:' + (routineColor() || 'var(--accent)') },
      head, listEl,
      h('button', { class: 'btn secondary block wk-add-ex', type: 'button', onClick: addExercises }, ic('plus', 18), 'Aggiungi esercizio'),
      h('button', { class: 'btn ghost wk-more', type: 'button', onClick: headerMenu }, ic('dots', 18), 'Altre opzioni'));
    function routineColor() { const r = act().routineId && Store.state.routines.find(x => x.id === act().routineId); return r && r.color; }
    container.append(root);
    renderList(); refreshHeader(); tickClock();
    clockId = setInterval(tickClock, 1000);

    // wake lock
    async function lock() {
      try {
        if (!alive || wl || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
        const s = await navigator.wakeLock.request('screen');
        if (!alive) { s.release(); return; }
        wl = s; s.addEventListener('release', () => { if (wl === s) wl = null; });
      } catch (e) { }
    }
    const onVis = () => { if (document.visibilityState === 'visible') { tickClock(); lock(); } };
    document.addEventListener('visibilitychange', onVis);
    lock();

    return function cleanup() {
      alive = false; clearInterval(clockId);
      finBottom.remove(); document.body.classList.remove('wk-all-done');
      document.removeEventListener('visibilitychange', onVis);
      if (wl) { try { wl.release(); } catch (e) { } wl = null; }
      api.addExercises = null;
    };
  }

  // ================================================================ RIEPILOGO
  /** count-up del numero (easeOut cubico); con reduced-motion mostra subito il valore finale */
  function countUp(el, to, render, ms, delay) {
    el.textContent = render(reduceMotion() ? to : 0);
    if (reduceMotion() || !to) { el.textContent = render(to); return; }
    const t0 = performance.now() + (delay || 0);
    const step = now => {
      if (!el.isConnected) return;
      const p = Math.max(0, Math.min(1, (now - t0) / (ms || 800)));
      el.textContent = render(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function renderSummary(container, data, api) {
    const s = data.session;
    const nSets = s.entries.reduce((t, e) => t + e.sets.length, 0);
    const root = h('div', { class: 'wk-root wk-sum' });
    const mins = Math.round(s.durationSec / 60);
    // durata: <1 min in secondi, <1 h in minuti, altrimenti h:mm
    let durTo, durRender, durUnit;
    if (s.durationSec < 60) { durTo = s.durationSec; durRender = v => String(v); durUnit = 'sec'; }
    else if (mins >= 60) { durTo = mins; durRender = v => Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); durUnit = 'ore'; }
    else { durTo = mins; durRender = v => String(v); durUnit = 'min'; }
    // allenamento a corpo libero (nessun peso): al posto del carico totale si mostrano le ripetizioni
    const bwOnly = !(s.volume > 0);
    const volTo = bwOnly ? s.entries.reduce((t, e) => t + e.sets.filter(x => x.type !== 'warmup').reduce((u, x) => u + (x.reps || 0), 0), 0) : Math.round(wDisp(s.volume));

    const stat = (label, unitTxt, extra) => {
      const n = h('span', { class: 'big-num wk-bn num' });
      return { n, el: h('div', { class: 'wk-bigrow' },
        h('div', { class: 'wk-bigrow-main' }, h('div', { class: 'wk-bigrow-lab' }, label), h('div', { class: 'wk-bigrow-val' }, n, unitTxt ? h('small', {}, unitTxt) : null)),
        extra || null) };
    };
    let deltaEl = null;
    if (data.prevVol && s.volume) {
      const pct = Math.round((s.volume - data.prevVol) / data.prevVol * 100);
      deltaEl = h('div', { class: 'wk-delta-wrap' },
        h('span', { class: 'delta ' + (pct > 0 ? 'up' : pct < 0 ? 'down' : '') }, ic(pct < 0 ? 'arrow-down' : 'arrow-up', 13), (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct) + '%'),
        h('span', { class: 'wk-delta-cap' }, 'vs ultima volta'));
    }
    const sDur = stat('Durata', durUnit), sVol = stat(bwOnly ? 'Ripetizioni' : 'Carico totale', bwOnly ? '' : unit(), deltaEl), sSets = stat('Serie', '');

    // hero: carico totale in grande (con variazione), sotto durata e serie affiancate
    root.append(h('div', { class: 'hero wk-hero' },
      h('div', { class: 'wk-hero-top' },
        h('span', { class: 'wk-hero-badge' }, ic('check', 22)),
        h('div', { class: 'wk-hero-txt' },
          h('h1', { class: 'wk-hero-title' }, data.fromHistory ? 'Com\'è andata' : 'Allenamento completato'),
          h('div', { class: 'wk-hero-sub' }, s.name + ' · ' + fmt.date(s.date, { weekday: 'long', day: 'numeric', month: 'long' })))),
      h('div', { class: 'wk-hero-stats' }, sVol.el, h('div', { class: 'wk-hero-pair' }, sDur.el, sSets.el))));

    const cmp = data.compare || [];
    const pctTxt = p => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%';
    const workTxt = w => w.t ? fmt.time(w.v) : w.bw ? w.v + ' rip.' : fmt.num(wDisp(w.v), 0) + ' ' + unit();
    const setTxt = s => setLabel(s, false);
    if (cmp.length) {
      // riga riassuntiva: quanti esercizi sono migliorati / uguali / peggiorati e quanti record
      const up = cmp.filter(c => c.pct > 0).length, same = cmp.filter(c => c.pct === 0).length, down = cmp.filter(c => c.pct < 0).length, firsts = cmp.filter(c => c.pct === null).length;
      const vcol = (cls, icn, n, lab) => h('div', { class: 'wk-vcol ' + cls }, h('span', { class: 'wk-vic' }, ic(icn, 18)), h('span', { class: 'wk-vnum num' }, String(n)), h('span', { class: 'wk-vlab' }, lab));
      root.append(h('div', { class: 'card wk-verdict' },
        vcol('up', 'arrow-up', up, 'Migliorati'), vcol('same', 'minus', same, 'Uguali'), vcol('down', 'arrow-down', down, 'Peggiorati'), vcol('rec', 'trophy', data.prList.length, 'Record')));
      if (firsts === cmp.length) root.append(h('p', { class: 'wk-note' }, ic('info', 15), 'Primo allenamento con questi esercizi: dalla prossima volta vedrai qui il confronto in percentuale e i record.'));

      const hasMap = !!(window.BodyMap && BodyMap.card && s.entries.length);
      let bm = null, sel = null; const rowEls = [];
      // tocco su un esercizio: la sagoma qui sotto mostra solo i muscoli di quell'esercizio (di nuovo: tutto l'allenamento)
      const pick = (id) => { sel = sel === id ? null : id; rowEls.forEach(([k, r]) => r.classList.toggle('picked', k === sel)); if (bm) { bm.setFilter(sel); bm.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };
      root.append(h('h2', { class: 'section-title wk-sec' }, 'Esercizio per esercizio'));
      if (hasMap) root.append(h('p', { class: 'wk-note' }, ic('info', 15), 'Tocca un esercizio per vedere quali muscoli ha lavorato.'));
      root.append(h('div', { class: 'wk-exlist' }, cmp.map((c, i) => {
        const ex = Store.exercise(c.exId), normal = c.sets.filter(x => x.type !== 'warmup');
        const chip = c.pct === null
          ? h('span', { class: 'delta' }, c.first ? 'Nuovo' : '—')
          : h('span', { class: 'delta ' + (c.pct > 0 ? 'up' : c.pct < 0 ? 'down' : '') }, c.pct !== 0 ? ic(c.pct > 0 ? 'arrow-up' : 'arrow-down', 13) : null, c.pct === 0 ? 'Uguale' : pctTxt(c.pct));
        const foot = [];
        if (c.prevWork) foot.push(h('span', {}, 'Volta scorsa ' + workTxt(c.prevWork) + (c.lastDate ? ' · ' + fmt.date(c.lastDate, { day: 'numeric', month: 'short' }) : '')));
        if (!c.pr && c.pctStrength !== null && !c.work.bw) foot.push(h('span', { class: c.pctStrength > 0 ? 'up' : c.pctStrength < 0 ? 'down' : '' }, 'Forza stimata ' + fmt.num(wDisp(c.e1), 1) + ' ' + unit() + ' (' + (c.pctStrength === 0 ? 'invariata' : pctTxt(c.pctStrength)) + ')'));
        const row = h('div', { class: 'card wk-exrow' + (hasMap ? ' pickable' : '') + (c.pr ? ' rec' : ''), style: `animation-delay:${.3 + i * .05}s`,
          role: hasMap ? 'button' : null, tabindex: hasMap ? '0' : null,
          onClick: hasMap ? () => pick(c.exId) : null, onKeydown: hasMap ? ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(c.exId); } } : null },
          h('div', { class: 'wk-exrow-top' },
            h('span', { class: 'wk-sq' + (c.pr ? ' wk-sq-acc' : '') }, ic(c.pr ? 'trophy' : App.exIconName(ex), 20)),
            h('span', { class: 'wk-exrow-main' }, h('span', { class: 'wk-exrow-name' }, ex.name), h('span', { class: 'wk-exrow-sub' }, normal.length + (normal.length === 1 ? ' serie · ' : ' serie · ') + workTxt(c.work))),
            chip),
          h('div', { class: 'wk-setchips' }, c.sets.map(s => h('span', { class: 'wk-setchip num' + (s.type === 'warmup' ? ' warm' : '') }, (s.type === 'warmup' ? 'R · ' : '') + setTxt(s)))),
          c.pr ? h('div', { class: 'wk-rec-line' }, ic('trophy', 15), h('span', {}, 'Nuovo record' + (c.pr.e1rm && !c.work.bw ? ' · Forza stimata ' + fmt.num(wDisp(c.pr.e1rm), 1) + ' ' + unit() + (c.prevRecE1 > 0 ? ' (' + pctTxt(Math.round((c.pr.e1rm - c.prevRecE1) / c.prevRecE1 * 100)) + ' sul record precedente)' : '') : ''))) : null,
          foot.length ? h('div', { class: 'wk-exrow-foot' }, foot) : null);
        rowEls.push([c.exId, row]); return row;
      })));
      // sagoma del corpo, fronte e retro: muscoli che hanno lavorato di più, di meno o per niente
      if (hasMap) { bm = BodyMap.card(s.entries); root.append(bm); }
    }
    if (data.fromHistory) {
      // riepilogo riaperto dallo storico: "Chiudi" torna dov'eri; l'eliminazione (prima nella vecchia scheda) sta qui
      const back = () => App.goBack('home');
      root.append(h('button', { class: 'btn primary block lg wk-done-btn', type: 'button', onClick: back }, 'Chiudi'));
      // Dopo l'eliminazione si esce dal riepilogo. Attenzione: la sheet di conferma, chiudendosi, toglie la SUA voce dalla
      // history con un history.back() differito (App.pushBack). Se App.goBack() partisse subito, il suo history.back()
      // consumerebbe proprio quella voce (stesso indirizzo: nessun cambio di pagina) e il riepilogo resterebbe aperto.
      // Quindi si aspetta che la voce della sheet sia sparita (e che la sheet abbia finito di chiudersi), poi si torna indietro.
      const leaveAfterDelete = () => {
        const t0 = Date.now(), hash = location.hash;
        const sheetEntry = () => !!(history.state && history.state.gfBack);
        const go = () => {
          if (location.hash !== hash) return;                                 // si è già usciti (es. tasto Indietro)
          if (sheetEntry() && Date.now() - t0 < 1200) { setTimeout(go, 40); return; }
          App.goBack('home');
          App.toast('Allenamento eliminato');
          // rete di sicurezza: se per qualche motivo si è ancora sul riepilogo eliminato, si va alla Home
          setTimeout(() => { if (location.hash === hash) App.navigate('home'); }, 700);
        };
        setTimeout(go, 320);
      };
      root.append(h('button', { class: 'btn ghost danger wk-more', type: 'button', onClick: () => {
        App.confirm({ title: 'Eliminare l\'allenamento?', message: 'Verrà rimosso dallo storico e dai grafici. L\'operazione non si può annullare.', confirmLabel: 'Elimina', danger: true })
          .then(ok => { if (!ok || !Store.state.sessions.some(x => x.id === s.id)) return; Store.deleteSession(s.id); App.haptic(12); leaveAfterDelete(); });
      } }, ic('trash', 18), 'Elimina allenamento'));
    } else root.append(h('button', { class: 'btn primary block lg wk-done-btn', type: 'button', onClick: () => App.navigate('home') }, 'Fatto'));
    container.append(root);
    const fmtV = v => fmt.num(v, 0);
    countUp(sDur.n, durTo, durRender, 800, 120);
    countUp(sVol.n, volTo, fmtV, 1000, 220);
    countUp(sSets.n, nSets, v => String(v), 700, 320);
    return null;
  }
})();
