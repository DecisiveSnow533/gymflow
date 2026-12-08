/* GymFlow — Piano: Spotlight "Prossimo allenamento" e tile "Obiettivo settimanale" (anello a gradiente + settimane di fila). Prefisso pn-.
   window.PlanNext = { card(), goal(opts), estMinutes(routine) }: card/goal restituiscono un elemento (o null se non c'è niente di sensato).
   goal(opts): opts.animate = true → l'anello si disegna e il numero sale quando la tile entra nello schermo (sempre spento con "riduci movimento"). */
(function () {
  const DAYS = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
  const DAY = 864e5;
  const h = (...a) => App.h(...a);
  const ic = (n, s) => App.h('span', { class: 'icon', html: App.icon(n, s || 18) });
  const S = () => Store.state;
  const routines = () => (Array.isArray(S().routines) ? S().routines : []);
  const sessions = () => (Array.isArray(S().sessions) ? S().sessions : []);
  const routineById = id => routines().find(r => r.id === id) || null;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** esegue fn una volta, quando l'elemento entra nello schermo (subito se mancano gli strumenti) */
  function whenVisible(el, fn) {
    if (!('IntersectionObserver' in window)) { requestAnimationFrame(fn); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { threshold: 0.35 });
    io.observe(el);
  }

  /** durata stimata (come home.js): ~40 s per serie + recupero tra le serie e tra gli esercizi */
  function estMinutes(r) {
    const st = S().settings || {}, rs = st.restDefault ?? 90, rx = st.restExercise ?? 120, ex = (r && r.exercises) || [];
    const sec = ex.reduce((t, e) => { const n = e.sets || 3; return t + n * 40 + (n - 1) * rs; }, 0) + Math.max(0, ex.length - 1) * rx;
    return Math.max(5, Math.round(sec / 300) * 5);
  }
  function at(day, time) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(time || '')), d = new Date(day);
    d.setHours(m ? Math.min(23, +m[1]) : 18, m ? Math.min(59, +m[2]) : 0, 0, 0);
    return d;
  }
  const hhmm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  /** "Oggi alle 18:30" / "Domani alle 18:30" / "Giovedì alle 18:30" (oltre la settimana: "Giovedì 12 dic alle 18:30") */
  function whenText(date) {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const d0 = new Date(date); d0.setHours(0, 0, 0, 0);
    const diff = Math.round((d0 - t0) / DAY);
    const day = diff === 0 ? 'Oggi' : diff === 1 ? 'Domani' : diff < 7 ? DAYS[date.getDay()]
      : DAYS[date.getDay()] + ' ' + date.getDate() + ' ' + App.fmt.date(date, { month: 'short' }).replace('.', '');
    return day + ' alle ' + hhmm(date);
  }
  /** primo allenamento in programma a partire da `from` (mezzanotte), entro 3 settimane */
  function upcomingFrom(from) {
    try {
      if (window.Alarms && Alarms.nextWorkout) {
        const n = Alarms.nextWorkout(from);
        if (n && n.routine) return { date: n.date, routine: n.routine };
      }
    } catch (e) { /* ripiego sotto */ }
    for (let i = 0; i < 22; i++) {
      const d = new Date(from); d.setDate(d.getDate() + i); d.setHours(0, 0, 0, 0);
      const e = Store.entryOn(d), r = e && routineById(e.routineId);
      if (!r) continue;
      const dt = at(d, e.time || '18:00');
      if (dt > from) return { date: dt, routine: r };
    }
    return null;
  }

  // =============== Prossimo allenamento: la Spotlight (unica) del Piano ===============
  function card() {
    if (!window.Store || !Store.hasAnyPlan()) return null;
    const now = new Date(), todayKey = Store.dayKey(now);
    const tEntry = Store.entryOn(now), tRoutine = tEntry && routineById(tEntry.routineId);
    const doneToday = sessions().find(s => Store.dayKey(s.date) === todayKey) || null;

    let next = null, doneRow = null;
    if (tRoutine && !doneToday) {
      next = { date: at(now, tEntry.time || '18:00'), routine: tRoutine };   // anche se l'orario è passato: oggi è ancora da fare
    } else {
      if (tRoutine && doneToday) doneRow = doneToday;
      const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(0, 0, 0, 0);
      next = upcomingFrom(tomorrow);
    }
    if (!next && !doneRow) return null;

    const el = h('section', { class: 'spot pn-next' + (next ? '' : ' only-done'), 'aria-label': 'Prossimo allenamento' });
    const doneChip = doneRow ? h('span', { class: 'spot-chip pn-done' }, ic('check', 14), h('span', { class: 'pn-done-t' }, 'Fatto oggi · ' + (doneRow.name || tRoutine.name))) : null;

    if (!next) {
      el.append(
        h('div', { class: 'spot-eyebrow' }, ic('check-circle', 15), 'Oggi'),
        h('h2', { class: 'spot-title' }, 'Fatto per oggi'),
        h('p', { class: 'spot-sub pn-sub' }, (doneRow.name || tRoutine.name) + ' completato. Nessun altro allenamento in programma nelle prossime settimane.'));
      return el;
    }

    const r = next.routine, ex = r.exercises || [], n = ex.length;
    const active = S().active, resuming = !!(active && active.routineId === r.id);
    const names = ex.slice(0, 3).map(e => Store.exercise(e.exId).name);
    const more = n - names.length;
    const warm = ex.reduce((t, e) => t + (parseInt(e.warm, 10) || 0), 0);
    const go = () => { App.haptic && App.haptic(8); App.navigate('workout', { routineId: r.id }); };

    el.append(
      h('div', { class: 'pn-head' },
        h('div', { class: 'pn-head-t' },
          h('div', { class: 'spot-eyebrow pn-kicker' }, ic(resuming ? 'activity' : 'calendar', 15),
            h('span', {}, resuming ? 'In corso' : (doneRow ? 'Poi · ' : 'Prossimo · ') + whenText(next.date))),
          h('h2', { class: 'spot-title pn-title' }, r.name || 'Allenamento')),
        // icona della scheda (al posto del vecchio colore): cerchio chiaro semitrasparente, senza vetro
        h('span', { class: 'pn-ric', 'aria-hidden': 'true', html: App.routineIcon ? App.routineIcon(r, 24) : App.icon('dumbbell', 24) })),
      names.length ? h('p', { class: 'spot-sub pn-ex' }, names.join(' · ') + (more === 1 ? ' e un altro' : more > 1 ? ` e altri ${more}` : '')) : h('p', { class: 'spot-sub pn-ex' }, 'Nessun esercizio: aggiungine uno alla scheda.'),
      h('div', { class: 'spot-chips' },
        doneChip,
        h('span', { class: 'spot-chip' }, ic('dumbbell', 14), plural(n, 'esercizio', 'esercizi')),
        n ? h('span', { class: 'spot-chip' }, ic('clock', 14), '~' + estMinutes(r) + ' min') : null,
        warm ? h('span', { class: 'spot-chip' }, ic('flame', 14), plural(warm, 'riscaldamento', 'riscaldamenti')) : null),
      h('button', { class: 'btn on-spot block pn-go', type: 'button', disabled: !n && !resuming, 'aria-label': (resuming ? 'Riprendi ' : 'Inizia ') + (r.name || 'allenamento'), onClick: go },
        ic('play', 16), h('span', {}, resuming ? 'Riprendi allenamento' : 'Inizia allenamento')));
    return el;
  }

  // =============== Obiettivo settimanale ===============
  function plannedDays() {
    const sch = S().schedule || {};
    return Object.keys(sch).filter(k => sch[k] && routineById(sch[k].routineId)).length;
  }
  function goalValue() {
    const g = parseInt((S().settings || {}).weekGoal, 10);
    if (isFinite(g) && g >= 1) return Math.min(7, g);
    const p = plannedDays();
    return p >= 1 ? Math.min(7, p) : 3;
  }
  /** allenamenti (sessioni distinte) per settimana: chiave = dayKey del lunedì */
  function weekCounts() {
    const out = {}, seen = new Set();
    sessions().forEach(s => {
      if (!s || !s.date || (s.id && seen.has(s.id))) return;
      if (s.id) seen.add(s.id);
      const k = Store.dayKey(Store.startOfWeek(new Date(s.date)));
      out[k] = (out[k] || 0) + 1;
    });
    return out;
  }
  /** settimane consecutive (fino a quella scorsa, più questa se già raggiunta) con l'obiettivo raggiunto */
  function streakOf(counts, goal, thisCount) {
    let n = 0;
    const mon = Store.startOfWeek(new Date());
    for (let i = 1; i < 520; i++) {
      const m = new Date(mon); m.setDate(m.getDate() - 7 * i);
      if ((counts[Store.dayKey(m)] || 0) >= goal) n++; else break;
    }
    return n + (thisCount >= goal ? 1 : 0);
  }

  let lastFrac = null, gradSeq = 0;   // il Piano si ridisegna a ogni salvataggio: senza opts.animate l'anello si muove solo se il valore cambia

  /** anello: track --fill, tratto a gradiente accento → indaco */
  function ring(frac, center, animate) {
    const R = 30, C = 2 * Math.PI * R, NS = 'http://www.w3.org/2000/svg', gid = 'pn-grad-' + (++gradSeq);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 72 72'); svg.setAttribute('class', 'pn-ring-svg'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:rgb(var(--accent-light-rgb))"/><stop offset=".45" style="stop-color:var(--accent)"/><stop offset="1" style="stop-color:var(--accent-2)"/></linearGradient></defs>`;
    const mk = cls => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', '36'); c.setAttribute('cy', '36'); c.setAttribute('r', String(R)); c.setAttribute('class', cls); return c; };
    const track = mk('pn-ring-track'), bar = mk('pn-ring-bar');
    bar.setAttribute('stroke', `url(#${gid})`);
    bar.setAttribute('stroke-dasharray', C.toFixed(2));
    const off = f => (C * (1 - Math.max(0, Math.min(1, f)))).toFixed(2);
    const from = animate ? 0 : (lastFrac == null ? frac : lastFrac);
    const moving = from !== frac && !reducedMotion();
    bar.setAttribute('stroke-dashoffset', moving ? off(from) : off(frac));
    if (frac <= 0) bar.setAttribute('opacity', '0');
    svg.append(track, bar);
    lastFrac = frac;
    const el = h('div', { class: 'pn-ring' }, svg, h('div', { class: 'pn-ring-c' }, center));
    const draw = () => { bar.classList.add('anim'); bar.setAttribute('stroke-dashoffset', off(frac)); };
    if (moving) whenVisible(el, () => requestAnimationFrame(() => requestAnimationFrame(draw)));
    return el;
  }

  /** ultime `n` settimane (dalla più vecchia) + questa: true se l'obiettivo è stato raggiunto */
  function lastWeeks(counts, goal, n) {
    const out = [], mon = Store.startOfWeek(new Date());
    for (let i = n - 1; i >= 0; i--) { const m = new Date(mon); m.setDate(m.getDate() - 7 * i); out.push((counts[Store.dayKey(m)] || 0) >= goal); }
    return out;
  }

  function goal(opts) {
    if (!window.Store) return null;
    opts = opts || {};
    const animate = !!opts.animate && !reducedMotion();
    const g = goalValue();
    const counts = weekCounts();
    const done = counts[Store.dayKey(Store.startOfWeek(new Date()))] || 0;
    const reached = done >= g, left = Math.max(0, g - done);
    const streak = streakOf(counts, g, done);
    const weeks = lastWeeks(counts, g, 8);

    const nEl = h('span', { class: 'pn-ring-n num' }, String(done));
    const center = reached
      ? h('span', { class: 'pn-ring-ok', html: App.icon('check', 22) })
      : h('span', { class: 'pn-ring-v' }, nEl, h('span', { class: 'pn-ring-d num' }, '/' + g));
    const el = h('div', {
      class: 'tile tap pn-goal' + (reached ? ' reached' : '') + (animate ? ' pn-anim' : ''), role: 'button', tabindex: '0',
      'aria-label': `Obiettivo settimanale: ${done} di ${g}. Settimane di fila: ${streak}. Tocca per cambiarlo`,
      onClick: openGoalSheet, onKeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openGoalSheet(); } }
    },
      h('div', { class: 'tile-label' }, ic('target', 16), h('span', {}, 'Obiettivo'), h('span', { class: 'pn-chev', 'aria-hidden': 'true', html: App.icon('chevron-right', 14) })),
      h('div', { class: 'pn-goal-vis' }, ring(g ? done / g : 0, center, animate)),
      h('div', { class: 'pn-goal-t' }, reached ? 'Raggiunto' : `Ancora ${left}`),
      h('div', { class: 'tile-sub num' }, `${done} di ${plural(g, 'allenamento', 'allenamenti')}`),
      h('div', { class: 'pn-streak' },
        h('div', { class: 'pn-weeks', 'aria-hidden': 'true' }, weeks.map((on, i) => h('i', { class: on ? 'on' : '', style: '--i:' + i }))),
        h('span', { class: 'pn-streak-t num' }, streak ? `${plural(streak, 'settimana', 'settimane')} di fila` : 'Nessuna serie')));
    if (animate && !reached && done > 0 && App.countUp) {
      nEl.textContent = '0';
      whenVisible(el, () => App.countUp(nEl, done, { dur: 900 }));
    }
    return el;
  }

  function openGoalSheet() {
    App.haptic && App.haptic(6);
    let val = goalValue();
    const planned = plannedDays();
    const seg = h('div', { class: 'segmented pn-goal-seg', role: 'radiogroup', 'aria-label': 'Allenamenti a settimana' });
    const bigN = h('span', { class: 'pn-sheet-n num' }, String(val));
    const bigL = h('span', { class: 'pn-sheet-l' });
    function paint(pop) {
      seg.innerHTML = '';
      for (let i = 1; i <= 7; i++) {
        seg.append(h('button', {
          type: 'button', class: val === i ? 'active' : '', role: 'radio', 'aria-checked': val === i ? 'true' : 'false',
          onClick: () => { if (val !== i) { val = i; App.haptic && App.haptic(6); paint(true); } }
        }, String(i)));
      }
      bigN.textContent = String(val);
      bigL.textContent = (val === 1 ? 'allenamento' : 'allenamenti') + ' a settimana';
      if (pop && !reducedMotion() && bigN.animate) { try { bigN.animate([{ transform: 'scale(.82)', opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)' }); } catch (e) { } }
    }
    paint(false);
    const body = h('div', { class: 'plan-sheet pn-sheet' },
      h('div', { class: 'pn-sheet-big' }, bigN, bigL),
      seg,
      h('p', { class: 'plan-note pn-sheet-note' }, 'Quante volte vuoi allenarti ogni settimana, da lunedì a domenica?' +
        (planned ? ` Il tuo piano ne prevede ${planned}.` : '')));
    App.sheet({
      title: 'Obiettivo settimanale', body,
      actions: [
        { label: 'Salva', kind: 'primary', onClick: () => { S().settings.weekGoal = val; Store.save('change'); } },
        { label: 'Annulla', kind: 'ghost' }
      ]
    });
  }

  window.PlanNext = { card, goal, estMinutes };
})();
