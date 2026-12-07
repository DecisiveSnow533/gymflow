/* GymFlow — selettore esercizi: App.pickExercise({multi,title,selected,onPick}) */
(function () {
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  function pickExercise(opts) {
    opts = opts || {};
    const { h, icon } = App;
    const multi = opts.multi !== false;
    const sel = new Set(Array.isArray(opts.selected) ? opts.selected : []);
    let query = '', muscle = null, handle = null, confirmBtn = null;

    const search = h('input', {
      class: 'input', type: 'search', placeholder: 'Cerca esercizio…', 'aria-label': 'Cerca esercizio',
      autocomplete: 'off', onInput: e => { query = norm(e.target.value); renderList(); }
    });
    const chipsEl = h('div', { class: 'plan-pk-chips' });
    const listEl = h('div', { class: 'plan-pk-list' });
    const rows = new Map();

    function renderChips() {
      chipsEl.innerHTML = '';
      const mk = (label, val) => h('button', {
        class: 'chip' + (muscle === val ? ' active' : ''), type: 'button',
        onClick: () => { muscle = val; renderChips(); renderList(); listEl.scrollTop = 0; }
      }, label);
      chipsEl.append(mk('Tutti', null));
      (window.GF_MUSCLES || []).forEach(m => chipsEl.append(mk(m, m)));
    }

    function updateConfirm() {
      if (!confirmBtn) return;
      confirmBtn.textContent = sel.size ? `Aggiungi (${sel.size})` : 'Aggiungi';
      confirmBtn.disabled = !sel.size;
    }

    function finishSingle(id) {
      const fn = opts.onPick; handle && handle.close();
      if (fn) fn([id]);
    }

    function toggle(id) {
      if (!multi) { finishSingle(id); return; }
      if (sel.has(id)) sel.delete(id); else sel.add(id);
      App.haptic && App.haptic(8);
      paintRow(id, true); updateConfirm();
    }

    // aggiorna una sola riga (nessun ridisegno: il check si anima con la molla senza far lampeggiare la lista)
    function paintRow(id, pop) {
      const btn = rows.get(id); if (!btn) return;
      const on = sel.has(id), chk = btn.querySelector('.plan-pk-check');
      btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (!chk) return;
      chk.classList.toggle('on', on); chk.innerHTML = icon('check', 14);
      if (pop && on) { chk.classList.remove('pop'); void chk.offsetWidth; chk.classList.add('pop'); }
    }

    function renderList() {
      const scroll = listEl.scrollTop;
      listEl.innerHTML = ''; rows.clear();
      let items = [];
      try { items = Store.allExercises(); } catch (e) { items = window.GF_EXERCISES || []; }
      items = items.filter(e => e && e.id && (!muscle || e.muscle === muscle) && (!query || norm(e.name + ' ' + e.muscle + ' ' + e.equipment).includes(query)));
      items.sort((a, b) => (b.custom ? 1 : 0) - (a.custom ? 1 : 0) || String(a.name).localeCompare(String(b.name), 'it'));
      if (!items.length) {
        listEl.append(h('div', { class: 'plan-pk-empty' },
          h('div', { class: 'plan-pk-empty-t' }, 'Nessun esercizio trovato.'),
          h('button', { class: 'btn ghost sm', type: 'button', onClick: openCreate }, h('span', { class: 'icon', html: icon('plus', 16) }), 'Crea “' + (search.value.trim() || 'nuovo esercizio') + '”')));
        return;
      }
      const wrap = h('div', { class: 'list plan-pk-rows' });
      items.forEach(ex => {
        const on = sel.has(ex.id);
        const btn = h('button', { class: 'list-item plan-pk-item' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', onClick: () => toggle(ex.id) },
          h('span', { class: 'li-icon plan-pk-ic', html: App.exIcon(ex, 22) }),
          h('div', { class: 'li-main' },
            h('div', { class: 'li-title' }, ex.name, ex.custom ? h('span', { class: 'badge plan-pk-own' }, 'Tuo') : null),
            h('div', { class: 'li-sub' }, [ex.muscle, ex.equipment].filter(Boolean).join(' · '))),
          multi ? h('span', { class: 'plan-pk-check' + (on ? ' on' : ''), html: icon('check', 14) })
            : h('span', { class: 'li-trailing plan-plus', html: icon('plus', 18) }));
        rows.set(ex.id, btn); wrap.append(btn);
      });
      listEl.append(wrap);
      listEl.scrollTop = scroll;
    }

    function openCreate() {
      const muscles = window.GF_MUSCLES || [];
      const equip = window.GF_EQUIPMENT || ['Bilanciere', 'Manubri', 'Macchina', 'Cavi', 'Corpo libero', 'Kettlebell', 'Elastico', 'Altro'];
      const name = h('input', { class: 'input', placeholder: 'Es. Curl al cavo singolo', value: search.value.trim(), maxlength: 60 });
      const mus = h('select', { class: 'input' }, muscles.map(m => h('option', { value: m, selected: muscle === m }, m)));
      const eq = h('select', { class: 'input' }, equip.map(m => h('option', { value: m }, m)));
      const body = h('div', { class: 'plan-sheet' },
        h('label', { class: 'field' }, h('span', { class: 'label' }, 'Nome'), name),
        h('label', { class: 'field' }, h('span', { class: 'label' }, 'Gruppo muscolare'), mus),
        h('label', { class: 'field' }, h('span', { class: 'label' }, 'Attrezzo'), eq));
      App.sheet({
        title: 'Crea esercizio', body,
        actions: [
          {
            label: 'Crea', kind: 'primary', onClick: () => {
              const n = name.value.trim();
              if (!n) { App.toast('Inserisci un nome', { kind: 'error' }); name.focus(); return false; }
              const ex = { id: 'custom-' + Store.uid(), name: n, muscle: mus.value, equipment: eq.value, custom: true };
              Store.state.customExercises = Store.state.customExercises || [];
              Store.state.customExercises.push(ex);
              Store.save('change');
              search.value = ''; query = '';
              if (!multi) { finishSingle(ex.id); return; }
              sel.add(ex.id); renderList(); updateConfirm();
              App.toast('Esercizio creato');
            }
          },
          { label: 'Annulla', kind: 'ghost' }
        ]
      });
      setTimeout(() => name.focus(), 350);
    }

    const body = h('div', { class: 'plan-pk' },
      h('div', { class: 'plan-pk-head' },
        h('div', { class: 'plan-pk-search' }, h('span', { class: 'plan-pk-search-ico', html: icon('search', 20) }), search),
        chipsEl),
      listEl,
      h('button', { class: 'btn ghost block plan-pk-create', type: 'button', onClick: openCreate }, h('span', { class: 'icon', html: icon('plus', 18) }), 'Crea esercizio'));

    const actions = multi ? [{
      label: 'Aggiungi', kind: 'primary', onClick: () => { const ids = [...sel]; if (!ids.length) return false; if (opts.onPick) opts.onPick(ids); }
    }] : [{ label: 'Chiudi', kind: 'ghost' }];

    handle = App.sheet({ title: opts.title || (multi ? 'Aggiungi esercizi' : 'Scegli esercizio'), body, actions });
    if (multi) confirmBtn = handle.el.querySelector('.sheet-actions .btn.primary');
    handle.el.classList.add('plan-pk-sheet');
    renderChips(); renderList(); updateConfirm();
    return handle;
  }

  window.App.pickExercise = pickExercise;
})();
