/* GymFlow — vista "Oggi" · STILE v7 "GLASS MINIMAL" (4.0).
   Data come titolo + pulsante profilo di vetro · UNA hero col compito di oggi (in corso / fatto / previsto / riposo / senza piano)
   · striscia della settimana (pop in sequenza) · 2 tessere monocromatiche (anello obiettivo, costanza con barre)
   · ultimi allenamenti (o prossimi, se non ce ne sono ancora). Colori: neutri + accento (css/home.css). */
(function () {
  const h = App.h, fmt = App.fmt;
  const DAY = 864e5;
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const GP = () => window.GFProgress || null;
  const ic = (n, s) => h('span', { class: 'home-ic', 'aria-hidden': 'true', html: App.icon(n, s || 18) });
  const NS = 'http://www.w3.org/2000/svg';

  // ---------- helpers ----------
  const sessions = () => Store.state.sessions || [];
  const routineById = id => (Store.state.routines || []).find(r => r.id === id);
  const sameDay = (a, b) => Store.dayKey(a) === Store.dayKey(b);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const dm = d => `${d.getDate()} ${fmt.date(d, { month: 'short' }).replace('.', '')}`;

  function dayLabel(d) {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const d0 = new Date(d); d0.setHours(0, 0, 0, 0);
    const diff = Math.round((d0 - t0) / DAY);
    return diff === 0 ? 'Oggi' : diff === 1 ? 'Domani' : cap(fmt.date(d, { weekday: 'long' }));
  }
  const hasPlan = () => Store.hasAnyPlan();
  /** prossimo allenamento in programma (dal giorno dopo se skipToday) */
  function nextWorkout(skipToday) {
    try {
      if (window.Alarms && Alarms.nextWorkout) {
        const n = Alarms.nextWorkout();
        if (n && n.date && n.routine && (!skipToday || !sameDay(n.date, new Date()))) return n;
      }
    } catch (e) { /* ignora */ }
    const now = new Date();
    for (let i = skipToday ? 1 : 0; i <= 21; i++) {
      const d = new Date(now); d.setDate(d.getDate() + i);
      const e = Store.entryOn(d);
      const r = e && routineById(e.routineId);
      if (!r) continue;
      const [hh, mm] = (e.time || '18:30').split(':').map(Number);
      const when = new Date(d); when.setHours(hh || 0, mm || 0, 0, 0);
      if (when <= now) continue;
      return { date: when, day: d.getDay(), routine: r, time: e.time || '18:30' };
    }
    return null;
  }
  const timeOf = n => n.time || (n.date ? String(n.date.getHours()).padStart(2, '0') + ':' + String(n.date.getMinutes()).padStart(2, '0') : '');
  /** durata stimata di una scheda: ~40 s per serie + recupero tra le serie e tra gli esercizi (dal Profilo) */
  function estMinutes(r) {
    const st = Store.state.settings, rs = st.restDefault ?? 90, rx = st.restExercise ?? 120, ex = r.exercises || [];
    const sec = ex.reduce((t, e) => { const n = e.sets || 3; return t + n * 40 + (n - 1) * rs; }, 0) + Math.max(0, ex.length - 1) * rx;
    return Math.max(5, Math.round(sec / 300) * 5);
  }

  // ---------- numeri: count-up, carico, delta ----------
  const REDUCED = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** conta da `from` a `to` in `dur` ms (easeOut); rAF/timeout registrati in `bag` per la cleanup */
  function countUp(el, from, to, dur, bag) {
    if (REDUCED() || from === to) { el.textContent = String(to); return; }
    el.textContent = String(from);
    const t0 = performance.now();
    const step = t => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(from + (to - from) * e));
      if (k < 1) bag.raf = requestAnimationFrame(step);
    };
    bag.raf = requestAnimationFrame(step);
    bag.tm.push(setTimeout(() => { el.textContent = String(to); }, dur + 250));   // rete di sicurezza (tab in background)
  }
  const sessVol = s => s.volume != null ? s.volume : Store.sessionVolume(s);
  /** "12.340" + " kg" con l'unità piccola */
  const volEl = (kg, cls) => h('span', { class: cls || 'num' }, fmt.num(Store.toDisplay(kg), 0), h('small', {}, ' ' + Store.unit()));
  /** allenamento precedente della stessa scheda (sessions è ordinato dal più recente) */
  function prevSame(s) {
    const all = sessions();
    for (let j = all.indexOf(s) + 1; j > 0 && j < all.length; j++) {
      const p = all[j];
      if (s.routineId ? p.routineId === s.routineId : (!p.routineId && p.name === s.name)) return p;
    }
    return null;
  }
  function deltaChip(s) {
    const p = prevSame(s); if (!p) return null;
    const v = sessVol(s), q = sessVol(p); if (!v || !q) return null;
    const pct = Math.round((v - q) / q * 100);
    return h('span', { class: 'delta ' + (pct > 0 ? 'up' : pct < 0 ? 'down' : ''), title: 'rispetto all\'allenamento precedente' },
      pct ? ic(pct > 0 ? 'arrow-up' : 'arrow-down', 12) : null, (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct) + '%');
  }
  /** spunta che si disegna (come sul sito) */
  function checkSvg(delay) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'home-check');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M6.5 12.5l3.8 3.8 7.2-8.1'); p.setAttribute('pathLength', '1');
    if (delay) p.style.animationDelay = delay + 's';
    svg.append(p);
    return svg;
  }

  // ---------- intestazione: data + pulsante profilo ----------
  function buildHead(now) {
    const n = (Store.state.settings.name || '').trim();
    return h('header', { class: 'home-head' },
      h('h1', { class: 'home-date' }, cap(fmt.date(now, { weekday: 'long', day: 'numeric', month: 'long' }))),
      h('button', { class: 'icon-btn glass home-avatar', type: 'button', 'aria-label': 'Profilo e impostazioni', onClick: () => App.navigate('settings') },
        n ? h('span', { class: 'home-avatar-t' }, n.charAt(0).toUpperCase()) : ic('user', 20)));
  }

  // ---------- hero: il compito di oggi ----------
  function btn(label, onClick, kind, icon) {
    return h('button', { class: 'btn ' + kind + ' home-btn', type: 'button', onClick }, icon ? ic(icon, 18) : null, h('span', {}, label));
  }
  function heroShell(kind, eyebrow, title, meta) {
    return h('section', { class: 'hero home-hero home-hero-' + kind },
      h('div', { class: 'home-eyebrow' }, eyebrow),
      h('h2', { class: 'home-title' }, title),
      meta ? h('p', { class: 'home-meta num' }, meta) : null);
  }
  const actions = (...b) => h('div', { class: 'home-actions' }, b.filter(Boolean));
  /** anteprima sobria dei primi esercizi: nome a sinistra, serie × ripetizioni a destra */
  function preview(r) {
    const ex = r.exercises || []; if (!ex.length) return null;
    const shown = ex.slice(0, 3), more = ex.length - shown.length;
    const dose = e => {
      const n = e.sets || 3;
      const t = e.timed != null ? e.timed : (Store.isTimed ? Store.isTimed(e.exId) : false);
      if (t) { const s = e.secs || 30; return `${n} × ${s >= 60 ? Math.round(s / 60) + ' min' : s + ' s'}`; }
      return e.reps ? `${n} × ${e.reps}` : plural(n, 'serie', 'serie');
    };
    return h('ul', { class: 'home-preview' },
      shown.map(e => h('li', {}, h('span', { class: 'home-pv-n' }, (Store.exercise(e.exId) || {}).name || 'Esercizio'), h('span', { class: 'home-pv-d num' }, dose(e)))),
      more > 0 ? h('li', { class: 'home-pv-more' }, `e altri ${more}`) : null);
  }
  /** riga "prossimo allenamento", tappabile (pallino 8px col colore della scheda) */
  function nextRow(nx) {
    const r = nx.routine, n = (r.exercises || []).length;
    return h('button', { class: 'home-next', type: 'button', 'aria-label': `Prossimo: ${r.name}, ${dayLabel(nx.date)} alle ${timeOf(nx)}. Inizia`, onClick: () => App.navigate('workout', { routineId: r.id }) },
      h('span', { class: 'home-next-main' },
        h('span', { class: 'home-next-k' }, h('span', { class: 'home-dot', style: r.color ? { background: r.color } : null }), `Prossimo · ${dayLabel(nx.date)} ${timeOf(nx)}`),
        h('span', { class: 'home-next-t' }, r.name),
        h('span', { class: 'home-next-s num' }, plural(n, 'esercizio', 'esercizi') + (n ? ` · ~${estMinutes(r)} min` : ''))),
      ic('chevron-right', 18));
  }

  function buildHero(now, bag) {
    const st = Store.state;
    // 1) allenamento in corso
    if (st.active) {
      const a = st.active;
      const done = (a.entries || []).reduce((n, e) => n + e.sets.filter(x => x.done).length, 0);
      const tot = (a.entries || []).reduce((n, e) => n + e.sets.length, 0);
      const el = heroShell('live', [h('span', { class: 'home-live-dot', 'aria-hidden': 'true' }), h('span', {}, 'In corso')], a.name || 'Allenamento libero');
      const tick = () => fmt.time((Date.now() - (a.startedAt || Date.now())) / 1000);
      const t = h('div', { class: 'big-num home-timer', 'aria-label': 'Tempo trascorso' }, tick());
      bag.iv.push(setInterval(() => { t.textContent = tick(); }, 1000));
      el.append(t, h('p', { class: 'home-meta num' }, tot ? `${done} di ${tot} serie` : 'Nessuna serie ancora'));
      if (tot) {
        const bar = h('div', { class: 'bar' });
        el.append(h('div', { class: 'progress home-prog', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(tot), 'aria-valuenow': String(done) }, bar));
        bag.tm.push(setTimeout(() => { bar.style.width = Math.min(100, done / tot * 100) + '%'; }, 80));
      }
      el.append(actions(btn('Riprendi', () => App.navigate('workout'), 'primary block', 'play')));
      return el;
    }
    // 2) già allenato oggi
    const today = sessions().filter(s => sameDay(s.date, now));
    if (today.length) {
      const s = today[0], nx = nextWorkout(true), n = (s.entries || []).length;
      const el = heroShell('done', [h('span', { class: 'home-done-ic' }, checkSvg(.25)), h('span', {}, 'Oggi · completato')], s.name || 'Allenamento',
        `${fmt.dur(s.durationSec || 0)} · ${plural(n, 'esercizio', 'esercizi')}`);
      el.append(h('div', { class: 'home-load' },
        h('div', {}, h('div', { class: 'eyebrow' }, 'Carico totale'), volEl(sessVol(s), 'big-num home-load-v')),
        deltaChip(s)));
      if (nx) el.append(nextRow(nx));
      el.append(actions(
        GP() ? btn('Vedi com\'è andata', () => GP().sessionSheet(s), 'tinted block', 'chart') : null,
        btn('Allenamento libero', () => App.navigate('workout'), 'ghost block')));
      return el;
    }
    // 3) nessun piano (ma ci sono allenamenti passati)
    if (!hasPlan()) {
      const el = heroShell('blank', 'Il tuo piano', 'Crea il tuo piano');
      el.append(h('p', { class: 'home-text' }, 'Scegli gli esercizi e i giorni: al resto pensiamo noi.'));
      el.append(actions(
        btn('Crea il piano', () => App.navigate('plan'), 'primary block', 'plus'),
        btn('Allenamento libero', () => App.navigate('workout'), 'ghost block')));
      return el;
    }
    // 4) allenamento previsto oggi
    const entry = Store.entryOn(now);   // eccezione di oggi oppure piano settimanale
    const r = entry && routineById(entry.routineId);
    if (r) {
      const n = (r.exercises || []).length;
      const el = heroShell('plan', entry.time ? `Oggi · ${entry.time}` : 'Oggi', r.name,
        plural(n, 'esercizio', 'esercizi') + (n ? ` · ~${estMinutes(r)} min` : ''));
      const pv = preview(r); if (pv) el.append(pv);
      el.append(actions(btn('Inizia', () => App.navigate('workout', { routineId: r.id }), 'primary block', 'play')));
      return el;
    }
    // 5) riposo
    const nx = nextWorkout(true);
    const el = heroShell('rest', 'Oggi', 'Riposo');
    el.append(h('p', { class: 'home-text' }, 'Il recupero fa parte dell\'allenamento.'));
    if (nx) el.append(nextRow(nx));
    el.append(actions(btn('Allenamento libero', () => App.navigate('workout'), 'secondary block', 'plus')));
    return el;
  }

  // ---------- senza dati: hero + 2 suggerimenti, ancorati in alto ----------
  function buildWelcome() {
    const hero = heroShell('blank', 'Benvenuto', 'Crea il tuo primo allenamento');
    hero.append(h('p', { class: 'home-text' }, 'Scegli gli esercizi e i giorni della settimana: GymFlow ti ricorda quando allenarti e tiene il conto dei progressi.'));
    hero.append(actions(btn('Crea il piano', () => App.navigate('plan'), 'primary block', 'plus')));
    const row = (icon, t, s, go) => h('button', { class: 'list-item home-row', type: 'button', onClick: go },
      h('span', { class: 'li-icon' }, ic(icon, 22)),
      h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, t), h('span', { class: 'li-sub' }, s)),
      h('span', { class: 'li-trailing' }, ic('chevron-right', 18)));
    return [
      hero,
      h('div', { class: 'home-sect' },
        h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, 'Per iniziare')),
        h('div', { class: 'list' },
          row('calendar', 'Prepara la settimana', 'Giorni, orari e promemoria', () => App.navigate('plan')),
          row('play', 'Allenamento libero', 'Registra subito serie e carichi', () => App.navigate('workout'))))
    ];
  }

  // ---------- settimana ----------
  function buildWeek(now) {
    const mon = Store.startOfWeek(now), sun = new Date(mon); sun.setDate(sun.getDate() + 6);
    const L = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
    const strip = h('div', { class: 'home-week' });
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let doneN = 0, planN = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon); d.setDate(d.getDate() + i);
      const key = Store.dayKey(d);
      const sess = sessions().filter(s => Store.dayKey(s.date) === key);
      const e = Store.entryOn(d);
      const planned = !!(e && routineById(e.routineId));
      const isToday = key === Store.dayKey(now);
      const past = d < today0;
      const state = sess.length ? 'done' : planned ? (past ? 'missed' : 'plan') : (past ? 'rest past' : 'rest');
      if (sess.length) doneN++; if (planned) planN++;
      const label = cap(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'long' })) + (isToday ? ', oggi' : '') +
        (sess.length ? ', allenato' : planned ? (past ? ', saltato' : ', previsto') : ', riposo');
      strip.append(h('button', {
        class: 'home-day' + (isToday ? ' today' : '') + (sess.length ? ' has' : ''), type: 'button', style: '--i:' + i,
        'aria-label': label, tabindex: sess.length ? null : '-1',
        onClick: () => { if (sess.length && GP()) GP().sessionSheet(sess[0]); }
      },
        h('span', { class: 'home-day-l', 'aria-hidden': 'true' }, L[i]),
        h('span', { class: 'home-dd ' + state, 'aria-hidden': 'true' }, sess.length ? checkSvg(.25 + i * .05) : h('span', { class: 'num' }, String(d.getDate())))));
    }
    return h('section', { class: 'card home-weekcard', 'aria-label': 'Questa settimana' },
      h('div', { class: 'home-card-head' },
        h('span', { class: 'eyebrow' }, 'Questa settimana'),
        h('span', { class: 'home-range num' }, `${dm(mon)} – ${dm(sun)}`)),
      strip);
  }

  // ---------- 2 tessere ----------
  const weekKey = d => Store.startOfWeek(d).getTime();
  function computeStats(now) {
    const mon = Store.startOfWeek(now), all = sessions();
    const per = new Map(); all.forEach(s => { const k = weekKey(s.date); per.set(k, (per.get(k) || 0) + 1); });
    const count = all.filter(s => new Date(s.date) >= mon).length;
    let streak = 0, runN = 0; const w = new Date(mon);
    if (!per.get(w.getTime())) w.setDate(w.getDate() - 7);
    while (per.get(w.getTime()) && streak < 520) { streak++; runN += per.get(w.getTime()); w.setDate(w.getDate() - 7); }
    let goal = 0; for (let i = 0; i < 7; i++) { const d = new Date(mon); d.setDate(d.getDate() + i); const e = Store.entryOn(d); if (e && routineById(e.routineId)) goal++; }
    // ultime 8 settimane (dalla più vecchia a questa): quanti allenamenti
    const weeks = [];
    for (let i = 7; i >= 0; i--) { const m = new Date(mon); m.setDate(m.getDate() - 7 * i); weeks.push(per.get(m.getTime()) || 0); }
    return { count, goal, streak, runN, weeks };
  }
  /** anello (traccia --fill, capo arrotondato) che si disegna da `from` a `to` (0..1) */
  function ring(from, to, bag) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('class', 'home-ring-svg'); svg.setAttribute('aria-hidden', 'true');
    const mk = cls => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', '50'); c.setAttribute('cy', '50'); c.setAttribute('r', '42'); c.setAttribute('class', cls); c.setAttribute('pathLength', '100'); return c; };
    const track = mk('home-ring-track'), bar = mk('home-ring-bar');
    bar.style.strokeDashoffset = String(100 - from * 100);
    if (to <= 0) bar.style.opacity = '0';
    svg.append(track, bar);
    if (from !== to && !REDUCED()) bag.tm.push(setTimeout(() => { bar.style.strokeDashoffset = String(100 - to * 100); }, 160));
    else bar.style.strokeDashoffset = String(100 - to * 100);
    return svg;
  }
  function buildStats(now, shown, bag) {
    const s = computeStats(now);
    // obiettivo settimanale: giorni previsti nel piano
    const frac = s.goal ? Math.min(1, s.count / s.goal) : (s.count ? 1 : 0);
    const reached = s.goal && s.count >= s.goal;
    const n1 = h('span', { class: 'num' }, '0');
    countUp(n1, shown.week || 0, s.count, 700, bag); shown.week = s.count;
    const t1 = h('section', { class: 'card home-tile home-tile-goal' + (reached ? ' reached' : ''), 'aria-label': s.goal ? `Obiettivo settimanale: ${s.count} di ${s.goal}` : `${s.count} allenamenti questa settimana` },
      h('div', { class: 'eyebrow' }, s.goal ? 'Obiettivo' : 'Settimana'),
      h('div', { class: 'home-goal' },
        h('div', { class: 'home-ring' }, ring(shown.weekP == null ? 0 : shown.weekP, frac, bag),
          h('span', { class: 'home-ring-c' }, reached ? h('span', { class: 'home-ring-ok' }, checkSvg(.9)) : null)),
        h('div', { class: 'home-goal-t' },
          h('div', { class: 'home-goal-v num' }, n1, s.goal ? h('span', { class: 'home-goal-of' }, ' di ' + s.goal) : null),
          h('div', { class: 'home-tile-s' }, !s.goal ? (s.count === 1 ? 'allenamento' : 'allenamenti') : reached ? 'Raggiunto' : 'ancora ' + (s.goal - s.count)))));
    shown.weekP = frac;
    // costanza: allenamenti fatti nelle settimane di fila + barre delle ultime 8 settimane
    const n2 = h('span', { class: 'num' }, '0');
    countUp(n2, shown.streak || 0, s.runN, 700, bag); shown.streak = s.runN;
    const max = Math.max(1, ...s.weeks);
    const t2 = h('section', { class: 'card home-tile home-tile-streak', 'aria-label': `Costanza: ${s.runN} allenamenti, ${plural(s.streak, 'settimana', 'settimane')} di fila` },
      h('div', { class: 'eyebrow' }, 'Costanza'),
      h('div', { class: 'home-streak-v num' }, n2, h('small', {}, s.runN === 1 ? 'allenamento' : 'allenamenti')),
      h('div', { class: 'home-tile-s' }, s.streak ? plural(s.streak, 'settimana', 'settimane') + ' di fila' : 'Inizia una serie di settimane'),
      h('div', { class: 'home-bars', 'aria-hidden': 'true' }, s.weeks.map((v, i) =>
        h('i', { class: (v ? 'on' : '') + (i === s.weeks.length - 1 ? ' now' : ''), style: `--h:${v ? Math.max(.22, v / max) : .12};--i:${i}` }))));
    return h('div', { class: 'grid-2 home-stats' }, t1, t2);
  }

  // ---------- liste ----------
  function sectHead(title, linkText, onLink) {
    return h('div', { class: 'section-head' },
      h('h2', { class: 'section-title' }, title),
      linkText ? h('button', { class: 'link', type: 'button', onClick: onLink }, linkText) : null);
  }
  function buildUpcoming(now) {
    const rows = [];
    for (let i = 1; i <= 14 && rows.length < 3; i++) {
      const d = new Date(now); d.setDate(d.getDate() + i);
      const e = Store.entryOn(d), r = e && routineById(e.routineId);
      if (!r) continue;
      rows.push(h('button', { class: 'list-item home-row', type: 'button', onClick: () => App.navigate('workout', { routineId: r.id }) },
        h('span', { class: 'li-icon' }, ic('calendar', 22)),
        h('span', { class: 'li-main' },
          h('span', { class: 'li-title' }, r.name),
          h('span', { class: 'li-sub num' }, cap(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'short' })) + (e.time ? ' · ' + e.time : '') + ' · ' + plural((r.exercises || []).length, 'esercizio', 'esercizi'))),
        h('span', { class: 'li-trailing' }, ic('chevron-right', 18))));
    }
    if (!rows.length) return null;
    return h('div', { class: 'home-sect' },
      sectHead('Prossimi allenamenti', 'Piano', () => App.navigate('plan')),
      h('div', { class: 'list' }, rows));
  }
  function buildLast() {
    const last = sessions().slice(0, 3);
    return h('div', { class: 'home-sect' },
      sectHead('Ultimi allenamenti', 'Vedi tutti', () => App.navigate('progress', { tab: 'history' })),
      h('div', { class: 'list' }, last.map(s => {
        const n = (s.entries || []).length, rel = GP() ? GP().relDate(s.date) : fmt.date(s.date);
        const go = () => GP() && GP().sessionSheet(s);
        return h('button', { class: 'list-item home-row', type: 'button', onClick: go },
          h('span', { class: 'li-icon' }, ic('dumbbell', 22)),
          h('span', { class: 'li-main' },
            h('span', { class: 'li-title home-row-t' }, s.name || 'Allenamento'),
            h('span', { class: 'li-sub num' }, `${rel} · ${fmt.dur(s.durationSec || 0)} · ${plural(n, 'esercizio', 'esercizi')}`)),
          h('span', { class: 'home-tr' }, volEl(sessVol(s), 'home-tr-v num'), deltaChip(s)));
      })));
  }

  // ---------- vista ----------
  App.registerView('home', {
    render(container) {
      let bag = { iv: [], tm: [], raf: 0 }, raf = 0;
      const shown = {};          // valori già mostrati: i ridisegni non rifanno count-up e anello da zero
      const stop = () => { bag.iv.forEach(clearInterval); bag.tm.forEach(clearTimeout); cancelAnimationFrame(bag.raf); bag = { iv: [], tm: [], raf: 0 }; };
      let drawn = false;
      function draw() {
        stop();
        const now = new Date();
        container.classList.toggle('home-still', drawn);   // i ridisegni successivi non rifanno gli ingressi
        drawn = true;
        container.innerHTML = '';
        container.append(buildHead(now));
        if (!sessions().length && !hasPlan() && !Store.state.active) {
          container.classList.add('home-empty');
          container.append(...buildWelcome());
          return;
        }
        container.classList.remove('home-empty');
        container.append(buildHero(now, bag), buildWeek(now), buildStats(now, shown, bag));
        const list = sessions().length ? buildLast() : buildUpcoming(now);
        if (list) container.append(list);
      }
      draw();
      const off = Store.on(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (container.isConnected) draw(); }); });
      return () => { off(); cancelAnimationFrame(raf); stop(); };
    }
  });
})();
