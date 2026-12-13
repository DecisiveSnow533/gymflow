/* GymFlow — vista Progressi · stile v8 "Liquid" (versione 5.0, prefisso prog-).
   Testata: data + titolo grande (ripreso dalla #topbar), barra delle sezioni che resta in alto (vetro solo quando galleggia).
   Panoramica: UNA Spotlight col riepilogo del periodo (numero grande con count-up, delta, grafico bianco con scrub, metrica),
   due tessere (Serie, Record) che aprono un foglio a barre, Record, Muscoli (sagoma a opacità d'accento), Costanza (anello +
   calendario), Peso corporeo. Ogni grafico compare UNA sola volta (funzione da non rompere).
   Esercizi: ricerca, elenco con mini andamento, dettaglio con Spotlight, migliori serie e ultime volte.
   Storico: allenamenti per mese; il tocco apre il riepilogo (eliminazione con uscita automatica, in workout.js).
   Espone anche window.GFProgress (usato dalla Home).
   v5.1: i grafici principali (Spotlight della Panoramica e del dettaglio esercizio) si possono vedere a linea o a colonne
   (Store.state.settings.chartStyle, vale per tutti; cambio animato senza ridisegnare la pagina); icona della scheda al posto
   del colore; barra delle sezioni seguita con IntersectionObserver (niente letture di layout mentre si scorre). */
(function () {
  const h = App.h, fmt = App.fmt;
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const DAY = 864e5;
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** schermo basso (telefono in orizzontale): grafici meno alti */
  const low = () => window.innerHeight < 500;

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
  const workSets = e => e.sets.filter(x => x.done !== false && x.type !== 'warmup');
  const sessionVol = s => s.volume != null ? s.volume : Store.sessionVolume(s);
  const sessionSetCount = s => s.entries.reduce((t, e) => t + workSets(e).length, 0);
  const sessions = () => Store.state.sessions || [];
  const startOfDay = d => { d = new Date(d); d.setHours(0, 0, 0, 0); return d; };

  // ---------- piccoli componenti ----------
  const ic = (n, s) => h('span', { class: 'prog-i', 'aria-hidden': 'true', html: App.icon(n, s || 20) });
  /** etichetta "Record": accento tenue, trofeo lineare */
  const tag = label => h('span', { class: 'badge accent prog-tag' }, ic('trophy', 12), label);
  /** 5.3.2: badge leggeri che NON sono record: "Peso massimo" (peso principale mai sollevato prima, anche per 1 ripetizione) e
      "Più ripetizioni" (più ripetizioni di ogni serie precedente fatta con lo stesso peso o di più; nascosto se è già un record).
      m = {pr, heavy, reps} da Store.sessionMarks / Store.exerciseMarks. Usato anche dal riepilogo (workout.js). */
  function markTags(m) {
    if (!m) return null;
    const out = [];
    if (m.heavy) out.push(h('span', { class: 'prog-mark' }, ic('arrow-up', 11), 'Peso massimo'));
    if (m.reps && !m.pr) out.push(h('span', { class: 'prog-mark' }, ic('repeat', 11), 'Più ripetizioni'));
    return out.length ? out : null;
  }
  /** 5.3.2: note scritte in allenamento (nota dell'allenamento + note degli esercizi), in una riga discreta (max 2 righe) */
  function noteLine(txt) {
    txt = String(txt || '').replace(/\s+/g, ' ').trim();
    return txt ? h('div', { class: 'prog-notes' }, ic('notes', 13), h('span', { class: 'prog-notes-t' }, txt)) : null;
  }
  function sessionNotes(s) {
    const out = [];
    if (s.note && String(s.note).trim()) out.push(String(s.note).trim());
    // nota della scheda (scritta nel Piano): quella salvata con l'allenamento, altrimenti quella attuale della scheda
    const rn = s.routineNote != null ? s.routineNote : (((Store.state.routines || []).find(r => r.id === s.routineId) || {}).notes || '');
    if (String(rn).trim()) out.unshift('Scheda: ' + String(rn).trim());
    (s.entries || []).forEach(e => { if (e && e.note && String(e.note).trim()) out.push(Store.exercise(e.exId).name + ': ' + String(e.note).trim()); });
    return out.join(' · ');
  }
  /** sezione: .section-head (titolo + extra a destra) e contenuto. Entra scorrendo (.rv). */
  function sect(title, extra, ...kids) {
    return h('section', { class: 'prog-sect rv' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, title), extra || null),
      ...kids);
  }
  const sectSub = text => h('span', { class: 'prog-sect-sub' }, text);
  /** rende "cliccabile" (tocco + Invio/Spazio) un elemento non-button */
  function tappable(el, fn) {
    el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0');
    el.classList.add('tap');
    el.addEventListener('click', fn);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
    return el;
  }

  /** anima un numero (count-up, uscita morbida). render(v) → html (con <small> per l'unità). Riparte dal valore mostrato. */
  function countUp(el, to, render, animate, dur) {
    cancelAnimationFrame(el._raf);
    const from = el._cu == null ? 0 : el._cu;
    if (animate === false || reduced() || from === to) { el.innerHTML = render(to); el._cu = to; return; }
    const t0 = performance.now(), D = dur || 950;
    el.innerHTML = render(from);
    const step = now => {
      const p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 4), v = from + (to - from) * e;
      el._cu = p < 1 ? v : to;
      el.innerHTML = render(p < 1 ? v : to);
      if (p < 1 && el.isConnected) el._raf = requestAnimationFrame(step); else el._cu = to;
    };
    el._raf = requestAnimationFrame(step);
  }
  /** variazione % rispetto al periodo precedente. onSpot: capsula di vetro chiara (dentro la Spotlight) */
  function deltaPct(cur, prev, onSpot) {
    if (prev == null || (!prev && !cur)) return null;
    let mood = '', txt, arrow = null;
    if (!prev) { mood = 'up'; txt = 'Nuovo'; arrow = 'arrow-up'; }
    else {
      const r = Math.round((cur - prev) / prev * 100);
      if (r === 0) txt = 'Uguale';
      else { mood = r > 0 ? 'up' : 'down'; txt = (r > 0 ? '+' : '−') + Math.abs(r) + '%'; arrow = r > 0 ? 'arrow-up' : 'arrow-down'; }
    }
    return h('span', { class: onSpot ? 'spot-chip prog-dchip' : 'delta ' + mood }, arrow ? ic(arrow, onSpot ? 13 : 12) : null, txt);
  }
  /** variazione assoluta (neutra: per il peso non esiste "meglio" o "peggio") */
  function deltaAbs(d, unit) {
    if (d == null) return null;
    const flat = Math.abs(d) < 0.05;
    return h('span', { class: 'delta' }, flat ? null : ic(d > 0 ? 'arrow-up' : 'arrow-down', 12), flat ? 'Stabile' : `${d > 0 ? '+' : '−'}${num(Math.abs(d), 1)} ${unit}`);
  }
  const plain = html => String(html).replace('<small>', ' ').replace('</small>', '');

  /** icona della scheda di un allenamento (v5.1: al posto del colore). Senza scheda (o scheda eliminata) si indovina
      dal nome e dagli esercizi dell'allenamento stesso. */
  function sessionIcon(s, size) {
    const r = s.routineId && (Store.state.routines || []).find(x => x.id === s.routineId);
    const src = r || { name: s.name || '', exercises: (s.entries || []).map(e => ({ exId: e.exId })) };
    let svg = '';
    try { svg = App.routineIcon ? App.routineIcon(src, size) : App.icon('dumbbell', size); } catch (e) { svg = App.icon('dumbbell', size); }
    return h('span', { class: 'prog-ricon', 'aria-hidden': 'true', html: svg });
  }

  /** riga di un allenamento: data in un blocchetto, nome (con l'icona della scheda), durata · serie, carico */
  function sessionRow(s, onTap) {
    const pr = s.prs && s.prs.length, d = new Date(s.date), n = sessionSetCount(s);
    const row = h('div', { class: 'list-item prog-srow' },
      h('div', { class: 'prog-dblock', 'aria-hidden': 'true' },
        h('span', { class: 'prog-dblock-wd' }, fmt.date(d, { weekday: 'short' }).replace('.', '')),
        h('span', { class: 'prog-dblock-d' }, String(d.getDate()))),
      h('div', { class: 'li-main' },
        h('div', { class: 'li-title prog-srow-title' },
          sessionIcon(s, 15),
          h('span', { class: 'prog-name' }, s.name || 'Allenamento'),
          pr ? tag('Record') : null),
        h('div', { class: 'li-sub prog-srow-sub' }, `${fmt.dur(s.durationSec || 0)} · ${n} serie`),
        noteLine(sessionNotes(s))),
      h('div', { class: 'li-trailing' }, h('span', { class: 'prog-val' }, vol(sessionVol(s))), h('span', { class: 'li-chev', html: App.icon('chevron-right', 18) })));
    return tappable(row, () => (onTap || sessionSheet)(s));
  }

  // Il dettaglio di un allenamento è il riepilogo completo (stessa schermata di fine allenamento, con eliminazione e uscita automatica)
  function sessionSheet(s) { App.navigate('workout', { summary: s.id }); }

  function emptyState(opts) {
    opts = opts || {};
    const bare = opts.actions === false;
    return h('div', { class: 'empty prog-empty' },
      h('div', { class: 'empty-icon', html: App.icon(opts.icon || 'trending-up', 26) }),
      h('div', { class: 'empty-title' }, opts.title || 'I tuoi progressi partono da qui'),
      h('p', {}, opts.text || 'Completa il primo allenamento: qui vedrai carichi, record e costanza crescere settimana dopo settimana.'),
      bare ? null : h('div', { class: 'prog-empty-actions' },
        h('button', { class: 'btn primary', type: 'button', onClick: () => App.navigate('workout') }, ic('play', 18), h('span', {}, 'Inizia un allenamento')),
        window.GF_DEMO ? h('button', { class: 'btn ghost', type: 'button', onClick: () => { GF_DEMO.load(); App.toast('Dati di esempio caricati'); } }, 'Prova con dati di esempio') : null));
  }

  window.GFProgress = { sessionSheet, sessionRow, relDate, vol, W, WU, emptyState, markTags, noteLine, sessionNotes };

  /** selettore a capsula di vetro DENTRO la Spotlight (pollice bianco che scivola). items: [[chiave, etichetta]] */
  function spotSeg(items, cls, label, onPick) {
    const box = h('div', { class: 'prog-sseg ' + (cls || ''), role: 'group', 'aria-label': label, style: '--n:' + String(items.length) },
      items.map(([k, l]) => h('button', { type: 'button', 'data-k': k, onClick: () => onPick(k) }, l)));
    return box;
  }
  /** .segmented / .prog-sseg: segna il bottone attivo (e la posizione del pollice) */
  function markActive(box, key) {
    let idx = 0;
    box.querySelectorAll('button').forEach((b, i) => { const on = b.dataset.k === key; if (on) idx = i; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    box.style.setProperty('--i', String(idx));
    // la prima volta il pollice è già al suo posto (scivola solo ai cambi)
    if (!box._seen) { box._seen = true; box.classList.add('prog-notr'); requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove('prog-notr'))); }
  }
  function segmented(items, cls, label, onPick) {
    return h('div', { class: 'segmented ' + cls, role: 'group', 'aria-label': label },
      items.map(([k, l]) => h('button', { type: 'button', 'data-k': k, onClick: () => onPick(k) }, l)));
  }

  // ---------- modo dei grafici principali: linea o colonne (si ricorda, vale per tutti) ----------
  const chartStyle = () => (Store.state.settings && Store.state.settings.chartStyle) === 'bar' ? 'bar' : 'line';
  const CS_ITEMS = [
    ['line', 'Grafico a linea', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 16.5c2.6 0 3.4-6.5 6-6.5s2.9 4.5 5.4 4.5c2.6 0 3.3-7 5.6-7"/></svg>'],
    ['bar', 'Grafico a colonne', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5.5 19.5v-6M10 19.5V9M14.5 19.5v-4M19 19.5V5.5"/></svg>']
  ];
  const hub = { toggles: new Set(), charts: new Set() };
  let quietSave = false;   // il salvataggio della scelta non deve ridisegnare la vista (il cambio è animato sul posto)
  function markCS(box) {
    const m = chartStyle();
    box.querySelectorAll('button').forEach((b, i) => { const on = b.dataset.k === m; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); if (on) box.style.setProperty('--i', String(i)); });
    if (!box._seen) { box._seen = true; box.classList.add('prog-notr'); requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove('prog-notr'))); }
  }
  function setChartStyle(m) {
    if (chartStyle() === m) return;
    Store.state.settings.chartStyle = m;
    quietSave = true;
    try { Store.save('change'); } finally { quietSave = false; }
    App.haptic && App.haptic(6);
    hub.toggles.forEach(b => { if (b.isConnected) markCS(b); else hub.toggles.delete(b); });
    hub.charts.forEach(el => { if (el.isConnected && el._ctl) el._ctl.setMode(m); else hub.charts.delete(el); });
  }
  /** controllo piccolo linea/colonne (due icone, pollice che scivola). onSpot: versione chiara per la Spotlight (senza vetro) */
  function styleToggle(onSpot) {
    const box = h('div', { class: 'prog-cs' + (onSpot ? ' on-spot' : ''), role: 'group', 'aria-label': 'Tipo di grafico' },
      CS_ITEMS.map(([k, label, svg]) => h('button', { type: 'button', 'data-k': k, 'aria-label': label, title: label, html: svg, onClick: () => setChartStyle(k) })));
    hub.toggles.add(box);
    markCS(box);
    return box;
  }
  /** grafico principale (linea/colonne): disegna e lo registra per i cambi di modo */
  function mainChart(el, data, opts) {
    const ctl = Charts.area(el, data, Object.assign({ mode: chartStyle() }, opts));
    el._ctl = ctl; hub.charts.add(el);
    return ctl;
  }

  /** Spotlight con grafico: occhiello (+ controllo a destra), numero grande, riga meta (delta / data dello scrub), grafico, piede */
  function spotCard(o) {
    return h('div', { class: 'spot prog-spot' + (o.cls ? ' ' + o.cls : '') },
      o.top || null,
      h('div', { class: 'prog-spot-head' },
        h('div', { class: 'spot-eyebrow prog-spot-eb' }, ic(o.icon || 'trending-up', 15), o.labEl),
        o.aside || null),
      o.numEl, o.metaEl, o.chartEl, o.foot || null);
  }

  // ---------- peso corporeo ----------
  function weightSheet() {
    const bw = (Store.state.bodyweight || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const key = Store.dayKey();
    const todayE = bw.find(b => b.date === key);
    const base = todayE || bw[bw.length - 1];
    const input = h('input', { class: 'input num prog-bw-input', type: 'text', inputMode: 'decimal', value: base ? String(Math.round(Store.toDisplay(base.kg) * 10) / 10).replace('.', ',') : '', placeholder: '0,0', 'aria-label': 'Peso' });
    const adj = dv => { const v = (parseFloat(String(input.value).replace(',', '.')) || (base ? Store.toDisplay(base.kg) : Store.toDisplay(70))) + dv; input.value = String(Math.round(v * 10) / 10).replace('.', ','); App.haptic && App.haptic(4); };
    const body = h('div', { class: 'prog-bw-sheet' },
      h('div', { class: 'stepper prog-bw-stepper' },
        h('button', { type: 'button', 'aria-label': 'Diminuisci', onClick: () => adj(-0.1) }, '−'),
        h('div', { class: 'prog-bw-field' }, input, h('span', { class: 'prog-bw-unit' }, Store.unit())),
        h('button', { type: 'button', 'aria-label': 'Aumenta', onClick: () => adj(0.1) }, '+')),
      h('p', { class: 'hint prog-bw-hint' }, 'Una misura al giorno: se c\'è già, viene aggiornata. Meglio al mattino, a digiuno.'));
    App.sheet({
      title: todayE ? 'Aggiorna il peso di oggi' : 'Registra il peso', body,
      actions: [{
        label: 'Salva', kind: 'primary', onClick: () => {
          const kg = Store.fromDisplay(input.value);
          if (!(kg >= 20 && kg <= 400)) { App.toast('Inserisci un peso valido', { kind: 'error' }); return false; }
          const list = Store.state.bodyweight, i = list.findIndex(b => b.date === key);
          const entry = { date: key, kg: Math.round(kg * 100) / 100 };
          if (i >= 0) list[i] = entry; else list.push(entry);
          list.sort((a, b) => a.date.localeCompare(b.date));
          Store.save('change'); App.haptic();
          App.toast('Peso salvato', { kind: 'success' });
        }
      }, { label: 'Annulla', kind: 'ghost' }]
    });
    setTimeout(() => { try { input.focus(); input.select(); } catch (e) { /* */ } }, 350);
  }

  function buildWeight(animate) {
    const bw = (Store.state.bodyweight || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const key = Store.dayKey();
    const logged = bw.length && bw[bw.length - 1].date === key;
    const card = h('div', { class: 'card pad prog-bw' });
    const btn = h('button', { class: 'btn secondary block prog-bw-btn', type: 'button', onClick: weightSheet }, ic(logged ? 'edit' : 'plus', 18), h('span', {}, logged ? 'Aggiorna il peso di oggi' : 'Registra il peso'));
    if (!bw.length) {
      card.append(h('div', { class: 'prog-bw-empty' },
        h('span', { class: 'li-icon accent', html: App.icon('scale', 18) }),
        h('p', { class: 'prog-note' }, 'Registra il peso ogni tanto: qui vedrai come cambia nel tempo.')), btn);
      return sect('Peso corporeo', null, card);
    }
    const unit = Store.unit();
    const last = bw[bw.length - 1];
    let win = bw.filter(b => new Date(b.date + 'T12:00:00').getTime() >= Date.now() - 90 * DAY);
    if (win.length < 2) win = bw.slice(-12);
    win = win.slice(-60);
    const first = win[0];
    const d = win.length > 1 ? Store.toDisplay(last.kg) - Store.toDisplay(first.kg) : null;
    const lastLab = 'Ultima misura · ' + relDate(last.date + 'T12:00:00');
    const lab = h('span', { class: 'prog-lab' }, lastLab);
    const numEl = h('div', { class: 'big-num prog-num' });
    const deltaBox = h('div', { class: 'prog-delta' }, d != null ? [deltaAbs(d, unit), h('span', { class: 'prog-vs' }, 'dal ' + dayShort(first.date + 'T12:00:00'))] : null);
    const renderW = v => `${num(v, 1)}<small>${unit}</small>`;
    card.append(lab, h('div', { class: 'prog-numrow' }, numEl, deltaBox));
    countUp(numEl, Store.toDisplay(last.kg), renderW, animate);
    if (bw.length > 1) {
      const chart = h('div', { class: 'prog-chart prog-bw-chart' });
      card.append(chart);
      Charts.area(chart, win.map(b => ({ x: new Date(b.date + 'T12:00:00'), y: Store.toDisplay(b.kg) })), {
        height: low() ? 130 : 160, unit, animate, format: v => num(v, 1) + ' ' + unit, tipValue: false,
        onScrub: p => {
          if (p) { cancelAnimationFrame(numEl._raf); numEl._cu = p.y; numEl.innerHTML = renderW(p.y); lab.textContent = cap(fmt.date(p.x, { weekday: 'short', day: 'numeric', month: 'long' }).replace('.', '')); deltaBox.style.visibility = 'hidden'; }
          else { lab.textContent = lastLab; deltaBox.style.visibility = ''; countUp(numEl, Store.toDisplay(last.kg), renderW, true, 350); }
        }
      });
    } else card.append(h('p', { class: 'hint prog-hint-in' }, 'Registra il peso anche in altri giorni per vedere l\'andamento.'));
    card.append(btn);
    return sect('Peso corporeo', null, card);
  }

  // ---------- analisi per periodo ----------
  const PER = {
    '1S': { n: 7, b: 1, name: 'ultimi 7 giorni', vs: 'rispetto ai 7 giorni prima' },
    '1M': { n: 10, b: 3, name: 'ultimi 30 giorni', vs: 'rispetto ai 30 giorni prima' },
    '3M': { n: 13, b: 7, name: 'ultimi 3 mesi', vs: 'rispetto ai 3 mesi prima' },
    'all': { name: 'dall\'inizio', vs: 'dal primo allenamento' }
  };
  const PERIODS = [['1S', '1S'], ['1M', '1M'], ['3M', '3M'], ['all', 'Tutto']];
  const timeRender = v => v >= 60 ? num(v / 60, 1) + '<small>h</small>' : Math.round(v) + '<small>min</small>';
  const METRICS = {
    load: { tab: 'Carico', long: 'Carico totale', icon: 'dumbbell', render: v => (v >= 1000000 ? num(v / 1000, 0) + 'k' : num(v, 0)) + `<small>${Store.unit()}</small>` },
    count: { tab: 'Allenamenti', long: 'Allenamenti', icon: 'calendar-check', render: v => Math.round(v) + `<small>${Math.round(v) === 1 ? 'allenamento' : 'allenamenti'}</small>` },
    time: { tab: 'Tempo', long: 'Tempo in palestra', icon: 'clock', render: timeRender }
  };
  let lastPeriod = '1M', lastMetric = 'load', lastExMetric = 'w';   // 5.3.2: nel dettaglio esercizio prima il peso, poi la forza stimata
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
  /** etichetta corta dell'asse x di un bucket ("Oggi" per l'ultimo) */
  const bucketTick = (A, b, i) => i === A.buckets.length - 1 ? (A.b === 1 ? 'Oggi' : 'Ora') : A.b === 1 ? fmt.date(b.d0, { weekday: 'narrow' }) : dayShort(b.d0);

  // ---------- Spotlight della Panoramica ----------
  function buildHero(st) {
    const labEl = h('span', { class: 'prog-spot-lab' });
    const numEl = h('div', { class: 'big-num prog-spot-num' });
    const metaEl = h('div', { class: 'prog-spot-meta' });
    const chartEl = h('div', { class: 'prog-chart prog-spot-chart' });
    const pills = spotSeg(PERIODS, 'prog-per', 'Periodo', id => { if (st.period !== id) { st.period = lastPeriod = id; App.haptic && App.haptic(6); update(true); st.onPeriod(); } });
    const metrics = spotSeg(Object.keys(METRICS).map(k => [k, METRICS[k].tab]), 'prog-met', 'Cosa mostrare', k => { if (lastMetric !== k) { lastMetric = k; App.haptic && App.haptic(6); numEl._cu = null; update(true); } });
    const iconBox = h('span', { class: 'prog-spot-ic' });
    const el = spotCard({ icon: 'trending-up', labEl, numEl, metaEl, chartEl, top: pills, foot: metrics, aside: styleToggle(true) });
    el.querySelector('.prog-spot-eb').replaceChildren(iconBox, labEl);

    function update(animate) {
      const M = METRICS[lastMetric], A = analyze(st.period);
      st.A = A;
      markActive(metrics, lastMetric); markActive(pills, st.period);
      const total = A.cur[lastMetric], prev = A.prev ? A.prev[lastMetric] : null;
      labEl.textContent = M.long;
      iconBox.innerHTML = App.icon(M.icon, 15);
      countUp(numEl, total, M.render, animate);
      const meta = () => {
        metaEl.style.visibility = '';
        metaEl.replaceChildren();
        if (!A.cur.count) { metaEl.append(h('span', { class: 'spot-sub' }, 'Nessun allenamento ' + (st.period === 'all' ? 'ancora' : 'negli ' + PER[st.period].name))); return; }
        const dEl = deltaPct(total, prev, true);
        if (dEl) metaEl.append(dEl);
        metaEl.append(h('span', { class: 'spot-sub' }, dEl ? PER[st.period].vs : cap(PER[st.period].name)));
      };
      meta();
      const data = A.buckets.map((b, i) => ({ x: b.d0, y: b[lastMetric], label: b.label, xl: bucketTick(A, b, i) }));
      mainChart(chartEl, data, {
        tone: 'spot', zero: true, height: low() ? 120 : 168, animate, format: v => plain(M.render(v)), tipValue: false,
        onScrub: p => {
          if (p) { cancelAnimationFrame(numEl._raf); numEl._cu = p.y; numEl.innerHTML = M.render(p.y); metaEl.style.visibility = 'hidden'; }
          else { meta(); countUp(numEl, total, M.render, true, 350); }
        }
      });
    }
    return { el, update };
  }

  // ---------- due tessere (allenamenti e tempo sono già nella Spotlight: niente doppioni) ----------
  const STAT_DEFS = [
    { key: 'sets', label: 'Serie', icon: 'layers', title: 'Serie completate' },
    { key: 'prs', label: 'Record', icon: 'trophy', title: 'Nuovi record' }
  ];
  const countRender = v => String(Math.round(v));
  /** foglio con le barre di una statistica (Serie, Record) e scelta del periodo; tocco su una barra = il suo valore */
  function statSheet(d, period) {
    let pid = period || lastPeriod;
    const numEl = h('div', { class: 'big-num prog-num' });
    const subEl = h('div', { class: 'prog-sd-sub' });
    const chartEl = h('div', { class: 'prog-chart prog-sd-chart' });
    const footEl = h('div', { class: 'prog-sd-foot' });
    const pills = segmented(PERIODS, 'prog-sd-periods', 'Periodo', id => { if (pid !== id) { pid = id; App.haptic && App.haptic(6); upd(true); } });
    const body = h('div', { class: 'prog-sd' }, numEl, subEl, chartEl, pills, footEl);
    const avgFmt = v => num(v, v > 0 && v < 10 ? 1 : 0);
    function upd(animate) {
      const A = analyze(pid), k = d.key, total = A.cur[k];
      markActive(pills, pid);
      const idle = (anim) => {
        countUp(numEl, total, countRender, anim);
        subEl.replaceChildren(h('span', {}, cap(PER[pid].name)));
        const dEl = A.prev ? deltaPct(total, A.prev[k]) : null;
        if (dEl) subEl.append(dEl);
      };
      idle(animate);
      // anche il grafico grande rispetta la scelta linea/colonne (e cambia insieme agli altri)
      mainChart(chartEl, A.buckets.map((b, i) => ({ x: b.d0, y: b[k] || 0, label: b.label, xl: bucketTick(A, b, i) })), {
        zero: true, height: low() ? 140 : 190, animate, format: countRender, tipValue: false,
        onScrub: p => { if (p) { cancelAnimationFrame(numEl._raf); numEl._cu = p.y; numEl.textContent = countRender(p.y); subEl.replaceChildren(h('span', {}, p.label || '')); } else idle(false); }
      });
      // media a settimana sul periodo (per "1S" il totale è già la settimana)
      const days = A.n * A.b;
      footEl.textContent = A.cur.count && days >= 14 ? `In media ${avgFmt(total / (days / 7))} a settimana` : '';
    }
    App.sheet({ title: d.title || d.label, body });
    requestAnimationFrame(() => upd(true));
  }

  function buildStats(st) {
    const cards = STAT_DEFS.map(d => {
      const val = h('div', { class: 'tile-value prog-tile-val' }), delta = h('div', { class: 'prog-tile-delta' }), sp = h('div', { class: 'prog-tile-bars', 'aria-hidden': 'true' });
      const el = h('button', { class: 'tile tap prog-tile', type: 'button', 'aria-label': d.label + ': apri il grafico' },
        h('div', { class: 'tile-label' }, h('span', { class: 'prog-tile-ic', html: App.icon(d.icon, 16) }), h('span', {}, d.label), h('span', { class: 'prog-tile-chev', html: App.icon('chevron-right', 15) })),
        h('div', { class: 'prog-tile-main' }, val, sp),
        delta);
      el.addEventListener('click', () => { App.haptic && App.haptic(6); statSheet(d, st && st.period); });
      return { d, el, val, delta, sp };
    });
    const el = h('div', { class: 'grid-2 prog-tiles' }, cards.map(c => c.el));
    function update(A, animate) {
      cards.forEach(c => {
        const k = c.d.key;
        countUp(c.val, A.cur[k], countRender, animate);
        c.delta.replaceChildren();
        const dEl = A.prev ? deltaPct(A.cur[k], A.prev[k]) : null;
        c.delta.append(dEl || h('span', { class: 'prog-vs' }, cap(PER[st.period].name)));
        c.vals = A.buckets.map(b => b[k] || 0);
        drawMini(c, animate);
      });
    }
    // i due grafici piccoli seguono lo stesso interruttore linea/colonne della Spotlight (cambiano tutti e tre insieme)
    function drawMini(c, animate) {
      if (!c.vals) return;
      if (chartStyle() === 'bar') Charts.bar(c.sp, c.vals.map(v => ({ label: '', value: v })), { mini: true, height: 34, animate, allowZero: true });
      else Charts.spark(c.sp, c.vals, { height: 34, zero: true, animate });
    }
    cards.forEach(c => { c.sp._ctl = { setMode: () => drawMini(c, true) }; hub.charts.add(c.sp); });
    return { el, update };
  }

  // ---------- record personali ----------
  /** per ogni esercizio fatto ALMENO DUE volte (record dalla seconda volta): miglior serie
      (forza stimata massima; a corpo libero: max ripetizioni; a tempo: la più lunga) */
  function recordList() {
    const recentCut = Date.now() - 14 * DAY, fresh = new Set(), times = {};
    sessions().forEach(s => {
      if (s.prs && new Date(s.date).getTime() >= recentCut) s.prs.forEach(id => fresh.add(id));
      new Set(s.entries.filter(e => workSets(e).length).map(e => e.exId)).forEach(id => { times[id] = (times[id] || 0) + 1; });
    });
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
    return Object.values(best).filter(o => (times[o.id] || 0) >= 2).map(o => {
      if (!o.e1 && !o.bwReps && o.sec) return { id: o.id, t: true, sec: o.sec, e1: 0, reps: 0, date: o.secDate, isNew: fresh.has(o.id) };
      const bw = !o.e1;   // solo corpo libero
      return { id: o.id, bw, e1: o.e1, w: o.w, reps: bw ? o.bwReps : o.reps, date: bw ? o.bwDate : o.date, isNew: fresh.has(o.id) };
    }).filter(o => o.reps > 0 || o.t).sort((a, b) => b.date.localeCompare(a.date) || b.e1 - a.e1);
  }

  function buildRecords() {
    const all = recordList(), rows = all.slice(0, 3);
    let wrap;
    const link = all.length ? h('button', { class: 'link', type: 'button', onClick: () => wrap.dispatchEvent(new CustomEvent('prog-tab', { bubbles: true, detail: { tab: 'exercises' } })) }, 'Vedi tutti', h('span', { class: 'prog-i', html: App.icon('chevron-right', 16) })) : null;
    if (!rows.length) {
      wrap = sect('Record', link, h('div', { class: 'card pad prog-rec-empty' },
        h('span', { class: 'li-icon accent', html: App.icon('trophy', 18) }),
        h('p', { class: 'prog-note' }, 'I record arrivano dalla seconda volta che ripeti un esercizio: battere te stesso è il bello.')));
      return wrap;
    }
    wrap = sect('Record', link, h('div', { class: 'list prog-recs stagger' }, rows.map((o, i) => {
      const ex = Store.exercise(o.id);
      const row = h('div', { class: 'list-item', style: '--i:' + String(i) },
        h('span', { class: 'li-icon accent', html: App.icon('trophy', 18) }),
        h('div', { class: 'li-main' },
          h('div', { class: 'li-title prog-name' }, ex.name),
          h('div', { class: 'li-sub' }, o.t ? 'Serie più lunga' : o.bw ? 'Corpo libero' : 'Forza stimata ' + num(Store.toDisplay(o.e1), 1) + ' ' + Store.unit())),
        h('div', { class: 'prog-best' },
          h('span', { class: 'prog-best-val' }, o.t ? fmt.time(o.sec) : o.bw ? `${o.reps} rip.` : `${W(o.w)} ${Store.unit()} × ${o.reps}`),
          o.isNew ? h('span', { class: 'badge accent prog-new' }, 'Nuovo') : h('span', { class: 'prog-best-lab' }, relDate(o.date))));
      return tappable(row, () => row.dispatchEvent(new CustomEvent('prog-ex', { bubbles: true, detail: { id: o.id } })));
    })));
    return wrap;
  }

  // ---------- muscoli: sagoma fronte/retro (opacità dell'accento) + i più allenati ----------
  function buildMuscles() {
    const sub = sectSub('');
    const box = h('div', { class: 'card pad prog-mus' });
    const el = sect('Muscoli', sub, box);
    const hasMap = !!(window.BodyMap && BodyMap.svg && BodyMap.compute);
    const figs = hasMap ? BodyMap.svg({}) : null;
    const scale = h('div', { class: 'bm-scale', 'aria-hidden': 'true' }, h('span', {}, 'Poco'), h('i', { class: 'bm-grad' }), h('span', {}, 'Molto'));
    const listEl = h('div', { class: 'prog-mlist' });
    const restEl = h('p', { class: 'prog-mrest' });
    // tocco su un muscolo della sagoma: quante serie ha fatto nel periodo scelto
    const pickEl = h('div', { class: 'prog-mpick', 'aria-live': 'polite', hidden: true });
    let lastSets = {}, picker = null;
    function showPick(g) {
      if (!g) { pickEl.hidden = true; pickEl.replaceChildren(); return; }
      const n = lastSets[g] || 0;
      pickEl.hidden = false;
      pickEl.replaceChildren(h('b', {}, g), h('span', { class: 'num' }, n ? n + (n === 1 ? ' serie' : ' serie') : 'nessuna serie'), h('small', {}, sub.textContent.toLowerCase()));
      pickEl.classList.remove('prog-mpick-in'); if (!reduced()) { void pickEl.offsetWidth; pickEl.classList.add('prog-mpick-in'); }
    }
    if (figs && BodyMap.selectable) picker = BodyMap.selectable(figs, showPick);
    if (figs) box.append(figs, pickEl, scale);
    box.append(listEl, restEl);
    let shown = false, pending = null;
    // i colori si accendono quando la card arriva nello schermo
    if (figs && 'IntersectionObserver' in window && !reduced()) {
      const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); shown = true; if (pending) figs.setLevels(pending); } }, { rootMargin: '0px 0px -10% 0px' });
      requestAnimationFrame(() => io.observe(box));
    } else shown = true;

    function draw(A, period) {
      sub.textContent = cap(PER[period].name);
      const entries = [];
      A.sessions.forEach(s => s.entries.forEach(e => entries.push(e)));
      listEl.replaceChildren(); restEl.textContent = '';
      if (!entries.length) {
        lastSets = {}; if (picker && picker.get()) showPick(picker.get());
        if (figs) figs.setLevels({});
        listEl.append(h('p', { class: 'prog-note' }, 'Nessun allenamento in questo periodo. Prova con un intervallo più ampio.'));
        return;
      }
      if (!hasMap) {
        // ripiego senza sagoma: barre orizzontali
        const by = {};
        entries.forEach(e => { const m = Store.exercise(e.exId).muscle || 'Altro'; by[m] = (by[m] || 0) + workSets(e).length; });
        Charts.hbar(listEl, Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([m, v]) => ({ label: m, value: v })), { format: v => String(v) });
        return;
      }
      const r = BodyMap.compute(entries);
      lastSets = r.sets || {};
      if (picker && picker.get()) showPick(picker.get());
      if (shown) figs.setLevels(r.levels); else pending = r.levels;
      const top = Object.keys(r.sets).filter(g => r.sets[g] > 0).sort((a, b) => r.sets[b] - r.sets[a]).slice(0, 6);
      listEl.append(...top.map((g, i) => h('div', { class: 'prog-mrow', style: '--i:' + String(i) },
        h('i', { class: 'prog-mdot', 'aria-hidden': 'true', style: '--t:' + String(BodyMap.tone(r.levels[g])) }),
        h('span', { class: 'prog-mname' }, g),
        h('span', { class: 'prog-mval' }, String(r.sets[g]), h('small', {}, r.sets[g] === 1 ? ' serie' : ' serie')))));
      const idle = BodyMap.GROUPS.filter(g => g !== 'Cardio' && g !== 'Corpo intero' && !(r.levels[g] > 0));
      if (idle.length) restEl.append(h('span', { class: 'prog-mrest-lab' }, 'Da allenare '), idle.slice(0, 4).join(', ') + (idle.length > 4 ? ' e altri' : ''));
    }
    return { el, draw };
  }

  // ---------- rank (5.2): card compatta col Rank atleta e i 3 muscoli più forti; il tocco apre #/ranks ----------
  function buildRank() {
    const RK = window.GF_RANKS;
    if (!RK) return null;
    const top = RK.list(), o = RK.overall();
    if (!top.length) return null;
    const left = o.nextName ? Math.max(1, Math.ceil(o.nextAt - o.points)) : 0;
    const b = (r, s) => h('span', { class: 'rk-badge', 'aria-hidden': 'true', html: RK.badge(r, s) });
    const card = h('div', { class: 'card rk-mini prog-rank', 'aria-label': 'Rank atleta ' + o.name + '. Apri la classifica dei muscoli' },
      b(o, 48),
      h('div', { class: 'rk-mini-main' },
        h('span', { class: 'rk-mini-lab' }, 'Rank atleta'),
        h('span', { class: 'rk-mini-name' }, o.name),
        h('span', { class: 'rk-mini-sub' }, left ? left + ' pt per ' + o.nextName : 'Livello massimo')),
      h('div', { class: 'rk-mini-top', title: 'I tuoi muscoli più forti' }, top.slice(0, 3).map(m => b(m.rank, 26))),
      h('span', { class: 'rk-mini-chev', html: App.icon('chevron-right', 18) }));
    tappable(card, () => App.navigate('ranks'));
    return sect('Rank', sectSub('I tuoi muscoli'), card);
  }

  // ---------- costanza (5.2): serie di settimane + barre dei giorni allenati per settimana con la linea dell'obiettivo ----------
  // (la versione precedente ad anello + calendario a quadratini resta qui sotto: CONS_STYLE = 'heat' per tornare indietro)
  const CONS_STYLE = 'heat';
  function buildConsistency(animate) {
    if (CONS_STYLE === 'heat') return buildConsistencyHeat(animate);
    const all = sessions();
    const WEEKS = 12;
    const thisMon = Store.startOfWeek();
    const first = new Date(thisMon); first.setDate(first.getDate() - (WEEKS - 1) * 7);
    const daysBy = {}, allWeeks = new Set();
    all.forEach(s => {
      const wk = +Store.startOfWeek(new Date(s.date));
      allWeeks.add(wk);
      if (wk < +first) return;
      (daysBy[wk] || (daysBy[wk] = new Set())).add(Store.dayKey(s.date));
    });
    // obiettivo = giorni con una scheda nel piano della settimana (almeno 1)
    const sch = Store.state.schedule || {};
    const goal = Math.max(1, Object.keys(sch).filter(k => sch[k] && sch[k].routineId).length || 3);
    const weeks = [];
    for (let i = 0; i < WEEKS; i++) {
      const d = new Date(first); d.setDate(d.getDate() + i * 7);
      weeks.push({ d, n: daysBy[+d] ? daysBy[+d].size : 0, cur: i === WEEKS - 1 });
    }
    let streak = 0;
    const c = new Date(thisMon);
    if (!allWeeks.has(+c)) c.setDate(c.getDate() - 7);
    while (allWeeks.has(+c)) { streak++; c.setDate(c.getDate() - 7); }
    const active = weeks.filter(w => w.n > 0).length;
    const totDays = weeks.reduce((t, w) => t + w.n, 0);
    const hit = weeks.filter(w => !w.cur && w.n >= goal).length;
    const now = weeks[WEEKS - 1].n;
    const max = Math.max(goal + 1, ...weeks.map(w => w.n));
    const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

    const bars = weeks.map((w, i) => {
      const lvl = w.n === 0 ? 'zero' : w.n >= goal ? 'hit' : 'part';
      const label = (w.cur ? 'Questa settimana' : 'Settimana del ' + w.d.getDate() + ' ' + MESI[w.d.getMonth()]) + ': ' + w.n + (w.n === 1 ? ' giorno' : ' giorni');
      const showM = i === 0 || w.d.getMonth() !== weeks[i - 1].d.getMonth();
      return h('div', { class: 'cw-col' + (w.cur ? ' cur' : ''), role: 'img', 'aria-label': label },
        h('div', { class: 'cw-track' },
          h('div', { class: 'cw-bar ' + lvl + (animate ? ' grow' : ''), style: { '--h': (w.n === 0 ? 0 : w.n / max).toFixed(3), '--i': i } },
            w.n > 0 ? h('span', { class: 'cw-n num' }, String(w.n)) : null)),
        h('div', { class: 'cw-m' }, showM ? MESI[w.d.getMonth()] : ''));
    });
    const streakNum = h('span', { class: 'cw-big num' }, '0');
    const card = h('div', { class: 'card pad cw' },
      h('div', { class: 'cw-head' },
        h('div', { class: 'cw-streak' },
          h('span', { class: 'cw-flame', html: App.icon('flame', 20) }),
          h('div', {}, streakNum, h('div', { class: 'cw-cap' }, streak === 1 ? 'settimana di fila' : 'settimane di fila'))),
        h('div', { class: 'cw-now' + (now >= goal ? ' done' : '') },
          h('div', { class: 'cw-now-v num' }, now + '/' + goal),
          h('div', { class: 'cw-cap' }, 'questa settimana'))),
      h('div', { class: 'cw-chart', style: { '--goal': (goal / max).toFixed(3) } },
        h('div', { class: 'cw-goal', 'aria-hidden': 'true' }, h('span', {}, 'obiettivo ' + goal)),
        h('div', { class: 'cw-cols' }, bars)),
      h('div', { class: 'cw-stats' },
        h('div', {}, h('b', { class: 'num' }, String(active) + '/' + WEEKS), h('span', {}, 'settimane attive')),
        h('div', {}, h('b', { class: 'num' }, String(hit)), h('span', {}, hit === 1 ? 'obiettivo centrato' : 'obiettivi centrati')),
        h('div', {}, h('b', { class: 'num' }, String(totDays)), h('span', {}, 'giorni in 12 sett.'))));
    if (animate) App.countUp(streakNum, streak, { dur: 800 }); else streakNum.textContent = String(streak);
    return sect('Costanza', sectSub('Ultime 12 settimane'), card);
  }

  // versione precedente (anello + calendario delle ultime 12 settimane)
  function buildConsistencyHeat(animate) {
    const all = sessions();
    const WEEKS = 12;
    const thisMon = Store.startOfWeek();
    const wkStart = new Date(thisMon); wkStart.setDate(wkStart.getDate() - (WEEKS - 1) * 7);
    const heatMap = {}, weeks = new Set(), allWeeks = new Set();
    let days = 0;
    all.forEach(s => {
      const wk = +Store.startOfWeek(new Date(s.date));
      allWeeks.add(wk);
      if (new Date(s.date) < wkStart) return;
      weeks.add(wk);
      const k = Store.dayKey(s.date);
      if (!heatMap[k]) days++;
      heatMap[k] = (heatMap[k] || 0) + Store.toDisplay(sessionVol(s));
    });
    // settimane di fila con almeno un allenamento (la settimana in corso non interrompe la serie)
    let streak = 0;
    const cur = new Date(thisMon);
    if (!allWeeks.has(+cur)) cur.setDate(cur.getDate() - 7);
    while (allWeeks.has(+cur)) { streak++; cur.setDate(cur.getDate() - 7); }
    const ringEl = h('div', { class: 'prog-ring' });
    const heatEl = h('div', { class: 'prog-chart prog-heat' });
    const legend = h('div', { class: 'prog-heat-leg', 'aria-hidden': 'true' }, h('span', {}, 'Meno'), [0, .3, .52, .76, 1].map(o => h('i', { style: o ? { opacity: String(o) } : null, class: o ? 'on' : '' })), h('span', {}, 'Più'));
    const card = h('div', { class: 'card pad prog-cons' },
      h('div', { class: 'prog-cons-top' }, ringEl,
        h('div', { class: 'prog-cons-text' },
          h('div', { class: 'prog-cons-title' }, `${weeks.size} settimane attive su ${WEEKS}`),
          h('div', { class: 'prog-cons-sub' }, `${days} ${days === 1 ? 'giorno' : 'giorni'} di allenamento` + (streak > 1 ? ` · ${streak} settimane di fila` : '')))),
      heatEl, legend);
    const el = sect('Costanza', null, card);
    requestAnimationFrame(() => {
      Charts.ring(ringEl, weeks.size / WEEKS, { size: 64, stroke: 7, label: String(weeks.size), sub: 'su ' + WEEKS, animate });
      Charts.heat(heatEl, heatMap, { weeks: WEEKS, unit: Store.unit(), animate, emptyText: 'Nessun dato' });
    });
    return el;
  }

  // ---------- panoramica ----------
  function renderOverview(box, st, animate) {
    const all = sessions();
    if (!all.length) {
      box.append(emptyState(), buildWeight(animate));
      return;
    }
    st.period = lastPeriod;
    const hero = buildHero(st), stats = buildStats(st), muscles = buildMuscles();
    box.append(hero.el, stats.el);
    if (all.length < 3) box.append(h('p', { class: 'hint prog-hint' }, 'Completa qualche altro allenamento e i grafici prenderanno forma.'));
    box.append(...[buildRecords(), buildRank(), muscles.el, buildConsistency(animate), buildWeight(animate)].filter(Boolean));
    st.onPeriod = () => { stats.update(st.A, true); muscles.draw(st.A, st.period); };
    hero.update(animate);
    stats.update(st.A, animate);
    muscles.draw(st.A, st.period);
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
    const input = h('input', { class: 'input', type: 'search', placeholder: 'Cerca esercizio o muscolo', value: st.q, 'aria-label': 'Cerca esercizio' });
    const search = h('label', { class: 'prog-search' }, h('span', { class: 'prog-i', html: App.icon('search', 18) }), input);
    const countEl = h('div', { class: 'prog-count' });
    const listBox = h('div', { class: 'prog-exlist' });
    box.append(search, countEl, listBox);
    function draw() {
      listBox.innerHTML = '';
      const q = st.q.trim().toLowerCase();
      const rows = items.map(o => Object.assign({ ex: Store.exercise(o.id) }, o))
        .filter(o => !q || o.ex.name.toLowerCase().includes(q) || (o.ex.muscle || '').toLowerCase().includes(q))
        .sort((a, b) => b.last.localeCompare(a.last));
      countEl.textContent = rows.length ? `${rows.length} ${rows.length === 1 ? 'esercizio' : 'esercizi'} · dal più recente` : '';
      if (!rows.length) { listBox.append(emptyState({ icon: 'search', title: 'Nessun risultato', text: 'Prova con un altro nome o gruppo muscolare.', actions: false })); return; }
      const sparks = [];
      listBox.append(h('div', { class: 'list stagger' }, rows.map((o, i) => {
        // andamento nel tempo (peso più alto di ogni allenamento); a corpo libero: ripetizioni; a tempo: durata
        const sp = h('div', { class: 'prog-spark-sm', 'aria-hidden': 'true' });
        sparks.push([sp, (o.w ? o.wts : o.t ? o.secs : o.reps).slice(-12)]);
        const row = h('div', { class: 'list-item prog-exrow', style: '--i:' + String(i) },
          h('span', { class: 'li-icon', html: App.exIcon(o.ex, 20) }),
          h('div', { class: 'li-main' }, h('div', { class: 'li-title prog-name' }, o.ex.name), h('div', { class: 'li-sub' }, `${o.ex.muscle || ''} · ${o.count} ${o.count === 1 ? 'volta' : 'volte'}`)),
          sp,
          h('div', { class: 'prog-best' }, h('span', { class: 'prog-best-val' }, o.w ? WU(o.w) : o.t ? fmt.time(Math.max(...o.secs)) : Math.max(...o.reps) + ' rip.'), h('span', { class: 'prog-best-lab' }, 'massimo')));
        return tappable(row, () => onOpen(o.id));
      })));
      sparks.forEach(([el, ys]) => Charts.spark(el, ys, { height: 28, animate: false }));
    }
    input.addEventListener('input', e => { st.q = e.target.value; draw(); });
    draw();
  }

  function renderExerciseDetail(box, exId, onBack, animate) {
    const ex = Store.exercise(exId);
    const hist = Store.history(exId); // dal più recente
    const sessById = {}; sessions().forEach(s => { sessById[s.id] = s; });
    box.append(h('div', { class: 'prog-ex-head' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Indietro', onClick: onBack, html: App.icon('chevron-left', 22) }),
      h('div', { class: 'prog-ex-titles' }, h('h2', { class: 'prog-ex-name' }, ex.name), h('div', { class: 'prog-ex-sub' }, [ex.muscle, ex.equipment].filter(Boolean).join(' · ')))));
    if (!hist.length) { box.append(emptyState({ icon: 'dumbbell', title: 'Nessuna serie registrata', text: 'Quando allenerai questo esercizio troverai qui carichi, record e andamento.', actions: false })); return; }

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
        w: { tab: 'Peso massimo', short: 'Peso', get: c => Store.toDisplay(c.maxW), render: v => (v >= 100000 ? num(v / 1000, 1) + 'k' : num(v, 1)) + `<small>${unit}</small>` },
        e1: { tab: 'Forza stimata', short: 'Forza stimata', get: c => Store.toDisplay(c.e1), render: v => (v >= 100000 ? num(v / 1000, 1) + 'k' : num(v, 1)) + `<small>${unit}</small>` }
      };
    let key = useTime ? 'sec' : useReps ? 'reps' : (SER[lastExMetric] ? lastExMetric : 'w');

    // Spotlight dell'esercizio (stessa composizione della Panoramica)
    const labEl = h('span', { class: 'prog-spot-lab' });
    const numEl = h('div', { class: 'big-num prog-spot-num' });
    const metaEl = h('div', { class: 'prog-spot-meta' });
    const chartEl = h('div', { class: 'prog-chart prog-spot-chart' });
    const nS = chrono.length;
    const times = `${nS} ${nS === 1 ? 'volta' : 'volte'}`;
    const pills = useReps ? null : spotSeg(Object.keys(SER).map(k => [k, SER[k].short || SER[k].tab]), 'prog-met', 'Cosa mostrare', k => { if (key !== k) { key = lastExMetric = k; App.haptic && App.haptic(6); numEl._cu = null; upd(true); } });
    box.append(spotCard({ icon: useTime ? 'timer' : 'trending-up', labEl, numEl, metaEl, chartEl, aside: styleToggle(true), foot: pills }));
    function upd(anim) {
      const M = SER[key], ys = chrono.map(M.get), last = ys[ys.length - 1];
      if (pills) markActive(pills, key);
      labEl.textContent = M.tab;
      countUp(numEl, last, M.render, anim);
      const meta = () => {
        metaEl.style.visibility = ''; metaEl.replaceChildren();
        const dEl = ys.length > 1 ? deltaPct(last, ys[0], true) : null;
        if (dEl) metaEl.append(dEl, h('span', { class: 'spot-sub' }, 'dalla prima volta · ' + times));
        else metaEl.append(h('span', { class: 'spot-sub' }, 'Ultima volta · ' + relDate(chrono[nS - 1].date) + ' · ' + times));
      };
      meta();
      mainChart(chartEl, chrono.map((c, i) => ({ x: new Date(c.date), y: ys[i], label: cap(fmt.date(c.date, { day: 'numeric', month: 'long', year: 'numeric' })) })), {
        tone: 'spot', height: low() ? 120 : 168, animate: anim, format: v => plain(M.render(v)), tipValue: false,
        onScrub: p => {
          if (p) { cancelAnimationFrame(numEl._raf); numEl._cu = p.y; numEl.innerHTML = M.render(p.y); metaEl.style.visibility = 'hidden'; }
          else { meta(); countUp(numEl, last, M.render, true, 350); }
        }
      });
    }
    upd(animate !== false);

    // migliori serie
    let bestW = null, bestE = null, bestV = null;
    hist.forEach(x => x.sets.forEach(t => {
      if (t.type === 'warmup') return;
      const e1 = Store.est1RM(t.weight, t.reps), v = Store.setVolume(t);   // con i drop set (5.3)
      if (!bestW || t.weight > bestW.val) bestW = { val: t.weight || 0, date: x.date, reps: t.reps };
      if (!bestE || e1 > bestE.val) bestE = { val: e1, date: x.date, w: t.weight || 0, reps: t.reps };
      if (!bestV || v > bestV.val) bestV = { val: v, date: x.date, w: t.weight, reps: t.reps, drops: (Store.setDrops ? Store.setDrops(t) : []) };
    }));
    const dshort = d => fmt.date(d, new Date(d).getFullYear() === new Date().getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
    const rec = (icon, label, value, sub, main) => h('div', { class: 'tile prog-rec' + (main ? ' main' : '') },
      h('div', { class: 'tile-label' }, h('span', { class: 'prog-rec-ic', html: App.icon(icon, 16) }), label), h('div', { class: 'prog-rec-val' }, value), h('div', { class: 'tile-sub prog-rec-sub' }, sub));
    if (!useReps && bestW) {
      box.append(sect('Migliori serie', null,
        h('div', { class: 'grid-3 prog-recgrid' },
          rec('arrow-up', 'Peso massimo', WUc(bestW.val), `× ${bestW.reps} · ${dshort(bestW.date)}`),
          // 5.3.2: il record è la forza stimata (conta anche le ripetizioni); sotto la serie che l'ha fatto
          rec('trophy', 'Record', num(Store.toDisplay(bestE.val), 1) + ' ' + unit, `${W(bestE.w)} × ${bestE.reps} · ${dshort(bestE.date)}`, true),
          rec('target', 'Serie top', `${Store.toDisplay(bestV.w) >= 100000 ? num(Store.toDisplay(bestV.w) / 1000, 1) + 'k' : W(bestV.w)} × ${bestV.reps}` + (bestV.drops || []).map(d => ` + ${W(d.weight)} × ${d.reps}`).join(''), `${WUc(bestV.val)} · ${dshort(bestV.date)}`))));
    }

    // ultime volte
    const marks = Store.exerciseMarks ? Store.exerciseMarks(exId) : {};   // 5.3.2: "Peso massimo" / "Più ripetizioni"
    box.append(sect('Ultime volte', null, h('div', { class: 'list prog-hist' }, hist.slice(0, 8).map(x => {
      const s = sessById[x.sessionId];
      const pr = s && (s.prs || []).includes(exId);
      const notes = s ? s.entries.filter(e => e.exId === exId && e.note && String(e.note).trim()).map(e => String(e.note).trim()).join(' · ') : '';
      const d = new Date(x.date);
      const row = h('div', { class: 'list-item prog-hrow' },
        h('div', { class: 'prog-dblock', 'aria-hidden': 'true' },
          h('span', { class: 'prog-dblock-wd' }, fmt.date(d, { month: 'short' }).replace('.', '')),
          h('span', { class: 'prog-dblock-d' }, String(d.getDate()))),
        h('div', { class: 'li-main' },
          h('div', { class: 'prog-hsub' }, s ? sessionIcon(s, 14) : null, h('span', { class: 'prog-hsub-t' }, s ? (s.name || 'Allenamento') : cap(fmt.date(d, { weekday: 'long' }))), pr ? tag('Record') : null),
          h('div', { class: 'prog-sets' }, x.sets.map(t => h('span', { class: 'prog-set' + (t.type === 'warmup' ? ' warm' : '') }, t.sec && !t.reps ? (t.weight ? W(t.weight) + '×' : '') + fmt.time(t.sec) : `${W(t.weight || 0)}×${t.reps}` + Store.setDrops(t).map(d => ` + ${W(d.weight || 0)}×${d.reps}`).join(''))), markTags(marks[x.sessionId])),
          noteLine(notes)),
        s ? h('span', { class: 'li-chev', html: App.icon('chevron-right', 18) }) : null);
      if (s) tappable(row, () => sessionSheet(s));
      return row;
    }))));
  }

  // ---------- storico ----------
  function renderHistory(box) {
    const all = sessions().slice().sort((a, b) => b.date.localeCompare(a.date));
    if (!all.length) { box.append(emptyState({ icon: 'calendar', title: 'Nessun allenamento', text: 'Gli allenamenti completati compariranno qui, mese per mese.' })); return; }
    const groups = [];
    all.forEach(s => {
      const d = new Date(s.date);
      let g = groups[groups.length - 1];
      const key = d.getFullYear() + '-' + d.getMonth();
      if (!g || g.key !== key) { g = { key, d, items: [], vol: 0 }; groups.push(g); }
      g.items.push(s); g.vol += sessionVol(s);
    });
    const thisYear = new Date().getFullYear();
    groups.forEach((g, gi) => {
      const n = g.items.length;
      const title = cap(fmt.date(g.d, g.d.getFullYear() === thisYear ? { month: 'long' } : { month: 'long', year: 'numeric' }));
      const s = sect(title, sectSub(`${n} allenament${n === 1 ? 'o' : 'i'} · ${vol(g.vol)}`),
        h('div', { class: 'list' }, g.items.map(x => { const r = sessionRow(x); return window.SessionEdit ? SessionEdit.attach(r, x.id) : r; })));   // pressione lunga = modifica (5.3)
      if (gi === 0) s.classList.remove('rv');
      box.append(s);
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

      const seg = h('div', { class: 'segmented prog-tabs', role: 'tablist', 'aria-label': 'Sezioni' });
      const bar = h('div', { class: 'prog-bar' }, seg);
      const sentinel = h('div', { class: 'prog-sentinel', 'aria-hidden': 'true' });
      const body = h('div', { class: 'prog-body' });
      const today = cap(fmt.date(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }));
      container.append(
        h('header', { class: 'page-head prog-head' }, h('div', { class: 'page-head-text' }, h('span', { class: 'eyebrow-date' }, today), h('h1', { class: 'large-title' }, 'Progressi'))),
        sentinel, bar, body);
      const top = () => { if (window.scrollY > 0) window.scrollTo(0, 0); };
      body.addEventListener('prog-tab', e => { st.tab = e.detail.tab; st.ex = null; draw(true); drawSeg(); top(); });
      body.addEventListener('prog-ex', e => { st.from = st.tab; st.tab = 'exercises'; st.ex = e.detail.id; draw(true); drawSeg(); top(); });
      // chiude il dettaglio di un esercizio e torna da dove lo si era aperto (Panoramica o elenco Esercizi)
      function closeDetail() { st.ex = null; if (st.from) { st.tab = st.from; st.from = null; } draw(true); drawSeg(); top(); }

      // la barra delle sezioni resta sotto la #topbar: diventa una capsula di vetro SOLO quando galleggia sul contenuto.
      // Niente lavoro durante lo scorrimento: un IntersectionObserver guarda un segnaposto subito sopra la barra.
      let io = null, ioRaf = 0;
      function watchBar() {
        if (io) { io.disconnect(); io = null; }
        if (!bar.isConnected || !('IntersectionObserver' in window)) return;
        const stickTop = parseFloat(getComputedStyle(bar).top) || 0;
        io = new IntersectionObserver(es => {
          const e = es[es.length - 1];
          bar.classList.toggle('stuck', !e.isIntersecting && e.boundingClientRect.top < stickTop + 1);
        }, { rootMargin: `-${Math.round(stickTop) + 1}px 0px 0px 0px`, threshold: 0 });
        io.observe(sentinel);
      }
      const onResize = () => { cancelAnimationFrame(ioRaf); ioRaf = requestAnimationFrame(watchBar); };
      ioRaf = requestAnimationFrame(watchBar);
      window.addEventListener('resize', onResize, { passive: true });

      let drawn = false;
      function drawSeg() {
        seg.innerHTML = '';
        TABS.forEach(([id, label]) => seg.append(h('button', { type: 'button', role: 'tab', 'aria-selected': st.tab === id ? 'true' : 'false', class: st.tab === id ? 'active' : '', onClick: () => { if (st.tab !== id || st.ex) { st.tab = id; st.ex = null; st.from = null; App.haptic && App.haptic(6); draw(true); drawSeg(); top(); } } }, label)));
      }
      // tiene l'URL allineato (senza nuovi eventi) così "indietro" dal riepilogo torna alla stessa sezione/esercizio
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
        body.dataset.tab = st.ex ? 'detail' : st.tab;
        if (st.tab === 'overview') renderOverview(body, st, animate);
        else if (st.tab === 'exercises') {
          if (st.ex) renderExerciseDetail(body, st.ex, closeDetail, animate);
          else renderExerciseList(body, st, id => { st.from = null; st.ex = id; draw(true); top(); });
        } else renderHistory(body);
      }
      drawSeg(); draw(true);

      let raf = 0;
      const off = Store.on((s, reason) => {
        if (reason === 'active' || quietSave) return;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          if (!body.isConnected) return;
          // evita di perdere il testo nella ricerca: ridisegna solo se non si sta digitando
          if (st.tab === 'exercises' && !st.ex && document.activeElement && document.activeElement.type === 'search') return;
          // ridisegna restando dov'eri (il contenuto si svuota per un istante)
          const y = window.scrollY;
          draw(false);
          if (y) window.scrollTo(0, y);
        });
      });
      return () => { off(); cancelAnimationFrame(raf); cancelAnimationFrame(ioRaf); if (io) io.disconnect(); window.removeEventListener('resize', onResize); if (relBack) { const r = relBack; relBack = null; r(); } };
    }
  });
})();
