/* GymFlow — vista "Piano" (stile v8 "Liquid", correzioni v5.1): calendario della settimana, prossimo allenamento, andamento, schede,
   settimana tipo (card compatta → foglio con i 7 giorni e i promemoria), serie per muscolo; editor di scheda con selettore d'icona.
   Espone anche i modelli (GF_TEMPLATES / GF_makeRoutines) usati dall'onboarding. */
(function () {
  const { h, icon } = App;
  const DOW = [1, 2, 3, 4, 5, 6, 0];                // Lun → Dom (chiave schedule = getDay())
  const DAYS = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
  const SHORT = ['D', 'L', 'M', 'M', 'G', 'V', 'S'];
  const COLORS = ['#0A84FF', '#30D158', '#FF9F0A', '#FF453A', '#BF5AF2', '#64D2FF', '#FF375F', '#FFD60A'];
  const LEADS = [[0, '0 min'], [15, '15 min'], [30, '30 min'], [60, '60 min']];

  // ---------- modelli di scheda (condivisi con l'onboarding) ----------
  // routine: [nome, colore (solo dati), icona, esercizi] · ex: [exId, serie, ripetizioni, recupero s]
  const RAW = [
    {
      id: 'fullbody', name: 'Full Body', desc: 'Tutto il corpo ad ogni allenamento', days: [2, 3], routines: [
        ['Full Body A', '#0A84FF', 'w-full', [['squat', 3, 8, 120], ['panca-piana', 3, 8, 120], ['rematore-manubrio', 3, 10, 90], ['lento-avanti-manubri', 3, 10, 90], ['stacco-rumeno-manubri', 3, 10, 90], ['crunch', 3, 15, 60]]],
        ['Full Body B', '#30D158', 'w-full', [['leg-press', 3, 10, 120], ['panca-inclinata-manubri', 3, 10, 90], ['lat-machine', 3, 10, 90], ['alzate-laterali', 3, 15, 60], ['hip-thrust', 3, 10, 90], ['crunch-cavi', 3, 15, 60]]]
      ]
    },
    {
      id: 'upperlower', name: 'Upper / Lower', desc: 'Parte alta e parte bassa a giorni alterni', days: [4], routines: [
        ['Upper', '#0A84FF', 'w-shoulders', [['panca-piana', 4, 8, 120], ['rematore-bilanciere', 4, 8, 120], ['lento-avanti-manubri', 3, 10, 90], ['lat-machine', 3, 10, 90], ['curl-manubri', 3, 12, 60], ['pushdown-cavi', 3, 12, 60]]],
        ['Lower', '#30D158', 'w-legs', [['squat', 4, 8, 150], ['stacco-rumeno', 3, 10, 120], ['leg-press', 3, 12, 120], ['leg-curl-sdraiato', 3, 12, 75], ['hip-thrust', 3, 10, 90], ['calf-raise-in-piedi', 4, 15, 60]]]
      ]
    },
    {
      id: 'ppl', name: 'Push / Pull / Legs', desc: 'Spinta, trazione e gambe', days: [5, 6], routines: [
        ['Push', '#0A84FF', 'w-chest', [['panca-piana', 4, 8, 120], ['panca-inclinata-manubri', 3, 10, 90], ['lento-avanti-manubri', 3, 10, 90], ['alzate-laterali', 3, 15, 60], ['pushdown-cavi', 3, 12, 60], ['french-press', 3, 10, 60]]],
        ['Pull', '#30D158', 'w-back', [['trazioni', 4, 8, 120], ['rematore-bilanciere', 4, 8, 120], ['pulley-basso', 3, 10, 90], ['face-pull', 3, 15, 60], ['curl-bilanciere', 3, 10, 60], ['curl-a-martello', 3, 12, 60]]],
        ['Legs', '#FF9F0A', 'w-legs', [['squat', 4, 8, 150], ['stacco-rumeno', 3, 10, 120], ['leg-press', 3, 12, 120], ['leg-curl-sdraiato', 3, 12, 75], ['calf-raise-in-piedi', 4, 15, 60], ['crunch-cavi', 3, 15, 60]]]
      ]
    },
    {
      id: 'home', name: 'Corpo libero', desc: 'Senza attrezzi, anche a casa', days: [2, 3, 4], routines: [
        ['Corpo libero', '#BF5AF2', 'w-stretch', [['push-up', 3, 12, 60], ['squat-corpo-libero', 3, 15, 60], ['affondi-camminati', 3, 12, 60], ['dip-panca', 3, 12, 60], ['glute-bridge', 3, 15, 45], ['mountain-climber', 3, 20, 45]]]
      ]
    }
  ];
  const TEMPLATES = RAW.map(t => ({
    id: t.id, name: t.name, desc: t.desc, days: t.days,
    routines: t.routines.map(([name, color, ic, ex]) => ({ name, color, icon: ic, exercises: ex.map(([exId, sets, reps, rest]) => ({ exId, sets, reps, weight: 0, rest })) }))
  }));
  window.GF_TEMPLATES = TEMPLATES;
  /** Crea oggetti Routine reali (id nuovi) da un modello. */
  window.GF_makeRoutines = function (tpl) {
    return tpl.routines.map((tr, i) => ({
      id: Store.uid() + i, name: tr.name, color: tr.color || COLORS[i % COLORS.length], icon: tr.icon || undefined, notes: tr.notes || '',
      exercises: tr.exercises.map(e => ({ ...e }))
    }));
  };

  // ---------- helpers ----------
  const ic = (n, s) => h('span', { class: 'icon', html: icon(n, s || 20) });
  const S = () => Store.state;
  const routines = () => (Array.isArray(S().routines) ? S().routines : []);
  const routineById = id => routines().find(r => r.id === id) || null;
  const clone = o => JSON.parse(JSON.stringify(o));
  const numStr = v => String(Math.round(v * 100) / 100).replace('.', ',');
  const parseNum = s => parseFloat(String(s).replace(',', '.'));
  const leadOf = e => { const n = parseInt(e && e.lead, 10); return isFinite(n) && n > 0 ? n : 0; };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  /** icona della scheda (scelta dall'utente o indovinata da nome/muscoli). routine.color resta nei dati ma non si mostra più */
  const rIcon = (r, size) => (App.routineIcon ? App.routineIcon(r, size || 18) : icon('dumbbell', size || 18));
  const rIconName = r => (App.routineIconName ? App.routineIconName(r) : 'dumbbell');
  /** cerchio con l'icona della scheda (li-icon tenue d'accento) */
  const ricon = (r, cls, size) => h('span', { class: 'li-icon accent plan-ri' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true', html: rIcon(r, size) });
  const estMin = r => { try { return window.PlanNext && PlanNext.estMinutes ? PlanNext.estMinutes(r) : 0; } catch (e) { return 0; } };
  function musclesOf(r) {
    const out = [];
    (r.exercises || []).forEach(e => { const m = Store.exercise(e.exId).muscle; if (m && m !== 'Altro' && !out.includes(m)) out.push(m); });
    return out;
  }
  function musclesText(r) {
    const m = musclesOf(r); if (!m.length) return '';
    return m.slice(0, 3).join(', ') + (m.length > 3 ? ` +${m.length - 3}` : '');
  }
  function daysOfRoutine(id) {
    const sch = S().schedule || {};
    const weekly = DOW.filter(d => sch[d] && sch[d].routineId === id).map(d => DAYS[d].slice(0, 3));
    const today = Store.dayKey(new Date()), ov = S().overrides || {};
    const once = Object.keys(ov).sort().filter(k => k >= today && ov[k] && ov[k].routineId === id).slice(0, 2).map(k => { const dt = new Date(k + 'T12:00:00'); return dt.getDate() + ' ' + App.fmt.date(dt, { month: 'short' }).replace('.', ''); });
    return weekly.concat(once);
  }
  const leadText = n => n ? `avviso ${n} min prima` : 'avviso alla partenza';
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  /** secondi <-> "m:ss" (per durate e recuperi) */
  const mss = v => { v = Math.max(0, Math.round(v)); return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); };
  const parseMss = t => { t = String(t || '').trim(); if (t.includes(':')) { const [m, s] = t.split(':'); return (parseInt(m, 10) || 0) * 60 + (parseInt(s, 10) || 0); } return parseNum(t); };
  /** stepper: − input + ; onChange(valore numerico) */
  function stepper(value, o) {
    const { step = 1, min = 0, max = 9999, dec = 0, label = '', onChange, time = false } = o;
    const show = time ? mss : numStr, read = time ? parseMss : parseNum;
    const fix = v => { if (!isFinite(v)) v = min; v = Math.min(max, Math.max(min, v)); return dec ? Math.round(v * 100) / 100 : Math.round(v); };
    const input = h('input', { type: 'text', inputMode: time ? 'text' : dec ? 'decimal' : 'numeric', value: show(value), 'aria-label': label, class: 'num', enterkeyhint: 'done' });
    const set = v => { v = fix(v); input.value = show(v); onChange && onChange(v); };
    const cur = () => { const v = read(input.value); return isFinite(v) ? v : value; };
    input.addEventListener('change', () => set(read(input.value)));
    input.addEventListener('focus', () => { try { input.select(); } catch (e) { } });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    return h('div', { class: 'stepper plan-stepper' },
      h('button', { type: 'button', 'aria-label': 'Diminuisci ' + label, onClick: () => { App.haptic(6); set(cur() - step); }, html: icon('minus', 18) }),
      input,
      h('button', { type: 'button', 'aria-label': 'Aumenta ' + label, onClick: () => { App.haptic(6); set(cur() + step); }, html: icon('plus', 18) }));
  }

  // ---------- vista ----------
  const MAXW = 3;                                     // settimane in avanti consentite (0 = questa settimana)
  const MINW = -12;                                   // settimane passate visibili (si vede cosa hai fatto)
  let resumeWeek = null;                              // tornando dal riepilogo di un giorno passato si riapre la stessa settimana (e lo stesso giorno)
  const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const px = v => 'translate3d(' + Math.round(v * 100) / 100 + 'px,0,0)';
  const EASE_IOS = 'cubic-bezier(.32,.72,0,1)';
  /** fa scorrere un elemento da fromX a toX (px): lo stato finale è già applicato, l'animazione è solo estetica */
  function slide(el, fromX, toX, ms, fade) {
    el.style.transform = toX ? px(toX) : '';
    if (ms > 0 && el.animate) {
      const a = { transform: px(fromX) }, b = { transform: px(toX) };
      if (fade === 'out') { a.opacity = 1; b.opacity = .2; } else if (fade === 'in') { a.opacity = .2; b.opacity = 1; }
      try { el.animate([a, b], { duration: ms, easing: EASE_IOS }); } catch (e) { }
    }
  }

  function render(container) {
    // weekOff: 0 = questa settimana, 1.. = prossime, -1.. = passate · selIdx: giorno selezionato nella settimana (0 = lunedì)
    let editor = null, firstPaint = true, reorder = false, weekOff = 0, selIdx = (new Date().getDay() + 6) % 7;
    if (resumeWeek && Date.now() - resumeWeek.t < 15 * 60e3) { weekOff = resumeWeek.off; if (resumeWeek.idx != null) selIdx = resumeWeek.idx; }
    resumeWeek = null;
    const unsub = Store.on(() => { if (!editor) draw(); });

    function save(reason) { Store.save(reason || 'change'); }

    // testata persistente: #topbar (app.js) osserva QUESTO .large-title, quindi non va ricreato a ogni ridisegno
    const eyebrowEl = h('span', { class: 'eyebrow-date plan-eyebrow num' });
    const addBtn = h('button', { class: 'icon-btn glass plan-add', type: 'button', 'aria-label': 'Nuova scheda', onClick: () => openAddMenu(), html: icon('plus', 22) });
    const headEl = h('header', { class: 'page-head plan-pagehead' },
      h('div', { class: 'page-head-text' }, eyebrowEl, h('h1', { class: 'large-title' }, 'Piano')),
      addBtn);
    const monthLabel = off => {
      const m = Store.startOfWeek(new Date()); m.setDate(m.getDate() + 7 * off);
      const e = new Date(m); e.setDate(e.getDate() + 6);
      const mo = d => App.fmt.date(d, { month: 'long' });
      return m.getMonth() === e.getMonth() ? `${mo(m)} ${m.getFullYear()}`
        : `${App.fmt.date(m, { month: 'short' }).replace('.', '')} – ${App.fmt.date(e, { month: 'short' }).replace('.', '')} ${e.getFullYear()}`;
    };
    eyebrowEl.textContent = monthLabel(weekOff);

    function draw() {
      const y = window.scrollY, enter = firstPaint;
      let root;
      try { root = editor ? drawEditor(enter) : drawMain(enter); }
      catch (e) { console.error(e); root = h('div', { class: 'plan-root' }, headEl, h('div', { class: 'empty' }, 'Errore nel Piano: ' + e.message)); }
      container.replaceChildren(root);
      if (!enter) window.scrollTo(0, y);
      firstPaint = false;
    }

    const sectionHead = (title, link) => h('div', { class: 'section-head plan-shead' }, h('h2', { class: 'section-title' }, title), link || null);
    /** sezione (titolo + contenuto) che entra allo scorrimento solo alla prima apertura: ai ridisegni (salvataggi) resta ferma */
    const section = (enter, cls, ...kids) => h('section', { class: 'plan-sec ' + (cls || '') + (enter ? ' rv' : '') }, ...kids);

    // ===== schermata principale =====
    function drawMain(enter) {
      const root = h('div', { class: 'plan-root' + (enter ? ' plan-in' : '') });
      const rs = routines();
      addBtn.classList.toggle('hidden', !rs.length);
      root.append(headEl);
      // card extra del Piano (js/plan-next.js, js/plan-balance.js): se un modulo manca o fallisce, il resto della pagina resta
      const extra = (mod, fn, opts) => { try { const m = window[mod]; return m && typeof m[fn] === 'function' ? m[fn](opts) : null; } catch (e) { console.warn(mod + '.' + fn, e); return null; } };
      if (!rs.length) { root.append(...emptyBlock(enter)); return root; }

      root.append(weekCal());
      const spot = extra('PlanNext', 'card');
      if (spot) root.append(spot);
      // Andamento: solo l'obiettivo della settimana (il riquadro "Rispettato" è stato tolto su richiesta dell'utente)
      const goal = extra('PlanNext', 'goal', { animate: enter });
      if (goal) root.append(section(enter, 'plan-sec-trend', sectionHead('Andamento'), h('div', { class: 'plan-duo one' }, goal)));
      root.append(routinesBlock(enter));
      root.append(weekTypeBlock(enter));
      const mus = extra('PlanBalance', 'muscles', { animate: enter });
      if (mus) root.append(section(enter, '', sectionHead('Serie per muscolo'), mus));
      return root;
    }

    // ----- stato vuoto: nessuna scheda → card vuota + modelli pronti a un tocco -----
    function emptyBlock(enter) {
      return [
        h('div', { class: 'empty plan-empty' },
          h('div', { class: 'empty-icon', html: icon('dumbbell', 26) }),
          h('div', { class: 'empty-title' }, 'Crea la tua prima scheda'),
          h('p', { class: 'plan-empty-t' }, 'Una scheda è l’elenco degli esercizi di un allenamento. Parti da un modello o creane una tua.'),
          h('button', { class: 'btn primary plan-empty-go', type: 'button', onClick: () => openEditor(null) }, ic('plus', 18), 'Crea scheda')),
        section(enter, '', sectionHead('Modelli pronti'), templateList(t => createFromTemplate(t)))
      ];
    }
    /** modelli pronti: a sinistra l'icona (della prima scheda) del modello */
    const tplIcon = t => ricon(t.routines[0]);
    const templateList = onPick => h('div', { class: 'list plan-tpl' }, TEMPLATES.map((t, i) => h('button', { type: 'button', class: 'list-item plan-menu-item', style: '--i:' + i, onClick: () => onPick(t) },
      tplIcon(t),
      h('div', { class: 'li-main' },
        h('div', { class: 'li-title' }, t.name),
        h('div', { class: 'li-sub' }, `${plural(t.routines.length, 'scheda', 'schede')} · ${t.desc}`)),
      h('span', { class: 'li-trailing plan-plus', html: icon('plus', 18) }))));

    // ----- calendario della settimana: trascinabile (dito/mouse), frecce e tastiera; date vere, settimane passate e prossime.
    //       Il giorno selezionato è una bolla piena; sotto, il dettaglio del giorno (tocca di nuovo il giorno per modificarlo). -----
    function weekCal() {
      const now = new Date(), todayKey = Store.dayKey(now), today0 = new Date(now); today0.setHours(0, 0, 0, 0);
      const monOf = off => { const m = Store.startOfWeek(now); m.setDate(m.getDate() + 7 * off); m.setHours(0, 0, 0, 0); return m; };
      const dateAt = (off, i) => { const d = monOf(off); d.setDate(d.getDate() + i); return d; };
      const dm = d => `${d.getDate()} ${App.fmt.date(d, { month: 'short' }).replace('.', '')}`;
      const rangeOf = off => { const m = monOf(off), e = new Date(m); e.setDate(e.getDate() + 6); return `${dm(m)} – ${dm(e)}`; };
      const titleOf = off => off === 0 ? 'Questa settimana' : off === 1 ? 'Prossima settimana' : off === -1 ? 'Settimana scorsa' : off > 1 ? `Tra ${off} settimane` : `${-off} settimane fa`;
      // allenamenti fatti, per giorno (il più recente del giorno): nelle settimane passate si vede cosa hai fatto davvero
      const doneByDay = {};
      (S().sessions || []).forEach(s => { const k = Store.dayKey(s.date); if (!doneByDay[k]) doneByDay[k] = s; });

      let busy = false, suppressClick = false, drag = null;
      let cur = buildStrip(weekOff);

      const titleEl = h('div', { class: 'plan-wk-title' });
      const subEl = h('div', { class: 'plan-wk-sub num' });
      const todayBtn = h('button', { class: 'btn sm tinted plan-wk-today', type: 'button', onClick: () => goTo(0) }, 'Oggi');
      const prevBtn = h('button', { class: 'icon-btn plan-wk-btn', type: 'button', 'aria-label': 'Settimana precedente', onClick: () => go(-1), html: icon('chevron-left', 18) });
      const nextBtn = h('button', { class: 'icon-btn plan-wk-btn', type: 'button', 'aria-label': 'Settimana successiva', onClick: () => go(1), html: icon('chevron-right', 18) });
      const titleBox = h('div', { class: 'plan-wk-ttl', 'aria-live': 'polite' }, titleEl, subEl);
      const head = h('div', { class: 'plan-wk-head' }, titleBox, todayBtn, h('div', { class: 'plan-wk-nav' }, prevBtn, nextBtn));
      const view = h('div', {
        class: 'plan-wk-view', tabindex: '0', role: 'group', 'aria-roledescription': 'carosello',
        'aria-label': 'Settimana: usa le frecce sinistra e destra per cambiarla'
      }, cur);
      const detail = h('div', { class: 'plan-day', 'aria-live': 'polite' });
      const card = h('section', { class: 'card plan-cal', 'aria-label': 'Calendario della settimana' }, head, view, detail);

      function updateHead(animate, dir) {
        titleEl.textContent = titleOf(weekOff); subEl.textContent = rangeOf(weekOff);
        eyebrowEl.textContent = monthLabel(weekOff);
        prevBtn.disabled = weekOff <= MINW; nextBtn.disabled = weekOff >= MAXW;
        todayBtn.classList.toggle('off', weekOff === 0);
        todayBtn.tabIndex = weekOff === 0 ? -1 : 0; todayBtn.setAttribute('aria-hidden', weekOff === 0 ? 'true' : 'false');
        if (animate && !reducedMotion() && titleBox.animate) {
          try { titleBox.animate([{ opacity: 0, transform: `translate3d(${dir * 14}px,0,0)` }, { opacity: 1, transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.16,1,.3,1)' }); } catch (e) { }
        }
      }

      function buildStrip(off) {
        const strip = h('div', { class: 'plan-strip' });
        DOW.forEach((d, i) => {
          const date = dateAt(off, i), key = Store.dayKey(date);
          const e = Store.entryOn(date); const r = e && e.routineId ? routineById(e.routineId) : null;
          const isToday = key === todayKey, once = Store.hasOverride(date), past = date < today0;
          const done = doneByDay[key] || null;
          // giorni passati: conta ciò che hai fatto (spunta), non ciò che era in programma (anello vuoto = saltato)
          const showR = past ? null : r, missed = past && r && !done;
          const mark = done ? h('span', { class: 'plan-sd-m ok', html: icon('check', 12) })
            : showR ? h('span', { class: 'plan-sd-m ic' + (once ? ' once' : ''), html: rIcon(showR, 13) })
              : missed ? h('span', { class: 'plan-sd-m miss' }, h('i'))
                : h('span', { class: 'plan-sd-m' });
          const b = h('button', {
            type: 'button', 'data-i': String(i),
            class: 'plan-sd' + (isToday ? ' today' : '') + (showR ? ' on' : '') + (once && showR ? ' once' : '') + (past ? ' past' : '') + (done ? ' done' : '') + (off === weekOff && i === selIdx ? ' sel' : ''),
            'aria-pressed': off === weekOff && i === selIdx ? 'true' : 'false',
            onClick: () => tapDay(i),
            'aria-label': DAYS[d] + ' ' + date.getDate() + (done ? ': fatto ' + (done.name || 'allenamento') : showR ? ': ' + showR.name + ' alle ' + ((e && e.time) || '18:00') + (once ? ' (solo questo giorno)' : '') : missed ? ': saltato ' + r.name : past ? ': nessun allenamento' : ': riposo') + (isToday ? ' (oggi)' : '')
          },
            h('span', { class: 'plan-sd-l' }, SHORT[d]),
            h('span', { class: 'plan-sd-n num' }, String(date.getDate())),
            mark);
          strip.append(b);
        });
        return strip;
      }

      // ----- selezione del giorno: la bolla si sposta, il dettaglio cambia con una dissolvenza -----
      function markSel(strip) {
        strip.querySelectorAll('.plan-sd').forEach(b => { const on = +b.dataset.i === selIdx; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      }
      function tapDay(i) {
        if (i === selIdx) { openDay(dateAt(weekOff, i)); return; }      // secondo tocco: si modifica il giorno
        App.haptic(6);
        const dir = i > selIdx ? 1 : -1;
        selIdx = i; markSel(cur); paintDetail(true, dir);
      }
      function paintDetail(animate, dir) {
        const date = dateAt(weekOff, selIdx), key = Store.dayKey(date), d = date.getDay();
        const isToday = key === todayKey, past = date < today0;
        const diff = Math.round((date - today0) / 864e5);
        const when = (isToday ? 'Oggi · ' : diff === 1 ? 'Domani · ' : diff === -1 ? 'Ieri · ' : '') + DAYS[d].toLowerCase() + ' ' + date.getDate() + ' ' + App.fmt.date(date, { month: 'long' });
        const e = Store.entryOn(date), r = e && e.routineId ? routineById(e.routineId) : null;
        const done = doneByDay[key] || null, once = Store.hasOverride(date);
        let row;
        const rowBtn = (onClick, label, ...kids) => h('button', { type: 'button', class: 'plan-day-row', 'aria-label': label, onClick }, ...kids);
        const main = (t, s) => h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, t), s ? h('span', { class: 'li-sub num' }, s) : null);
        if (done) {
          const n = (done.entries || []).length;
          const sub = ['Fatto', done.durationSec ? App.fmt.dur(done.durationSec) : '', n ? plural(n, 'esercizio', 'esercizi') : ''].filter(Boolean).join(' · ');
          row = rowBtn(() => openSummary(done), 'Apri il riepilogo di ' + (done.name || 'allenamento'),
            h('span', { class: 'li-icon solid', html: icon('check', 16) }), main(done.name || 'Allenamento', sub),
            h('span', { class: 'li-chev', html: icon('chevron-right', 18) }));
        } else if (past) {
          row = h('div', { class: 'plan-day-row static' },
            h('span', { class: 'li-icon plain', html: icon(r ? 'x' : 'moon', 18) }),
            main(r ? 'Saltato' : 'Nessun allenamento', r ? r.name : 'Giorno di riposo'));
        } else if (r) {
          const sub = (e.time || '18:00') + ' · ' + (e.alarm ? leadText(leadOf(e)) : 'senza avviso') + (once ? ' · solo questo giorno' : '');
          row = rowBtn(() => openDay(date), 'Modifica ' + when,
            ricon(r), main(r.name, sub),
            h('span', { class: 'plan-day-act' }, 'Modifica'));
        } else {
          row = rowBtn(() => openDay(date), 'Programma un allenamento ' + when,
            h('span', { class: 'li-icon plain', html: icon('moon', 18) }), main('Riposo', 'Tocca per programmare un allenamento'),
            h('span', { class: 'plan-day-act', html: icon('plus', 18) }));
        }
        const inner = h('div', { class: 'plan-day-in' }, h('div', { class: 'plan-day-when' }, cap(when)), row);
        detail.replaceChildren(inner);
        if (animate && !reducedMotion() && inner.animate) {
          try { inner.animate([{ opacity: 0, transform: `translate3d(${(dir || 0) * 16}px,0,0)` }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' }); } catch (e) { }
        }
      }
      function openSummary(s) { resumeWeek = { off: weekOff, idx: selIdx, t: Date.now() }; App.navigate('workout', { summary: s.id }); }

      updateHead(false, 0);
      paintDetail(false, 0);

      /** cambio settimana completato: la nuova entra, la vecchia esce */
      function settle(dir, neigh, curX, to) {
        busy = true;
        const W = view.clientWidth || 320, old = cur, hadFocus = view.contains(document.activeElement);
        weekOff = to != null ? to : weekOff + dir; cur = neigh;
        if (to === 0) selIdx = (now.getDay() + 6) % 7;                    // "Oggi": si seleziona oggi
        markSel(cur);                                                     // la vecchia esce con la sua bolla, la nuova entra con la sua
        updateHead(true, dir); paintDetail(true, dir);
        const ms = reducedMotion() ? 0 : 460;
        slide(old, curX, -dir * W, ms, 'out');
        slide(neigh, dir * W + curX, 0, ms, 'in');
        setTimeout(() => {
          old.remove(); neigh.classList.remove('plan-strip-abs'); neigh.style.transform = ''; busy = false;
          if (hadFocus && view.isConnected) { try { view.focus({ preventScroll: true }); } catch (e) { } }
        }, ms + 40);
      }
      /** la striscia scatta indietro */
      function revert(d) {
        busy = true;
        const W = view.clientWidth || 320, ms = reducedMotion() ? 0 : 340;
        slide(cur, d.off, 0, ms);
        if (d.neigh) slide(d.neigh, d.dir * W + d.off, d.dir * W, ms);
        setTimeout(() => { if (d.neigh) d.neigh.remove(); cur.style.transform = ''; busy = false; }, ms + 40);
      }
      /** frecce / tastiera: una settimana avanti (+1) o indietro (-1) */
      function go(dir) {
        if (busy || drag && drag.active) return;
        const to = weekOff + dir;
        if (to < MINW || to > MAXW) {
          if (!reducedMotion() && cur.animate) { try { cur.animate([{ transform: 'none' }, { transform: px(-dir * 14) }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); } catch (e) { } }
          return;
        }
        App.haptic(6);
        const neigh = buildStrip(to); neigh.classList.add('plan-strip-abs'); view.append(neigh);
        settle(dir, neigh, 0);
      }
      /** salto diretto a una settimana ("Oggi") */
      function goTo(to) {
        if (busy || drag && drag.active) return;
        if (to === weekOff) { const t = (now.getDay() + 6) % 7; if (t !== selIdx) tapDay(t); return; }
        App.haptic(6);
        const neigh = buildStrip(to); neigh.classList.add('plan-strip-abs'); view.append(neigh);
        settle(to > weekOff ? 1 : -1, neigh, 0, to);
      }

      // ----- trascinamento: tocco (touch events, i più affidabili nella WebView di Android) e mouse (pointer events) -----
      // touch-action: pan-y sul contenitore: lo scroll verticale resta del browser, quello orizzontale è nostro
      function dragStart(x, y, ts) {
        if (busy) return false;
        suppressClick = false;
        drag = { x0: x, y0: y, active: false, dir: 0, neigh: null, off: 0, pts: [[ts, x]] };
        return true;
      }
      /** true = il gesto è orizzontale e lo gestiamo noi (il chiamante può bloccare lo scroll) */
      function dragMove(x, y, ts) {
        if (!drag) return false;
        const dx = x - drag.x0, dy = y - drag.y0;
        if (!drag.active) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return false;
          if (Math.abs(dy) > Math.abs(dx) * 1.2) { drag = null; return false; }     // gesto verticale: è lo scroll della pagina
          drag.active = true; suppressClick = true; view.classList.add('dragging');
        }
        drag.pts.push([ts, x]); if (drag.pts.length > 8) drag.pts.shift();
        const W = view.clientWidth || 320;
        const dir = dx < 0 ? 1 : -1, to = weekOff + dir, valid = to >= MINW && to <= MAXW;
        if (drag.dir !== dir) {                                              // cambio di direzione: la striscia vicina cambia lato
          if (drag.neigh) { drag.neigh.remove(); drag.neigh = null; }
          drag.dir = dir;
          if (valid) { drag.neigh = buildStrip(to); drag.neigh.classList.add('plan-strip-abs'); view.append(drag.neigh); }
        }
        const off = valid ? dx * .92 : dx * .26;                             // un po' di resistenza (molta di più ai limiti)
        drag.off = off;
        cur.style.transform = px(off);
        if (drag.neigh) drag.neigh.style.transform = px(dir * W + off);
        return true;
      }
      function dragEnd(x, cancelled) {
        const d = drag; drag = null;
        if (!d || !d.active) return;
        view.classList.remove('dragging');
        setTimeout(() => { suppressClick = false; }, 150);
        const dx = x - d.x0;
        // velocità sugli ultimi ~120 ms
        let v = 0; const last = d.pts[d.pts.length - 1];
        for (let i = 0; i < d.pts.length - 1; i++) if (last[0] - d.pts[i][0] <= 120) { const dt = last[0] - d.pts[i][0]; if (dt > 0) v = (last[1] - d.pts[i][1]) / dt; break; }
        const fast = Math.abs(v) > .5 && Math.sign(v) === Math.sign(dx) && Math.abs(dx) > 14;
        if (!cancelled && d.neigh && (Math.abs(dx) > 50 || fast)) { App.haptic(6); settle(d.dir, d.neigh, d.off); }
        else revert(d);
      }
      // dito
      let touching = false;
      view.addEventListener('touchstart', e => {
        if (e.touches.length !== 1) { if (drag) dragEnd(drag.x0 + drag.off, true); touching = false; return; }
        const t = e.touches[0]; touching = dragStart(t.clientX, t.clientY, e.timeStamp);
      }, { passive: true });
      view.addEventListener('touchmove', e => {
        if (!touching || e.touches.length !== 1) return;
        const t = e.touches[0];
        if (dragMove(t.clientX, t.clientY, e.timeStamp) && e.cancelable) e.preventDefault();
      }, { passive: false });
      const touchEnd = (cancelled) => e => {
        if (!touching) return; touching = false;
        const t = e.changedTouches && e.changedTouches[0];
        dragEnd(t ? t.clientX : (drag ? drag.x0 + drag.off : 0), cancelled);
      };
      view.addEventListener('touchend', touchEnd(false));
      view.addEventListener('touchcancel', touchEnd(true));
      // mouse (computer / tablet con mouse)
      let mouseId = null;
      view.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        if (dragStart(e.clientX, e.clientY, e.timeStamp)) mouseId = e.pointerId;
      });
      view.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse' || e.pointerId !== mouseId) return;
        const was = drag && drag.active;
        if (dragMove(e.clientX, e.clientY, e.timeStamp) && !was) { try { view.setPointerCapture(e.pointerId); } catch (err) { } }
      });
      const mouseEnd = cancelled => e => {
        if (e.pointerType !== 'mouse' || e.pointerId !== mouseId) return; mouseId = null;
        try { view.releasePointerCapture(e.pointerId); } catch (err) { }
        dragEnd(e.clientX, cancelled);
      };
      view.addEventListener('pointerup', mouseEnd(false));
      view.addEventListener('pointercancel', mouseEnd(true));
      // dopo un trascinamento il "click" sul giorno non deve aprire nulla
      view.addEventListener('click', e => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);
      view.addEventListener('keydown', e => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      });
      return card;
    }

    // ----- sheet giorno: "solo questo giorno" oppure "ogni <giorno>" -----
    function openDay(date, opt) {
      const day0 = new Date(date); day0.setHours(0, 0, 0, 0);
      const today0 = new Date(); today0.setHours(0, 0, 0, 0);
      if (day0 < today0) {
        // giorno passato: si apre il riepilogo di quello che hai fatto (se c'è)
        const s = (S().sessions || []).find(x => Store.dayKey(x.date) === Store.dayKey(day0));
        if (s) { resumeWeek = { off: weekOff, idx: selIdx, t: Date.now() }; App.navigate('workout', { summary: s.id }); }
        else App.toast('Nessun allenamento in questo giorno');
        return;
      }
      const d = day0.getDay(), dayName = DAYS[d], dayLow = dayName.toLowerCase();
      const dateTxt = `${day0.getDate()} ${App.fmt.date(day0, { month: 'long' })}`;
      const sch = (S().schedule = S().schedule || {});
      const weekly = sch[d] && routineById(sch[d].routineId) ? sch[d] : null;
      const had = Store.hasOverride(day0);
      const weeklyMode = !!(opt && opt.weekly);                // dalla "Settimana tipo": si modifica il giorno ripetuto
      const cur = weeklyMode ? weekly : Store.entryOn(day0);
      let scope = weeklyMode ? 'weekly' : (had || weekly) ? 'once' : 'weekly';   // un giorno già ripetuto di solito si cambia solo quella volta
      let routineId = cur && routineById(cur.routineId) ? cur.routineId : null;
      let time = (cur && cur.time) || '18:00';
      let alarm = cur ? !!cur.alarm : true;
      let lead = cur ? leadOf(cur) : 30;

      const scopeSeg = h('div', { class: 'segmented plan-scope' });
      const scopeNote = h('p', { class: 'plan-note' });
      const choices = h('div', { class: 'list plan-choices' });
      const extra = h('div', { class: 'plan-day-extra' });
      const timeInput = h('input', { class: 'plan-time num', type: 'time', value: time, 'aria-label': 'Orario', onInput: ev => { if (ev.target.value) time = ev.target.value; } });
      const swInput = h('input', { type: 'checkbox', checked: alarm, 'aria-label': 'Ricordami', onChange: ev => { alarm = ev.target.checked; paint(); } });
      const leadSeg = h('div', { class: 'segmented plan-lead' });
      const leadWrap = h('div', { class: 'plan-lead-wrap' }, h('div', { class: 'plan-lead-k' }, 'Quanto prima'), leadSeg);

      function paint() {
        scopeSeg.innerHTML = '';
        [['once', 'Solo questo giorno'], ['weekly', `Ogni ${dayLow}`]].forEach(([k, label]) =>
          scopeSeg.append(h('button', { type: 'button', class: scope === k ? 'active' : '', onClick: () => { scope = k; App.haptic(6); paint(); } }, label)));
        scopeNote.textContent = scope === 'once'
          ? `Vale solo per ${dayLow} ${dateTxt}. Il piano settimanale non cambia.`
          : `Cambia il piano di ogni ${dayLow}, da ${dayLow === 'domenica' ? 'questa' : 'questo'} in poi.`;
        choices.innerHTML = '';
        const item = (id, title, sub, lead) => h('button', { type: 'button', class: 'list-item plan-choice' + (routineId === id ? ' on' : ''), 'aria-pressed': routineId === id ? 'true' : 'false', onClick: () => { routineId = id; App.haptic(6); paint(); } },
          lead,
          h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, title), sub ? h('div', { class: 'li-sub' }, sub) : null),
          h('span', { class: 'plan-check' + (routineId === id ? ' on' : ''), html: icon('check', 14) }));
        choices.append(item(null, 'Riposo', 'Nessun allenamento', h('span', { class: 'li-icon', html: icon('moon', 18) })));
        routines().forEach(r => choices.append(item(r.id, r.name, plural((r.exercises || []).length, 'esercizio', 'esercizi') + (musclesText(r) ? ' · ' + musclesText(r) : ''), ricon(r))));
        extra.classList.toggle('hidden', !routineId);
        leadSeg.innerHTML = '';
        LEADS.forEach(([n, label]) => leadSeg.append(h('button', { type: 'button', class: lead === n ? 'active' : '', onClick: () => { lead = n; App.haptic(6); paint(); } }, label)));
        leadWrap.classList.toggle('hidden', !alarm);
      }

      extra.append(
        h('div', { class: 'plan-sheet-k' }, 'Orario e avviso'),
        h('div', { class: 'list plan-opts' },
          h('label', { class: 'list-item plan-opt' }, h('span', { class: 'li-icon', html: icon('clock', 18) }), h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Ora')), timeInput),
          h('label', { class: 'list-item plan-opt' }, h('span', { class: 'li-icon', html: icon('bell', 18) }),
            h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Ricordami'), h('span', { class: 'li-sub' }, 'Avviso prima di iniziare')),
            h('span', { class: 'switch' }, swInput, h('span'))),
          leadWrap));
      const body = h('div', { class: 'plan-sheet' },
        weeklyMode ? null : h('div', { class: 'plan-scope-wrap' }, scopeSeg, scopeNote),
        h('div', { class: 'plan-sheet-k' }, 'Scheda'), choices, extra);
      if (!routines().length) body.prepend(h('p', { class: 'plan-note' }, 'Non hai ancora nessuna scheda. Creane una, poi assegnala a un giorno.'));
      paint();

      const actions = [{
        label: 'Salva', kind: 'primary', onClick: () => {
          const entry = { routineId, time: time || '18:00', alarm, lead };
          if (scope === 'once') {
            if (!routineId) Store.setOverride(day0, weekly ? 'rest' : null);
            else {
              const same = weekly && weekly.routineId === routineId && (weekly.time || '18:00') === entry.time && !!weekly.alarm === alarm && leadOf(weekly) === lead;
              Store.setOverride(day0, same ? null : entry);
            }
          } else {
            if (!weeklyMode && Store.hasOverride(day0)) Store.setOverride(day0, null);   // la modifica ripetuta sostituisce l'eccezione di questo giorno
            if (!routineId) delete sch[d]; else sch[d] = entry;
            save('change');
          }
          // il calendario si aggiorna da solo: niente avviso (solo se le notifiche non possono arrivare)
          if (routineId && alarm && !notifyOn() && 'Notification' in window && Notification.permission !== 'denied') setTimeout(() => App.toast('Attiva le notifiche in Settimana tipo per ricevere l’avviso'), 2400);
        }
      }];
      if (had && !weeklyMode) actions.push({ label: 'Torna al piano settimanale', kind: 'secondary', onClick: () => { Store.setOverride(day0, null); } });
      actions.push({ label: 'Annulla', kind: 'ghost' });
      App.sheet({ title: weeklyMode ? `Ogni ${dayLow}` : `${dayName} ${dateTxt}`, body, actions, onClose: opt && opt.onClose });
    }

    // ----- schede: card pulite (icona della scheda, esercizi, durata, giorni) -----
    function routinesBlock(enter) {
      const rs = routines();
      const head = sectionHead('Schede', h('button', { class: 'link', type: 'button', onClick: openAddMenu }, ic('plus', 16), 'Nuova'));
      return section(enter, 'plan-sec-routines', head, h('div', { class: 'plan-rgrid' + (enter ? ' stagger' : '') }, rs.map(routineCard)));
    }

    function routineCard(r, i) {
      const n = (r.exercises || []).length, name = r.name || 'Senza nome';
      const days = daysOfRoutine(r.id), mus = musclesText(r), min = n ? estMin(r) : 0;
      const warm = (r.exercises || []).reduce((t, e) => t + (parseInt(e.warm, 10) || 0), 0);
      const timed = (r.exercises || []).some(e => e.timed != null ? e.timed : Store.isTimed(e.exId));
      return h('div', {
        class: 'card tap plan-rc', role: 'button', tabindex: '0', 'aria-label': 'Modifica ' + name, style: '--i:' + i,
        onClick: () => openEditor(r.id), onKeydown: ev => { if (ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); openEditor(r.id); } }
      },
        h('div', { class: 'plan-rc-top' },
          ricon(r, 'plan-rc-ic0', 20),
          h('div', { class: 'plan-rc-main' },
            h('div', { class: 'plan-rc-name' }, h('span', {}, name)),
            h('div', { class: 'plan-rc-meta num' },
              h('span', {}, plural(n, 'esercizio', 'esercizi')),
              min ? h('span', {}, '~' + min + ' min') : null,
              warm ? h('span', {}, '+' + warm + ' risc.') : null,
              timed ? h('span', { class: 'plan-rc-ic', title: 'Contiene esercizi a tempo', html: icon('timer', 14) }) : null)),
          h('button', {
            class: 'icon-btn plan-rc-go', type: 'button', 'aria-label': 'Inizia ' + name, disabled: !n,
            onClick: ev => { ev.stopPropagation(); App.haptic(8); App.navigate('workout', { routineId: r.id }); }, html: icon('play', 16)
          })),
        h('div', { class: 'plan-rc-foot' },
          h('span', { class: 'plan-rc-mus' }, mus || (n ? '' : 'Tocca per aggiungere esercizi')),
          h('span', { class: 'plan-rc-days' + (days.length ? '' : ' none') },
            days.length ? days.map(t => h('span', { class: 'plan-rc-day' }, t)) : h('span', { class: 'plan-rc-day none' }, 'Nessun giorno'))));
    }

    const menuList = items => h('div', { class: 'list' }, items.map(([label, sub, ico, fn, danger]) => h('button', {
      type: 'button', class: 'list-item plan-menu-item' + (danger ? ' danger' : ''),
      onClick: () => { sh.close(); setTimeout(fn, 120); }
    }, h('span', { class: 'li-icon' + (danger ? ' danger' : ' accent'), html: icon(ico, 18) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, label), sub ? h('div', { class: 'li-sub' }, sub) : null),
      h('span', { class: 'li-chev', html: icon('chevron-right', 18) }))));
    let sh = null;
    function openAddMenu() {
      sh = App.sheet({
        title: 'Nuova scheda',
        body: menuList([
          ['Crea da zero', 'Scegli tu gli esercizi', 'plus', () => openEditor(null)],
          ['Da un modello', 'Schede già pronte da modificare', 'grid', openTemplates]]),
        actions: [{ label: 'Annulla', kind: 'ghost' }]
      });
    }

    function duplicateRoutine(r, after) {
      const list = (S().routines = routines());
      const copy = clone(r); copy.id = Store.uid(); copy.name = ((r.name || 'Scheda').trim() || 'Scheda') + ' (copia)';
      list.push(copy); if (after) after();
      save('change');
      App.toast('Scheda duplicata', { kind: 'success' });
    }
    function deleteRoutine(r, after) {
      return App.confirm({ title: 'Eliminare la scheda?', message: `“${r.name || 'Senza nome'}” verrà eliminata e rimossa dal piano settimanale. Lo storico degli allenamenti resta intatto.`, confirmLabel: 'Elimina', danger: true }).then(ok => {
        if (!ok) return;
        S().routines = routines().filter(x => x.id !== r.id);
        const sch = S().schedule || {};
        Object.keys(sch).forEach(k => { if (sch[k] && sch[k].routineId === r.id) delete sch[k]; });
        const ov = S().overrides || {}; Object.keys(ov).forEach(k => { if (ov[k] && ov[k].routineId === r.id) delete ov[k]; });
        if (after) after();
        save('change');
      });
    }

    // ----- modelli -----
    function openTemplates() {
      const s = App.sheet({
        title: 'Da un modello',
        body: h('div', { class: 'plan-sheet' },
          h('p', { class: 'plan-note' }, 'Schede già pronte: potrai modificarle come vuoi.'),
          templateList(t => { s.close(); createFromTemplate(t); })),
        actions: [{ label: 'Annulla', kind: 'ghost' }]
      });
    }
    function createFromTemplate(t) {
      const list = (S().routines = routines());
      const base = list.length;
      window.GF_makeRoutines(t).forEach((r, i) => { r.color = COLORS[(base + i) % COLORS.length]; list.push(r); });
      firstPaint = true;
      save('change');
      App.toast(plural(t.routines.length, 'scheda aggiunta', 'schede aggiunte'), { kind: 'success' });
    }

    // ----- settimana tipo: una card compatta (7 cerchi con l'icona della scheda, vuoti nei giorni di riposo).
    //       Toccandola si apre il foglio con i giorni (scheda, orario, avviso: vale ogni settimana) e i promemoria. -----
    function nextDateOf(dow) {
      const d = new Date(); d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7));
      return d;
    }
    const notifSupported = () => 'Notification' in window;
    /** notifiche accese = l'utente non le ha spente (settings.notify) e il permesso c'è */
    const notifyOn = () => notifSupported() && Notification.permission === 'granted' && (S().settings || {}).notify !== false;
    /** interruttore Notifiche: accendendo si chiede il permesso (se serve); se è bloccato si avvisa e torna spento */
    function setNotify(on, input) {
      const st = (S().settings = S().settings || {});
      const show = v => { if (input) input.checked = v; };
      if (!on) { st.notify = false; App.haptic(6); save('change'); show(false); return; }
      if (!notifSupported()) { App.toast('Questo browser non supporta le notifiche'); show(false); return; }
      const perm = Notification.permission;
      if (perm === 'granted') { st.notify = true; App.haptic(6); save('change'); show(true); return; }
      if (perm === 'denied') {
        show(false);
        App.toast('Notifiche bloccate: sbloccale dalle impostazioni del ' + (window.GFNative ? 'telefono' : 'browser'), { kind: 'error', ms: 3600 });
        return;
      }
      let settled = false;
      const fin = () => {
        if (settled) return; settled = true;
        const ok = Notification.permission === 'granted';
        show(ok);
        if (ok) { st.notify = true; save('change'); } else App.toast('Notifiche non attivate');
      };
      try { const r = Notification.requestPermission(fin); if (r && r.then) r.then(fin, fin); } catch (e) { fin(); }
    }

    function weekTypeBlock(enter) {
      const sch = S().schedule || {}, todayDow = new Date().getDay();
      let n = 0, alarms = 0;
      const names = [];
      const days = DOW.map(d => {
        const e = sch[d], r = e && routineById(e.routineId);
        if (r) { n++; if (e.alarm) alarms++; names.push(DAYS[d].toLowerCase() + ' ' + r.name); }
        return h('span', { class: 'plan-wt-d' + (r ? ' on' : '') + (d === todayDow ? ' today' : '') },
          h('span', { class: 'plan-wt-c', html: r ? rIcon(r, 17) : '' }),
          h('span', { class: 'plan-wt-l' }, SHORT[d]));
      });
      const bellOn = n > 0 && alarms > 0 && notifyOn();
      const sum = n ? plural(n, 'allenamento', 'allenamenti') + ' a settimana' : 'Scegli i giorni di allenamento';
      const card = h('div', {
        class: 'card tap plan-wt', role: 'button', tabindex: '0',
        'aria-label': 'Settimana tipo: ' + (names.length ? names.join(', ') : 'tutti giorni di riposo') + (n ? (bellOn ? '. Avvisi attivi' : '. Avvisi spenti') : '') + '. Tocca per modificare',
        onClick: openWeek, onKeydown: ev => { if (ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); openWeek(); } }
      },
        h('div', { class: 'plan-wt-days', 'aria-hidden': 'true' }, days),
        h('div', { class: 'plan-wt-foot' },
          h('span', { class: 'plan-wt-sum num' + (n ? '' : ' plan-accent') }, sum),
          n ? h('span', { class: 'plan-wt-bell' + (bellOn ? ' on' : '') }, ic(bellOn ? 'bell' : 'bell-off', 14), bellOn ? 'Avvisi attivi' : 'Avvisi spenti') : null,
          h('span', { class: 'li-chev', html: icon('chevron-right', 18) })));
      return section(enter, 'plan-sec-week', sectionHead('Settimana tipo'), card);
    }

    /** foglio "Settimana tipo": i 7 giorni (tocca → foglio del giorno, ripetuto ogni settimana) + promemoria */
    function openWeek() {
      App.haptic(6);
      const list = h('div', { class: 'list plan-wl' });
      const remind = h('div', { class: 'list plan-remind' });
      function paintDays() {
        const sch = S().schedule || {}, todayDow = new Date().getDay();
        list.replaceChildren(...DOW.map(d => {
          const e = sch[d], r = e && routineById(e.routineId);
          return h('button', {
            type: 'button', class: 'list-item plan-pg' + (r ? '' : ' rest') + (d === todayDow ? ' today' : ''),
            'aria-label': DAYS[d] + ': ' + (r ? r.name + ' alle ' + (e.time || '18:00') + (e.alarm ? ', con avviso' : ', senza avviso') : 'riposo') + '. Tocca per cambiare',
            onClick: () => openDay(nextDateOf(d), { weekly: true, onClose: paintDays })
          },
            r ? ricon(r) : h('span', { class: 'li-icon plan-pg-rest', 'aria-hidden': 'true' }),
            h('span', { class: 'li-main' },
              h('span', { class: 'li-title plan-pg-t' }, DAYS[d]),
              h('span', { class: 'li-sub num plan-pg-s' }, r ? r.name + ' · ' + (e.time || '18:00') : 'Riposo')),
            r && e.alarm ? h('span', { class: 'plan-pg-bell', title: 'Con avviso', html: icon('bell', 15) }) : null,
            h('span', { class: 'li-chev', html: icon('chevron-right', 18) }));
        }));
      }
      // promemoria: interruttore delle notifiche (settings.notify) e, sul sito, il file .ics per il calendario del telefono
      const sup = notifSupported(), perm = sup ? Notification.permission : 'unsupported';
      if (sup) {
        const inp = h('input', { type: 'checkbox', checked: notifyOn(), 'aria-label': 'Notifiche', onChange: ev => setNotify(ev.target.checked, ev.target) });
        remind.append(h('label', { class: 'list-item plan-rem' },
          h('span', { class: 'li-icon', html: icon('bell', 18) }),
          h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Notifiche'),
            h('span', { class: 'li-sub' }, perm === 'denied' ? 'Bloccate nelle impostazioni' : 'Avviso prima di ogni allenamento')),
          h('span', { class: 'switch' }, inp, h('span'))));
      }
      if (!window.GFNative) {
        remind.append(h('button', { class: 'list-item plan-rem', type: 'button', onClick: () => window.Alarms && Alarms.exportICS() },
          h('span', { class: 'li-icon', html: icon('calendar', 18) }),
          h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Aggiungi al calendario'), h('span', { class: 'li-sub' }, 'File .ics con orari e avvisi')),
          h('span', { class: 'li-chev', html: icon('download', 18) })));
      }
      const note = window.GFNative ? 'Gli avvisi suonano anche ad app chiusa.'
        : !sup ? 'Questo browser non supporta le notifiche: usa il file .ics.'
          : 'Le notifiche arrivano con GymFlow aperto o in background. Con il file .ics l’avviso suona anche ad app chiusa.';
      paintDays();
      App.sheet({
        title: 'Settimana tipo',
        body: h('div', { class: 'plan-sheet plan-wk-sheet' },
          h('p', { class: 'plan-note' }, 'Si ripete ogni settimana. Tocca un giorno per scegliere scheda, orario e avviso.'),
          list,
          h('div', { class: 'plan-sheet-k' }, 'Promemoria'),
          remind,
          h('p', { class: 'plan-note plan-remind-note' }, note)),
        actions: [{ label: 'Fatto', kind: 'primary' }]
      });
    }

    // ===== EDITOR =====
    function openEditor(id) {
      const r = id ? routineById(id) : null;
      const draft = r ? clone(r) : { id: Store.uid(), name: '', color: COLORS[routines().length % COLORS.length], notes: '', exercises: [] };
      if (!Array.isArray(draft.exercises)) draft.exercises = [];
      editor = { draft, isNew: !r, snap: JSON.stringify(draft), rel: null };
      armBack();
      reorder = false; firstPaint = true; draw(); window.scrollTo(0, 0);
    }

    // tasto Indietro (Android/browser) dall'editor: torna alla lista (con conferma se ci sono modifiche) invece di uscire da Piano
    function armBack() {
      if (!editor) return;
      editor.rel = App.pushBack(() => {
        if (!editor) return;
        editor.rel = null;
        if (JSON.stringify(editor.draft) === editor.snap) { closeEditor(); return; }
        App.confirm({ title: 'Scartare le modifiche?', message: 'Le modifiche a questa scheda non sono state salvate.', confirmLabel: 'Scarta', danger: true })
          .then(ok => { if (ok) closeEditor(); else armBack(); });
      });
    }
    function releaseBack() { if (editor && editor.rel) { const r = editor.rel; editor.rel = null; r(); } }

    function closeEditor() { releaseBack(); editor = null; firstPaint = true; draw(); window.scrollTo(0, 0); }

    function drawEditor(enter) {
      const { draft, isNew } = editor;
      const dirty = () => JSON.stringify(draft) !== editor.snap;
      const leave = () => {
        if (!dirty()) return closeEditor();
        App.confirm({ title: 'Scartare le modifiche?', message: 'Le modifiche a questa scheda non sono state salvate.', confirmLabel: 'Scarta', danger: true }).then(ok => { if (ok) closeEditor(); });
      };
      const doSave = () => {
        const name = (draft.name || '').trim();
        if (!name) { App.toast('Dai un nome alla scheda', { kind: 'error' }); nameInput.focus(); return; }
        draft.name = name;
        const list = (S().routines = routines());
        const idx = list.findIndex(x => x.id === draft.id);
        const copy = clone(draft);
        if (idx >= 0) list[idx] = copy; else list.push(copy);
        releaseBack(); editor = null; firstPaint = true;
        save('change'); window.scrollTo(0, 0);
        App.toast(idx >= 0 ? 'Scheda salvata' : 'Scheda creata', { kind: 'success' });
      };

      const barTitle = h('span', { class: 'plan-ed-bar-t' }, draft.name || (isNew ? 'Nuova scheda' : 'Scheda'));
      const nameInput = h('input', {
        class: 'plan-name', placeholder: 'Nome della scheda', value: draft.name || '', maxlength: 40, 'aria-label': 'Nome scheda', enterkeyhint: 'done',
        onInput: ev => { draft.name = ev.target.value; barTitle.textContent = draft.name || (isNew ? 'Nuova scheda' : 'Scheda'); if (!draft.icon) paintIco(); },
        onKeydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } }
      });
      const notes = h('textarea', { class: 'input plan-notes', rows: 2, placeholder: 'Note (facoltative)', 'aria-label': 'Note', onInput: ev => { draft.notes = ev.target.value; } });
      notes.value = draft.notes || '';

      // icona della scheda (draft.icon): griglia di cerchi; finché l'utente non sceglie, è evidenziata quella indovinata dal nome
      const ICONS = Array.isArray(App.ROUTINE_ICONS) && App.ROUTINE_ICONS.length ? App.ROUTINE_ICONS : [{ id: 'dumbbell', label: 'Pesi' }];
      const icoLabel = h('span', { class: 'plan-ed-v' });
      const icoGrid = h('div', { class: 'plan-icons', role: 'radiogroup', 'aria-label': 'Icona della scheda' },
        ICONS.map(o => h('button', {
          type: 'button', class: 'plan-ico', role: 'radio', 'data-id': o.id, 'aria-label': o.label, title: o.label,
          onClick: () => { if (draft.icon !== o.id) { draft.icon = o.id; App.haptic(6); } paintIco(); }
        }, h('span', { class: 'plan-ico-c', html: icon(o.id, 20) }))));
      function paintIco() {
        const cur = rIconName(draft);
        icoGrid.querySelectorAll('.plan-ico').forEach(b => { const on = b.dataset.id === cur; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
        const o = ICONS.find(x => x.id === cur); icoLabel.textContent = o ? o.label : '';
      }
      paintIco();

      const exList = h('div', { class: 'list plan-exlist' });
      const countEl = h('span', { class: 'plan-count num' });
      const reorderBtn = h('button', { class: 'link plan-reorder', type: 'button', onClick: () => { reorder = !reorder; App.haptic(6); paintEx(); } });
      const addRow = () => h('button', { class: 'list-item plan-add-row', type: 'button', onClick: addEx },
        h('span', { class: 'li-icon accent', html: icon('plus', 18) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Aggiungi esercizi')));
      function paintEx(flash) {
        exList.innerHTML = '';
        const n = draft.exercises.length;
        countEl.textContent = n ? String(n) : '';
        reorderBtn.textContent = reorder ? 'Fine' : 'Riordina';
        reorderBtn.classList.toggle('hidden', n < 2);
        exList.classList.toggle('reorder', reorder);
        if (!n) exList.append(h('div', { class: 'plan-ex-empty' }, h('span', { class: 'plan-ex-empty-ic', html: icon('dumbbell', 22) }), h('span', {}, 'Nessun esercizio: aggiungine uno per iniziare.')));
        draft.exercises.forEach((ex, i) => {
          const el = exRow(ex, i, n);
          if (flash === i) el.classList.add('plan-flash');
          exList.append(el);
        });
        if (!reorder) exList.append(addRow());
      }
      function move(i, dir) {
        const j = i + dir, a = draft.exercises;
        if (j < 0 || j >= a.length) return;
        [a[i], a[j]] = [a[j], a[i]]; App.haptic(8); paintEx(j);
      }
      const isT = ex => ex.timed != null ? !!ex.timed : Store.isTimed(ex.exId);
      function specText(ex) {
        const warm = parseInt(ex.warm, 10) || 0;
        return [h('span', { class: 'plan-spec-main' }, isT(ex) ? h('span', { class: 'plan-spec-t', html: icon('timer', 13) }) : null, `${ex.sets} × ${isT(ex) ? mss(ex.secs || 30) : ex.reps}`),
          (ex.weight || warm) ? h('span', { class: 'plan-spec-sub' }, [ex.weight ? App.fmt.weight(ex.weight) : '', warm ? `+${warm} risc.` : ''].filter(Boolean).join(' · ')) : null];
      }
      function exRow(ex, i, n) {
        const info = Store.exercise(ex.exId);
        const sub = [info.muscle !== 'Altro' ? info.muscle : '', info.equipment].filter(Boolean).join(' · ');
        return h('div', {
          class: 'list-item plan-xr', role: reorder ? null : 'button', tabindex: reorder ? null : '0', 'aria-label': reorder ? null : 'Modifica ' + info.name,
          onClick: () => { if (!reorder) editEx(ex); }, onKeydown: ev => { if (!reorder && ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); editEx(ex); } }
        },
          h('span', { class: 'li-icon', html: App.exIcon(info, 20) }),
          h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, info.name), sub ? h('div', { class: 'li-sub' }, sub) : null),
          reorder
            ? h('div', { class: 'plan-xr-tools' },
              h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sposta su', disabled: i === 0, onClick: () => move(i, -1), html: icon('arrow-up', 18) }),
              h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sposta giù', disabled: i === n - 1, onClick: () => move(i, 1), html: icon('arrow-down', 18) }),
              h('button', { class: 'icon-btn plan-del', type: 'button', 'aria-label': 'Rimuovi esercizio', onClick: () => { draft.exercises.splice(i, 1); App.haptic(8); paintEx(); }, html: icon('trash', 18) }))
            : h('span', { class: 'plan-xr-spec num' }, specText(ex)));
      }
      /** riga dell'editor esercizio: etichetta (+ nota) a sinistra, stepper a destra */
      const field = (t, sub, ctl) => h('div', { class: 'list-item plan-fld' }, h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, t), sub ? h('div', { class: 'li-sub' }, sub) : null), ctl);
      const restVal = (k, def) => { const v = parseInt((S().settings || {})[k], 10); return Number.isFinite(v) && v >= 0 ? v : def; };
      const restTxt = v => v ? mss(v) : 'nessuno';
      function editEx(ex) {
        const info = Store.exercise(ex.exId);
        const wLabel = Store.unit();
        const body = h('div', { class: 'plan-sheet plan-ex-ed' });
        // Ripetizioni / A tempo · serie · peso · riscaldamento (il recupero si imposta nel Profilo, uguale per tutti gli esercizi)
        const paintBody = () => {
          const timed = isT(ex);
          const seg = h('div', { class: 'segmented plan-mode' },
            [[false, 'Ripetizioni'], [true, 'A tempo']].map(([t, l]) => h('button', { type: 'button', class: timed === t ? 'active' : '', onClick: () => { if (timed === t) return; ex.timed = t; if (t && !ex.secs) ex.secs = 30; App.haptic(6); paintBody(); } }, l)));
          body.replaceChildren(
            h('div', { class: 'plan-ex-head' }, h('span', { class: 'li-icon', html: App.exIcon(info, 22) }),
              h('span', { class: 'plan-ex-head-t' }, [info.muscle !== 'Altro' ? info.muscle : '', info.equipment].filter(Boolean).join(' · '))),
            seg,
            h('div', { class: 'list' },
              field('Serie', null, stepper(ex.sets, { min: 1, max: 20, label: 'serie', onChange: v => { ex.sets = v; } })),
              timed
                ? field('Durata', 'minuti:secondi', stepper(ex.secs || 30, { min: 5, max: 3600, step: 15, time: true, label: 'durata di ogni serie', onChange: v => { ex.secs = v; } }))
                : field('Ripetizioni', null, stepper(ex.reps, { min: 1, max: 100, label: 'ripetizioni', onChange: v => { ex.reps = v; } })),
              field('Peso', wLabel, stepper(Store.toDisplay(ex.weight || 0), { min: 0, max: 1500, dec: 1, step: wLabel === 'lb' ? 5 : 2.5, label: 'peso', onChange: v => { ex.weight = Store.fromDisplay(v); } }))),
            h('div', { class: 'list' },
              field('Riscaldamento', 'Serie leggere iniziali', stepper(parseInt(ex.warm, 10) || 0, { min: 0, max: 5, label: 'serie di riscaldamento', onChange: v => { if (v) ex.warm = v; else delete ex.warm; } }))),
            h('p', { class: 'plan-note' }, 'Il riscaldamento parte dal 40% e sale fino al 70% del peso, e non conta nei record. Recupero: ' +
              restTxt(restVal('restDefault', 90)) + ' tra le serie e ' + restTxt(restVal('restExercise', 120)) + ' tra gli esercizi (si cambia nel Profilo).'));
        };
        paintBody();
        const s = App.sheet({
          title: info.name, body, onClose: () => paintEx(),
          actions: [
            { label: 'Fatto', kind: 'primary' },
            { label: 'Rimuovi dalla scheda', kind: 'ghost', onClick: () => { const k = draft.exercises.indexOf(ex); if (k >= 0) draft.exercises.splice(k, 1); } }
          ]
        });
        const rm = s.el.querySelector('.sheet-actions .btn:last-child'); if (rm) rm.classList.add('danger');
      }

      function defaultEx(exId) {
        let weight = 0;
        try { const l = Store.lastSets(exId).find(s => s.type !== 'warmup'); if (l && l.weight) weight = l.weight; } catch (e) { }
        const o = { exId, sets: 3, reps: 10, weight };
        if (Store.isTimed(exId)) { o.timed = true; o.secs = Store.exercise(exId).muscle === 'Cardio' ? 600 : 30; }
        return o;
      }
      const addEx = () => App.pickExercise({
        multi: true, title: 'Aggiungi esercizi', selected: [],
        onPick: ids => { (ids || []).forEach(id => draft.exercises.push(defaultEx(id))); paintEx(draft.exercises.length - 1); setTimeout(() => { const l = exList.querySelector('.plan-flash'); l && l.scrollIntoView && l.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); }
      });
      paintEx();

      const afterLeave = () => { releaseBack(); editor = null; firstPaint = true; };
      const root = h('div', { class: 'plan-root plan-editor' + (enter ? ' plan-in' : '') },
        h('div', { class: 'plan-ed-bar' },
          h('button', { class: 'icon-btn glass', type: 'button', 'aria-label': 'Torna al Piano', onClick: leave, html: icon('chevron-left', 22) }),
          barTitle,
          h('button', { class: 'btn glass sm plan-save', type: 'button', onClick: doSave }, 'Salva')),
        h('div', { class: 'plan-ed-top' },
          h('span', { class: 'eyebrow-date' }, isNew ? 'Nuova scheda' : 'Modifica scheda'),
          nameInput),
        h('div', { class: 'card plan-ed-card' },
          h('div', { class: 'plan-ed-row' }, h('div', { class: 'plan-ed-lrow' }, h('span', { class: 'plan-ed-l' }, 'Icona'), icoLabel), icoGrid),
          notes),
        h('div', { class: 'section-head plan-shead' }, h('h2', { class: 'section-title' }, 'Esercizi', countEl), reorderBtn),
        exList,
        h('button', { class: 'btn primary block plan-save-big', type: 'button', onClick: doSave }, ic('check', 18), isNew ? 'Crea scheda' : 'Salva scheda'),
        isNew ? null : h('div', { class: 'list plan-ed-more' },
          h('button', { class: 'list-item', type: 'button', onClick: () => duplicateRoutine(draft, afterLeave) }, h('span', { class: 'li-icon', html: icon('copy', 18) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Duplica scheda'))),
          h('button', { class: 'list-item plan-danger', type: 'button', onClick: () => deleteRoutine(draft, afterLeave) }, h('span', { class: 'li-icon danger', html: icon('trash', 18) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Elimina scheda')))));
      if (isNew) setTimeout(() => { try { nameInput.focus({ preventScroll: true }); } catch (e) { } }, 380);
      return root;
    }

    draw();
    return () => { unsub(); releaseBack(); };
  }

  App.registerView('plan', { render });
})();
