/* GymFlow — modifica di un allenamento già salvato (5.3).
   window.SessionEdit = { open(sessionId, {onSave, onDelete}?), attach(el, sessionId) }
   Foglio a tutta altezza "Modifica allenamento": data, ora e durata; per ogni esercizio le serie con peso e ripetizioni
   (a tempo: secondi), riscaldamento "R", drop set (set.drops = [{weight, reps}]), aggiungi / elimina serie, elimina esercizio.
   Si lavora su una COPIA: "Annulla" la scarta, "Salva" la scrive nello Store e ricalcola carico, record e rank. */
(function () {
  const h = (...a) => App.h(...a);
  const ic = (n, s) => h('span', { class: 'icon', 'aria-hidden': 'true', html: App.icon(n, s || 18) });
  const fmt = () => App.fmt;
  const unit = () => Store.unit();
  const wDisp = kg => Store.toDisplay(kg || 0);
  const numStr = v => (!v || isNaN(v)) ? '' : String(Math.round(v * 100) / 100).replace('.', ',');
  const secStr = s => s > 0 ? fmt().time(s) : '';
  const digitsToSec = d => { d = String(d || '').replace(/\D/g, '').slice(-4); if (!d) return 0; const n = d.padStart(3, '0'); return (parseInt(n.slice(0, -2), 10) || 0) * 60 + (parseInt(n.slice(-2), 10) || 0); };
  const digitsView = d => { d = String(d || '').replace(/\D/g, '').replace(/^0+/, '').slice(-4); if (!d) return ''; const n = d.padStart(3, '0'); return (parseInt(n.slice(0, -2), 10) || 0) + ':' + n.slice(-2); };
  const pad = n => String(n).padStart(2, '0');
  const clone = o => JSON.parse(JSON.stringify(o));
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------- carico: i drop set contano (se Store.sessionVolume non li conta già, li aggiungiamo qui) ----------
  let volCountsDrops = null;
  function storeCountsDrops() {
    if (volCountsDrops === null) {
      try { volCountsDrops = Store.sessionVolume({ entries: [{ sets: [{ weight: 1, reps: 1, done: true, type: 'normal', drops: [{ weight: 1, reps: 1 }] }] }] }) > 1.5; }
      catch (e) { volCountsDrops = false; }
    }
    return volCountsDrops;
  }
  const dropsVol = s => s.entries.reduce((t, e) => t + e.sets.reduce((u, x) => u + (x.done === false || x.type === 'warmup' ? 0 :
    (x.drops || []).reduce((v, d) => v + (d.weight || 0) * (d.reps || 0), 0)), 0), 0);
  const volumeOf = s => Store.sessionVolume(s) + (storeCountsDrops() ? 0 : dropsVol(s));

  /** campo numerico senza "seleziona tutto" (come nell'allenamento): la prima cifra digitata sostituisce il valore */
  function typeToReplace(input, decimal) {
    let fresh = false, base = '', t0 = 0;
    const caretEnd = () => { if (document.activeElement !== input) return; try { const n = input.value.length; input.setSelectionRange(n, n); } catch (e) { } };
    const mark = v => { fresh = v; input.classList.toggle('fresh', v && !!input.value); };
    input.addEventListener('focus', () => { base = input.value; t0 = Date.now(); mark(true); caretEnd(); setTimeout(caretEnd, 0); });
    input.addEventListener('blur', () => mark(false));
    input.addEventListener('click', () => { if (fresh && Date.now() - t0 > 350) mark(false); });
    input.addEventListener('input', e => {
      if (!fresh) return;
      mark(false);
      if (e.inputType && !/^insert/.test(e.inputType)) return;
      const v = input.value, added = e.data != null ? String(e.data) : (v.startsWith(base) ? v.slice(base.length) : v);
      if (decimal && /^[.,]/.test(added)) return;
      if (added && v !== added) { input.value = added; try { input.setSelectionRange(added.length, added.length); } catch (er) { } }
    });
  }

  /** aspetta che la voce "Indietro" dei fogli appena chiusi sia tolta dalla history (App.pushBack la toglie con un ritardo) */
  function afterSheets(fn) {
    const t0 = Date.now();
    const go = () => { if (history.state && history.state.gfBack && Date.now() - t0 < 1200) { setTimeout(go, 40); return; } fn(); };
    setTimeout(go, 320);
  }
  /** dopo un App.confirm: aspetta che la sua voce nella history sia tolta, prima di chiudere anche il foglio sotto
      (due history.back() ravvicinati lascerebbero una voce orfana e l'uscita automatica dal riepilogo non partirebbe) */
  function backSettled() {
    const cur = history.state && history.state.gfBack, t0 = Date.now();
    return new Promise(res => {
      const chk = () => { const now = history.state && history.state.gfBack; if (!cur || now !== cur || Date.now() - t0 > 700) res(); else setTimeout(chk, 30); };
      setTimeout(chk, 30);
    });
  }
  const onSummaryOf = id => App.current === 'workout' && !!document.querySelector('.wk-sum');

  /** dopo il salvataggio: il riepilogo aperto si ridisegna con i dati nuovi (resta dov'eri).
      Il riepilogo da storico (#/workout?summary=ID) si ridisegna già da solo (Store.on in workout.js): qui si interviene
      solo se è rimasto quello vecchio (es. riepilogo appena finito, indirizzo #/workout). sumEl = il riepilogo prima del salvataggio */
  function refreshSummary(id, sumEl) {
    if (!onSummaryOf(id)) return;
    afterSheets(() => {
      if (!onSummaryOf(id) || !Store.state.sessions.some(x => x.id === id)) return;
      if (sumEl && !sumEl.isConnected) return;   // già ridisegnato
      const y = window.scrollY, want = '#/workout?summary=' + encodeURIComponent(id);
      try { if (location.hash !== want) history.replaceState(history.state, '', want); } catch (e) { }
      App.rerender();
      requestAnimationFrame(() => window.scrollTo(0, y));
    });
  }
  /** dopo l'eliminazione: come "Elimina allenamento" del riepilogo (uscita automatica), altrimenti solo l'avviso */
  function leaveAfterDelete(id, msg) {
    if (!onSummaryOf(id)) { App.toast(msg); return; }
    const hash = location.hash;
    afterSheets(() => {
      if (location.hash !== hash) { App.toast(msg); return; }
      App.goBack('home'); App.toast(msg);
      setTimeout(() => { if (location.hash === hash) App.navigate('home'); }, 700);
    });
  }

  /** scrive la copia modificata nello Store: carico, ordine, record (da questa sessione in poi) e rank */
  function commit(id, work, oldDate) {
    const S = Store.state, s = S.sessions.find(x => x.id === id);
    if (!s) return false;
    s.date = work.date; s.durationSec = work.durationSec;
    s.end = new Date(Date.parse(work.date) + (work.durationSec || 0) * 1000).toISOString();
    s.entries = work.entries;
    s.volume = volumeOf(s);
    S.sessions.sort((a, b) => b.date.localeCompare(a.date));
    // record: cambiano questa sessione e quelle dopo (dalla data più vecchia tra prima e dopo la modifica)
    const from = oldDate < s.date ? oldDate : s.date;
    const asc = [...S.sessions].sort((a, b) => a.date.localeCompare(b.date));
    asc.forEach((x, i) => { if (x.date >= from) x.prs = Store.sessionPRs(x, asc.slice(0, i)); });
    resetRanks();
    Store.save('session');
    return true;
  }
  // la cache dei rank ha una chiave economica (n. allenamenti, carico...) che non vede ogni modifica: la si azzera
  function resetRanks() { try { if (window.GF_RANKS && GF_RANKS.scores) GF_RANKS.scores({ sessions: [], customExercises: [] }); } catch (e) { } }

  function deleteWhole(id, msg) {
    if (!Store.state.sessions.some(x => x.id === id)) return false;
    Store.deleteSession(id); resetRanks(); App.haptic(12);
    leaveAfterDelete(id, msg || 'Allenamento eliminato');
    return true;
  }

  // ================================================================ foglio
  let openNow = null;
  function open(id, opts) {
    opts = opts || {};
    const orig = Store.state.sessions.find(x => x.id === id);
    if (!orig) { App.toast('Allenamento non trovato', { kind: 'error' }); return null; }
    if (openNow) return openNow;
    const work = clone(orig);
    work.entries = (work.entries || []).map(e => ({ ...e, sets: (e.sets || []).map(x => ({ ...x, drops: x.drops ? x.drops.map(d => ({ ...d })) : undefined })) }));
    const start = JSON.stringify(work);
    const isTimed = e => !!(e.timed || (e.sets.length && e.sets.some(x => x.sec && !x.reps)) || (!e.sets.length && Store.isTimed(e.exId)));
    const d0 = new Date(orig.date);
    const when = { day: Store.dayKey(d0), time: pad(d0.getHours()) + ':' + pad(d0.getMinutes()), min: Math.max(1, Math.round((orig.durationSec || 0) / 60)) };
    const when0 = { ...when };

    const body = h('div', { class: 'se-root' });
    const actions = [
      { label: 'Salva', kind: 'primary', keepOpen: true, onClick: () => { save(); return false; } },
      { label: 'Annulla', kind: 'ghost' }
    ];
    let saved = false;
    const sh = App.sheet({ title: 'Modifica allenamento', body, actions, onClose: () => { openNow = null; if (!saved && dirty()) App.toast('Modifiche annullate'); } });
    sh.el.classList.add('se-sheet');
    openNow = sh;
    const scroller = sh.body;

    function dirty() {
      const dateChanged = when.day !== when0.day || when.time !== when0.time || when.min !== when0.min;
      return dateChanged || JSON.stringify(work) !== start;
    }

    // ---------- intestazione: nome, data, ora, durata
    function metaBlock() {
      const dIn = h('input', { class: 'se-field-in', type: 'date', value: when.day, max: Store.dayKey(new Date()), 'aria-label': 'Data' });
      const tIn = h('input', { class: 'se-field-in', type: 'time', value: when.time, 'aria-label': 'Ora di inizio' });
      const mIn = h('input', { class: 'se-field-in num', type: 'text', inputMode: 'numeric', value: String(when.min), maxlength: '3', 'aria-label': 'Durata in minuti', autocomplete: 'off', enterkeyhint: 'done' });
      dIn.addEventListener('change', () => { if (dIn.value) when.day = dIn.value; else dIn.value = when.day; });
      tIn.addEventListener('change', () => { if (tIn.value) when.time = tIn.value; else tIn.value = when.time; });
      // senza l'icona del selettore: il tocco sul campo apre il calendario / l'orologio
      [dIn, tIn].forEach(i => i.addEventListener('click', () => { try { if (i.showPicker) i.showPicker(); } catch (e) { } }));
      mIn.addEventListener('input', () => { const v = mIn.value.replace(/\D/g, ''); if (v !== mIn.value) mIn.value = v; when.min = parseInt(v, 10) || 0; });
      mIn.addEventListener('blur', () => { if (!when.min) { when.min = when0.min; mIn.value = String(when.min); } });
      mIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); mIn.blur(); } });
      typeToReplace(mIn, false);
      const field = (icon, label, ...kids) => h('label', { class: 'se-field' }, h('span', { class: 'se-field-lab' }, ic(icon, 15), label), h('span', { class: 'se-field-box' }, kids));
      return h('div', { class: 'se-meta' },
        h('div', { class: 'se-name' }, h('span', { class: 'se-name-ic', html: App.routineIcon ? App.routineIcon(orig.routineId || { name: orig.name || '', exercises: (orig.entries || []).map(e => ({ exId: e.exId })) }, 18) : '' }),
          h('span', { class: 'se-name-t' }, orig.name || 'Allenamento')),
        h('div', { class: 'se-fields' },
          field('calendar', 'Data', dIn),
          field('clock', 'Ora', tIn),
          field('timer', 'Durata', mIn, h('span', { class: 'se-field-u' }, 'min'))));
    }

    // ---------- un esercizio
    const subOf = e => {
      const t = isTimed(e), n = e.sets.filter(x => x.type !== 'warmup'), w = e.sets.filter(x => x.type === 'warmup').length;
      let txt = n.length + (n.length === 1 ? ' serie' : ' serie');
      if (t) { const sec = n.reduce((a, x) => a + (x.sec || 0), 0); if (sec) txt += ' · ' + fmt().time(sec); }
      else {
        const v = n.reduce((a, x) => a + (x.weight || 0) * (x.reps || 0) + (x.drops || []).reduce((b, d) => b + (d.weight || 0) * (d.reps || 0), 0), 0);
        if (v > 0) txt += ' · ' + fmt().num(wDisp(v), 0) + ' ' + unit();
        else { const r = n.reduce((a, x) => a + (x.reps || 0), 0); if (r) txt += ' · ' + r + ' rip.'; }
      }
      if (w) txt += ' · ' + w + ' R';
      return txt;
    };

    function cell(obj, field, onChange, label) {
      const isW = field === 'weight', isT = field === 'sec';
      const input = h('input', {
        class: 'se-in num' + (isT ? ' time' : ''), type: 'text', inputMode: isW ? 'decimal' : 'numeric', placeholder: isT ? '0:00' : '0',
        value: isW ? numStr(wDisp(obj.weight)) : isT ? secStr(obj.sec) : numStr(obj.reps),
        'aria-label': label, autocomplete: 'off', enterkeyhint: isW ? 'next' : 'done', maxlength: isW ? '7' : isT ? '6' : '4'
      });
      const fit = () => input.classList.toggle('long', input.value.length >= 5);
      fit();
      typeToReplace(input, isW);
      input.addEventListener('input', () => {
        if (isT) {
          const view = digitsView(input.value);
          input.value = view; try { input.setSelectionRange(view.length, view.length); } catch (e) { }
          obj.sec = digitsToSec(view);
        } else {
          const v = input.value.replace(isW ? /[^0-9.,]/g : /[^0-9]/g, '');
          if (v !== input.value) input.value = v;
          if (isW) obj.weight = Store.fromDisplay(v); else obj.reps = parseInt(v, 10) || 0;
        }
        fit(); onChange();
      });
      if (isT) input.addEventListener('blur', () => { input.value = secStr(obj.sec); });
      input.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        // Invio: passa al campo successivo dello stesso esercizio, altrimenti chiude la tastiera
        const all = [...input.closest('.se-ex').querySelectorAll('.se-in')], i = all.indexOf(input);
        if (all[i + 1]) all[i + 1].focus(); else input.blur();
      });
      return h('div', { class: 'se-cell' }, input);
    }

    function exCard(e, ei) {
      const t = isTimed(e), ex = Store.exercise(e.exId);
      const sub = h('span', { class: 'se-ex-sub num' }, subOf(e));
      const upd = () => { sub.textContent = subOf(e); };
      let nNormal = 0;
      const rows = [];
      e.sets.forEach((s, si) => {
        const warm = s.type === 'warmup';
        if (!warm) nNormal++;
        const sn = h('button', {
          class: 'se-sn', type: 'button', 'aria-label': warm ? 'Riscaldamento: tocca per renderla serie di lavoro' : 'Serie ' + nNormal + ': tocca per segnarla come riscaldamento',
          onClick: () => { s.type = warm ? 'normal' : 'warmup'; App.haptic(6); render(); }
        }, warm ? 'R' : String(nNormal));
        const del = h('button', { class: 'se-del', type: 'button', 'aria-label': 'Elimina serie', onClick: ev => removeSet(e, si, ev.currentTarget.closest('.se-set')) }, ic('minus', 16));
        const row = h('div', { class: 'se-set' + (warm ? ' warm' : '') + (s.drops && s.drops.length ? ' has-drops' : '') },
          h('div', { class: 'se-row' }, sn, cell(s, 'weight', upd, 'Peso'), cell(s, t ? 'sec' : 'reps', upd, t ? 'Tempo (minuti e secondi)' : 'Ripetizioni'), del));
        (s.drops || []).forEach((d, di) => {
          row.append(h('div', { class: 'se-row se-drop' },
            h('span', { class: 'se-drop-lab', 'aria-hidden': 'true' }, 'Drop'),
            cell(d, 'weight', upd, 'Peso del drop ' + (di + 1)), cell(d, 'reps', upd, 'Ripetizioni del drop ' + (di + 1)),
            h('button', { class: 'se-del se-del-drop', type: 'button', 'aria-label': 'Togli il drop ' + (di + 1), onClick: ev => removeDrop(s, di, ev.currentTarget.closest('.se-drop')) }, ic('x', 14))));
        });
        rows.push(row);
      });
      return h('div', { class: 'se-ex', style: { '--i': Math.min(ei, 7) }, 'data-i': ei },
        h('div', { class: 'se-ex-head' },
          h('span', { class: 'se-ex-ic', html: App.exIcon(ex, 20) }),
          h('span', { class: 'se-ex-main' }, h('span', { class: 'se-ex-name' }, ex.name), sub),
          h('button', { class: 'se-ex-del', type: 'button', 'aria-label': 'Elimina ' + ex.name, onClick: () => removeExercise(ei) }, ic('trash', 18))),
        e.sets.length ? h('div', { class: 'se-cols', 'aria-hidden': 'true' }, h('span', {}, 'Serie'), h('span', {}, unit()), h('span', {}, t ? 'Tempo' : 'Rip.'), h('span', {})) : null,
        h('div', { class: 'se-sets' }, rows.length ? rows : h('div', { class: 'se-nosets' }, 'Nessuna serie')),
        h('button', { class: 'se-add', type: 'button', onClick: () => addSet(e, ei) }, ic('plus', 16), 'Aggiungi serie'));
    }

    // ---------- azioni
    function outThen(el, fn) {
      if (!el || reduced()) { fn(); return; }
      el.classList.add('se-out'); setTimeout(fn, 190);
    }
    function removeSet(e, si, el) {
      if (e.sets.length === 1) { removeExercise(work.entries.indexOf(e)); return; }
      App.haptic(10);
      outThen(el, () => { e.sets.splice(si, 1); render(); });
    }
    function removeDrop(s, di, el) {
      App.haptic(8);
      outThen(el, () => { s.drops.splice(di, 1); if (!s.drops.length) delete s.drops; render(); });
    }
    function addSet(e, ei) {
      const last = e.sets.filter(x => x.type !== 'warmup').slice(-1)[0] || e.sets.slice(-1)[0];
      const ns = { reps: last ? (last.reps || 0) : 0, weight: last ? (last.weight || 0) : 0, done: true, type: 'normal' };
      if (isTimed(e)) { ns.reps = 0; ns.sec = last ? (last.sec || 0) : 60; }
      e.sets.push(ns); App.haptic(6);
      render({ added: [ei, e.sets.length - 1] });
    }
    async function removeExercise(ei) {
      const e = work.entries[ei]; if (!e) return;
      const name = Store.exercise(e.exId).name;
      const ok = await App.confirm({ title: 'Eliminare ' + name + '?', message: 'L\'esercizio e le sue serie verranno tolti da questo allenamento quando salvi.', confirmLabel: 'Elimina', danger: true });
      if (!ok || !openNow) return;
      const el = body.querySelector('.se-ex[data-i="' + ei + '"]');
      App.haptic(12);
      outThen(el, () => { work.entries.splice(ei, 1); render(); });
    }

    // ---------- disegno (si resta dove si era)
    function render(o) {
      o = o || {};
      const y = scroller.scrollTop;
      body.replaceChildren(
        metaBlock(),
        h('p', { class: 'se-hint' }, ic('info', 14), 'Tocca il numero di una serie per segnarla come riscaldamento (R).'),
        work.entries.length
          ? h('div', { class: 'se-list' + (o.first ? ' se-enter' : '') }, work.entries.map(exCard))
          : h('div', { class: 'empty se-empty' }, h('div', { class: 'empty-icon' }, ic('dumbbell', 26)), h('div', { class: 'empty-title' }, 'Nessun esercizio'),
            h('p', {}, 'Salvando ti chiederò se eliminare l\'allenamento.')),
        h('button', { class: 'btn ghost danger se-delall', type: 'button', onClick: askDeleteAll }, ic('trash', 18), 'Elimina allenamento'));
      scroller.scrollTop = y;
      if (o.added) {
        const ex = body.querySelector('.se-ex[data-i="' + o.added[0] + '"]'), row = ex && ex.querySelectorAll('.se-set')[o.added[1]];
        if (row) {
          row.classList.add('se-new');
          const inp = row.querySelector('.se-in'); if (inp) { inp.focus({ preventScroll: true }); setTimeout(() => App.revealField(inp), 60); }
        }
      }
    }

    async function askDeleteAll() {
      const ok = await App.confirm({ title: 'Eliminare l\'allenamento?', message: 'Verrà rimosso dallo storico e dai grafici. L\'operazione non si può annullare.', confirmLabel: 'Elimina', danger: true });
      if (!ok || !openNow) return;
      await backSettled(); if (!openNow) return;
      saved = true; sh.close();
      if (deleteWhole(id) && opts.onDelete) opts.onDelete(id);
    }

    // ---------- salva
    async function save() {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      if (!Store.state.sessions.some(x => x.id === id)) { saved = true; sh.close(); App.toast('Allenamento non trovato', { kind: 'error' }); return; }
      if (!dirty()) { saved = true; sh.close(); return; }
      // serie vuote (0 ripetizioni e 0 secondi) e drop vuoti si tolgono; esercizi senza serie pure
      const entries = work.entries.map(e => {
        const t = isTimed(e);
        const sets = e.sets.map(s => {
          const o = { ...s, done: true, type: s.type === 'warmup' ? 'warmup' : 'normal', weight: Math.max(0, s.weight || 0) };
          if (t) { o.reps = 0; o.sec = Math.max(0, s.sec || 0); } else { o.reps = Math.max(0, s.reps || 0); delete o.sec; }
          const dr = (s.drops || []).filter(d => (d.reps || 0) > 0).map(d => ({ weight: Math.max(0, d.weight || 0), reps: d.reps || 0 }));
          if (dr.length) o.drops = dr; else delete o.drops;
          return o;
        }).filter(s => (s.reps || 0) > 0 || (s.sec || 0) > 0);
        return { ...e, sets };
      }).filter(e => e.sets.length);
      if (!entries.length) {
        const ok = await App.confirm({ title: 'Eliminare l\'allenamento?', message: 'Non è rimasta nessuna serie. Vuoi eliminare l\'intero allenamento? L\'operazione non si può annullare.', confirmLabel: 'Elimina allenamento', danger: true });
        if (!ok || !openNow) return;
        await backSettled(); if (!openNow) return;
        saved = true; sh.close();
        if (deleteWhole(id) && opts.onDelete) opts.onDelete(id);
        return;
      }
      // data e durata
      let date = orig.date, dur = orig.durationSec || 0;
      if (when.day !== when0.day || when.time !== when0.time) {
        const [Y, M, D] = when.day.split('-').map(Number), [hh, mm] = when.time.split(':').map(Number);
        const nd = new Date(Y, (M || 1) - 1, D || 1, hh || 0, mm || 0);
        if (isNaN(nd)) { App.toast('Data non valida', { kind: 'error' }); return; }
        if (nd.getTime() > Date.now() + 60000) { App.toast('La data è nel futuro', { kind: 'error' }); return; }
        date = nd.toISOString();
      }
      if (when.min !== when0.min) dur = Math.max(1, when.min) * 60;
      const oldDate = orig.date, sumEl = document.querySelector('.wk-sum');
      saved = true; sh.close();
      if (!commit(id, { date, durationSec: dur, entries }, oldDate)) { App.toast('Allenamento non trovato', { kind: 'error' }); return; }
      App.haptic(14);
      App.toast('Allenamento aggiornato', { kind: 'success' });
      if (opts.onSave) opts.onSave(id); else refreshSummary(id, sumEl);
    }

    render({ first: true });
    return sh;
  }

  /** pressione lunga (o tasto destro) su una riga dello storico = apre la modifica; il tocco normale resta com'è */
  function attach(el, id) {
    if (!el || el._seAttached) return el; el._seAttached = true;
    let timer = 0, x0 = 0, y0 = 0, fired = 0;
    const cancel = () => { clearTimeout(timer); timer = 0; el.classList.remove('se-pressing'); };
    const fire = () => { cancel(); fired = Date.now(); App.haptic(14); open(id); };
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      x0 = e.clientX; y0 = e.clientY; clearTimeout(timer);
      el.classList.add('se-pressing');
      timer = setTimeout(fire, 520);
    });
    el.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => el.addEventListener(t, cancel));
    el.addEventListener('contextmenu', e => { e.preventDefault(); if (Date.now() - fired > 800) fire(); });
    // il "click" del dito che si alza dopo la pressione lunga non apre il riepilogo
    el.addEventListener('click', e => { if (Date.now() - fired < 800) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    return el;
  }

  window.SessionEdit = { open, attach };
})();
