/* GymFlow — vista "Oggi" · STILE v8 "LIQUID" (5.0).
   Composizione: testata (.page-head: data piccola + saluto + avatar di vetro) · UNA Spotlight (.spot) col momento di oggi
   (in corso / fatto / previsto / riposo / senza piano / benvenuto) · settimana stile Fitness · bento di .tile
   (anello obiettivo col gradiente del marchio, costanza, volume) · "Ultimi allenamenti" in .list.
   Logica invariata rispetto alla 4.0: cambiano markup, gerarchia, copy e css (css/home.css).
   v5.1: icona della scheda (App.routineIcon) al posto del pallino colore; archi di luce statici; meno elementi animati insieme. */
(function () {
  const h = App.h, fmt = App.fmt;
  const DAY = 864e5;
  const NS = 'http://www.w3.org/2000/svg';
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const GP = () => window.GFProgress || null;
  const ic = (n, s) => h('span', { class: 'home-ic', 'aria-hidden': 'true', html: App.icon(n, s || 18) });
  const REDUCED = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** icona della scheda (v5.1, al posto del colore): cerchio con l'SVG di App.routineIcon */
  const rIcon = (r, size) => App.routineIcon ? App.routineIcon(r, size) : App.icon('dumbbell', size);

  // ---------- helpers ----------
  const sessions = () => Store.state.sessions || [];
  const routineById = id => (Store.state.routines || []).find(r => r.id === id);
  const sameDay = (a, b) => Store.dayKey(a) === Store.dayKey(b);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const hasPlan = () => Store.hasAnyPlan();
  const sessVol = s => s.volume != null ? s.volume : Store.sessionVolume(s);

  function dayLabel(d) {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const d0 = new Date(d); d0.setHours(0, 0, 0, 0);
    const diff = Math.round((d0 - t0) / DAY);
    return diff === 0 ? 'Oggi' : diff === 1 ? 'Domani' : cap(fmt.date(d, { weekday: 'long' }));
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
  /** allenamento precedente della stessa scheda (sessions è ordinato dal più recente) */
  function prevSame(s) {
    const all = sessions();
    for (let j = all.indexOf(s) + 1; j > 0 && j < all.length; j++) {
      const p = all[j];
      if (s.routineId ? p.routineId === s.routineId : (!p.routineId && p.name === s.name)) return p;
    }
    return null;
  }
  /** variazione % del carico rispetto all'allenamento precedente della stessa scheda (null se non confrontabile) */
  function deltaPct(s) {
    const p = prevSame(s); if (!p) return null;
    const v = sessVol(s), q = sessVol(p); if (!v || !q) return null;
    return Math.round((v - q) / q * 100);
  }
  /** chip .delta (verde/rosso solo qui) */
  function deltaChip(pct, title) {
    if (pct == null) return null;
    return h('span', { class: 'delta ' + (pct > 0 ? 'up' : pct < 0 ? 'down' : ''), title: title || 'rispetto all\'allenamento precedente' },
      pct ? ic(pct > 0 ? 'arrow-up' : 'arrow-down', 12) : null, (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct) + '%');
  }
  /** spunta che si disegna */
  function checkSvg(delay) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'home-check');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M6.5 12.5l3.8 3.8 7.2-8.1'); p.setAttribute('pathLength', '1');
    if (delay) p.style.animationDelay = delay + 's';
    svg.append(p);
    return svg;
  }
  /** numero che sale (App.countUp) partendo dal valore già mostrato: i ridisegni non ripartono da zero */
  function counter(to, from, o) {
    const el = h('span', { class: 'num' });
    const f = (o && o.format) || (v => fmt.num(v, 0));
    if (from === to || !App.countUp) el.textContent = f(to);
    else App.countUp(el, to, Object.assign({ from: from || 0, dur: 1000 }, o || {}));
    return el;
  }

  /** anello SVG (pathLength 100) che si disegna da `from` a `to` (0..1); l'anello obiettivo ha il gradiente del marchio */
  function ring(cls, from, to, bag, stroke) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('class', cls); svg.setAttribute('aria-hidden', 'true');
    const r = 50 - stroke / 2;
    const mk = c => { const e = document.createElementNS(NS, 'circle'); e.setAttribute('cx', '50'); e.setAttribute('cy', '50'); e.setAttribute('r', String(r)); e.setAttribute('pathLength', '100'); e.setAttribute('class', c); e.setAttribute('stroke-width', String(stroke)); return e; };
    let defs = null;
    if (cls.includes('home-goal-ring')) {
      // gradiente del marchio: da --accent a --accent-2 (colori dai token via css)
      defs = document.createElementNS(NS, 'defs');
      const g = document.createElementNS(NS, 'linearGradient');
      g.setAttribute('id', 'home-ring-grad'); g.setAttribute('x1', '0'); g.setAttribute('y1', '0'); g.setAttribute('x2', '1'); g.setAttribute('y2', '1');
      const s1 = document.createElementNS(NS, 'stop'); s1.setAttribute('offset', '0'); s1.setAttribute('class', 'home-g1');
      const s2 = document.createElementNS(NS, 'stop'); s2.setAttribute('offset', '1'); s2.setAttribute('class', 'home-g2');
      g.append(s1, s2); defs.append(g);
    }
    const track = mk('home-ring-track'), bar = mk('home-ring-bar');
    const off = v => String(100 - Math.max(0, Math.min(1, v)) * 100);
    if (defs) svg.append(defs);
    svg.append(track, bar);
    if (from !== to && !REDUCED()) {
      // il tratto si disegna (transition in css); a 0 il capo tondo lascerebbe un puntino: si nasconde a fine corsa
      bar.style.strokeDashoffset = off(from); bar.style.opacity = from > 0 ? '1' : '0';
      bag.tm.push(setTimeout(() => { bar.style.strokeDashoffset = off(to); if (to > 0) bar.style.opacity = '1'; }, 180));
      if (to <= 0) bag.tm.push(setTimeout(() => { bar.style.opacity = '0'; }, 1400));
    } else { bar.style.strokeDashoffset = off(to); bar.style.opacity = to > 0 ? '1' : '0'; }
    return svg;
  }

  // ---------- testata: data + saluto + avatar ----------
  function buildHead(now) {
    const n = (Store.state.settings.name || '').trim();
    const first = n.split(/\s+/)[0];
    return h('header', { class: 'page-head home-head' },
      h('div', { class: 'page-head-text' },
        h('span', { class: 'eyebrow-date' }, fmt.date(now, { weekday: 'long', day: 'numeric', month: 'long' })),
        h('h1', { class: 'large-title' }, first ? `Ciao, ${first}` : 'Oggi')),
      h('button', { class: 'icon-btn home-avatar' + (n ? ' has-name' : ''), type: 'button', 'aria-label': 'Profilo e impostazioni', onClick: () => App.navigate('settings') },
        n ? h('span', { class: 'home-avatar-t', 'aria-hidden': 'true' }, n.charAt(0).toUpperCase()) : ic('user', 20)));
  }

  // ---------- Spotlight: il momento di oggi ----------
  function btn(label, onClick, kind, icon) {
    return h('button', { class: 'btn ' + kind + ' home-btn', type: 'button', onClick }, icon ? ic(icon, 18) : null, h('span', {}, label));
  }
  const chip = (icon, text) => h('span', { class: 'spot-chip' }, icon ? ic(icon, 14) : null, h('span', {}, text));
  const actions = (...b) => h('div', { class: 'home-actions' }, b.filter(Boolean));
  /** decorazione: archi concentrici di luce in alto a destra (statici: niente disegno animato, v5.1) */
  function spotArt() {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 200 200'); svg.setAttribute('class', 'home-spot-art'); svg.setAttribute('aria-hidden', 'true');
    [88, 66, 44].forEach((r, i) => {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', '100'); c.setAttribute('cy', '100'); c.setAttribute('r', String(r)); c.setAttribute('pathLength', '100');
      c.style.setProperty('--i', i);
      svg.append(c);
    });
    return svg;
  }
  /** routine (facoltativa): la sua icona in un cerchio bianco semitrasparente, al centro degli archi di luce */
  function spotShell(kind, eyebrow, title, sub, routine) {
    return h('section', { class: 'spot home-spot home-spot-' + kind + (routine ? ' has-ri' : ''), 'aria-label': typeof title === 'string' ? title : null },
      spotArt(),
      routine ? h('span', { class: 'home-spot-ri', 'aria-hidden': 'true', html: rIcon(routine, 20) }) : null,
      h('div', { class: 'spot-eyebrow home-spot-eyebrow' }, eyebrow),
      h('h2', { class: 'spot-title home-spot-title' }, title),
      sub ? h('p', { class: 'spot-sub home-spot-sub' }, sub) : null);
  }
  /** anteprima leggera dei primi esercizi: icona attrezzo · nome · serie × ripetizioni */
  function preview(r) {
    const ex = r.exercises || []; if (!ex.length) return null;
    const shown = ex.slice(0, 3), more = ex.length - shown.length;
    const dose = e => {
      const n = e.sets || 3;
      const t = e.timed != null ? e.timed : (Store.isTimed ? Store.isTimed(e.exId) : false);
      if (t) { const s = e.secs || 30; return `${n} × ${s >= 60 ? Math.round(s / 60) + ' min' : s + ' s'}`; }
      return e.reps ? `${n} × ${e.reps}` : plural(n, 'serie', 'serie');
    };
    return h('ul', { class: 'home-pv' },
      shown.map((e, i) => {
        const x = Store.exercise(e.exId) || {};
        return h('li', { style: '--i:' + i },
          h('span', { class: 'home-pv-ic', 'aria-hidden': 'true', html: App.exIcon ? App.exIcon(x, 16) : App.icon('dumbbell', 16) }),
          h('span', { class: 'home-pv-n' }, x.name || 'Esercizio'),
          h('span', { class: 'home-pv-d num' }, dose(e)));
      }),
      more > 0 ? h('li', { class: 'home-pv-more', style: '--i:3' }, `e altri ${more}`) : null);
  }
  /** riquadro "prossimo allenamento" dentro la Spotlight: fondo bianco semitrasparente (niente backdrop-filter) e icona della scheda */
  function nextPanel(nx) {
    const r = nx.routine, n = (r.exercises || []).length;
    return h('button', { class: 'home-next', type: 'button', 'aria-label': `Prossimo: ${r.name}, ${dayLabel(nx.date)} alle ${timeOf(nx)}. Inizia`, onClick: () => App.navigate('workout', { routineId: r.id }) },
      h('span', { class: 'home-next-ri', 'aria-hidden': 'true', html: rIcon(r, 18) }),
      h('span', { class: 'home-next-main' },
        h('span', { class: 'home-next-k num' }, `Prossimo · ${dayLabel(nx.date)} ${timeOf(nx)}`),
        h('span', { class: 'home-next-t' }, r.name),
        h('span', { class: 'home-next-s num' }, plural(n, 'esercizio', 'esercizi') + (n ? ` · ~${estMinutes(r)} min` : ''))),
      h('span', { class: 'home-next-go' }, ic('chevron-right', 18)));
  }

  function buildSpot(now, bag, shown) {
    const st = Store.state;
    // 1) allenamento in corso → Riprendi, col tempo che scorre
    if (st.active) {
      const a = st.active;
      const done = (a.entries || []).reduce((n, e) => n + e.sets.filter(x => x.done).length, 0);
      const tot = (a.entries || []).reduce((n, e) => n + e.sets.length, 0);
      const el = spotShell('live', [h('span', { class: 'home-live-dot', 'aria-hidden': 'true' }), h('span', {}, 'In corso')], a.name || 'Allenamento libero', null, a.routineId && routineById(a.routineId));
      const tick = () => fmt.time((Date.now() - (a.startedAt || Date.now())) / 1000);
      const t = h('div', { class: 'big-num home-timer', role: 'timer', 'aria-label': 'Tempo trascorso' }, tick());
      bag.iv.push(setInterval(() => { t.textContent = tick(); }, 1000));
      const frac = tot ? done / tot : 0;
      const rg = h('div', { class: 'home-live-ring', role: 'progressbar', 'aria-label': 'Serie completate', 'aria-valuemin': '0', 'aria-valuemax': String(tot), 'aria-valuenow': String(done) },
        ring('home-ring-svg home-spot-ring', shown.liveP == null ? 0 : shown.liveP, frac, bag, 10),
        h('span', { class: 'home-live-ring-c num' }, h('b', {}, String(done)), h('span', {}, '/' + tot)));
      shown.liveP = frac;
      el.append(
        h('div', { class: 'home-live-row' },
          h('div', { class: 'home-live-l' }, t, h('p', { class: 'spot-sub num' }, tot ? `${done} di ${plural(tot, 'serie', 'serie')} fatte` : 'Nessuna serie ancora')),
          tot ? rg : null),
        actions(btn('Riprendi', () => App.navigate('workout'), 'on-spot block lg', 'play')));
      return el;
    }
    // 2) già allenato oggi → com'è andata + prossimo
    const today = sessions().filter(s => sameDay(s.date, now));
    if (today.length) {
      const s = today[0], nx = nextWorkout(true), n = (s.entries || []).length, pr = (s.prs || []).length;
      const el = spotShell('done', [h('span', { class: 'home-done-ic' }, checkSvg(.35)), h('span', {}, 'Fatto oggi')], s.name || 'Allenamento', null, s.routineId && routineById(s.routineId));
      const pct = deltaPct(s);
      const vol = Store.toDisplay(sessVol(s));
      el.append(
        h('div', { class: 'spot-chips' },
          chip('clock', fmt.dur(s.durationSec || 0)),
          chip('dumbbell', plural(n, 'esercizio', 'esercizi')),
          pr ? chip('trophy', plural(pr, 'record', 'record')) : null),
        h('div', { class: 'home-load' },
          h('span', { class: 'home-load-k' }, 'Carico totale'),
          h('div', { class: 'home-load-row' },
            h('span', { class: 'big-num home-load-v' }, counter(vol, shown.todayVol), h('small', {}, Store.unit())),
            pct != null ? h('span', { class: 'spot-chip home-load-d', title: 'rispetto all\'allenamento precedente' },
              pct ? ic(pct > 0 ? 'trending-up' : 'trending-down', 14) : null, h('span', { class: 'num' }, (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct) + '%')) : null)));
      shown.todayVol = vol;
      if (nx) el.append(nextPanel(nx));
      el.append(actions(
        GP() ? btn('Com\'è andata', () => GP().sessionSheet(s), 'on-spot block', 'chart') : null,
        btn('Allenamento libero', () => App.navigate('workout'), 'spot-ghost block', 'plus')));
      return el;
    }
    // 3) nessun piano (ma ci sono allenamenti passati)
    if (!hasPlan()) {
      const el = spotShell('blank', [ic('calendar', 15), h('span', {}, 'Il tuo piano')], 'Dai un ritmo alla settimana',
        'Scegli gli esercizi e i giorni: ti ricordiamo noi quando allenarti.');
      el.append(actions(
        btn('Crea il piano', () => App.navigate('plan'), 'on-spot block', 'plus'),
        btn('Allenamento libero', () => App.navigate('workout'), 'spot-ghost block', 'play')));
      return el;
    }
    // 4) allenamento previsto oggi → Inizia
    const entry = Store.entryOn(now);   // eccezione di oggi oppure piano settimanale
    const r = entry && routineById(entry.routineId);
    if (r) {
      const n = (r.exercises || []).length;
      const el = spotShell('plan', [ic('calendar-check', 15), h('span', {}, 'Allenamento di oggi')], r.name, null, r);
      el.append(h('div', { class: 'spot-chips' },
        chip('dumbbell', plural(n, 'esercizio', 'esercizi')),
        n ? chip('clock', `~${estMinutes(r)} min`) : null,
        entry.time ? chip('bell', entry.time) : null));
      const pv = preview(r); if (pv) el.append(pv);
      el.append(actions(btn('Inizia', () => App.navigate('workout', { routineId: r.id }), 'on-spot block lg', 'play')));
      return el;
    }
    // 5) riposo → prossimo + avvio libero
    const nx = nextWorkout(true);
    const el = spotShell('rest', [ic('moon', 15), h('span', {}, 'Giorno di riposo')], 'Oggi si recupera',
      'Anche il riposo fa crescere i muscoli. Se ti va, muoviti libero.');
    if (nx) el.append(nextPanel(nx));
    el.append(actions(btn('Allenamento libero', () => App.navigate('workout'), 'on-spot block', 'plus')));
    return el;
  }

  // ---------- senza dati: Spotlight di benvenuto + 2 suggerimenti ----------
  function buildWelcome(rv) {
    const spot = spotShell('blank', [ic('sparkles', 15), h('span', {}, 'Benvenuto')], 'Crea la tua prima scheda',
      'Scegli esercizi e giorni: GymFlow ti ricorda quando allenarti e tiene il conto dei progressi.');
    spot.append(actions(btn('Crea la scheda', () => App.navigate('plan'), 'on-spot block lg', 'plus')));
    const row = (icon, t, s, go, i) => h('button', { class: 'list-item home-row', type: 'button', style: '--i:' + i, onClick: go },
      h('span', { class: 'li-icon accent' }, ic(icon, 18)),
      h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, t), h('span', { class: 'li-sub' }, s)),
      h('span', { class: 'li-chev' }, ic('chevron-right', 18)));
    return [
      spot,
      h('div', { class: 'home-sect' },
        h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, 'Per iniziare')),
        h('div', { class: 'list' + rv },
          row('calendar', 'Prepara la settimana', 'Giorni, orari e promemoria', () => App.navigate('plan'), 0),
          row('play', 'Allenamento libero', 'Registra subito serie e carichi', () => App.navigate('workout'), 1),
          row('user', 'Il tuo profilo', 'Nome, tema, unità e recupero', () => App.navigate('settings'), 2)))
    ];
  }

  // ---------- settimana (stile Fitness) ----------
  function buildWeek(now) {
    const mon = Store.startOfWeek(now);
    const L = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
    const strip = h('div', { class: 'home-week', role: 'list' });
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon); d.setDate(d.getDate() + i);
      const key = Store.dayKey(d);
      const sess = sessions().filter(s => Store.dayKey(s.date) === key);
      const e = Store.entryOn(d);
      const planned = !!(e && routineById(e.routineId));
      const isToday = key === Store.dayKey(now);
      const past = d < today0;
      const state = sess.length ? 'done' : planned ? (past ? 'missed' : 'plan') : (past ? 'rest past' : 'rest');
      const label = cap(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'long' })) + (isToday ? ', oggi' : '') +
        (sess.length ? ', allenato' : planned ? (past ? ', saltato' : ', in programma') : ', riposo');
      strip.append(h('button', {
        class: 'home-day' + (isToday ? ' today' : '') + (sess.length ? ' has' : ''), type: 'button', role: 'listitem', style: '--i:' + i,
        'aria-label': label, tabindex: sess.length ? null : '-1',
        onClick: () => { if (sess.length && GP()) GP().sessionSheet(sess[0]); }
      },
        h('span', { class: 'home-day-l', 'aria-hidden': 'true' }, L[i]),
        h('span', { class: 'home-dd ' + state, 'aria-hidden': 'true' }, sess.length ? checkSvg() : h('span', { class: 'num' }, String(d.getDate())))));
    }
    return h('section', { class: 'card home-weekcard', 'aria-label': 'Questa settimana' },
      h('div', { class: 'home-card-head' },
        h('span', { class: 'home-card-t' }, 'Questa settimana'),
        h('span', { class: 'home-legend', 'aria-hidden': 'true' },
          h('span', {}, h('i', { class: 'home-lg done' }), 'Fatto'),
          hasPlan() ? h('span', {}, h('i', { class: 'home-lg plan' }), 'In programma') : null)),
      strip);
  }

  // ---------- bento: obiettivo · costanza · volume ----------
  const weekKey = d => Store.startOfWeek(d).getTime();
  function computeStats(now) {
    const mon = Store.startOfWeek(now), all = sessions();
    const per = new Map(); all.forEach(s => { const k = weekKey(s.date); per.set(k, (per.get(k) || 0) + 1); });
    const thisW = all.filter(s => new Date(s.date) >= mon);
    const count = thisW.length;
    let streak = 0, runN = 0; const w = new Date(mon);
    if (!per.get(w.getTime())) w.setDate(w.getDate() - 7);
    while (per.get(w.getTime()) && streak < 520) { streak++; runN += per.get(w.getTime()); w.setDate(w.getDate() - 7); }
    let goal = 0; for (let i = 0; i < 7; i++) { const d = new Date(mon); d.setDate(d.getDate() + i); const e = Store.entryOn(d); if (e && routineById(e.routineId)) goal++; }
    // volume di questa settimana e della scorsa fino allo stesso momento (confronto onesto a metà settimana)
    const vol = thisW.reduce((t, s) => t + (sessVol(s) || 0), 0);
    const prevMon = new Date(mon); prevMon.setDate(prevMon.getDate() - 7);
    const lim = new Date(now.getTime() - 7 * DAY);
    const prevW = all.filter(s => { const d = new Date(s.date); return d >= prevMon && d < mon; });
    const prevVol = prevW.filter(s => new Date(s.date) <= lim).reduce((t, s) => t + (sessVol(s) || 0), 0);
    const prevTot = prevW.reduce((t, s) => t + (sessVol(s) || 0), 0);
    return { count, goal, streak, runN, vol, prevVol, prevTot };
  }
  function buildStats(now, shown, bag, rv) {
    const s = computeStats(now);
    // obiettivo settimanale = giorni in programma nel piano
    const frac = s.goal ? Math.min(1, s.count / s.goal) : (s.count ? 1 : 0);
    const reached = s.goal && s.count >= s.goal;
    const goalTile = h('button', {
      class: 'tile tap home-tile home-goal' + (reached ? ' reached' : '') + rv, type: 'button', style: '--i:0',
      'aria-label': s.goal ? `Obiettivo della settimana: ${s.count} di ${s.goal} allenamenti. Apri il piano` : `${s.count} allenamenti questa settimana. Apri il piano`,
      onClick: () => App.navigate('plan')
    },
      h('span', { class: 'tile-label' }, ic('target', 16), s.goal ? 'Obiettivo' : 'Settimana'),
      h('div', { class: 'home-goal-ring-w' },
        ring('home-ring-svg home-goal-ring', shown.weekP == null ? 0 : shown.weekP, frac, bag, 11),
        h('div', { class: 'home-goal-c' },
          reached ? h('span', { class: 'home-goal-ok' }, checkSvg(1.1)) : null,
          h('span', { class: 'home-goal-v' }, counter(s.count, shown.week), s.goal ? h('small', {}, '/' + s.goal) : null))),
      h('span', { class: 'tile-sub home-goal-sub' }, !s.goal ? (s.count === 1 ? 'allenamento' : 'allenamenti') : reached ? 'Obiettivo raggiunto' : 'Ne mancano ' + (s.goal - s.count)));
    shown.week = s.count; shown.weekP = frac;

    // costanza: settimane di fila con almeno un allenamento
    const TICKS = 8;
    // fiamma piena come nel sito (forma di Lucide "flame", licenza ISC)
    const FLAME = '<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>';
    const streakTile = h('button', {
      class: 'tile tap home-tile home-streak' + rv, type: 'button', style: '--i:1',
      'aria-label': `Costanza: ${plural(s.streak, 'settimana', 'settimane')} di fila, ${plural(s.runN, 'allenamento', 'allenamenti')}. Apri i progressi`,
      onClick: () => App.navigate('progress')
    },
      // come il widget del sito: fiamma in un quadratino del colore scelto, numero grande, tacche delle settimane di fila
      h('span', { class: 'home-streak-top' },
        h('span', { class: 'home-flame', 'aria-hidden': 'true' }, h('span', { class: 'home-flame-glow' }), h('span', { class: 'home-ic', html: FLAME })),
        h('span', { class: 'home-streak-v' }, counter(s.streak, shown.streak),
          h('small', {}, s.streak ? (s.streak === 1 ? 'settimana di fila' : 'settimane di fila') : 'Allenati per iniziare'))),
      h('span', { class: 'home-ticks', 'aria-hidden': 'true' }, Array.from({ length: TICKS }, (_, i) => {
        const lit = i >= TICKS - Math.min(s.streak, TICKS);
        return h('i', { class: lit ? 'on' + (shown.streak == null && s.streak ? ' pop' : '') : '', style: lit ? { '--d': String(i - (TICKS - Math.min(s.streak, TICKS))) } : null });
      })));
    shown.streak = s.streak;

    // volume della settimana, con la variazione rispetto alla scorsa allo stesso punto
    const vol = Store.toDisplay(s.vol), pct = s.prevVol && s.vol ? Math.round((s.vol - s.prevVol) / s.prevVol * 100) : null;
    const volTile = h('button', {
      class: 'tile tap home-tile home-vol' + rv, type: 'button', style: '--i:2',
      'aria-label': `Volume della settimana: ${fmt.num(vol, 0)} ${Store.unit()}. Apri i progressi`,
      onClick: () => App.navigate('progress')
    },
      h('span', { class: 'tile-label' }, ic('activity', 16), 'Volume'),
      h('span', { class: 'tile-value' }, counter(vol, shown.vol), h('small', {}, Store.unit())),
      h('span', { class: 'tile-sub home-vol-sub' }, pct != null ? [deltaChip(pct, 'rispetto alla settimana scorsa allo stesso punto'), h('span', {}, 'vs scorsa')]
        : s.vol ? 'questa settimana' : s.prevTot ? `Scorsa: ${fmt.num(Store.toDisplay(s.prevTot), 0)} ${Store.unit()}` : 'Nessun carico ancora'));
    shown.vol = vol;

    return h('section', { class: 'home-bento', 'aria-label': 'Riepilogo della settimana' }, goalTile, streakTile, volTile);
  }

  // ---------- liste ----------
  function sectHead(title, linkText, onLink, rv) {
    return h('div', { class: 'section-head' + rv },
      h('h2', { class: 'section-title' }, title),
      linkText ? h('button', { class: 'link', type: 'button', onClick: onLink }, linkText, ic('chevron-right', 16)) : null);
  }
  function buildUpcoming(now, rv) {
    const rows = [];
    for (let i = 1; i <= 14 && rows.length < 3; i++) {
      const d = new Date(now); d.setDate(d.getDate() + i);
      const e = Store.entryOn(d), r = e && routineById(e.routineId);
      if (!r) continue;
      rows.push(h('button', { class: 'list-item home-row', type: 'button', style: '--i:' + rows.length, onClick: () => App.navigate('workout', { routineId: r.id }) },
        h('span', { class: 'li-icon soft home-ri', 'aria-hidden': 'true', html: rIcon(r, 18) }),
        h('span', { class: 'li-main' },
          h('span', { class: 'li-title home-row-t' }, h('span', {}, r.name)),
          h('span', { class: 'li-sub num' }, cap(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'short' })) + (e.time ? ' · ' + e.time : '') + ' · ' + plural((r.exercises || []).length, 'esercizio', 'esercizi'))),
        h('span', { class: 'li-chev' }, ic('chevron-right', 18))));
    }
    if (!rows.length) return null;
    return h('div', { class: 'home-sect' },
      sectHead('Prossimi allenamenti', 'Piano', () => App.navigate('plan'), rv),
      h('div', { class: 'list' + rv }, rows));
  }
  function buildLast(rv) {
    const last = sessions().slice(0, 3);
    return h('div', { class: 'home-sect' },
      sectHead('Ultimi allenamenti', 'Vedi tutti', () => App.navigate('progress', { tab: 'history' }), rv),
      h('div', { class: 'list' + rv }, last.map((s, i) => {
        const n = (s.entries || []).length, rel = GP() ? GP().relDate(s.date) : fmt.date(s.date);
        const r = s.routineId && routineById(s.routineId);
        const go = () => GP() && GP().sessionSheet(s);
        return h('button', { class: 'list-item home-row', type: 'button', style: '--i:' + i, onClick: go },
          h('span', { class: 'li-icon home-ri', 'aria-hidden': 'true', html: r ? rIcon(r, 18) : App.icon('dumbbell', 18) }),
          h('span', { class: 'li-main' },
            h('span', { class: 'li-title home-row-t' }, h('span', {}, s.name || 'Allenamento')),
            h('span', { class: 'li-sub num' }, `${cap(rel)} · ${fmt.dur(s.durationSec || 0)} · ${plural(n, 'esercizio', 'esercizi')}`)),
          h('span', { class: 'home-tr' },
            h('span', { class: 'home-tr-v num' }, fmt.num(Store.toDisplay(sessVol(s)), 0), h('small', {}, ' ' + Store.unit())),
            deltaChip(deltaPct(s))));
      })));
  }

  // ---------- vista ----------
  App.registerView('home', {
    render(container) {
      let bag = { iv: [], tm: [] }, raf = 0;
      const shown = {};          // valori già mostrati: i ridisegni non rifanno count-up e anelli da zero
      const stop = () => { bag.iv.forEach(clearInterval); bag.tm.forEach(clearTimeout); bag = { iv: [], tm: [] }; };
      let drawn = false;
      function draw() {
        stop();
        const now = new Date();
        const rv = drawn ? '' : ' rv';                      // la rivelazione allo scorrimento solo al primo disegno
        container.classList.toggle('home-still', drawn);   // i ridisegni (salvataggi) non rifanno gli ingressi
        drawn = true;
        container.innerHTML = '';
        container.append(buildHead(now));
        if (!sessions().length && !hasPlan() && !Store.state.active) {
          container.classList.add('home-empty');
          container.append(...buildWelcome(rv));
          return;
        }
        container.classList.remove('home-empty');
        container.append(buildSpot(now, bag, shown), buildWeek(now), buildStats(now, shown, bag, rv));
        const list = sessions().length ? buildLast(rv) : buildUpcoming(now, rv);
        if (list) container.append(list);
      }
      draw();
      const off = Store.on(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (container.isConnected) draw(); }); });
      return () => { off(); cancelAnimationFrame(raf); stop(); };
    }
  });
})();
