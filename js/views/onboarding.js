/* GymFlow — onboarding "welcome" v4.0 "Glass minimal": 4 passi (benvenuto con titolo che compare parola per parola e tre punti di valore
   con piccoli widget monocromatici, giorni, programma, quando) + conferma. Pulsante primario sempre in basso. Prefisso ob- */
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
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };

    const root = h('div', { class: 'ob-root' });
    const backBtn = h('button', { class: 'ob-back', type: 'button', onClick: () => back() }, ic('chevron-left', 18), h('span', {}, 'Indietro'));
    const skipBtn = h('button', { class: 'ob-skip', type: 'button', onClick: () => finish({ quick: true }) }, 'Salta');
    const dots = h('div', { class: 'ob-dots', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(STEPS) }, Array.from({ length: STEPS }, () => h('span', { class: 'ob-dot' })));
    const top = h('div', { class: 'ob-top' }, backBtn, dots, skipBtn);
    const stage = h('div', { class: 'ob-stage' });
    const cta = h('button', { class: 'btn primary lg block ob-cta', type: 'button', onClick: () => next() });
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

    // logo del sito (manubrio su quadrato nel colore accento)
    const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="currentColor"/><g fill="var(--accent-fg, #fff)"><rect x="10" y="22" width="7" height="20" rx="3.5"/><rect x="18.5" y="17" width="7" height="30" rx="3.5"/><rect x="38.5" y="17" width="7" height="30" rx="3.5"/><rect x="47" y="22" width="7" height="20" rx="3.5"/><rect x="25" y="29.5" width="14" height="5" rx="2.5"/></g></svg>';
    const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    // ---- piccoli widget monocromatici (accento + neutri), animati UNA volta all'ingresso ----
    // serie: tre righe che si spuntano una dopo l'altra
    function wgSets() {
      const r = i => h('span', { class: 'ob-wg-set', style: { '--d': i } }, h('i', { class: 'ob-wg-bar' }), h('i', { class: 'ob-wg-chk', html: icon('check', 10) }));
      return h('span', { class: 'ob-wg ob-wg-sets', 'aria-hidden': 'true' }, r(0), r(1), r(2));
    }
    // recupero: anello che si svuota e numeri che scendono (1:30 → 1:12), poi si ferma
    function wgRest() {
      const R = 19, C = 2 * Math.PI * R;
      const ring = h('span', { class: 'ob-wg ob-wg-rest', 'aria-hidden': 'true', html:
        '<svg viewBox="0 0 48 48"><circle class="ob-wg-track" cx="24" cy="24" r="' + R + '"/><circle class="ob-wg-arc" cx="24" cy="24" r="' + R + '" stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="0"/></svg>' });
      const t = h('span', { class: 'ob-wg-time num' }, '1:30');
      ring.append(t);
      const FROM = 90, TO = 72;
      const paint = left => {
        const a = ring.querySelector('.ob-wg-arc'); if (a) a.setAttribute('stroke-dashoffset', (C * (1 - left / FROM)).toFixed(2));
        t.textContent = Math.floor(left / 60) + ':' + String(Math.round(left) % 60).padStart(2, '0');
      };
      if (reduced()) { paint(TO); return ring; }
      later(() => {
        const t0 = performance.now(), D = 1800;
        const step = now => {
          if (!ring.isConnected) return;
          const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
          paint(FROM - (FROM - TO) * e);
          if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }, 900);
      return ring;
    }
    // progressi: linea che si disegna, area sfumata, punto finale
    function wgChart() {
      const d = 'M4 34 C10 34 10 30 16 30 C22 30 22 31 28 26 C34 21 34 23 40 17 C44 13 44 12 44 12';
      return h('span', { class: 'ob-wg ob-wg-chart', 'aria-hidden': 'true', html:
        '<svg viewBox="0 0 48 48"><defs><linearGradient id="ob-wg-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>' +
        '<path class="ob-wg-area" d="' + d + ' L44 40 L4 40 Z" fill="url(#ob-wg-f)"/>' +
        '<path class="ob-wg-line" d="' + d + '" pathLength="1"/><circle class="ob-wg-dot" cx="44" cy="12" r="3.2"/></svg>' });
    }
    const valueRow = (wg, t, s, i) => h('div', { class: 'ob-value', style: { '--d': i } }, wg, h('span', { class: 'ob-value-main' }, h('span', { class: 'ob-value-t' }, t), h('span', { class: 'ob-value-s' }, s)));

    // titolo parola per parola, come l'apertura del sito
    const words = (line, start, cls) => h('span', { class: 'ob-line' + (cls ? ' ' + cls : '') },
      line.split(' ').map((w, i) => [h('span', { class: 'ob-word', style: { '--w': start + i } }, w), ' ']));

    function pWelcome() {
      const name = h('input', {
        class: 'ob-name', type: 'text', placeholder: 'Il tuo nome', value: st.name, maxlength: 30, autocomplete: 'given-name', 'aria-label': 'Come ti chiami? (facoltativo)',
        onInput: e => { st.name = e.target.value; }, onKeydown: e => { if (e.key === 'Enter') { e.preventDefault(); next(); } }
      });
      return h('div', { class: 'ob-welcome' },
        h('div', { class: 'ob-hero' },
          h('span', { class: 'ob-brand' }, h('span', { class: 'ob-brand-mark', html: LOGO }), h('span', { class: 'ob-brand-t' }, 'GymFlow')),
          h('h1', { class: 'ob-title ob-hero-t', 'aria-label': 'Ogni serie. Ogni record.' }, words('Ogni serie.', 0), words('Ogni record.', 2, 'ob-accent')),
          h('p', { class: 'ob-sub ob-hero-sub' }, 'Il diario di allenamento che registra serie, carichi e recuperi in un tocco.')),
        h('div', { class: 'ob-side' },
          h('div', { class: 'ob-values' },
            valueRow(wgSets(), 'Segna serie e pesi', 'Un tocco per serie, pesi già pronti', 0),
            valueRow(wgRest(), 'Recupero automatico', 'Il timer parte da solo tra le serie', 1),
            valueRow(wgChart(), 'Vedi i progressi', 'Grafici e record di ogni settimana', 2)),
          h('label', { class: 'ob-namecard' },
            h('span', { class: 'ob-field-l' }, 'Come ti chiami?', h('em', {}, 'Facoltativo')), name)));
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
        h('div', { class: 'ob-foot' }, h('button', { class: 'btn primary lg block ob-cta', type: 'button', onClick: () => App.navigate('home') }, h('span', {}, 'Vai a Oggi'), ic('arrow-right', 20))));
    }

    show(0);
    // tasto Indietro di Android: torna al passo precedente (finché la guida non è conclusa)
    App.welcomeBack = () => { if (!st.finished && st.step > 0) { back(); return true; } return false; };
    return () => { timers.forEach(clearTimeout); App.welcomeBack = null; };
  }

  App.registerView('welcome', { render });
})();
