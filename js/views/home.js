/* GymFlow — vista Home ("Oggi") v5 moderno: saluto + avatar, UNA card .hero-dark, settimana a cerchietti, 2 statistiche con count-up, ultimi allenamenti con chip delta. */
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

  function greeting(now) {
    const hr = now.getHours();
    const g = hr < 5 ? 'Buonanotte' : hr < 13 ? 'Buongiorno' : hr < 18 ? 'Buon pomeriggio' : 'Buonasera';
    const name = (Store.state.settings.name || '').trim();
    return name ? `${g}, ${name.split(/\s+/)[0]}` : g;
  }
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
  const chip = (icon, text) => h('span', { class: 'home-chip' }, ic(icon, 16), h('span', {}, text));

  /** lead = icona (nome) oppure elemento custom davanti all'etichetta */
  function heroShell(kind, lead, eyeText, title, chips, bgIcon) {
    return h('div', { class: 'hero-dark home-hero ' + kind },
      h('span', { class: 'home-hero-bg', 'aria-hidden': 'true', html: App.icon(bgIcon || 'dumbbell', 160) }),
      h('div', { class: 'home-eyebrow' }, typeof lead === 'string' ? ic(lead, 16) : lead, h('span', {}, eyeText)),
      h('h2', { class: 'home-hero-title' }, title),
      chips && chips.length ? h('div', { class: 'home-meta' }, chips) : null);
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
      const t = h('div', { class: 'home-hero-timer big-num' }, tick());
      bag.iv.push(setInterval(() => { t.textContent = tick(); }, 1000));
      el.insertBefore(t, el.querySelector('.home-meta'));
      el.append(h('div', { class: 'home-hero-actions' }, cta('Riprendi', () => App.navigate('workout'), { icon: 'play' })));
      return el;
    }
    // 2) già allenato oggi
    const today = sessions().filter(s => sameDay(s.date, now));
    if (today.length) {
      const s = today[0], nx = nextWorkout(true), n = (s.entries || []).length;
      const el = heroShell('done', h('span', { class: 'home-tick' }, ic('check', 12)), 'Oggi · completato', s.name || 'Allenamento',
        [chip('clock', fmt.dur(s.durationSec || 0)), chip('dumbbell', plural(n, 'esercizio', 'esercizi'))], 'check');
      el.insertBefore(h('div', { class: 'home-load' },
        h('div', {}, h('div', { class: 'home-load-l' }, 'Carico totale'), h('div', { class: 'home-load-v num' }, volTxt(sessVol(s)))),
        deltaChip(s)), null);
      if (nx) el.append(h('p', { class: 'home-note' }, `Prossimo: ${dayLabel(nx.date)} · ${nx.routine.name} alle ${nx.time}`));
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
      el.append(h('div', { class: 'home-hero-actions' }, cta('Inizia', () => App.navigate('workout', { routineId: r.id }), { icon: 'play' })));
      return el;
    }
    // 5) riposo
    const nx = nextWorkout(true);
    const el = heroShell('rest', 'moon', 'Oggi · riposo', 'Giorno di riposo', null, 'moon');
    el.append(h('p', { class: 'home-note first' }, nx ? `Prossimo: ${dayLabel(nx.date)} ${nx.time}` + (nx.routine ? ' · ' + nx.routine.name : '') : 'Il recupero fa parte dell\'allenamento.'));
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
      const cls = sess.length ? 'done' : planned ? (d < today0 ? 'missed' : 'plan') : '';
      strip.append(h('button', {
        class: 'home-day' + (isToday ? ' today' : '') + (sess.length ? ' has' : ''), type: 'button',
        'aria-label': cap(fmt.date(d, { weekday: 'long', day: 'numeric', month: 'long' })) + (isToday ? ' (oggi)' : '') + (sess.length ? ', allenato' : planned ? ', previsto' : ''),
        onClick: () => { if (sess.length && GP()) GP().sessionSheet(sess[0]); }
      }, h('span', { class: 'home-day-l' }, L[i]),
        h('span', { class: 'home-dd ' + cls }, sess.length ? ic('check', 16) : String(d.getDate()))));
    }
    return h('div', { class: 'home-card home-weekcard' }, strip);
  }

  // ---------- 2 statistiche ----------
  function weekHas(start) { return sessions().some(s => Store.startOfWeek(s.date).getTime() === start.getTime()); }
  function computeStats(now) {
    const mon = Store.startOfWeek(now);
    const count = sessions().filter(s => new Date(s.date) >= mon).length;
    let streak = 0, w = new Date(mon), runN = 0;
    if (!weekHas(w)) w.setDate(w.getDate() - 7);
    while (weekHas(w) && streak < 520) { streak++; const k = w.getTime(); runN += sessions().filter(x => Store.startOfWeek(x.date).getTime() === k).length; w.setDate(w.getDate() - 7); }
    let goal = 0; for (let i = 0; i < 7; i++) { const d = new Date(mon); d.setDate(d.getDate() + i); const e = Store.entryOn(d); if (e && routineById(e.routineId)) goal++; }
    return { count, goal, streak, runN };
  }
  function buildStats(now, shown, bag) {
    const s = computeStats(now);
    const card = (key, icon, label, val, small, pct, style) => {
      const num = h('span', { class: 'home-stat-n' }, '0');
      const bar = h('i', { style: { width: (shown[key + 'P'] || 0) + '%' } });
      const el = h('div', { class: 'home-card home-stat' + (style ? ' heat' : ''), style: style || null },
        h('div', { class: 'home-stat-top' }, h('span', { class: 'home-sq sm' }, ic(icon, 16)), h('span', {}, label)),
        h('div', { class: 'home-stat-val big-num' }, num, small ? h('small', {}, small) : null),
        h('div', { class: 'home-bar' + (pct == null ? ' off' : ''), role: 'presentation' }, bar));
      countUp(num, shown[key] || 0, val, 600, bag);
      if (pct != null) { bag.tm.push(setTimeout(() => { bar.style.width = pct + '%'; }, 60)); shown[key + 'P'] = pct; }
      shown[key] = val;
      return el;
    };
    // Costanza: conta gli ALLENAMENTI fatti nelle settimane di fila; più allenamenti = più rossa (giallo-arancio → rosso pieno a 30)
    let heat = null;
    if (s.runN > 0) {
      const t = Math.min(s.runN / 30, 1), hue = Math.round(40 - 40 * Math.pow(t, .8));
      const tint = `hsla(${hue}, 92%, 52%, ${(0.08 + 0.22 * t).toFixed(3)})`;
      heat = `background: linear-gradient(${tint}, ${tint}), var(--bg-elev); box-shadow: var(--card-shadow), inset 0 0 0 1px hsla(${hue}, 92%, 52%, ${(0.10 + 0.22 * t).toFixed(3)});`;
    }
    return h('div', { class: 'home-stats' },
      card('week', 'target', 'Questa settimana', s.count, s.goal ? 'di ' + s.goal : (s.count === 1 ? 'allenamento' : 'allenamenti'), s.goal ? Math.min(100, Math.round(s.count / s.goal * 100)) : null),
      card('streak', 'flame', 'Costanza', s.runN, s.runN === 1 ? 'allenamento' : 'allenamenti', Math.min(100, Math.round(s.runN / 30 * 100)), heat));
  }

  // ---------- sezioni a elenco ----------
  function sectHead(title, linkText, onLink) {
    return h('div', { class: 'home-sect-head' },
      h('h3', { class: 'home-sect-title' }, title),
      linkText ? h('button', { class: 'home-link', type: 'button', onClick: onLink }, linkText) : null);
  }

  function buildUpcoming(now) {
    const rows = [];
    for (let i = 1; i <= 14 && rows.length < 3; i++) {
      const d = new Date(now); d.setDate(d.getDate() + i);
      const e = Store.entryOn(d), r = e && routineById(e.routineId);
      if (!r) continue;
      rows.push(h('button', { class: 'home-lrow', type: 'button', onClick: () => App.navigate('workout', { routineId: r.id }) },
        h('span', { class: 'home-sq', style: r.color ? '--tone:' + r.color : null }, ic('dumbbell', 20)),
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
          h('span', { class: 'home-sq' }, ic('dumbbell', 20)),
          h('span', { class: 'home-row-main' },
            h('span', { class: 'home-row-t' }, s.name || 'Allenamento'),
            h('span', { class: 'home-row-s' }, `${rel} · ${fmt.dur(s.durationSec || 0)} · ${n} ${n === 1 ? 'esercizio' : 'esercizi'}`)),
          h('span', { class: 'home-tr' }, h('span', { class: 'home-tr-v num' }, volTxt(sessVol(s))), deltaChip(s)));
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
