/* GymFlow — timer di recupero globale (pillola flottante + vista espansa).
   Basato su timestamp di fine (Date.now) => preciso anche con tab in background.
   API: RestTimer.init(), start(sec,{label}), stop(), active(), beep() (+ remaining(), adjust(sec)). */
(function () {
  const KEY = 'gymflow.rest';
  const R_S = 18, C_S = 2 * Math.PI * R_S;      // anello pillola (viewBox 44, tratto 4px)
  const R_B = 92, C_B = 2 * Math.PI * R_B;      // anello grande (viewBox 200)
  let st = null;                                 // {end,total,label}
  let root, pill, full, els = {};
  let tickId = null, doneTimer = null, finished = false, expanded = false, audioCtx = null, lastSec = -1;

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const mmss = sec => { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
  const settings = () => (window.Store && Store.state && Store.state.settings) || {};
  const ring = (r, c, cls, pad) => { const m = r + pad, n = m * 2; return `<svg class="${cls}" viewBox="0 0 ${n} ${n}" aria-hidden="true"><circle class="rt-ring-bg" cx="${m}" cy="${m}" r="${r}"/><circle class="rt-ring-fg" cx="${m}" cy="${m}" r="${r}" transform="rotate(-90 ${m} ${m})" stroke-dasharray="${c}" stroke-dashoffset="0"/></svg>`; };

  function persist() {
    try { if (st) localStorage.setItem(KEY, JSON.stringify(st)); else localStorage.removeItem(KEY); } catch (e) { }
  }

  function buildDom() {
    if (root) return;
    root = el('div', 'rt-root');
    // --- pillola
    pill = el('div', 'rt-pill');
    pill.setAttribute('role', 'timer');
    const main = el('button', 'rt-main');
    main.type = 'button'; main.setAttribute('aria-label', 'Apri timer di recupero');
    main.innerHTML = `<span class="rt-ring-wrap">${ring(R_S, C_S, 'rt-ring', 4)}<span class="rt-ring-ic">${window.App && App.icon ? App.icon('timer', 16) : ''}</span></span><span class="rt-txt"><span class="rt-time num"></span><span class="rt-label"></span></span>`;
    main.addEventListener('click', () => setExpanded(true));
    const mk = (cls, text, label, fn) => { const b = el('button', 'rt-btn ' + cls, text); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('click', e => { e.stopPropagation(); fn(); }); return b; };
    const actions = el('div', 'rt-actions');
    actions.append(mk('', '−15', 'Togli 15 secondi', () => adjust(-15)), mk('', '+15', 'Aggiungi 15 secondi', () => adjust(15)), mk('rt-skip', 'Salta', 'Salta il recupero', () => RestTimer.stop()));
    pill.append(main, actions);
    // --- vista grande
    full = el('div', 'rt-full');
    full.setAttribute('role', 'dialog'); full.setAttribute('aria-label', 'Timer di recupero');
    const card = el('div', 'rt-card');
    const close = el('button', 'rt-close', window.App && App.icon ? '<span class="icon">' + App.icon('x', 18) + '</span>' : '✕'); close.type = 'button'; close.setAttribute('aria-label', 'Riduci');
    close.addEventListener('click', () => setExpanded(false));
    const big = el('div', 'rt-big');
    big.innerHTML = `${ring(R_B, C_B, 'rt-ring', 8)}<div class="rt-big-txt"><div class="rt-big-time num"></div><div class="rt-big-sub">Recupero</div></div>`;
    const lab = el('div', 'rt-big-label');
    const row = el('div', 'rt-big-actions');
    row.append(mk('', '−15', 'Togli 15 secondi', () => adjust(-15)), mk('', '+15', 'Aggiungi 15 secondi', () => adjust(15)), mk('rt-skip', 'Salta', 'Salta il recupero', () => RestTimer.stop()));
    card.append(close, lab, big, row);
    full.append(card);
    full.addEventListener('click', e => { if (e.target === full) setExpanded(false); });
    root.append(pill, full);
    document.body.append(root);
    els = {
      time: pill.querySelector('.rt-time'), label: pill.querySelector('.rt-label'), fg: pill.querySelector('.rt-ring-fg'),
      bTime: big.querySelector('.rt-big-time'), bSub: big.querySelector('.rt-big-sub'), bFg: big.querySelector('.rt-ring-fg'), bLabel: lab
    };
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && expanded) setExpanded(false); });
    document.addEventListener('visibilitychange', () => { if (st) tick(); });
  }

  function setExpanded(v) {
    expanded = !!v && (!!st || finished);
    root.classList.toggle('expanded', expanded);
  }

  function show() {
    root.classList.add('on'); root.classList.toggle('finished', finished);
    document.body.classList.add('rt-on');
  }
  function hide() {
    clearTimeout(doneTimer); doneTimer = null; finished = false; expanded = false;
    if (!root) return;
    root.classList.remove('on', 'finished', 'expanded');
    document.body.classList.remove('rt-on');
  }

  function paint(ms) {
    const sec = Math.ceil(ms / 1000);
    const frac = st ? Math.max(0, Math.min(1, ms / (st.total * 1000))) : 0;
    if (els.fg) els.fg.style.strokeDashoffset = String(C_S * (1 - frac));
    if (els.bFg) els.bFg.style.strokeDashoffset = String(C_B * (1 - frac));
    if (sec !== lastSec) {
      lastSec = sec;
      const t = mmss(sec);
      els.time.textContent = t; els.bTime.textContent = t;
      // il numero grande "scorre" a ogni secondo mentre la vista espansa è aperta
      if (expanded && els.bTime.animate && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
        try { els.bTime.animate([{ transform: 'translateY(-10px)', opacity: .35 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.22,.9,.28,1)' }); } catch (e) { }
      }
      pill.setAttribute('aria-label', 'Recupero: ' + t);
    }
  }

  function tick() {
    if (!st) return;
    const ms = st.end - Date.now();
    if (ms <= 0) { finish(); return; }
    paint(ms);
  }

  function startTick() { stopTick(); tickId = setInterval(tick, 200); }
  function stopTick() { if (tickId) { clearInterval(tickId); tickId = null; } }

  function adjust(sec) {
    if (!st) return;
    st.end += sec * 1000;
    const ms = st.end - Date.now();
    if (ms <= 0) { finish(); return; }
    st.total = Math.max(st.total, Math.ceil(ms / 1000));
    persist(); lastSec = -1; tick();
    if (window.App && App.haptic) App.haptic(8);
  }

  function finish() {
    const label = st && st.label;
    stopTick(); st = null; persist();
    finished = true; lastSec = -1;
    els.time.textContent = 'Via!'; els.bTime.textContent = 'Via!'; els.bSub.textContent = 'Prossima serie';
    if (els.fg) els.fg.style.strokeDashoffset = '0'; if (els.bFg) els.bFg.style.strokeDashoffset = '0';
    show();
    const s = settings();
    if (s.sound) RestTimer.beep();
    if (s.haptics && navigator.vibrate) { try { navigator.vibrate([200, 100, 200, 100, 350]); } catch (e) { } }
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Recupero finito', { body: label ? 'Via! ' + label : 'Via! Prossima serie', tag: 'gymflow-rest', renotify: true }); } catch (e) { }
    }
    clearTimeout(doneTimer);
    doneTimer = setTimeout(hide, 3000);
  }

  function ctx() {
    try {
      if (!audioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { }
    return audioCtx;
  }

  const RestTimer = {
    init() {
      buildDom();
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
      if (saved && saved.end && saved.total && saved.end > Date.now()) {
        st = { end: saved.end, total: saved.total, label: saved.label || '' };
        els.label.textContent = els.bLabel.textContent = st.label;
        els.bSub.textContent = 'Recupero'; lastSec = -1;
        show(); tick(); startTick();
      } else if (saved) { st = null; persist(); }
    },
    start(sec, opts) {
      buildDom();
      sec = Math.max(1, Math.round(Number(sec) || 0)); opts = opts || {};
      clearTimeout(doneTimer); finished = false; lastSec = -1;
      st = { end: Date.now() + sec * 1000, total: sec, label: opts.label || '' };
      persist();
      els.label.textContent = els.bLabel.textContent = st.label;
      els.bSub.textContent = 'Recupero';
      ctx();   // sblocca l'audio durante il gesto utente
      try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { }
      show(); tick(); startTick();
    },
    stop() {
      stopTick(); st = null; persist(); hide();
    },
    active() { return !!st; },
    remaining() { return st ? Math.max(0, Math.ceil((st.end - Date.now()) / 1000)) : 0; },
    adjust,
    /** 3 toni brevi (WebAudio). Riprodotto sempre: il controllo su settings.sound è fatto da chi lo chiama a fine timer. */
    beep() {
      const c = ctx(); if (!c) return;
      const t0 = c.currentTime + 0.02;
      [0, 0.2, 0.4].forEach((d, i) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = i === 2 ? 1175 : 880;
        g.gain.setValueAtTime(0.0001, t0 + d);
        g.gain.exponentialRampToValueAtTime(0.35, t0 + d + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.14);
        o.connect(g); g.connect(c.destination);
        o.start(t0 + d); o.stop(t0 + d + 0.16);
      });
    }
  };
  window.RestTimer = RestTimer;
})();
