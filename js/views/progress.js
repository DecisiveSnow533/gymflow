/* GymFlow — vista Progressi v5 "moderno" (stile Revolut / Apple Fitness): hero scura con grafico ad area e scrub, tessere 2x2 con sparkline,
   record, muscoli, costanza, peso. Tab: Panoramica · Esercizi · Storico. Espone anche window.GFProgress (usato dalla Home). */
(function () {
  const h = App.h, fmt = App.fmt;
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const DAY = 864e5;
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------- formattazione ----------
  const num = (v, d = 1) => fmt.num(v, d);
  /** peso in unità utente, senza unità */
  const W = kg => num(Store.toDisplay(kg), 2);
  const WU = kg => W(kg) + ' ' + Store.unit();
  /** come WU ma compatto per valori enormi (nelle tessere strette) */
  const WUc = kg => { const v = Store.toDisplay(kg); return v >= 100000 ? num(v / 1000, 1) + 'k ' + Store.unit() : WU(kg); };
  function vol(kg) {
    const v = Store.toDisplay(kg);
    return (v >= 100000 ? num(v / 1000, 0) + 'k' : num(v, 0)) + ' ' + Store.unit();
  }
  function relDate(d) {
    d = new Date(d);
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const d0 = new Date(d); d0.setHours(0, 0, 0, 0);
    const diff = Math.round((t0 - d0) / DAY);
    if (diff === 0) return 'Oggi';
    if (diff === 1) return 'Ieri';
    if (diff > 1 && diff < 7) return cap(fmt.date(d, { weekday: 'long' }));
    return cap(fmt.date(d, { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', ''));
  }
  const dayShort = d => fmt.date(d, { day: 'numeric', month: 'short' }).replace('.', '');
  const timeOf = d => new Date(d).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const workSets = e => e.sets.filter(x => x.done !== false && x.type !== 'warmup');
  const sessionVol = s => s.volume != null ? s.volume : Store.sessionVolume(s);
  const sessionSetCount = s => s.entries.reduce((t, e) => t + workSets(e).length, 0);
  const sessions = () => Store.state.sessions || [];
  const startOfDay = d => { d = new Date(d); d.setHours(0, 0, 0, 0); return d; };

  // ---------- componenti condivisi ----------
  const ic = (n, s) => h('span', { class: 'icon', html: App.icon(n, s || 20) });
  /** squircle 40px con icona lineare (stile Revolut) */
  const circ = (n, cls) => h('span', { class: 'prog-ic' + (cls ? ' ' + cls : '') }, ic(n, cls === 'lg' ? 24 : 20));
  /** tag con trophy sottile */
  const tag = label => h('span', { class: 'prog-tag' }, ic('trophy', 12), label);
  /** sezione: titolo 20/700 (+ extra a destra) e contenuto */
  function sect(title, extra, ...kids) {
    return h('section', { class: 'prog-sect' },
      h('div', { class: 'prog-sect-head' }, h('h2', { class: 'prog-h2' }, title), extra || null),
      ...kids);
  }

  /** anima un numero (count-up 600ms easeOut). render(v) → html. Riparte dal valore mostrato in precedenza. */
  function countUp(el, to, render, animate, dur) {
    cancelAnimationFrame(el._raf);
    const from = el._cu == null ? 0 : el._cu;
    if (animate === false || reduced() || from === to) { el.innerHTML = render(to); el._cu = to; return; }
    const t0 = performance.now(), D = dur || 600;
    el.innerHTML = render(from);
    const step = now => {
      const p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3), v = from + (to - from) * e;
      el._cu = p < 1 ? v : to;
      el.innerHTML = render(p < 1 ? v : to);
      if (p < 1 && el.isConnected) el._raf = requestAnimationFrame(step); else el._cu = to;
    };
    el._raf = requestAnimationFrame(step);
  }
  /** chip % rispetto al periodo precedente */
  function deltaPct(cur, prev) {
    if (prev == null || (!prev && !cur)) return null;
    let cls = 'delta', txt, arrow = null;
    if (!prev) { cls += ' up'; txt = 'Nuovo'; arrow = 'arrow-up'; }
    else {
      const r = Math.round((cur - prev) / prev * 100);
      if (r === 0) txt = '0%';
      else { cls += r > 0 ? ' up' : ' down'; txt = (r > 0 ? '+' : '−') + Math.abs(r) + '%'; arrow = r > 0 ? 'arrow-up' : 'arrow-down'; }
    }
    return h('span', { class: cls }, arrow ? h('span', { class: 'icon', html: App.icon(arrow, 12) }) : null, txt);
  }
  /** chip variazione assoluta (neutro: per il peso non esiste "meglio" o "peggio") */
  function deltaAbs(d, unit) {
    if (d == null) return null;
    const flat = Math.abs(d) < 0.05;
    return h('span', { class: 'delta' }, flat ? null : h('span', { class: 'icon', html: App.icon(d > 0 ? 'arrow-up' : 'arrow-down', 12) }), flat ? 'Stabile' : `${d > 0 ? '+' : '−'}${num(Math.abs(d), 1)} ${unit}`);
  }
  const plain = html => String(html).replace('<small>', ' ').replace('</small>', '');

  function sessionRow(s, onTap) {
    const row = h('div', { class: 'prog-row', role: 'button', tabindex: '0' },
      circ('dumbbell'),
      h('div', { class: 'prog-row-main' },
        h('div', { class: 'prog-row-title' }, h('span', { class: 'prog-row-name' + (s.prs && s.prs.length ? ' one' : '') }, s.name || 'Allenamento'), s.prs && s.prs.length ? tag('Record') : null),
        h('div', { class: 'prog-row-sub' }, h('span', {}, `${relDate(s.date)} · ${fmt.dur(s.durationSec || 0)}`))),
      h('div', { class: 'prog-row-tr' }, h('span', { class: 'num prog-row-val' }, vol(sessionVol(s))), h('span', { class: 'icon prog-chev', html: App.icon('chevron-right', 16) })));
    const go = () => (onTap || sessionSheet)(s);
    row.addEventListener('click', go);
    row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    return row;
  }

  // Il dettaglio di un allenamento ora è il riepilogo completo (stessa schermata di fine allenamento, con le percentuali)
  function sessionSheet(s) { App.navigate('workout', { summary: s.id }); }

  function sessionSheetOld(s) {   // vecchia scheda di dettaglio, non più usata
    const prs = new Set(s.prs || []);
    const tiles = h('div', { class: 'prog-sd-tiles' },
      [['Durata', fmt.dur(s.durationSec || 0)], ['Carico', vol(sessionVol(s))], ['Serie', String(sessionSetCount(s))], ['Record', String(prs.size)]]
        .map(([l, v]) => h('div', { class: 'prog-sd-tile' }, h('div', { class: 'num prog-sd-val' }, v), h('div', { class: 'prog-sd-lab' }, l))));
    const body = h('div', { class: 'prog-sd' },
      h('div', { class: 'muted prog-sd-date' }, cap(fmt.date(s.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + ' · ' + timeOf(s.date)),
      tiles,
      s.entries.map(e => {
        const ex = Store.exercise(e.exId);
        let n = 0;
        return h('div', { class: 'prog-sd-ex' },
          h('div', { class: 'prog-sd-exhead' },
            h('div', { class: 'prog-sd-exname' }, ex.name),
            prs.has(e.exId) ? tag('Record') : null),
          e.sets.filter(x => x.done !== false).map(x => {
            const warm = x.type === 'warmup';
            if (!warm) n++;
            return h('div', { class: 'prog-sd-set' + (warm ? ' warm' : '') },
              h('span', { class: 'prog-sd-n' }, warm ? 'R' : String(n)),
              h('span', { class: 'num' }, x.sec && !x.reps ? (x.weight ? `${W(x.weight)} ${Store.unit()} × ` : '') + fmt.time(x.sec) : `${W(x.weight || 0)} ${Store.unit()} × ${x.reps}`),
              warm ? h('span', { class: 'muted prog-sd-tag' }, 'riscaldamento') : null);
          }),
          e.note ? h('div', { class: 'muted prog-sd-note' }, e.note) : null);
      }),
      s.note ? h('div', { class: 'prog-sd-note-box' }, s.note) : null);
    App.sheet({
      title: s.name || 'Allenamento', body,
      actions: [
        {
          label: 'Elimina allenamento', kind: 'danger', onClick: close => {
            App.confirm({ title: 'Eliminare l\'allenamento?', message: 'Verrà rimosso dallo storico e dai grafici. L\'operazione non si può annullare.', confirmLabel: 'Elimina', danger: true })
              .then(ok => { if (ok) { Store.deleteSession(s.id); close(); App.toast('Allenamento eliminato'); } });
            return false;
          }
        },
        { label: 'Chiudi', kind: 'ghost' }
      ]
    });
  }

  function emptyState(opts) {
    opts = opts || {};
    const bare = opts.actions === false;
    return h('div', { class: 'prog-card prog-empty' },
      circ(opts.icon || 'chart', 'lg'),
      h('div', { class: 'prog-empty-title' }, opts.title || 'Ancora niente da mostrare'),
      h('p', {}, opts.text || 'Il tuo primo allenamento stabilirà i tuoi primi record. Vuoi dare un\'occhiata con dei dati di esempio?'),
      bare ? null : h('div', { class: 'prog-empty-actions' },
        h('button', { class: 'prog-btn', type: 'button', onClick: () => App.navigate('workout') }, ic('play', 18), h('span', {}, 'Inizia un allenamento')),
        window.GF_DEMO ? h('button', { class: 'prog-btn ghost', type: 'button', onClick: () => { GF_DEMO.load(); App.toast('Dati demo caricati'); } }, 'Carica dati demo') : null));
  }

  window.GFProgress = { sessionSheet, sessionRow, relDate, vol, W, WU, emptyState };

  // ---------- peso corporeo ----------
  function weightSheet() {
    const bw = (Store.state.bodyweight || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const key = Store.dayKey();
    const todayE = bw.find(b => b.date === key);
    const base = todayE || bw[bw.length - 1];
    const input = h('input', { class: 'input num prog-bw-input', type: 'text', inputMode: 'decimal', value: base ? String(Math.round(Store.toDisplay(base.kg) * 10) / 10).replace('.', ',') : '', placeholder: '0,0', 'aria-label': 'Peso' });
    const adj = dv => { const v = (parseFloat(String(input.value).replace(',', '.')) || (base ? Store.toDisplay(base.kg) : Store.toDisplay(70))) + dv; input.value = String(Math.round(v * 10) / 10).replace('.', ','); };
    const body = h('div', { class: 'prog-bw-sheet' },
      h('div', { class: 'field' }, h('label', {}, `Peso di oggi (${Store.unit()})`),
        h('div', { class: 'stepper prog-bw-stepper' },
          h('button', { type: 'button', 'aria-label': 'Diminuisci', onClick: () => adj(-0.1) }, '−'), input,
          h('button', { type: 'button', 'aria-label': 'Aumenta', onClick: () => adj(0.1) }, '+'))),
      h('p', { class: 'muted prog-bw-hint' }, 'Una misura al giorno: se esiste già, viene aggiornata. Meglio al mattino, a digiuno.'));
    App.sheet({
      title: 'Registra il peso', body,
      actions: [{
        label: 'Salva', kind: 'primary', onClick: () => {
          const kg = Store.fromDisplay(input.value);
          if (!(kg >= 20 && kg <= 400)) { App.toast('Inserisci un peso valido', { kind: 'error' }); return false; }
          const list = Store.state.bodyweight, i = list.findIndex(b => b.date === key);
          const entry = { date: key, kg: Math.round(kg * 100) / 100 };
          if (i >= 0) list[i] = entry; else list.push(entry);
          list.sort((a, b) => a.date.localeCompare(b.date));
          Store.save('change'); App.haptic();
        }
      }, { label: 'Annulla', kind: 'ghost' }]
    });
    setTimeout(() => { try { input.focus(); input.select(); } catch (e) { /* */ } }, 350);
  }

  function buildWeight(animate) {
    const bw = (Store.state.bodyweight || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const key = Store.dayKey();
    const logged = bw.length && bw[bw.length - 1].date === key;
    const card = h('div', { class: 'prog-card prog-bw' });
    const btn = h('button', { class: 'prog-btn sec prog-bw-btn', type: 'button', onClick: weightSheet }, ic(logged ? 'edit' : 'plus', 18), h('span', {}, logged ? 'Aggiorna il peso di oggi' : 'Registra peso'));
    if (!bw.length) {
      card.append(h('p', { class: 'prog-sect-empty' }, 'Registra il tuo peso ogni tanto: qui vedrai come cambia nel tempo.'), btn);
      return sect('Peso corporeo', null, card);
    }
    const unit = Store.unit();
    const last = bw[bw.length - 1];
    let win = bw.filter(b => new Date(b.date + 'T12:00:00').getTime() >= Date.now() - 90 * DAY);
    if (win.length < 2) win = bw.slice(-12);
    win = win.slice(-60);
    const first = win[0];
    const d = win.length > 1 ? Store.toDisplay(last.kg) - Store.toDisplay(first.kg) : null;
    const lab = h('span', { class: 'prog-bw-lab' }, 'Ultima misura · ' + relDate(last.date + 'T12:00:00'));
    const numEl = h('div', { class: 'big-num prog-bw-val' });
    const deltaBox = h('div', { class: 'prog-bw-delta' }, d != null ? [deltaAbs(d, unit), h('span', { class: 'muted prog-vs' }, 'dal ' + dayShort(first.date + 'T12:00:00'))] : null);
    const renderW = v => `${num(v, 1)}<small>${unit}</small>`;
    card.append(lab, h('div', { class: 'prog-bw-top' }, numEl, deltaBox));
    countUp(numEl, Store.toDisplay(last.kg), renderW, animate);
    if (bw.length > 1) {
      const chart = h('div', { class: 'prog-chart prog-bw-chart' });
      card.append(chart);
      Charts.area(chart, win.map(b => ({ x: new Date(b.date + 'T12:00:00'), y: Store.toDisplay(b.kg) })), {
        height: 170, unit, animate, format: v => num(v, 1) + ' ' + unit,
        onScrub: p => {
          const t = lab.parentNode && lab;
          if (p) { cancelAnimationFrame(numEl._raf); numEl._cu = p.y; numEl.innerHTML = renderW(p.y); if (t) t.textContent = cap(fmt.date(p.x, { weekday: 'short', day: 'numeric', month: 'long' }).replace('.', '')); deltaBox.style.visibility = 'hidden'; }
          else { if (t) t.textContent = 'Ultima misura · ' + relDate(last.date + 'T12:00:00'); deltaBox.style.visibility = ''; countUp(numEl, Store.toDisplay(last.kg), renderW, true, 350); }
        }
      });
    } else card.append(h('p', { class: 'hint prog-hint' }, 'Registra il peso anche in altri giorni per vedere l\'andamento.'));
    card.append(btn);
    return sect('Peso corporeo', null, card);
  }

  // ---------- analisi per periodo ----------
  const PER = {
    '1S': { n: 7, b: 1, name: 'ultimi 7 giorni', vs: 'vs 7 giorni prima' },
    '1M': { n: 10, b: 3, name: 'ultimi 30 giorni', vs: 'vs 30 giorni prima' },
    '3M': { n: 13, b: 7, name: 'ultimi 3 mesi', vs: 'vs 3 mesi prima' },
    'all': { name: 'dall\'inizio', vs: '' }
  };
  const PERIODS = [['1S', '1S'], ['1M', '1M'], ['3M', '3M'], ['all', 'Tutto']];
  const timeRender = v => v >= 60 ? num(v / 60, 1) + '<small>h</small>' : Math.round(v) + '<small>min</small>';
  const METRICS = {
    load: { tab: 'Carico', long: 'Carico totale', render: v => (v >= 10000 ? num(v / 1000, 1) + 'k' : num(v, 0)) + `<small>${Store.unit()}</small>` },
    count: { tab: 'Allenamenti', long: 'Allenamenti', render: v => Math.round(v) + `<small>${Math.round(v) === 1 ? 'allenamento' : 'allenamenti'}</small>` },
    time: { tab: 'Tempo', long: 'Tempo in palestra', render: timeRender }
  };
  let lastPeriod = '1M', lastMetric = 'load', lastExMetric = 'e1';
  const TABS = [['overview', 'Panoramica'], ['exercises', 'Esercizi'], ['history', 'Storico']];

  /** finestra a ritroso da oggi, divisa in n bucket da b giorni; totali anche del periodo precedente (stessa lunghezza) */
  function analyze(pid) {
    const all = sessions(), t0 = startOfDay(new Date());
    let n, b;
    if (pid === 'all') {
      const first = all.length ? startOfDay(Math.min(...all.map(s => +new Date(s.date)))) : t0;
      const span = Math.round((t0 - first) / DAY) + 1;
      b = span <= 14 ? 1 : span <= 140 ? 7 : 30;
      n = Math.max(2, Math.ceil(span / b));
    } else { n = PER[pid].n; b = PER[pid].b; }
    const start = new Date(t0); start.setDate(start.getDate() - (n * b - 1));
    const mk = () => ({ load: 0, count: 0, time: 0, sets: 0, prs: 0 });
    const buckets = [];
    for (let i = 0; i < n; i++) {
      const d0 = new Date(start); d0.setDate(d0.getDate() + i * b);
      const d1 = new Date(d0); d1.setDate(d1.getDate() + b - 1);
      buckets.push(Object.assign(mk(), { d0, d1, label: b === 1 ? cap(fmt.date(d0, { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '')) : `${dayShort(d0)} – ${dayShort(d1)}` }));
    }
    const cur = mk(), prev = mk(), inWin = [];
    all.forEach(s => {
      const idx = Math.round((startOfDay(s.date) - start) / DAY);
      const add = (o) => { o.load += sessionVol(s); o.count += 1; o.time += (s.durationSec || 0) / 60; o.sets += sessionSetCount(s); o.prs += (s.prs || []).length; };
      if (idx >= 0 && idx < n * b) { add(cur); add(buckets[Math.floor(idx / b)]); inWin.push(s); }
      else if (idx < 0 && idx >= -n * b) add(prev);
    });
    [cur, prev].concat(buckets).forEach(o => { o.load = Store.toDisplay(o.load); });
    return { n, b, start, buckets, cur, prev: pid === 'all' ? null : prev, sessions: inWin };
  }

  // ---------- hero con grafico principale ----------
  function buildHero(st) {
    const labEl = h('span', { class: 'prog-hero-lab' });
    const subEl = h('span', { class: 'hd-sub prog-hero-sub' });
    const numEl = h('div', { class: 'big-num prog-hero-num' });
    const deltaBox = h('div', { class: 'prog-hero-delta' });
    const chartEl = h('div', { class: 'prog-hero-chart' });
    const chips = Object.keys(METRICS).map(k => h('button', { type: 'button', class: 'prog-mchip', 'data-k': k, onClick: () => { if (lastMetric !== k) { lastMetric = k; numEl._cu = null; update(true); } } }, METRICS[k].tab));
    const pills = h('div', { class: 'pills prog-hero-pills' }, PERIODS.map(([id, l]) =>
      h('button', { type: 'button', 'data-p': id, onClick: () => { if (st.period !== id) { st.period = lastPeriod = id; update(true); st.onPeriod(); } } }, l)));
    const el = h('div', { class: 'hero-dark prog-hero' },
      h('div', { class: 'prog-hero-head' }, labEl, subEl),
      h('div', { class: 'prog-hero-numrow' }, numEl, deltaBox),
      h('div', { class: 'prog-mchips' }, chips),
      chartEl, pills);

    function update(animate) {
      const M = METRICS[lastMetric], A = analyze(st.period);
      st.A = A;
      chips.forEach(c => c.classList.toggle('active', c.dataset.k === lastMetric));
      pills.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.p === st.period));
      const total = A.cur[lastMetric], prev = A.prev ? A.prev[lastMetric] : null;
      const sub = A.cur.count ? PER[st.period].name : 'Nessun allenamento ' + PER[st.period].name.replace('ultimi', 'negli ultimi').replace('dall\'inizio', 'ancora');
      labEl.textContent = M.long; subEl.textContent = sub;
      countUp(numEl, total, M.render, animate);
      deltaBox.style.visibility = '';
      deltaBox.replaceChildren();
      const dEl = deltaPct(total, prev);
      if (dEl) deltaBox.append(dEl, h('span', { class: 'hd-sub prog-vs' }, PER[st.period].vs));
      const data = A.buckets.map(b => ({ x: b.d0, y: b[lastMetric], label: b.label }));
      Charts.area(chartEl, data, {
        dark: true, zero: true, height: 196, animate, format: v => plain(M.render(v)),
        xFormat: d => dayShort(d),
        onScrub: p => {
          if (p) { cancelAnimationFrame(numEl._raf); numEl._cu = p.y; numEl.innerHTML = M.render(p.y); labEl.textContent = p.label; subEl.textContent = M.long; deltaBox.style.visibility = 'hidden'; }
          else { labEl.textContent = M.long; subEl.textContent = sub; deltaBox.style.visibility = ''; countUp(numEl, total, M.render, true, 350); }
        }
      });
    }
    return { el, update };
  }

  // ---------- tessere 2x2 ----------
  const STAT_DEFS = [
    { key: 'count', icon: 'dumbbell', label: 'Allenamenti', render: v => String(Math.round(v)) },
    { key: 'sets', icon: 'layers', label: 'Serie totali', render: v => String(Math.round(v)) },
    { key: 'time', icon: 'clock', label: 'Tempo in palestra', render: timeRender },
    { key: 'prs', icon: 'trophy', label: 'Record', render: v => String(Math.round(v)) }
  ];
  /** foglio con il grafico di una statistica (Allenamenti, Serie totali, Tempo, Record) e scelta del periodo */
  function statSheet(d, period) {
    let pid = period || lastPeriod;
    const numEl = h('div', { class: 'prog-sd-num num' });
    const subEl = h('div', { class: 'prog-sd-sub' });
    const chartEl = h('div', { class: 'prog-sd-chart' });
    const footEl = h('div', { class: 'prog-sd-foot' });
    const pills = h('div', { class: 'pills prog-sd-pills' }, PERIODS.map(([id, l]) =>
      h('button', { type: 'button', 'data-p': id, onClick: () => { if (pid !== id) { pid = id; App.haptic && App.haptic(6); upd(true); } } }, l)));
    const body = h('div', { class: 'prog-sd' }, numEl, subEl, chartEl, pills, footEl);
    const avgFmt = v => d.key === 'time' ? plain(timeRender(v)) : num(v, v > 0 && v < 10 ? 1 : 0);
    function upd(animate) {
      const A = analyze(pid), k = d.key, total = A.cur[k];
      pills.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.p === pid));
      const idle = () => {
        numEl.innerHTML = d.render(total);
        subEl.replaceChildren(h('span', {}, cap(PER[pid].name)));
        const dEl = A.prev ? deltaPct(total, A.prev[k]) : null;
        if (dEl) subEl.append(dEl, h('span', { class: 'prog-vs' }, PER[pid].vs));
      };
      idle();
      Charts.area(chartEl, A.buckets.map(b => ({ x: b.d0, y: b[k], label: b.label })), {
        zero: true, height: 200, animate, format: v => plain(d.render(v)), xFormat: dt => dayShort(dt),
        onScrub: p => { if (p) { numEl.innerHTML = d.render(p.y); subEl.replaceChildren(h('span', {}, p.label)); } else idle(); }
      });
      // media a settimana sul periodo (per "1S" il totale è già la settimana)
      const days = A.n * A.b;
      footEl.textContent = A.cur.count && days >= 14 ? `In media ${avgFmt(total / (days / 7))} a settimana` : '';
    }
    App.sheet({ title: d.label, body });
    requestAnimationFrame(() => upd(true));
  }

  function buildStats(st) {
    const cards = STAT_DEFS.map(d => {
      const num_ = h('div', { class: 'prog-stat-val' }), delta = h('div', { class: 'prog-stat-delta' }), sp = h('div', { class: 'prog-spark' });
      const el = h('div', { class: 'prog-card prog-stat', role: 'button', tabindex: '0', 'aria-label': d.label + ': apri il grafico' },
        h('div', { class: 'prog-stat-top' }, circ(d.icon), delta),
        h('div', { class: 'prog-stat-main' }, num_, h('div', { class: 'prog-stat-lab' }, d.label, h('span', { html: App.icon('chevron-right', 14) }))), sp);
      const open = () => { App.haptic && App.haptic(6); statSheet(d, st && st.period); };
      el.addEventListener('click', open);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      return { d, el, num: num_, delta, sp };
    });
    const el = h('div', { class: 'prog-stats' }, cards.map(c => c.el));
    function update(A, animate) {
      cards.forEach(c => {
        const k = c.d.key;
        countUp(c.num, A.cur[k], c.d.render, animate);
        c.delta.replaceChildren();
        const dEl = A.prev ? deltaPct(A.cur[k], A.prev[k]) : null;
        if (dEl) c.delta.append(dEl);
        Charts.spark(c.sp, A.buckets.map(b => b[k]), { height: 38, zero: true, animate });
      });
    }
    return { el, update };
  }

  // ---------- record personali ----------
  /** per ogni esercizio con storico: miglior serie (forza stimata massima; a corpo libero: max ripetizioni) */
  function recordList() {
    const recentCut = Date.now() - 14 * DAY, fresh = new Set();
    sessions().forEach(s => { if (s.prs && new Date(s.date).getTime() >= recentCut) s.prs.forEach(id => fresh.add(id)); });
    const best = {};
    sessions().forEach(s => s.entries.forEach(e => workSets(e).forEach(x => {
      if (x.sec && !x.reps) {   // serie a tempo: la più lunga
        const o = best[e.exId] || (best[e.exId] = { id: e.exId, e1: 0, w: 0, reps: 0, date: '', bwReps: 0, bwDate: '' });
        if (!o.sec || x.sec > o.sec || (x.sec === o.sec && s.date > o.secDate)) { o.sec = x.sec; o.secDate = s.date; }
        return;
      }
      if (!x.reps) return;
      const o = best[e.exId] || (best[e.exId] = { id: e.exId, e1: 0, w: 0, reps: 0, date: '', bwReps: 0, bwDate: '' });
      const e1 = Store.est1RM(x.weight, x.reps);
      if (x.weight) { if (e1 > o.e1 + 1e-6 || (Math.abs(e1 - o.e1) <= 1e-6 && s.date > o.date)) { o.e1 = e1; o.w = x.weight; o.reps = x.reps; o.date = s.date; } }
      else if (x.reps > o.bwReps || (x.reps === o.bwReps && s.date > o.bwDate)) { o.bwReps = x.reps; o.bwDate = s.date; }
    })));
    return Object.values(best).map(o => {
      if (!o.e1 && !o.bwReps && o.sec) return { id: o.id, t: true, sec: o.sec, e1: 0, reps: 0, date: o.secDate, isNew: fresh.has(o.id) };
      const bw = !o.e1;   // solo corpo libero
      return { id: o.id, bw, e1: o.e1, w: o.w, reps: bw ? o.bwReps : o.reps, date: bw ? o.bwDate : o.date, isNew: fresh.has(o.id) };
    }).filter(o => o.reps > 0 || o.t).sort((a, b) => b.date.localeCompare(a.date) || b.e1 - a.e1);
  }

  function buildRecords() {
    const all = recordList(), rows = all.slice(0, 3);
    let wrap;
    const link = all.length ? h('button', { class: 'prog-link', type: 'button', onClick: () => wrap.dispatchEvent(new CustomEvent('prog-tab', { bubbles: true, detail: { tab: 'exercises' } })) }, 'Vedi tutti') : null;
    if (!rows.length) { wrap = sect('Record', link, h('div', { class: 'prog-card' }, h('p', { class: 'prog-sect-empty' }, 'Il tuo primo allenamento stabilirà i tuoi primi record.'))); return wrap; }
    wrap = sect('Record', link, h('div', { class: 'prog-list' }, rows.map(o => {
      const ex = Store.exercise(o.id);
      const row = h('div', { class: 'prog-row', role: 'button', tabindex: '0' },
        circ('trophy'),
        h('div', { class: 'prog-row-main' },
          h('div', { class: 'prog-row-title' }, h('span', { class: 'prog-row-name' }, ex.name)),
          h('div', { class: 'prog-row-sub' }, h('span', {}, o.t ? 'A tempo' : o.bw ? 'Corpo libero' : 'Forza stimata ' + num(Store.toDisplay(o.e1), 1) + ' ' + Store.unit()))),
        h('div', { class: 'prog-best' },
          h('span', { class: 'num prog-best-val' }, o.t ? fmt.time(o.sec) : o.bw ? `${o.reps} rip.` : `${W(o.w)} ${Store.unit()} × ${o.reps}`),
          o.isNew ? tag('Nuovo') : h('span', { class: 'prog-best-lab' }, relDate(o.date))));
      const open = () => row.dispatchEvent(new CustomEvent('prog-ex', { bubbles: true, detail: { id: o.id } }));
      row.addEventListener('click', open);
      row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      return row;
    })));
    return wrap;
  }

  // ---------- panoramica ----------
  function renderOverview(box, st, animate) {
    const all = sessions();
    if (!all.length) {
      box.append(emptyState(), buildWeight(animate));
      return;
    }
    st.period = lastPeriod;
    const hero = buildHero(st), stats = buildStats(st);
    box.append(hero.el);
    if (all.length < 3) box.append(h('p', { class: 'hint prog-hint' }, 'Completa qualche altro allenamento e i grafici prenderanno forma.'));
    box.append(stats.el, buildRecords());

    // muscoli (barre orizzontali, sul periodo scelto)
    const muscleSub = h('span', { class: 'prog-sect-sub' });
    const muscleEl = h('div', { class: 'prog-muscles' });
    box.append(sect('Muscoli allenati', muscleSub, h('div', { class: 'prog-card' }, muscleEl)));

    // costanza: ultime 12 settimane
    const thisMon = Store.startOfWeek();
    const wkStart = new Date(thisMon); wkStart.setDate(wkStart.getDate() - 11 * 7);
    const heatMap = {};
    let days = 0;
    all.forEach(s => {
      if (new Date(s.date) < wkStart) return;
      const k = Store.dayKey(s.date);
      if (!heatMap[k]) days++;
      heatMap[k] = (heatMap[k] || 0) + Store.toDisplay(sessionVol(s));
    });
    const heatEl = h('div', { class: 'prog-chart' });
    const legend = h('div', { class: 'prog-heat-leg' }, h('span', {}, 'Meno'), [0, .3, .52, .76, 1].map(o => h('i', { style: o ? { background: 'var(--accent)', opacity: String(o) } : { background: 'var(--fill)' } })), h('span', {}, 'Più'));
    box.append(sect('Giorni di allenamento', h('span', { class: 'prog-sect-sub' }, `${days} ${days === 1 ? 'giorno' : 'giorni'} in 12 settimane`), h('div', { class: 'prog-card' }, heatEl, legend)));
    Charts.heat(heatEl, heatMap, { weeks: 12, unit: Store.unit(), animate, emptyText: 'Nessun dato' });

    box.append(buildWeight(animate));

    function drawMuscles(animate_) {
      const byMuscle = {};
      st.A.sessions.forEach(s => s.entries.forEach(e => { const m = Store.exercise(e.exId).muscle || 'Altro'; byMuscle[m] = (byMuscle[m] || 0) + workSets(e).length; }));
      let list = Object.entries(byMuscle).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
      if (list.length > 6) { const rest = list.slice(5).reduce((t, [, v]) => t + v, 0); list = list.slice(0, 5).concat([['Altri', rest]]); }
      muscleSub.textContent = PER[st.period].name;
      if (!list.length) { muscleEl.innerHTML = ''; muscleEl.append(h('p', { class: 'prog-sect-empty' }, 'Nessun allenamento in questo periodo. Prova con un intervallo più ampio.')); return; }
      Charts.hbar(muscleEl, list.map(([m, v], i) => ({ label: m, value: v, color: m === 'Altri' ? 'var(--fg-3)' : undefined })), { animate: animate_ });
    }
    st.onPeriod = () => { stats.update(st.A, true); drawMuscles(true); };
    hero.update(animate);
    stats.update(st.A, animate);
    drawMuscles(animate);
  }

  // ---------- esercizi ----------
  function exerciseIndex() {
    const idx = {};
    sessions().slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(s => s.entries.forEach(e => {
      const ws = workSets(e);
      if (!ws.length) return;
      const o = idx[e.exId] || (idx[e.exId] = { id: e.exId, count: 0, last: '', w: 0, e1: 0, series: [], reps: [], wts: [], secs: [], t: false });
      o.count++;
      if (s.date > o.last) o.last = s.date;
      let se = 0, sr = 0, sw = 0, ss = 0;
      ws.forEach(x => { o.w = Math.max(o.w, x.weight || 0); o.e1 = Math.max(o.e1, Store.est1RM(x.weight, x.reps)); se = Math.max(se, Store.est1RM(x.weight, x.reps)); sr = Math.max(sr, x.reps || 0); sw = Math.max(sw, x.weight || 0); ss = Math.max(ss, x.sec || 0); });
      o.series.push(se); o.reps.push(sr); o.wts.push(Store.toDisplay(sw)); o.secs.push(ss);
      if (ss && !sr) o.t = true;
    }));
    return Object.values(idx);
  }

  function renderExerciseList(box, st, onOpen) {
    const items = exerciseIndex();
    if (!items.length) { box.append(emptyState()); return; }
    const search = h('div', { class: 'prog-search' },
      h('span', { class: 'icon', html: App.icon('search', 18) }),
      h('input', { class: 'input', type: 'search', placeholder: 'Cerca esercizio', value: st.q, 'aria-label': 'Cerca esercizio' }));
    const listBox = h('div', {});
    box.append(search, listBox);
    function draw() {
      listBox.innerHTML = '';
      const q = st.q.trim().toLowerCase();
      const rows = items.map(o => Object.assign({ ex: Store.exercise(o.id) }, o))
        .filter(o => !q || o.ex.name.toLowerCase().includes(q) || (o.ex.muscle || '').toLowerCase().includes(q))
        .sort((a, b) => b.last.localeCompare(a.last));
      if (!rows.length) { listBox.append(emptyState({ icon: 'search', title: 'Nessun risultato', text: 'Prova con un altro nome o gruppo muscolare.', actions: false })); return; }
      const sparks = [];
      listBox.append(h('div', { class: 'prog-list' }, rows.map(o => {
        // andamento del peso nel tempo (peso più alto di ogni allenamento); a corpo libero: ripetizioni
        const sp = h('div', { class: 'prog-spark-sm', 'aria-hidden': 'true' });
        sparks.push([sp, (o.w ? o.wts : o.t ? o.secs : o.reps).slice(-12)]);
        const row = h('div', { class: 'prog-row', role: 'button', tabindex: '0' },
          circ(App.exIconName(o.ex)),
          h('div', { class: 'prog-row-main' }, h('div', { class: 'prog-row-title' }, h('span', { class: 'prog-row-name' }, o.ex.name)), h('div', { class: 'prog-row-sub' }, h('span', {}, `${o.ex.muscle || ''} · ${o.count} ${o.count === 1 ? 'volta' : 'volte'}`))),
          sp,
          h('div', { class: 'prog-best' }, h('span', { class: 'num prog-best-val' }, o.w ? WU(o.w) : o.t ? fmt.time(Math.max(...o.secs)) : Math.max(...o.reps) + ' rip.'), h('span', { class: 'prog-best-lab' }, 'massimo')));
        row.addEventListener('click', () => onOpen(o.id));
        row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(o.id); } });
        return row;
      })));
      sparks.forEach(([el, ys]) => Charts.spark(el, ys, { height: 30, animate: false }));
    }
    search.querySelector('input').addEventListener('input', e => { st.q = e.target.value; draw(); });
    draw();
  }

  function renderExerciseDetail(box, exId, onBack, animate) {
    const ex = Store.exercise(exId);
    const hist = Store.history(exId); // dal più recente
    const sessById = {}; sessions().forEach(s => { sessById[s.id] = s; });
    box.append(h('div', { class: 'prog-ex-head' },
      h('button', { class: 'icon-btn', 'aria-label': 'Indietro', onClick: onBack, html: App.icon('chevron-left', 22) }),
      h('div', { class: 'prog-ex-titles' }, h('h2', { class: 'prog-ex-name' }, ex.name), h('div', { class: 'muted' }, [ex.muscle, ex.equipment].filter(Boolean).join(' · ')))));
    if (!hist.length) { box.append(emptyState({ icon: 'dumbbell', title: 'Nessuna serie registrata', text: 'Quando allenerai questo esercizio troverai qui carichi, record e andamento.' })); return; }

    let chrono = hist.slice().reverse().map(x => {
      const ws = x.sets.filter(t => t.type !== 'warmup');
      const use = ws.length ? ws : x.sets;
      return { x, date: x.date, maxW: Math.max(...use.map(t => t.weight || 0)), e1: Math.max(...use.map(t => Store.est1RM(t.weight, t.reps))), maxR: Math.max(...use.map(t => t.reps || 0)), maxS: Math.max(...use.map(t => t.sec || 0)) };
    });
    let useTime = chrono.every(c => !c.maxR) && chrono.some(c => c.maxS);    // esercizio a tempo: si segue la durata
    // storico misto (a volte a tempo, a volte a ripetizioni): il grafico segue la misura usata più spesso
    if (!useTime) {
      const nT = chrono.filter(c => !c.maxR && c.maxS).length;
      if (nT > chrono.length / 2) { useTime = true; chrono = chrono.filter(c => c.maxS); }
      else if (nT) chrono = chrono.filter(c => c.maxR);
    }
    const useReps = useTime || chrono.every(c => !c.maxW);
    const unit = Store.unit();
    const SER = useTime
      ? { sec: { tab: 'Tempo massimo', get: c => c.maxS, render: v => fmt.time(v) } }
      : useReps
      ? { reps: { tab: 'Ripetizioni massime', get: c => c.maxR, render: v => Math.round(v) + '<small>rip.</small>' } }
      : {
        e1: { tab: 'Forza stimata', get: c => Store.toDisplay(c.e1), render: v => (v >= 100000 ? num(v / 1000, 1) + 'k' : num(v, 1)) + `<small>${unit}</small>` },
        w: { tab: 'Carico massimo', get: c => Store.toDisplay(c.maxW), render: v => (v >= 100000 ? num(v / 1000, 1) + 'k' : num(v, 1)) + `<small>${unit}</small>` }
      };
    let key = useTime ? 'sec' : useReps ? 'reps' : (SER[lastExMetric] ? lastExMetric : 'e1');

    // hero
    const labEl = h('span', { class: 'prog-hero-lab' });
    const subEl = h('span', { class: 'hd-sub prog-hero-sub' }, `${chrono.length} ${chrono.length === 1 ? 'sessione' : 'sessioni'}`);
    const numEl = h('div', { class: 'big-num prog-hero-num' });
    const deltaBox = h('div', { class: 'prog-hero-delta' });
    const chartEl = h('div', { class: 'prog-hero-chart' });
    const pills = useReps ? null : h('div', { class: 'pills prog-hero-pills' }, Object.keys(SER).map(k => h('button', { type: 'button', 'data-k': k, onClick: () => { if (key !== k) { key = lastExMetric = k; upd(true); } } }, SER[k].tab)));
    box.append(h('div', { class: 'hero-dark prog-hero' },
      h('div', { class: 'prog-hero-head' }, labEl, subEl),
      h('div', { class: 'prog-hero-numrow' }, numEl, deltaBox), chartEl, pills));
    function upd(anim) {
      const M = SER[key], ys = chrono.map(M.get), last = ys[ys.length - 1];
      if (pills) pills.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.k === key));
      labEl.textContent = M.tab;
      countUp(numEl, last, M.render, anim);
      deltaBox.style.visibility = ''; deltaBox.replaceChildren();
      const dEl = ys.length > 1 ? deltaPct(last, ys[0]) : null;
      if (dEl) deltaBox.append(dEl, h('span', { class: 'hd-sub prog-vs' }, 'dalla prima volta'));
      Charts.area(chartEl, chrono.map((c, i) => ({ x: new Date(c.date), y: ys[i], label: cap(fmt.date(c.date, { day: 'numeric', month: 'long', year: 'numeric' })) })), {
        dark: true, height: 190, animate: anim, format: v => plain(M.render(v)),
        onScrub: p => {
          if (p) { cancelAnimationFrame(numEl._raf); numEl._cu = p.y; numEl.innerHTML = M.render(p.y); deltaBox.style.visibility = 'hidden'; }
          else { deltaBox.style.visibility = ''; countUp(numEl, last, M.render, true, 350); }
        }
      });
    }
    upd(animate !== false);

    // record
    let bestW = null, bestE = null, bestV = null;
    hist.forEach(x => x.sets.forEach(t => {
      if (t.type === 'warmup') return;
      const e1 = Store.est1RM(t.weight, t.reps), v = (t.weight || 0) * (t.reps || 0);
      if (!bestW || t.weight > bestW.val) bestW = { val: t.weight || 0, date: x.date, reps: t.reps };
      if (!bestE || e1 > bestE.val) bestE = { val: e1, date: x.date };
      if (!bestV || v > bestV.val) bestV = { val: v, date: x.date, w: t.weight, reps: t.reps };
    }));
    const dshort = d => fmt.date(d, { day: 'numeric', month: 'short', year: '2-digit' }).replace('.', '');
    const rec = (icon, label, value, sub) => h('div', { class: 'prog-rec' },
      circ(icon), h('div', { class: 'prog-rec-lab' }, label), h('div', { class: 'prog-rec-val num' }, value), h('div', { class: 'prog-rec-sub' }, sub));
    if (!useReps && bestW) {
      box.append(sect('Record', null,
        h('div', { class: 'prog-card prog-recs' },
          rec('dumbbell', 'Più pesante', WUc(bestW.val), `× ${bestW.reps} · ${dshort(bestW.date)}`),
          rec('bolt', 'Forza stimata', WUc(bestE.val), dshort(bestE.date)),
          rec('target', 'Miglior serie', `${Store.toDisplay(bestV.w) >= 100000 ? num(Store.toDisplay(bestV.w) / 1000, 1) + 'k' : W(bestV.w)} × ${bestV.reps}`, `${WUc(bestV.val)} · ${dshort(bestV.date)}`))));
    }

    // ultime sessioni
    box.append(sect('Ultime volte', null, h('div', { class: 'prog-list prog-hist' }, hist.slice(0, 8).map(x => {
      const s = sessById[x.sessionId];
      const pr = s && (s.prs || []).includes(exId);
      const row = h('div', { class: 'prog-hrow', role: 'button', tabindex: '0' },
        h('div', { class: 'prog-hdate' }, h('div', { class: 'prog-hday' }, cap(fmt.date(x.date, { day: 'numeric', month: 'short' }).replace('.', ''))), h('div', { class: 'prog-hsub' }, s ? (s.name || '') : '')),
        h('div', { class: 'prog-sets' }, x.sets.map(t => h('span', { class: 'prog-pill num' + (t.type === 'warmup' ? ' warm' : '') }, t.sec && !t.reps ? (t.weight ? W(t.weight) + '×' : '') + fmt.time(t.sec) : `${W(t.weight || 0)}×${t.reps}`))),
        pr ? tag('Record') : null);
      if (s) row.addEventListener('click', () => sessionSheet(s));
      return row;
    }))));
  }

  // ---------- storico ----------
  function renderHistory(box) {
    const all = sessions().slice().sort((a, b) => b.date.localeCompare(a.date));
    if (!all.length) { box.append(emptyState()); return; }
    const groups = [];
    all.forEach(s => {
      const d = new Date(s.date);
      let g = groups[groups.length - 1];
      const key = d.getFullYear() + '-' + d.getMonth();
      if (!g || g.key !== key) { g = { key, d, items: [] }; groups.push(g); }
      g.items.push(s);
    });
    groups.forEach(g => {
      const n = g.items.length;
      box.append(sect(cap(fmt.date(g.d, { month: 'long', year: 'numeric' })), h('span', { class: 'prog-sect-sub' }, `${n} allenament${n === 1 ? 'o' : 'i'}`),
        h('div', { class: 'prog-list' }, g.items.map(s => sessionRow(s)))));
    });
  }

  // ---------- registrazione ----------
  App.registerView('progress', {
    render(container, params) {
      params = params || {};
      const st = {
        tab: TABS.some(t => t[0] === params.tab) ? params.tab : 'overview',
        period: lastPeriod, A: null, onPeriod: () => { },
        q: '', ex: params.ex || null
      };
      if (st.ex) st.tab = 'exercises';

      const seg = h('div', { class: 'pills prog-tabs', role: 'tablist' });
      const body = h('div', { class: 'prog-body' });
      container.append(h('div', { class: 'prog-top' }, h('h1', { class: 'large-title' }, 'Progressi')), seg, body);
      body.addEventListener('prog-tab', e => { st.tab = e.detail.tab; st.ex = null; draw(true); drawSeg(); window.scrollTo(0, 0); });
      body.addEventListener('prog-ex', e => { st.from = st.tab; st.tab = 'exercises'; st.ex = e.detail.id; draw(true); drawSeg(); window.scrollTo(0, 0); });
      // chiude il dettaglio di un esercizio e torna da dove lo si era aperto (Panoramica o elenco Esercizi)
      function closeDetail() { st.ex = null; if (st.from) { st.tab = st.from; st.from = null; } draw(true); drawSeg(); window.scrollTo(0, 0); }

      let drawn = false;
      function drawSeg() {
        seg.innerHTML = '';
        TABS.forEach(([id, label]) => seg.append(h('button', { type: 'button', role: 'tab', class: st.tab === id ? 'active' : '', onClick: () => { if (st.tab !== id || st.ex) { st.tab = id; st.ex = null; st.from = null; draw(true); drawSeg(); window.scrollTo(0, 0); } } }, label)));
      }
      // tiene l'URL allineato (senza nuovi eventi) così "indietro" dal riepilogo torna alla stessa tab/esercizio
      function syncHash() {
        try {
          if (!/^#\/progress(\?|$)/.test(location.hash)) return;
          const q = st.ex ? '?tab=exercises&ex=' + encodeURIComponent(st.ex) : (st.tab !== 'overview' ? '?tab=' + st.tab : '');
          if (location.hash !== '#/progress' + q) history.replaceState(history.state, '', '#/progress' + q);
        } catch (e) { /* */ }
      }
      // Indietro (Android) dal dettaglio di un esercizio: torna all'elenco invece di cambiare pagina
      let relBack = null;
      function armDetailBack() {
        if (st.tab === 'exercises' && st.ex) {
          if (!relBack) relBack = App.pushBack(() => { relBack = null; closeDetail(); });
        } else if (relBack) { const r = relBack; relBack = null; r(); }
      }
      function draw(animate) {
        syncHash();
        armDetailBack();
        body.innerHTML = '';
        body.classList.remove('prog-enter');
        if (animate && drawn) { void body.offsetWidth; body.classList.add('prog-enter'); }
        drawn = true;
        if (st.tab === 'overview') renderOverview(body, st, animate);
        else if (st.tab === 'exercises') {
          if (st.ex) renderExerciseDetail(body, st.ex, closeDetail, animate);
          else renderExerciseList(body, st, id => { st.from = null; st.ex = id; draw(true); window.scrollTo(0, 0); });
        } else renderHistory(body);
      }
      drawSeg(); draw(true);

      let raf = 0;
      const off = Store.on((s, reason) => {
        if (reason === 'active') return;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          if (!body.isConnected) return;
          // evita di perdere il testo nella ricerca: ridisegna solo se non si sta digitando
          if (st.tab === 'exercises' && !st.ex && document.activeElement && document.activeElement.type === 'search') return;
          draw(false);
        });
      });
      return () => { off(); cancelAnimationFrame(raf); if (relBack) { const r = relBack; relBack = null; r(); } };
    }
  });
})();
