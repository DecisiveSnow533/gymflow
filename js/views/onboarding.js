/* GymFlow — onboarding "welcome" v3.0 (stile del sito): 4 passi (benvenuto con titolo grande e widget vivi, giorni, programma, quando) + conferma. Prefisso ob- */
(function () {
  const { h, icon } = App;
  const DOW = [1, 2, 3, 4, 5, 6, 0];                       // Lun → Dom (chiave schedule = getDay())
  const LET = { 1: 'L', 2: 'M', 3: 'M', 4: 'G', 5: 'V', 6: 'S', 0: 'D' };
  const FULL = { 0: 'Domenica', 1: 'Lunedì', 2: 'Martedì', 3: 'Mercoledì', 4: 'Giovedì', 5: 'Venerdì', 6: 'Sabato' };
  const DAY_OPTS = [[2, 'Ottimo per iniziare'], [3, 'Il punto di equilibrio'], [4, 'Per chi vuole progredire'], [5, 'Allenamento intenso'], [6, 'Per atleti esperti']];
  const SUGGEST = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] };
  const STEPS = 4;

  const ic = (n, s) => h('span', { class: 'icon', html: icon(n, s || 20) });
  const templates = () => (Array.isArray(window.GF_TEMPLATES) ? window.GF_TEMPLATES : []);
  const recommendedId = days => days <= 3 ? 'fullbody' : days === 4 ? 'upperlower' : 'ppl';
  const tplById = id => templates().find(t => t.id === id) || null;
  const dayNames = set => DOW.filter(d => set.has(d)).map(d => FULL[d].slice(0, 3)).join(' · ');

  function render(container) {
    const S = Store.state;
    const st = {
      step: 0, days: 3, tpl: null, tplChosen: false,
      name: (S.settings && S.settings.name) || '',
      trainDays: new Set(SUGGEST[3]), daysEdited: false, time: '18:00', remind: false, finished: false
    };
    const timers = [], ivs = [];
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
    const every = (fn, ms) => { const t = setInterval(fn, ms); ivs.push(t); return t; };

    const root = h('div', { class: 'ob-root' });
    const backBtn = h('button', { class: 'ob-back', type: 'button', onClick: () => back() }, ic('chevron-left', 18), h('span', {}, 'Indietro'));
    const skipBtn = h('button', { class: 'ob-skip', type: 'button', onClick: () => finish({ quick: true }) }, 'Salta');
    const dots = h('div', { class: 'ob-dots', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(STEPS) }, Array.from({ length: STEPS }, () => h('span', { class: 'ob-dot' })));
    const top = h('div', { class: 'ob-top' }, backBtn, dots, skipBtn);
    const stage = h('div', { class: 'ob-stage' });
    const cta = h('button', { class: 'ob-cta', type: 'button', onClick: () => next() });
    const setCta = (label, icon) => { cta.innerHTML = ''; cta.append(h('span', {}, label), ic(icon, 18)); };
    setCta('Continua', 'arrow-right');
    const demoBtn = h('button', { class: 'ob-link', type: 'button', onClick: loadDemo }, 'Prova con dati demo');
    const foot = h('div', { class: 'ob-foot' }, cta, demoBtn);
    root.append(top, stage, foot);
    container.append(root);

    // ---------- navigazione ----------
    function go(n, dir) {
      st.step = n;
      if (n === 2 && !st.tplChosen) st.tpl = recommendedId(st.days);
      if (n === 3 && !st.daysEdited) st.trainDays = new Set(SUGGEST[st.days]);
      show(dir);
    }
    function next() {
      if (st.step === 0) { st.name = nameVal(); return go(1, 1); }
      if (st.step === 1) return go(2, 1);
      if (st.step === 2) return st.tpl === 'zero' ? finish({}) : go(3, 1);
      if (st.step === 3) { if (!st.trainDays.size) return; return finish({}); }
    }
    function back() { if (st.step > 0) go(st.step - 1, -1); }
    function nameVal() { const i = stage.querySelector('.ob-name'); return i ? i.value.trim() : st.name; }

    function show(dir) {
      const old = stage.querySelector('.ob-panel:not(.out)');
      const panel = h('div', { class: 'ob-panel ' + (dir > 0 ? 'in-fwd' : dir < 0 ? 'in-back' : 'in-first') }, panelFor(st.step));
      if (old) { old.classList.add('out', dir >= 0 ? 'out-fwd' : 'out-back'); later(() => old.remove(), 300); }
      stage.append(panel); stage.scrollTop = 0;
      chrome();
    }

    function chrome() {
      [...dots.children].forEach((d, i) => { d.classList.toggle('on', i === st.step); d.classList.toggle('past', i < st.step); });
      dots.setAttribute('aria-valuenow', String(st.step + 1));
      backBtn.style.visibility = st.step === 0 ? 'hidden' : 'visible';
      if (st.step === 3) setCta('Fatto', 'check');
      else if (st.step === 2 && st.tpl === 'zero') setCta('Inizia da zero', 'play');
      else setCta('Continua', 'arrow-right');
      cta.disabled = st.step === 3 && !st.trainDays.size;
      demoBtn.style.visibility = st.step === 0 ? 'visible' : 'hidden';
      demoBtn.tabIndex = st.step === 0 ? 0 : -1;
    }

    // ---------- pannelli ----------
    function head(title, sub) {
      return h('div', { class: 'ob-head' }, h('h1', { class: 'ob-title' }, title), sub ? h('p', { class: 'ob-sub' }, sub) : null);
    }

    const circle = n => h('span', { class: 'ob-circle' }, ic(n, 20));
    const mainOf = (t, s) => h('span', { class: 'ob-opt-main' }, h('span', { class: 'ob-opt-t' }, t), s ? h('span', { class: 'ob-opt-s' }, s) : null);

    function panelFor(step) { return [pWelcome, pDays, pProgram, pWhen][step](); }

    // logo del sito (manubrio su quadrato nel colore accent)
    const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="currentColor"/><g fill="var(--accent-fg, #fff)"><rect x="10" y="22" width="7" height="20" rx="3.5"/><rect x="18.5" y="17" width="7" height="30" rx="3.5"/><rect x="38.5" y="17" width="7" height="30" rx="3.5"/><rect x="47" y="22" width="7" height="20" rx="3.5"/><rect x="25" y="29.5" width="14" height="5" rx="2.5"/></g></svg>';

    // widget "vivi" come nella hero del sito: serie con spunte, timer di recupero, grafico del carico
    function wSets() {
      const w = App.fmt.weight;
      const row = (n, kg, reps, done, i) => h('div', { class: 'ob-w-set' + (done ? ' done' : ''), style: { '--d': i } },
        h('span', { class: 'ob-w-sn num' }, String(n)),
        h('span', { class: 'ob-w-sv num' }, w(kg), h('i', {}, ' × '), String(reps)),
        h('span', { class: 'ob-w-chk', html: icon('check', 14) }));
      return h('div', { class: 'ob-tile ob-tile-sets' },
        h('div', { class: 'ob-tile-h' }, h('span', { class: 'ob-tile-t' }, 'Panca piana'), h('span', { class: 'ob-w-live' }, h('i'), 'In corso')),
        h('div', { class: 'ob-w-sets' }, row(1, 80, 8, true, 0), row(2, 80, 8, true, 1), row(3, 82.5, 6, false, 2)),
        h('div', { class: 'ob-tile-l' }, h('b', {}, 'Segna serie e pesi'), h('span', {}, 'Annota ogni serie in pochi tocchi')));
    }
    function wRest() {
      const TOT = 90, C = 2 * Math.PI * 26;
      const arc = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="ob-w-track" cx="32" cy="32" r="26"/><circle class="ob-w-arc" cx="32" cy="32" r="26" stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="0"/></svg>';
      const ring = h('div', { class: 'ob-w-ring', html: arc });
      const t = h('span', { class: 'ob-w-rt num' }, '1:30');
      ring.append(t);
      let left = 72;
      const paint = () => {
        const a = ring.querySelector('.ob-w-arc'); if (!a) return;
        a.setAttribute('stroke-dashoffset', (C * (1 - left / TOT)).toFixed(2));
        t.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      };
      paint();
      const iv = every(() => { if (!ring.isConnected) { clearInterval(iv); return; } left = left <= 1 ? TOT : left - 1; paint(); }, 1000);
      return h('div', { class: 'ob-tile ob-tile-rest' }, ring,
        h('div', { class: 'ob-tile-l' }, h('b', {}, 'Recupero automatico'), h('span', {}, 'Parte da solo tra le serie')));
    }
    function wChart() {
      const pts = [[0, 46], [16, 42], [32, 44], [48, 34], [64, 36], [80, 24], [96, 26], [112, 14]];
      let d = 'M' + pts[0].join(' ');
      for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2; d += ` C${cx} ${y0} ${cx} ${y1} ${x1} ${y1}`; }
      const svg = '<svg viewBox="0 0 120 56" preserveAspectRatio="none" aria-hidden="true"><defs>' +
        '<linearGradient id="obg-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".32"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient>' +
        '<linearGradient id="obg-s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--accent-light, var(--accent))"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs>' +
        '<path class="ob-w-area" d="' + d + ' L112 56 L0 56 Z" fill="url(#obg-f)"/>' +
        '<path class="ob-w-line" d="' + d + '" pathLength="1" fill="none" stroke="url(#obg-s)"/></svg>';
      return h('div', { class: 'ob-tile ob-tile-chart' },
        h('div', { class: 'ob-tile-h' }, h('span', { class: 'ob-w-num num' }, '+12', h('small', {}, '%')), h('span', { class: 'ob-w-cap' }, 'Carico')),
        h('div', { class: 'ob-w-chart', html: svg }, h('span', { class: 'ob-w-dot' })),
        h('div', { class: 'ob-tile-l' }, h('b', {}, 'Vedi i progressi'), h('span', {}, 'Grafici e record')));
    }

    function pWelcome() {
      const name = h('input', {
        class: 'ob-name input', type: 'text', placeholder: 'Il tuo nome', value: st.name, maxlength: 30, autocomplete: 'given-name', 'aria-label': 'Come ti chiami?',
        onInput: e => { st.name = e.target.value; }, onKeydown: e => { if (e.key === 'Enter') { e.preventDefault(); next(); } }
      });
      return h('div', { class: 'ob-welcome' },
        h('div', { class: 'ob-hero' },
          h('span', { class: 'ob-brand' }, h('span', { class: 'ob-brand-mark', html: LOGO }), 'GymFlow'),
          h('h1', { class: 'ob-title ob-title-xl ob-hero-t' }, h('span', { class: 'ob-hl' }, 'Ogni serie.'), h('span', { class: 'ob-hl ob-grad' }, 'Ogni record.')),
          h('p', { class: 'ob-sub' }, 'Il tuo diario di allenamento: serie, recuperi e progressi in un posto solo.')),
        h('div', { class: 'ob-bento' }, wSets(), wRest(), wChart()),
        h('label', { class: 'ob-card ob-namecard' }, circle('user'),
          h('span', { class: 'ob-opt-main' }, h('span', { class: 'ob-field-l' }, 'Come ti chiami? ', h('em', {}, 'facoltativo')), name)));
    }

    function pDays() {
      const list = h('div', { class: 'ob-opts', role: 'radiogroup', 'aria-label': 'Giorni a settimana' });
      DAY_OPTS.forEach(([n, sub]) => {
        const on = st.days === n;
        list.append(h('button', {
          type: 'button', class: 'ob-opt ob-day' + (on ? ' on' : ''), role: 'radio', 'aria-checked': on ? 'true' : 'false',
          onClick: () => {
            if (st.days !== n) { st.days = n; st.daysEdited = false; st.tplChosen = false; st.tpl = null; }
            App.haptic(8);
            [...list.children].forEach((c, i) => { const m = DAY_OPTS[i][0] === n; c.classList.toggle('on', m); c.setAttribute('aria-checked', m ? 'true' : 'false'); });
          }
        },
          circle('calendar'),
          h('span', { class: 'ob-opt-main' }, h('span', { class: 'ob-opt-t' }, h('b', { class: 'num' }, String(n)), ' giorni a settimana'), h('span', { class: 'ob-opt-s' }, sub)),
          h('span', { class: 'ob-radio', html: icon('check', 16) })));
      });
      return h('div', {}, head('Quanti giorni a settimana?', 'Scegli quanti ne riesci a dedicare davvero.'), list);
    }

    function pProgram() {
      const rec = recommendedId(st.days);
      const all = templates();
      const ordered = [all.find(t => t.id === rec), ...all.filter(t => t.id !== rec)].filter(Boolean);
      const list = h('div', { class: 'ob-opts', role: 'radiogroup', 'aria-label': 'Programma' });
      const sync = () => [...list.querySelectorAll('.ob-opt')].forEach(c => { const m = c.dataset.id === st.tpl; c.classList.toggle('on', m); c.setAttribute('aria-checked', m ? 'true' : 'false'); });
      const card = (id, title, sub, badge) => h('button', {
        type: 'button', class: 'ob-opt ob-prog' + (badge ? ' rec' : '') + (st.tpl === id ? ' on' : ''), role: 'radio', 'data-id': id, 'aria-checked': st.tpl === id ? 'true' : 'false',
        onClick: () => { st.tpl = id; st.tplChosen = true; App.haptic(8); sync(); chrome(); }
      },
        circle(id === 'zero' ? 'plus' : 'dumbbell'),
        h('span', { class: 'ob-opt-main' },
          h('span', { class: 'ob-opt-t' }, title, badge ? h('span', { class: 'ob-badge' }, 'Consigliato') : null),
          h('span', { class: 'ob-opt-s' }, sub)),
        h('span', { class: 'ob-radio', html: icon('check', 16) }));
      ordered.forEach((t, i) => {
        if (i === 1) list.append(h('div', { class: 'ob-more-l' }, 'Altre opzioni'));
        const k = t.routines.length;
        list.append(card(t.id, t.name, `${k} ${k === 1 ? 'scheda' : 'schede'} · ${t.desc}`, i === 0));
      });
      list.append(card('zero', 'Partirò da zero', 'Nessuna scheda: le crei tu quando vuoi', false));
      return h('div', {}, head('Scegli il tuo programma', 'Puoi cambiarlo o modificarlo in ogni momento.'), list);
    }

    function pWhen() {
      const dayRow = h('div', { class: 'ob-week', role: 'group', 'aria-label': 'Giorni di allenamento' });
      const summary = h('div', { class: 'ob-week-sum' });
      const paintDays = () => {
        dayRow.innerHTML = '';
        DOW.forEach(d => {
          const on = st.trainDays.has(d);
          dayRow.append(h('button', {
            type: 'button', class: 'ob-wd' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'aria-label': FULL[d],
            onClick: () => { if (on) st.trainDays.delete(d); else st.trainDays.add(d); st.daysEdited = true; App.haptic(8); paintDays(); chrome(); }
          }, LET[d]));
        });
        const n = st.trainDays.size;
        summary.textContent = n ? `${n} ${n === 1 ? 'giorno' : 'giorni'} · ${dayNames(st.trainDays)}` : 'Scegli almeno un giorno';
        summary.classList.toggle('warn', !n);
      };
      paintDays();
      const time = h('input', { class: 'ob-time', type: 'time', value: st.time, 'aria-label': 'Orario', onInput: e => { if (e.target.value) st.time = e.target.value; } });
      const sw = h('input', { type: 'checkbox', checked: st.remind, 'aria-label': 'Ricordami prima dell’allenamento', onChange: e => setRemind(e.target.checked, e.target) });
      return h('div', {},
        head('Quando ti alleni?', 'Ti suggeriamo i giorni migliori: toccali per cambiarli.'),
        h('div', { class: 'ob-card ob-daycard' }, dayRow, summary),
        h('div', { class: 'ob-card' },
          h('label', { class: 'ob-row' }, circle('clock'), h('span', { class: 'ob-row-main' }, h('span', { class: 'ob-row-t' }, 'A che ora?')), time),
          h('label', { class: 'ob-row' },
            circle('bell'),
            h('span', { class: 'ob-row-main' }, h('span', { class: 'ob-row-t' }, 'Ricordami prima dell’allenamento'), h('span', { class: 'ob-row-s' }, 'Un avviso 30 minuti prima')),
            h('span', { class: 'switch' }, sw, h('span')))));
    }

    function setRemind(on, input) {
      st.remind = on;
      if (!on) return;
      try {
        if (!('Notification' in window)) { App.toast('Gli avvisi arriveranno quando l’app è aperta'); return; }
        if (Notification.permission === 'default') {
          const done = p => { if (p !== 'granted') App.toast('Notifiche non attive: potrai abilitarle dal Piano'); };
          const r = Notification.requestPermission(done); if (r && r.then) r.then(done);
        } else if (Notification.permission === 'denied') App.toast('Le notifiche sono bloccate: potrai abilitarle dal Piano');
      } catch (e) { /* non bloccare */ }
    }

    // ---------- fine ----------
    function buildPlan(tplId) {
      const tpl = tplById(tplId);
      if (!tpl || !window.GF_makeRoutines) return { routines: [], days: [] };
      const made = window.GF_makeRoutines(tpl);
      const days = DOW.filter(d => st.trainDays.has(d));
      return { tpl, routines: made, days };
    }

    function finish(opts) {
      if (st.finished) return;
      // chi rivede la guida con schede già create: prima di aggiungere un programma e sostituire il piano chiede conferma
      if (!opts.quick && !opts.confirmed && st.tpl && st.tpl !== 'zero' && (Store.state.routines || []).length) {
        App.confirm({ title: 'Aggiungere il programma?', message: 'Le schede del programma verranno aggiunte alle tue e il piano settimanale attuale sarà sostituito.', confirmLabel: 'Aggiungi' })
          .then(ok => { if (ok) finish({ confirmed: true }); });
        return;
      }
      st.finished = true;
      const quick = !!opts.quick;
      const name = (st.step === 0 ? nameVal() : st.name).trim();
      const s = Store.state;
      if (name) s.settings.name = name;
      let tplId = st.tpl;
      if (quick && !tplId) tplId = recommendedId(st.days);
      if (quick && s.routines && s.routines.length) tplId = 'zero';    // utente che rivede l'onboarding: non duplicare schede
      let plan = { routines: [], days: [] };
      if (tplId && tplId !== 'zero') {
        if (quick && !st.daysEdited) st.trainDays = new Set(SUGGEST[st.days]);
        plan = buildPlan(tplId);
        if (plan.routines.length) {
          s.routines = Array.isArray(s.routines) ? s.routines : [];
          s.routines.push(...plan.routines);
          const sch = {};
          plan.days.forEach((d, i) => { sch[d] = { routineId: plan.routines[i % plan.routines.length].id, time: st.time || '18:00', alarm: !!st.remind, lead: 30 }; });
          s.schedule = sch;
        }
      }
      s.settings.onboarded = true;
      Store.save('change');
      if (quick) { App.navigate('home'); return; }
      done(plan, name);
    }

    function loadDemo() {
      if (st.finished || !window.GF_DEMO) return; st.finished = true;
      try { GF_DEMO.load(); } catch (e) { console.error(e); }
      Store.state.settings.onboarded = true;
      Store.save('change');
      App.navigate('home');
    }

    function done(plan, name) {
      root.className = 'ob-root ob-done-root';
      root.innerHTML = '';
      const n = plan.days.length;
      const lines = [];
      const sumRow = (icon, t, s) => h('div', { class: 'ob-val' }, circle(icon), mainOf(t, s));
      if (plan.routines.length) {
        const k = plan.routines.length;
        lines.push(sumRow('dumbbell', plan.tpl.name, `${k} ${k === 1 ? 'scheda' : 'schede'}`));
        lines.push(sumRow('calendar', `${n} ${n === 1 ? 'giorno' : 'giorni'} a settimana`, dayNames(new Set(plan.days))));
        lines.push(sumRow('clock', `Alle ${st.time}`, st.remind ? 'Promemoria attivo' : 'Nessun promemoria'));
      }
      const first = plan.days.length ? plan.days[0] : null;
      root.append(h('div', { class: 'ob-done' },
        h('div', { class: 'ob-check', html: icon('check', 42), 'aria-hidden': 'true' }),
        h('h1', { class: 'ob-title ob-title-xl' }, 'Tutto pronto'),
        h('p', { class: 'ob-sub' }, (name ? `Ciao ${name}, il tuo` : 'Il tuo') + (plan.routines.length ? ' piano è pronto' + (first != null ? `: si parte ${FULL[first].toLowerCase()} alle ${st.time}.` : '.') : ' diario è pronto: crea la tua prima scheda dal Piano.')),
        lines.length ? h('div', { class: 'ob-card ob-sums' }, lines) : null),
        h('div', { class: 'ob-foot' }, h('button', { class: 'ob-cta', type: 'button', onClick: () => App.navigate('home') }, h('span', {}, 'Vai a Oggi'), ic('arrow-right', 20))));
    }

    show(0);
    // tasto Indietro di Android: torna al passo precedente (finché la guida non è conclusa)
    App.welcomeBack = () => { if (!st.finished && st.step > 0) { back(); return true; } return false; };
    return () => { timers.forEach(clearTimeout); ivs.forEach(clearInterval); App.welcomeBack = null; };
  }

  App.registerView('welcome', { render });
})();
