/* GymFlow — Piano: card "Prossimo allenamento" e "Obiettivo settimanale". Prefisso pn-.
   window.PlanNext = { card(), goal() }: ognuna restituisce un elemento (o null se non c'è niente di sensato da mostrare). */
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

  /** durata stimata (come home.js): ~40 s per serie + recupero tra le serie e tra gli esercizi */
  function estMinutes(r) {
    const st = S().settings || {}, rs = st.restDefault ?? 90, rx = st.restExercise ?? 120, ex = r.exercises || [];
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

  // =============== Prossimo allenamento ===============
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

    const el = h('div', { class: 'pn-next plan-card' + (next ? '' : ' only-done') }, h('span', { class: 'pn-glow', 'aria-hidden': 'true' }));
    if (doneRow) {
      el.append(h('div', { class: 'pn-done' },
        h('span', { class: 'pn-done-ic', html: App.icon('check', 14) }),
        h('span', { class: 'pn-done-t' }, 'Fatto oggi'),
        h('span', { class: 'pn-done-n' }, doneRow.name || tRoutine.name)));
    }
    if (!next) {
      el.append(h('p', { class: 'pn-sub pn-none' }, 'Nessun altro allenamento in programma nelle prossime settimane.'));
      return el;
    }

    const r = next.routine, ex = r.exercises || [], n = ex.length;
    const active = S().active, resuming = !!(active && active.routineId === r.id);
    el.style.setProperty('--rc', r.color || 'var(--accent)');
    const names = ex.slice(0, 3).map(e => Store.exercise(e.exId).name);
    const more = n - names.length;
    const go = () => { App.haptic && App.haptic(8); App.navigate('workout', { routineId: r.id }); };

    el.append(
      h('div', { class: 'pn-kicker' }, ic(resuming ? 'timer' : 'clock', 15), h('span', {}, resuming ? 'In corso' : (doneRow ? 'Prossimo · ' : '') + whenText(next.date))),
      h('div', { class: 'pn-row' },
        h('div', { class: 'pn-main' },
          h('h2', { class: 'pn-title' }, r.name || 'Allenamento'),
          h('div', { class: 'pn-sub' }, plural(n, 'esercizio', 'esercizi') + (n ? ` · ~${estMinutes(r)} min` : ''))),
        h('button', { class: 'pn-go', type: 'button', disabled: !n && !resuming, 'aria-label': (resuming ? 'Riprendi ' : 'Inizia ') + (r.name || 'allenamento'), onClick: go },
          ic('play', 16), h('span', {}, resuming ? 'Riprendi' : 'Inizia'))),
      names.length ? h('div', { class: 'pn-ex' },
        names.map(t => h('span', { class: 'pn-ex-chip' }, t)),
        more > 0 ? h('span', { class: 'pn-ex-chip more' }, '+' + more) : null) : null);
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

  let lastFrac = null;   // il Piano si ridisegna a ogni salvataggio: l'anello si anima solo se il valore cambia

  function ring(frac, reached, center) {
    const R = 30, C = 2 * Math.PI * R;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 72 72'); svg.setAttribute('class', 'pn-ring-svg'); svg.setAttribute('aria-hidden', 'true');
    const mk = (cls) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', '36'); c.setAttribute('cy', '36'); c.setAttribute('r', String(R)); c.setAttribute('class', cls); return c; };
    const track = mk('pn-ring-track'), bar = mk('pn-ring-bar');
    bar.setAttribute('stroke-dasharray', C.toFixed(2));
    const off = f => (C * (1 - Math.max(0, Math.min(1, f)))).toFixed(2);
    const from = lastFrac == null ? 0 : lastFrac;
    const animate = from !== frac && !reducedMotion();
    bar.setAttribute('stroke-dashoffset', animate ? off(from) : off(frac));
    if (frac <= 0) bar.setAttribute('opacity', '0');
    svg.append(track, bar);
    if (animate) requestAnimationFrame(() => requestAnimationFrame(() => { bar.classList.add('anim'); bar.setAttribute('stroke-dashoffset', off(frac)); }));
    lastFrac = frac;
    return h('div', { class: 'pn-ring' + (reached ? ' reached' : '') }, svg, h('div', { class: 'pn-ring-c' }, center));
  }

  /** ultime `n` settimane complete (dalla più vecchia a quella scorsa) + questa: true se l'obiettivo è stato raggiunto */
  function lastWeeks(counts, goal, n) {
    const out = [], mon = Store.startOfWeek(new Date());
    for (let i = n - 1; i >= 0; i--) { const m = new Date(mon); m.setDate(m.getDate() - 7 * i); out.push((counts[Store.dayKey(m)] || 0) >= goal); }
    return out;
  }

  function goal() {
    if (!window.Store) return null;
    const g = goalValue();
    const counts = weekCounts();
    const done = counts[Store.dayKey(Store.startOfWeek(new Date()))] || 0;
    const reached = done >= g, left = Math.max(0, g - done);
    const streak = streakOf(counts, g, done);

    const center = reached
      ? h('span', { class: 'pn-ring-ok', html: App.icon('check', 26) })
      : h('span', { class: 'pn-ring-v' }, h('span', { class: 'pn-ring-n num' }, String(done)), h('span', { class: 'pn-ring-d num' }, '/' + g));
    const tile = h('div', {
      class: 'pn-goal plan-card' + (reached ? ' reached' : ''), role: 'button', tabindex: '0',
      'aria-label': `Obiettivo settimanale: ${done} di ${g}. Tocca per cambiarlo`,
      onClick: openGoalSheet, onKeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openGoalSheet(); } }
    },
      h('div', { class: 'pn-goal-head' },
        h('div', { class: 'pn-goal-k' }, 'Obiettivo settimanale'),
        h('span', { class: 'pn-goal-chev', 'aria-hidden': 'true', html: App.icon('chevron-right', 16) })),
      h('div', { class: 'pn-goal-row' },
        ring(g ? done / g : 0, reached, center),
        h('div', { class: 'pn-goal-main' },
          h('div', { class: 'pn-goal-t' }, h('span', { class: 'num' }, `${done} di ${g}`)),
          h('div', { class: 'pn-goal-s' + (reached ? ' ok' : '') }, reached ? 'Raggiunto!' : `Ancora ${left}`))),
      h('div', { class: 'pn-pips', 'aria-hidden': 'true' }, Array.from({ length: g }, (_, i) => h('i', { class: i < done ? 'on' : '', style: '--i:' + i }))));
    const weeks = lastWeeks(counts, g, 6);
    const st = h('div', { class: 'pn-streak plan-card' + (streak ? ' on' : ''), role: 'img', 'aria-label': `Settimane di fila con l’obiettivo: ${streak}` },
      h('div', { class: 'pn-streak-k' }, h('span', { class: 'pn-flame' }, ic('flame', 18)), h('span', {}, 'Di fila')),
      h('div', { class: 'pn-streak-v' }, h('strong', { class: 'num' }, String(streak)), h('span', {}, streak === 1 ? 'settimana' : 'settimane')),
      h('div', { class: 'pn-streak-s' }, 'con l’obiettivo raggiunto'),
      h('div', { class: 'pn-weeks', 'aria-hidden': 'true' }, weeks.map((on, i) => h('i', { class: on ? 'on' : '', style: '--i:' + i }))));
    return h('div', { class: 'pn-goal-grid' }, tile, st);
  }

  function openGoalSheet() {
    App.haptic && App.haptic(6);
    let val = goalValue();
    const planned = plannedDays();
    const seg = h('div', { class: 'segmented pn-goal-seg', role: 'radiogroup', 'aria-label': 'Allenamenti a settimana' });
    const big = h('div', { class: 'pn-sheet-big' });
    function paint() {
      seg.innerHTML = '';
      for (let i = 1; i <= 7; i++) {
        seg.append(h('button', {
          type: 'button', class: val === i ? 'active' : '', role: 'radio', 'aria-checked': val === i ? 'true' : 'false',
          onClick: () => { if (val !== i) { val = i; App.haptic && App.haptic(6); paint(); } }
        }, String(i)));
      }
      big.replaceChildren(h('span', { class: 'num' }, String(val)), ' ' + (val === 1 ? 'allenamento' : 'allenamenti') + ' a settimana');
    }
    paint();
    const body = h('div', { class: 'stack pn-sheet' },
      h('p', { class: 'muted plan-note' }, 'Quante volte vuoi allenarti ogni settimana, da lunedì a domenica?'),
      big, seg,
      planned ? h('p', { class: 'muted plan-note' }, `Il tuo piano prevede ${plural(planned, 'giorno', 'giorni')} a settimana.`) : null);
    App.sheet({
      title: 'Obiettivo settimanale', body,
      actions: [
        { label: 'Salva', kind: 'primary', onClick: () => { S().settings.weekGoal = val; Store.save('change'); } },
        { label: 'Annulla', kind: 'ghost' }
      ]
    });
  }

  window.PlanNext = { card, goal };
})();
