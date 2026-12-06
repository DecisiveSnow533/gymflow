/* GymFlow — Piano: "Serie a settimana" (volume del piano per muscolo) e "Piano rispettato" (allenamenti fatti rispetto a quelli previsti).
   Espone window.PlanBalance = { muscles(opts), adherence(opts) }: ognuna ritorna un HTMLElement (card) oppure null se non c'è nulla da mostrare.
   opts.animate (default true): le barre crescono all'ingresso (mai con "riduci movimento"). Stili: css/plan-balance.css (prefisso pb-). */
(function () {
  const LO = 10, HI = 20;                                   // serie settimanali consigliate per muscolo
  const SKIP = ['Cardio', 'Altro', 'Corpo intero'];         // non sono gruppi muscolari con una fascia consigliata
  const MAIN = ['Petto', 'Schiena', 'Spalle', 'Quadricipiti', 'Femorali', 'Glutei'];
  const DAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

  const h = (...a) => App.h(...a);
  const ic = (n, s) => h('span', { class: 'icon', html: App.icon(n, s || 16), 'aria-hidden': 'true' });
  const S = () => Store.state || {};
  const routineById = id => (Array.isArray(S().routines) ? S().routines : []).find(r => r.id === id) || null;
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];

  // ============================================================ SERIE A SETTIMANA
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
    const animate = opts.animate !== false && !reduced();

    const head = h('div', { class: 'pb-head' },
      h('div', { class: 'pb-ttl' },
        h('h2', { class: 'pb-title' }, 'Serie a settimana'),
        h('div', { class: 'pb-sub' }, `Dal piano · ${vol.days} ${vol.days === 1 ? 'allenamento' : 'allenamenti'} a settimana`)),
      h('div', { class: 'pb-leg', 'aria-hidden': 'true' }, h('i', { class: 'pb-leg-band' }), `consigliate ${LO}–${HI}`));

    const card = h('section', { class: 'plan-card pb-card pb-muscles', 'aria-label': 'Serie a settimana per muscolo' }, head);

    if (!rows.length) {
      card.append(h('p', { class: 'pb-empty' }, 'Le schede del piano non hanno esercizi con un gruppo muscolare.'));
    } else {
      const max = Math.max(HI + 4, rows[0][1]);
      const plot = h('div', { class: 'pb-plot' + (animate ? '' : ' pb-still') });
      plot.style.setProperty('--lo', String(LO / max));
      plot.style.setProperty('--hi', String(HI / max));
      plot.append(h('div', { class: 'pb-band', 'aria-hidden': 'true' }));
      const fills = [];
      rows.forEach(([m, v], i) => {
        const tone = v < LO ? 'low' : v > HI ? 'high' : 'ok';
        const what = tone === 'low' ? 'sotto la fascia consigliata' : tone === 'high' ? 'sopra la fascia consigliata' : 'nella fascia consigliata';
        const fill = h('span', { class: 'pb-fill', style: '--i:' + i });
        fills.push([fill, Math.max(3, v / max * 100)]);
        plot.append(h('div', { class: 'pb-row ' + tone, role: 'img', 'aria-label': `${m}: ${v} serie a settimana, ${what}` },
          h('span', { class: 'pb-l' }, m),
          h('span', { class: 'pb-track' }, fill),
          h('span', { class: 'pb-v num' }, String(v))));
      });
      plot.append(h('div', { class: 'pb-axis', 'aria-hidden': 'true' }, h('span', { class: 'pb-tick lo' }, String(LO)), h('span', { class: 'pb-tick hi' }, String(HI))));
      card.append(plot);
      // larghezza finale subito; la barra "cresce" scoprendosi con clip-path (angoli arrotondati intatti, come sul sito)
      fills.forEach(([f, w]) => { f.style.width = w + '%'; });
      if (animate) { plot.classList.add('pb-pre'); requestAnimationFrame(() => requestAnimationFrame(() => plot.classList.remove('pb-pre'))); }
    }

    if (missing.length) {
      card.append(h('p', { class: 'pb-foot' }, ic('info', 16),
        h('span', {}, h('span', { class: 'pb-foot-k' }, 'Non allenati: '), list(missing))));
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

  function adherence() {
    const data = adherenceData();
    if (!data || data.days.length < 2) return null;
    const { days } = data;
    const done = days.filter(d => d.done).length, tot = days.length;
    const pct = Math.round(done / tot * 100);
    const dm = d => d.getDate() + ' ' + App.fmt.date(d, { month: 'short' }).replace('.', '');
    const firstD = days[0].date;

    // puntini raggruppati per settimana (dal più vecchio al più recente)
    const weeks = [];
    days.forEach(d => {
      const wk = Store.dayKey(Store.startOfWeek(d.date));
      if (!weeks.length || weeks[weeks.length - 1].k !== wk) weeks.push({ k: wk, items: [] });
      weeks[weeks.length - 1].items.push(d);
    });
    let n = 0;
    const dots = h('div', { class: 'pb-dots', role: 'list', 'aria-label': 'Giorni previsti, dal più vecchio al più recente' },
      weeks.map(w => h('div', { class: 'pb-wk', role: 'presentation' }, w.items.map(d => h('span', {
        class: 'pb-dot' + (d.done ? ' on' : ''), role: 'listitem', style: '--i:' + (n++),
        title: `${DAYS[d.date.getDay()]} ${dm(d.date)}${d.name ? ' · ' + d.name : ''}: ${d.done ? 'fatto' : 'saltato'}`,
        'aria-label': `${DAYS[d.date.getDay()]} ${dm(d.date)}: ${d.done ? 'fatto' : 'saltato'}`
      })))));

    return h('section', { class: 'plan-card pb-card pb-adh', 'aria-label': 'Piano rispettato' },
      h('div', { class: 'pb-head' },
        h('div', { class: 'pb-ttl' },
          h('h2', { class: 'pb-title' }, 'Piano rispettato'),
          h('div', { class: 'pb-sub' }, `Dal ${dm(firstD)} a ieri`)),
        h('div', { class: 'pb-pct num', 'aria-hidden': 'true' }, pct + '%')),
      h('div', { class: 'pb-big' },
        h('span', { class: 'pb-big-n num' }, String(done)),
        h('span', { class: 'pb-big-t' }, ` su ${tot} allenamenti`),
        h('span', { class: 'pb-sr' }, ` (${pct}%)`)),
      dots,
      h('div', { class: 'pb-dots-leg', 'aria-hidden': 'true' },
        h('span', {}, h('i', { class: 'pb-dot on' }), 'fatto'),
        h('span', {}, h('i', { class: 'pb-dot' }), 'saltato')));
  }

  window.PlanBalance = { muscles, adherence };
})();
