/* GymFlow — Piano: "Serie per muscolo" (quota delle serie del piano per muscolo, ciambella segmentata) e "Piano rispettato"
   (allenamenti fatti rispetto a quelli previsti).
   Espone window.PlanBalance = { muscles(opts), adherence(opts) }: ognuna ritorna un HTMLElement oppure null se non c'è nulla da mostrare.
   opts.animate (default true): ciambella, barre e numeri si animano quando entrano nello schermo (mai con "riduci movimento").
   Stili: css/plan-balance.css (prefisso pb-). Segmenti in toni dell'accento a opacità diverse; solo i muscoli allenati. */
(function () {
  const SKIP = ['Cardio', 'Altro', 'Corpo intero'];         // non sono gruppi muscolari
  const TONES = [1, .74, .56, .42, .3, .2];                 // opacità dell'accento, dal muscolo più allenato
  const MAXSEG = 6;                                          // oltre: gli ultimi diventano "Altri"
  const DAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

  const h = (...a) => App.h(...a);
  const ic = (n, s) => App.h('span', { class: 'icon', html: App.icon(n, s || 16) });
  const S = () => Store.state || {};
  const routineById = id => (Array.isArray(S().routines) ? S().routines : []).find(r => r.id === id) || null;
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
  const dm = d => d.getDate() + ' ' + App.fmt.date(d, { month: 'short' }).replace('.', '');
  function whenVisible(el, fn) {
    if (!('IntersectionObserver' in window)) { requestAnimationFrame(fn); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { threshold: 0.25 });
    io.observe(el);
  }

  // ============================================================ SERIE PER MUSCOLO
  /** serie vere (senza riscaldamento) per muscolo nel piano settimanale; null se il piano settimanale è vuoto */
  function weeklyVolume() {
    const sch = S().schedule || {};
    const by = {};
    let days = 0;
    for (let d = 0; d < 7; d++) {
      const e = sch[String(d)], r = e && e.routineId ? routineById(e.routineId) : null;
      if (!r) continue;
      days++;
      (r.exercises || []).forEach(x => {
        const m = Store.exercise(x.exId).muscle;
        if (!m || SKIP.includes(m)) return;
        const n = Math.max(0, parseInt(x.sets, 10) || 0);  // x.warm (riscaldamento) è a parte: non conta
        if (n) by[m] = (by[m] || 0) + n;
      });
    }
    return days ? { by, days } : null;
  }

  /** percentuali intere che sommano sempre a 100 (metodo dei resti maggiori) */
  function percents(vals) {
    const tot = vals.reduce((t, v) => t + v, 0) || 1;
    const raw = vals.map(v => v / tot * 100), out = raw.map(Math.floor);
    let rest = 100 - out.reduce((t, v) => t + v, 0);
    raw.map((v, i) => [v - out[i], i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => { if (rest > 0) { out[i]++; rest--; } });
    return out;
  }

  function muscles(opts) {
    opts = opts || {};
    const vol = weeklyVolume();
    if (!vol) return null;
    let rows = Object.entries(vol.by).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it')).map(([m, v]) => ({ m, v }));
    const card = h('section', { class: 'card pb-card pb-muscles' });
    if (!rows.length) {
      card.setAttribute('aria-label', 'Serie per muscolo');
      card.append(h('p', { class: 'pb-empty' }, 'Le schede del piano non hanno esercizi con un gruppo muscolare.'));
      return card;
    }
    if (rows.length > MAXSEG) {
      const rest = rows.slice(MAXSEG - 1);
      rows = rows.slice(0, MAXSEG - 1).concat([{ m: 'Altri', v: rest.reduce((t, r) => t + r.v, 0), list: rest.map(r => r.m), other: true }]);
    }
    const total = rows.reduce((t, r) => t + r.v, 0);
    const pct = percents(rows.map(r => r.v));
    const animate = opts.animate !== false && !reduced();
    card.setAttribute('aria-label', 'Serie per muscolo: ' + rows.map((r, i) => `${r.m} ${pct[i]}%`).join(', ') + `. ${total} serie a settimana`);

    // ciambella: un arco per muscolo (stroke-dasharray), separati da un piccolo spazio; ognuno si "disegna" dal suo inizio
    const NS = 'http://www.w3.org/2000/svg', R = 48, C = 2 * Math.PI * R, GAP = rows.length > 1 ? 3 : 0;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 120 120'); svg.setAttribute('class', 'pb-donut-svg'); svg.setAttribute('aria-hidden', 'true');
    const circ = cls => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', '60'); c.setAttribute('cy', '60'); c.setAttribute('r', String(R)); c.setAttribute('class', cls); return c; };
    svg.append(circ('pb-donut-track'));
    let start = 0;
    rows.forEach((r, i) => {
      const len = Math.max(.5, r.v / total * C - GAP);
      const seg = circ('pb-seg' + (r.other ? ' other' : ''));
      seg.setAttribute('stroke-dasharray', `${len.toFixed(2)} ${C.toFixed(2)}`);
      seg.setAttribute('stroke-dashoffset', animate ? len.toFixed(2) : '0');
      seg.setAttribute('transform', `rotate(${(-90 + (start + GAP / 2) / C * 360).toFixed(2)} 60 60)`);
      seg.style.setProperty('--a', String(TONES[i] || .2));
      seg.style.setProperty('--i', String(i));
      seg.dataset.len = len.toFixed(2);
      svg.append(seg);
      start += r.v / total * C;
    });
    const nEl = h('span', { class: 'pb-donut-n num' }, String(total));
    const donut = h('div', { class: 'pb-donut' }, svg, h('div', { class: 'pb-donut-c' }, nEl, h('span', { class: 'pb-donut-l' }, 'serie a sett.')));

    const legend = h('ul', { class: 'pb-legend', 'aria-hidden': 'true' }, rows.map((r, i) => h('li', {
      class: 'pb-lg' + (r.other ? ' other' : ''), style: `--a:${TONES[i] || .2};--i:${i}`, title: r.other ? r.list.join(', ') : null
    }, h('i', { class: 'pb-sw' }), h('span', { class: 'pb-lg-n' }, r.m), h('span', { class: 'pb-lg-p num' }, pct[i] + '%'))));

    const wrap = h('div', { class: 'pb-mus' + (animate ? ' pb-pre' : '') }, donut, legend);
    card.append(wrap);
    if (animate) {
      nEl.textContent = '0';
      whenVisible(wrap, () => requestAnimationFrame(() => {
        wrap.classList.remove('pb-pre');
        svg.querySelectorAll('.pb-seg').forEach(c => c.setAttribute('stroke-dashoffset', '0'));
        App.countUp ? App.countUp(nEl, total, { dur: 900 }) : (nEl.textContent = String(total));
      }));
    }
    return card;
  }

  // ============================================================ PIANO RISPETTATO
  /** giorni previsti dalle 4 settimane complete precedenti a ieri (mai prima del primo allenamento registrato) */
  function adherenceData() {
    const sessions = Array.isArray(S().sessions) ? S().sessions : [];
    if (!sessions.length) return null;
    const doneDays = new Set();
    let first = null;
    sessions.forEach(s => { const k = Store.dayKey(s.date); doneDays.add(k); if (!first || k < first) first = k; });
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const start = Store.startOfWeek(today); start.setDate(start.getDate() - 28);
    const days = [];
    for (const d = new Date(start); d < today; d.setDate(d.getDate() + 1)) {
      const k = Store.dayKey(d);
      if (k < first) continue;
      const e = Store.entryOn(d);
      if (!e || !e.routineId) continue;
      const r = routineById(e.routineId);
      days.push({ date: new Date(d), key: k, done: doneDays.has(k), name: r ? r.name : '' });
    }
    return { days, start };
  }

  let lastPct = null;   // il Piano si ridisegna a ogni salvataggio: senza opts.animate il numero conta solo quando cambia

  function adherence(opts) {
    opts = opts || {};
    const data = adherenceData();
    if (!data || data.days.length < 2) return null;
    const { days } = data;
    const done = days.filter(d => d.done).length, tot = days.length;
    const pct = Math.round(done / tot * 100);
    const animate = opts.animate !== false && !reduced();

    // una colonna per settimana (dalla più vecchia): altezza = fatti / previsti
    const weeks = [];
    days.forEach(d => {
      const wk = Store.dayKey(Store.startOfWeek(d.date));
      if (!weeks.length || weeks[weeks.length - 1].k !== wk) weeks.push({ k: wk, mon: Store.startOfWeek(d.date), items: [] });
      weeks[weeks.length - 1].items.push(d);
    });
    const bars = h('div', { class: 'pb-bars' + (animate ? ' pb-pre' : ''), role: 'list', 'aria-label': 'Settimane, dalla più vecchia alla più recente' },
      weeks.map((w, i) => {
        const f = w.items.filter(x => x.done).length, n = w.items.length;
        const miss = w.items.filter(x => !x.done).map(x => DAYS[x.date.getDay()]);
        return h('div', {
          class: 'pb-bar', role: 'listitem', style: `--i:${i};--f:${(f / n).toFixed(3)}`,
          title: `Settimana del ${dm(w.mon)}: ${f} su ${n}` + (miss.length ? ` (saltati: ${list(miss)})` : ''),
          'aria-label': `Settimana del ${dm(w.mon)}: ${f} su ${n} fatti`
        }, h('i'));
      }));

    const num = h('span', { class: 'num' }, String(pct));
    if (animate) { num.textContent = '0'; whenVisible(bars, () => { bars.classList.remove('pb-pre'); App.countUp ? App.countUp(num, pct, { dur: 1000 }) : (num.textContent = String(pct)); }); }
    else if (lastPct != null && lastPct !== pct && App.countUp && !reduced()) App.countUp(num, pct, { from: lastPct, dur: 700 });
    lastPct = pct;

    return h('section', { class: 'tile pb-adh', 'aria-label': `Piano rispettato: ${done} su ${tot} allenamenti (${pct}%)` },
      h('div', { class: 'tile-label' }, ic('calendar-check', 16), h('span', {}, 'Rispettato')),
      h('div', { class: 'pb-adh-vis' }, bars),
      h('div', { class: 'tile-value pb-adh-v' }, num, h('small', {}, '%')),
      h('div', { class: 'tile-sub num', title: `dal ${dm(days[0].date)} a ieri` }, `${done} su ${tot} previsti`));
  }

  window.PlanBalance = { muscles, adherence };
})();
