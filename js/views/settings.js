/* GymFlow — vista "Profilo" (v3, stile del sito): card profilo (avatar, nome, tre mini-statistiche come quelle del sito),
   gruppi in card con righe a icona, tema a anteprime, colori presi da Theme.PRESETS con nome, "Personalizza" richiudibile.
   Aggiornamenti mirati: nessun re-render completo, lo scroll resta dov'è. */
(function () {
  const { h, icon } = App;
  const S = () => Store.state.settings;

  const SWATCHES = ['#1D4ED8', '#1C1C1E', '#0A84FF', '#5E5CE6', '#BF5AF2', '#FF375F', '#FF453A', '#FF9F0A', '#FFD60A', '#30D158', '#64D2FF'];
  const RADII = [['sm', 'Netto'], ['md', 'Medio'], ['lg', 'Ampio'], ['xl', 'Extra']];
  const FONTS = [['system', 'Geist'], ['rounded', 'Tondo'], ['serif', 'Serif'], ['mono', 'Mono']];
  const THEMES = [['light', 'Chiaro'], ['dark', 'Scuro'], ['auto', 'Auto']];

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
    /** Riga di lista: icona in squircle a sinistra, titolo + sottotitolo, elemento a destra. */
    function row(opts) {
      const main = h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, opts.title), h('div', { class: 'li-sub' + (opts.sub ? '' : ' hidden') }, opts.sub || ''));
      const trailing = opts.trailing ? h('div', { class: 'li-trailing' }, opts.trailing) : null;
      const el = h('div', { class: 'list-item' + (opts.tap ? ' tap' : '') + (opts.cls ? ' ' + opts.cls : ''), role: opts.tap ? 'button' : null, tabindex: opts.tap ? '0' : null, onClick: opts.onClick },
        opts.icon ? h('div', { class: 'li-icon' + (opts.danger ? ' danger' : ''), html: icon(opts.icon, 20) }) : null, main, trailing);
      if (opts.tap) el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
      el._sub = main.querySelector('.li-sub');
      return el;
    }
    const group = (title, ...kids) => h('section', { class: 'set-group' }, h('h2', { class: 'section-title' }, title), ...kids);
    const label = t => h('div', { class: 'set-label' }, t);
    /** Testa di un blocco a controllo pieno: squircle + titolo (+ valore a destra) */
    const blockHead = (ico, title, valueEl) => h('div', { class: 'set-head' },
      h('div', { class: 'li-icon', html: icon(ico, 20) }), h('div', { class: 'li-title' }, title), valueEl ? h('div', { class: 'set-head-val' }, valueEl) : null);
    /** Blocco richiudibile: head (bottone) + body con UN solo figlio (wrapper), come richiesto da .collapsible */
    function collapsible(headEl, contentEl, cls) {
      const wrap = h('div', { class: 'collapsible ' + (cls || '') });
      headEl.setAttribute('aria-expanded', 'false');
      headEl.addEventListener('click', () => {
        const open = !wrap.classList.contains('open');
        wrap.classList.toggle('open', open); headEl.setAttribute('aria-expanded', open ? 'true' : 'false'); App.haptic(6);
      });
      wrap.append(headEl, h('div', { class: 'collapsible-body' }, h('div', { class: 'set-collapse-in' }, contentEl)));
      return wrap;
    }

    // ---------- Profilo ----------
    const avatar = h('div', { class: 'set-avatar', 'aria-hidden': 'true' });
    const nameInput = h('input', { class: 'set-name', type: 'text', placeholder: 'Come ti chiami?', maxlength: '30', autocomplete: 'given-name', 'aria-label': 'Il tuo nome' });
    let nameTimer;
    const saveName = () => { clearTimeout(nameTimer); const v = nameInput.value.trim(); if (v !== (S().name || '')) set({ name: v }); };
    nameInput.addEventListener('input', () => { clearTimeout(nameTimer); nameTimer = setTimeout(saveName, 450); avatarFor(nameInput.value); });
    nameInput.addEventListener('change', saveName);
    nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') nameInput.blur(); });
    const profileSub = h('div', { class: 'set-profile-sub' });
    function avatarFor(name) { const i = initials(name); if (i) avatar.textContent = i; else avatar.innerHTML = Icons.svg('user', 28); }
    const stat = lbl => { const v = h('div', { class: 'set-stat-val num' }, '0'); return { v, el: h('div', { class: 'set-stat' }, v, h('div', { class: 'set-stat-lbl' }, lbl)) }; };
    const stW = stat('Allenamenti'), stR = stat('Record'), stS = stat('Ore');
    const stats = h('div', { class: 'set-stats' }, stW.el, stR.el, stS.el);
    syncs.push(() => {
      if (document.activeElement !== nameInput) nameInput.value = S().name || '';
      avatarFor(S().name);
      const ss = Store.state.sessions || [];
      stats.classList.toggle('hidden', !ss.length);
      if (!ss.length) { profileSub.textContent = 'Pronto per il primo allenamento'; return; }
      const first = ss.reduce((m, x) => (x.date < m ? x.date : m), ss[0].date);
      const since = new Date(first).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
      profileSub.textContent = 'In GymFlow da ' + since;
      setNum(stW.v, ss.length);
      setNum(stR.v, ss.reduce((n, x) => n + ((x.prs && x.prs.length) || 0), 0));
      setNum(stS.v, Math.round(ss.reduce((n, x) => n + (x.durationSec || 0), 0) / 3600));
    });
    // card profilo: avatar e nome (si tocca per modificarlo), da quando usi l'app; sotto i tre numeri in mini-tessere
    nameInput.placeholder = 'Aggiungi il tuo nome';
    avatar.addEventListener('click', () => { nameInput.focus(); nameInput.select(); });
    const profile = h('div', { class: 'set-profile' },
      h('div', { class: 'set-profile-top' },
        avatar,
        h('div', { class: 'set-profile-main' }, h('div', { class: 'set-name-row' }, nameInput, h('span', { class: 'set-profile-edit', 'aria-hidden': 'true', html: icon('edit', 18), onClick: () => { nameInput.focus(); nameInput.select(); } })), profileSub)),
      stats);

    // ---------- Aspetto ----------
    const presetName = h('span', { class: 'set-preset-name' }, '');
    const presetBtns = ((window.Theme && Theme.PRESETS) || []).map(p => {
      const dot = h('span', { class: 'set-dot', html: icon('check', 18) });
      const b = h('button', { type: 'button', class: 'set-preset' + (p.accent === '#1C1C1E' ? ' is-graphite' : ''), 'aria-label': 'Stile ' + p.name, title: p.name, onClick: () => {
        App.haptic(10);
        const patch = { accent: p.accent };
        ['theme', 'radius', 'font', 'glass'].forEach(k => { if (p[k] !== undefined) patch[k] = p[k]; });
        set(patch);
      } }, dot, h('span', { class: 'set-preset-l' }, p.name));
      b.style.setProperty('--c', p.accent);
      return [p, b];
    });
    syncs.push(() => {
      let found = false;
      presetBtns.forEach(([p, b]) => {
        const s = S();
        const on = same(p.accent, s.accent) && ['theme', 'radius', 'font', 'glass'].every(k => p[k] === undefined || p[k] === s[k]);
        b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on && !found) { found = true; presetName.textContent = p.name; }
      });
      if (!found) presetName.textContent = 'Personalizzato';
    });

    // personalizza: accento libero, arrotondamento, carattere, vetro
    const swBtns = SWATCHES.map(c => {
      const b = h('button', { type: 'button', class: 'set-swatch' + (c === '#1C1C1E' ? ' is-graphite' : ''), style: { background: c }, 'aria-label': 'Colore ' + c, onClick: () => { App.haptic(8); set({ accent: c }); } });
      b.style.setProperty('--c', c);
      return [c, b];
    });
    const colorInput = h('input', { type: 'color', 'aria-label': 'Colore personalizzato' });
    colorInput.addEventListener('input', () => { Object.assign(S(), { accent: colorInput.value.toUpperCase() }); Store.save('change'); });
    const custom = h('label', { class: 'set-swatch set-custom', title: 'Colore personalizzato' }, colorInput);
    syncs.push(() => {
      const a = S().accent; let known = false;
      swBtns.forEach(([c, b]) => { const on = same(c, a); if (on) known = true; b.classList.toggle('active', on); });
      custom.classList.toggle('active', !known);
      custom.style.setProperty('--c', known ? 'var(--accent)' : a);
      custom.style.background = known ? '' : a;
      if (document.activeElement !== colorInput && /^#[0-9a-f]{6}$/i.test(a || '')) colorInput.value = a.toLowerCase();
    });
    const radiusSeg = segmented(RADII, () => S().radius || 'xl', v => set({ radius: v }));
    const fontSeg = segmented(FONTS, () => S().font || 'system', v => set({ font: v }));
    const glass = toggle('glass', 'Effetto vetro');
    const glassRow = h('div', { class: 'set-switch-row', onClick: e => { if (!e.target.closest('.switch')) glass.input.click(); } },
      h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Effetto vetro'), h('div', { class: 'li-sub' }, 'Sfocatura su barra e fogli')), glass.el);

    const customBody = h('div', { class: 'set-custom-body' },
      label('Colore accento'), h('div', { class: 'set-swatches' }, swBtns.map(x => x[1]), custom),
      label('Arrotondamento'), radiusSeg,
      label('Carattere'), fontSeg,
      glassRow);
    const customHead = h('button', { type: 'button', class: 'collapsible-head set-more' },
      h('div', { class: 'li-icon', html: icon('sliders', 20) }),
      h('div', { class: 'li-main' }, h('span', { class: 'li-title' }, 'Personalizza'), h('span', { class: 'li-sub' }, 'Accento, forma, carattere, vetro')));

    // tema: tre mini-anteprime selezionabili (Chiaro / Scuro / Auto)
    const miniUI = cls => h('span', { class: 'tp-ui ' + cls },
      h('span', { class: 'tp-bar' }),
      h('span', { class: 'tp-card' }, h('span', { class: 'tp-dot' }), h('span', { class: 'tp-line' })),
      h('span', { class: 'tp-card s' }, h('span', { class: 'tp-dot' }), h('span', { class: 'tp-line' })));
    const themeBtns = THEMES.map(([val, lbl]) => {
      const prev = h('span', { class: 'set-theme-prev ' + val }, val === 'auto' ? [miniUI('light'), miniUI('dark')] : miniUI(val), h('span', { class: 'set-theme-check', html: icon('check', 14) }));
      const b = h('button', { type: 'button', class: 'set-theme', 'aria-pressed': 'false', onClick: () => { App.haptic(8); set({ theme: val }); } }, prev, h('span', { class: 'set-theme-l' }, lbl));
      return [val, b];
    });
    const themeName = h('span', {}, '');
    const themeIcon = h('div', { class: 'li-icon' });
    syncs.push(() => {
      const t = S().theme || 'light';
      themeBtns.forEach(([val, b]) => { const on = t === val; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      themeName.textContent = (THEMES.find(x => x[0] === t) || THEMES[0])[1];
      themeIcon.innerHTML = icon(t === 'dark' ? 'moon' : t === 'auto' ? 'sparkles' : 'sun', 20);
    });
    const appearance = h('div', { class: 'list set-card' },
      h('div', { class: 'set-block' },
        h('div', { class: 'set-head' }, themeIcon, h('div', { class: 'li-title' }, 'Tema'), h('div', { class: 'set-head-val' }, themeName)),
        h('div', { class: 'set-ctrl set-themes' }, themeBtns.map(x => x[1]))),
      h('div', { class: 'set-block' }, blockHead('palette', 'Colore', presetName), h('div', { class: 'set-ctrl set-presets' }, presetBtns.map(x => x[1]))),
      h('div', { class: 'set-block set-block-flush' }, collapsible(customHead, customBody)));

    // ---------- Allenamento ----------
    const unitSeg = segmented([['kg', 'kg'], ['lb', 'lb']], () => Store.unit(), v => set({ unit: v }), 'set-seg-sm');
    const haptics = toggle('haptics', 'Vibrazione', on => { if (on && navigator.vibrate) navigator.vibrate(20); });
    const sound = toggle('sound', 'Suoni', on => { if (on && window.RestTimer && RestTimer.beep) { try { RestTimer.beep(); } catch (e) { } } });
    const training = h('div', { class: 'list' },
      row({ icon: 'scale', title: 'Unità di peso', trailing: unitSeg }),
      row({ icon: 'vibrate', title: 'Vibrazione', sub: 'Feedback tattile sui tocchi', trailing: haptics.el, onClick: e => { if (!e.target.closest('.switch')) haptics.input.click(); } }),
      row({ icon: 'volume', title: 'Suoni', sub: 'Avviso a fine recupero', trailing: sound.el, onClick: e => { if (!e.target.closest('.switch')) sound.input.click(); } }));

    // ---------- Recupero: tra le serie (restDefault) e tra gli esercizi (restExercise); 0 = nessun timer ----------
    const REST_OPTS = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300];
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
      sh = App.sheet({ title, body: h('div', { class: 'set-rest-sheet' }, h('p', { class: 'muted set-rest-desc' }, desc), grid) });
    }
    function restRow(ico, key, title, desc) {
      const val = h('span', { class: 'num' }, '');
      const el = row({ icon: ico, title, tap: true, trailing: [val, chev()], onClick: () => restPicker(key, title, desc) });
      syncs.push(() => { val.textContent = restTxt(restVal(key)); });
      return el;
    }
    const rest = h('div', { class: 'list' },
      restRow('timer', 'restDefault', 'Tra le serie', 'Pausa dopo ogni serie dello stesso esercizio.'),
      restRow('arrow-right', 'restExercise', 'Tra gli esercizi', 'Pausa dopo l’ultima serie, prima dell’esercizio successivo.'));
    const restNote = h('p', { class: 'hint no-icon set-rest-note' }, 'Il timer parte da solo quando completi una serie.');

    // ---------- Promemoria ----------
    const notifBox = h('div', { class: 'stack set-notif' });
    function renderNotif() {
      const supported = 'Notification' in window;
      const perm = supported ? Notification.permission : 'unsupported';
      const subs = {
        granted: 'Ti avvisiamo prima degli allenamenti del Piano',
        default: 'Attivale per ricevere le sveglie del Piano',
        denied: 'Bloccate dal browser',
        unsupported: 'Non disponibili su questo dispositivo'
      };
      let trailing;
      if (perm === 'default') trailing = h('button', { class: 'btn tinted sm', type: 'button', onClick: async e => {
        e.stopPropagation();
        try { await Notification.requestPermission(); } catch (err) { }
        renderNotif();
        if (Notification.permission === 'granted') App.toast('Promemoria attivati', { kind: 'success' });
      } }, 'Abilita');
      else if (perm === 'granted') trailing = h('span', { class: 'pill green' }, 'Attive');
      else trailing = h('span', { class: 'pill ' + (perm === 'denied' ? 'red' : 'muted') }, perm === 'denied' ? 'Bloccate' : 'N/D');
      const kids = [h('div', { class: 'list' }, row({ icon: perm === 'denied' ? 'bell-off' : 'bell', title: 'Notifiche', sub: subs[perm] || subs.default, trailing }))];
      if (perm === 'denied') kids.push(h('p', { class: 'hint' }, 'Riattivale dalle impostazioni del sito nel browser.'));
      notifBox.replaceChildren(...kids);
    }
    renderNotif();

    // ---------- Dati e backup ----------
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
    const dataRows = h('div', null,
      row({ icon: 'download', title: 'Esporta backup', sub: 'Salva tutti i dati in un file', tap: true, onClick: exportBackup, trailing: chev() }),
      row({ icon: 'upload', title: 'Importa backup', sub: 'Ripristina da un file', tap: true, onClick: () => fileInput.click(), trailing: chev() }),
      row({ icon: 'sparkles', title: 'Prova con dati demo', sub: 'Allenamenti di esempio', tap: true, onClick: loadDemo, trailing: chev() }));
    const dataHead = h('button', { type: 'button', class: 'list-item collapsible-head' },
      h('div', { class: 'li-icon', html: icon('database', 20) }),
      h('div', { class: 'li-main' }, h('div', { class: 'li-title' }, 'Dati e backup'), h('div', { class: 'li-sub' }, 'Esporta, importa, dati demo')));
    const data = h('div', { class: 'list' }, collapsible(dataHead, dataRows), fileInput);

    // ---------- Aiuto ----------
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
    const updRow = row({ icon: 'refresh', title: 'Controlla aggiornamenti', sub: 'Versione ' + (App.VERSION || ''), tap: true, trailing: chev(), onClick: () => {
      if (checking) return;
      if (!(window.App && typeof App.checkUpdate === 'function')) { App.toast('Nessun aggiornamento disponibile'); return; }
      let r;
      try { r = App.checkUpdate({ manual: true }); } catch (e) { console.error(e); App.toast('Controllo non riuscito', { kind: 'error' }); return; }
      if (r && typeof r.then === 'function') {
        checking = true; updRow.style.opacity = '.55';
        const end = () => { checking = false; updRow.style.opacity = ''; };
        r.then(end, end);
      }
    } });
    const help = h('div', { class: 'list' },
      updRow,
      row({ icon: 'book', title: 'Rivedi la guida iniziale', tap: true, onClick: () => App.navigate('welcome'), trailing: chev() }),
      row({ icon: 'info', title: 'Info', tap: true, onClick: showInfo, trailing: chev() }));

    const wipeCard = h('div', { class: 'list set-wipe-card' },
      row({ icon: 'trash', danger: true, title: 'Cancella tutti i dati', sub: 'Elimina allenamenti, piano e impostazioni', tap: true, onClick: wipe, cls: 'set-wipe' }));

    // ---------- assemblaggio ----------
    root.append(
      h('h1', { class: 'large-title' }, 'Profilo'),
      profile,
      group('Aspetto', appearance),
      group('Allenamento', training),
      group('Recupero', rest, restNote),
      group('Promemoria', notifBox),
      group('Dati', data),
      group('Aiuto', help),
      wipeCard);
    sync();

    const unsub = Store.on((st, reason) => { if (reason === 'change' || reason === 'import' || reason === 'reset' || reason === 'session') sync(); });
    return () => { unsub(); clearTimeout(nameTimer); };
  }

  App.registerView('settings', { render });
})();
