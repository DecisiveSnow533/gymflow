/* GymFlow — controllo aggiornamenti + pop-up "Aggiorna ora / Più tardi" (v5.0 "Liquid": foglio di vetro con marchio,
   versione, novità a cascata e un solo pulsante primario; prefisso upd-).
   - App Android: confronta App.VERSION con l'ultima release su GitHub; "Aggiorna ora" apre il download (APK se allegato, altrimenti la pagina della release).
   - Sito / PWA (iPhone, browser): confronta App.VERSION con version.json del sito; "Aggiorna ora" svuota la cache offline e ricarica
     (i dati dell'utente, salvati nel telefono, non vengono toccati).
   Compare al massimo una volta per apertura dell'app; "Più tardi" = alla prossima apertura. */
(function () {
  const REPO = 'DecisiveSnow533/gymflow';
  const API = 'https://api.github.com/repos/' + REPO + '/releases/latest';
  let snoozed = false, open = null;

  const isNative = () => !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
  const parts = v => String(v || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  function newer(a, b) {   // a > b ?
    const x = parts(a), y = parts(b);
    for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; }
    return false;
  }
  const withTimeout = (p, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); });

  /** Righe "- ..." delle note di rilascio (max 3), senza markdown */
  function highlights(body) {
    return String(body || '').split(/\r?\n/).map(l => l.trim()).filter(l => /^[-*]\s+/.test(l))
      .map(l => l.replace(/^[-*]\s+/, '').replace(/\*\*|__|`/g, '')).slice(0, 3);
  }

  // ---------- pop-up: foglio di vetro pulito (stile "Novità" di Apple) ----------
  const MARK = '<img class="gf-mark" src="icons/mark-glyph.png" alt="" draggable="false">';
  function showUpdate(o) {
    if (open) return open;
    const h = App.h, root = App.$('#overlay-root');
    const lines = (o.notes || []).slice(0, 4);
    const ico = n => (App.icon ? App.icon(n, 16) : '');
    const later = h('button', { class: 'btn ghost block upd-later', type: 'button', onClick: () => close(true) }, 'Più tardi');
    const go = h('button', {
      class: 'btn primary lg block upd-go', type: 'button', onClick: () => {
        go.disabled = true; go.classList.add('busy'); go.replaceChildren(h('span', { class: 'upd-spin', 'aria-hidden': 'true' }), h('span', {}, 'Aggiornamento…'));
        try { o.onUpdate && o.onUpdate(); } catch (e) { console.error(e); }
        setTimeout(() => close(false), 600);
      }
    }, h('span', { html: ico('download') }), h('span', {}, 'Aggiorna ora'));
    const card = h('div', { class: 'upd-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'upd-title', 'aria-describedby': 'upd-text' },
      h('div', { class: 'upd-handle', 'aria-hidden': 'true' }),
      h('div', { class: 'upd-hero' },
        h('div', { class: 'upd-logo', html: MARK }),
        h('div', { class: 'upd-eyebrow' }, 'Aggiornamento disponibile'),
        h('h2', { class: 'upd-title', id: 'upd-title' }, 'GymFlow ', h('span', { class: 'upd-ver num' }, o.version)),
        h('p', { class: 'upd-text', id: 'upd-text' }, 'Aggiorna ora o la prossima volta: i tuoi dati restano dove sono.')),
      lines.length ? h('div', { class: 'upd-notes' },
        h('div', { class: 'upd-notes-t' }, 'Novità'),
        h('ul', {}, lines.map((l, i) => h('li', { style: { '--i': i } }, h('span', { class: 'upd-li-ic', html: ico('check') }), h('span', {}, l))))) : null,
      h('div', { class: 'upd-actions' }, go, later));
    const backdrop = h('div', { class: 'upd-backdrop' }, card);
    let closed = false, fromBack = false;
    const release = App.pushBack ? App.pushBack(() => { fromBack = true; close(true); }) : () => { };
    const onKey = e => { if (e.key === 'Escape') close(true); };
    function close(snooze) {
      if (closed) return; closed = true;
      if (snooze) snoozed = true;
      if (!fromBack) release();
      document.removeEventListener('keydown', onKey);
      backdrop.classList.remove('open');
      setTimeout(() => backdrop.remove(), 450);
      open = null;
    }
    document.addEventListener('keydown', onKey);
    // tocco sul velo scuro = "Più tardi"; trascinando il foglio verso il basso (dalla maniglia o dalla testata) si chiude
    backdrop.addEventListener('click', e => { if (e.target === backdrop) close(true); });
    (function swipe() {
      let y0 = null, dy = 0, id = null;
      const grab = e => {
        if (closed || !e.target.closest('.upd-handle, .upd-hero') || card.scrollTop > 0) return;
        if (window.matchMedia && matchMedia('(min-width: 700px) and (min-height: 501px), (max-height: 500px)').matches) return;
        y0 = e.clientY; dy = 0; id = e.pointerId; card.classList.add('dragging');
        try { card.setPointerCapture(id); } catch (err) { }
      };
      const move = e => { if (y0 === null || e.pointerId !== id) return; dy = Math.max(0, e.clientY - y0); card.style.transform = 'translate3d(0,' + dy + 'px,0)'; };
      const end = e => {
        if (y0 === null || (e && e.pointerId !== id)) return;
        y0 = null; card.classList.remove('dragging'); card.style.transform = '';
        if (dy > 90) close(true);
      };
      card.addEventListener('pointerdown', grab);
      card.addEventListener('pointermove', move);
      card.addEventListener('pointerup', end);
      card.addEventListener('pointercancel', end);
    })();
    root.append(backdrop);
    requestAnimationFrame(() => requestAnimationFrame(() => backdrop.classList.add('open')));
    setTimeout(() => { try { go.focus({ preventScroll: true }); } catch (e) { } }, 450);
    open = { close };
    return open;
  }

  // ---------- Android: ultima release su GitHub ----------
  function handleRelease(rel, opts) {
    const tag = rel && rel.tag_name; if (!tag) return false;
    if (!newer(tag, App.VERSION)) { if (opts && opts.manual) App.toast('Sei aggiornato · versione ' + App.VERSION); return false; }
    if (!(opts && opts.manual) && snoozed) return false;
    const apk = (rel.assets || []).find(a => /\.apk$/i.test(a.name || ''));
    const url = apk ? apk.browser_download_url : rel.html_url;
    showUpdate({ version: tag.replace(/^v/i, ''), notes: highlights(rel.body), onUpdate: () => { try { window.open(url, '_system'); } catch (e) { location.href = url; } } });
    return true;
  }
  async function checkNative(opts) {
    try {
      const r = await withTimeout(fetch(API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' }), 8000);
      if (!r.ok) throw new Error('http ' + r.status);
      return handleRelease(await r.json(), opts);
    } catch (e) {
      if (opts && opts.manual) App.toast('Impossibile controllare gli aggiornamenti ora');
      return false;
    }
  }

  // ---------- sito / PWA: version.json ----------
  async function checkWeb(opts) {
    try {
      const r = await withTimeout(fetch('version.json?x=' + Date.now(), { cache: 'no-store' }), 8000);
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      if (!newer(j.version, App.VERSION)) { if (opts && opts.manual) App.toast('Sei aggiornato · versione ' + App.VERSION); return false; }
      if (!(opts && opts.manual) && snoozed) return false;
      showUpdate({
        version: String(j.version), notes: j.notes || [],
        onUpdate: async () => {
          // svuota la cache offline e il service worker, poi ricarica: i dati dell'utente (localStorage) restano
          try { if ('caches' in window) await Promise.all((await caches.keys()).map(k => caches.delete(k))); } catch (e) { }
          try { if ('serviceWorker' in navigator) await Promise.all((await navigator.serviceWorker.getRegistrations()).map(g => g.unregister())); } catch (e) { }
          // riscarica i file dalla rete saltando la cache del browser (GitHub Pages li tiene 10 minuti), così al ricaricamento arriva davvero la nuova versione
          try {
            const urls = ['./', 'index.html'].concat([...document.querySelectorAll('script[src], link[rel="stylesheet"][href]')].map(el => el.getAttribute('src') || el.getAttribute('href')));
            await withTimeout(Promise.all(urls.map(u => fetch(u, { cache: 'reload' }).catch(() => { }))), 10000);
          } catch (e) { }
          location.reload();
        }
      });
      return true;
    } catch (e) {
      if (opts && opts.manual) App.toast('Impossibile controllare gli aggiornamenti ora');
      return false;
    }
  }

  /** App.checkUpdate({manual}) → Promise<boolean> (true se ha mostrato il pop-up) */
  function checkUpdate(opts) {
    opts = opts || {};
    if (!opts.manual && navigator.onLine === false) return Promise.resolve(false);
    return isNative() ? checkNative(opts) : checkWeb(opts);
  }

  App.checkUpdate = checkUpdate;
  App.showUpdate = showUpdate;
  checkUpdate.handleRelease = handleRelease;   // per le prove
  checkUpdate.newer = newer;

  // controllo automatico: all'avvio (dopo l'animazione) e quando l'app torna in primo piano dopo un po',
  // senza disturbare la guida o un allenamento in corso.
  // Nota: l'app Android è servita da https://localhost, quindi "localhost" conta come sviluppo solo sul web.
  let lastAuto = 0, hiddenAt = 0;
  function autoCheck() {
    try {
      const s = Store.state;
      if (!s.settings.onboarded || s.active || App.current === 'welcome' || App.current === 'workout') return;
      if (!isNative() && ['localhost', '127.0.0.1'].includes(location.hostname) && !/[?&]update/.test(location.search)) return;   // sito in sviluppo: no
      lastAuto = Date.now();
      checkUpdate({ manual: false });
    } catch (e) { }
  }
  setTimeout(autoCheck, 3200);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    // di nuovo visibile: ricontrolla se l'app è rimasta in background almeno 10 minuti e l'ultimo controllo ha più di 3 ore
    if (hiddenAt && Date.now() - hiddenAt > 10 * 60e3 && Date.now() - lastAuto > 3 * 3600e3) {
      snoozed = false;
      setTimeout(autoCheck, 1200);
    }
  });
})();
