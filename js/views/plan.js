/* GymFlow — vista "Piano": striscia settimana, schede, editor. Espone anche i modelli (GF_TEMPLATES) usati dall'onboarding. */
(function () {
  const { h, icon } = App;
  const DOW = [1, 2, 3, 4, 5, 6, 0];                // Lun → Dom (chiave schedule = getDay())
  const DAYS = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
  const SHORT = ['D', 'L', 'M', 'M', 'G', 'V', 'S'];
  const COLORS = ['#0A84FF', '#30D158', '#FF9F0A', '#FF453A', '#BF5AF2', '#64D2FF', '#FF375F', '#FFD60A'];
  const LEADS = [[0, '0 min'], [15, '15 min'], [30, '30 min'], [60, '60 min']];

  // ---------- modelli di scheda (condivisi con l'onboarding) ----------
  // ex: [exId, serie, ripetizioni, recupero s]
  const RAW = [
    {
      id: 'fullbody', name: 'Full Body', desc: 'Tutto il corpo ad ogni allenamento', days: [2, 3], routines: [
        ['Full Body A', '#0A84FF', [['squat', 3, 8, 120], ['panca-piana', 3, 8, 120], ['rematore-manubrio', 3, 10, 90], ['lento-avanti-manubri', 3, 10, 90], ['stacco-rumeno-manubri', 3, 10, 90], ['crunch', 3, 15, 60]]],
        ['Full Body B', '#30D158', [['leg-press', 3, 10, 120], ['panca-inclinata-manubri', 3, 10, 90], ['lat-machine', 3, 10, 90], ['alzate-laterali', 3, 15, 60], ['hip-thrust', 3, 10, 90], ['crunch-cavi', 3, 15, 60]]]
      ]
    },
    {
      id: 'upperlower', name: 'Upper / Lower', desc: 'Parte alta e parte bassa a giorni alterni', days: [4], routines: [
        ['Upper', '#0A84FF', [['panca-piana', 4, 8, 120], ['rematore-bilanciere', 4, 8, 120], ['lento-avanti-manubri', 3, 10, 90], ['lat-machine', 3, 10, 90], ['curl-manubri', 3, 12, 60], ['pushdown-cavi', 3, 12, 60]]],
        ['Lower', '#30D158', [['squat', 4, 8, 150], ['stacco-rumeno', 3, 10, 120], ['leg-press', 3, 12, 120], ['leg-curl-sdraiato', 3, 12, 75], ['hip-thrust', 3, 10, 90], ['calf-raise-in-piedi', 4, 15, 60]]]
      ]
    },
    {
      id: 'ppl', name: 'Push / Pull / Legs', desc: 'Spinta, trazione e gambe', days: [5, 6], routines: [
        ['Push', '#0A84FF', [['panca-piana', 4, 8, 120], ['panca-inclinata-manubri', 3, 10, 90], ['lento-avanti-manubri', 3, 10, 90], ['alzate-laterali', 3, 15, 60], ['pushdown-cavi', 3, 12, 60], ['french-press', 3, 10, 60]]],
        ['Pull', '#30D158', [['trazioni', 4, 8, 120], ['rematore-bilanciere', 4, 8, 120], ['pulley-basso', 3, 10, 90], ['face-pull', 3, 15, 60], ['curl-bilanciere', 3, 10, 60], ['curl-a-martello', 3, 12, 60]]],
        ['Legs', '#FF9F0A', [['squat', 4, 8, 150], ['stacco-rumeno', 3, 10, 120], ['leg-press', 3, 12, 120], ['leg-curl-sdraiato', 3, 12, 75], ['calf-raise-in-piedi', 4, 15, 60], ['crunch-cavi', 3, 15, 60]]]
      ]
    },
    {
      id: 'home', name: 'Corpo libero', desc: 'Senza attrezzi, anche a casa', days: [2, 3, 4], routines: [
        ['Corpo libero', '#BF5AF2', [['push-up', 3, 12, 60], ['squat-corpo-libero', 3, 15, 60], ['affondi-camminati', 3, 12, 60], ['dip-panca', 3, 12, 60], ['glute-bridge', 3, 15, 45], ['mountain-climber', 3, 20, 45]]]
      ]
    }
  ];
  const TEMPLATES = RAW.map(t => ({
    id: t.id, name: t.name, desc: t.desc, days: t.days,
    routines: t.routines.map(([name, color, ex]) => ({ name, color, exercises: ex.map(([exId, sets, reps, rest]) => ({ exId, sets, reps, weight: 0, rest })) }))
  }));
  window.GF_TEMPLATES = TEMPLATES;
  /** Crea oggetti Routine reali (id nuovi) da un modello. */
  window.GF_makeRoutines = function (tpl) {
    return tpl.routines.map((tr, i) => ({
      id: Store.uid() + i, name: tr.name, color: tr.color || COLORS[i % COLORS.length], notes: tr.notes || '',
      exercises: tr.exercises.map(e => ({ ...e }))
    }));
  };

  let remindOpen = false;   // (compatibilità) la sezione promemoria ora è sempre visibile
  void remindOpen;

  // ---------- helpers ----------
  const ic = (n, s) => h('span', { class: 'icon', html: icon(n, s || 20) });
  const S = () => Store.state;
  const routines = () => (Array.isArray(S().routines) ? S().routines : []);
  const routineById = id => routines().find(r => r.id === id) || null;
  const clone = o => JSON.parse(JSON.stringify(o));
  const numStr = v => String(Math.round(v * 100) / 100).replace('.', ',');
  const parseNum = s => parseFloat(String(s).replace(',', '.'));
  const leadOf = e => { const n = parseInt(e && e.lead, 10); return isFinite(n) && n > 0 ? n : 0; };
  const colorOf = r => (r && r.color) || 'var(--accent)';
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  /** pallino 8px del colore della scheda (l'unico posto dove si vede routine.color) */
  const dot = r => h('span', { class: 'plan-dot', style: '--rc:' + colorOf(r), 'aria-hidden': 'true' });
  const abbr = n => {
    n = String(n || '').trim(); if (!n) return '?';
    const w = n.split(/\s+/);
    return w.length > 1 ? w.slice(0, 3).map(x => x[0]).join('').toUpperCase() : n.slice(0, 3).toUpperCase();
  };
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

  /** secondi <-> "m:ss" (per durate e recuperi) */
  const mss = v => { v = Math.max(0, Math.round(v)); return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); };
  const parseMss = t => { t = String(t || '').trim(); if (t.includes(':')) { const [m, s] = t.split(':'); return (parseInt(m, 10) || 0) * 60 + (parseInt(s, 10) || 0); } return parseNum(t); };
  /** stepper: − input + ; onChange(valore numerico) */
  function stepper(value, o) {
    const { step = 1, min = 0, max = 9999, dec = 0, label = '', onChange, time = false } = o;
    const show = time ? mss : numStr, read = time ? parseMss : parseNum;
    const fix = v => { if (!isFinite(v)) v = min; v = Math.min(max, Math.max(min, v)); return dec ? Math.round(v * 100) / 100 : Math.round(v); };
    const input = h('input', { type: 'text', inputMode: time ? 'text' : dec ? 'decimal' : 'numeric', value: show(value), 'aria-label': label, class: 'num' });
    const set = v => { v = fix(v); input.value = show(v); onChange && onChange(v); };
    const cur = () => { const v = read(input.value); return isFinite(v) ? v : value; };
    input.addEventListener('change', () => set(read(input.value)));
    input.addEventListener('focus', () => { try { input.select(); } catch (e) { } });
    return h('div', { class: 'stepper plan-stepper' },
      h('button', { type: 'button', 'aria-label': 'Diminuisci ' + label, onClick: () => { App.haptic(6); set(cur() - step); }, html: icon('minus', 18) }),
      input,
      h('button', { type: 'button', 'aria-label': 'Aumenta ' + label, onClick: () => { App.haptic(6); set(cur() + step); }, html: icon('plus', 18) }));
  }

  // ---------- vista ----------
  const MAXW = 3;                                     // settimane in avanti consentite (0 = questa settimana)
  const MINW = -12;                                   // settimane passate visibili (si vede cosa hai fatto)
  let resumeWeek = null;                              // tornando dal riepilogo di un giorno passato si riapre la stessa settimana
  const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const px = v => 'translate3d(' + Math.round(v * 100) / 100 + 'px,0,0)';
  /** fa scorrere un elemento da fromX a toX (px): lo stato finale è già applicato, l'animazione è solo estetica */
  function slide(el, fromX, toX, ms) {
    el.style.transform = toX ? px(toX) : '';
    if (ms > 0 && el.animate) { try { el.animate([{ transform: px(fromX) }, { transform: px(toX) }], { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' }); } catch (e) { } }
  }

  function render(container) {
    let editor = null, firstPaint = true, reorder = false, weekOff = 0;   // weekOff: 0 = questa settimana, 1.. = prossime, -1.. = passate
    if (resumeWeek && Date.now() - resumeWeek.t < 15 * 60e3) weekOff = resumeWeek.off;
    resumeWeek = null;
    const unsub = Store.on(() => { if (!editor) draw(); });

    function save(reason) { Store.save(reason || 'change'); }

    function draw() {
      const y = window.scrollY, enter = firstPaint;
      container.innerHTML = '';
      try { editor ? drawEditor(enter) : drawMain(enter); }
      catch (e) { console.error(e); container.append(h('div', { class: 'empty' }, 'Errore nel Piano: ' + e.message)); }
      if (!firstPaint) window.scrollTo(0, y);
      firstPaint = false;
    }

    const sectionHead = (title, link) => h('div', { class: 'section-head plan-head' }, h('h2', { class: 'section-title' }, title), link || null);

    // ===== schermata unica =====
    function drawMain(enter) {
      const root = h('div', { class: 'plan-root' + (enter ? ' plan-enter' : '') });
      root.append(h('h1', { class: 'large-title plan-title' }, 'Piano'));
      const rs = routines();
      // card extra del Piano (js/plan-next.js, js/plan-balance.js): se un modulo manca o fallisce, il resto della pagina resta
      const extra = (mod, fn) => { try { const m = window[mod]; return m && typeof m[fn] === 'function' ? m[fn]() : null; } catch (e) { console.warn(mod + '.' + fn, e); return null; } };
      if (!rs.length) { root.append(emptyBlock()); container.append(root); return; }

      const top = h('div', { class: 'plan-group' }, extra('PlanNext', 'card'), weekStrip());
      root.append(top);
      const goal = extra('PlanNext', 'goal'), adh = extra('PlanBalance', 'adherence');
      if (goal || adh) root.append(sectionHead('Andamento'), h('div', { class: 'plan-duo' + (goal && adh ? '' : ' one') }, goal, adh));
      root.append(...routinesBlock());
      root.append(...scheduleBlock());
      const mus = extra('PlanBalance', 'muscles');
      if (mus) root.append(sectionHead('Serie per muscolo'), mus);
      container.append(root);
    }

    // ----- stato vuoto: nessuna scheda -----
    function emptyBlock() {
      return h('div', { class: 'empty plan-empty' },
        h('div', { class: 'empty-icon', html: icon('dumbbell', 26) }),
        h('div', { class: 'empty-title' }, 'Crea la tua prima scheda'),
        h('p', { class: 'plan-empty-t' }, 'Una scheda è l’elenco degli esercizi di un allenamento. Parti da un modello già pronto o creane una tua.'),
        h('div', { class: 'plan-empty-acts' },
          h('button', { class: 'btn primary block', type: 'button', onClick: openTemplates }, ic('grid', 18), 'Scegli un modello'),
          h('button', { class: 'btn ghost block', type: 'button', onClick: () => openEditor(null) }, ic('plus', 18), 'Crea da zero')));
    }

    // ----- striscia settimana: trascinabile (dito/mouse), frecce e tastiera; date vere, settimane passate e prossime -----
    function weekStrip() {
      const now = new Date(), todayKey = Store.dayKey(now), today0 = new Date(now); today0.setHours(0, 0, 0, 0);
      const monOf = off => { const m = Store.startOfWeek(now); m.setDate(m.getDate() + 7 * off); m.setHours(0, 0, 0, 0); return m; };
      const dm = d => `${d.getDate()} ${App.fmt.date(d, { month: 'short' }).replace('.', '')}`;
      const rangeOf = off => { const m = monOf(off), e = new Date(m); e.setDate(e.getDate() + 6); return `${dm(m)} – ${dm(e)}`; };
      const titleOf = off => off === 0 ? 'Questa settimana' : off === 1 ? 'Prossima settimana' : off === -1 ? 'Settimana scorsa' : rangeOf(off);
      const subOf = off => (off <= 1 && off >= -1) ? rangeOf(off) : off > 1 ? `Tra ${off} settimane` : `${-off} settimane fa`;
      // allenamenti fatti, per giorno (il più recente del giorno): nelle settimane passate si vede cosa hai fatto davvero
      const doneByDay = {};
      (S().sessions || []).forEach(s => { const k = Store.dayKey(s.date); if (!doneByDay[k]) doneByDay[k] = s; });

      let busy = false, suppressClick = false, drag = null;
      let cur = buildStrip(weekOff);

      const titleEl = h('div', { class: 'plan-wk-title' });
      const subEl = h('div', { class: 'plan-wk-sub num' });
      const todayBtn = h('button', { class: 'link plan-wk-today', type: 'button', onClick: () => goTo(0) }, 'Oggi');
      const prevBtn = h('button', { class: 'icon-btn plan-wk-btn', type: 'button', 'aria-label': 'Settimana precedente', onClick: () => go(-1), html: icon('chevron-left', 18) });
      const nextBtn = h('button', { class: 'icon-btn plan-wk-btn', type: 'button', 'aria-label': 'Settimana successiva', onClick: () => go(1), html: icon('chevron-right', 18) });
      const titleBox = h('div', { class: 'plan-wk-ttl', 'aria-live': 'polite' }, titleEl, subEl);
      const head = h('div', { class: 'plan-wk-head' }, titleBox, todayBtn, h('div', { class: 'plan-wk-nav' }, prevBtn, nextBtn));
      const view = h('div', {
        class: 'plan-wk-view', tabindex: '0', role: 'group', 'aria-roledescription': 'carosello',
        'aria-label': 'Settimana: usa le frecce sinistra e destra per cambiarla'
      }, cur);
      const foot = h('div', { class: 'plan-wk-foot' },
        h('span', { class: 'plan-wk-key' }, h('i', { class: 'k-done' }), 'Fatto'),
        h('span', { class: 'plan-wk-key' }, h('i', { class: 'k-plan' }), 'Previsto'),
        h('span', { class: 'plan-wk-hint' }, 'Tocca un giorno'));
      const card = h('section', { class: 'card plan-week', 'aria-label': 'Calendario della settimana' }, head, view, foot);

      function updateHead(animate, dir) {
        titleEl.textContent = titleOf(weekOff); subEl.textContent = subOf(weekOff);
        prevBtn.disabled = weekOff <= MINW; nextBtn.disabled = weekOff >= MAXW;
        todayBtn.classList.toggle('hidden', weekOff === 0);
        if (animate && !reducedMotion() && titleBox.animate) {
          try { titleBox.animate([{ opacity: 0, transform: `translateX(${dir * 12}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); } catch (e) { }
        }
      }
      updateHead(false, 0);

      function buildStrip(off) {
        const mon = monOf(off);
        const strip = h('div', { class: 'plan-strip' });
        DOW.forEach((d, i) => {
          const date = new Date(mon); date.setDate(date.getDate() + i);
          const e = Store.entryOn(date); const r = e && e.routineId ? routineById(e.routineId) : null;
          const isToday = Store.dayKey(date) === todayKey, once = Store.hasOverride(date), past = date < today0;
          const done = doneByDay[Store.dayKey(date)] || null;
          // giorni passati: conta ciò che hai fatto (cerchio pieno), non ciò che era in programma
          const showR = past ? null : r;
          const b = h('button', {
            type: 'button', class: 'plan-sd' + (isToday ? ' today' : '') + (showR ? ' on' : '') + (once && showR ? ' once' : '') + (past ? ' past' : '') + (done ? ' done' : ''), onClick: () => openDay(date),
            'aria-label': DAYS[d] + ' ' + date.getDate() + (done ? ': fatto ' + (done.name || 'allenamento') : showR ? ': ' + showR.name + ' alle ' + ((e && e.time) || '18:00') + (once ? ' (solo questo giorno)' : '') : past ? ': nessun allenamento' : ': riposo') + (isToday ? ' (oggi)' : '')
          },
            h('span', { class: 'plan-sd-l' }, SHORT[d]),
            h('span', { class: 'plan-sd-n num' }, String(date.getDate()), done ? h('span', { class: 'plan-sd-ok', html: icon('check', 10) }) : null),
            h('span', { class: 'plan-sd-t' }, done && past ? abbr(done.name) : showR ? abbr(showR.name) : ''));
          strip.append(b);
        });
        return strip;
      }

      /** cambio settimana completato: la nuova entra, la vecchia esce */
      function settle(dir, neigh, curX, to) {
        busy = true;
        const W = view.clientWidth || 320, old = cur, hadFocus = view.contains(document.activeElement);
        weekOff = to != null ? to : weekOff + dir; cur = neigh;
        updateHead(true, dir);
        const ms = reducedMotion() ? 0 : 360;
        slide(old, curX, -dir * W, ms);
        slide(neigh, dir * W + curX, 0, ms);
        setTimeout(() => {
          old.remove(); neigh.classList.remove('plan-strip-abs'); neigh.style.transform = ''; busy = false;
          if (hadFocus && view.isConnected) { try { view.focus({ preventScroll: true }); } catch (e) { } }
        }, ms + 40);
      }
      /** la striscia scatta indietro */
      function revert(d) {
        busy = true;
        const W = view.clientWidth || 320, ms = reducedMotion() ? 0 : 300;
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
        if (busy || drag && drag.active || to === weekOff) return;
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
      // dopo un trascinamento il "click" sul giorno non deve aprire il foglio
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
        if (s) { resumeWeek = { off: weekOff, t: Date.now() }; App.navigate('workout', { summary: s.id }); }
        else App.toast('Nessun allenamento in questo giorno');
        return;
      }
      const d = day0.getDay(), dayName = DAYS[d], dayLow = dayName.toLowerCase();
      const dateTxt = `${day0.getDate()} ${App.fmt.date(day0, { month: 'long' })}`;
      const sch = (S().schedule = S().schedule || {});
      const weekly = sch[d] && routineById(sch[d].routineId) ? sch[d] : null;
      const had = Store.hasOverride(day0);
      const weeklyMode = !!(opt && opt.weekly);                // dal "Programma settimanale": si modifica il giorno ripetuto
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
        choices.append(item(null, 'Riposo', 'Nessun allenamento', h('span', { class: 'li-icon', html: icon('moon', 20) })));
        routines().forEach(r => choices.append(item(r.id, r.name, plural((r.exercises || []).length, 'esercizio', 'esercizi') + (musclesText(r) ? ' · ' + musclesText(r) : ''), h('span', { class: 'li-icon' }, dot(r)))));
        extra.classList.toggle('hidden', !routineId);
        leadSeg.innerHTML = '';
        LEADS.forEach(([n, label]) => leadSeg.append(h('button', { type: 'button', class: lead === n ? 'active' : '', onClick: () => { lead = n; App.haptic(6); paint(); } }, label)));
        leadWrap.classList.toggle('hidden', !alarm);
      }

      extra.append(
        h('div', { class: 'list plan-opts' },
          h('label', { class: 'list-item plan-opt' }, h('span', { class: 'li-icon', html: icon('clock', 20) }), h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Ora')), timeInput),
          h('label', { class: 'list-item plan-opt' }, h('span', { class: 'li-icon', html: icon('bell', 20) }),
            h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Ricordami'), h('span', { class: 'li-sub' }, 'Avviso prima di iniziare')),
            h('span', { class: 'switch' }, swInput, h('span'))),
          leadWrap));
      const body = h('div', { class: 'plan-sheet' }, h('div', { class: 'plan-scope-wrap' }, scopeSeg, scopeNote), choices, extra);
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
          // il calendario si aggiorna da solo: niente avviso
          if (routineId && alarm && window.Notification && Notification.permission === 'default') setTimeout(() => App.toast('Abilita le notifiche per ricevere l’avviso'), 2400);
        }
      }];
      if (had && !weeklyMode) actions.push({ label: 'Torna al piano settimanale', kind: 'secondary', onClick: () => { Store.setOverride(day0, null); } });
      actions.push({ label: 'Annulla', kind: 'ghost' });
      App.sheet({ title: weeklyMode ? `Ogni ${dayLow}` : `${dayName} ${dateTxt}`, body, actions });
    }

    // ----- schede: lista raggruppata, colore solo come pallino -----
    function routinesBlock() {
      const rs = routines();
      const head = sectionHead('Schede', h('button', { class: 'link', type: 'button', onClick: openAddMenu }, 'Nuova'));
      return [head, h('div', { class: 'list plan-rlist' }, rs.map(routineRow))];
    }

    function routineRow(r) {
      const n = (r.exercises || []).length, name = r.name || 'Senza nome';
      const days = daysOfRoutine(r.id), mus = musclesText(r);
      return h('div', {
        class: 'list-item plan-rr', role: 'button', tabindex: '0', 'aria-label': 'Modifica ' + name,
        onClick: () => openEditor(r.id), onKeydown: ev => { if (ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); openEditor(r.id); } }
      },
        h('span', { class: 'li-icon' }, dot(r)),
        h('div', { class: 'li-main' },
          h('div', { class: 'li-title plan-rr-t' }, name),
          h('div', { class: 'li-sub' }, plural(n, 'esercizio', 'esercizi') + (mus ? ' · ' + mus : '')),
          h('div', { class: 'plan-rr-days' + (days.length ? '' : ' none') }, ic('calendar', 14), h('span', {}, days.length ? days.join(' · ') : 'Nessun giorno'))),
        h('button', {
          class: 'icon-btn plan-rr-go', type: 'button', 'aria-label': 'Inizia ' + name, disabled: !n,
          onClick: ev => { ev.stopPropagation(); App.navigate('workout', { routineId: r.id }); }, html: icon('play', 16)
        }));
    }

    const menuList = items => h('div', { class: 'list' }, items.map(([label, sub, ico, fn, danger]) => h('button', {
      type: 'button', class: 'list-item plan-menu-item' + (danger ? ' danger' : ''),
      onClick: () => { sh.close(); setTimeout(fn, 120); }
    }, h('span', { class: 'li-icon', html: icon(ico, 20) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, label), sub ? h('div', { class: 'li-sub' }, sub) : null),
      h('span', { class: 'li-trailing', html: icon('chevron-right', 18) }))));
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
    /** menu azioni di una scheda (Modifica / Duplica / Elimina) */
    function openMenu(r) {
      sh = App.sheet({
        title: r.name || 'Scheda',
        body: menuList([
          ['Modifica', '', 'edit', () => openEditor(r.id)],
          ['Duplica', '', 'copy', () => duplicateRoutine(r)],
          ['Elimina', '', 'trash', () => deleteRoutine(r), true]]),
        actions: [{ label: 'Annulla', kind: 'ghost' }]
      });
    }
    void openMenu;

    function duplicateRoutine(r, after) {
      const list = (S().routines = routines());
      const copy = clone(r); copy.id = Store.uid(); copy.name = ((r.name || 'Scheda').trim() || 'Scheda') + ' (copia)';
      list.push(copy); if (after) after();
      save('change');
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
          h('div', { class: 'list' }, TEMPLATES.map(t => h('button', { type: 'button', class: 'list-item plan-menu-item', onClick: () => { s.close(); createFromTemplate(t); } },
            h('span', { class: 'li-icon', html: icon('dumbbell', 20) }),
            h('div', { class: 'li-main' },
              h('div', { class: 'li-title' }, t.name),
              h('div', { class: 'li-sub' }, `${plural(t.routines.length, 'scheda', 'schede')} · ${t.desc}`)),
            h('span', { class: 'li-trailing plan-plus', html: icon('plus', 18) }))))),
        actions: [{ label: 'Annulla', kind: 'ghost' }]
      });
    }
    function createFromTemplate(t) {
      const list = (S().routines = routines());
      const base = list.length;
      window.GF_makeRoutines(t).forEach((r, i) => { r.color = COLORS[(base + i) % COLORS.length]; list.push(r); });
      firstPaint = true;
      save('change');
    }

    // ----- programma settimanale (giorno → scheda, orario, avviso) + promemoria e calendario -----
    function nextDateOf(dow) {
      const d = new Date(); d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7));
      return d;
    }
    function scheduleBlock() {
      const sch = S().schedule || {}, todayDow = new Date().getDay();
      const rows = DOW.map(d => {
        const e = sch[d], r = e && routineById(e.routineId);
        const open = () => openDay(nextDateOf(d), { weekly: true });
        const sw = r ? h('label', { class: 'switch', onClick: ev => ev.stopPropagation() },
          h('input', {
            type: 'checkbox', checked: !!e.alarm, 'aria-label': 'Avviso ' + DAYS[d].toLowerCase(),
            onChange: ev => { e.alarm = ev.target.checked; App.haptic(6); save('change'); }
          }), h('span')) : null;
        return h('div', {
          class: 'list-item plan-pg' + (r ? '' : ' rest') + (d === todayDow ? ' today' : ''), role: 'button', tabindex: '0',
          'aria-label': DAYS[d] + ': ' + (r ? r.name + ' alle ' + (e.time || '18:00') : 'riposo') + '. Tocca per cambiare',
          onClick: open, onKeydown: ev => { if (ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); open(); } }
        },
          h('span', { class: 'plan-pg-d' }, DAYS[d].slice(0, 3)),
          h('div', { class: 'li-main' },
            r ? h('div', { class: 'li-title plan-pg-t' }, dot(r), h('span', {}, r.name)) : h('div', { class: 'li-title plan-pg-t' }, 'Riposo'),
            r ? h('div', { class: 'li-sub num' }, (e.time || '18:00') + ' · ' + (e.alarm ? leadText(leadOf(e)) : 'senza avviso')) : null),
          sw || h('span', { class: 'li-trailing', html: icon('chevron-right', 18) }));
      });

      // promemoria: notifiche (sito) e file .ics per il calendario del telefono
      const supported = 'Notification' in window;
      const perm = supported ? Notification.permission : 'unsupported';
      const rem = [];
      if (supported && perm === 'default') {
        rem.push(h('button', {
          class: 'list-item plan-rem', type: 'button', onClick: () => {
            const done = () => { App.toast(Notification.permission === 'granted' ? 'Notifiche abilitate' : 'Notifiche non abilitate'); firstPaint = false; draw(); };
            try { const r = Notification.requestPermission(done); if (r && r.then) r.then(done); } catch (e) { done(); }
          }
        }, h('span', { class: 'li-icon', html: icon('bell', 20) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title plan-accent' }, 'Abilita notifiche'))));
      } else if (supported && perm === 'granted') {
        rem.push(h('div', { class: 'list-item plan-rem' }, h('span', { class: 'li-icon', html: icon('bell', 20) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Notifiche')),
          h('span', { class: 'li-trailing' }, ic('check', 16), 'Attive')));
      } else if (supported && perm === 'denied') {
        rem.push(h('div', { class: 'list-item plan-rem' }, h('span', { class: 'li-icon', html: icon('bell-off', 20) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Notifiche')),
          h('span', { class: 'li-trailing' }, 'Bloccate')));
      }
      if (!window.GFNative) {
        rem.push(h('button', { class: 'list-item plan-rem', type: 'button', onClick: () => window.Alarms && Alarms.exportICS() },
          h('span', { class: 'li-icon', html: icon('calendar', 20) }),
          h('div', { class: 'li-main' }, h('div', { class: 'li-title plan-accent' }, 'Aggiungi al calendario'), h('div', { class: 'li-sub' }, 'File .ics con orari e avvisi')),
          h('span', { class: 'li-trailing', html: icon('download', 18) })));
      }
      const note = window.GFNative
        ? 'Gli avvisi sono gestiti dal sistema e suonano anche ad app chiusa.'
        : 'Le notifiche partono solo mentre GymFlow è aperto o in background: un sito web non può impostare sveglie di sistema. '
        + 'Per una vera sveglia, importa il file .ics nel calendario del telefono: l’avviso suonerà anche con l’app chiusa.'
        + (perm === 'denied' ? ' (Le notifiche sono bloccate nelle impostazioni del browser.)' : !supported ? ' (Questo browser non supporta le notifiche.)' : '');
      return [
        sectionHead('Programma settimanale'),
        h('div', { class: 'list plan-prog' }, rows),
        rem.length ? h('div', { class: 'list plan-remind' }, rem) : null,
        h('p', { class: 'hint plan-remind-note' }, note)
      ].filter(Boolean);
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
      };

      const nameInput = h('input', { class: 'plan-name', placeholder: 'Nome della scheda', value: draft.name || '', maxlength: 40, 'aria-label': 'Nome scheda', enterkeyhint: 'done', onInput: ev => { draft.name = ev.target.value; } });
      const notes = h('textarea', { class: 'input plan-notes', rows: 2, placeholder: 'Note (facoltative)', 'aria-label': 'Note', onInput: ev => { draft.notes = ev.target.value; } });
      notes.value = draft.notes || '';

      const swatches = h('div', { class: 'plan-swatches', role: 'radiogroup', 'aria-label': 'Colore' });
      const paintSw = () => {
        swatches.innerHTML = '';
        COLORS.forEach(c => swatches.append(h('button', {
          type: 'button', class: 'plan-swatch' + (draft.color === c ? ' on' : ''), style: '--sw:' + c, role: 'radio', 'aria-checked': draft.color === c ? 'true' : 'false', 'aria-label': 'Colore ' + c,
          onClick: () => { draft.color = c; App.haptic(6); paintSw(); }
        })));
      };
      paintSw();

      const exList = h('div', { class: 'list plan-exlist' });
      const countEl = h('span', { class: 'plan-count num' });
      const reorderBtn = h('button', { class: 'link plan-reorder', type: 'button', onClick: () => { reorder = !reorder; App.haptic(6); paintEx(); } });
      const addRow = () => h('button', { class: 'list-item plan-add-row', type: 'button', onClick: addEx },
        h('span', { class: 'li-icon', html: icon('plus', 20) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Aggiungi esercizi')));
      function paintEx(flash) {
        exList.innerHTML = '';
        const n = draft.exercises.length;
        countEl.textContent = n ? String(n) : '';
        reorderBtn.textContent = reorder ? 'Fine' : 'Riordina';
        reorderBtn.classList.toggle('hidden', n < 2);
        exList.classList.toggle('reorder', reorder);
        if (!n) exList.append(h('div', { class: 'plan-ex-empty' }, 'Nessun esercizio: aggiungine uno per iniziare.'));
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
        return [h('span', { class: 'plan-spec-main' }, `${ex.sets} × ${isT(ex) ? mss(ex.secs || 30) : ex.reps}`),
          ex.weight ? h('span', { class: 'plan-spec-sub' }, App.fmt.weight(ex.weight)) : null,
          warm ? h('span', { class: 'plan-spec-sub' }, `+${warm} risc.`) : null];
      }
      function exRow(ex, i, n) {
        const info = Store.exercise(ex.exId);
        const sub = [info.muscle !== 'Altro' ? info.muscle : '', info.equipment].filter(Boolean).join(' · ');
        return h('div', {
          class: 'list-item plan-xr', role: reorder ? null : 'button', tabindex: reorder ? null : '0', 'aria-label': reorder ? null : 'Modifica ' + info.name,
          onClick: () => { if (!reorder) editEx(ex); }, onKeydown: ev => { if (!reorder && ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); editEx(ex); } }
        },
          h('span', { class: 'li-icon', html: App.exIcon(info, 22) }),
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
      function editEx(ex) {
        const info = Store.exercise(ex.exId);
        const wLabel = Store.unit();
        const body = h('div', { class: 'plan-sheet plan-ex-ed' });
        // Ripetizioni / A tempo · serie · peso · riscaldamento (il recupero si imposta nel Profilo, uguale per tutti gli esercizi)
        const paintBody = () => {
          const timed = isT(ex);
          const seg = h('div', { class: 'segmented plan-mode' },
            [[false, 'Ripetizioni'], [true, 'A tempo']].map(([t, l]) => h('button', { type: 'button', class: timed === t ? 'active' : '', onClick: () => { ex.timed = t; if (t && !ex.secs) ex.secs = 30; App.haptic(6); paintBody(); } }, l)));
          body.replaceChildren(seg,
            h('div', { class: 'list' },
              field('Serie', null, stepper(ex.sets, { min: 1, max: 20, label: 'serie', onChange: v => { ex.sets = v; } })),
              timed
                ? field('Durata', 'minuti:secondi', stepper(ex.secs || 30, { min: 5, max: 3600, step: 15, time: true, label: 'durata di ogni serie', onChange: v => { ex.secs = v; } }))
                : field('Ripetizioni', null, stepper(ex.reps, { min: 1, max: 100, label: 'ripetizioni', onChange: v => { ex.reps = v; } })),
              field('Peso', wLabel, stepper(Store.toDisplay(ex.weight || 0), { min: 0, max: 1500, dec: 1, step: wLabel === 'lb' ? 5 : 2.5, label: 'peso', onChange: v => { ex.weight = Store.fromDisplay(v); } }))),
            h('div', { class: 'list' },
              field('Riscaldamento', 'Serie leggere iniziali', stepper(parseInt(ex.warm, 10) || 0, { min: 0, max: 5, label: 'serie di riscaldamento', onChange: v => { if (v) ex.warm = v; else delete ex.warm; } }))),
            h('p', { class: 'plan-note' }, 'Le serie di riscaldamento partono più leggere (dal 40% al 70% del peso) e non contano nei record.'));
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
      container.append(h('div', { class: 'plan-root plan-editor' + (enter ? ' plan-enter' : '') },
        h('div', { class: 'plan-ed-bar' },
          h('button', { class: 'icon-btn glass', type: 'button', 'aria-label': 'Torna al Piano', onClick: leave, html: icon('chevron-left', 22) }),
          h('span', { class: 'plan-ed-bar-t' }, isNew ? 'Nuova scheda' : (draft.name || 'Scheda')),
          h('button', { class: 'btn glass sm plan-save', type: 'button', onClick: doSave }, 'Salva')),
        h('div', { class: 'eyebrow plan-ed-k' }, isNew ? 'Nuova scheda' : 'Modifica scheda'),
        h('div', { class: 'card plan-ed-card' },
          nameInput,
          h('div', { class: 'plan-ed-row' }, swatches),
          notes),
        h('div', { class: 'section-head plan-head' }, h('h2', { class: 'section-title' }, 'Esercizi', countEl), reorderBtn),
        exList,
        h('button', { class: 'btn primary block plan-save-big', type: 'button', onClick: doSave }, 'Salva scheda'),
        isNew ? null : h('div', { class: 'list plan-ed-more' },
          h('button', { class: 'list-item', type: 'button', onClick: () => duplicateRoutine(draft, afterLeave) }, h('span', { class: 'li-icon', html: icon('copy', 20) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Duplica scheda'))),
          h('button', { class: 'list-item plan-danger', type: 'button', onClick: () => deleteRoutine(draft, afterLeave) }, h('span', { class: 'li-icon danger', html: icon('trash', 20) }), h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Elimina scheda'))))));
      if (isNew) setTimeout(() => { try { nameInput.focus({ preventScroll: true }); } catch (e) { } }, 350);
    }

    draw();
    return () => { unsub(); releaseBack(); };
  }

  App.registerView('plan', { render });
})();
