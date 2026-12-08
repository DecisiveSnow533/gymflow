/* GymFlow — vista "Profilo" v5.0 "Liquid" (prefisso set-).
   Ispirazione: Account e Impostazioni di iOS 26.
   - Titolo grande "Profilo" (la #topbar lo riprende scorrendo).
   - Scheda identità: avatar tondo col gradiente del marchio e l'iniziale, nome modificabile, "In GymFlow da…",
     tre numeri (allenamenti, record, ore) che salgono con App.countUp.
   - Liste raggruppate: Aspetto (mini-telefoni del tema, pallini dei colori, Personalizza) · Allenamento · Dati · Info.
   - Aggiornamenti mirati (array di sync): nessun re-render completo, lo scroll resta dov'è e il cambio tema è fluido.
   - v5.1: "Notifiche" è un interruttore (settings.notify): accendendo chiede il permesso se serve; se il telefono le blocca
     avvisa e torna spento. */
(function () {
  const { h, icon } = App;
  const S = () => Store.state.settings;

  const SWATCHES = ['#1D4ED8', '#1C1C1E', '#0A84FF', '#5E5CE6', '#BF5AF2', '#FF375F', '#FF453A', '#FF9F0A', '#FFD60A', '#30D158', '#64D2FF'];
  const GRAPHITE = '#1C1C1E';
  const RADII = [['sm', 'Netto'], ['md', 'Medio'], ['lg', 'Ampio'], ['xl', 'Extra']];
  const FONTS = [['system', 'Geist'], ['rounded', 'Tondo'], ['serif', 'Serif'], ['mono', 'Mono']];
  const THEMES = [['light', 'Chiaro'], ['dark', 'Scuro'], ['auto', 'Auto']];
  const REST_OPTS = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300];
  // marchio: manubrio bianco (sta su un quadrato col gradiente, vedi .set-mark)
  const MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="currentColor"><rect x="10" y="22" width="7" height="20" rx="3.5"/><rect x="18.5" y="17" width="7" height="30" rx="3.5"/><rect x="38.5" y="17" width="7" height="30" rx="3.5"/><rect x="47" y="22" width="7" height="20" rx="3.5"/><rect x="25" y="29.5" width="14" height="5" rx="2.5"/></g></svg>';

  const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
  function set(patch) { Object.assign(S(), patch); Store.save('change'); }
  const chev = () => h('span', { class: 'li-chev', html: icon('chevron-right', 18) });

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  /** numero che sale (App.countUp) solo quando cambia davvero */
  function setNum(el, v) {
    if (el._v === v) return;
    const from = el._v || 0; el._v = v;
    if (App.countUp) App.countUp(el, v, { from, dur: 1000 }); else el.textContent = String(v);
  }

  function render(root) {
    const syncs = [];
    const sync = () => syncs.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    const press = (el, on) => { el.classList.toggle('active', on); el.setAttribute('aria-pressed', on ? 'true' : 'false'); };

    // ---------- helper UI ----------
    function segmented(options, get, pick, cls) {
      const el = h('div', { class: 'segmented ' + (cls || ''), role: 'group' });
      const btns = options.map(([val, label]) => {
        const b = h('button', { type: 'button', 'aria-pressed': 'false', onClick: () => { App.haptic(8); pick(val); } }, label);
        el.append(b); return [val, b];
      });
      syncs.push(() => btns.forEach(([val, b]) => press(b, get() === val)));
      return el;
    }
    function toggle(key, label, onChange) {
      const input = h('input', { type: 'checkbox', 'aria-label': label });
      input.addEventListener('change', () => { set({ [key]: input.checked }); if (onChange) onChange(input.checked); });
      syncs.push(() => { input.checked = !!S()[key]; });
      return { input, el: h('label', { class: 'switch' }, input, h('span')) };
    }
    /** Riga di lista iOS: icona in cerchio tenue, titolo (+ sottotitolo), elemento a destra. */
    function row(opts) {
      const main = h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, opts.title), opts.sub ? h('div', { class: 'li-sub' }, opts.sub) : null);
      const trailing = opts.trailing ? h('div', { class: 'li-trailing' }, opts.trailing) : null;
      const el = h('div', {
        class: 'list-item' + (opts.tap ? ' tap' : '') + (opts.cls ? ' ' + opts.cls : ''),
        role: opts.tap ? 'button' : null, tabindex: opts.tap ? '0' : null, onClick: opts.onClick
      }, opts.icon ? h('div', { class: 'li-icon' + (opts.danger ? ' danger' : ''), html: icon(opts.icon, 18) }) : null, main, trailing);
      if (opts.tap) el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
      return el;
    }
    /** riga con interruttore: tutta la riga lo commuta */
    const switchRow = (ico, title, sw, sub) => row({ icon: ico, title, sub, trailing: sw.el, cls: 'set-switch-row', onClick: e => { if (!e.target.closest('.switch')) sw.input.click(); } });
    const group = (title, cls, ...kids) => h('section', { class: 'set-group' + (cls ? ' ' + cls : '') }, h('h2', { class: 'set-sec' }, title), ...kids);
    const label = t => h('div', { class: 'set-label' }, t);
    /** Blocco richiudibile: head (bottone) + body con UN solo figlio (wrapper), come richiesto da .collapsible */
    function collapsible(headEl, contentEl) {
      const wrap = h('div', { class: 'collapsible set-collapse' });
      headEl.setAttribute('aria-expanded', 'false');
      headEl.addEventListener('click', () => {
        const open = !wrap.classList.contains('open');
        wrap.classList.toggle('open', open); headEl.setAttribute('aria-expanded', open ? 'true' : 'false'); App.haptic(6);
      });
      wrap.append(headEl, h('div', { class: 'collapsible-body' }, h('div', { class: 'set-collapse-in' }, contentEl)));
      return wrap;
    }

    // ---------- Scheda identità ----------
    const avatar = h('button', { type: 'button', class: 'set-avatar', 'aria-label': 'Modifica il nome' });
    const nameInput = h('input', { class: 'set-name', type: 'text', placeholder: 'Il tuo nome', maxlength: '30', autocomplete: 'given-name', enterkeyhint: 'done', 'aria-label': 'Il tuo nome' });
    let nameTimer;
    const saveName = () => { clearTimeout(nameTimer); const v = nameInput.value.trim(); if (v !== (S().name || '')) set({ name: v }); };
    const editName = () => { nameInput.focus(); nameInput.select(); };
    nameInput.addEventListener('input', () => { clearTimeout(nameTimer); nameTimer = setTimeout(saveName, 450); avatarFor(nameInput.value); });
    nameInput.addEventListener('change', saveName);
    nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') nameInput.blur(); });
    avatar.addEventListener('click', editName);
    let lastIni = null;
    function avatarFor(name) {
      const i = initials(name);
      if (i === lastIni) return; lastIni = i;
      avatar.replaceChildren(i ? h('span', { class: 'set-avatar-t' }, i) : h('span', { class: 'set-avatar-t', html: icon('user', 30) }));
    }
    const since = h('div', { class: 'set-since' });
    const stat = lbl => { const v = h('div', { class: 'set-stat-val num' }, '0'); return { v, el: h('div', { class: 'set-stat' }, v, h('div', { class: 'set-stat-lbl' }, lbl)) }; };
    const stW = stat('Allenamenti'), stR = stat('Record'), stH = stat('Ore');
    const stats = h('div', { class: 'set-stats' }, stW.el, stR.el, stH.el);
    syncs.push(() => {
      if (document.activeElement !== nameInput) nameInput.value = S().name || '';
      avatarFor(document.activeElement === nameInput ? nameInput.value : S().name);
      const ss = Store.state.sessions || [];
      stats.classList.toggle('hidden', !ss.length);
      if (!ss.length) { since.textContent = 'Pronto per il primo allenamento'; return; }
      const first = ss.reduce((m, x) => (x.date < m ? x.date : m), ss[0].date);
      since.textContent = 'In GymFlow da ' + new Date(first).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
      setNum(stW.v, ss.length);
      setNum(stR.v, ss.reduce((n, x) => n + ((x.prs && x.prs.length) || 0), 0));
      setNum(stH.v, Math.round(ss.reduce((n, x) => n + (x.durationSec || 0), 0) / 3600));
    });
    const identity = h('div', { class: 'card set-id' },
      h('div', { class: 'set-id-top' },
        avatar,
        h('div', { class: 'set-id-main' },
          h('div', { class: 'set-name-row' }, nameInput,
            h('button', { type: 'button', class: 'set-name-edit', 'aria-label': 'Modifica il nome', html: icon('edit', 16), onClick: editName })),
          since)),
      stats);

    // ---------- Aspetto: tema come mini-telefoni ----------
    const phone = mode => h('span', { class: 'set-phone ' + mode },
      h('span', { class: 'sp-island' }),
      h('span', { class: 'sp-title' }),
      h('span', { class: 'sp-spot' }),
      h('span', { class: 'sp-list' }, h('span', { class: 'sp-row' }, h('i'), h('b')), h('span', { class: 'sp-row' }, h('i'), h('b'))),
      h('span', { class: 'sp-tab' }, h('i')));
    const themeBtns = THEMES.map(([val, lbl]) => {
      const prev = h('span', { class: 'set-theme-prev ' + val, 'aria-hidden': 'true' }, val === 'auto' ? [phone('light'), phone('dark')] : phone(val));
      const b = h('button', { type: 'button', class: 'set-theme', 'aria-pressed': 'false', 'aria-label': 'Tema ' + lbl, onClick: () => { App.haptic(8); if ((S().theme || 'light') !== val) set({ theme: val }); } },
        prev, h('span', { class: 'set-theme-l' }, lbl), h('span', { class: 'set-radio', html: icon('check', 14) }));
      return [val, b];
    });
    syncs.push(() => { const t = S().theme || 'light'; themeBtns.forEach(([val, b]) => press(b, t === val)); });

    // ---------- Aspetto: colore (preset di Theme.PRESETS come pallini col loro gradiente) ----------
    const presetName = h('span', { class: 'set-head-val' }, '');
    const presetBtns = ((window.Theme && Theme.PRESETS) || []).map(p => {
      const b = h('button', {
        type: 'button', class: 'set-dot' + (same(p.accent, GRAPHITE) ? ' is-graphite' : ''), 'aria-label': 'Colore ' + p.name, title: p.name, 'aria-pressed': 'false',
        onClick: () => {
          App.haptic(10);
          const patch = { accent: p.accent };
          ['theme', 'radius', 'font', 'glass'].forEach(k => { if (p[k] !== undefined) patch[k] = p[k]; });
          set(patch);
        }
      });
      b.style.setProperty('--c', p.accent);
      b.style.setProperty('--c2', p.accent2 || p.accent);
      return [p, b];
    });
    syncs.push(() => {
      const s = S(); let found = false;
      presetBtns.forEach(([p, b]) => {
        const on = !found && same(p.accent, s.accent) && ['theme', 'radius', 'font', 'glass'].every(k => p[k] === undefined || p[k] === s[k]);
        if (on) { found = true; presetName.textContent = p.name; }
        press(b, on);
      });
      if (!found) presetName.textContent = 'Personalizzato';
    });

    // ---------- Aspetto: Personalizza (accento libero, forma, carattere, vetro) ----------
    const swBtns = SWATCHES.map(c => {
      const b = h('button', { type: 'button', class: 'set-dot sm' + (c === GRAPHITE ? ' is-graphite' : ''), 'aria-label': 'Colore ' + c, onClick: () => { App.haptic(8); set({ accent: c }); } });
      b.style.setProperty('--c', c); b.style.setProperty('--c2', c);
      return [c, b];
    });
    // colore libero: anteprima dal vivo ma salvata al massimo ogni 160ms (ogni salvataggio fa una dissolvenza del tema)
    const colorInput = h('input', { type: 'color', 'aria-label': 'Colore personalizzato' });
    let colorT = 0, colorLast = 0;
    const saveColor = () => { colorT = 0; colorLast = Date.now(); const v = colorInput.value.toUpperCase(); if (!same(v, S().accent)) set({ accent: v }); };
    colorInput.addEventListener('input', () => { if (colorT) return; colorT = setTimeout(saveColor, Math.max(0, 160 - (Date.now() - colorLast))); });
    colorInput.addEventListener('change', () => { clearTimeout(colorT); saveColor(); });
    const custom = h('label', { class: 'set-dot sm set-custom', title: 'Colore personalizzato' }, colorInput);
    syncs.push(() => {
      const a = S().accent; let known = false;
      swBtns.forEach(([c, b]) => { const on = same(c, a); if (on) known = true; b.classList.toggle('active', on); });
      custom.classList.toggle('active', !known);
      custom.style.setProperty('--c', known ? 'var(--fg-3)' : a);
      custom.style.setProperty('--c2', known ? 'var(--fg-3)' : a);
      if (document.activeElement !== colorInput && /^#[0-9a-f]{6}$/i.test(a || '')) colorInput.value = a.toLowerCase();
    });
    /** riquadri con anteprima (forma: un angolo; carattere: "Aa" nel suo font) */
    function tiles(options, get, pick, prevFor, aria) {
      const el = h('div', { class: 'set-tiles', role: 'group', 'aria-label': aria });
      const btns = options.map(([val, lbl]) => {
        const b = h('button', { type: 'button', class: 'set-tile', 'aria-pressed': 'false', onClick: () => { App.haptic(8); if (get() !== val) pick(val); } },
          prevFor(val), h('span', { class: 'set-tile-l' }, lbl));
        el.append(b); return [val, b];
      });
      syncs.push(() => btns.forEach(([val, b]) => press(b, get() === val)));
      return el;
    }
    const radiusTiles = tiles(RADII, () => S().radius || 'xl', v => set({ radius: v }), v => h('span', { class: 'set-shape r-' + v, 'aria-hidden': 'true' }), 'Forma');
    const fontTiles = tiles(FONTS, () => S().font || 'system', v => set({ font: v }), v => h('span', { class: 'set-aa f-' + v, 'aria-hidden': 'true' }, 'Aa'), 'Carattere');
    const glass = toggle('glass', 'Effetto vetro');
    const glassRow = h('div', { class: 'set-glass-row', onClick: e => { if (!e.target.closest('.switch')) glass.input.click(); } },
      h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Effetto vetro'), h('div', { class: 'li-sub' }, 'Barre e fogli trasparenti')), glass.el);
    const customBody = h('div', { class: 'set-custom-body' },
      label('Altri colori'), h('div', { class: 'set-swatches' }, swBtns.map(x => x[1]), custom),
      label('Forma'), radiusTiles,
      label('Carattere'), fontTiles,
      glassRow);
    const customHead = h('button', { type: 'button', class: 'list-item collapsible-head set-custom-head' },
      h('div', { class: 'li-icon', html: icon('sliders', 18) }),
      h('div', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Personalizza'), h('span', { class: 'li-sub' }, 'Colore libero, forma, carattere, vetro')));

    const appearance = h('div', { class: 'list set-look' },
      h('div', { class: 'set-block' },
        h('div', { class: 'set-themes' }, themeBtns.map(x => x[1]))),
      h('div', { class: 'set-block' },
        h('div', { class: 'set-head' }, h('div', { class: 'li-title' }, 'Colore'), presetName),
        h('div', { class: 'set-dots' }, presetBtns.map(x => x[1]))),
      collapsible(customHead, customBody));

    // ---------- Allenamento: unità, recupero (tra serie / tra esercizi), vibrazione, suono, notifiche ----------
    const unitSeg = segmented([['kg', 'kg'], ['lb', 'lb']], () => Store.unit(), v => set({ unit: v }), 'set-seg-unit');
    const haptics = toggle('haptics', 'Vibrazione', on => { if (on) App.haptic(20); });   // App.haptic: nativa su Android, niente avvisi senza tocco
    const sound = toggle('sound', 'Suoni', on => { if (on && window.RestTimer && RestTimer.beep) { try { RestTimer.beep(); } catch (e) { } } });

    // recupero: restDefault (tra le serie) e restExercise (tra gli esercizi); 0 = nessun timer
    const restTxt = v => (v > 0 ? App.fmt.time(v) : 'Nessuno');
    const restVal = key => { const v = parseInt(S()[key], 10); return Number.isFinite(v) && v >= 0 ? v : (key === 'restExercise' ? 120 : 90); };
    function restPicker(key, title, desc) {
      const cur = restVal(key);
      const opts = REST_OPTS.includes(cur) ? REST_OPTS : [...REST_OPTS, cur].sort((a, b) => a - b);
      let sh;
      const grid = h('div', { class: 'set-rest-opts stagger', role: 'radiogroup', 'aria-label': title },
        opts.map((v, i) => h('button', {
          type: 'button', role: 'radio', class: 'set-rest-opt num' + (v === cur ? ' active' : ''), 'aria-checked': v === cur ? 'true' : 'false', style: { '--i': i },
          onClick: () => { App.haptic(8); if (v !== restVal(key)) set({ [key]: v }); sh.close(); }
        }, restTxt(v))));
      sh = App.sheet({ title, body: h('div', { class: 'set-rest-sheet' }, h('p', { class: 'set-rest-desc' }, desc), grid) });
    }
    function restRow(ico, key, title, desc) {
      const val = h('span', { class: 'num' }, '');
      const el = row({ icon: ico, title, tap: true, trailing: [val, chev()], onClick: () => restPicker(key, title, desc) });
      syncs.push(() => { val.textContent = restTxt(restVal(key)); });
      return el;
    }

    // notifiche (v5.1): interruttore. Acceso = settings.notify !== false E permesso concesso (o API assente: avvisi in app).
    // Accendendo: permesso 'default' → lo si chiede; 'denied' → avviso e l'interruttore torna spento.
    const isNativeApp = () => !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
    const notifPerm = () => ('Notification' in window) ? Notification.permission : 'unsupported';
    const notifInput = h('input', { type: 'checkbox', 'aria-label': 'Notifiche' });
    const notifSw = { input: notifInput, el: h('label', { class: 'switch' }, notifInput, h('span')) };
    const notifRow = switchRow('bell', 'Notifiche', notifSw, ' ');
    const notifIco = notifRow.querySelector('.li-icon'), notifSub = notifRow.querySelector('.li-sub');
    const notifHint = h('p', { class: 'hint set-note hidden' });
    let notifBusy = false, lastBell = '';
    function renderNotif() {
      const perm = notifPerm(), want = S().notify !== false;
      const on = want && (perm === 'granted' || perm === 'unsupported');
      notifInput.checked = on;
      notifSub.textContent = perm === 'denied' ? 'Bloccate dal telefono'
        : on ? (perm === 'unsupported' ? 'Promemoria con l’app aperta' : 'Promemoria degli allenamenti')
        : 'Spente';
      const bell = on ? 'bell' : 'bell-off';
      if (bell !== lastBell) { lastBell = bell; notifIco.innerHTML = icon(bell, 18); }
      notifHint.textContent = isNativeApp() ? 'Per riceverle consenti le notifiche di GymFlow dalle impostazioni del telefono.'
        : 'Per riceverle consenti le notifiche di questo sito dalle impostazioni del browser.';
      notifHint.classList.toggle('hidden', perm !== 'denied');
    }
    const blocked = () => App.toast('Notifiche bloccate: sbloccale dalle impostazioni del telefono', { kind: 'error', ms: 3600 });
    notifInput.addEventListener('change', async () => {
      if (notifBusy) { renderNotif(); return; }
      if (!notifInput.checked) { App.haptic(8); set({ notify: false }); renderNotif(); return; }
      const perm = notifPerm();
      if (perm === 'granted' || perm === 'unsupported') {
        App.haptic(10); set({ notify: true }); renderNotif();
        if (perm === 'granted') App.toast('Promemoria attivati', { kind: 'success' });
        return;
      }
      if (perm === 'denied') { notifInput.checked = false; renderNotif(); blocked(); return; }
      // 'default': si chiede il permesso (l'interruttore resta acceso mentre il sistema chiede)
      notifBusy = true;
      let p = 'default';
      try {
        p = await new Promise(res => {
          let done = false; const fin = v => { if (!done) { done = true; res(v || Notification.permission); } };
          const r = Notification.requestPermission(fin);
          if (r && typeof r.then === 'function') r.then(fin, () => fin(Notification.permission));
        });
      } catch (e) { p = notifPerm(); }
      notifBusy = false;
      if (p === 'granted') { set({ notify: true }); App.toast('Promemoria attivati', { kind: 'success' }); }
      else if (p === 'denied') blocked();
      else App.toast('Notifiche non consentite');
      renderNotif();
    });
    renderNotif();
    // il permesso può cambiare fuori dall'app (impostazioni del telefono/browser): si riallinea al ritorno
    const onVis = () => { if (!document.hidden && !notifBusy) renderNotif(); };
    document.addEventListener('visibilitychange', onVis);
    let permStatus = null;
    try {
      if (navigator.permissions && navigator.permissions.query && !isNativeApp()) {
        navigator.permissions.query({ name: 'notifications' }).then(st => { permStatus = st; st.onchange = () => { if (!notifBusy) renderNotif(); }; }).catch(() => { });
      }
    } catch (e) { }
    syncs.push(() => { if (!notifBusy) renderNotif(); });

    const training = h('div', { class: 'list' },
      row({ icon: 'scale', title: 'Unità di peso', trailing: unitSeg }),
      restRow('timer', 'restDefault', 'Recupero tra le serie', 'Pausa dopo ogni serie dello stesso esercizio.'),
      restRow('repeat', 'restExercise', 'Recupero tra gli esercizi', 'Pausa dopo l’ultima serie, prima dell’esercizio successivo.'),
      switchRow('vibrate', 'Vibrazione', haptics),
      switchRow('volume', 'Suono a fine recupero', sound),
      notifRow);
    const restNote = h('p', { class: 'set-note' }, 'Il timer di recupero parte da solo quando completi una serie.');

    // ---------- Dati ----------
    const fileInput = h('input', { type: 'file', accept: 'application/json,.json', class: 'hidden' });
    fileInput.addEventListener('change', () => {
      const f = fileInput.files && fileInput.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = async () => {
        let ok;
        try { const o = JSON.parse(rd.result); ok = o && Array.isArray(o.sessions); } catch (e) { ok = false; }
        if (!ok) { App.toast('File di backup non valido', { kind: 'error' }); return; }
        const yes = await App.confirm({ title: 'Importare il backup?', message: 'I dati attuali verranno sostituiti con quelli del file "' + f.name + '".', confirmLabel: 'Importa' });
        if (!yes) return;
        try { Store.importJSON(rd.result); App.toast('Backup importato', { kind: 'success' }); } catch (e) { App.toast('Importazione non riuscita: ' + e.message, { kind: 'error' }); }
      };
      rd.onerror = () => App.toast('Impossibile leggere il file', { kind: 'error' });
      rd.readAsText(f); fileInput.value = '';
    });
    function exportBackup() {
      try {
        const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = h('a', { href: url, download: 'gymflow-backup-' + Store.dayKey() + '.json', class: 'hidden' });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        App.toast('Backup esportato', { kind: 'success' });
      } catch (e) { App.toast('Esportazione non riuscita', { kind: 'error' }); }
    }
    async function loadDemo() {
      if (!(window.GF_DEMO && GF_DEMO.load)) { App.toast('Dati demo non disponibili'); return; }
      const yes = await App.confirm({ title: 'Caricare i dati demo?', message: 'Verranno aggiunte circa 8 settimane di allenamenti, schede e piano di esempio. Potrebbero sostituire i tuoi dati attuali.', confirmLabel: 'Carica demo' });
      if (!yes) return;
      try { GF_DEMO.load(); App.toast('Dati demo caricati', { kind: 'success' }); } catch (e) { console.error(e); App.toast('Caricamento demo non riuscito', { kind: 'error' }); }
    }
    async function wipe() {
      const yes = await App.confirm({ title: 'Cancellare tutto?', message: 'Allenamenti, schede, piano e impostazioni verranno eliminati definitivamente da questo dispositivo. L’operazione non si può annullare.', confirmLabel: 'Cancella tutto', danger: true });
      if (!yes) return;
      Store.reset(); App.toast('Dati cancellati');
    }
    const data = h('div', { class: 'list' },
      row({ icon: 'download', title: 'Esporta backup', sub: 'Salva un file con tutti i tuoi dati', tap: true, onClick: exportBackup, trailing: chev() }),
      row({ icon: 'upload', title: 'Importa backup', tap: true, onClick: () => fileInput.click(), trailing: chev() }),
      row({ icon: 'sparkles', title: 'Prova con dati demo', tap: true, onClick: loadDemo, trailing: chev() }),
      fileInput);
    const danger = h('div', { class: 'list set-danger' },
      row({ icon: 'trash', danger: true, title: 'Cancella tutti i dati', tap: true, onClick: wipe, cls: 'set-wipe' }));

    // ---------- Info ----------
    function showInfo() {
      const n = (Store.state.sessions || []).length;
      App.sheet({
        title: 'GymFlow',
        body: h('div', { class: 'stack set-info' },
          h('div', { class: 'set-info-hero' }, h('span', { class: 'set-mark lg', html: MARK }), h('div', { class: 'set-info-v num' }, 'Versione ' + (App.VERSION || ''))),
          h('div', { class: 'list' },
            row({ icon: 'info', title: 'Versione', trailing: h('span', { class: 'num' }, App.VERSION || '') }),
            row({ icon: 'dumbbell', title: 'Allenamenti salvati', trailing: h('span', { class: 'num' }, String(n)) })),
          h('p', { class: 'hint' }, 'I tuoi dati restano sul dispositivo: niente account, niente cloud.')),
        actions: [{ label: 'Chiudi', kind: 'secondary' }]
      });
    }
    let checking = false;
    const updLabel = h('span', { class: 'set-val' }, '');
    const updRow = row({
      icon: 'refresh', title: 'Controlla aggiornamenti', tap: true, cls: 'set-upd', trailing: [updLabel, chev()], onClick: () => {
        if (checking) return;
        if (!(window.App && typeof App.checkUpdate === 'function')) { App.toast('Nessun aggiornamento disponibile'); return; }
        let r;
        try { r = App.checkUpdate({ manual: true }); } catch (e) { console.error(e); App.toast('Controllo non riuscito', { kind: 'error' }); return; }
        if (r && typeof r.then === 'function') {
          checking = true; updRow.classList.add('is-busy'); updLabel.textContent = 'Controllo…';
          const end = () => { checking = false; updRow.classList.remove('is-busy'); updLabel.textContent = ''; };
          r.then(end, end);
        }
      }
    });
    const info = h('div', { class: 'list' },
      updRow,
      row({ icon: 'book', title: 'Rivedi la guida iniziale', tap: true, onClick: () => App.navigate('welcome'), trailing: chev() }),
      row({ icon: 'info', title: 'Versione', tap: true, onClick: showInfo, trailing: [h('span', { class: 'set-val num' }, App.VERSION || ''), chev()] }));
    const foot = h('div', { class: 'set-foot' },
      h('span', { class: 'set-mark', html: MARK }),
      h('div', { class: 'set-foot-t' }, 'GymFlow'),
      h('div', { class: 'set-foot-s' }, 'Niente account, niente cloud: i tuoi dati restano su questo dispositivo.'));

    // ---------- assemblaggio: una colonna su telefono, due da tablet ----------
    // Le sezioni stanno in un contenitore (.set-body): .rv funziona sui blocchi annidati, non sui figli diretti di .screen.
    root.append(
      h('h1', { class: 'large-title' }, 'Profilo'),
      identity,
      h('div', { class: 'set-body' },
        group('Aspetto', 'set-g-look', appearance),
        group('Allenamento', 'set-g-train rv', training, restNote, notifHint),
        group('Dati', 'set-g-data rv', data, danger),
        group('Info', 'set-g-info rv', info),
        h('div', { class: 'set-g-foot rv' }, foot)));
    sync();

    const unsub = Store.on((st, reason) => { if (reason === 'change' || reason === 'import' || reason === 'reset' || reason === 'session') sync(); });
    return () => { unsub(); clearTimeout(nameTimer); clearTimeout(colorT); document.removeEventListener('visibilitychange', onVis); if (permStatus) permStatus.onchange = null; };
  }

  App.registerView('settings', { render });
})();
