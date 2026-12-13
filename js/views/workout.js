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
  // anellino di avanzamento nella testata di ogni esercizio (viewBox 28)
  const RING_R = 11, RING_C = +(2 * Math.PI * RING_R).toFixed(2);
  // serie a tempo: nel campo si scrivono solo cifre, come su un timer ("130" = 1:30)
  const secStr = s => s > 0 ? fmt.time(s) : '';
  const digitsToSec = d => { d = String(d || '').replace(/\D/g, '').slice(-4); if (!d) return 0; const n = d.padStart(3, '0'); return (parseInt(n.slice(0, -2), 10) || 0) * 60 + (parseInt(n.slice(-2), 10) || 0); };
  const digitsView = d => { d = String(d || '').replace(/\D/g, '').replace(/^0+/, '').slice(-4); if (!d) return ''; const n = d.padStart(3, '0'); return (parseInt(n.slice(0, -2), 10) || 0) + ':' + n.slice(-2); };
  /** "60 kg × 8", "8 rip.", "0:45", "20 kg × 0:45" */
  const setLabel = (s, withUnit) => {
    const w = s.weight ? fmt.num(wDisp(s.weight), 1) + (withUnit ? ' ' + unit() : '') : '';
    if (s.sec && !s.reps) return w ? w + ' × ' + fmt.time(s.sec) : fmt.time(s.sec);
    // drop set: "20 × 8 + 10 × 6"
    const drops = Store.setDrops(s).map(d => ' + ' + fmt.num(wDisp(d.weight), 1) + ' × ' + (d.reps || 0)).join('');
    return (w ? w + ' × ' + (s.reps || 0) : (s.reps || 0) + ' rip.') + drops;
  };
  /** passo dei pesi nei campi (unità mostrata): 2,5 kg / 5 lb */
  const wStep = () => unit() === 'lb' ? 5 : 2.5;
  /** pesi del riscaldamento (5.3): con N serie si sale dal 50% verso il carico di lavoro, w_i = lavoro × (0,5 + 0,5 × i / N),
   *  arrotondato al passo e mai sopra il carico di lavoro. Ritorna i kg delle N serie. */
  const warmWeights = (workKg, n) => {
    const top = wDisp(workKg || 0), st = wStep(), out = [];
    for (let i = 0; i < n; i++) out.push(top > 0 ? Store.fromDisplay(Math.min(top, Math.max(0, Math.round(top * (0.5 + 0.5 * i / n) / st) * st))) : 0);
    return out;
  };
  const copyDrops = s => (s && Array.isArray(s.drops) && s.drops.length ? s.drops.map(d => ({ weight: d.weight || 0, reps: d.reps || 0 })) : null);

  /** Campi numerici senza "seleziona tutto" al tocco: su Android la selezione fa comparire la barra di sistema
   *  (Visualizza / Taglia / Copia). Il cursore va in fondo e il valore resta visibile ("pronto": testo in accento);
   *  la PRIMA cifra digitata sostituisce il valore, come con la selezione ma senza barra. Una virgola come primo tasto
   *  invece si aggiunge al numero (60 -> 60,5). Cancellare funziona normalmente. */
  function typeToReplace(input, decimal) {
    let fresh = false, base = '';
    const caretEnd = () => { if (document.activeElement !== input) return; try { const n = input.value.length; input.setSelectionRange(n, n); } catch (e) { } };
    const mark = v => { fresh = v; input.classList.toggle('fresh', v && !!input.value); };
    let t0 = 0;
    input.addEventListener('focus', () => { base = input.value; t0 = Date.now(); mark(true); caretEnd(); setTimeout(caretEnd, 0); });
    input.addEventListener('blur', () => mark(false));
    // secondo tocco nel campo già attivo = l'utente sposta il cursore: da lì in poi si scrive normalmente
    input.addEventListener('click', () => { if (fresh && Date.now() - t0 > 350) mark(false); });
    // registrato prima del gestore normale del campo: riscrive il valore e poi lascia lavorare quello
    input.addEventListener('input', e => {
      if (!fresh) return;
      mark(false);
      if (input.readOnly || (e.inputType && !/^insert/.test(e.inputType))) return;
      const v = input.value;
      const added = e.data != null ? String(e.data) : (v.startsWith(base) ? v.slice(base.length) : v);
      if (decimal && /^[.,]/.test(added)) return;
      if (added && v !== added) { input.value = added; try { input.setSelectionRange(added.length, added.length); } catch (er) { } }
    });
  }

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
      else { const dr = copyDrops(ls); if (dr) st.drops = dr; }   // drop set della volta scorsa: si ripropone uguale
      work.push(st);
    }
    // serie di riscaldamento previste nella scheda: carico a salire dal 50% verso quello di lavoro (warmWeights).
    // wAuto = peso calcolato (non toccato): se cambi il peso della prima serie di lavoro si ricalcola da solo
    const nW = Math.max(0, Math.min(5, parseInt(o.warm, 10) || 0)), warm = [];
    const ww = warmWeights(work[0] ? work[0].weight : 0, nW);
    for (let k = 0; k < nW; k++) {
      const lw = lastW.length >= nW ? lastW[k] : null;
      const st = { reps: timed ? 0 : (lw && lw.reps ? lw.reps : Math.max(5, Math.min(12, (work[0] && work[0].reps) || reps || 10))), weight: ww[k], done: false, type: 'warmup', wAuto: true };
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
  /** Azione scelta in un menu: parte DOPO che la sheet ha tolto la sua voce dalla history (App.pushBack → history.back()
   *  differito). Prima partiva dopo 80 ms fissi: se il ritorno nella history arrivava dopo la modifica della pagina
   *  (telefono lento), il ripristino dello scorrimento del browser lavorava su una pagina già cambiata. In più la
   *  posizione della pagina al momento del tocco viene rimessa se nel frattempo qualcosa l'ha spostata. */
  function afterSheet(fn, y0) {
    const t0 = Date.now();
    const go = () => {
      if (history.state && history.state.gfBack && Date.now() - t0 < 450) { setTimeout(go, 16); return; }
      if (y0 != null && Math.abs(window.scrollY - y0) > 1) window.scrollTo(0, y0);
      fn();
    };
    setTimeout(go, 60);
  }
  function menuSheet(title, items) {
    let sh;
    const list = h('div', { class: 'list wk-menu' }, items.filter(Boolean).map(it =>
      h('button', {
        class: 'list-item' + (it.danger ? ' wk-danger' : ''), type: 'button', disabled: it.disabled,
        onClick: e => { const y0 = window.scrollY; if (e && e.currentTarget && e.currentTarget.blur) e.currentTarget.blur(); sh.close(); afterSheet(it.onClick, y0); }
      },h('span', { class: 'li-icon' }, ic(it.icon || 'dots', 20)), h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, it.label)), it.sub ? h('span', { class: 'li-trailing muted' }, it.sub) : null)));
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
    typeToReplace(input, true);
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
    const w = n.reduce((t, s) => t + Store.setVolume(s), 0); return w > 0 ? { v: w, bw: false } : { v: n.reduce((t, s) => t + (s.reps || 0), 0), bw: true };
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
      const setMode = (fn, keepScroll) => {
        const y = window.scrollY;
        if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
        container.innerHTML = '';
        cleanup = fn() || null;
        window.scrollTo(0, keepScroll ? y : 0);
      };
      const api = {
        showStart: () => setMode(() => renderStart(container, api)),
        showActive: () => setMode(() => renderActive(container, api)),
        showSummary: (data, o) => setMode(() => renderSummary(container, data, api, o), o && o.quiet),
        start(routine) { startWorkout(routine); api.showActive(); if (!routine) setTimeout(() => api.addExercises && api.addExercises(), 350); }
      };
      // riepilogo di un allenamento già fatto (#/workout?summary=ID): stessa schermata di fine allenamento
      if (params.summary) {
        const s = Store.state.sessions.find(x => x.id === params.summary);
        if (s) {
          api.showSummary(dataForSession(s));
          // l'allenamento può essere modificato (SessionEdit, js/session-edit.js) mentre il riepilogo è aperto: si ridisegna
          // senza ingressi animati e restando dov'eri. Se viene eliminato non si fa nulla (ci pensa leaveAfterDelete).
          let snap = JSON.stringify(s);
          const off = Store.on(() => {
            const n = Store.state.sessions.find(x => x.id === params.summary); if (!n) return;
            const j = JSON.stringify(n); if (j === snap) return;
            snap = j; api.showSummary(dataForSession(n), { quiet: true });
          });
          return () => { off(); if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; } };
        }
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
    const sched = Store.entryOn(new Date());   // eccezione di oggi oppure piano settimanale
    const tr = sched && S.routines.find(r => r.id === sched.routineId);
    const setsOf = r => (r.exercises || []).reduce((t, e) => t + (parseInt(e.sets, 10) || 0), 0);
    const exName = id => { const e = Store.exercise(id); return e ? e.name : ''; };
    // durata tipica: quella dell'ultima volta che hai fatto la scheda
    const lastDur = r => { const s = S.sessions.find(x => x.routineId === r.id && x.durationSec); return s ? s.durationSec : 0; };
    // nessuna scheda prevista oggi: si suggerisce quella che non fai da più tempo (mai fatta = prima)
    const suggested = !tr && S.routines.length ? S.routines.slice().sort((a, b) => (lastDone(a.id) || '').localeCompare(lastDone(b.id) || ''))[0] : null;
    const hero = tr || suggested;

    // testata: chiudi (il pannello scende) · data piccola · titolo grande
    root.append(h('div', { class: 'wk-start-top' },
      h('button', { class: 'icon-btn glass wk-close', type: 'button', 'aria-label': 'Chiudi', onClick: () => App.goBack('home') }, ic('chevron-down', 22))));
    root.append(h('div', { class: 'page-head wk-start-head' }, h('div', { class: 'page-head-text' },
      h('span', { class: 'eyebrow-date' }, fmt.date(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })),
      h('h1', { class: 'large-title' }, 'Cosa alleni oggi?'))));

    if (hero) {
      // Spotlight: la scheda di oggi (o quella suggerita) con l'unica azione primaria della schermata
      const doneToday = S.sessions.some(s => s.routineId === hero.id && Store.dayKey(s.date) === Store.dayKey());
      const names = (hero.exercises || []).map(e => exName(e.exId)).filter(Boolean);
      const la = lastDone(hero.id), dur = lastDur(hero);
      const eyebrow = tr ? (doneToday ? 'Oggi · già fatto' : 'In programma oggi' + (sched.time ? ' · ' + sched.time : '')) : (la ? 'Suggerita · ' + ago(la) : 'Suggerita');
      // icona della scheda (v5.1: al posto del colore) nel cerchio chiaro della Spotlight, accanto alla riga piccola
      root.append(h('div', { class: 'spot wk-today' },
        h('div', { class: 'wk-today-top' },
          h('span', { class: 'wk-today-ic', 'aria-hidden': 'true', html: App.routineIcon(hero, 20) }),
          h('div', { class: 'spot-eyebrow' }, ic(tr ? 'calendar-check' : 'sparkles', 15), eyebrow)),
        h('div', { class: 'spot-title wk-today-name' }, hero.name),
        names.length ? h('div', { class: 'spot-sub wk-today-ex' }, names.slice(0, 4).join(' · ') + (names.length > 4 ? ` e altri ${names.length - 4}` : '')) : null,
        h('div', { class: 'spot-chips' },
          h('span', { class: 'spot-chip' }, ic('dumbbell', 14), `${names.length} ${names.length === 1 ? 'esercizio' : 'esercizi'}`),
          h('span', { class: 'spot-chip' }, ic('layers', 14), `${setsOf(hero)} serie`),
          dur ? h('span', { class: 'spot-chip' }, ic('clock', 14), fmt.dur(dur)) : null),
        h('button', { class: 'btn on-spot block lg wk-today-btn', type: 'button', onClick: () => api.start(hero) }, ic('play', 18), doneToday ? 'Rifai' : 'Inizia')));
    } else {
      root.append(h('div', { class: 'empty wk-empty' },
        h('div', { class: 'empty-icon' }, ic('dumbbell', 26)),
        h('div', { class: 'empty-title' }, 'Nessuna scheda'),
        h('p', {}, 'Parti subito con un allenamento libero, oppure crea una scheda nel Piano.'),
        h('button', { class: 'btn primary', type: 'button', onClick: () => api.start(null) }, ic('play', 18), 'Inizia allenamento libero'),
        h('button', { class: 'btn ghost wk-empty-2', type: 'button', onClick: () => App.navigate('plan') }, 'Vai al Piano')));
      container.append(root);
      return null;
    }

    const others = S.routines.filter(r => r !== hero);
    if (others.length) {
      root.append(h('h2', { class: 'section-title' }, 'Altre schede'));
      root.append(h('div', { class: 'list wk-routines stagger' }, others.map((r, i) => {
        const la = lastDone(r.id), n = (r.exercises || []).length;
        return h('button', { class: 'list-item wk-routine', type: 'button', style: `--i:${Math.min(i, 8)}`, 'aria-label': 'Inizia ' + r.name, onClick: () => api.start(r) },
          h('span', { class: 'wk-routine-ic', 'aria-hidden': 'true', html: App.routineIcon(r, 20) }),
          h('span', { class: 'li-main' }, h('span', { class: 'li-title wk-routine-name' }, r.name),
            h('span', { class: 'li-sub num' }, `${n} ${n === 1 ? 'esercizio' : 'esercizi'} · ${setsOf(r)} serie` + (la ? ' · ' + ago(la) : ''))),
          h('span', { class: 'wk-routine-go', 'aria-hidden': 'true' }, ic('play', 15)));
      })));
    }
    // avvio libero: secondario
    root.append(h('button', { class: 'card tap wk-free', type: 'button', onClick: () => api.start(null) },
      h('span', { class: 'li-icon' }, ic('plus', 18)),
      h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Allenamento libero'), h('span', { class: 'li-sub' }, 'Scegli gli esercizi mentre ti alleni')),
      h('span', { class: 'li-chev' }, ic('chevron-right', 18))));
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
          // 5.3.2: record = forza stimata che batte la migliore (Store.beats); il solo peso più alto è "Peso massimo" (nel riepilogo)
          if (Store.beats ? Store.beats(e, be) : e > be + 1e-6) { res.add(s); bw = Math.max(bw, s.weight); be = Math.max(be, e); }
        } else if (s.reps > br) {      // corpo libero: record = più ripetizioni
          res.add(s); br = s.reps;
        }
      });
      return res;
    }

    // ---------- header
    // 5.3.1: due testate che NON cambiano mai il layout. La testata grande (.wk-top) sta nel flusso e scorre via con la
    // pagina (sfumando, se il browser ha le animazioni legate allo scorrimento); la capsula di vetro compatta (.wk-head)
    // sta in un contenitore sticky ALTO 0 e compare (solo opacity/transform) quando la testata grande è passata sotto
    // di lei. Testi, tempo, avanzamento e pulsanti esistono in tutte e due: si aggiornano insieme.
    const nameEls = [0, 1].map(() => h('span', { class: 'wk-head-nm' }, act().name || 'Allenamento'));
    const setsStats = [0, 1].map(() => h('span', { class: 'num' }));
    const volStat = h('span', { class: 'num' });
    const clockTxts = [0, 1].map(() => h('span', { class: 'wk-clock-t' }, '0:00'));
    const progBars = [0, 1].map(() => h('div', { class: 'wk-prog-bar' }));
    // barra in basso "Tutte le serie fatte · Termina": compare quando hai finito tutto, al posto del vecchio avviso che copriva il pulsante
    const doneSub = h('span', { class: 'wk-donebar-sub' });
    const finBottom = h('div', { class: 'wk-donebar glass-strong', role: 'status', 'aria-live': 'polite' },
      h('span', { class: 'wk-donebar-ic', 'aria-hidden': 'true' }, ic('check', 18)),
      h('div', { class: 'wk-donebar-txt' }, h('span', { class: 'wk-donebar-t' }, 'Tutte le serie fatte'), doneSub),
      h('button', { class: 'btn primary sm wk-donebar-btn', type: 'button', onClick: finish }, 'Termina'));
    document.body.append(finBottom);
    const finTops = [0, 1].map(() => h('button', { class: 'wk-hbtn wk-finish', type: 'button', 'aria-label': 'Termina allenamento', title: 'Termina', onClick: finish }, ic('stop', 18)));
    const minBtn = () => h('button', { class: 'wk-hbtn wk-min', type: 'button', 'aria-label': 'Minimizza: l\'allenamento resta attivo', title: 'Minimizza', onClick: () => App.goBack('home') }, ic('chevron-down', 22));
    // testata grande (nel flusso, scorre con la pagina): minimizza · nome, tempo grande, serie e carico · termina, avanzamento
    const top = h('header', { class: 'wk-top' },
      h('div', { class: 'wk-top-in' },
        h('div', { class: 'wk-top-row' },
          minBtn(),
          h('div', { class: 'wk-head-title' },
            h('div', { class: 'wk-head-name' }, h('span', { class: 'wk-live', 'aria-hidden': 'true' }), nameEls[0]),
            h('div', { class: 'wk-clock num', role: 'timer', 'aria-label': 'Durata allenamento' }, clockTxts[0]),
            h('div', { class: 'wk-head-stats' }, setsStats[0], h('span', { class: 'wk-head-sep', 'aria-hidden': 'true' }), volStat)),
          finTops[0]),
        h('div', { class: 'wk-prog', role: 'progressbar', 'aria-label': 'Avanzamento serie', 'aria-valuemin': '0', 'aria-valuemax': '100' }, progBars[0])));
    // capsula compatta di vetro (classe .wk-head: app.js la usa per mettere gli avvisi e i campi a fuoco SOTTO di lei)
    const head = h('div', { class: 'wk-head glass', role: 'group', 'aria-label': 'Allenamento in corso' },
      minBtn(),
      h('div', { class: 'wk-bar-mid' },
        h('div', { class: 'wk-bar-name' }, h('span', { class: 'wk-live', 'aria-hidden': 'true' }), nameEls[1]),
        h('div', { class: 'wk-bar-line num' }, h('span', { class: 'wk-bar-clock' }, clockTxts[1]), h('span', { class: 'wk-head-sep', 'aria-hidden': 'true' }), setsStats[1])),
      finTops[1],
      h('div', { class: 'wk-prog wk-bar-prog', 'aria-hidden': 'true' }, progBars[1]));
    head.inert = true;
    const headWrap = h('div', { class: 'wk-head-wrap' }, head);
    let barOn = false;   // capsula compatta visibile (vedi watchTop)

    function refreshHeader() {
      const a = act(); if (!a) return;
      let total = 0, done = 0, vol = 0;
      a.entries.forEach(e => e.sets.forEach(s => { total++; if (s.done) { done++; if (s.type !== 'warmup') vol += Store.setVolume(s); } }));
      setsStats.forEach(el => { el.textContent = `${done}/${total} serie`; });
      volStat.textContent = volTxt(vol);
      progBars.forEach(el => { el.style.transform = `scaleX(${total ? done / total : 0})`; });
      progBars[0].parentNode.setAttribute('aria-valuenow', String(total ? Math.round(done / total * 100) : 0));
      const all = total > 0 && done === total;
      const nEx = a.entries.filter(e => e.sets.length).length;
      doneSub.textContent = `${nEx} ${nEx === 1 ? 'esercizio' : 'esercizi'} · ${total} serie`;
      finBottom.classList.toggle('show', all);
      finTops.forEach(el => el.classList.toggle('ready', all));
      a.entries.forEach(updateSummary);
      document.body.classList.toggle('wk-all-done', all);
      return { total, done };
    }
    function tickClock() {
      const a = act(); if (!a) return;
      const t = mmss((Date.now() - (a.startedAt || Date.parse(a.date))) / 1000);
      clockTxts.forEach(el => { if (el.textContent !== t) el.textContent = t; });
    }

    // ---------- righe serie
    /** badge "Nuovo record": coppa lineare in accento (salta dentro solo quando la serie è appena spuntata) */
    const prBadge = () => h('span', { class: 'wk-pr-badge' }, h('span', { class: 'wk-pr-cup', 'aria-hidden': 'true' }, ic('medal', 12)), 'Nuovo record');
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
      if (timer && timer.set === set && !r.row.classList.contains('timing')) paintTimerRow();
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
    const closeT = new Map();   // chiusura automatica (ritardata) delle card finite
    const isComplete = e => e.sets.length > 0 && e.sets.every(s => s.done);
    const currentEntry = () => act().entries.find(e => e.sets.some(s => !s.done)) || null;
    const isOpen = entry => { if (!openMap.has(entry)) openMap.set(entry, entry === currentEntry()); return openMap.get(entry); };
    function setOpen(entry, v) {
      openMap.set(entry, !!v);
      const r = cardRefs.get(entry); if (!r) return;
      if (!!v === r.card.classList.contains('open')) return;
      r.card.classList.toggle('open', !!v);
      r.head.setAttribute('aria-expanded', v ? 'true' : 'false');
      r.body.inert = !v;
      // il contenuto entra (opacity/transform) solo quando la card si apre, non quando viene ricostruita
      clearTimeout(r.ot);
      r.card.classList.toggle('opening', !!v);
      if (v) r.ot = setTimeout(() => r.card.classList.remove('opening'), 700);
    }
    /** apre/chiude con le card sotto che scivolano al loro posto (niente altezze animate) */
    const openFlip = (fn, o) => flip(() => flipTargets(null), fn, o);
    /** prima di chiudere una card aperta il suo contenuto sfuma (opacity/transform, 150 ms), POI l'altezza cambia e le
     *  card sotto salgono con FLIP: niente contenuto che sparisce di colpo né card che gli scivolano sopra */
    function fadeThen(entry, fn) {
      const r = cardRefs.get(entry);
      if (!r || reduceMotion() || !r.card.classList.contains('open')) { fn(); return; }
      r.card.classList.remove('opening'); r.card.classList.add('closing');
      clearTimeout(r.ct);
      r.ct = setTimeout(() => { r.card.classList.remove('closing'); if (alive) fn(); }, 150);
    }
    /** tocco sulla testata: apre (il contenuto entra mentre le card sotto scendono) o chiude (prima sfuma) */
    function toggleCard(entry) {
      const r = cardRefs.get(entry); if (!r || r.card.classList.contains('closing')) return;
      if (openMap.get(entry)) fadeThen(entry, () => openFlip(() => setOpen(entry, false)));
      else openFlip(() => setOpen(entry, true));
    }
    function updateSummary(entry) {
      const r = cardRefs.get(entry); if (!r) return;
      const done = entry.sets.filter(s => s.done).length, comp = isComplete(entry);
      r.countTxt.textContent = `${done}/${entry.sets.length}`;
      r.count.setAttribute('aria-label', `${done} serie fatte su ${entry.sets.length}`);
      r.ringFg.style.strokeDashoffset = String(RING_C * (1 - (entry.sets.length ? done / entry.sets.length : 0)));
      r.card.classList.toggle('complete', comp);
      r.card.classList.toggle('current', !comp && entry === currentEntry());
    }
    function changed(entry) { Store.save('active'); refreshEntry(entry); refreshHeader(); }

    function syncInputs(set) {
      const r = refs.get(set); if (!r) return;
      r.wIn.value = numStr(wDisp(set.weight));
      if (!(timer && timer.set === set)) r.rIn.value = r.entry && r.entry.timed ? secStr(set.sec) : numStr(set.reps);
      fit(r.wIn); fit(r.rIn);
    }
    /** numeri lunghi (es. 187,5 o 1000): carattere più piccolo, così non vengono tagliati nel campo */
    function fit(input) { input.classList.toggle('long', input.value.length >= 5); }
    /** riscaldamento ancora "automatico" (nessuna serie fatta né col peso toccato a mano): i pesi seguono la prima serie
     *  di lavoro con la regola di warmWeights (50% → verso il carico di lavoro) */
    function rewarm(entry) {
      const ws = entry.sets.filter(s => s.type === 'warmup');
      if (!ws.length || ws.some(s => s.done || !s.wAuto)) return false;
      const first = entry.sets.find(s => s.type !== 'warmup');
      const kg = warmWeights(first ? first.weight : 0, ws.length);
      ws.forEach((s, i) => { if (s.weight !== kg[i]) { s.weight = kg[i]; syncInputs(s); } });
      return true;
    }
    /** il peso di `set` è cambiato a mano: un riscaldamento toccato smette di seguire il calcolo; la prima serie di lavoro lo ricalcola */
    function weightEdited(entry, set) {
      if (set.type === 'warmup') delete set.wAuto;
      else if (entry.sets.find(s => s.type !== 'warmup') === set) rewarm(entry);
    }

    function cell(entry, set, field) {
      const isW = field === 'weight', isT = field === 'sec';
      const input = h('input', {
        class: 'wk-in num' + (isT ? ' time' : ''), type: 'text', inputMode: isW ? 'decimal' : 'numeric', placeholder: isT ? '0:00' : '0',
        value: isW ? numStr(wDisp(set.weight)) : isT ? secStr(set.sec) : numStr(set.reps), 'aria-label': isW ? 'Peso' : isT ? 'Tempo (minuti e secondi)' : 'Ripetizioni', autocomplete: 'off', enterkeyhint: isW ? 'next' : 'done', maxlength: isW ? '7' : isT ? '6' : '4'
      });
      fit(input);
      typeToReplace(input, isW);
      input.addEventListener('input', () => {
        if (isT) {
          const view = digitsView(input.value);
          input.value = view; try { input.setSelectionRange(view.length, view.length); } catch (e) { }
          set.sec = digitsToSec(view);
          fit(input); changed(entry); return;
        }
        const v = input.value.replace(isW ? /[^0-9.,]/g : /[^0-9]/g, '');
        if (v !== input.value) input.value = v;
        if (isW) { set.weight = Store.fromDisplay(v); weightEdited(entry, set); } else set.reps = parseInt(v, 10) || 0;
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
      // serie a tempo: pulsante play nel campo del tempo (parte il conto alla rovescia della serie)
      const play = isT ? h('button', {
        class: 'wk-play', type: 'button', 'aria-label': 'Avvia il timer della serie',
        onMousedown: e => e.preventDefault(), onClick: e => { e.stopPropagation(); playSet(entry, set); }
      }, h('span', { class: 'wk-play-dot', html: icon('play', 14) })) : null;
      const cellEl = h('div', { class: 'wk-cell' + (isT ? ' wk-cell-time' : '') }, input, play);
      // timer in corso: il campo mostra il conto alla rovescia; toccarlo riapre il pannello grande
      if (isT) cellEl.addEventListener('click', () => { if (timer && timer.set === set) openPanel(); });
      return { input, play, el: cellEl, steps: h('div', { class: 'wk-stepgrp wk-stepgrp-' + (isW ? 'weight' : 'reps') }, step(-1, nm + ' meno'), step(1, nm + ' più')) };
    }

    function bump(entry, set, field, dir) {
      if (field === 'weight') {
        const st = unit() === 'lb' ? 5 : 2.5;
        const nd = Math.max(0, Math.round((wDisp(set.weight) + dir * st) * 100) / 100);
        set.weight = Store.fromDisplay(nd);
        weightEdited(entry, set);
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
        if (lock === 'x') { dx = Math.min(0, mx); row.classList.add('swiping'); main.style.transition = 'none'; main.style.transform = `translate3d(${dx}px,0,0)`; row.classList.toggle('arm', dx < -90); }
      });
      const end = e => {
        if (e.pointerId !== id) return; id = null;
        main.style.transition = '';
        if (lock === 'x' && dx < -90) { main.style.transform = ''; onDelete(); }   // .removing porta la riga fuori a sinistra
        else main.style.transform = '';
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
      // serie a tempo in corso: filo a gradiente sul bordo basso della riga che si svuota (scaleX, animato dal timer)
      const tbar = entry.timed ? h('span', { class: 'wk-tbar', 'aria-hidden': 'true' }, h('span', { class: 'wk-tbar-fill' })) : null;
      // drop set (5.3): segmenti extra sotto la riga, con i loro campi peso/ripetizioni
      const drops = h('div', { class: 'wk-drops' });
      const main = h('div', { class: 'wk-set-main' }, snw, prev, cw.el, cr.el, chk, steps, drops, meta, tbar);
      const bg = h('div', { class: 'wk-set-bg', 'aria-hidden': 'true' }, ic('trash', 22));
      // maniglia per riordinare (5.3): puntini nel margine della card a sinistra del numero; anche il numero stesso trascina
      const grip = h('span', { class: 'wk-grip', 'aria-hidden': 'true' });
      // il fondo rosso sta in un contenitore con gli STESSI bordi della riga: l'etichetta del gruppo
      // ("Riscaldamento" / "Serie di lavoro", ::before di .wk-set) resta fuori e non viene mai coperta
      const row = h('div', { class: 'wk-set' }, h('div', { class: 'wk-set-box' }, h('div', { class: 'wk-set-in' }, bg, main), grip));
      // gli stepper ± compaiono solo mentre un campo PRINCIPALE è a fuoco (non quelli dei drop)
      const mainIn = n => n && n.classList && n.classList.contains('wk-in') && !n.closest('.wk-drop');
      row.addEventListener('focusin', e => { if (mainIn(e.target)) row.classList.add('editing'); });
      row.addEventListener('focusout', e => { const n = e.relatedTarget; if (!(mainIn(n) && row.contains(n))) row.classList.remove('editing'); });
      refs.set(set, { row, main, sn, del, prev, wIn: cw.input, rIn: cr.input, chk, meta, entry, drops, play: cr.play, tbar: tbar && tbar.firstChild });
      attachSwipe(row, main, () => deleteSet(entry, set, row));
      attachDrag(entry, set, row, [snw, grip]);
      paintDrops(entry, set);
      return row;
    }

    // ---------- drop set
    const canDrop = (entry, set) => !entry.timed && set.type !== 'warmup';
    /** righe dei segmenti drop sotto la serie ("↳ Drop · kg · rip · ×") */
    function paintDrops(entry, set) {
      const r = refs.get(set); if (!r) return;
      const ds = canDrop(entry, set) && Array.isArray(set.drops) ? set.drops : [];
      r.drops.replaceChildren(...ds.map(d => dropRow(entry, set, d)));
      r.row.classList.toggle('has-drops', ds.length > 0);
    }
    function dropRow(entry, set, d) {
      const box = h('div', { class: 'wk-drop' });
      const mk = isW => {
        const input = h('input', {
          class: 'wk-in num', type: 'text', inputMode: isW ? 'decimal' : 'numeric', placeholder: '0', autocomplete: 'off',
          value: isW ? numStr(wDisp(d.weight)) : numStr(d.reps), 'aria-label': isW ? 'Peso del drop' : 'Ripetizioni del drop',
          enterkeyhint: isW ? 'next' : 'done', maxlength: isW ? '7' : '4'
        });
        fit(input); typeToReplace(input, isW);
        input.addEventListener('input', () => {
          const v = input.value.replace(isW ? /[^0-9.,]/g : /[^0-9]/g, '');
          if (v !== input.value) input.value = v;
          if (isW) d.weight = Store.fromDisplay(v); else d.reps = parseInt(v, 10) || 0;
          fit(input); changed(entry);
        });
        input.addEventListener('keydown', e => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const nx = isW && box.querySelectorAll('.wk-in')[1];
          if (nx) nx.focus(); else input.blur();
        });
        return h('div', { class: 'wk-cell wk-cell-drop' }, input);
      };
      box.append(
        h('span', { class: 'wk-drop-ic', 'aria-hidden': 'true' }),
        h('span', { class: 'wk-drop-lab' }, 'Drop'),
        mk(true), mk(false),
        h('button', { class: 'wk-drop-x', type: 'button', 'aria-label': 'Togli il drop', onClick: () => removeDrop(entry, set, d, box) }, h('span', { class: 'icon', html: icon('x', 14) })));
      return box;
    }
    /** nuovo segmento: circa metà del peso dell'ultimo segmento, stesse ripetizioni */
    function addDrop(entry, set) {
      if (!canDrop(entry, set)) return;
      const ds = Array.isArray(set.drops) ? set.drops : [];
      const l = ds[ds.length - 1] || set, st = wStep();
      const d = { weight: Store.fromDisplay(Math.max(0, Math.round(wDisp(l.weight) * 0.5 / st) * st)), reps: l.reps || set.reps || 8 };
      flip(() => flipTargets(entry), () => { set.drops = ds.concat(d); Store.save('active'); paintDrops(entry, set); refreshHeader(); });
      const r = refs.get(set), el = r && r.drops.lastChild;
      if (el && !reduceMotion()) { el.classList.add('adding'); setTimeout(() => el.classList.remove('adding'), 500); }
      App.haptic(8);
    }
    function removeDrop(entry, set, d, el) {
      const run = () => {
        if (!alive || !Array.isArray(set.drops)) return;
        flip(() => flipTargets(entry), () => {
          set.drops = set.drops.filter(x => x !== d);
          if (!set.drops.length) delete set.drops;
          Store.save('active'); paintDrops(entry, set); refreshHeader();
        });
      };
      App.haptic(8);
      if (el && !reduceMotion()) { el.classList.add('removing'); setTimeout(run, 160); } else run();
    }

    // ---------- riordino delle serie trascinando la maniglia (numero o puntini a sinistra)
    // Pointer events con touch-action: none SOLO sulla maniglia: lo swipe per eliminare (sul resto della riga) e i campi non
    // sono toccati. La riga segue il dito con transform, le altre scivolano con transform; al rilascio cambia l'ordine e si salva.
    function attachDrag(entry, set, row, handles) {
      let st = null;
      const blockClick = e => { if (row._dragEnd && Date.now() - row._dragEnd < 400) { e.stopPropagation(); e.preventDefault(); } };
      const down = e => {
        if ((st && st.drag) || (e.pointerType === 'mouse' && e.button !== 0)) return;
        if (delMode.has(entry) || entry.sets.length < 2 || row.classList.contains('removing')) return;
        e.stopPropagation();   // niente swipe-elimina dalla maniglia
        // niente setPointerCapture qui: col capture il click finirebbe sul contenitore e il tocco sul numero non aprirebbe il menu
        st = { id: e.pointerId, el: e.currentTarget, y0: e.clientY, sy0: window.scrollY, cy: e.clientY, drag: false };
      };
      const move = e => {
        if (!st || e.pointerId !== st.id) return;
        st.cy = e.clientY;
        if (!st.drag) { if (Math.abs(e.clientY - st.y0) < 6) return; begin(); }
        e.preventDefault();
        update();
      };
      function begin() {
        const rows = entry.sets.map(s => refs.get(s)).filter(Boolean).map(r => r.row);
        const from = rows.indexOf(row); if (from < 0) { st = null; return; }
        if (document.activeElement && document.activeElement.blur && row.parentNode.contains(document.activeElement)) document.activeElement.blur();
        const sy = window.scrollY;
        // posizioni nel documento senza trasformazioni (eventuali FLIP in corso vengono fermati)
        rows.forEach(el => { el.style.transition = 'none'; el.style.transform = ''; });
        const rects = rows.map(el => { const b = el.getBoundingClientRect(); return { top: b.top + sy, h: b.height }; });
        Object.assign(st, { drag: true, rows, from, to: from, rects, gap: rects[1] ? Math.max(0, rects[1].top - rects[0].top - rects[0].h) : 2, topLim: coveredTop() });
        void row.offsetWidth;
        rows.forEach(el => { el.style.transition = ''; });
        try { st.el.setPointerCapture(st.id); } catch (er) { }
        row.parentNode.classList.add('sorting'); row.classList.add('drag');
        App.haptic(10);
        st.raf = requestAnimationFrame(edge);
      }
      function update() {
        const { rects, from } = st, me = rects[from], last = rects[rects.length - 1];
        let dy = st.cy - st.y0 + (window.scrollY - st.sy0);
        dy = Math.max(rects[0].top - me.top - 12, Math.min(last.top + last.h - me.top - me.h + 12, dy));
        row.style.transform = `translate3d(0,${dy.toFixed(1)}px,0) scale(1.02)`;
        const c = me.top + dy + me.h / 2;
        let to = from;
        rects.forEach((r, i) => { const m = r.top + r.h / 2; if (i < from && c < m) to = Math.min(to, i); else if (i > from && c > m) to = Math.max(to, i); });
        if (to === st.to) return;
        st.to = to; App.haptic(4);
        const sh = me.h + st.gap;
        st.rows.forEach((el, i) => {
          if (i === from) return;
          const off = from < i && i <= to ? -sh : to <= i && i < from ? sh : 0;
          el.style.transform = off ? `translate3d(0,${off}px,0)` : '';
        });
      }
      // vicino ai bordi (sotto l'intestazione o in fondo allo schermo) la pagina scorre da sola
      function edge() {
        if (!st || !st.drag) return;
        // riga staccata (card ricostruita) o vista chiusa a metà trascinamento: ci si ferma (mai uno scorrimento senza fine)
        if (!alive || !row.isConnected) { cancelDrag(); return; }
        const vh = window.innerHeight, a = st.topLim + 48, b = vh - 72;
        let v = st.cy < a ? -(a - st.cy) / 5 : st.cy > b ? (st.cy - b) / 5 : 0;
        if (v) { v = Math.max(-16, Math.min(16, v)); const y = window.scrollY; window.scrollBy(0, v); if (window.scrollY !== y) update(); }
        st.raf = requestAnimationFrame(edge);
      }
      function cancelDrag() {
        const s0 = st; st = null; if (!s0) return;
        cancelAnimationFrame(s0.raf);
        try { s0.el.releasePointerCapture(s0.id); } catch (er) { }
        row.classList.remove('drag'); row.style.transform = '';
        (s0.rows || []).forEach(el => { el.style.transform = ''; });
        if (row.parentNode) row.parentNode.classList.remove('sorting');
      }
      const end = e => {
        if (!st || e.pointerId !== st.id) return;
        const s0 = st; st = null;
        try { s0.el.releasePointerCapture(e.pointerId); } catch (er) { }
        if (!s0.drag) return;              // semplice tocco: il click apre il menu della serie
        cancelAnimationFrame(s0.raf);
        row._dragEnd = Date.now();
        const box = row.parentNode;
        row.classList.remove('drag');
        if (box) box.classList.remove('sorting');
        const { from, to, rows } = s0;
        if (!alive || from === to || entry.sets[from] !== set) {
          // torna al suo posto
          rows.forEach(el => { if (el.style.transform) { el.style.transition = 'transform .28s var(--ease)'; el.style.transform = ''; setTimeout(() => { el.style.transition = ''; }, 320); } });
          return;
        }
        flip(() => flipTargets(entry), () => {
          entry.sets.splice(from, 1); entry.sets.splice(to, 0, set);
          if (box) box.insertBefore(row, to > from ? rows[to].nextSibling : rows[to]);
          rewarm(entry);
          Store.save('active'); refreshEntry(entry); refreshHeader();
        });
        App.haptic(8);
      };
      handles.forEach(hd => {
        hd.addEventListener('pointerdown', down);
        hd.addEventListener('pointermove', move);
        hd.addEventListener('pointerup', end);
        hd.addEventListener('pointercancel', end);
        hd.addEventListener('lostpointercapture', end);
        hd.addEventListener('click', blockClick, true);
        hd.addEventListener('contextmenu', e => e.preventDefault());
      });
    }

    // ---------- azioni sulle serie
    /** o.late = secondi già passati dalla fine della serie (timer finito a schermo spento): il recupero parte già avanti */
    function toggleDone(entry, set, o) {
      o = o || {};
      // spunta toccata mentre il timer della serie corre: si salva il tempo fatto (vedi stopSetTimer)
      if (timer && timer.set === set && !o.fromTimer) { stopSetTimer(true); return; }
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
      if (!o.fromTimer) { if (prs.has(set) && !before.has(set)) App.haptic([30, 50, 30, 50, 80]); else App.haptic(18); }
      const last = entry.sets.indexOf(set) === entry.sets.length - 1;
      const late = Math.max(0, Math.round(o.late || 0));
      if (window.RestTimer) {
        // recupero dalle impostazioni (letto adesso: se lo cambi a metà allenamento vale subito); 0 = nessun timer
        // (5.3.2) senza un nuovo recupero si chiude quello in corso: il recupero extra finisce con la serie fatta
        if (!last) { const rest = restSets() - late; if (rest > 2) RestTimer.start(rest, { label: ex.name }); else RestTimer.stop(); }
        else {
          // ultima serie dell'esercizio: pausa "tra gli esercizi" prima del prossimo ancora da fare
          const es = act().entries, at = es.indexOf(entry);
          const nx = es.slice(at + 1).concat(es.slice(0, at)).find(e => e.sets.some(s => !s.done));
          const pause = restExercise() - late;
          if (nx && pause > 2) RestTimer.start(pause, { label: 'Poi: ' + Store.exercise(nx.exId).name }); else RestTimer.stop();
        }
      }
      // tutto fatto: compare la barra in basso con "Termina" (niente avviso sopra al pulsante)
      // e il recupero non serve più: si ferma il timer, che occuperebbe lo stesso spazio della barra
      if (prog && prog.total && prog.done === prog.total) { App.haptic([20, 40, 20]); if (window.RestTimer) RestTimer.stop(); }
      // esercizio finito: si richiude e si apre il successivo, scorrendo in vista
      // (dopo un attimo, così si vede la spunta; le card sotto scivolano al loro posto)
      if (isComplete(entry) && isOpen(entry)) {
        clearTimeout(closeT.get(entry));
        closeT.set(entry, setTimeout(() => {
          if (!alive || !isComplete(entry) || !openMap.get(entry)) return;
          // un solo movimento: il contenuto della card finita sfuma, poi chiusura + apertura della successiva + scorrimento
          // ISTANTANEO fino a lei dentro lo stesso FLIP (prima c'erano FLIP e scorrimento "smooth" insieme: due moti che
          // si sommavano e scattavano). Tutte le card partono da dove erano e scivolano al nuovo posto con transform.
          fadeThen(entry, () => {
            if (!isComplete(entry) || !openMap.get(entry)) return;
            const next = currentEntry(), nx = next && next !== entry ? next : null;
            openFlip(() => { setOpen(entry, false); if (nx) setOpen(nx, true); },
              { scroll: nx ? () => { const c = cards.get(nx); if (c) c.scrollIntoView({ block: 'start', behavior: 'instant' }); } : null });
          });
        }, reduceMotion() ? 0 : 380));
      }
    }
    function cycleType(entry, set) {
      set.type = set.type === 'warmup' ? 'normal' : 'warmup';
      delete set.wAuto;
      if (set.type === 'warmup' && set.drops) { delete set.drops; paintDrops(entry, set); }   // il riscaldamento non ha drop
      App.haptic(8); changed(entry);
    }
    /** tocco sul numero della serie: tipo di serie, duplica oppure elimina */
    function setMenu(entry, set) {
      const warm = set.type === 'warmup';
      const n = entry.sets.filter(s => s.type !== 'warmup').indexOf(set) + 1;
      menuSheet(warm ? 'Serie di riscaldamento' : 'Serie ' + n, [
        canDrop(entry, set) ? { icon: 'trending-down', label: 'Aggiungi drop', sub: 'Meno peso, stessa serie', onClick: () => addDrop(entry, set) } : null,
        warm ? { icon: 'layers', label: 'Rendi serie normale', onClick: () => cycleType(entry, set) } : { icon: 'flame', label: 'Rendi riscaldamento', sub: 'Non conta nei record', onClick: () => cycleType(entry, set) },
        { icon: 'copy', label: 'Duplica serie', onClick: () => { const i = entry.sets.indexOf(set); if (i < 0) return; const ns = { ...set, done: false }; delete ns.run; delete ns.wAuto; const dr = copyDrops(set); if (dr) ns.drops = dr; else delete ns.drops; growCard(entry, ns, () => entry.sets.splice(i + 1, 0, ns)); } },
        { icon: 'trash', label: 'Elimina serie', danger: true, onClick: () => deleteSet(entry, set, refs.get(set) && refs.get(set).row) }
      ]);
    }
    function copyPrev(entry, set) {
      const p = prevFor(entry, set); if (!p) return;
      set.weight = p.weight; set.reps = p.reps; weightEdited(entry, set);
      // drop set della volta scorsa: si copia anche quello
      if (!entry.timed && set.type !== 'warmup' && !(set.drops && set.drops.length)) { const dr = copyDrops(p); if (dr) { set.drops = dr; paintDrops(entry, set); } }
      syncInputs(set); App.haptic(10); changed(entry);
      const r = refs.get(set);
      if (r) [r.wIn, r.rIn].forEach(i => { i.parentNode.classList.remove('flash'); void i.offsetWidth; i.parentNode.classList.add('flash'); });
    }
    function addSet(entry) {
      const l = entry.sets[entry.sets.length - 1];
      const ns = { reps: entry.timed ? 0 : (l ? l.reps : 10), weight: l ? l.weight : 0, done: false, type: 'normal' };
      if (entry.timed) ns.sec = l && l.sec ? l.sec : 30;
      growCard(entry, ns, () => entry.sets.push(ns));
    }
    /** nuova serie: le righe sotto e le card successive scivolano giù, la nuova riga entra sfumando */
    function growCard(entry, ns, add) {
      // 5.3.1: la riga nuova si INSERISCE nella card (prima si ricostruiva tutta la card: il pulsante a fuoco spariva dal
      // DOM e su Android la pagina poteva saltare). La posizione della pagina resta quella di prima; se la riga nuova è
      // fuori schermo la si porta in vista dentro lo stesso FLIP (un solo movimento).
      const y = window.scrollY;
      let row = null;
      flip(() => flipTargets(entry), () => {
        add(); Store.save('active');
        row = insertRow(entry, ns);
        refreshHeader();
        if (window.scrollY !== y) window.scrollTo(0, y);
      }, { scroll: () => revealRow(row) });
      if (row && !reduceMotion()) { row.classList.add('adding'); setTimeout(() => row.classList.remove('adding'), 500); }
      holdScroll(700);
      App.haptic(8);
    }
    /** inserisce la riga di `ns` (già in entry.sets) al suo posto nella card aperta; senza card la ricostruisce */
    function insertRow(entry, ns) {
      const c = cards.get(entry), box = c && c.querySelector('.wk-sets');
      if (!box || !c.isConnected) { rebuildCard(entry); const r = refs.get(ns); return r ? r.row : null; }
      const row = buildRow(entry, ns), i = entry.sets.indexOf(ns);
      const next = entry.sets.slice(i + 1).map(s => refs.get(s)).find(r => r && r.row.parentNode === box);
      box.insertBefore(row, next ? next.row : null);
      const del = c.querySelector('.wk-del-mode'); if (del) del.disabled = false;
      refreshEntry(entry);
      return row;
    }
    /** altezza coperta in alto (capsula compatta o testata grande, quella che arriva più in basso) */
    function coveredTop() {
      const tb = top.getBoundingClientRect().bottom;
      return Math.max(0, tb, barOn ? head.getBoundingClientRect().bottom : 0);
    }
    /** scorrimento ISTANTANEO minimo perché `el` sia visibile (sotto la capsula, sopra pillola/barra in basso) */
    function revealRow(el) {
      if (!el || !el.isConnected) return;
      const r = el.getBoundingClientRect(), vh = window.innerHeight;
      const a = Math.max(coveredTop(), head.getBoundingClientRect().bottom) + 12;
      const b = vh - (document.body.classList.contains('rt-on') || document.body.classList.contains('wk-all-done') ? 96 : 24);
      let d = 0;
      if (r.top < a) d = r.top - a;
      else if (r.bottom > b) d = Math.min(r.bottom - b, r.top - a);
      if (Math.abs(d) >= 1) window.scrollBy(0, d);
    }
    /** per un attimo dopo una modifica la pagina resta dov'è: uno spostamento che non viene dall'utente (ripristino della
     *  history, fuoco che si sposta…) viene annullato. Il primo tocco / rotellina / tasto dell'utente libera subito. */
    let hold = null;
    function holdScroll(ms) {
      releaseHold();
      const h0 = hold = { y: window.scrollY };
      const free = () => releaseHold(h0);
      h0.onScroll = () => { if (hold === h0 && Math.abs(window.scrollY - h0.y) > 1) window.scrollTo(0, h0.y); };
      h0.free = free;
      ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach(t => window.addEventListener(t, free, { passive: true, capture: true }));
      window.addEventListener('scroll', h0.onScroll, { passive: true });
      h0.t = setTimeout(free, ms);
    }
    function releaseHold(which) {
      const h0 = hold; if (!h0 || (which && which !== h0)) return;
      hold = null; clearTimeout(h0.t);
      ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach(t => window.removeEventListener(t, h0.free, { capture: true }));
      window.removeEventListener('scroll', h0.onScroll);
    }
    /** Sposta con morbidezza ciò che cambia posto dopo `mutate` (FLIP: solo transform, niente altezze animate).
     *  collect() → Map chiave → elemento, chiamata prima e dopo: le chiavi uguali scivolano dalla vecchia alla nuova posizione. */
    function flip(collect, mutate, o) {
      o = o || {};
      if (reduceMotion()) { mutate(); if (o.scroll) o.scroll(); return; }
      const before = new Map(), vh = window.innerHeight;
      collect().forEach((el, k) => { if (el && el.isConnected) { const b = el.getBoundingClientRect(); before.set(k, b); } });
      mutate();
      const after = collect(), els = [];
      after.forEach((el, k) => { if (el && el.isConnected && before.has(k)) { el.style.transition = 'none'; el.style.transform = ''; els.push([el, k]); } });
      // scorrimento richiesto (es. fino alla card successiva): istantaneo, prima di misurare, così fa parte dello stesso movimento
      if (o.scroll) o.scroll();
      const seen = (t, hh) => t < vh && t + hh > 0;
      // si animano solo gli elementi visibili prima o dopo (gli altri vanno subito al loro posto): pochi elementi, niente scatti
      const moves = els.map(([el, k]) => { const a = el.getBoundingClientRect(), b = before.get(k); return [el, b.top - a.top, seen(b.top, b.height) || seen(a.top, a.height)]; })
        .filter(m => m[2] && Math.abs(m[1]) >= 1);
      if (!moves.length) { els.forEach(([el]) => { el.style.transition = ''; }); return; }
      moves.forEach(([el, dy]) => { el.style.transform = `translate3d(0,${dy.toFixed(1)}px,0)`; });
      void document.body.offsetHeight;
      const tok = {};
      moves.forEach(([el]) => { el._flip = tok; el.style.transition = 'transform .42s var(--ease)'; el.style.transform = ''; });
      els.forEach(([el]) => { if (el._flip !== tok) el.style.transition = ''; });
      setTimeout(() => moves.forEach(([el]) => { if (el._flip === tok) { el.style.transition = ''; el._flip = null; } }), 480);
    }
    /** cosa si sposta quando cambia una card: le card e il fondo (con `entry`, anche le righe di quella card) */
    function flipTargets(entry) {
      const m = new Map();
      (act() ? act().entries : []).forEach(e => { const c = cards.get(e); if (c) m.set(e, c); });
      const foot = root.querySelector('.wk-foot'); if (foot) m.set('foot', foot);
      if (entry) {
        entry.sets.forEach(s => { const r = refs.get(s); if (r && r.row.isConnected) m.set(s, r.row); });
        const c = cards.get(entry), a = c && c.querySelector('.wk-set-actions'); if (a) m.set('actions', a);
      }
      return m;
    }
    function deleteSet(entry, set, row) {
      const run = () => {
        if (!alive) return;
        const i = entry.sets.indexOf(set); if (i < 0) return;
        if (timer && timer.set === set) stopSetTimer(false);
        const r = refs.get(set);
        flip(() => flipTargets(entry), () => {
          entry.sets.splice(i, 1);
          if (!entry.sets.length) delMode.delete(entry);
          Store.save('active');
          // si toglie solo la riga (la card intera si ricostruisce solo quando resta vuota: cambia "Fine"/"Elimina")
          if (entry.sets.length && r && r.row.isConnected) { r.row.remove(); refs.delete(set); refreshEntry(entry); }
          else rebuildCard(entry);
          refreshHeader();
        });
      };
      App.haptic(12);
      // la riga scivola via a sinistra scoprendo il rosso (esattamente dietro di lei), sfuma, poi le altre salgono
      if (row && !reduceMotion()) { row.classList.add('removing'); setTimeout(run, 330); } else run();
    }

    // ---------- timer delle serie a tempo
    // Stato salvato SULLA serie (set.run = {start, acc, total, panel}) dentro l'allenamento attivo: sopravvive a
    // minimizza, ricarica e schermo spento. Il tempo si calcola sempre dall'orologio (start/acc), mai contando i tick.
    // Anello e filo si svuotano con la Web Animations API (lineari, niente JS a ogni fotogramma).
    const TM_R = 92, TM_C = +(2 * Math.PI * TM_R).toFixed(2);
    let timer = null, tmUi = null;   // timer = {entry, set, iv, lastSec, barEl, barAnim, ringAnim, back, done}
    const tmElapsed = run => Math.max(0, (run.acc || 0) + (run.start ? Date.now() - run.start : 0));
    // 5.3.2: run.prep = fine del via 3-2-1 (ms); oltre l'obiettivo il timer continua in avanti (tempo extra) finché non lo fermi
    const TM_OVER_MAX = 10 * 60000;   // tempo extra dimenticato: dopo 10 min la serie si chiude con il tempo obiettivo
    const tmOver = run => !run.prep && tmElapsed(run) >= run.total * 1000;
    const tmNum = entry => { const r = timer && refs.get(timer.set); return r ? r.sn.textContent : ''; };

    function playSet(entry, set) {
      if (!alive || set.done) return;
      if (timer) { if (timer.set === set) { if (set.run.prep) stopSetTimer(false); else togglePause(); } else { openPanel(); App.toast('Hai già un timer in corso'); } return; }
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      if (!(set.sec > 0)) { const p = prevFor(entry, set); set.sec = p && p.sec > 0 ? p.sec : 30; }
      set.run = { start: null, prep: Date.now() + 3000, acc: 0, total: set.sec, panel: true };   // prima il via 3-2-1
      Store.save('active');
      if (window.RestTimer && RestTimer.active()) RestTimer.stop();   // parte la serie: il recupero è finito
      App.haptic(12);
      attachTimer(entry, set);
    }
    function attachTimer(entry, set) {
      timer = { entry, set, iv: 0, lastSec: -1 };
      paintTimerRow();
      if (set.run.panel) openPanel(); else syncTimer();
      timer.iv = setInterval(tmTick, 250);
      tmTick(true);
    }
    /** riga della serie in corso: cifre in accento, filo che si svuota, play ↔ pausa (rifatta anche se la card viene ricostruita) */
    function paintTimerRow() {
      if (!timer) return;
      const r = refs.get(timer.set); if (!r) return;
      const run = timer.set.run;
      r.row.classList.add('timing'); r.row.classList.toggle('paused', !run.start && !run.prep);
      r.row.classList.toggle('prep', !!run.prep); r.row.classList.toggle('over', tmOver(run));
      r.rIn.readOnly = true; r.rIn.tabIndex = -1;
      if (r.play) {
        r.play.setAttribute('aria-label', run.prep ? 'Annulla il via' : run.start ? 'Metti in pausa il timer' : 'Riprendi il timer');
        r.play.firstChild.innerHTML = icon(run.prep ? 'x' : run.start ? 'pause' : 'play', 14);
      }
      if (r.tbar && timer.barEl !== r.tbar) {
        if (timer.barAnim) timer.barAnim.cancel();
        timer.barEl = r.tbar; timer.barAnim = null;
      }
      timer.lastSec = -1;
      syncTimer(); tmTick(true);
    }
    function syncTimer() {
      if (!timer) return;
      const run = timer.set.run, dur = Math.max(1, run.total) * 1000, t = Math.min(dur, tmElapsed(run));
      if (tmOver(run)) {   // tempo extra: filo e anello pieni e fermi (colore in css)
        if (timer.barAnim) { timer.barAnim.cancel(); timer.barAnim = null; }
        if (timer.ringAnim) { timer.ringAnim.cancel(); timer.ringAnim = null; }
        return;
      }
      const sync = (a, make) => {
        if (!a) { try { a = make(); } catch (e) { return null; } }
        a.currentTime = t;
        if (run.start) a.play(); else a.pause();
        return a;
      };
      if (timer.barEl && timer.barEl.animate) timer.barAnim = sync(timer.barAnim, () => timer.barEl.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: dur, easing: 'linear', fill: 'forwards' }));
      if (tmUi && tmUi.open && tmUi.fg.animate) timer.ringAnim = sync(timer.ringAnim, () => tmUi.fg.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: TM_C }], { duration: dur, easing: 'linear', fill: 'forwards' }));
    }
    function tmTick(first) {
      if (!timer || !alive) return;
      const run = timer.set.run;
      if (run.prep) { prepTick(run, first); return; }
      const el = tmElapsed(run), rem = run.total * 1000 - el;
      if (rem <= 0) { overTick(run, el, -rem); return; }
      const sec = Math.ceil(rem / 1000);
      if (sec === timer.lastSec) return;
      // ultimi 3 secondi: un piccolo tocco a ogni secondo
      if (!first && run.start && timer.lastSec > sec && sec <= 3) App.haptic(8);
      timer.lastSec = sec;
      const txt = mmss(sec), r = refs.get(timer.set);
      if (r) r.rIn.value = txt;
      if (tmUi && tmUi.open) {
        tmUi.time.textContent = txt;
        tmUi.sub.textContent = run.start ? 'di ' + mmss(run.total) : 'In pausa';
        tmUi.save.lastChild.textContent = 'Salva ' + mmss(Math.floor(el / 1000));
        tmUi.save.disabled = el < 1000;
      }
    }
    /** via 3-2-1 (5.3.2): numero grande nel campo e nel pannello, un tocco leggero a ogni secondo; a 0 parte il timer vero */
    function prepTick(run, first) {
      const left = run.prep - Date.now();
      if (left <= 0) {
        run.start = run.prep; delete run.prep;   // parte esattamente alla fine del via, anche se il tick arriva dopo
        Store.save('active'); App.haptic(16);
        paintTimerRow(); paintPanel(); syncTimer(); tmTick(true);
        return;
      }
      const n = Math.ceil(left / 1000), changed = n !== timer.lastPrep;
      if (!changed && !first) return;
      if (changed && timer.lastPrep != null) App.haptic(10);
      timer.lastPrep = n;
      const pop = e => { if (changed && e && e.animate && !reduceMotion()) try { e.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' }); } catch (er) { } };
      const r = refs.get(timer.set);
      if (r) { r.rIn.value = String(n); pop(r.rIn); }
      if (tmUi && tmUi.open) { tmUi.time.textContent = String(n); tmUi.sub.textContent = 'Preparati'; pop(tmUi.time); }
    }
    /** oltre l'obiettivo (5.3.2): vibra una volta all'obiettivo, poi conta in avanti (+0:05); Salva registra il tempo vero */
    function overTick(run, el, overMs) {
      if (!timer.over) {
        timer.over = true;
        const rr = refs.get(timer.set); if (rr) rr.row.classList.add('over');
        if (tmUi) tmUi.root.classList.add('over');
        syncTimer();
        if (!run.hit) { run.hit = true; Store.save('active'); App.haptic([90, 60, 90, 60, 220]); }
      }
      if (overMs > TM_OVER_MAX) { completeSetTimer(overMs / 1000); return; }
      const o = Math.floor(overMs / 1000);
      if (-2 - o === timer.lastSec) return;
      timer.lastSec = -2 - o;   // chiave negativa: non si confonde con i secondi del conto alla rovescia
      const txt = '+' + mmss(o), r = refs.get(timer.set);
      if (r) r.rIn.value = txt;
      if (tmUi && tmUi.open) {
        tmUi.time.textContent = txt;
        tmUi.sub.textContent = run.start ? 'Obiettivo raggiunto' : 'In pausa';
        tmUi.save.lastChild.textContent = 'Salva ' + mmss(Math.floor(el / 1000));
        tmUi.save.disabled = false;
      }
    }
    function togglePause() {
      if (!timer) return;
      const run = timer.set.run;
      if (run.start) { run.acc = tmElapsed(run); run.start = null; } else run.start = Date.now();
      Store.save('active'); App.haptic(8);
      paintTimerRow(); paintPanel(); tmTick(true);
    }
    /** fine del timer prima del tempo: save = salva il tempo fatto (e la serie diventa fatta); altrimenti si annulla */
    function stopSetTimer(save) {
      if (!timer) return;
      const { entry, set } = timer, sec = Math.floor(tmElapsed(set.run) / 1000);
      releaseTimer(save && sec >= 1 && !!(tmUi && tmUi.open));   // salvato dal pannello: "Fatto!" un attimo
      if (save && sec >= 1) { set.sec = sec; syncInputs(set); toggleDone(entry, set, { fromTimer: true }); App.haptic([20, 40, 20]); }
      else { syncInputs(set); App.haptic(8); }
    }
    function completeSetTimer(lateSec) {
      if (!timer) return;
      const { entry, set } = timer, wasOpen = tmUi && tmUi.open;
      releaseTimer(wasOpen && lateSec < 3);
      syncInputs(set);
      App.haptic([90, 60, 90, 60, 220]);
      if (!set.done) toggleDone(entry, set, { fromTimer: true, late: lateSec });
    }
    /** toglie lo stato del timer (dati, riga, pannello). keepPanel = il pannello mostra "Fatto!" un attimo prima di chiudersi */
    function releaseTimer(keepPanel) {
      const t = timer; if (!t) return;
      timer = null;
      clearInterval(t.iv);
      if (t.barAnim) t.barAnim.cancel();
      if (t.ringAnim) t.ringAnim.cancel();
      delete t.set.run; Store.save('active');
      const r = refs.get(t.set);
      if (r) {
        r.row.classList.remove('timing', 'paused', 'prep', 'over');
        r.rIn.readOnly = false; r.rIn.removeAttribute('tabindex');
        if (r.play) { r.play.setAttribute('aria-label', 'Avvia il timer della serie'); r.play.firstChild.innerHTML = icon('play', 14); }
      }
      if (keepPanel && tmUi && tmUi.open) {
        tmUi.root.classList.remove('over', 'prep', 'paused'); tmUi.root.classList.add('finished');
        tmUi.time.textContent = 'Fatto!'; tmUi.sub.textContent = 'Serie completata';
        tmUi.fg.style.strokeDashoffset = '0';
        setTimeout(() => closePanel(), 900);
      } else closePanel();
    }
    function buildPanel() {
      if (tmUi) return tmUi;
      const mk = (cls, label, fn, kids) => h('button', { class: 'btn ' + cls, type: 'button', 'aria-label': label, onClick: fn }, kids);
      const time = h('div', { class: 'wk-tm-time num' }), sub = h('div', { class: 'wk-tm-sub num' });
      const big = h('div', { class: 'wk-tm-big', html: `<svg class="wk-tm-ring" viewBox="0 0 200 200" aria-hidden="true"><circle class="wk-tm-bg" cx="100" cy="100" r="${TM_R}"/><circle class="wk-tm-fg" cx="100" cy="100" r="${TM_R}" transform="rotate(-90 100 100)" stroke="url(#wk-grad)" stroke-dasharray="${TM_C}" stroke-dashoffset="0"/></svg>` },
        h('div', { class: 'wk-tm-txt' }, time, sub));
      const title = h('div', { class: 'wk-tm-title' }), info = h('div', { class: 'wk-tm-info num' });
      const pause = mk('secondary lg wk-tm-pause', 'Pausa', () => togglePause(), [h('span', { class: 'icon' }), h('span', {})]);
      const save = mk('primary lg wk-tm-save', 'Salva il tempo fatto e completa la serie', () => stopSetTimer(true), [h('span', { class: 'icon', html: icon('check', 18) }), h('span', {})]);
      const card = h('div', { class: 'wk-tm-card glass-strong', role: 'dialog', 'aria-label': 'Timer della serie' },
        h('button', { class: 'icon-btn wk-tm-close', type: 'button', 'aria-label': 'Riduci (il timer continua)', onClick: () => closePanel(true) }, ic('chevron-down', 20)),
        h('div', { class: 'wk-tm-head' }, h('span', { class: 'wk-tm-eyebrow' }, ic('timer', 15), 'Serie a tempo'), title, info),
        big,
        h('div', { class: 'wk-tm-actions' }, pause, save),
        h('button', { class: 'btn ghost wk-tm-cancel', type: 'button', onClick: () => stopSetTimer(false) }, 'Annulla timer'));
      const root = h('div', { class: 'wk-tm' }, card);
      root.addEventListener('click', e => { if (e.target === root) closePanel(true); });
      document.body.append(root);
      tmUi = { root, card, time, sub, title, info, pause, save, fg: big.querySelector('.wk-tm-fg'), open: false, back: null };
      return tmUi;
    }
    function paintPanel() {
      if (!timer || !tmUi) return;
      const { entry, set } = timer, run = set.run, ex = Store.exercise(entry.exId);
      tmUi.title.textContent = ex.name;
      const n = tmNum(entry);
      tmUi.info.textContent = (set.type === 'warmup' ? 'Riscaldamento' : 'Serie ' + n) + ' · ' + mmss(run.total) + (set.weight ? ' · ' + wTxt(set.weight) : '');
      tmUi.pause.firstChild.innerHTML = icon(run.start ? 'pause' : 'play', 18);
      tmUi.pause.lastChild.textContent = run.start ? 'Pausa' : 'Riprendi';
      tmUi.pause.setAttribute('aria-label', run.start ? 'Pausa' : 'Riprendi');
      tmUi.root.classList.toggle('paused', !run.start && !run.prep);
      tmUi.root.classList.toggle('prep', !!run.prep); tmUi.root.classList.toggle('over', tmOver(run));
    }
    function openPanel() {
      if (!timer) return;
      buildPanel();
      timer.set.run.panel = true; Store.save('active');
      tmUi.root.classList.remove('finished');
      tmUi.fg.style.strokeDashoffset = '';
      paintPanel();
      if (!tmUi.open) {
        tmUi.open = true;
        tmUi.root.classList.add('open');
        tmUi.back = App.pushBack(() => { tmUi.back = null; closePanel(true); });
      }
      timer.lastSec = -1; syncTimer(); tmTick(true);
    }
    /** chiude il pannello; minimize = il timer continua sulla riga (tocca il tempo per riaprirlo) */
    function closePanel(minimize) {
      if (!tmUi || !tmUi.open) return;
      tmUi.open = false;
      tmUi.root.classList.remove('open');
      if (tmUi.back) { const b = tmUi.back; tmUi.back = null; b(); }
      if (timer) {
        if (timer.ringAnim) { timer.ringAnim.cancel(); timer.ringAnim = null; }
        if (minimize) { timer.set.run.panel = false; Store.save('active'); }
      }
    }

    // ---------- card esercizio
    function buildCard(entry) {
      const ex = Store.exercise(entry.exId);
      const open = isOpen(entry);
      const setsEl = h('div', { class: 'wk-sets' }, entry.sets.map(s => buildRow(entry, s)));
      // avanzamento dell'esercizio: anellino a gradiente con "2/4" accanto (spunta quando è finito)
      const ringSvg = h('span', { class: 'wk-ring', 'aria-hidden': 'true', html:
        `<svg viewBox="0 0 28 28"><circle class="wk-ring-bg" cx="14" cy="14" r="${RING_R}"/><circle class="wk-ring-fg" cx="14" cy="14" r="${RING_R}" transform="rotate(-90 14 14)" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}"/></svg><span class="wk-ring-ok">${icon('check', 12)}</span>` });
      const countTxt = h('span', { class: 'wk-ex-count-t num' });
      const count = h('span', { class: 'wk-ex-count', role: 'img' }, ringSvg, countTxt);
      const deleting = delMode.has(entry);
      const delBtn = h('button', {
        class: 'wk-del-mode', type: 'button', 'aria-pressed': deleting ? 'true' : 'false', disabled: !entry.sets.length && !deleting,
        onClick: () => { if (delMode.has(entry)) delMode.delete(entry); else delMode.add(entry); App.haptic(8); rebuildCard(entry); }
      }, deleting ? 'Fine' : [ic('trash', 16), h('span', { class: 'wk-del-lab' }, 'Elimina')]);
      const head = h('div', {
        class: 'wk-ex-head', role: 'button', tabindex: '0', 'aria-expanded': open ? 'true' : 'false',
        onClick: () => toggleCard(entry),
        onKeydown: e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === head) { e.preventDefault(); toggleCard(entry); } }
      },
        h('span', { class: 'wk-ex-ic', html: App.exIcon(ex, 22) }),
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
      cardRefs.set(entry, { card, head, body, count, countTxt, ringFg: ringSvg.querySelector('.wk-ring-fg') });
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
      const ws = { reps: entry.timed ? 0 : (first ? first.reps : 10), weight: warmWeights(first ? first.weight : 0, 1)[0], done: false, type: 'warmup', wAuto: true };
      if (entry.timed) ws.sec = first && first.sec ? Math.max(10, Math.round(first.sec / 2)) : 15;
      // se il riscaldamento è ancora automatico, i pesi si ridistribuiscono sulla nuova serie (50% → verso il lavoro)
      growCard(entry, ws, () => { entry.sets.unshift(ws); rewarm(entry); });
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
        { icon: 'trash', label: 'Elimina serie', disabled: !entry.sets.length, onClick: () => { delMode.add(entry); openFlip(() => { setOpen(entry, true); rebuildCard(entry); }); } },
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
      if (timer && timer.entry === entry) stopSetTimer(false);
      entry.sets.forEach(s => { if (s.done) return; if (t) { s.sec = s.sec || 30; s.reps = 0; delete s.drops; } else { delete s.sec; s.reps = s.reps || 10; } });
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
        if (timer && timer.entry === entry) stopSetTimer(false);
        es.splice(i, 1); Store.save('active'); renderList(); refreshHeader();
      });
    }
    function replaceEx(entry) {
      pick({
        title: 'Sostituisci esercizio', multi: false, selected: [entry.exId], onPick: ids => {
          ids = [].concat(ids || []); const id = ids.find(x => x !== entry.exId) || ids[0];
          if (!id || id === entry.exId || !alive) return;
          if (timer && timer.entry === entry) stopSetTimer(false);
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
        { icon: 'edit', label: 'Rinomina allenamento', onClick: () => textSheet({ title: 'Nome allenamento', value: act().name, placeholder: 'Nome', onSave: v => { if (v) { act().name = v; nameEls.forEach(el => { el.textContent = v; }); Store.save('active'); } } }) },
        { icon: 'x', label: 'Annulla allenamento', danger: true, onClick: cancelWorkout }
      ]);
    }

    // ---------- fine / annulla
    async function cancelWorkout() {
      const ok = await App.confirm({ title: 'Annullare l\'allenamento?', message: 'Tutti i dati di questa sessione andranno persi.', confirmLabel: 'Annulla allenamento', danger: true });
      if (!ok || !alive || !act()) return;
      releaseTimer();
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
        releaseTimer();
        Store.state.active = null; Store.save('active'); if (window.RestTimer) RestTimer.stop(); api.showStart(); return;
      }
      const left = total - done;
      const ok = await App.confirm(left
        ? { title: 'Terminare l\'allenamento?', message: `Hai ${left} ${left === 1 ? 'serie non completata' : 'serie non completate'}: ${left === 1 ? 'verrà scartata' : 'verranno scartate'}. Le serie completate vengono salvate.`, confirmLabel: 'Termina e salva' }
        : { title: 'Terminare l\'allenamento?', message: 'Ottimo lavoro! Salvo la sessione.', confirmLabel: 'Termina' });
      if (!ok || !alive || !act()) return;
      releaseTimer();   // serie a tempo ancora in corso: non completata, viene scartata come le altre

      const now = Date.now();
      const entries = a.entries.map(e => ({
        exId: e.exId, ...(e.note ? { note: e.note } : {}), ...(e.timed ? { timed: true } : {}),
        sets: e.sets.filter(s => s.done).map(s => {
          const o = { reps: e.timed ? 0 : (s.reps || 0), weight: s.weight || 0, done: true, type: s.type === 'warmup' ? 'warmup' : 'normal', ...(e.timed ? { sec: s.sec || 0 } : {}) };
          // drop set: solo segmenti con ripetizioni, solo serie a ripetizioni non di riscaldamento
          const dr = !e.timed && o.type !== 'warmup' && Array.isArray(s.drops) ? s.drops.filter(d => d && d.reps > 0).map(d => ({ weight: d.weight || 0, reps: d.reps || 0 })) : [];
          if (dr.length) o.drops = dr;
          return o;
        })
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
        routineId: a.routineId || null, name: a.name, note: a.note || '', routineNote: (((Store.state.routines || []).find(r => r.id === a.routineId) || {}).notes || ''), entries, volume: 0, prs: prList.map(p => p.exId)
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
        h('p', {}, 'Aggiungi il primo esercizio per iniziare.'),
        h('button', { class: 'btn primary', type: 'button', onClick: addExercises }, ic('plus', 18), 'Aggiungi esercizio'))]));
      window.scrollTo(0, y);
    }

    // gradiente del marchio per gli anellini (un solo <defs> per la vista)
    const defs = h('span', { class: 'wk-defs', 'aria-hidden': 'true', html: '<svg width="0" height="0" focusable="false"><defs><linearGradient id="wk-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="wk-st-a"/><stop offset="1" class="wk-st-b"/></linearGradient></defs></svg>' });
    const root = h('div', { class: 'wk-root wk-active wk-enter' },
      defs, headWrap, top, listEl,
      h('div', { class: 'wk-foot' },
        h('button', { class: 'btn secondary block wk-add-ex', type: 'button', onClick: addExercises }, ic('plus', 18), 'Aggiungi esercizio'),
        h('button', { class: 'btn ghost wk-more', type: 'button', onClick: headerMenu }, ic('dots', 18), 'Altre opzioni')));
    // l'ingresso a cascata delle card vale solo all'apertura (non quando una card viene ricostruita)
    setTimeout(() => root.classList.remove('wk-enter'), 1200);
    container.append(root);
    renderList(); refreshHeader(); tickClock();
    clockId = setInterval(tickClock, 1000);
    // timer di una serie a tempo lasciato in corso (minimizza, ricarica, app chiusa): riprende da dove è
    act().entries.some(e => e.sets.some(s => {
      if (!s.run || s.done || !e.timed) { if (s.run) delete s.run; return false; }
      attachTimer(e, s); return true;
    }));

    // wake lock
    async function lock() {
      try {
        if (!alive || wl || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
        const s = await navigator.wakeLock.request('screen');
        if (!alive) { s.release(); return; }
        wl = s; s.addEventListener('release', () => { if (wl === s) wl = null; });
      } catch (e) { }
    }
    // Capsula compatta: compare quando la testata grande è passata TUTTA sotto di lei. Nessuno dei due stati cambia il
    // layout (la testata grande resta nel flusso, la capsula sta in un contenitore alto 0), quindi la soglia non può
    // "rimbalzare": niente salti né tremolii. IntersectionObserver (niente lavoro a ogni scroll); in mancanza, scroll
    // passivo + rAF con un po' di isteresi.
    function setBar(v) {
      if (v === barOn) return;
      barOn = v;
      head.classList.toggle('show', v); head.inert = !v;
      top.classList.toggle('under', v);
    }
    // La testata grande sfuma mentre sale: opacity da scrollY (nessuna lettura di layout a ogni fotogramma), da 1 a riposo
    // a 0 nel punto esatto in cui compare la capsula (fadeEnd = scorrimento a cui il suo fondo arriva sotto la capsula).
    let io = null, sRaf = 0, lim = 0, fadeEnd = 1, lastOp = 1;
    const topIn = top.firstChild;
    const measureLim = () => {
      lim = Math.round((parseFloat(getComputedStyle(headWrap).top) || 0) + head.offsetHeight);
      // posizione nel documento con offsetTop (non risente delle transizioni di pagina con transform)
      let y = top.offsetHeight; for (let el = top; el; el = el.offsetParent) y += el.offsetTop;
      fadeEnd = Math.max(1, y - lim);
    };
    const paintFade = () => {
      sRaf = 0;
      const y = window.scrollY;
      if (!io) setBar(barOn ? y > fadeEnd - 6 : y >= fadeEnd);   // senza IntersectionObserver: isteresi di qualche px
      const op = reduceMotion() ? 1 : Math.round(Math.max(0, Math.min(1, 1 - y / fadeEnd)) * 50) / 50;
      if (op !== lastOp) { lastOp = op; topIn.style.opacity = op === 1 ? '' : String(op); }
    };
    const onScroll = () => { if (!sRaf) sRaf = requestAnimationFrame(paintFade); };
    function watchTop() {
      if (!alive) return;
      measureLim();
      if (io) { io.disconnect(); io = null; }
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(es => {
          const e = es[es.length - 1];
          setBar(!e.isIntersecting && e.boundingClientRect.bottom <= lim + 1);
        }, { rootMargin: `-${lim}px 0px 0px 0px`, threshold: 0 });
        io.observe(top);
      }
      paintFade();
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    watchTop();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) watchTop(); });
    let rzT = 0;
    const onResize = () => { clearTimeout(rzT); rzT = setTimeout(watchTop, 150); };
    window.addEventListener('resize', onResize);
    const onKey = e => { if (e.key === 'Escape' && tmUi && tmUi.open) closePanel(true); };
    document.addEventListener('keydown', onKey);
    const onVis = () => { if (document.visibilityState === 'visible') { tickClock(); lock(); if (timer) { syncTimer(); tmTick(true); } } };
    document.addEventListener('visibilitychange', onVis);
    lock();

    return function cleanup() {
      alive = false; clearInterval(clockId);
      // timer della serie: resta salvato sulla serie (set.run) e riprende al ritorno; qui si toglie solo l'interfaccia
      if (timer) { clearInterval(timer.iv); if (timer.barAnim) timer.barAnim.cancel(); if (timer.ringAnim) timer.ringAnim.cancel(); timer = null; }
      if (tmUi) { if (tmUi.back) { const b = tmUi.back; tmUi.back = null; b(); } tmUi.root.remove(); tmUi = null; }
      closeT.forEach(t => clearTimeout(t));
      finBottom.remove(); document.body.classList.remove('wk-all-done');
      document.removeEventListener('visibilitychange', onVis); document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll); if (sRaf) cancelAnimationFrame(sRaf);
      if (io) { io.disconnect(); io = null; }
      window.removeEventListener('resize', onResize); clearTimeout(rzT);
      releaseHold();
      if (wl) { try { wl.release(); } catch (e) { } wl = null; }
      api.addExercises = null;
    };
  }

  // ================================================================ RIEPILOGO
  /** count-up del numero (App.countUp di app.js, con un piccolo ritardo per la cascata); con reduced-motion subito il valore finale */
  function countUp(el, to, format, dur, delay, quiet) {
    if (quiet) { el.textContent = format(to); return; }
    el.textContent = format(reduceMotion() ? to : 0);
    const run = () => {
      if (!el.isConnected) return;
      if (App.countUp) App.countUp(el, to, { dur, format: v => format(Math.round(v)) }); else el.textContent = format(to);
    };
    if (reduceMotion()) el.textContent = format(to); else setTimeout(run, delay || 0);
  }

  function renderSummary(container, data, api, o) {
    const quiet = !!(o && o.quiet);   // ridisegno dopo una modifica: niente ingressi né count-up
    const s = data.session;
    const nSets = s.entries.reduce((t, e) => t + e.sets.length, 0);
    const root = h('div', { class: 'wk-root wk-sum' + (quiet ? ' wk-quiet' : '') });
    const mins = Math.round(s.durationSec / 60);
    // durata: <1 min in secondi, <1 h in minuti, altrimenti h:mm
    let durTo, durRender, durUnit;
    if (s.durationSec < 60) { durTo = s.durationSec; durRender = v => String(v); durUnit = 'sec'; }
    else if (mins >= 60) { durTo = mins; durRender = v => Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); durUnit = 'ore'; }
    else { durTo = mins; durRender = v => String(v); durUnit = 'min'; }
    // allenamento a corpo libero (nessun peso): al posto del carico totale si mostrano le ripetizioni
    const bwOnly = !(s.volume > 0);
    const volTo = bwOnly ? s.entries.reduce((t, e) => t + e.sets.filter(x => x.type !== 'warmup').reduce((u, x) => u + (x.reps || 0), 0), 0) : Math.round(wDisp(s.volume));
    const cmp = data.compare || [];
    const pctTxt = p => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%';

    // ---------- Spotlight: la celebrazione (sobria) con i tre numeri che salgono
    const stat = (label, unitTxt) => {
      const n = h('span', { class: 'wk-hs-n num' });
      return { n, el: h('div', { class: 'wk-hs' }, h('div', { class: 'wk-hs-val' }, n, unitTxt ? h('small', {}, unitTxt) : null), h('div', { class: 'wk-hs-lab' }, label)) };
    };
    const sDur = stat('Durata', durUnit), sVol = stat(bwOnly ? 'Ripetizioni' : 'Carico', bwOnly ? '' : unit()), sSets = stat('Serie', '');
    const chips = [];
    if (data.prevVol && s.volume) {
      const pct = Math.round((s.volume - data.prevVol) / data.prevVol * 100);
      chips.push(h('span', { class: 'spot-chip' }, ic(pct < 0 ? 'trending-down' : 'trending-up', 14), (pct === 0 ? 'Carico uguale' : pctTxt(pct) + ' di carico') + ' vs ultima volta'));
    }
    if (data.prList.length) chips.push(h('span', { class: 'spot-chip' }, ic('medal', 14), data.prList.length === 1 ? '1 nuovo record' : data.prList.length + ' nuovi record'));
    root.append(h('div', { class: 'spot wk-hero' },
      h('span', { class: 'wk-shine', 'aria-hidden': 'true' }),
      h('div', { class: 'wk-hero-top' },
        h('span', { class: 'wk-hero-badge', 'aria-hidden': 'true' }, ic(data.prList.length ? 'medal' : 'check', 22)),
        h('div', { class: 'spot-eyebrow' }, data.fromHistory ? 'Com\'è andata' : 'Allenamento completato')),
      h('h1', { class: 'spot-title wk-hero-title' }, s.name),
      h('div', { class: 'spot-sub wk-hero-sub' }, fmt.date(s.date, { weekday: 'long', day: 'numeric', month: 'long' })),
      h('div', { class: 'wk-hero-stats' }, sDur.el, sVol.el, sSets.el),
      chips.length ? h('div', { class: 'spot-chips' }, chips) : null));

    // ---------- rank (5.2): muscoli che salgono di rank con questo allenamento (solo se ce ne sono)
    const ups = window.GF_RANKS && Store.state.sessions.some(x => x.id === s.id) ? GF_RANKS.rankUps(s.id) : [];
    if (ups.length) {
      root.append(h('h2', { class: 'section-title' }, 'Rank saliti'));
      root.append(h('div', { class: 'list rk-ups wk-ranks stagger' }, ups.slice(0, 6).map((u, i) =>
        h('div', { class: 'list-item', style: '--i:' + i },
          h('span', { class: 'rk-badge rk-up-badge', 'aria-hidden': 'true', style: '--i:' + i, html: GF_RANKS.badge(u.to, 34) }),
          h('span', { class: 'li-main' },
            h('span', { class: 'li-title' }, u.label + ' sale a ' + u.to.name),
            h('span', { class: 'li-sub' }, 'Prima ' + u.from.name + ' · ' + fmt.num(Math.floor(u.to.points), 0) + ' punti'))))));
    }

    // ---------- record con medaglia
    if (data.prList.length) {
      root.append(h('h2', { class: 'section-title' }, 'Record'));
      root.append(h('div', { class: 'list wk-recs stagger' }, data.prList.map((p, i) => {
        const ex = Store.exercise(p.exId), c = cmp.find(x => x.exId === p.exId);
        let sub;
        if (c && c.work.t) sub = 'Serie più lunga ' + fmt.time(c.sets.filter(x => x.type !== 'warmup').reduce((m, x) => Math.max(m, x.sec || 0), 0));
        else if (p.weight) sub = setLabel({ weight: p.weight, reps: p.reps }, true) + (p.e1rm ? ' · forza stimata ' + fmt.num(wDisp(p.e1rm), 1) + ' ' + unit() : '');
        else sub = (p.reps || 0) + ' ripetizioni';
        const gain = c && c.prevRecE1 > 0 && p.e1rm ? Math.round((p.e1rm - c.prevRecE1) / c.prevRecE1 * 100) : null;
        return h('div', { class: 'list-item wk-rec', style: '--i:' + i },
          h('span', { class: 'li-icon solid wk-medal' }, ic('medal', 18)),
          h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, ex.name), h('span', { class: 'li-sub num' }, sub)),
          gain ? h('span', { class: 'delta up' }, pctTxt(gain)) : null);
      })));
    }

    const workTxt = w => w.t ? fmt.time(w.v) : w.bw ? w.v + ' rip.' : fmt.num(wDisp(w.v), 0) + ' ' + unit();
    // 5.3.2: badge leggeri "Peso massimo" / "Più ripetizioni" (non sono record; markup in progress.js)
    const marks = Store.sessionMarks ? Store.sessionMarks(s) : {};
    const markTags = id => window.GFProgress && GFProgress.markTags ? GFProgress.markTags(marks[id]) : null;
    const setTxt = s => setLabel(s, false);
    if (cmp.length) {
      // riga riassuntiva: quanti esercizi sono migliorati / uguali / peggiorati
      const up = cmp.filter(c => c.pct > 0).length, same = cmp.filter(c => c.pct === 0).length, down = cmp.filter(c => c.pct < 0).length, firsts = cmp.filter(c => c.pct === null).length;
      root.append(h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, 'Rispetto all\'ultima volta')));
      if (firsts === cmp.length) root.append(h('p', { class: 'wk-note' }, ic('info', 15), 'Primo allenamento con questi esercizi: dalla prossima volta vedrai qui il confronto e i record.'));
      else {
        const vcol = (cls, icn, n, lab) => h('div', { class: 'wk-vcol ' + cls }, h('span', { class: 'wk-vic' }, ic(icn, 16)), h('span', { class: 'wk-vnum num' }, String(n)), h('span', { class: 'wk-vlab' }, lab));
        root.append(h('div', { class: 'card wk-verdict' },
          vcol('up', 'arrow-up', up, 'Migliorati'), vcol('same', 'minus', same, 'Uguali'), vcol('down', 'arrow-down', down, 'Peggiorati')));
      }

      const hasMap = !!(window.BodyMap && BodyMap.card && s.entries.length);
      let bm = null, sel = null; const rowEls = [];
      // tocco su un esercizio: la sagoma qui sotto mostra solo i muscoli di quell'esercizio (di nuovo: tutto l'allenamento)
      const pick = (id) => { sel = sel === id ? null : id; rowEls.forEach(([k, r]) => r.classList.toggle('picked', k === sel)); if (bm) { bm.setFilter(sel); bm.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' }); } };
      root.append(h('h2', { class: 'section-title' }, 'Esercizio per esercizio'));
      if (hasMap) root.append(h('p', { class: 'wk-note wk-note-top' }, ic('info', 15), 'Tocca un esercizio per vedere quali muscoli ha lavorato.'));
      // 5.3.3: nota dell'allenamento e della scheda, sopra l'elenco degli esercizi
      { const sn = window.GFProgress && GFProgress.sessionNotes ? GFProgress.sessionNotes(Object.assign({}, s, { entries: [] })) : ''; if (sn) root.append(GFProgress.noteLine(sn)); }
      root.append(h('div', { class: 'wk-exlist' }, cmp.map((c, i) => {
        const ex = Store.exercise(c.exId), normal = c.sets.filter(x => x.type !== 'warmup');
        const chip = c.pct === null
          ? h('span', { class: 'delta' }, c.first ? 'Nuovo' : '—')
          : h('span', { class: 'delta ' + (c.pct > 0 ? 'up' : c.pct < 0 ? 'down' : '') }, c.pct !== 0 ? ic(c.pct > 0 ? 'arrow-up' : 'arrow-down', 12) : null, c.pct === 0 ? 'Uguale' : pctTxt(c.pct));
        const foot = [];
        if (c.prevWork) foot.push(h('span', {}, 'Volta scorsa ' + workTxt(c.prevWork) + (c.lastDate ? ' · ' + fmt.date(c.lastDate, { day: 'numeric', month: 'short' }) : '')));
        if (!c.pr && c.pctStrength !== null && !c.work.bw) foot.push(h('span', { class: c.pctStrength > 0 ? 'up' : c.pctStrength < 0 ? 'down' : '' }, 'Forza stimata ' + fmt.num(wDisp(c.e1), 1) + ' ' + unit() + ' (' + (c.pctStrength === 0 ? 'invariata' : pctTxt(c.pctStrength)) + ')'));
        const row = h('div', { class: 'card wk-exrow rv' + (hasMap ? ' pickable' : '') + (c.pr ? ' rec' : ''),
          role: hasMap ? 'button' : null, tabindex: hasMap ? '0' : null,
          onClick: hasMap ? () => pick(c.exId) : null, onKeydown: hasMap ? ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(c.exId); } } : null },
          h('div', { class: 'wk-exrow-top' },
            h('span', { class: 'wk-sq', html: App.exIcon(ex, 20) }),
            h('span', { class: 'wk-exrow-main' },
              h('span', { class: 'wk-exrow-name' }, ex.name, c.pr ? h('span', { class: 'wk-exrow-medal', title: 'Nuovo record', 'aria-label': 'Nuovo record' }, ic('medal', 14)) : null),
              h('span', { class: 'wk-exrow-sub' }, normal.length + ' serie · ' + workTxt(c.work), markTags(c.exId))),
            chip),
          h('div', { class: 'wk-setchips' }, c.sets.map(s => h('span', { class: 'wk-setchip num' + (s.type === 'warmup' ? ' warm' : '') }, (s.type === 'warmup' ? 'R · ' : '') + setTxt(s)))),
          foot.length ? h('div', { class: 'wk-exrow-foot' }, foot) : null,
          // 5.3.2: la nota scritta durante l'allenamento su questo esercizio
          (() => { const en = (s.entries || []).find(e => e.exId === c.exId && e.note && String(e.note).trim()); return en ? h('div', { class: 'prog-notes wk-exrow-note' }, ic('notes', 13), h('span', { class: 'prog-notes-t' }, String(en.note).trim())) : null; })());
        rowEls.push([c.exId, row]); return row;
      })));
      // sagoma del corpo, fronte e retro: muscoli che hanno lavorato di più, di meno o per niente
      if (hasMap) { bm = BodyMap.card(s.entries); bm.classList.add('rv'); root.append(bm); }
    }

    // Dopo l'eliminazione si esce dal riepilogo. Attenzione: la sheet di conferma, chiudendosi, toglie la SUA voce dalla
    // history con un history.back() differito (App.pushBack). Se App.goBack() partisse subito, il suo history.back()
    // consumerebbe proprio quella voce (stesso indirizzo: nessun cambio di pagina) e il riepilogo resterebbe aperto.
    // Quindi si aspetta che la voce della sheet sia sparita (e che la sheet abbia finito di chiudersi), poi si torna indietro.
    const leaveAfterDelete = msg => {
      const t0 = Date.now(), hash = location.hash;
      const sheetEntry = () => !!(history.state && history.state.gfBack);
      const go = () => {
        if (location.hash !== hash) return;                                 // si è già usciti (es. tasto Indietro)
        if (sheetEntry() && Date.now() - t0 < 1200) { setTimeout(go, 40); return; }
        App.goBack('home');
        App.toast(msg);
        // rete di sicurezza: se per qualche motivo si è ancora sul riepilogo eliminato, si va alla Home
        setTimeout(() => { if (location.hash === hash) App.navigate('home'); }, 700);
      };
      setTimeout(go, 320);
    };
    const actions = h('div', { class: 'wk-sum-actions' });
    if (data.fromHistory) {
      // riepilogo riaperto dallo storico: "Chiudi" torna dov'eri; l'eliminazione (prima nella vecchia scheda) sta qui
      actions.append(h('button', { class: 'btn primary block lg wk-done-btn', type: 'button', onClick: () => App.goBack('home') }, 'Chiudi'));
      // editor degli allenamenti passati (js/session-edit.js, se presente)
      if (window.SessionEdit && typeof SessionEdit.open === 'function') actions.append(h('button', { class: 'btn secondary block wk-edit-btn', type: 'button', onClick: () => window.SessionEdit && SessionEdit.open(s.id) }, ic('edit', 18), 'Modifica allenamento'));
      actions.append(h('button', { class: 'btn ghost danger wk-more', type: 'button', onClick: () => {
        App.confirm({ title: 'Eliminare l\'allenamento?', message: 'Verrà rimosso dallo storico e dai grafici. L\'operazione non si può annullare.', confirmLabel: 'Elimina', danger: true })
          .then(ok => { if (!ok || !Store.state.sessions.some(x => x.id === s.id)) return; Store.deleteSession(s.id); App.haptic(12); leaveAfterDelete('Allenamento eliminato'); });
      } }, ic('trash', 18), 'Elimina allenamento'));
    } else {
      // appena finito: la sessione è già salvata. "Salva" chiude; "Scarta" la toglie dallo storico (con conferma)
      actions.append(h('button', { class: 'btn primary block lg wk-done-btn', type: 'button', onClick: () => App.navigate('home') }, ic('check', 20), 'Salva'));
      actions.append(h('button', { class: 'btn ghost danger wk-more', type: 'button', onClick: () => {
        App.confirm({ title: 'Scartare l\'allenamento?', message: 'Non verrà salvato nello storico né nei grafici.', confirmLabel: 'Scarta', danger: true })
          .then(ok => { if (!ok || !Store.state.sessions.some(x => x.id === s.id)) return; Store.deleteSession(s.id); App.haptic(12); leaveAfterDelete('Allenamento scartato'); });
      } }, 'Scarta allenamento'));
    }
    root.append(actions);
    container.append(root);
    const fmtV = v => fmt.num(v, 0);
    if (fmtV(volTo).length >= 6) sVol.el.classList.add('long');   // es. "12.450": carattere un po' più piccolo
    countUp(sDur.n, durTo, durRender, 900, 260, quiet);
    countUp(sVol.n, volTo, fmtV, 1200, 340, quiet);
    countUp(sSets.n, nSets, v => String(v), 800, 420, quiet);
    return null;
  }
})();
