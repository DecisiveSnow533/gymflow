/* GymFlow — Piano: "Serie per muscolo" (volume del piano per muscolo) e "Piano rispettato" (allenamenti fatti rispetto a quelli previsti).
   Espone window.PlanBalance = { muscles(opts), adherence(opts) }: ognuna ritorna un HTMLElement oppure null se non c'è nulla da mostrare.
   opts.animate (default true): barre e numeri si animano quando entrano nello schermo (mai con "riduci movimento").
   Stili: css/plan-balance.css (prefisso pb-). Barre arrotondate in scala di opacità dell'accento. */
(function () {
  const LO = 10, HI = 20;                                   // serie settimanali consigliate per muscolo
  const SKIP = ['Cardio', 'Altro', 'Corpo intero'];         // non sono gruppi muscolari con una fascia consigliata
  const MAIN = ['Petto', 'Schiena', 'Spalle', 'Quadricipiti', 'Femorali', 'Glutei'];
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

  function muscles(opts) {
    opts = opts || {};
    const vol = weeklyVolume();
    if (!vol) return null;
    const rows = Object.entries(vol.by).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it'));
    const missing = MAIN.filter(m => !vol.by[m]);
    const low = rows.filter(([, v]) => v < LO).map(([m]) => m);
    const animate = opts.animate !== false && !reduced();

    const card = h('section', { class: 'card pb-card pb-muscles', 'aria-label': 'Serie a settimana per muscolo' },
      h('div', { class: 'pb-head' },
        h('div', { class: 'pb-sub' }, `Dal piano · ${vol.days} ${vol.days === 1 ? 'allenamento' : 'allenamenti'} a settimana`),
        h('div', { class: 'pb-leg', 'aria-hidden': 'true' }, h('i', { class: 'pb-leg-band' }), `${LO}–${HI} consigliate`)));

    if (!rows.length) {
      card.append(h('p', { class: 'pb-empty' }, 'Le schede del piano non hanno esercizi con un gruppo muscolare.'));
    } else {
      const max = Math.max(HI + 4, rows[0][1]);
      const plot = h('div', { class: 'pb-plot' + (animate ? ' pb-pre' : '') });
      plot.style.setProperty('--lo', String(LO / max));
      plot.style.setProperty('--hi', String(HI / max));
      rows.forEach(([m, v], i) => {
        const tone = v < LO ? 'low' : v > HI ? 'high' : 'ok';
        const what = tone === 'low' ? 'sotto la fascia consigliata' : tone === 'high' ? 'sopra la fascia consigliata' : 'nella fascia consigliata';
        // scala di opacità dell'accento: più serie = barra più intensa
        const a = (0.32 + 0.68 * Math.min(1, v / Math.max(HI, rows[0][1]))).toFixed(2);
        const fill = h('span', { class: 'pb-fill', style: `--i:${i};--a:${a};width:${Math.max(3, v / max * 100)}%` });
        plot.append(h('div', { class: 'pb-row ' + tone, role: 'img', 'aria-label': `${m}: ${v} serie a settimana, ${what}` },
          h('span', { class: 'pb-l' }, m),
          h('span', { class: 'pb-track' }, h('i', { class: 'pb-band' }), fill),
          h('span', { class: 'pb-v num' }, String(v))));
      });
      card.append(plot);
      // la barra "cresce" scoprendosi con clip-path (angoli arrotondati intatti) quando la card entra nello schermo
      if (animate) whenVisible(plot, () => requestAnimationFrame(() => plot.classList.remove('pb-pre')));
    }

    const foot = [];
    if (low.length) foot.push(h('div', { class: 'pb-foot-r' }, h('span', { class: 'pb-foot-k' }, `Sotto ${LO} serie`), h('span', {}, list(low))));
    if (missing.length) foot.push(h('div', { class: 'pb-foot-r' }, h('span', { class: 'pb-foot-k' }, 'Non allenati'), h('span', {}, list(missing))));
    if (foot.length) card.append(h('div', { class: 'pb-foot' }, foot));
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
