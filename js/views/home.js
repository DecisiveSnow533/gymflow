/* GymFlow — vista Home ("Oggi") v3 "live bento" (stile del sito): data + avatar, UNA hero con alone dell'accento,
   striscia della settimana con i giorni fatti, 2 mini-tile (anello obiettivo che si disegna, fiamma della costanza), ultimi allenamenti. */
(function () {
  const h = App.h, fmt = App.fmt;
  const DAY = 864e5;
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const GP = () => window.GFProgress || null;
  const ic = (n, s) => h('span', { class: 'icon', html: App.icon(n, s || 18) });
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
  function hasPlan() {
    return Store.hasAnyPlan();
  }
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
  const volTxt = kg => fmt.num(Store.toDisplay(kg), 0) + ' ' + Store.unit();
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
  function checkSvg(cls, delay) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'home-check ' + (cls || ''));
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M6.5 12.5l3.8 3.8 7.2-8.1'); p.setAttribute('pathLength', '1');
    if (delay) p.style.animationDelay = delay + 's';
    svg.append(p);
    return svg;
  }

  // ---------- header con avatar ----------
  function initials() {
    const n = (Store.state.settings.name || '').trim();
    if (!n) return null;
    const w = n.split(/\s+/);
    return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : n.slice(0, 2)).toUpperCase();
  }
  function buildHead(now) {
    const ini = initials();
    return h('div', { class: 'home-head' },
      h('div', { class: 'home-head-t' },
        h('h1', { class: 'home-greet' }, cap(fmt.date(now, { weekday: 'long', day: 'numeric', month: 'long' })))),
      h('button', { class: 'home-avatar', type: 'button', 'aria-label': 'Profilo e impostazioni', onClick: () => App.navigate('settings') },
        ini ? h('span', {}, ini) : ic('user', 22)));
  }

  // ---------- card hero: UNA sola azione ----------
  function cta(label, onClick, o) {
    o = o || {};
    return h('button', { class: 'home-cta' + (o.kind ? ' ' + o.kind : '') + (o.icon === 'play' ? ' play' : ''), type: 'button', onClick }, o.icon ? ic(o.icon, o.kind ? 18 : 20) : null, h('span', {}, label));
  }
  const chip = (icon, text) => h('span', { class: 'home-chip' }, ic(icon, 15), h('span', {}, text));

  /** lead = icona (nome) oppure elemento custom davanti all'etichetta */
  function heroShell(kind, lead, eyeText, title, chips, bgIcon) {
    return h('div', { class: 'home-hero ' + kind },
      h('span', { class: 'home-hero-glow', 'aria-hidden': 'true' }),
      h('span', { class: 'home-hero-bg', 'aria-hidden': 'true', html: App.icon(bgIcon || 'dumbbell', 150) }),
      h('div', { class: 'home-eyebrow' }, typeof lead === 'string' ? ic(lead, 15) : lead, h('span', {}, eyeText)),
      h('h2', { class: 'home-hero-title' }, title),
      chips && chips.length ? h('div', { class: 'home-meta' }, chips) : null);
  }
  /** nomi dei primi esercizi di una scheda, in pillole */
  function exChips(r) {
    const ex = r.exercises || [], names = ex.slice(0, 3).map(e => Store.exercise(e.exId).name), more = ex.length - names.length;
    if (!names.length) return null;
    return h('div', { class: 'home-ex' }, names.map(t => h('span', { class: 'home-ex-chip' }, t)), more > 0 ? h('span', { class: 'home-ex-chip more' }, '+' + more) : null);
  }
  /** riga "prossimo allenamento" dentro la hero (barra colore della scheda + play) */
  function nextRow(nx) {
    const r = nx.routine, n = (r.exercises || []).length;
    const el = h('button', { class: 'home-next', type: 'button', 'aria-label': `Inizia ${r.name}`, onClick: () => App.navigate('workout', { routineId: r.id }) },
      h('span', { class: 'home-next-bar', 'aria-hidden': 'true' }),
      h('span', { class: 'home-next-main' },
        h('span', { class: 'home-next-k' }, `${dayLabel(nx.date)} · ${timeOf(nx)}`),
        h('span', { class: 'home-next-t' }, r.name),
        h('span', { class: 'home-next-s' }, plural(n, 'esercizio', 'esercizi') + (n ? ` · ~${estMinutes(r)} min` : ''))),
      h('span', { class: 'home-next-go', 'aria-hidden': 'true' }, ic('play', 15)));
    if (r.color) el.style.setProperty('--rc', r.color);
    return el;
  }

  function buildHero(now, bag) {
    const st = Store.state;
    // 1) allenamento in corso
    if (st.active) {
      const a = st.active;
      const done = (a.entries || []).reduce((n, e) => n + e.sets.filter(x => x.done).length, 0);
      const tot = (a.entries || []).reduce((n, e) => n + e.sets.length, 0);
      const el = heroShell('live', h('span', { class: 'home-live-dot' }), 'In corso', a.name || 'Allenamento libero', [chip('dumbbell', `${done}/${tot} serie`)], 'timer');
      const tick = () => fmt.time((Date.now() - (a.startedAt || Date.now())) / 1000);
      const t = h('div', { class: 'home-hero-timer num' }, tick());
      bag.iv.push(setInterval(() => { t.textContent = tick(); }, 1000));
      el.insertBefore(t, el.querySelector('.home-meta'));
      if (tot) {
        const bar = h('i', { style: { transform: 'scaleX(0)' } });
        el.append(h('div', { class: 'home-live-prog', role: 'presentation' }, bar));
        bag.tm.push(setTimeout(() => { bar.style.transform = `scaleX(${Math.min(1, done / tot)})`; }, 80));
      }
      el.append(h('div', { class: 'home-hero-actions' }, cta('Riprendi', () => App.navigate('workout'), { icon: 'play' })));
      return el;
    }
    // 2) già allenato oggi
    const today = sessions().filter(s => sameDay(s.date, now));
    if (today.length) {
      const s = today[0], nx = nextWorkout(true), n = (s.entries || []).length;
      const el = heroShell('done', h('span', { class: 'home-tick' }, checkSvg('', .25)), 'Oggi · completato', s.name || 'Allenamento',
        [chip('clock', fmt.dur(s.durationSec || 0)), chip('dumbbell', plural(n, 'esercizio', 'esercizi'))], 'check');
      el.append(h('div', { class: 'home-load' },
        h('div', {}, h('div', { class: 'home-load-l' }, 'Carico totale'), volEl(sessVol(s), 'home-load-v num')),
        deltaChip(s)));
      if (nx) el.append(nextRow(nx));
      el.append(h('div', { class: 'home-hero-actions' },
        GP() ? cta('Vedi com\'è andata', () => GP().sessionSheet(s), { icon: 'chart' }) : null,
        cta('Allenamento libero', () => App.navigate('workout'), { kind: 'ghost' })));
      return el;
    }
    // 3) nessun piano (ma ci sono allenamenti passati)
    if (!hasPlan()) {
      const el = heroShell('blank', 'calendar', 'Oggi', 'Crea il tuo piano', null, 'calendar');
      el.append(h('p', { class: 'home-note first' }, 'Scegli gli esercizi e i giorni: al resto pensiamo noi.'));
      el.append(h('div', { class: 'home-hero-actions' },
        cta('Crea allenamento', () => App.navigate('plan'), { icon: 'plus' }),
        cta('Allenamento libero', () => App.navigate('workout'), { kind: 'ghost' })));
      return el;
    }
    // 4) allenamento previsto oggi
    const entry = Store.entryOn(now);   // eccezione di oggi oppure piano settimanale
    const r = entry && routineById(entry.routineId);
    if (r) {
      const n = (r.exercises || []).length;
      const el = heroShell('plan', 'clock', entry.time ? `Oggi · ${entry.time}` : 'Oggi', r.name,
        [chip('dumbbell', plural(n, 'esercizio', 'esercizi')), chip('timer', `~${estMinutes(r)} min`)]);
      if (r.color) el.style.setProperty('--rc', r.color);
      const ex = exChips(r); if (ex) el.append(ex);
      el.append(h('div', { class: 'home-hero-actions' }, cta('Inizia', () => App.navigate('workout', { routineId: r.id }), { icon: 'play' })));
      return el;
    }
    // 5) riposo
    const nx = nextWorkout(true);
    const el = heroShell('rest', 'moon', 'Oggi · riposo', 'Giorno di riposo', null, 'moon');
    if (nx) el.append(nextRow(nx));
    else el.append(h('p', { class: 'home-note first' }, 'Il recupero fa parte dell\'allenamento.'));
    el.append(h('div', { class: 'home-hero-actions' }, cta('Allenamento libero', () => App.navigate('workout'), { kind: 'glass', icon: 'plus' })));
    return el;
  }

  // ---------- senza dati: hero ancorata in alto ----------
  const sq = (n, cls) => h('span', { class: 'home-sq' + (cls ? ' ' + cls : '') }, ic(n, 20));
  function buildWelcome() {
    const row = (icon, t, s) => h('div', { class: 'home-lrow' },
      sq(icon),
      h('div', { class: 'home-row-main' }, h('div', { class: 'home-row-t' }, t), h('div', { class: 'home-row-s' }, s)));
    const hero = heroShell('blank', 'dumbbell', 'Benvenuto', 'Crea il tuo primo allenamento', null);
    hero.append(h('p', { class: 'home-note first' }, 'Scegli gli esercizi e i giorni: al resto pensiamo noi.'));
    hero.append(h('div', { class: 'home-hero-actions' },
      cta('Crea allenamento', () => App.navigate('plan'), { icon: 'plus' }),
      cta('Allenamento libero', () => App.navigate('workout'), { kind: 'ghost' })));
    return [
      hero,
      h('div', { class: 'home-sect' },
        sectHead('Cosa troverai qui'),
        h('div', { class: 'home-card home-rows' },
          row('calendar', 'La tua settimana', 'Giorni e orari dei tuoi allenamenti'),
          row('chart', 'I tuoi progressi', 'Carichi e andamento, sempre sotto controllo'),
          row('trophy', 'Record personali', 'Ogni miglioramento viene registrato')))
    ];
  }

  // ---------- settimana ----------
  function buildWeek(now) {
    const mon = Store.startOfWeek(now), sun = new Date(mon); sun.setDate(sun.getDate() + 6);
    const L = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
    const strip = h('div', { class: 'home-week' });
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let order = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon); d.setDate(d.getDate() + i);
      const key = Store.dayKey(d);
      const sess = sessions().filter(s => Store.dayKey(s.date) === key);
      const e = Store.entryOn(d);
      const planned = !!(e && routineById(e.routineId));
      const isToday = key === Store.dayKey(now);
      const cls = sess.length ? 'done' : planned ? (d < today0 ? 'missed' : 'plan') : '';
      const delay = sess.length ? .15 + (order++) * .12 : 0;
      const dd = h('span', { class: 'home-dd ' + cls, style: sess.length ? '--d:' + delay + 's' : null },
        sess.length ? checkSvg('', delay) : String(d.getDate()));
      strip.append(h('button', {
        class: 'home-day' + (isToday ? ' today' : '') + (sess.length ? ' has' : ''), type: 'button',
        'aria-label': cap(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'long' })) + (isToday ? ' (oggi)' : '') + (sess.length ? ', allenato' : planned ? ', previsto' : ''),
        onClick: () => { if (sess.length && GP()) GP().sessionSheet(sess[0]); }
      }, h('span', { class: 'home-day-l' }, L[i]), h('span', { class: 'home-dd-wrap' }, isToday && !sess.length ? h('span', { class: 'home-pulse', 'aria-hidden': 'true' }) : null, dd)));
    }
    return h('div', { class: 'home-card home-weekcard' },
      h('div', { class: 'home-wlabel' }, h('span', {}, 'Questa settimana'), h('span', { class: 'home-wlabel-r num' }, `${dm(mon)} – ${dm(sun)}`)),
      strip);
  }

  // ---------- 2 mini-tile ----------
  function weekHas(start) { return sessions().some(s => Store.startOfWeek(s.date).getTime() === start.getTime()); }
  function computeStats(now) {
    const mon = Store.startOfWeek(now);
    const count = sessions().filter(s => new Date(s.date) >= mon).length;
    let streak = 0, w = new Date(mon), runN = 0;
    if (!weekHas(w)) w.setDate(w.getDate() - 7);
    while (weekHas(w) && streak < 520) { streak++; const k = w.getTime(); runN += sessions().filter(x => Store.startOfWeek(x.date).getTime() === k).length; w.setDate(w.getDate() - 7); }
    let goal = 0; for (let i = 0; i < 7; i++) { const d = new Date(mon); d.setDate(d.getDate() + i); const e = Store.entryOn(d); if (e && routineById(e.routineId)) goal++; }
    // ultime 6 settimane (dalla più vecchia a questa): accese se c'è almeno un allenamento
    const weeks = [];
    for (let i = 5; i >= 0; i--) { const m = new Date(mon); m.setDate(m.getDate() - 7 * i); weeks.push(weekHas(m)); }
    return { count, goal, streak, runN, weeks };
  }
  /** anello stile Apple (traccia tenue, capo arrotondato) che si disegna da `from` a `to` (0..1) */
  function ring(from, to, bag) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('class', 'home-ring-svg'); svg.setAttribute('aria-hidden', 'true');
    const mk = cls => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', '50'); c.setAttribute('cy', '50'); c.setAttribute('r', '43'); c.setAttribute('class', cls); c.setAttribute('pathLength', '100'); return c; };
    const track = mk('home-ring-track'), bar = mk('home-ring-bar');
    bar.style.strokeDashoffset = String(100 - from * 100);
    if (to <= 0) bar.style.opacity = '0';
    svg.append(track, bar);
    if (from !== to && !REDUCED()) bag.tm.push(setTimeout(() => { bar.style.strokeDashoffset = String(100 - to * 100); }, 120));
    else bar.style.strokeDashoffset = String(100 - to * 100);
    return svg;
  }
  function buildStats(now, shown, bag) {
    const s = computeStats(now);
    // Questa settimana: anello dell'obiettivo (giorni previsti)
    const frac = s.goal ? Math.min(1, s.count / s.goal) : 0;
    const n1 = h('span', { class: 'home-tile-n num' }, '0');
    countUp(n1, shown.week || 0, s.count, 700, bag); shown.week = s.count;
    const reached = s.goal && s.count >= s.goal;
    const left = Math.max(0, s.goal - s.count);
    const t1 = h('div', { class: 'home-card home-tile home-tile-goal' + (reached ? ' reached' : '') },
      h('div', { class: 'home-tile-k' }, 'Questa settimana'),
      h('div', { class: 'home-tile-body' },
        h('div', { class: 'home-ring' }, ring(shown.weekP == null ? 0 : shown.weekP, frac, bag),
          h('span', { class: 'home-ring-c' }, n1, s.goal ? h('small', { class: 'num' }, 'di ' + s.goal) : null)),
        h('div', { class: 'home-tile-side' },
          h('div', { class: 'home-tile-big' }, !s.goal ? (s.count === 1 ? 'allenamento' : 'allenamenti') : reached ? 'Fatto!' : 'Ancora ' + left),
          h('div', { class: 'home-tile-s' }, !s.goal ? 'questa settimana' : reached ? 'Obiettivo raggiunto' : 'per l’obiettivo'))),
      s.goal ? h('div', { class: 'home-goal-pips', 'aria-hidden': 'true' }, Array.from({ length: s.goal }, (_, i) => h('i', { class: i < s.count ? 'on' : '', style: '--i:' + i }))) : null);
    shown.weekP = frac;
    // Costanza: conta gli ALLENAMENTI fatti nelle settimane di fila; più allenamenti = più rossa (giallo-arancio → rosso pieno a 30)
    const n2 = h('span', { class: 'home-tile-n num' }, '0');
    countUp(n2, shown.streak || 0, s.runN, 700, bag); shown.streak = s.runN;
    const t2 = h('div', { class: 'home-card home-tile home-tile-streak' + (s.runN > 0 ? ' heat' : '') },
      h('div', { class: 'home-tile-k' }, h('span', { class: 'home-flame' + (s.runN > 0 ? ' on' : '') }, ic('flame', 18)), h('span', {}, 'Costanza')),
      h('div', { class: 'home-tile-v num' }, n2, h('small', {}, s.runN === 1 ? 'allenamento' : 'allenamenti')),
      h('div', { class: 'home-tile-s' }, s.streak ? plural(s.streak, 'settimana', 'settimane') + ' di fila' : 'Nessuna settimana di fila'),
      h('div', { class: 'home-weeks', 'aria-hidden': 'true' }, s.weeks.map((on, i) => h('i', { class: on ? 'on' : '', style: '--i:' + i }))));
    if (s.runN > 0) {
      const t = Math.min(s.runN / 30, 1), hue = Math.round(40 - 40 * Math.pow(t, .8));
      t2.style.setProperty('--heat', `hsla(${hue}, 92%, 52%, ${(0.06 + 0.16 * t).toFixed(3)})`);
      t2.style.setProperty('--heat-edge', `hsla(${hue}, 92%, 52%, ${(0.10 + 0.22 * t).toFixed(3)})`);
    }
    return h('div', { class: 'home-stats' }, t1, t2);
  }

  // ---------- sezioni a elenco ----------
  function sectHead(title, linkText, onLink) {
    return h('div', { class: 'home-sect-head' },
      h('h3', { class: 'home-sect-title' }, title),
      linkText ? h('button', { class: 'home-link', type: 'button', onClick: onLink }, linkText) : null);
  }
  const tone = r => r && r.color ? '--tone:' + r.color : null;

  function buildUpcoming(now) {
    const rows = [];
    for (let i = 1; i <= 14 && rows.length < 3; i++) {
      const d = new Date(now); d.setDate(d.getDate() + i);
      const e = Store.entryOn(d), r = e && routineById(e.routineId);
      if (!r) continue;
      rows.push(h('button', { class: 'home-lrow', type: 'button', onClick: () => App.navigate('workout', { routineId: r.id }) },
        h('span', { class: 'home-sq', style: tone(r) }, ic('dumbbell', 20)),
        h('span', { class: 'home-row-main' },
          h('span', { class: 'home-row-t' }, r.name),
          h('span', { class: 'home-row-s' }, cap(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'short' })) + (e.time ? ' · ' + e.time : '') + ' · ' + plural((r.exercises || []).length, 'esercizio', 'esercizi'))),
        h('span', { class: 'home-chev' }, ic('chevron-right', 18))));
    }
    if (!rows.length) return h('div', { class: 'home-none' });
    return h('div', { class: 'home-sect' },
      sectHead('Prossimi allenamenti', 'Piano', () => App.navigate('plan')),
      h('div', { class: 'home-card home-rows' }, rows));
  }

  function buildLast() {
    const last = sessions().slice(0, 3);
    return h('div', { class: 'home-sect' },
      sectHead('Ultimi allenamenti', 'Vedi tutti', () => App.navigate('progress', { tab: 'history' })),
      h('div', { class: 'home-card home-rows' }, last.map(s => {
        const n = (s.entries || []).length, rel = GP() ? GP().relDate(s.date) : fmt.date(s.date);
        const row = h('div', { class: 'home-lrow', role: 'button', tabindex: '0' },
          h('span', { class: 'home-sq', style: tone(s.routineId && routineById(s.routineId)) }, ic('dumbbell', 20)),
          h('span', { class: 'home-row-main' },
            h('span', { class: 'home-row-t' }, s.name || 'Allenamento'),
            h('span', { class: 'home-row-s' }, `${rel} · ${fmt.dur(s.durationSec || 0)} · ${n} ${n === 1 ? 'esercizio' : 'esercizi'}`)),
          h('span', { class: 'home-tr' }, volEl(sessVol(s), 'home-tr-v num'), deltaChip(s)));
        const go = () => GP() && GP().sessionSheet(s);
        row.addEventListener('click', go);
        row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
        return row;
      })));
  }

  // ---------- vista ----------
  App.registerView('home', {
    render(container) {
      let bag = { iv: [], tm: [], raf: 0 }, raf = 0;
      const shown = {};          // valori già mostrati: i redraw non rifanno il count-up (né l'anello) da zero
      const stop = () => { bag.iv.forEach(clearInterval); bag.tm.forEach(clearTimeout); cancelAnimationFrame(bag.raf); bag = { iv: [], tm: [], raf: 0 }; };
      let drawn = false;
      function draw() {
        stop();
        const now = new Date();
        container.classList.toggle('home-still', drawn);   // i ridisegni successivi non rifanno l'ingresso a cascata
        drawn = true;
        container.innerHTML = '';
        container.append(buildHead(now));
        if (!sessions().length && !hasPlan() && !Store.state.active) {
          container.append(...buildWelcome());
          return;
        }
        container.append(buildHero(now, bag));
        container.append(buildWeek(now));
        container.append(buildStats(now, shown, bag));
        container.append(sessions().length ? buildLast() : buildUpcoming(now));
      }
      draw();
      const off = Store.on(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (container.isConnected) draw(); }); });
      return () => { off(); cancelAnimationFrame(raf); stop(); };
    }
  });
})();
