/* GymFlow — vista Home ("Oggi") v6: data + profilo, hero editoriale, striscia settimana con anelli, 2 tile (settimana/costanza), prossimi = lista raggruppata, ultimi = carosello. */
(function () {
  const h = App.h, fmt = App.fmt;
  const DAY = 864e5;
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const GP = () => window.GFProgress || null;
  const ic = (n, s) => h('span', { class: 'icon', html: App.icon(n, s || 18) });

  // ---------- helpers ----------
  const sessions = () => Store.state.sessions || [];
  const routineById = id => (Store.state.routines || []).find(r => r.id === id);
  const sameDay = (a, b) => Store.dayKey(a) === Store.dayKey(b);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  function dayLabel(d) {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const d0 = new Date(d); d0.setHours(0, 0, 0, 0);
    const diff = Math.round((d0 - t0) / DAY);
    return diff === 0 ? 'Oggi' : diff === 1 ? 'Domani' : cap(fmt.date(d, { weekday: 'short' }).replace('.', ''));
  }
  function hasPlan() {
    return Store.hasAnyPlan();
  }
  /** prossimo allenamento in programma (dal giorno dopo se skipToday) */
  function nextWorkout(skipToday) {
    try {
      if (window.Alarms && Alarms.nextWorkout) {
        const n = Alarms.nextWorkout();
        if (n && n.date && (!skipToday || !sameDay(n.date, new Date()))) return n;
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
  /** durata stimata di una scheda (serie × (recupero + ~40 s di esecuzione)) */
  function estMinutes(r) {
    const sec = (r.exercises || []).reduce((t, e) => t + (e.sets || 3) * ((e.rest || 90) + 40), 0);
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

  // ---------- header: solo la data + profilo ----------
  function initials() {
    const n = (Store.state.settings.name || '').trim();
    if (!n) return null;
    const w = n.split(/\s+/);
    return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : n.slice(0, 2)).toUpperCase();
  }
  function buildHead(now) {
    const ini = initials();
    return h('div', { class: 'home-head' },
      h('h1', { class: 'home-greet' }, cap(fmt.date(now, { weekday: 'long', day: 'numeric', month: 'long' }))),
      h('button', { class: 'home-avatar', type: 'button', 'aria-label': 'Profilo e impostazioni', onClick: () => App.navigate('settings') },
        ini ? h('span', {}, ini) : ic('user', 22)));
  }

  // ---------- card hero (editoriale): etichetta, titolo grande, dettagli in linea, UN pulsante ----------
  function cta(label, onClick, o) {
    o = o || {};
    return h('button', { class: 'home-cta' + (o.kind ? ' ' + o.kind : '') + (o.icon === 'play' ? ' play' : ''), type: 'button', onClick }, o.icon ? ic(o.icon, o.kind ? 18 : 20) : null, h('span', {}, label));
  }
  const chip = text => h('span', { class: 'home-chip' }, text);

  /** lead = icona (nome) oppure elemento custom davanti all'etichetta; `details` = testi in linea separati da un punto */
  function heroShell(kind, lead, eyeText, title, details, bgIcon) {
    return h('div', { class: 'hero-dark home-hero ' + kind },
      h('span', { class: 'home-hero-bg', 'aria-hidden': 'true', html: App.icon(bgIcon || 'dumbbell', 170) }),
      h('div', { class: 'home-eyebrow' }, typeof lead === 'string' ? ic(lead, 16) : lead, h('span', {}, eyeText)),
      h('div', { class: 'home-hero-body' },
        h('h2', { class: 'home-hero-title' }, title),
        details && details.length ? h('div', { class: 'home-meta' }, details) : null));
  }

  function buildHero(now, bag) {
    const st = Store.state;
    // 1) allenamento in corso
    if (st.active) {
      const a = st.active;
      const done = (a.entries || []).reduce((n, e) => n + e.sets.filter(x => x.done).length, 0);
      const tot = (a.entries || []).reduce((n, e) => n + e.sets.length, 0);
      const el = heroShell('live', h('span', { class: 'home-live-dot' }), 'In corso', a.name || 'Allenamento libero', [chip(`${done}/${tot} serie`)], 'timer');
      const tick = () => fmt.time((Date.now() - (a.startedAt || Date.now())) / 1000);
      const t = h('div', { class: 'home-hero-timer big-num' }, tick());
      bag.iv.push(setInterval(() => { t.textContent = tick(); }, 1000));
      const body = el.querySelector('.home-hero-body');
      body.insertBefore(t, body.querySelector('.home-meta'));
      el.append(h('div', { class: 'home-hero-actions' }, cta('Riprendi', () => App.navigate('workout'), { icon: 'play' })));
      return el;
    }
    // 2) già allenato oggi
    const today = sessions().filter(s => sameDay(s.date, now));
    if (today.length) {
      const s = today[0], nx = nextWorkout(true), n = (s.entries || []).length;
      const el = heroShell('done', h('span', { class: 'home-tick' }, ic('check', 12)), 'Oggi · completato', s.name || 'Allenamento',
        [chip(fmt.dur(s.durationSec || 0)), chip(plural(n, 'esercizio', 'esercizi'))], 'check');
      el.append(h('div', { class: 'home-load' },
        h('div', {}, h('div', { class: 'home-load-l' }, 'Carico totale'), h('div', { class: 'home-load-v num' }, volTxt(sessVol(s)))),
        deltaChip(s)));
      if (nx) el.append(h('p', { class: 'home-note' }, `Prossimo: ${dayLabel(nx.date)} · ${nx.routine.name} alle ${nx.time}`));
      el.append(h('div', { class: 'home-hero-actions' },
        GP() ? cta('Vedi com\'è andata', () => GP().sessionSheet(s), { icon: 'chart' }) : null,
        cta('Allenamento libero', () => App.navigate('workout'), { kind: 'ghost' })));
      return el;
    }
    // 3) nessun piano (ma ci sono allenamenti passati)
    if (!hasPlan()) {
      const el = heroShell('blank', 'calendar', 'Oggi', 'Crea il tuo piano', [chip('Scegli esercizi e giorni')], 'calendar');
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
        [chip(plural(n, 'esercizio', 'esercizi')), chip(`~${estMinutes(r)} min`)]);
      el.append(h('div', { class: 'home-hero-actions' }, cta('Inizia', () => App.navigate('workout', { routineId: r.id }), { icon: 'play' })));
      return el;
    }
    // 5) riposo
    const nx = nextWorkout(true);
    const el = heroShell('rest', 'moon', 'Oggi · riposo', 'Giorno di riposo',
      [chip(nx ? `Prossimo: ${dayLabel(nx.date)} ${nx.time}` + (nx.routine ? ' · ' + nx.routine.name : '') : 'Il recupero fa parte dell\'allenamento')], 'moon');
    el.append(h('div', { class: 'home-hero-actions' }, cta('Allenamento libero', () => App.navigate('workout'), { kind: 'glass', icon: 'plus' })));
    return el;
  }

  // ---------- nuovo utente: hero + callout + elenco semplice ----------
  function buildWelcome() {
    const row = (icon, t, s) => h('div', { class: 'home-lrow plain' },
      h('span', { class: 'home-thin' }, ic(icon, 22)),
      h('div', { class: 'home-row-main' }, h('div', { class: 'home-row-t' }, t), h('div', { class: 'home-row-s' }, s)));
    const hero = heroShell('blank', 'dumbbell', 'Benvenuto', 'Crea il tuo primo allenamento', [chip('Scegli esercizi e giorni')]);
    hero.append(h('div', { class: 'home-hero-actions' },
      cta('Crea allenamento', () => App.navigate('plan'), { icon: 'plus' }),
      cta('Allenamento libero', () => App.navigate('workout'), { kind: 'ghost' })));
    return [
      hero,
      h('div', { class: 'home-callout' }, ic('info', 18), h('span', {}, 'Ancora nessun allenamento: dopo il primo, qui trovi settimana, costanza e carichi.')),
      h('div', { class: 'home-sect' },
        sectHead('Cosa troverai qui'),
        h('div', { class: 'home-card home-rows' },
          row('calendar', 'La tua settimana', 'Giorni e orari dei tuoi allenamenti'),
          row('chart', 'I tuoi progressi', 'Carichi e andamento, sempre sotto controllo'),
          row('trophy', 'Record personali', 'Ogni miglioramento viene registrato')))
    ];
  }

  // ---------- settimana: direttamente sullo sfondo ----------
  function buildWeek(now) {
    const mon = Store.startOfWeek(now);
    const L = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
    const strip = h('div', { class: 'home-week' });
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon); d.setDate(d.getDate() + i);
      const key = Store.dayKey(d);
      const sess = sessions().filter(s => Store.dayKey(s.date) === key);
      const e = Store.entryOn(d);
      const planned = !!(e && routineById(e.routineId));
      const isToday = key === Store.dayKey(now);
      const state = sess.length ? 'done' : planned ? (d < today0 ? 'missed' : 'plan') : 'rest';
      const word = { done: 'fatto', missed: 'saltato', plan: 'previsto', rest: 'riposo' }[state];
      const label = cap(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'long' })) + (isToday ? ', oggi' : '') + ', ' + word;
      const inner = [h('span', { class: 'home-day-l', 'aria-hidden': 'true' }, L[i]),
        h('span', { class: 'home-dd ' + state, 'aria-hidden': 'true' }, sess.length ? ic('check', 18) : String(d.getDate()))];
      const cls = 'home-day' + (isToday ? ' today' : '') + (sess.length ? ' has' : '');
      strip.append(sess.length
        ? h('button', { class: cls, type: 'button', 'aria-label': label, onClick: () => { if (GP()) GP().sessionSheet(sess[0]); } }, inner)
        : h('div', { class: cls, role: 'img', 'aria-label': label }, inner));
    }
    return h('div', { class: 'home-weekcard', role: 'group', 'aria-label': 'Settimana' }, strip);
  }

  // ---------- 2 tile: questa settimana (blu, larga, con anello) + costanza (calda, stretta) ----------
  function weekHas(start) { return sessions().some(s => Store.startOfWeek(s.date).getTime() === start.getTime()); }
  function computeStats(now) {
    const mon = Store.startOfWeek(now);
    const count = sessions().filter(s => new Date(s.date) >= mon).length;
    let streak = 0, w = new Date(mon);
    if (!weekHas(w)) w.setDate(w.getDate() - 7);
    while (weekHas(w) && streak < 520) { streak++; w.setDate(w.getDate() - 7); }
    let goal = 0; for (let i = 0; i < 7; i++) { const d = new Date(mon); d.setDate(d.getDate() + i); const e = Store.entryOn(d); if (e && routineById(e.routineId)) goal++; }
    return { count, goal, streak };
  }
  const RING_R = 27, RING_C = 2 * Math.PI * RING_R;
  function buildStats(now, shown, bag) {
    const s = computeStats(now);

    // --- tile "Questa settimana" ---
    const wNum = h('span', { class: 'home-stat-n' }, '0');
    const wPct = s.goal ? Math.min(100, Math.round(s.count / s.goal * 100)) : null;
    let ring = null, arc = null;
    if (wPct != null) {
      ring = h('span', { class: 'home-ring', role: 'presentation', html:
        `<svg viewBox="0 0 64 64" width="64" height="64"><circle class="t" cx="32" cy="32" r="${RING_R}"/><circle class="a" cx="32" cy="32" r="${RING_R}" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="${(RING_C * (1 - (shown.weekP || 0) / 100)).toFixed(2)}"/></svg>` },
        h('b', {}, wPct + '%'));
      arc = ring.querySelector('.a');
    }
    const weekTile = h('div', { class: 'home-tile home-stat week' },
      h('div', { class: 'home-stat-l' }, 'Questa settimana'),
      h('div', { class: 'home-stat-row' },
        h('div', { class: 'home-stat-val big-num' }, wNum, h('small', {}, s.goal ? 'di ' + s.goal : (s.count === 1 ? 'allenamento' : 'allenamenti'))),
        ring));
    countUp(wNum, shown.week || 0, s.count, 600, bag);
    shown.week = s.count;
    if (arc) {
      const off = RING_C * (1 - wPct / 100);
      if (REDUCED()) arc.style.strokeDashoffset = off;
      else bag.tm.push(setTimeout(() => { arc.style.strokeDashoffset = off; }, 60));
      shown.weekP = wPct;
    }

    // --- tile "Costanza": il velo caldo cresce con le settimane di fila (arancio -> rosso a 12 settimane) ---
    const sNum = h('span', { class: 'home-stat-n' }, '0');
    const segs = h('div', { class: 'home-segs', role: 'presentation' });
    const lit = Math.min(s.streak, 12);
    for (let i = 0; i < 12; i++) segs.append(h('i', { class: i < lit ? 'on' : '' }));
    let style = null;
    if (s.streak > 0) {
      const t = Math.min(s.streak / 12, 1), hue = Math.round(40 - 40 * Math.pow(t, .8));
      const tint = `hsla(${hue}, 92%, 52%, ${(0.10 + 0.24 * t).toFixed(3)})`;
      style = `background: linear-gradient(${tint}, ${tint}), var(--bg-elev); box-shadow: var(--card-shadow), inset 0 0 0 1px hsla(${hue}, 92%, 52%, ${(0.12 + 0.22 * t).toFixed(3)}); --seg: hsl(${hue}, 88%, 46%);`;
    }
    const streakTile = h('div', { class: 'home-tile home-stat streak' + (style ? ' heat' : ''), style },
      h('div', { class: 'home-stat-l' }, 'Costanza'),
      h('div', { class: 'home-stat-val big-num' }, sNum, h('small', {}, s.streak === 1 ? 'settimana' : 'settimane')),
      segs);
    countUp(sNum, shown.streak || 0, s.streak, 600, bag);
    shown.streak = s.streak;
    return h('div', { class: 'home-stats' }, weekTile, streakTile);
  }

  // ---------- sezioni ----------
  function sectHead(title, linkText, onLink) {
    return h('div', { class: 'home-sect-head' },
      h('h3', { class: 'home-sect-title' }, title),
      linkText ? h('button', { class: 'home-link', type: 'button', onClick: onLink }, linkText) : null);
  }

  /** Prossimi: lista raggruppata iOS, data grande a sinistra */
  function buildUpcoming(now) {
    const rows = [];
    for (let i = 1; i <= 14 && rows.length < 3; i++) {
      const d = new Date(now); d.setDate(d.getDate() + i);
      const e = Store.entryOn(d), r = e && routineById(e.routineId);
      if (!r) continue;
      const wd = fmt.date(d, { weekday: 'short' }).replace('.', '').toUpperCase();
      rows.push(h('button', { class: 'home-lrow up', type: 'button', onClick: () => App.navigate('workout', { routineId: r.id }),
        'aria-label': `${r.name}, ${cap(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'long' }))}${e.time ? ' alle ' + e.time : ''}` },
        h('span', { class: 'home-ud' }, h('span', { class: 'home-ud-w' }, wd), h('span', { class: 'home-ud-n' }, String(d.getDate()))),
        h('span', { class: 'home-row-main' },
          h('span', { class: 'home-row-t' }, r.name),
          h('span', { class: 'home-row-s' }, (i === 1 ? 'Domani · ' : '') + (e.time ? e.time + ' · ' : '') + plural((r.exercises || []).length, 'esercizio', 'esercizi'))),
        h('span', { class: 'home-chev' }, ic('chevron-right', 18))));
    }
    if (!rows.length) return null;
    return h('div', { class: 'home-sect' },
      sectHead('Prossimi allenamenti', 'Piano', () => App.navigate('plan')),
      h('div', { class: 'home-card home-rows' }, rows));
  }

  /** Ultimi: carosello orizzontale con snap di card compatte */
  function buildLast() {
    const last = sessions().slice(0, 8);
    const track = h('div', { class: 'home-car', role: 'list' }, last.map(s => {
      const r = s.routineId ? routineById(s.routineId) : null;
      const rec = (s.prs || []).length;
      const rel = GP() ? GP().relDate(s.date) : fmt.date(s.date);
      const card = h('div', { class: 'home-lc', role: 'listitem', tabindex: '0', style: r && r.color ? '--tone:' + r.color : null },
        h('div', { class: 'home-lc-top' },
          h('div', { class: 'home-lc-d' }, rel),
          rec ? h('span', { class: 'home-rec' }, rec > 1 ? `Record ×${rec}` : 'Record') : null),
        h('div', { class: 'home-lc-t' }, s.name || 'Allenamento'),
        h('div', { class: 'home-lc-v num' }, volTxt(sessVol(s))),
        h('div', { class: 'home-lc-f' }, deltaChip(s), h('span', { class: 'home-lc-s' }, fmt.dur(s.durationSec || 0))));
      const go = () => GP() && GP().sessionSheet(s);
      card.addEventListener('click', go);
      card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      return card;
    }));
    return h('div', { class: 'home-sect' },
      sectHead('Ultimi allenamenti', 'Vedi tutti', () => App.navigate('progress', { tab: 'history' })),
      track);
  }

  // ---------- vista ----------
  App.registerView('home', {
    render(container) {
      let bag = { iv: [], tm: [], raf: 0 }, raf = 0;
      const shown = {};          // valori già mostrati: i redraw non rifanno il count-up da zero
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
          const w = buildWelcome();
          container.append(w[0], buildWeek(now), ...w.slice(1));
          return;
        }
        container.append(buildHero(now, bag));
        container.append(buildWeek(now));
        container.append(buildStats(now, shown, bag));
        const up = buildUpcoming(now);
        if (up) container.append(up);
        if (sessions().length) container.append(buildLast());
      }
      draw();
      const off = Store.on(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (container.isConnected) draw(); }); });
      return () => { off(); cancelAnimationFrame(raf); stop(); };
    }
  });
})();
