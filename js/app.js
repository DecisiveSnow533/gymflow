/* GymFlow — shell: router, tab bar, helper UI (h, sheet, confirm, toast). */
(function () {
  const views = {};
  let cleanup = null, currentName = null, sheetCount = 0;

  // 4 tab. 'workout' e 'welcome' sono schermate a tutto schermo (senza tab bar), raggiunte da Oggi / Piano.
  const TABS = [
    { id: 'home', label: 'Oggi', icon: 'home' },
    { id: 'plan', label: 'Piano', icon: 'calendar' },
    { id: 'progress', label: 'Progressi', icon: 'chart' },
    { id: 'settings', label: 'Profilo', icon: 'user' }
  ];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function append(el, kids) {
    kids.flat(Infinity).forEach(k => { if (k == null || k === false) return; el.append(k.nodeType ? k : document.createTextNode(String(k))); });
  }
  /** h('div',{class:'card',onClick:fn}, child, 'testo', [..]) */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') { for (const [p, x] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, x); else el.style[p] = x; } }
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (['value', 'checked', 'disabled', 'selected', 'type', 'placeholder', 'min', 'max', 'step', 'inputMode', 'id', 'title', 'href'].includes(k)) { try { el[k] = v; } catch (e) { el.setAttribute(k, v); } }
      else el.setAttribute(k, v === true ? '' : v);
    }
    append(el, kids);
    return el;
  }

  function icon(name, size = 22) { return window.Icons ? window.Icons.svg(name, size) : ''; }

  // icona dell'esercizio in base all'attrezzo (bilanciere, manubri, macchina, cavi, corpo libero, kettlebell, elastico) o al cardio
  const EQ_ICON = { 'Bilanciere': 'eq-barbell', 'Manubri': 'eq-dumbbell', 'Macchina': 'eq-machine', 'Cavi': 'eq-cable', 'Corpo libero': 'eq-body', 'Kettlebell': 'eq-kettlebell', 'Elastico': 'eq-band' };
  function exIconName(ex) {
    if (typeof ex === 'string') ex = Store.exercise(ex);
    if (!ex) return 'eq-other';
    if (ex.muscle === 'Cardio') return 'eq-cardio';
    return EQ_ICON[ex.equipment] || 'eq-other';
  }
  const exIcon = (ex, size = 20) => icon(exIconName(ex), size);

  // ---------- icona della scheda (v5.1: sostituisce il colore) ----------
  // routine.icon = nome scelto dall'utente; se manca si indovina dal nome della scheda o dai muscoli degli esercizi.
  const ROUTINE_ICONS = [
    { id: 'dumbbell', label: 'Pesi' }, { id: 'w-chest', label: 'Petto' }, { id: 'w-back', label: 'Schiena' },
    { id: 'w-legs', label: 'Gambe' }, { id: 'w-arm', label: 'Braccia' }, { id: 'w-shoulders', label: 'Spalle' },
    { id: 'w-core', label: 'Addome' }, { id: 'w-full', label: 'Total body' }, { id: 'w-run', label: 'Corsa' },
    { id: 'w-bike', label: 'Bici' }, { id: 'w-stretch', label: 'Mobilità' }, { id: 'eq-kettlebell', label: 'Kettlebell' },
    { id: 'flame', label: 'Intenso' }, { id: 'heart', label: 'Cardio' }, { id: 'bolt', label: 'Forza' }, { id: 'star', label: 'Preferito' }
  ];
  const ICON_WORDS = [
    [/petto|chest|push|spinta/i, 'w-chest'], [/schien|back|pull|tirata|dorsal/i, 'w-back'], [/gamb|leg|squat|quadric|glute/i, 'w-legs'],
    [/bracc|arm|bicip|tricip/i, 'w-arm'], [/spall|shoulder/i, 'w-shoulders'], [/addom|core|abs/i, 'w-core'],
    [/full|total|corpo/i, 'w-full'], [/corsa|run|cardio/i, 'w-run'], [/bici|bike|spin/i, 'w-bike'], [/mobil|stretch|yoga/i, 'w-stretch']
  ];
  const MUSCLE_ICON = { 'Petto': 'w-chest', 'Schiena': 'w-back', 'Quadricipiti': 'w-legs', 'Femorali': 'w-legs', 'Glutei': 'w-legs', 'Polpacci': 'w-legs',
    'Bicipiti': 'w-arm', 'Tricipiti': 'w-arm', 'Avambracci': 'w-arm', 'Spalle': 'w-shoulders', 'Addome': 'w-core', 'Cardio': 'w-run', 'Corpo intero': 'w-full' };
  function routineIconName(r) {
    if (typeof r === 'string') r = (Store.state.routines || []).find(x => x.id === r);
    if (!r) return 'dumbbell';
    if (r.icon && window.Icons && Icons.names.includes(r.icon)) return r.icon;
    const w = ICON_WORDS.find(([re]) => re.test(r.name || '')); if (w) return w[1];
    const count = {};
    (r.exercises || []).forEach(e => { const ex = Store.exercise(e.exId); const k = ex && MUSCLE_ICON[ex.muscle]; if (k) count[k] = (count[k] || 0) + 1; });
    const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : 'dumbbell';
  }
  /** App.routineIcon(routineOrId, size) → stringa SVG dell'icona della scheda */
  const routineIcon = (r, size = 20) => icon(routineIconName(r), size);

  // ---------- formattazione ----------
  const fmt = {
    // separatore delle migliaia sempre ("4.821", non "4821"); i browser che non conoscono 'always' tornano al comportamento normale
    num(n, d = 1) { return (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('it-IT', { maximumFractionDigits: d, useGrouping: 'always' }); },
    /** secondi -> "m:ss" oppure "h:mm:ss" */
    time(sec) { sec = Math.max(0, Math.round(sec)); const hh = Math.floor(sec / 3600), mm = Math.floor(sec % 3600 / 60), ss = sec % 60; return hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`; },
    /** secondi -> "1 h 05 min" / "42 min" */
    dur(sec) { const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; },
    date(d, opts = { weekday: 'long', day: 'numeric', month: 'long' }) { return new Date(d).toLocaleDateString('it-IT', opts); },
    weight(kg) { return fmt.num(Store.toDisplay(kg), 1) + ' ' + Store.unit(); }
  };

  // ---------- tasto Indietro (Android/browser): chiude sheet ed editor invece di cambiare pagina ----------
  // pushBack(fn) aggiunge una voce alla history; se l'utente preme Indietro viene chiamata fn (che chiude l'elemento).
  // Il valore restituito va chiamato quando l'elemento si chiude da solo (pulsante, azione): toglie la voce senza cambiare pagina.
  const backStack = []; let ignorePop = 0;
  // indirizzo da mantenere quando si toglie una voce "invisibile": se nel frattempo la pagina ha cambiato indirizzo
  // (es. Progressi: dal dettaglio esercizio si torna all'elenco), tornando indietro si finirebbe sull'indirizzo VECCHIO
  // e la pagina riaprirebbe ciò che si è appena chiuso. Qui lo si rimette e si ignora il cambio di hash che ne deriva.
  let keepUrl = null, skipHashUrl = null, skipTimer = 0;
  function pushBack(fn) {
    const id = Date.now() + Math.random();
    backStack.push({ id, fn }); history.pushState({ gfBack: id }, '');
    return () => {
      const i = backStack.findIndex(b => b.id === id); if (i < 0) return;
      backStack.splice(i, 1);
      // dopo un istante: se nel frattempo si è navigato altrove (es. la sheet apre un'altra pagina) la voce non è più in cima
      // e NON si torna indietro (cambierebbe pagina); altrimenti si toglie la voce senza che l'utente se ne accorga
      setTimeout(() => { if (history.state && history.state.gfBack === id) { ignorePop++; keepUrl = location.href; history.back(); } }, 0);
    };
  }
  window.addEventListener('popstate', () => {
    if (ignorePop > 0) {
      ignorePop--;
      if (keepUrl && location.href !== keepUrl) {
        history.replaceState(history.state, '', keepUrl);
        skipHashUrl = keepUrl; clearTimeout(skipTimer); skipTimer = setTimeout(() => { skipHashUrl = null; }, 400);
      }
      keepUrl = null;
      return;
    }
    const top = backStack.pop(); if (top) top.fn();
  });
  function onHashChange() {
    if (skipHashUrl && location.href === skipHashUrl) { skipHashUrl = null; return; }   // cambio dovuto alla voce tolta: la pagina è già giusta
    route();
  }

  // Tasto Indietro di Android (chiamato da MainActivity): true = gestito nell'app, false = l'app può andare in secondo piano.
  // Ordine: 1) chiude sheet / editor / pop-up aperti  2) esce da una schermata secondaria  3) da qualsiasi pagina torna alla Home
  window.GFBack = function () {
    try {
      if (backStack.length) { history.back(); return true; }          // la popstate chiude l'elemento in cima
      const { name, params } = parseHash();
      if (name === 'welcome') {
        // guida iniziale: Indietro torna al passo precedente; se la si stava rivedendo dal Profilo, al passo 1 si torna lì
        if (typeof App.welcomeBack === 'function' && App.welcomeBack()) return true;
        if (Store.state.settings.onboarded) { goBack('home'); return true; }
        return false;
      }
      if (name === 'home' || !views[name]) return false;
      // allenamento / riepilogo: come le frecce nella schermata, si torna alla pagina da cui si era arrivati
      if (name === 'workout') { goBack('home'); return true; }
      // rank: si torna ai Progressi da cui si arriva
      if (name === 'ranks') { goBack('progress'); return true; }
      popNext = true;
      navigate('home');
      return true;
    } catch (e) { return false; }
  };

  // ---------- sheet / confirm / toast ----------
  /** App.sheet({title, body:Node|string, actions:[{label,kind:'primary'|'danger'|'',onClick(close)}], onClose}) -> {el,body,close} */
  function sheet(opts = {}) {
    const root = $('#overlay-root');
    const body = h('div', { class: 'sheet-body' });
    if (typeof opts.body === 'string') body.innerHTML = opts.body; else if (opts.body) body.append(opts.body);
    const acts = (opts.actions || []).map(a => h('button', {
      class: 'btn ' + (a.kind || 'secondary') + ' block',
      onClick: () => { const r = a.onClick ? a.onClick(close) : undefined; if (r !== false && !a.keepOpen) close(); }
    }, a.label));
    const el = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'sheet-handle' }),
      opts.title ? h('div', { class: 'sheet-title' }, opts.title) : null,
      body,
      acts.length ? h('div', { class: 'sheet-actions' }, acts) : null);
    const backdrop = h('div', { class: 'sheet-backdrop' }, el);
    let closed = false, fromBack = false;
    const releaseBack = pushBack(() => { fromBack = true; close(); });
    function close() {
      if (closed) return; closed = true;
      if (!fromBack) releaseBack();
      document.removeEventListener('keydown', onKey);
      backdrop.classList.remove('open');
      if (--sheetCount <= 0) { sheetCount = 0; document.body.classList.remove('no-scroll'); }
      setTimeout(() => backdrop.remove(), 300);
      if (opts.onClose) opts.onClose();
    }
    const onKey = e => { if (e.key === 'Escape') close(); };
    backdrop.addEventListener('mousedown', e => { if (e.target === backdrop) close(); });
    document.addEventListener('keydown', onKey);
    root.append(backdrop); sheetCount++; document.body.classList.add('no-scroll');
    requestAnimationFrame(() => requestAnimationFrame(() => backdrop.classList.add('open')));
    return { el, body, close, backdrop };
  }
  /** App.confirm({title,message,confirmLabel,danger}) -> Promise<boolean> */
  function confirm(o = {}) {
    return new Promise(res => {
      let done = false; const fin = v => { if (!done) { done = true; res(v); } };
      sheet({
        title: o.title || 'Sei sicuro?', body: o.message ? h('p', { class: 'muted' }, o.message) : '',
        actions: [{ label: o.confirmLabel || 'Conferma', kind: o.danger ? 'danger' : 'primary', onClick: () => fin(true) }, { label: 'Annulla', kind: 'ghost', onClick: () => fin(false) }],
        onClose: () => fin(false)
      });
    });
  }
  // Avviso breve: piccola capsula in alto (non più il riquadro in basso che copriva timer e pulsanti).
  // Nella schermata allenamento compare sotto l'intestazione; si chiude da sola, con un tocco o scorrendo verso l'alto.
  let toastTimer, toastEl = null;
  function hideToast(t) {
    if (!t || t._gone) return; t._gone = true;
    t.classList.remove('show'); t.classList.add('hide');
    setTimeout(() => t.remove(), 320);
    if (toastEl === t) toastEl = null;
  }
  function toast(msg, o = {}) {
    const root = $('#overlay-root');
    hideToast(toastEl);
    const kind = o.kind === 'danger' ? 'error' : (o.kind || 'info');
    const ico = kind === 'success' ? 'check' : kind === 'error' ? 'x' : 'info';
    const t = h('div', { class: 'note note-' + kind, role: kind === 'error' ? 'alert' : 'status', 'aria-live': 'polite' },
      h('span', { class: 'note-ic', html: icon(ico, 14) }), h('span', { class: 'note-t' }, msg));
    // sotto l'intestazione fissa dell'allenamento, altrimenti in cima allo schermo
    // (5.3.1) .wk-head è la barra compatta: conta solo quando è visibile (in cima c'è la testata grande, il messaggio va sopra come al solito)
    const head = currentName === 'workout' ? $('.wk-head.show') : null;
    if (head) { const b = head.getBoundingClientRect().bottom; if (b > 0) t.style.top = Math.round(b + 8) + 'px'; }
    let y0 = null;
    t.addEventListener('pointerdown', e => { y0 = e.clientY; });
    t.addEventListener('pointermove', e => { if (y0 != null && e.clientY - y0 < -12) { y0 = null; hideToast(t); } });
    t.addEventListener('click', () => hideToast(t));
    root.append(t); toastEl = t;
    requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show')));
    clearTimeout(toastTimer); toastTimer = setTimeout(() => hideToast(t), o.ms || 2400);
  }

  // ---------- tastiera: il campo in cui scrivi resta sempre visibile ----------
  // App Android: MainActivity restringe la pagina e segnala data-ime="on". Sito (iPhone / Chrome): la tastiera copre la
  // pagina senza restringerla, la si misura con visualViewport (--kb). In entrambi i casi: le barre in basso (tab bar,
  // timer, "Termina") si nascondono mentre scrivi e il campo a fuoco viene portato al centro della parte visibile.
  const isField = el => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|color|file)$/i.test(el.type)) || el.isContentEditable);
  function keyboardOpen() { const r = document.documentElement; return r.dataset.ime === 'on' || r.classList.contains('kb-vv'); }
  function revealField(el) {
    if (!isField(el) || !el.isConnected) return;
    const vv = window.visualViewport;
    const top = vv ? vv.offsetTop : 0, bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    const head = currentName === 'workout' ? $('.wk-head.show') : null;
    const minTop = top + (head ? Math.max(0, head.getBoundingClientRect().bottom - top) : 0) + 12;
    const r = el.getBoundingClientRect();
    if (r.top >= minTop && r.bottom <= bottom - 16) return;          // già ben visibile
    try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); }
  }
  function setupKeyboard() {
    const root = document.documentElement, vv = window.visualViewport;
    let t1 = 0;
    const later = (ms) => { clearTimeout(t1); t1 = setTimeout(() => revealField(document.activeElement), ms); };
    const measure = () => {
      if (!vv) return;
      const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      root.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px');
      root.classList.toggle('kb-vv', kb > 80);
    };
    if (vv) { vv.addEventListener('resize', () => { measure(); if (isField(document.activeElement)) later(60); }); vv.addEventListener('scroll', measure); }
    window.addEventListener('resize', () => { if (isField(document.activeElement)) later(80); });
    document.addEventListener('focusin', e => { if (isField(e.target)) { root.classList.add('typing'); later(320); } });
    document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) root.classList.remove('typing'); }, 60));
    // Android: quando la tastiera si apre/chiude MainActivity aggiorna data-ime
    new MutationObserver(() => { if (keyboardOpen() && isField(document.activeElement)) later(120); }).observe(root, { attributes: true, attributeFilter: ['data-ime'] });
    measure();
  }
  function haptic(ms = 12) {
    // il browser blocca la vibrazione finché l'utente non ha toccato la pagina: evitiamo l'avviso in console
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (!Store.state.settings.haptics) return;
    const web = () => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } };
    // app Android: vibrazione nativa (al WebView manca il permesso VIBRATE)
    const c = window.Capacitor, gn = c && c.isNativePlatform && c.isNativePlatform() && c.Plugins && c.Plugins.GymNative;
    if (gn && gn.vibrate) gn.vibrate({ pattern: ms }).catch(web); else web();
  }

  // ---------- router ----------
  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, ''); const [name, qs] = raw.split('?');
    return { name: name || 'home', params: Object.fromEntries(new URLSearchParams(qs || '')) };
  }
  function navigate(name, params) {
    const qs = params && Object.keys(params).length ? '?' + new URLSearchParams(params) : '';
    const target = '#/' + name + qs;
    if (location.hash === target) route(); else location.hash = target;
  }
  function buildTabbar() {
    const nav = $('#tabbar'); nav.innerHTML = '';
    // la lente: il contenitore si SPOSTA (--lx), la bolla dentro si INGRANDISCE. Mai le due cose sullo stesso elemento:
    // la proprietà CSS "scale" moltiplica anche lo spostamento e la bolla scappava fuori dalla barra
    nav.append(h('span', { class: 'tab-lens', 'aria-hidden': 'true' }, h('i', { class: 'lens-b' })));
    nav.classList.add('lens-init');
    // pulsanti (non link): su Android la pressione lunga su un link apre il menu del sistema e interrompe il trascinamento della lente
    TABS.forEach(t => nav.append(h('button', { class: 'tab', type: 'button', 'data-tab': t.id, 'aria-label': t.label, title: t.label, onClick: () => { if (t.id !== tabOf(currentName) || location.hash !== '#/' + t.id) navigate(t.id); } },
      h('span', { class: 'tab-icon', html: icon(t.icon, 26) }), h('span', { class: 'tab-label' }, t.label))));
    markTabs();
    setupTabDrag(nav);
    // la prima posizione arriva senza animazione; poi si ricalcola se la barra cambia larghezza (rotazione, finestra)
    requestAnimationFrame(() => { placeLens(); requestAnimationFrame(() => nav.classList.remove('lens-init')); });
    if ('ResizeObserver' in window) new ResizeObserver(() => { if (!nav.classList.contains('dragging')) placeLens(true); }).observe(nav);
    window.addEventListener('resize', () => placeLens(true));
  }
  /** mette la lente esattamente sotto la scheda attiva (sinistra e larghezza misurate sul bottone vero) */
  function placeLens(instant) {
    const nav = $('#tabbar'); if (!nav) return;
    const idx = TABS.findIndex(t => t.id === tabOf(currentName));
    const tab = nav.querySelectorAll('.tab')[Math.max(idx, 0)];
    if (!tab || !tab.offsetWidth) return;
    if (instant) nav.classList.add('lens-init');
    const lens = nav.querySelector('.tab-lens');
    lens.style.setProperty('--lw', tab.offsetWidth + 'px');
    if (!nav.classList.contains('dragging')) lens.style.setProperty('--lx', tab.offsetLeft + 'px');
    if (instant) requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.remove('lens-init')));
  }

  /* Tieni premuto sulla capsula (o scorri di lato): la lente diventa una bolla grande, centrata sotto il dito, e la trascini
     sulle altre schede; lasciando il dito si apre la scheda sotto la bolla. Solo nella capsula del telefono. */
  function setupTabDrag(nav) {
    if (!nav || nav._drag) return; nav._drag = true;
    const capsule = () => !window.matchMedia || matchMedia('(max-width: 899px), (max-height: 500px)').matches;
    const HOLD = 160;            // ms di pressione prima che la lente si ingrandisca
    const lens = nav.querySelector('.tab-lens'), bubble = lens.querySelector('.lens-b');
    let timer = 0, down = null, drag = false, hover = -1, eatClick = false;
    let geo = null, raf = 0, pos = 0, goal = 0, last = 0, squash = 0;      // misure prese una volta sola; posizione animata e obiettivo
    const tabs = () => [...nav.querySelectorAll('.tab')];
    function measure() {
      const list = tabs(), r = nav.getBoundingClientRect();
      geo = { left: r.left, w: list[0].offsetWidth, xs: list.map(t => t.offsetLeft), list };
    }
    /** il dito è in x: la bolla ci va sotto, ma il suo centro resta sempre fra la prima e l'ultima scheda */
    function aim(x) {
      const g = geo, n = g.xs.length;
      goal = Math.max(g.xs[0], Math.min(g.xs[n - 1], x - g.left - g.w / 2));
      let i = 0, best = Infinity;
      g.xs.forEach((v, k) => { const d = Math.abs(v - goal); if (d < best) { best = d; i = k; } });
      if (i !== hover) {
        const first = hover < 0; hover = i;
        g.list.forEach((a, k) => a.classList.toggle('hover', k === i));
        if (!first) { try { haptic(5); } catch (e) { } }
      }
    }
    // un fotogramma: insegue il dito in modo morbido (uguale a 60 o 120 Hz) e si allunga appena con la velocità
    function frame(t) {
      if (!drag) return;
      const dt = Math.min(40, last ? t - last : 16); last = t;
      const step = (goal - pos) * (1 - Math.exp(-dt / 38)); pos += step;
      const v = Math.min(1, Math.abs(step) / dt / 1.1);
      squash += (v - squash) * (1 - Math.exp(-dt / 70));
      lens.style.setProperty('--lx', pos.toFixed(2) + 'px');
      bubble.style.setProperty('--sq', squash.toFixed(3));
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (!down || drag) return;
      measure(); drag = true; hover = -1; last = 0; squash = 0;
      if (typeof down.id === 'number') { try { nav.setPointerCapture(down.id); } catch (e) { } }
      // si parte da dove si trova la lente adesso (anche a metà di uno spostamento)
      pos = lens.getBoundingClientRect().left - geo.left;
      lens.style.setProperty('--lx', pos.toFixed(2) + 'px');
      nav.classList.add('dragging');
      aim(down.x);
      cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
      try { haptic(10); } catch (e) { }
    }
    function finish(cancel) {
      clearTimeout(timer);
      if (!down) return false;
      const was = drag, mouse = typeof down.id === 'number'; down = null; drag = false;
      if (!was) return false;
      cancelAnimationFrame(raf);
      nav.classList.remove('dragging'); bubble.style.removeProperty('--sq');
      tabs().forEach(a => a.classList.remove('hover'));
      const t = TABS[hover];
      if (!cancel && t && t.id !== tabOf(currentName)) navigate(t.id);
      placeLens();
      if (mouse) { eatClick = true; setTimeout(() => { eatClick = false; }, 60); }   // col dito il click è già annullato in touchend
      return true;
    }
    function begin(id, x, y) {
      down = { id, x, x0: x, y }; drag = false;
      clearTimeout(timer); timer = setTimeout(start, HOLD);
    }
    function moveTo(x) {
      if (!down) return false;
      down.x = x;                                                             // il pollice può anche salire o scendere: non annulla niente
      if (!drag && Math.abs(x - down.x0) > 7) { clearTimeout(timer); start(); } // scorrendo di lato parte subito
      if (drag) aim(x);
      return drag;
    }

    // DITO (Android/iPhone): eventi touch, i più affidabili nel WebView. Il tocco breve resta un normale tocco sulla scheda.
    nav.addEventListener('touchstart', e => {
      if (!capsule() || e.touches.length !== 1) { finish(true); return; }
      const t = e.touches[0]; begin('touch', t.clientX, t.clientY);
    }, { passive: true });
    nav.addEventListener('touchmove', e => {
      if (!down || down.id !== 'touch') return;
      const t = e.touches[0];
      if (moveTo(t.clientX)) e.preventDefault();
    }, { passive: false });
    nav.addEventListener('touchend', e => { if (down && down.id === 'touch' && finish(false)) e.preventDefault(); }, { passive: false });
    nav.addEventListener('touchcancel', () => { if (down && down.id === 'touch') finish(true); });

    // MOUSE / penna (computer): pointer events
    nav.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || !capsule() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      begin(e.pointerId, e.clientX, e.clientY);
    });
    nav.addEventListener('pointermove', e => { if (down && down.id === e.pointerId) moveTo(e.clientX); });
    nav.addEventListener('pointerup', e => { if (down && down.id === e.pointerId) finish(false); });
    nav.addEventListener('pointercancel', e => { if (down && down.id === e.pointerId) finish(true); });

    // dopo un trascinamento il "click" del dito che si alza non deve aprire un'altra scheda
    nav.addEventListener('click', e => { if (eatClick) { e.preventDefault(); e.stopPropagation(); eatClick = false; } }, true);
    nav.addEventListener('contextmenu', e => { if (capsule()) e.preventDefault(); });
  }
  function markTabs() {
    $$('#tabbar .tab').forEach(a => {
      const id = a.dataset.tab;
      a.classList.toggle('active', id === tabOf(currentName));
    });
    // l'indicatore (lente di vetro) scivola sotto la tab attiva
    const idx = TABS.findIndex(t => t.id === tabOf(currentName)), nav = $('#tabbar');
    if (nav) {
      nav.style.setProperty('--i', Math.max(idx, 0)); nav.style.setProperty('--n', TABS.length); nav.classList.toggle('no-active', idx < 0);
      placeLens();
    }
  }
  /** scheda della tab bar a cui appartiene una pagina (le pagine interne accendono la loro scheda) */
  function tabOf(name) { return name === 'ranks' ? 'progress' : name; }
  // html.scrolled quando la pagina è scorsa: le viste possono compattare le intestazioni di vetro.
  // html.scroll-down mentre si scorre verso il basso (oltre 140px): la barra dell'allenamento in corso si abbassa un poco.
  // #topbar: barra di vetro in alto con il titolo della pagina, compare quando il titolo grande esce dallo schermo.
  let topbarEl = null, topTitle = null;
  function buildTopbar() {
    topbarEl = h('div', { id: 'topbar', 'aria-hidden': 'true', onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }) }, h('span', { class: 'topbar-title' }));
    $('#app').append(topbarEl);
  }
  function bindTopbar(screen) {
    topTitle = (currentName === 'workout' || currentName === 'welcome') ? null : screen.querySelector('.large-title');
    if (topbarEl) { $('.topbar-title', topbarEl).textContent = topTitle ? topTitle.textContent : ''; topbarEl.classList.remove('show'); }
  }
  function updateTopbar() {
    if (!topbarEl) return;
    let show = false;
    if (topTitle && topTitle.isConnected) {
      const lim = topbarEl.getBoundingClientRect().height || 52;
      show = topTitle.getBoundingClientRect().bottom < lim - 4;
    }
    topbarEl.classList.toggle('show', show);
  }
  function setupScrolled() {
    const root = document.documentElement; let raf = 0, lastY = window.scrollY;
    const upd = () => {
      raf = 0;
      const y = window.scrollY, dy = y - lastY;
      root.classList.toggle('scrolled', y > 8);
      if (y < 140 || dy < -6) root.classList.remove('scroll-down');
      else if (dy > 6) root.classList.add('scroll-down');
      if (Math.abs(dy) > 6 || y < 140) lastY = y;
      updateTopbar();
    };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(upd); }, { passive: true });
    upd();
  }

  // ---------- movimento: rivelazione allo scorrimento (.rv) e numeri che salgono ----------
  const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let rvObs = null;
  function setupReveal() {
    const root = document.documentElement;
    if (reduceMotion() || !('IntersectionObserver' in window)) return;
    root.classList.add('motion');
    rvObs = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        if (e.target.closest('.screen.entering')) e.target.classList.add('rv-skip');
        rvObs.unobserve(e.target);
      }
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
    const scan = node => {
      if (!node || node.nodeType !== 1) return;
      if (node.classList.contains('rv') && !node.classList.contains('in')) rvObs.observe(node);
      node.querySelectorAll && node.querySelectorAll('.rv:not(.in)').forEach(n => rvObs.observe(n));
    };
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true });
    scan(document.body);
  }
  /** App.countUp(el, to, {dur, decimals, format(v)}) — il numero sale fino a "to" (subito il valore finale con movimento ridotto) */
  function countUp(el, to, o = {}) {
    if (!el) return;
    const d = o.decimals || 0, f = o.format || (v => fmt.num(v, d));
    to = Number(to) || 0;
    if (reduceMotion() || !to) { el.textContent = f(to); return; }
    const from = Number(o.from) || 0, dur = o.dur || 900, t0 = performance.now();
    el._cu = (el._cu || 0) + 1; const tok = el._cu;
    const step = now => {
      if (el._cu !== tok) return;
      const t = Math.min(1, (now - t0) / dur), k = 1 - Math.pow(1 - t, 4);
      el.textContent = f(t >= 1 ? to : from + (to - from) * k);
      if (t < 1) requestAnimationFrame(step);
    };
    el.textContent = f(from);
    requestAnimationFrame(step);
  }

  // ---------- barra "Allenamento in corso" (visibile fuori dalla schermata allenamento) ----------
  let liveEl = null, liveTimer = null;
  function buildLive() {
    liveEl = h('button', { class: 'livebar', type: 'button', 'aria-label': 'Riprendi allenamento', onClick: () => navigate('workout') },
      h('span', { class: 'livebar-dot' }),
      h('span', { class: 'livebar-main' }, h('span', { class: 'livebar-title' }), h('span', { class: 'livebar-sub' }, 'Allenamento in corso')),
      h('span', { class: 'livebar-time num' }),
      h('span', { class: 'livebar-go', html: icon('chevron-right', 18) }));
    $('#app').append(liveEl);
  }
  function updateLive() {
    if (!liveEl) return;
    const a = Store.state.active;
    // nella Home la card hero ("Riprendi allenamento") fa già lo stesso lavoro
    const show = !!a && currentName !== 'workout' && currentName !== 'welcome' && currentName !== 'home';
    liveEl.classList.toggle('show', show);
    document.body.classList.toggle('has-live', show);
    document.documentElement.style.setProperty('--live-bar-h', show ? '60px' : '0px');
    clearInterval(liveTimer); liveTimer = null;
    if (!show) return;
    $('.livebar-title', liveEl).textContent = a.name || 'Allenamento libero';
    const tick = () => { const t = $('.livebar-time', liveEl); if (t && Store.state.active) t.textContent = fmt.time((Date.now() - (Store.state.active.startedAt || Date.now())) / 1000); };
    tick(); liveTimer = setInterval(tick, 1000);
  }

  function needsOnboarding() {
    const s = Store.state;
    if (s.settings.onboarded) return false;
    if (s.routines.length || s.sessions.length) { s.settings.onboarded = true; Store.save('change'); return false; }  // utente esistente
    return true;
  }

  // Tipo di transizione tra due schermate: cambio tab (avanti/indietro), apertura/chiusura a tutto schermo, dissolvenza
  const isFull = n => n === 'workout' || n === 'welcome';
  const tabIdx = id => TABS.findIndex(t => t.id === id);
  function transitionKind(prev, next) {
    if (!prev || prev === next) return null;
    if (isFull(next) && !isFull(prev)) return 'up';
    if (isFull(prev) && !isFull(next)) return 'down';
    if (tabIdx(prev) >= 0 && tabIdx(next) >= 0) return tabIdx(next) > tabIdx(prev) ? 'fwd' : 'back';
    if (next === 'ranks') return 'fwd';                    // rank: si apre "in avanti" dai Progressi
    if (prev === 'ranks') return 'back';
    return 'fade';
  }
  let firstRoute = true;
  let popNext = false;          // la prossima navigazione arriva dal tasto Indietro: scorre di lato ("pop")
  let prevPage = null;          // pagina da cui si è arrivati (nome), per le frecce "indietro" dentro le schermate
  /** freccia "indietro" di una schermata: torna alla pagina precedente dell'app (o alla Home se non ce n'è una) */
  function goBack(fallback) {
    const cur = parseHash().name;
    if (prevPage && prevPage !== cur && history.length > 1) { popNext = true; history.back(); }
    else { popNext = true; navigate(fallback || 'home'); }
  }

  function route() {
    const { name: rawName, params } = parseHash();
    const name = rawName;
    if (name !== 'welcome' && views.welcome && needsOnboarding()) { location.replace('#/welcome'); return; }
    const v = views[name] || views.home, next = views[name] ? name : 'home', prev = currentName;
    let kind = firstRoute ? null : transitionKind(prev, next); firstRoute = false;
    if (popNext && kind) kind = 'pop';
    popNext = false;
    const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    if (prev !== next) prevPage = prev;
    currentName = next;
    if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
    const root = $('#view');
    root.querySelectorAll('.screen.leaving').forEach(g => g.remove());   // navigazioni ravvicinate: niente "fantasmi" rimasti
    // Transizioni TUTTE "a mano" (niente View Transitions: niente livelli speciali né snapshot, quindi niente sovrapposizioni
    // con la tab bar e niente doppie animazioni). La pagina vecchia resta dov'era come "fantasma" e viene tolta a fine animazione.
    const old = root.querySelector('.screen');
    const manual = !!old && !!kind && !reduce;
    if (manual) {
      old.classList.remove('entering', 'dir-fwd', 'dir-back', 'dir-fade', 'dir-up', 'dir-down', 'dir-pop');
      old.classList.add('no-rise', 'leaving', 'dir-' + kind);
      old.style.top = (-window.scrollY) + 'px';          // resta visivamente dov'era anche se la pagina era scrollata
      // le pagine che arretrano (pannello che sale/scende) si rimpiccioliscono verso il centro dello SCHERMO, non della pagina
      old.style.transformOrigin = '50% ' + Math.round(window.scrollY + window.innerHeight / 2) + 'px';
      setTimeout(() => old.remove(), kind === 'pop' ? 480 : kind === 'up' || kind === 'down' ? 640 : 180);
    } else root.innerHTML = '';
    // la nuova pagina entra (.entering) con i figli a cascata; a fine ingresso diventa 'no-rise' (animazioni spente:
    // togliendo 'entering' non ripartono, la pagina non "si ricarica")
    const screen = h('section', { class: 'screen' + (manual ? ' entering dir-' + kind : ''), 'data-view': currentName });
    root.append(screen);
    setTimeout(() => { screen.classList.add('no-rise'); screen.classList.remove('entering', 'dir-' + kind); }, 1000);
    if (!v) screen.append(h('div', { class: 'empty' }, 'Sezione in arrivo…'));
    else {
      try { const r = v.render(screen, params); cleanup = typeof r === 'function' ? r : null; }
      catch (e) { console.error(e); screen.append(h('div', { class: 'empty' }, 'Errore: ' + e.message)); }
    }
    document.body.dataset.view = currentName; markTabs(); updateLive(); window.scrollTo(0, 0);
    document.documentElement.classList.remove('scroll-down'); bindTopbar(screen);
    // cambiando pagina si muove solo la pagina intera: le liste a cascata e le rivelazioni già sullo schermo non ripartono
    if (manual) {
      screen.querySelectorAll('.stagger').forEach(s => s.classList.add('st-skip'));
      const vh = window.innerHeight;
      screen.querySelectorAll('.rv:not(.in)').forEach(el => { if (el.getBoundingClientRect().top < vh) el.classList.add('in', 'rv-skip'); });
    }
  }
  // animazione di apertura (#launch in index.html): resta almeno 0,95 s dall'avvio, poi si dissolve e viene rimossa
  function hideLaunch() {
    const el = document.getElementById('launch'); if (!el) return;
    const wait = Math.max(0, 950 - performance.now());
    setTimeout(() => { el.classList.add('done'); setTimeout(() => el.remove(), 500); }, wait);
  }

  const App = {
    $, $$, h, esc, icon, exIcon, exIconName, fmt, sheet, confirm, toast, haptic, navigate, pushBack, goBack, revealField, countUp, routineIcon, routineIconName, ROUTINE_ICONS,
    VERSION: '5.5.0',
    /** App.registerView('home', {render(container, params){ ...; return cleanupFn? }}) */
    registerView(name, v) { views[name] = v; },
    rerender: route,
    get current() { return currentName; },
    start() {
      // app Android: meno sfocature (sono la cosa più pesante per il WebView mentre si scorre e si aprono i fogli)
      try { const c = window.Capacitor; if (c && c.getPlatform && c.getPlatform() === 'android') document.documentElement.classList.add('lowfx'); } catch (e) { }
      if (window.Theme) Theme.init();
      if (!Store.state.settings.prsV3) Store.recomputePRs();   // migrazione: record ricalcolati (niente record la prima volta che si fa un esercizio)
      buildTabbar(); buildLive(); buildTopbar(); setupKeyboard(); setupScrolled(); setupReveal();
      Store.on((s, reason) => { if (reason === 'session' || reason === 'active' || reason === 'import' || reason === 'reset') updateLive(); });
      window.addEventListener('hashchange', onHashChange);
      if (window.Alarms) Alarms.init();
      if (window.RestTimer && RestTimer.init) RestTimer.init();
      route();
      hideLaunch();
      // Service worker solo fuori da localhost (in sviluppo la cache nasconderebbe le modifiche)
      if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        if (['localhost', '127.0.0.1'].includes(location.hostname)) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
        else navigator.serviceWorker.register('sw.js').catch(() => { });
      }
    }
  };
  window.App = App;
})();
