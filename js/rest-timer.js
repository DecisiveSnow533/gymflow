/* GymFlow — timer di recupero globale (pillola flottante + vista espansa).
   Basato su timestamp di fine (Date.now) => preciso anche con tab in background.
   App Android: notifica con conto alla rovescia, pulsanti e vibrazione finale li gestisce il plugin nativo GymNative.
   Web/PWA: notifica del service worker con −15 s / +15 s / Salta quando la pagina va in background.
   5.3.2: a 0 il recupero NON si ferma: avvisa una volta (vibrazione/suono/notifica) e passa al "recupero extra" (+0:12, arancio)
   finché l'utente non completa la serie dopo, tocca Chiudi o termina l'allenamento (oltre 15 min si chiude da solo).
   API: RestTimer.init(), start(sec,{label}), stop(), active(), beep() (+ remaining(), overtime(), adjust(sec)). */
(function () {
  const KEY = 'gymflow.rest', TAG = 'gymflow-rest';
  const R_S = 18, C_S = 2 * Math.PI * R_S;      // anello pillola (viewBox 44, tratto 4px)
  const R_B = 92, C_B = 2 * Math.PI * R_B;      // anello grande (viewBox 200)
  const OVER_MAX = 15 * 60000;                   // recupero extra oltre questo tempo: si chiude da solo (dimenticato)
  let st = null;                                 // {end,total,label,alerted}  alerted = avviso di fine già dato
  let root, pill, full, els = {};
  let tickId = null, over = false, expanded = false, audioCtx = null, lastSec = -1;
  let seq = 0, webShown = false;                 // seq: cambi locali (scarta risposte restGet vecchie)

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const mmss = sec => { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
  const hasWorkout = () => !!(window.Store && Store.state && Store.state.active);
  const settings = () => (window.Store && Store.state && Store.state.settings) || {};
  // anello con il gradiente del marchio (accento → indaco): ogni anello ha il suo <linearGradient> (id univoco)
  const ring = (r, c, cls, pad, gid) => { const m = r + pad, n = m * 2; return `<svg class="${cls}" viewBox="0 0 ${n} ${n}" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="rt-st-a"/><stop offset="1" class="rt-st-b"/></linearGradient></defs><circle class="rt-ring-bg" cx="${m}" cy="${m}" r="${r}"/><circle class="rt-ring-fg" cx="${m}" cy="${m}" r="${r}" transform="rotate(-90 ${m} ${m})" stroke="url(#${gid})" stroke-dasharray="${c}" stroke-dashoffset="0"/></svg>`; };

  // ---------- app nativa (Capacitor + plugin GymNative) ----------
  const gn = () => { const c = window.Capacitor; return (c && c.isNativePlatform && c.isNativePlatform() && c.Plugins && c.Plugins.GymNative) || null; };
  // "Poi: Esercizio" (pausa prima del prossimo esercizio) è il testo "dopo"; altrimenti è il nome dell'esercizio in corso
  const meta = label => /^Poi: /.test(label || '') ? { label: '', next: label } : { label: label || '', next: 'Prossima serie' };
  function accent() {
    let c = '';
    try { c = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(); } catch (e) { }
    if (!/^#[0-9a-f]{6}$/i.test(c)) c = settings().accent;
    return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#0A84FF';
  }
  function nativeStart() {
    const g = gn(); if (!g || !st) return;
    const s = settings(), m = meta(st.label);
    seq++;
    g.restStart({ end: st.end, total: st.total, label: m.label, next: m.next, vibrate: s.haptics !== false, sound: !!s.sound, color: accent() }).catch(() => { });
  }
  function nativeStop() { const g = gn(); if (g) { seq++; g.restStop().catch(() => { }); } }
  // stato del plugin = verità (i pulsanti della notifica possono averlo cambiato mentre il WebView era in pausa)
  function reconcile() {
    const g = gn(); if (!g) return;
    const my = seq;
    g.restGet().then(r => {
      if (my !== seq) return;                    // nel frattempo l'utente ha cambiato qualcosa nell'app
      if (r && r.active && r.end) adopt(r);
      else if (st) stopLocal();                  // Salta dalla notifica o recupero extra scaduto
    }).catch(() => { });
  }
  function adopt(r) {
    const end = Number(r.end), label = r.label || (/^Poi: /.test(r.next || '') ? r.next : '');
    const total = Math.max(1, Math.round(Number(r.total) || Math.ceil((end - Date.now()) / 1000)));
    if (st && st.end === end && st.total === total && st.label === label) return;
    const fresh = !st;
    // fine già passata = il plugin ha già vibrato/avvisato (o il recupero è finito ad app chiusa): niente secondo avviso
    st = { end, total, label, alerted: !!r.over || end <= Date.now() + 1000 || !!(st && st.end === end && st.alerted) };
    persist(); lastSec = -1;
    if (fresh) { els.bSub.textContent = 'Recupero'; show(); startTick(); }
    setLabels();
    tick(); syncRings();
  }
  function onNativeAction(ev) {
    const a = ev && ev.action;
    if (a === 'skip') { if (st) stopLocal(); return; }
    if ((a === 'add' || a === 'sub') && ev.end) {
      if (!st) { reconcile(); return; }
      st.end = Number(ev.end); if (ev.total) st.total = Number(ev.total);
      if (st.end > Date.now()) st.alerted = false;   // +15 nel recupero extra: riparte un conto alla rovescia
      persist(); lastSec = -1; tick(); syncRings(450);
    }
  }
  function onNativeDone() {
    // ignora "fatto" vecchi: vale solo se il recupero in corso è davvero alla fine (il plugin ha già vibrato)
    if (!st || st.end - Date.now() >= 3000) return;
    if (st.end > Date.now()) { st.end = Date.now(); persist(); }
    tick();
  }

  // ---------- web/PWA: notifica del service worker ----------
  const canWebNotify = () => !gn() && 'Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator && navigator.serviceWorker.getRegistration;
  const hms = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  function withReg(fn, fallback) {
    navigator.serviceWorker.getRegistration().then(reg => { if (reg && reg.showNotification) fn(reg); else if (fallback) fallback(); }).catch(() => { if (fallback) fallback(); });
  }
  function webNotify() {
    if (!st || !document.hidden || !canWebNotify()) return;
    const m = meta(st.label), end = st.end, ot = end <= Date.now();
    withReg(reg => {
      if (!st || st.end !== end || !document.hidden) return;
      webShown = true;
      reg.showNotification(ot ? 'Recupero finito' + (m.label ? ' · ' + m.label : '') : m.label ? 'Recupero · ' + m.label : 'Recupero', {
        body: ot ? 'Recupero extra dalle ' + hms(end) + ' · ' + m.next : 'Finisce alle ' + hms(end) + ' · ' + m.next,
        tag: TAG, renotify: false, silent: true, requireInteraction: true,
        icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { end },
        actions: ot ? [{ action: 'add', title: '+15 s' }, { action: 'skip', title: 'Chiudi' }]
          : [{ action: 'sub', title: '−15 s' }, { action: 'add', title: '+15 s' }, { action: 'skip', title: 'Salta' }]
      }).catch(() => { });
    });
  }
  function webDone(next) {
    if (gn() || !document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
    const s = settings(), body = 'Via! ' + next;
    const plain = () => { try { new Notification('Recupero finito', { body, tag: TAG, renotify: true }); } catch (e) { } };
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.getRegistration) { plain(); return; }
    withReg(reg => {
      webShown = true;
      reg.showNotification('Recupero finito', {
        body, tag: TAG, renotify: true, silent: false, requireInteraction: false,
        icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { done: true },
        vibrate: s.haptics ? [200, 100, 200, 100, 350] : undefined
      }).catch(plain);
    }, plain);
  }
  function webClose() {
    if (!webShown || !('serviceWorker' in navigator) || !navigator.serviceWorker.getRegistration) return;
    webShown = false;
    withReg(reg => reg.getNotifications({ tag: TAG }).then(ns => ns.forEach(n => n.close())).catch(() => { }));
  }
  function onSwMessage(e) {
    const d = e && e.data; if (!d || d.type !== 'gf-rest') return;
    if (d.action === 'sub') adjust(-15);
    else if (d.action === 'add') adjust(15);
    else if (d.action === 'skip') RestTimer.stop();
    else if (d.action === 'open' && window.App && !/^#\/workout/.test(location.hash)) App.navigate('workout');
  }

  function persist() {
    try { if (st) localStorage.setItem(KEY, JSON.stringify(st)); else localStorage.removeItem(KEY); } catch (e) { }
  }

  function buildDom() {
    if (root) return;
    root = el('div', 'rt-root');
    // --- pillola
    pill = el('div', 'rt-pill glass-strong');
    pill.setAttribute('role', 'timer');
    const main = el('button', 'rt-main');
    main.type = 'button'; main.setAttribute('aria-label', 'Apri timer di recupero');
    main.innerHTML = `<span class="rt-ring-wrap">${ring(R_S, C_S, 'rt-ring', 4, 'rt-g-s')}<span class="rt-ring-ic">${window.App && App.icon ? App.icon('timer', 16) : ''}</span></span><span class="rt-txt"><span class="rt-time num"></span><span class="rt-label"></span></span>`;
    main.addEventListener('click', () => setExpanded(true));
    const mk = (cls, text, label, fn) => { const b = el('button', 'rt-btn ' + cls, text); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('click', e => { e.stopPropagation(); fn(); }); return b; };
    const actions = el('div', 'rt-actions');
    const skipS = mk('rt-skip', 'Salta', 'Salta il recupero', () => RestTimer.stop());
    actions.append(mk('rt-round', '−15', 'Togli 15 secondi', () => adjust(-15)), mk('rt-round', '+15', 'Aggiungi 15 secondi', () => adjust(15)), skipS);
    pill.append(main, actions);
    // --- vista grande
    full = el('div', 'rt-full');
    full.setAttribute('role', 'dialog'); full.setAttribute('aria-label', 'Timer di recupero');
    const card = el('div', 'rt-card glass-strong');
    const close = el('button', 'icon-btn rt-close', window.App && App.icon ? '<span class="icon">' + App.icon('chevron-down', 20) + '</span>' : '✕'); close.type = 'button'; close.setAttribute('aria-label', 'Riduci');
    close.addEventListener('click', () => setExpanded(false));
    const big = el('div', 'rt-big');
    big.innerHTML = `${ring(R_B, C_B, 'rt-ring', 8, 'rt-g-b')}<div class="rt-big-txt"><div class="rt-big-time num"></div><div class="rt-big-sub num">Recupero</div></div>`;
    // intestazione come il widget del sito: "Recupero" in accento + esercizio; sotto l'anello i pulsanti e la riga "Dopo"
    const head = el('div', 'rt-head', '<span class="rt-eyebrow"><span class="rt-dot"></span><span class="rt-eb-t">Recupero</span></span>');
    const lab = el('div', 'rt-big-label');
    head.append(lab);
    const row = el('div', 'rt-big-actions');
    const skipB = mk('rt-skip', 'Salta', 'Salta il recupero', () => RestTimer.stop());
    row.append(mk('', '−15 s', 'Togli 15 secondi', () => adjust(-15)), skipB, mk('', '+15 s', 'Aggiungi 15 secondi', () => adjust(15)));
    const next = el('div', 'rt-next', '<span class="rt-next-k">Dopo</span><span class="rt-next-v"></span>');
    card.append(close, head, big, row, next);
    full.append(card);
    full.addEventListener('click', e => { if (e.target === full) setExpanded(false); });
    root.append(pill, full);
    document.body.append(root);
    els = {
      time: pill.querySelector('.rt-time'), label: pill.querySelector('.rt-label'), fg: pill.querySelector('.rt-ring-fg'),
      bTime: big.querySelector('.rt-big-time'), bSub: big.querySelector('.rt-big-sub'), bFg: big.querySelector('.rt-ring-fg'), bLabel: lab,
      nextV: next.querySelector('.rt-next-v'), eb: head.querySelector('.rt-eb-t'), skips: [skipS, skipB]
    };
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && expanded) setExpanded(false); });
    document.addEventListener('visibilitychange', () => {
      if (st) { tick(); syncRings(); }
      if (gn()) { if (!document.hidden) reconcile(); return; }
      if (document.hidden) webNotify(); else webClose();
    });
    document.addEventListener('resume', reconcile);   // evento di Capacitor al ritorno in primo piano
    const g = gn();
    if (g && g.addListener) {
      try {
        Promise.resolve(g.addListener('restAction', onNativeAction)).catch(() => { });
        Promise.resolve(g.addListener('restDone', onNativeDone)).catch(() => { });
      } catch (e) { }
    } else if ('serviceWorker' in navigator) {
      try { navigator.serviceWorker.addEventListener('message', onSwMessage); if (navigator.serviceWorker.startMessages) navigator.serviceWorker.startMessages(); } catch (e) { }
    }
  }

  /** testi: pillola = etichetta intera ("Panca piana" / "Poi: Military press"); vista grande = esercizio + riga "Dopo" */
  function setLabels() {
    if (!st) return;
    const m = meta(st.label);
    els.label.textContent = st.label;
    els.bLabel.textContent = m.label || 'Cambio esercizio';
    els.nextV.textContent = m.next.replace(/^Poi: /, '');
  }

  function setExpanded(v) {
    expanded = !!v && !!st;
    root.classList.toggle('expanded', expanded);
    if (st) syncRings();   // l'anello grande si anima solo mentre il pannello è aperto
  }

  function show() {
    clearTimeout(hide.t);
    root.classList.add('on');
    document.body.classList.add('rt-on');
  }
  function hide() {
    over = false; expanded = false;
    if (!root) return;
    root.classList.remove('on', 'expanded');
    // l'arancio del recupero extra resta finché la pillola e il pannello non hanno finito di sparire
    clearTimeout(hide.t); hide.t = setTimeout(() => { if (root && !root.classList.contains('on')) setOver(false); }, 400);
    document.body.classList.remove('rt-on');
  }
  /** aspetto "recupero extra": colore, testi, −15 nascosto (vedi .rt-root.over in workout.css) */
  function setOver(v) {
    root.classList.toggle('over', v);
    els.eb.textContent = v ? 'Recupero extra' : 'Recupero';
    els.skips.forEach(b => { b.textContent = v ? 'Chiudi' : 'Salta'; b.setAttribute('aria-label', v ? 'Chiudi il recupero' : 'Salta il recupero'); });
  }

  // Anelli che si svuotano: UNA animazione lineare (Web Animations) dal valore attuale fino a vuoto, niente JS a ogni
  // fotogramma. Si risincronizza solo quando serve (avvio, ±15 s, ritorno in primo piano, apertura del pannello).
  // L'anello grande si anima solo col pannello aperto. glideMs: l'anello scivola al nuovo valore invece di saltare.
  const anims = { s: null, b: null };
  function syncRings(glideMs) {
    const ms = st ? st.end - Date.now() : 0;
    [['s', els.fg, C_S, true], ['b', els.bFg, C_B, expanded]].forEach(([k, e, C, on]) => {
      if (!e) return;
      let cur = NaN;
      if (anims[k]) {
        if (glideMs) { try { cur = parseFloat(getComputedStyle(e).strokeDashoffset); } catch (er) { } }
        anims[k].cancel(); anims[k] = null;
      }
      if (!st || !on) return;
      if (ms <= 0) { e.style.strokeDashoffset = '0'; return; }   // recupero extra: anello pieno, fermo (colore in css)
      const tot = st.total * 1000, from = C * (1 - Math.max(0, Math.min(1, ms / tot)));
      if (!e.animate) { e.style.strokeDashoffset = from.toFixed(2); return; }
      // anellino della pillola (5.3.1): a scatti di ~1/4 s invece che a ogni fotogramma. stroke-dashoffset non va sul
      // compositor: animato in continuo ridisegnava la pillola di VETRO 60 volte al secondo per tutto il recupero (Android).
      // L'anello grande (solo a pannello aperto) resta continuo.
      const stepsFor = d => k === 's' ? `steps(${Math.max(1, Math.round(d / 250))}, end)` : 'linear';
      let kf = [{ strokeDashoffset: from, easing: stepsFor(ms) }, { strokeDashoffset: C }];
      if (glideMs && !isNaN(cur) && ms > glideMs * 1.5) {
        const mid = C * (1 - Math.max(0, (ms - glideMs) / tot));
        kf = [{ strokeDashoffset: cur, offset: 0, easing: 'cubic-bezier(.16,1,.3,1)' }, { strokeDashoffset: mid, offset: glideMs / ms, easing: stepsFor(ms - glideMs) }, { strokeDashoffset: C, offset: 1 }];
      }
      try { anims[k] = e.animate(kf, { duration: ms, easing: 'linear', fill: 'forwards' }); } catch (er) { e.style.strokeDashoffset = from.toFixed(2); }
    });
  }
  function clearRings(full) {
    ['s', 'b'].forEach(k => { if (anims[k]) { anims[k].cancel(); anims[k] = null; } });
    if (full) { if (els.fg) els.fg.style.strokeDashoffset = '0'; if (els.bFg) els.bFg.style.strokeDashoffset = '0'; }
  }

  function paint(ms) {
    const ot = ms <= 0, o = ot ? Math.floor(-ms / 1000) : 0;
    const sec = ot ? -2 - o : Math.ceil(ms / 1000);    // chiave: negativa nel recupero extra
    if (sec === lastSec) return;
    lastSec = sec;
    // recupero extra: "Via!" per i primi 2 s, poi quanto stai recuperando in più (+0:12)
    const t = ot ? (o < 2 ? 'Via!' : '+' + mmss(o)) : mmss(sec);
    els.time.textContent = t; els.bTime.textContent = t;
    if (st) els.bSub.textContent = ot ? 'Previsto ' + mmss(st.total) : 'di ' + mmss(st.total);
    // il numero grande "scorre" a ogni secondo mentre la vista espansa è aperta
    if (expanded && els.bTime.animate && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      try { els.bTime.animate([{ transform: 'translateY(-10px)', opacity: .35 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.22,.9,.28,1)' }); } catch (e) { }
    }
    pill.setAttribute('aria-label', ot ? 'Recupero extra: +' + mmss(o) : 'Recupero: ' + t);
  }

  function tick() {
    if (!st) return;
    const ms = st.end - Date.now();
    if (ms <= 0) {
      if (-ms > OVER_MAX) { RestTimer.stop(); return; }
      if (!over) enterOver();
    } else if (over) { over = false; setOver(false); lastSec = -1; syncRings(); }
    paint(ms);
  }

  function startTick() { stopTick(); tickId = setInterval(tick, 250); syncRings(); }
  function stopTick() { if (tickId) { clearInterval(tickId); tickId = null; } clearRings(false); }

  function adjust(sec) {
    if (!st) return;
    const now = Date.now();
    if (st.end <= now) {
      // recupero extra: −15 non c'è; +15 = altri 15 s da adesso (nuovo conto alla rovescia, con il suo avviso a 0)
      if (sec <= 0) return;
      st.end = now + sec * 1000; st.total = sec; st.alerted = false;
    } else {
      st.end += sec * 1000;
      if (st.end <= now) st.end = now;          // tolti più secondi di quelli che restavano: finisce adesso
      else st.total = Math.max(st.total, Math.ceil((st.end - now) / 1000));
    }
    persist(); lastSec = -1; tick(); syncRings(450);
    nativeStart();   // app nativa: con la fine già passata il plugin vibra e passa da solo al recupero extra
    if (document.hidden) webNotify();
    if (window.App && App.haptic) App.haptic(8);
  }

  /** fine del conto alla rovescia: si passa al recupero extra. L'avviso (suono, vibrazione, notifica) UNA volta sola. */
  function enterOver() {
    over = true; lastSec = -1;
    setOver(true);
    syncRings();
    if (st.alerted) return;
    st.alerted = true; persist();
    const s = settings(), g = gn();
    if (g) {
      // app nativa: vibrazione e notifica le fa il plugin (sveglia di sistema), qui solo il suono ad app aperta
      if (s.sound && !document.hidden) RestTimer.beep();
    } else {
      if (s.sound) RestTimer.beep();
      if (s.haptics && navigator.vibrate) { try { navigator.vibrate([200, 100, 200, 100, 350]); } catch (e) { } }
      webDone(meta(st.label).next);
    }
  }

  // ferma solo l'interfaccia (senza avvisare il plugin)
  function stopLocal() {
    stopTick(); st = null; persist(); hide();
    webClose();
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
      const now = Date.now();
      // recupero extra salvato: si riprende solo con un allenamento in corso e se non è scaduto
      if (saved && saved.end && saved.total && (saved.end > now || (saved.end + OVER_MAX > now && hasWorkout()))) {
        st = { end: saved.end, total: saved.total, label: saved.label || '', alerted: !!saved.alerted || saved.end <= now };
        setLabels();
        els.bSub.textContent = 'Recupero'; lastSec = -1;
        show(); tick(); startTick();
      } else if (saved) { st = null; persist(); }
      reconcile();   // app nativa: i pulsanti della notifica possono aver cambiato il recupero ad app chiusa
    },
    start(sec, opts) {
      buildDom();
      sec = Math.max(1, Math.round(Number(sec) || 0)); opts = opts || {};
      lastSec = -1;
      st = { end: Date.now() + sec * 1000, total: sec, label: opts.label || '', alerted: false };
      persist();
      setLabels();
      els.bSub.textContent = 'Recupero';
      ctx();   // sblocca l'audio durante il gesto utente
      try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { }
      show(); tick(); startTick();
      nativeStart();
      if (document.hidden) webNotify();
    },
    stop() {
      stopLocal();
      nativeStop();
    },
    active() { return !!st; },
    remaining() { return st ? Math.max(0, Math.ceil((st.end - Date.now()) / 1000)) : 0; },
    /** secondi di recupero extra (0 se il conto alla rovescia non è finito o non c'è recupero) */
    overtime() { return st && st.end <= Date.now() ? Math.floor((Date.now() - st.end) / 1000) : 0; },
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
