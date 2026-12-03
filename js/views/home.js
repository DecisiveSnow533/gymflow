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

    // --- card "Costanza": un fuoco che si ingrandisce e si scalda con le settimane di fila ---
    const sNum = h('span', { class: 'home-fire-n' }, '0');
    const f = Math.min(s.streak / 12, 1);                       // 0..1 intensità
    const pips = h('div', { class: 'home-fire-pips', role: 'presentation' });
    const lit = Math.min(s.streak, 12);
    for (let i = 0; i < 12; i++) pips.append(h('i', { class: i < lit ? 'on' : '', style: i < lit ? `--i:${i}` : null }));
    const thisWeekDone = weekHas(Store.startOfWeek(now));
    const msg = s.streak === 0 ? 'Allenati questa settimana per accendere la serie'
      : thisWeekDone ? 'Serie al sicuro: questa settimana è fatta'
      : 'Allenati entro domenica per tenerla accesa';
    const embers = [];
    const nEmb = s.streak === 0 ? 0 : Math.min(3 + Math.round(f * 6), 9);
    for (let i = 0; i < nEmb; i++) embers.push(h('i', { style: `--x:${(i * 37 % 60) - 30}px;--d:${(1.8 + (i * 0.37) % 1.6).toFixed(2)}s;--w:${((i * 0.53) % 2.2).toFixed(2)}s;--s:${(3 + (i % 3)).toFixed(0)}px` }));
    const flame = h('div', { class: 'home-fire-flame', role: 'presentation', html:
      `<svg viewBox="0 0 64 80" width="64" height="80" aria-hidden="true"><defs>
        <linearGradient id="gfA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF2D1A"/><stop offset="1" stop-color="#FF8A00"/></linearGradient>
        <linearGradient id="gfB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A00"/><stop offset="1" stop-color="#FFD60A"/></linearGradient>
        <linearGradient id="gfC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE87A"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient></defs>
        <path class="fa" fill="url(#gfA)" d="M32 2C34 16 52 26 52 48C52 66 42 78 32 78C22 78 12 66 12 48C12 38 18 32 22 24C23 30 26 33 28 34C26 22 28 10 32 2Z"/>
        <path class="fb" fill="url(#gfB)" d="M32 24C34 34 44 40 44 54C44 66 38 74 32 74C26 74 20 66 20 54C20 46 26 42 28 36C30 40 31 42 32 42C31 34 31 28 32 24Z"/>
        <path class="fc" fill="url(#gfC)" d="M32 46C34 52 38 56 38 62C38 69 35 72 32 72C29 72 26 69 26 62C26 56 30 52 32 46Z"/></svg>` });
    // se la serie è appena salita (rispetto all'ultima volta che l'hai vista) la fiamma "esplode" una volta
    let burst = false;
    try {
      const seen = localStorage.getItem('gymflow.streakSeen');
      burst = seen != null && s.streak > (+seen || 0);
      localStorage.setItem('gymflow.streakSeen', String(s.streak));
    } catch (e) { }
    const fireTile = h('div', {
      class: 'home-fire' + (s.streak === 0 ? ' cold' : '') + (burst ? ' burst' : ''), style: `--f:${f.toFixed(3)}`,
      role: 'group', 'aria-label': `Costanza: ${s.streak} ${s.streak === 1 ? 'settimana' : 'settimane'} di fila. ${msg}`
    },
      h('span', { class: 'home-fire-glow', 'aria-hidden': 'true' }),
      h('div', { class: 'home-fire-body' },
        h('div', { class: 'home-fire-l' }, 'Costanza'),
        h('div', { class: 'home-fire-val' }, sNum, h('small', {}, s.streak === 1 ? 'settimana di fila' : 'settimane di fila')),
        h('div', { class: 'home-fire-msg' }, msg),
        pips),
      h('div', { class: 'home-fire-art', 'aria-hidden': 'true' }, h('div', { class: 'home-fire-embers' }, embers), flame));
    countUp(sNum, shown.streak || 0, s.streak, 800, bag);
    shown.streak = s.streak;
    return h('div', { class: 'home-stats' }, weekTile, fireTile);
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

  /** Ultimi: linea del tempo (senza contenitore) con un punto colore scheda per ogni allenamento */
  function buildLast() {
    const last = sessions().slice(0, 5);
    const tl = h('div', { class: 'home-tl', role: 'list' }, last.map(s => {
      const r = s.routineId ? routineById(s.routineId) : null;
      const rec = (s.prs || []).length;
      const rel = GP() ? GP().relDate(s.date) : fmt.date(s.date);
      const dur = s.durationSec ? ' · ' + fmt.dur(s.durationSec) : '';
      const row = h('button', { class: 'home-tl-i' + (rec ? ' pr' : ''), type: 'button', role: 'listitem', style: r && r.color ? '--tone:' + r.color : null,
        'aria-label': `${s.name || 'Allenamento'}, ${rel}, ${volTxt(sessVol(s))}${rec ? ', record' : ''}` },
        h('span', { class: 'home-tl-dot', 'aria-hidden': 'true' }, rec ? ic('trophy', 11) : null),
        h('span', { class: 'home-tl-main' },
          h('span', { class: 'home-tl-t' }, s.name || 'Allenamento'),
          h('span', { class: 'home-tl-s' }, rel + dur)),
        h('span', { class: 'home-tl-end' },
          h('span', { class: 'home-tl-v num' }, volTxt(sessVol(s))),
          deltaChip(s)));
      row.addEventListener('click', () => GP() && GP().sessionSheet(s));
      return row;
    }));
    return h('div', { class: 'home-sect' },
      sectHead('Ultimi allenamenti', 'Vedi tutti', () => App.navigate('progress', { tab: 'history' })),
      tl);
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
