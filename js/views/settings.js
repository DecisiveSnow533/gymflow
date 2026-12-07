/* GymFlow — vista "Profilo" (v4.0 "Glass minimal", prefisso set-).
   Titolo grande, card profilo (avatar con iniziale, nome modificabile, tre numeri separati da hairline),
   poi gruppi .list stile iOS: Aspetto · Allenamento · Dati · Info.
   Aggiornamenti mirati (array di sync): nessun re-render completo, lo scroll resta dov'è. */
(function () {
  const { h, icon } = App;
  const S = () => Store.state.settings;

  const SWATCHES = ['#1D4ED8', '#1C1C1E', '#0A84FF', '#5E5CE6', '#BF5AF2', '#FF375F', '#FF453A', '#FF9F0A', '#FFD60A', '#30D158', '#64D2FF'];
  const GRAPHITE = '#1C1C1E';
  const RADII = [['sm', 'Netto'], ['md', 'Medio'], ['lg', 'Ampio'], ['xl', 'Extra']];
  const FONTS = [['system', 'Geist'], ['rounded', 'Tondo'], ['serif', 'Serif'], ['mono', 'Mono']];
  const THEMES = [['light', 'Chiaro'], ['dark', 'Scuro'], ['auto', 'Auto']];
  const REST_OPTS = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300];

  const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
  function set(patch) { Object.assign(S(), patch); Store.save('change'); }
  const chev = () => h('span', { class: 'set-chev', html: icon('chevron-right', 18) });
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  /** count-up 600ms easeOut: la prima volta parte da 0, poi aggiorna direttamente */
  function setNum(el, v) {
    const from = el._v; el._v = v;
    if (from === undefined && !reduced() && v > 0) {
      const t0 = performance.now();
      const step = now => {
        if (el._v !== v) return;
        const k = Math.min(1, (now - t0) / 600);
        el.textContent = String(Math.round(v * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(step);
      };
      el.textContent = '0'; requestAnimationFrame(step);
    } else el.textContent = String(v);
  }

  function render(root) {
    const syncs = [];
    const sync = () => syncs.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });

    // ---------- helper UI ----------
    function segmented(options, get, pick, cls) {
      const el = h('div', { class: 'segmented ' + (cls || ''), role: 'group' });
      const btns = options.map(([val, label]) => {
        const b = h('button', { type: 'button', 'aria-pressed': 'false', onClick: () => { App.haptic(8); pick(val); } }, label);
        el.append(b); return [val, b];
      });
      syncs.push(() => btns.forEach(([val, b]) => { const on = get() === val; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }));
      return el;
    }
    function toggle(key, label, onChange) {
      const input = h('input', { type: 'checkbox', 'aria-label': label });
      input.addEventListener('change', () => { set({ [key]: input.checked }); if (onChange) onChange(input.checked); });
      syncs.push(() => { input.checked = !!S()[key]; });
      return { input, el: h('label', { class: 'switch' }, input, h('span')) };
    }
    /** Riga di lista: icona lineare --fg-2, titolo (+ sottotitolo facoltativo), elemento a destra. */
    function row(opts) {
      const main = h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, opts.title), opts.sub ? h('div', { class: 'li-sub' }, opts.sub) : null);
      const trailing = opts.trailing ? h('div', { class: 'li-trailing' }, opts.trailing) : null;
      const el = h('div', {
        class: 'list-item' + (opts.tap ? ' tap' : '') + (opts.cls ? ' ' + opts.cls : ''),
        role: opts.tap ? 'button' : null, tabindex: opts.tap ? '0' : null, onClick: opts.onClick
      }, opts.icon ? h('div', { class: 'li-icon' + (opts.danger ? ' danger' : ''), html: icon(opts.icon, 22) }) : null, main, trailing);
      if (opts.tap) el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
      return el;
    }
    /** riga con interruttore: tutta la riga lo commuta */
    const switchRow = (ico, title, sw) => row({ icon: ico, title, trailing: sw.el, onClick: e => { if (!e.target.closest('.switch')) sw.input.click(); } });
    const group = (title, ...kids) => h('section', { class: 'set-group' }, h('h2', { class: 'section-title set-sec' }, title), ...kids);
    const label = t => h('div', { class: 'set-label' }, t);
    /** Blocco richiudibile: head (bottone) + body con UN solo figlio (wrapper), come richiesto da .collapsible */
    function collapsible(headEl, contentEl) {
      const wrap = h('div', { class: 'collapsible' });
      headEl.setAttribute('aria-expanded', 'false');
      headEl.addEventListener('click', () => {
        const open = !wrap.classList.contains('open');
        wrap.classList.toggle('open', open); headEl.setAttribute('aria-expanded', open ? 'true' : 'false'); App.haptic(6);
      });
      wrap.append(headEl, h('div', { class: 'collapsible-body' }, h('div', { class: 'set-collapse-in' }, contentEl)));
      return wrap;
    }

    // ---------- Profilo ----------
    const avatar = h('button', { type: 'button', class: 'set-avatar', 'aria-label': 'Modifica il nome' });
    const nameInput = h('input', { class: 'set-name', type: 'text', placeholder: 'Il tuo nome', maxlength: '30', autocomplete: 'given-name', 'aria-label': 'Il tuo nome' });
    let nameTimer;
    const saveName = () => { clearTimeout(nameTimer); const v = nameInput.value.trim(); if (v !== (S().name || '')) set({ name: v }); };
    const editName = () => { nameInput.focus(); nameInput.select(); };
    nameInput.addEventListener('input', () => { clearTimeout(nameTimer); nameTimer = setTimeout(saveName, 450); avatarFor(nameInput.value); });
    nameInput.addEventListener('change', saveName);
    nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') nameInput.blur(); });
    avatar.addEventListener('click', editName);
    function avatarFor(name) { const i = initials(name); if (i) avatar.textContent = i; else avatar.innerHTML = icon('user', 26); }
    const profileSub = h('div', { class: 'set-profile-sub' });
    const stat = lbl => { const v = h('div', { class: 'set-stat-val num' }, '0'); return { v, el: h('div', { class: 'set-stat' }, v, h('div', { class: 'set-stat-lbl' }, lbl)) }; };
    const stW = stat('Allenamenti'), stR = stat('Record'), stH = stat('Ore');
    const stats = h('div', { class: 'set-stats' }, stW.el, stR.el, stH.el);
    syncs.push(() => {
      if (document.activeElement !== nameInput) nameInput.value = S().name || '';
      avatarFor(document.activeElement === nameInput ? nameInput.value : S().name);
      const ss = Store.state.sessions || [];
      stats.classList.toggle('hidden', !ss.length);
      if (!ss.length) { profileSub.textContent = 'Pronto per il primo allenamento'; return; }
      const first = ss.reduce((m, x) => (x.date < m ? x.date : m), ss[0].date);
      profileSub.textContent = 'In GymFlow da ' + new Date(first).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
      setNum(stW.v, ss.length);
      setNum(stR.v, ss.reduce((n, x) => n + ((x.prs && x.prs.length) || 0), 0));
      setNum(stH.v, Math.round(ss.reduce((n, x) => n + (x.durationSec || 0), 0) / 3600));
    });
    const profile = h('div', { class: 'card set-profile' },
      h('div', { class: 'set-profile-top' },
        avatar,
        h('div', { class: 'set-profile-main' },
          h('div', { class: 'set-name-row' }, nameInput,
            h('button', { type: 'button', class: 'set-profile-edit', 'aria-label': 'Modifica il nome', html: icon('edit', 18), onClick: editName })),
          profileSub)),
      stats);

    // ---------- Aspetto: tema ----------
    const miniUI = cls => h('span', { class: 'tp-ui ' + cls },
      h('span', { class: 'tp-bar' }),
      h('span', { class: 'tp-card' }, h('span', { class: 'tp-dot' }), h('span', { class: 'tp-line' })),
      h('span', { class: 'tp-card s' }, h('span', { class: 'tp-line' })));
    const themeBtns = THEMES.map(([val, lbl]) => {
      const prev = h('span', { class: 'set-theme-prev ' + val, 'aria-hidden': 'true' }, val === 'auto' ? [miniUI('light'), miniUI('dark')] : miniUI(val));
      const b = h('button', { type: 'button', class: 'set-theme', 'aria-pressed': 'false', onClick: () => { App.haptic(8); set({ theme: val }); } }, prev, h('span', { class: 'set-theme-l' }, lbl));
      return [val, b];
    });
    syncs.push(() => {
      const t = S().theme || 'light';
      themeBtns.forEach(([val, b]) => { const on = t === val; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    });

    // ---------- Aspetto: colore (preset di Theme.PRESETS come riga di cerchi) ----------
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
      return [p, b];
    });
    syncs.push(() => {
      const s = S(); let found = false;
      presetBtns.forEach(([p, b]) => {
        const on = !found && same(p.accent, s.accent) && ['theme', 'radius', 'font', 'glass'].every(k => p[k] === undefined || p[k] === s[k]);
        if (on) { found = true; presetName.textContent = p.name; }
        b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (!found) presetName.textContent = 'Personalizzato';
    });

    // ---------- Aspetto: personalizza (accento libero, forma, carattere, vetro) ----------
    const swBtns = SWATCHES.map(c => {
      const b = h('button', { type: 'button', class: 'set-dot sm' + (c === GRAPHITE ? ' is-graphite' : ''), 'aria-label': 'Colore ' + c, onClick: () => { App.haptic(8); set({ accent: c }); } });
      b.style.setProperty('--c', c);
      return [c, b];
    });
    const colorInput = h('input', { type: 'color', 'aria-label': 'Colore personalizzato' });
    colorInput.addEventListener('input', () => { Object.assign(S(), { accent: colorInput.value.toUpperCase() }); Store.save('change'); });
    const custom = h('label', { class: 'set-dot sm set-custom', title: 'Colore personalizzato' }, colorInput);
    syncs.push(() => {
      const a = S().accent; let known = false;
      swBtns.forEach(([c, b]) => { const on = same(c, a); if (on) known = true; b.classList.toggle('active', on); });
      custom.classList.toggle('active', !known);
      custom.style.setProperty('--c', known ? 'var(--fg-3)' : a);
      if (document.activeElement !== colorInput && /^#[0-9a-f]{6}$/i.test(a || '')) colorInput.value = a.toLowerCase();
    });
    const radiusSeg = segmented(RADII, () => S().radius || 'xl', v => set({ radius: v }));
    const fontSeg = segmented(FONTS, () => S().font || 'system', v => set({ font: v }));
    const glass = toggle('glass', 'Effetto vetro');
    const glassRow = h('div', { class: 'set-glass-row', onClick: e => { if (!e.target.closest('.switch')) glass.input.click(); } },
      h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Effetto vetro'), h('div', { class: 'li-sub' }, 'Barre e fogli trasparenti')), glass.el);
    const customBody = h('div', { class: 'set-custom-body' },
      label('Altri colori'), h('div', { class: 'set-swatches' }, swBtns.map(x => x[1]), custom),
      label('Forma'), radiusSeg,
      label('Carattere'), fontSeg,
      glassRow);
    const customHead = h('button', { type: 'button', class: 'list-item collapsible-head' },
      h('div', { class: 'li-icon', html: icon('sliders', 22) }),
      h('div', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Personalizza')));

    const appearance = h('div', { class: 'list' },
      h('div', { class: 'set-block' },
        h('div', { class: 'set-head' }, h('div', { class: 'li-title' }, 'Tema')),
        h('div', { class: 'set-themes' }, themeBtns.map(x => x[1]))),
      h('div', { class: 'set-block' },
        h('div', { class: 'set-head' }, h('div', { class: 'li-title' }, 'Colore'), presetName),
        h('div', { class: 'set-dots' }, presetBtns.map(x => x[1]))),
      collapsible(customHead, customBody));

    // ---------- Allenamento: unità, recupero (tra serie / tra esercizi), vibrazione, suono, notifiche ----------
    const unitSeg = segmented([['kg', 'kg'], ['lb', 'lb']], () => Store.unit(), v => set({ unit: v }), 'set-seg-unit');
    const haptics = toggle('haptics', 'Vibrazione', on => { if (on && navigator.vibrate) navigator.vibrate(20); });
    const sound = toggle('sound', 'Suoni', on => { if (on && window.RestTimer && RestTimer.beep) { try { RestTimer.beep(); } catch (e) { } } });

    // recupero: restDefault (tra le serie) e restExercise (tra gli esercizi); 0 = nessun timer
    const restTxt = v => (v > 0 ? App.fmt.time(v) : 'Nessuno');
    const restVal = key => { const v = parseInt(S()[key], 10); return Number.isFinite(v) && v >= 0 ? v : (key === 'restExercise' ? 120 : 90); };
    function restPicker(key, title, desc) {
      const cur = restVal(key);
      const opts = REST_OPTS.includes(cur) ? REST_OPTS : [...REST_OPTS, cur].sort((a, b) => a - b);
      let sh;
      const grid = h('div', { class: 'set-rest-opts', role: 'radiogroup', 'aria-label': title },
        opts.map(v => h('button', {
          type: 'button', role: 'radio', class: 'set-rest-opt num' + (v === cur ? ' active' : ''), 'aria-checked': v === cur ? 'true' : 'false',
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

    // notifiche: la riga si ridisegna da sola quando cambia il permesso
    const notifSlot = h('div', { class: 'set-notif-slot' });
    const notifHint = h('p', { class: 'hint set-note hidden' }, 'Le notifiche sono bloccate: riattivale dalle impostazioni del sito nel browser.');
    function renderNotif() {
      const supported = 'Notification' in window;
      const perm = supported ? Notification.permission : 'unsupported';
      let trailing;
      if (perm === 'default') trailing = h('button', {
        class: 'btn tinted sm', type: 'button', onClick: async e => {
          e.stopPropagation();
          try { await Notification.requestPermission(); } catch (err) { }
          renderNotif();
          if (Notification.permission === 'granted') App.toast('Promemoria attivati', { kind: 'success' });
        }
      }, 'Abilita');
      else trailing = h('span', { class: 'set-val' }, perm === 'granted' ? 'Attive' : perm === 'denied' ? 'Bloccate' : 'Non disponibili');
      notifSlot.replaceChildren(row({ icon: perm === 'denied' ? 'bell-off' : 'bell', title: 'Notifiche', sub: perm === 'granted' ? 'Promemoria degli allenamenti del Piano' : null, trailing }));
      notifHint.classList.toggle('hidden', perm !== 'denied');
    }
    renderNotif();

    const training = h('div', { class: 'list' },
      row({ icon: 'scale', title: 'Unità di peso', trailing: unitSeg }),
      restRow('timer', 'restDefault', 'Recupero tra le serie', 'Pausa dopo ogni serie dello stesso esercizio.'),
      restRow('repeat', 'restExercise', 'Recupero tra gli esercizi', 'Pausa dopo l’ultima serie, prima dell’esercizio successivo.'),
      switchRow('vibrate', 'Vibrazione', haptics),
      switchRow('volume', 'Suono a fine recupero', sound),
      notifSlot);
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
      const yes = await App.confirm({ title: 'Caricare i dati demo?', message: 'Verranno aggiunte circa 8 settimane di allenamenti, routine e piano di esempio. Potrebbero sostituire i tuoi dati attuali.', confirmLabel: 'Carica demo' });
      if (!yes) return;
      try { GF_DEMO.load(); App.toast('Dati demo caricati', { kind: 'success' }); } catch (e) { console.error(e); App.toast('Caricamento demo non riuscito', { kind: 'error' }); }
    }
    async function wipe() {
      const yes = await App.confirm({ title: 'Cancellare tutto?', message: 'Allenamenti, schede, piano e impostazioni verranno eliminati definitivamente da questo dispositivo. L’operazione non si può annullare.', confirmLabel: 'Cancella tutto', danger: true });
      if (!yes) return;
      Store.reset(); App.toast('Dati cancellati');
    }
    const data = h('div', { class: 'list' },
      row({ icon: 'download', title: 'Esporta backup', tap: true, onClick: exportBackup, trailing: chev() }),
      row({ icon: 'upload', title: 'Importa backup', tap: true, onClick: () => fileInput.click(), trailing: chev() }),
      row({ icon: 'sparkles', title: 'Prova con dati demo', tap: true, onClick: loadDemo, trailing: chev() }),
      row({ icon: 'trash', danger: true, title: 'Cancella tutti i dati', tap: true, onClick: wipe, cls: 'set-wipe' }),
      fileInput);
    const dataNote = h('p', { class: 'set-note' }, 'I tuoi dati restano su questo dispositivo: niente account, niente cloud.');

    // ---------- Info ----------
    function showInfo() {
      const n = (Store.state.sessions || []).length;
      App.sheet({
        title: 'GymFlow',
        body: h('div', { class: 'stack set-info' },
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
      icon: 'refresh', title: 'Controlla aggiornamenti', tap: true, trailing: [updLabel, chev()], onClick: () => {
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
      row({ icon: 'info', title: 'Versione', tap: true, onClick: showInfo, trailing: [h('span', { class: 'set-val num' }, App.VERSION || ''), chev()] }),
      updRow,
      row({ icon: 'book', title: 'Rivedi la guida iniziale', tap: true, onClick: () => App.navigate('welcome'), trailing: chev() }));

    // ---------- assemblaggio: una colonna su telefono, due da tablet ----------
    root.append(
      h('h1', { class: 'large-title' }, 'Profilo'),
      profile,
      h('div', { class: 'set-cols' },
        h('div', { class: 'set-col' }, group('Aspetto', appearance)),
        h('div', { class: 'set-col' },
          group('Allenamento', training, restNote, notifHint),
          group('Dati', data, dataNote),
          group('Info', info))));
    sync();

    const unsub = Store.on((st, reason) => { if (reason === 'change' || reason === 'import' || reason === 'reset' || reason === 'session') sync(); });
    return () => { unsub(); clearTimeout(nameTimer); };
  }

  App.registerView('settings', { render });
})();
