/* GymFlow — vista "workout": avvio, allenamento in corso, riepilogo. */
(function () {
  const { h, icon, fmt } = App;
  const ic = (n, s = 20) => h('span', { class: 'icon', html: icon(n, s) });
  const unit = () => Store.unit();
  const wDisp = kg => Store.toDisplay(kg || 0);
  const numStr = v => (!v || isNaN(v)) ? '' : String(Math.round(v * 100) / 100).replace('.', ',');
  const wTxt = kg => fmt.num(wDisp(kg), 1) + ' ' + unit();
  const volTxt = kg => fmt.num(wDisp(kg), 0) + ' ' + unit();
  const restDefault = () => Store.state.settings.restDefault || 90;
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mmss = s => fmt.time(s);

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
  function entryFrom(exId, n, reps, weight, rest) {
    const last = Store.lastSets(exId).filter(s => s.type !== 'warmup');
    const sets = [];
    for (let i = 0; i < (n || 3); i++) {
      const ls = last.length ? (last[i] || last[last.length - 1]) : null;
      sets.push({ reps: ls ? ls.reps : (reps || 0), weight: ls ? ls.weight : (weight || 0), done: false, type: 'normal' });
    }
    return { exId, note: '', sets, restSec: rest || restDefault() };
  }

  function startWorkout(routine) {
    Store.state.active = {
      id: Store.uid(), date: new Date().toISOString(), startedAt: Date.now(),
      routineId: routine ? routine.id : null, name: routine ? routine.name : 'Allenamento libero', note: '',
      entries: routine ? (routine.exercises || []).map(re => entryFrom(re.exId, re.sets, re.reps, re.weight, re.rest)) : []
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
  const workOf = sets => { const n = sets.filter(s => s.type !== 'warmup'); const w = n.reduce((t, s) => t + (s.weight || 0) * (s.reps || 0), 0); return w > 0 ? { v: w, bw: false } : { v: n.reduce((t, s) => t + (s.reps || 0), 0), bw: true }; };
  const bestE1 = sets => sets.filter(s => s.type !== 'warmup').reduce((m, s) => Math.max(m, Store.est1RM(s.weight, s.reps)), 0);
  /** date = data della sessione (per rivedere un allenamento passato: si confronta con quelli PRIMA di lui); null = adesso */
  function buildCompare(entries, date, prList) {
    return entries.map(e => {
      const before = Store.history(e.exId).filter(x => !date || x.date < date);
      const last = before[0];
      const cur = workOf(e.sets), pw = last ? workOf(last.sets) : null;
      const pct = pw && pw.v > 0 && pw.bw === cur.bw ? Math.round((cur.v - pw.v) / pw.v * 100) : null;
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
      h('button', { class: 'wk-min', type: 'button', 'aria-label': 'Indietro', onClick: () => App.navigate('home') }, ic('chevron-left', 22))));
    const sched = Store.entryOn(new Date());   // eccezione di oggi oppure piano settimanale
    const tr = sched && S.routines.find(r => r.id === sched.routineId);
    const setsOf = r => (r.exercises || []).reduce((t, e) => t + (e.sets || 0), 0);
    const exName = id => { const e = Store.exercise(id); return e ? e.name : ''; };
    const estMin = r => { const sec = (r.exercises || []).reduce((t, e) => t + (e.sets || 0) * (40 + (e.rest || restDefault())), 0); return Math.max(5, Math.round(sec / 300) * 5); };
    const musclesOf = r => { const m = []; (r.exercises || []).forEach(e => { const x = Store.exercise(e.exId); if (x && x.muscle && !m.includes(x.muscle)) m.push(x.muscle); }); return m; };
    const plural = (n, one, many) => n === 1 ? one : many;

    root.append(h('h1', { class: 'wk-start-title' }, 'Cosa alleni oggi?'));

    if (tr) {
      const doneToday = S.sessions.some(s => s.routineId === tr.id && Store.dayKey(s.date) === Store.dayKey());
      const exs = tr.exercises || [];
      const stat = (v, l) => h('div', { class: 'wk-today-stat' }, h('span', { class: 'wk-today-sn num' }, String(v)), h('span', { class: 'wk-today-sl' }, l));
      root.append(h('div', { class: 'hero-dark wk-today', style: '--wk-color:' + (tr.color || 'var(--accent)') },
        h('div', { class: 'wk-today-kicker' }, h('span', { class: 'wk-pip' }), doneToday ? 'Oggi · già fatto' : 'Previsto oggi' + (sched.time ? ' · ore ' + sched.time : '')),
        h('div', { class: 'wk-today-name' }, tr.name),
        h('div', { class: 'wk-today-stats' }, stat(exs.length, plural(exs.length, 'esercizio', 'esercizi')), stat(setsOf(tr), 'serie'), stat('~' + estMin(tr), 'min')),
        exs.length ? h('div', { class: 'wk-today-list' },
          exs.slice(0, 4).map(e => h('div', { class: 'wk-today-li' }, h('span', { class: 'wk-today-ln' }, exName(e.exId)), h('span', { class: 'num' }, (e.sets || 0) + ' × ' + (e.reps || 0)))),
          exs.length > 4 ? h('div', { class: 'wk-today-li wk-today-more' }, '+ altri ' + (exs.length - 4)) : null) : null,
        h('button', { class: 'wk-cta wk-today-btn', type: 'button', onClick: () => api.start(tr) }, ic('play', 18), h('span', { class: 'wk-cta-t' }, (doneToday ? 'Rifai ' : 'Inizia ') + tr.name))));
    }

    const others = S.routines.filter(r => !tr || r.id !== tr.id);
    if (!S.routines.length) {
      root.append(h('div', { class: 'wk-callout wk-empty' },
        ic('dumbbell', 22),
        h('div', { class: 'wk-callout-body' }, h('div', { class: 'wk-callout-title' }, 'Nessuna scheda'),
          h('div', { class: 'wk-callout-line muted' }, 'Crea una scheda nel Piano oppure parti subito con un allenamento libero.')),
        h('button', { class: 'wk-pillbtn', type: 'button', onClick: () => App.navigate('plan') }, 'Vai al Piano')));
    }
    if (others.length) {
      root.append(h('div', { class: 'wk-sec-row' }, h('h2', { class: 'wk-sec' }, tr ? 'Altre schede' : 'Le tue schede'), h('span', { class: 'wk-sec-sub' }, others.length + ' ' + plural(others.length, 'scheda', 'schede'))));
      root.append(h('div', { class: 'wk-car' }, others.map(r => {
        const la = lastDone(r.id), n = (r.exercises || []).length, mus = musclesOf(r).slice(0, 3).join(' · ');
        return h('button', { class: 'wk-rcard', type: 'button', style: '--wk-color:' + (r.color || 'var(--accent)'), 'aria-label': 'Inizia ' + r.name, onClick: () => api.start(r) },
          h('span', { class: 'wk-rcard-top' }, h('span', { class: 'wk-pip' }), h('span', { class: 'wk-rcard-last' }, la ? 'Ultima volta ' + ago(la) : 'Mai fatta')),
          h('span', { class: 'wk-rcard-name' }, r.name),
          h('span', { class: 'wk-rcard-sub' }, `${n} ${plural(n, 'esercizio', 'esercizi')} · ${setsOf(r)} serie`),
          h('span', { class: 'wk-rcard-mus' }, mus || ' '),
          h('span', { class: 'wk-rcard-go' }, ic('play', 14), 'Inizia'));
      })));
    }
    root.append(h('div', { class: 'wk-group wk-free-grp' },
      h('button', { class: 'wk-lrow wk-free', type: 'button', onClick: () => api.start(null) },
        h('span', { class: 'wk-lrow-ic' }, ic('plus', 20)),
        h('span', { class: 'wk-lrow-main' }, h('span', { class: 'wk-lrow-name' }, 'Allenamento libero'),
          h('span', { class: 'wk-lrow-sub' }, 'Scegli gli esercizi mentre ti alleni')),
        h('span', { class: 'wk-lrow-chev' }, ic('chevron-right', 18)))));
    container.append(root);
    return null;
  }

  // ================================================================ IN CORSO
  function renderActive(container, api) {
    const act = () => Store.state.active;
    const recCache = new Map(), prevCache = new Map(), refs = new WeakMap(), cards = new Map();
    let alive = true, wl = null, clockId = null;

    const prevSets = exId => { if (!prevCache.has(exId)) prevCache.set(exId, Store.lastSets(exId)); return prevCache.get(exId); };
    const records = exId => { if (!recCache.has(exId)) recCache.set(exId, Store.records(exId, act().id)); return recCache.get(exId); };
    function prevFor(entry, set) {
      const warm = set.type === 'warmup';
      const k = entry.sets.filter(s => (s.type === 'warmup') === warm).indexOf(set);
      return prevSets(entry.exId).filter(s => (s.type === 'warmup') === warm)[k] || null;
    }
    /** set (Set) che battono lo storico (e i set precedenti della sessione) */
    function prInfo(entry) {
      // Senza storico si parte da zero: la prima serie valida di un esercizio è già un record.
      const res = new Set(), rec = records(entry.exId);
      let bw = rec.weight || 0, be = rec.e1rm || 0, br = rec.bwReps || 0;
      entry.sets.forEach(s => {
        if (!s.done || s.type === 'warmup' || !s.reps) return;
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
    const finBottom = h('button', { class: 'wk-cta wk-finish-bottom', type: 'button', onClick: finish }, ic('check', 18), 'Termina allenamento');
    const head = h('header', { class: 'wk-head' },
      h('div', { class: 'wk-head-top' },
        h('button', { class: 'wk-min', type: 'button', 'aria-label': 'Minimizza: l\'allenamento resta attivo', onClick: () => App.navigate('home') }, ic('chevron-down', 22)),
        h('div', { class: 'wk-head-title' }, clockEl, h('div', { class: 'wk-head-name' }, h('span', { class: 'wk-pip' }), nameEl, statEl)),
        h('button', { class: 'wk-finish', type: 'button', onClick: finish }, 'Termina')),
      h('div', { class: 'wk-prog', role: 'progressbar', 'aria-label': 'Avanzamento serie' }, barEl));

    function refreshHeader() {
      const a = act(); if (!a) return;
      let total = 0, done = 0;
      a.entries.forEach(e => e.sets.forEach(s => { total++; if (s.done) done++; }));
      statEl.textContent = total ? ` · ${done}/${total}` : '';
      barEl.style.width = (total ? done / total * 100 : 0) + '%';
      finBottom.classList.toggle('show', total > 0 && done === total);
      return { total, done };
    }
    function tickClock() {
      const a = act(); if (!a) return;
      clockTxt.textContent = mmss((Date.now() - (a.startedAt || Date.parse(a.date))) / 1000);
    }

    // ---------- righe serie
    function refreshRow(entry, set, pop, prs) {
      const r = refs.get(set); if (!r) return;
      prs = prs || prInfo(entry);
      const warm = set.type === 'warmup', isPr = prs.has(set);
      r.row.classList.toggle('done', !!set.done);
      r.row.classList.toggle('warmup', warm);
      r.row.classList.toggle('pr', isPr);
      r.chk.setAttribute('aria-pressed', set.done ? 'true' : 'false');
      if (pop && set.done && !reduceMotion()) {
        r.row.classList.remove('pop'); void r.row.offsetWidth; r.row.classList.add('pop');
        clearTimeout(r.pt); r.pt = setTimeout(() => r.row.classList.remove('pop'), 900);
      }
      r.sn.textContent = warm ? 'R' : String(entry.sets.filter(s => s.type !== 'warmup').indexOf(set) + 1);
      r.sn.setAttribute('aria-label', warm ? 'Serie di riscaldamento' : 'Serie normale');
      const p = prevFor(entry, set);
      r.prev.textContent = p ? `${numStr(wDisp(p.weight)) || 0} × ${p.reps}` : '—';
      r.prev.disabled = !p;
      r.meta.replaceChildren();
      if (set.done && !warm && set.weight && set.reps) {
        if (isPr) r.meta.append(h('span', { class: 'wk-pr-badge' }, ic('trophy', 14), 'Record'));
        r.meta.append(h('span', {}, `Forza stimata ${fmt.num(wDisp(Store.est1RM(set.weight, set.reps)), 1)} ${unit()}`));
      }
    }
    const refreshEntry = entry => { const prs = prInfo(entry); entry.sets.forEach(s => refreshRow(entry, s, false, prs)); updateSummary(entry); };

    // ---------- stato aperto/compatto delle card
    const openMap = new Map(), cardRefs = new Map();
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
      r.count.replaceChildren(...(comp ? [ic('check', 14)] : []), `${done}/${entry.sets.length}`, h('span', { class: 'wk-ex-unit' }, ' serie'));
      r.card.classList.toggle('complete', comp);
    }
    function changed(entry) { Store.save('active'); refreshEntry(entry); refreshHeader(); }

    function syncInputs(set) {
      const r = refs.get(set); if (!r) return;
      r.wIn.value = numStr(wDisp(set.weight)); r.rIn.value = numStr(set.reps);
      fit(r.wIn); fit(r.rIn);
    }
    /** numeri lunghi (es. 187,5 o 1000): carattere più piccolo, così non vengono tagliati nel campo */
    function fit(input) { input.classList.toggle('long', input.value.length >= 5); }

    function cell(entry, set, field) {
      const isW = field === 'weight';
      const input = h('input', {
        class: 'wk-in num', type: 'text', inputMode: 'decimal', placeholder: '0',
        value: isW ? numStr(wDisp(set.weight)) : numStr(set.reps), 'aria-label': isW ? 'Peso' : 'Ripetizioni', autocomplete: 'off', enterkeyhint: isW ? 'next' : 'done', maxlength: isW ? '7' : '4'
      });
      fit(input);
      input.addEventListener('focus', () => { const sel = () => { try { input.select(); input.setSelectionRange(0, 99); } catch (e) { } }; sel(); setTimeout(sel, 30); });
      input.addEventListener('input', () => {
        const v = input.value.replace(isW ? /[^0-9.,]/g : /[^0-9]/g, '');
        if (v !== input.value) input.value = v;
        if (isW) set.weight = Store.fromDisplay(v); else set.reps = parseInt(v, 10) || 0;
        fit(input); changed(entry);
      });
      input.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const r = refs.get(set);
        if (isW && r) r.rIn.focus(); else input.blur();
      });
      const inc = isW ? (unit() === 'lb' ? '5' : '2,5') : '1';
      const step = (dir, label) => h('button', {
        class: 'wk-step', type: 'button', tabindex: '-1', 'aria-label': label,
        onMousedown: e => e.preventDefault(), onClick: () => bump(entry, set, field, dir)
      }, (dir < 0 ? '−' : '+') + inc);
      return { input, el: h('div', { class: 'wk-cell' }, input), steps: h('div', { class: 'wk-stepgrp wk-stepgrp-' + field }, step(-1, isW ? 'Peso meno' : 'Ripetizioni meno'), step(1, isW ? 'Peso più' : 'Ripetizioni più')) };
    }

    function bump(entry, set, field, dir) {
      if (field === 'weight') {
        const st = unit() === 'lb' ? 5 : 2.5;
        const nd = Math.max(0, Math.round((wDisp(set.weight) + dir * st) * 100) / 100);
        set.weight = Store.fromDisplay(nd);
      } else set.reps = Math.max(0, (set.reps || 0) + dir);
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
      const sn = h('button', { class: 'wk-sn', type: 'button', onClick: () => cycleType(entry, set) });
      const prev = h('button', { class: 'wk-prev num', type: 'button', 'aria-label': 'Copia dalla volta scorsa', onClick: () => copyPrev(entry, set) });
      const cw = cell(entry, set, 'weight'), cr = cell(entry, set, 'reps');
      const chk = h('button', { class: 'wk-chk', type: 'button', 'aria-label': 'Completa serie', onClick: () => toggleDone(entry, set) }, h('span', { class: 'icon', html: icon('check', 22) }));
      const meta = h('div', { class: 'wk-meta' });
      const steps = h('div', { class: 'wk-steps' }, cw.steps, cr.steps);
      const main = h('div', { class: 'wk-set-main' }, sn, prev, cw.el, cr.el, chk, steps, meta);
      const bg = h('div', { class: 'wk-set-bg' }, ic('trash', 22));
      const row = h('div', { class: 'wk-set' }, bg, main);
      // gli stepper ± compaiono solo mentre un campo è a fuoco
      row.addEventListener('focusin', e => { if (e.target.classList && e.target.classList.contains('wk-in')) row.classList.add('editing'); });
      row.addEventListener('focusout', e => { const n = e.relatedTarget; if (!(n && n.classList && n.classList.contains('wk-in') && row.contains(n))) row.classList.remove('editing'); });
      refs.set(set, { row, main, sn, prev, wIn: cw.input, rIn: cr.input, chk, meta });
      attachSwipe(row, main, () => deleteSet(entry, set, row));
      return row;
    }

    // ---------- azioni sulle serie
    function toggleDone(entry, set) {
      const before = prInfo(entry);
      if (!set.done && !set.reps) {
        const p = prevFor(entry, set);
        if (p) { set.reps = p.reps; if (!set.weight) set.weight = p.weight; syncInputs(set); }
      }
      set.done = !set.done;
      Store.save('active');
      const prs = prInfo(entry);
      entry.sets.forEach(s => refreshRow(entry, s, s === set, prs));
      updateSummary(entry);
      const prog = refreshHeader();
      if (!set.done) { App.haptic(8); return; }
      const ex = Store.exercise(entry.exId);
      if (prs.has(set) && !before.has(set)) {
        App.haptic([30, 50, 30, 50, 80]);
        App.toast(`Record · ${ex.name}: ${wTxt(set.weight)} × ${set.reps}`, { kind: 'success', ms: 3200 });
      } else App.haptic(18);
      const last = entry.sets.indexOf(set) === entry.sets.length - 1;
      if (!last && window.RestTimer) RestTimer.start(entry.restSec || restDefault(), { label: ex.name });
      if (prog && prog.total && prog.done === prog.total && !(prs.has(set) && !before.has(set))) App.toast('Tutto fatto! Premi Termina', { kind: 'success' });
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
    function copyPrev(entry, set) {
      const p = prevFor(entry, set); if (!p) return;
      set.weight = p.weight; set.reps = p.reps; syncInputs(set); App.haptic(10); changed(entry);
      const r = refs.get(set);
      if (r) [r.wIn, r.rIn].forEach(i => { i.parentNode.classList.remove('flash'); void i.offsetWidth; i.parentNode.classList.add('flash'); });
    }
    function addSet(entry) {
      const l = entry.sets[entry.sets.length - 1];
      entry.sets.push({ reps: l ? l.reps : 10, weight: l ? l.weight : 0, done: false, type: 'normal' });
      Store.save('active'); rebuildCard(entry); refreshHeader(); App.haptic(8);
    }
    function deleteSet(entry, set, row) {
      const run = () => {
        const i = entry.sets.indexOf(set); if (i < 0) return;
        entry.sets.splice(i, 1);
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
      const head = h('div', {
        class: 'wk-ex-head', role: 'button', tabindex: '0', 'aria-expanded': open ? 'true' : 'false',
        onClick: () => setOpen(entry, !openMap.get(entry)),
        onKeydown: e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === head) { e.preventDefault(); setOpen(entry, !openMap.get(entry)); } }
      },
        h('span', { class: 'wk-ex-ic' }, ic(App.exIconName(ex), 20)),
        h('div', { class: 'wk-ex-title' },
          h('div', { class: 'wk-ex-name' }, ex.name),
          h('div', { class: 'wk-ex-sub' }, ex.muscle || '')),
        count,
        h('button', { class: 'wk-dots', type: 'button', 'aria-label': 'Altre opzioni esercizio', onClick: e => { e.stopPropagation(); exMenu(entry); } }, ic('dots', 20)),
        h('span', { class: 'wk-chev', html: icon('chevron-right', 18) }));
      const body = h('div', { class: 'wk-ex-body' }, h('div', { class: 'wk-ex-inner' },
        entry.note ? h('div', { class: 'wk-ex-note', onClick: () => noteEdit(entry) }, ic('notes', 14), h('span', {}, entry.note)) : null,
        h('div', { class: 'wk-set-head' }, h('span', {}, 'Serie'), h('span', {}, 'Precedente'), h('span', {}, unit()), h('span', {}, 'Rips'), h('span', {})),
        setsEl,
        h('button', { class: 'wk-add-set', type: 'button', onClick: () => addSet(entry) }, ic('plus', 16), 'Aggiungi serie')));
      body.inert = !open;
      const card = h('div', { class: 'wk-ex' + (open ? ' open' : '') }, head, body);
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
      entry.sets.unshift({ reps: first ? first.reps : 10, weight: w, done: false, type: 'warmup' });
      Store.save('active'); rebuildCard(entry); refreshHeader(); App.haptic(8);
    }
    const plateWeight = entry => { const s = entry.sets.find(x => x.type !== 'warmup' && x.weight) || entry.sets.find(x => x.weight); return s ? s.weight : 0; };

    // ---------- menu e sheet
    function exMenu(entry) {
      const es = act().entries, i = es.indexOf(entry);
      menuSheet(Store.exercise(entry.exId).name, [
        { icon: 'notes', label: entry.note ? 'Modifica nota' : 'Aggiungi nota', onClick: () => noteEdit(entry) },
        { icon: 'timer', label: 'Cambia recupero', sub: mmss(entry.restSec || restDefault()), onClick: () => restSheet(entry) },
        { icon: 'scale', label: 'Calcolatore dischi', onClick: () => platesSheet(plateWeight(entry)) },
        { icon: 'flame', label: 'Aggiungi riscaldamento', onClick: () => addWarmup(entry) },
        { icon: 'minus', label: 'Elimina ultima serie', disabled: !entry.sets.length, onClick: () => { const l = entry.sets[entry.sets.length - 1]; if (l) deleteSet(entry, l, refs.get(l) && refs.get(l).row); } },
        { icon: 'arrow-up', label: 'Sposta su', disabled: i <= 0, onClick: () => move(entry, -1) },
        { icon: 'arrow-down', label: 'Sposta giù', disabled: i >= es.length - 1, onClick: () => move(entry, 1) },
        { icon: 'refresh', label: 'Sostituisci esercizio', onClick: () => replaceEx(entry) },
        { icon: 'trash', label: 'Rimuovi esercizio', danger: true, onClick: () => removeEx(entry) }
      ]);
    }
    function noteEdit(entry) {
      textSheet({ title: 'Nota esercizio', value: entry.note, multiline: true, placeholder: 'Es. presa stretta, cedimento…', onSave: v => { entry.note = v; Store.save('active'); rebuildCard(entry); } });
    }
    function restSheet(entry) {
      let v = entry.restSec || restDefault();
      const out = h('div', { class: 'wk-rest-val num' });
      const chips = [30, 45, 60, 90, 120, 180, 240, 300];
      const chipEls = chips.map(c => h('button', { class: 'chip', type: 'button', onClick: () => set(c) }, mmss(c)));
      const set = n => { v = Math.max(0, Math.min(900, n)); out.textContent = mmss(v); chipEls.forEach((el, i) => el.classList.toggle('active', chips[i] === v)); };
      set(v);
      App.sheet({
        title: 'Tempo di recupero',
        body: h('div', { class: 'stack' },
          h('div', { class: 'wk-rest-row' }, h('button', { class: 'btn secondary wk-stepbtn', type: 'button', onClick: () => set(v - 15) }, '−15'), out, h('button', { class: 'btn secondary wk-stepbtn', type: 'button', onClick: () => set(v + 15) }, '+15')),
          h('div', { class: 'wk-chips' }, chipEls)),
        actions: [{ label: 'Salva', kind: 'primary', onClick: () => { entry.restSec = v; Store.save('active'); rebuildCard(entry); } }, { label: 'Annulla', kind: 'ghost' }]
      });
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
          const ne = entryFrom(id, entry.sets.length || 3, (entry.sets[0] && entry.sets[0].reps) || 10, 0, entry.restSec);
          entry.exId = id; entry.sets = ne.sets;
          Store.save('active'); rebuildCard(entry); refreshHeader();
        }
      });
    }
    function addExercises() {
      pick({
        title: 'Aggiungi esercizi', multi: true, selected: [], onPick: ids => {
          ids = [].concat(ids || []); if (!ids.length || !alive) return;
          const first = act().entries.length;
          ids.forEach(id => act().entries.push(entryFrom(id, 3, 10, 0, null)));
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
        exId: e.exId, ...(e.note ? { note: e.note } : {}),
        sets: e.sets.filter(s => s.done).map(s => ({ reps: s.reps || 0, weight: s.weight || 0, done: true, type: s.type === 'warmup' ? 'warmup' : 'normal' }))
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
      listEl.replaceChildren(...(es.length ? es.map(buildCard) : [h('div', { class: 'wk-callout wk-empty' }, ic('dumbbell', 22),
        h('div', { class: 'wk-callout-body' }, h('div', { class: 'wk-callout-title' }, 'Nessun esercizio'),
          h('div', { class: 'wk-callout-line muted' }, 'Aggiungi il primo esercizio per iniziare.')))]));
      window.scrollTo(0, y);
    }

    const root = h('div', { class: 'wk-root wk-active', style: '--wk-color:' + (routineColor() || 'var(--accent)') },
      head, listEl,
      h('button', { class: 'wk-add-ex', type: 'button', onClick: addExercises }, ic('plus', 18), 'Aggiungi esercizio'),
      finBottom,
      h('button', { class: 'wk-link wk-more', type: 'button', onClick: headerMenu }, ic('dots', 18), 'Altre opzioni'));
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

    let deltaEl = null;
    if (data.prevVol && s.volume) {
      const pct = Math.round((s.volume - data.prevVol) / data.prevVol * 100);
      deltaEl = h('div', { class: 'wk-delta-wrap' },
        h('span', { class: 'delta ' + (pct > 0 ? 'up' : pct < 0 ? 'down' : '') }, ic(pct < 0 ? 'arrow-down' : 'arrow-up', 13), (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct) + '%'),
        h('span', { class: 'wk-delta-cap' }, 'vs ultima volta'));
    }
    const eVol = h('span', { class: 'big-num wk-bn num' }), eDur = h('span', { class: 'wk-sbn num' }), eSets = h('span', { class: 'wk-sbn num' });

    root.append(h('div', { class: 'hero-dark wk-hero' },
      h('div', { class: 'wk-hero-top' },
        h('span', { class: 'wk-hero-badge' }, ic('check', 22)),
        h('div', { class: 'wk-hero-txt' },
          h('h1', { class: 'wk-hero-title' }, data.fromHistory ? 'Com\'è andata' : 'Allenamento completato'),
          h('div', { class: 'wk-hero-sub hd-sub' }, s.name + ' · ' + fmt.date(s.date, { weekday: 'long', day: 'numeric', month: 'long' })))),
      h('div', { class: 'wk-hero-main' },
        h('div', { class: 'wk-bigrow-lab' }, bwOnly ? 'Ripetizioni' : 'Carico totale'),
        h('div', { class: 'wk-hero-valrow' }, h('div', { class: 'wk-bigrow-val' }, eVol, bwOnly ? null : h('small', {}, unit())), deltaEl)),
      h('div', { class: 'wk-hero-subs' },
        h('div', { class: 'wk-hs' }, h('div', { class: 'wk-bigrow-lab' }, 'Durata'), h('div', { class: 'wk-hs-val' }, eDur, h('small', {}, durUnit))),
        h('div', { class: 'wk-hs' }, h('div', { class: 'wk-bigrow-lab' }, 'Serie'), h('div', { class: 'wk-hs-val' }, eSets)))));

    const cmp = data.compare || [];
    const pctTxt = p => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%';
    const workTxt = w => w.bw ? w.v + ' rip.' : fmt.num(wDisp(w.v), 0) + ' ' + unit();
    const setTxt = s => (s.weight ? fmt.num(wDisp(s.weight), 1) + '×' + s.reps : s.reps + ' rip.');
    if (cmp.length) {
      // riga verdetto: stat in linea (senza contenitore) — quanti esercizi sono migliorati / uguali / peggiorati e quanti record
      const up = cmp.filter(c => c.pct > 0).length, same = cmp.filter(c => c.pct === 0).length, down = cmp.filter(c => c.pct < 0).length, firsts = cmp.filter(c => c.pct === null).length;
      const vcol = (cls, n, lab) => h('div', { class: 'wk-vcol ' + cls }, h('span', { class: 'wk-vnum num' }, String(n)), h('span', { class: 'wk-vlab' }, lab));
      root.append(h('div', { class: 'wk-verdict', role: 'group', 'aria-label': 'Verdetto dell\'allenamento' },
        vcol('up', up, 'Migliorati'), vcol('same', same, 'Uguali'), vcol('down', down, 'Peggiorati'), vcol('rec', data.prList.length, 'Record')));
      if (firsts === cmp.length) root.append(h('p', { class: 'wk-note' }, ic('info', 15), 'Primo allenamento con questi esercizi: dalla prossima volta vedrai qui il confronto in percentuale.'));

      // record in evidenza: callout
      if (data.prList.length) {
        const n = data.prList.length;
        root.append(h('div', { class: 'wk-callout wk-rec-callout' }, ic('trophy', 22),
          h('div', { class: 'wk-callout-body' },
            h('div', { class: 'wk-callout-title' }, n === 1 ? 'Nuovo record' : n + ' nuovi record'),
            data.prList.map(p => {
              const ex = Store.exercise(p.exId);
              return h('div', { class: 'wk-callout-line' }, h('span', { class: 'wk-callout-ex' }, ex.name), h('span', { class: 'num' }, p.weight ? `${fmt.num(wDisp(p.weight), 1)} ${unit()} × ${p.reps}` : p.reps + ' rip.'));
            }))));
      }

      const hasMap = !!(window.BodyMap && BodyMap.card && s.entries.length);
      let bm = null, sel = null; const rowEls = [];
      // tocco su un esercizio: la sagoma qui sotto mostra solo i muscoli di quell'esercizio (di nuovo: tutto l'allenamento)
      const pick = (id) => { sel = sel === id ? null : id; rowEls.forEach(([k, r]) => r.classList.toggle('picked', k === sel)); if (bm) { bm.setFilter(sel); bm.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };
      root.append(h('h2', { class: 'wk-sec wk-sec-lg' }, 'Esercizio per esercizio'));
      if (hasMap) root.append(h('p', { class: 'wk-note wk-note-top' }, ic('info', 15), 'Tocca un esercizio per vedere quali muscoli ha lavorato.'));
      root.append(h('div', { class: 'wk-group wk-exgrp' }, cmp.map((c, i) => {
        const ex = Store.exercise(c.exId), normal = c.sets.filter(x => x.type !== 'warmup');
        const chip = c.pct === null
          ? h('span', { class: 'delta' }, c.first ? 'Nuovo' : '—')
          : h('span', { class: 'delta ' + (c.pct > 0 ? 'up' : c.pct < 0 ? 'down' : '') }, c.pct !== 0 ? ic(c.pct > 0 ? 'arrow-up' : 'arrow-down', 13) : null, c.pct === 0 ? 'Uguale' : pctTxt(c.pct));
        // barra di confronto: lavoro di oggi (pieno) contro la volta scorsa (tacca)
        const pv = c.prevWork && c.prevWork.bw === c.work.bw && c.prevWork.v > 0 ? c.prevWork.v : null;
        let bar = null;
        if (pv && c.work.v > 0) {
          const mx = Math.max(c.work.v, pv);
          bar = h('div', { class: 'wk-cmp', 'aria-hidden': 'true' },
            h('span', { class: 'wk-cmp-fill ' + (c.pct > 0 ? 'up' : c.pct < 0 ? 'down' : ''), style: `width:${(c.work.v / mx * 100).toFixed(1)}%;animation-delay:${.35 + i * .06}s` }),
            h('span', { class: 'wk-cmp-tick', style: `left:${(pv / mx * 100).toFixed(1)}%` }));
        }
        const foot = [];
        if (c.prevWork) foot.push(h('span', {}, 'Volta scorsa ' + workTxt(c.prevWork) + (c.lastDate ? ' · ' + fmt.date(c.lastDate, { day: 'numeric', month: 'short' }) : '')));
        if (!c.pr && c.pctStrength !== null && !c.work.bw) foot.push(h('span', { class: c.pctStrength > 0 ? 'up' : c.pctStrength < 0 ? 'down' : '' }, 'Forza stimata ' + fmt.num(wDisp(c.e1), 1) + ' ' + unit() + ' (' + (c.pctStrength === 0 ? 'invariata' : pctTxt(c.pctStrength)) + ')'));
        const row = h('div', { class: 'wk-exrow' + (hasMap ? ' pickable' : '') + (c.pr ? ' rec' : ''), style: `animation-delay:${.3 + i * .05}s`,
          role: hasMap ? 'button' : null, tabindex: hasMap ? '0' : null,
          onClick: hasMap ? () => pick(c.exId) : null, onKeydown: hasMap ? ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(c.exId); } } : null },
          h('div', { class: 'wk-exrow-top' },
            h('span', { class: 'wk-exrow-ic' + (c.pr ? ' acc' : '') }, ic(App.exIconName(ex), 20)),
            h('span', { class: 'wk-exrow-main' }, h('span', { class: 'wk-exrow-name' }, ex.name), h('span', { class: 'wk-exrow-sub' }, normal.length + ' serie · ' + workTxt(c.work))),
            chip),
          bar,
          h('div', { class: 'wk-exrow-sets num' }, c.sets.map(s => h('span', { class: s.type === 'warmup' ? 'warm' : '' }, (s.type === 'warmup' ? 'R ' : '') + setTxt(s)))),
          c.pr ? h('div', { class: 'wk-rec-line' }, ic('trophy', 15), h('span', {}, 'Nuovo record' + (c.pr.e1rm && !c.work.bw ? ' · Forza stimata ' + fmt.num(wDisp(c.pr.e1rm), 1) + ' ' + unit() + (c.prevRecE1 > 0 ? ' (' + pctTxt(Math.round((c.pr.e1rm - c.prevRecE1) / c.prevRecE1 * 100)) + ' sul record precedente)' : '') : ''))) : null,
          foot.length ? h('div', { class: 'wk-exrow-foot' }, foot) : null);
        rowEls.push([c.exId, row]); return row;
      })));
      // sagoma del corpo, fronte e retro: muscoli che hanno lavorato di più, di meno o per niente
      if (hasMap) { bm = BodyMap.card(s.entries); root.append(bm); }
    }
    if (data.fromHistory) {
      // riepilogo riaperto dallo storico: "Chiudi" torna dov'eri; l'eliminazione (prima nella vecchia scheda) sta qui
      const back = () => { if (history.length > 1) history.back(); else App.navigate('home'); };
      root.append(h('button', { class: 'wk-cta wk-done-btn', type: 'button', onClick: back }, ic('check', 18), 'Chiudi'));
      root.append(h('button', { class: 'wk-link wk-more', type: 'button', onClick: () => {
        App.confirm({ title: 'Eliminare l\'allenamento?', message: 'Verrà rimosso dallo storico e dai grafici. L\'operazione non si può annullare.', confirmLabel: 'Elimina', danger: true })
          .then(ok => { if (ok) { Store.deleteSession(s.id); App.toast('Allenamento eliminato'); back(); } });
      } }, ic('trash', 18), 'Elimina allenamento'));
    } else root.append(h('button', { class: 'wk-cta wk-done-btn', type: 'button', onClick: () => App.navigate('home') }, ic('check', 18), 'Fatto'));
    container.append(root);
    const fmtV = v => fmt.num(v, 0);
    countUp(eDur, durTo, durRender, 800, 120);
    countUp(eVol, volTo, fmtV, 1000, 220);
    countUp(eSets, nSets, v => String(v), 700, 320);
    return null;
  }
})();
