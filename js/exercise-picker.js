/* GymFlow — selettore esercizi stile iOS: ricerca, chip per muscolo, lista raggruppata. App.pickExercise({multi,title,selected,onPick})
   Stili in css/plan.css (prefisso plan-pk-). */
(function () {
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  function pickExercise(opts) {
    opts = opts || {};
    const { h, icon } = App;
    const multi = opts.multi !== false;
    const sel = new Set(Array.isArray(opts.selected) ? opts.selected : []);
    let query = '', muscle = null, handle = null, confirmBtn = null;

    const clearBtn = h('button', { class: 'plan-pk-clear hidden', type: 'button', 'aria-label': 'Cancella ricerca', html: icon('x', 14), onClick: () => { search.value = ''; query = ''; clearBtn.classList.add('hidden'); renderList(); search.focus(); } });
    const search = h('input', {
      class: 'input', type: 'search', placeholder: 'Cerca esercizio', 'aria-label': 'Cerca esercizio', enterkeyhint: 'search',
      autocomplete: 'off', onInput: e => { query = norm(e.target.value); clearBtn.classList.toggle('hidden', !e.target.value); renderList(); listEl.scrollTop = 0; },
      onKeydown: e => { if (e.key === 'Enter') { e.preventDefault(); search.blur(); } }
    });
    const chipsEl = h('div', { class: 'plan-pk-chips', role: 'group', 'aria-label': 'Filtra per muscolo' });
    const listEl = h('div', { class: 'plan-pk-list' });
    const rows = new Map();

    function renderChips() {
      chipsEl.innerHTML = '';
      const mk = (label, val) => h('button', {
        class: 'chip' + (muscle === val ? ' active' : ''), type: 'button', 'aria-pressed': muscle === val ? 'true' : 'false',
        onClick: ev => { if (muscle === val) return; muscle = val; App.haptic && App.haptic(6); renderChips(); renderList(); listEl.scrollTop = 0; try { chipsEl.querySelector('.chip.active').scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (e) { } void ev; }
      }, label);
      chipsEl.append(mk('Tutti', null));
      (window.GF_MUSCLES || []).forEach(m => chipsEl.append(mk(m, m)));
    }

    function updateConfirm() {
      if (!confirmBtn) return;
      confirmBtn.textContent = sel.size ? (sel.size === 1 ? 'Aggiungi 1 esercizio' : `Aggiungi ${sel.size} esercizi`) : 'Aggiungi';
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
      chk.classList.toggle('on', on);
      if (pop && on) { chk.classList.remove('pop'); void chk.offsetWidth; chk.classList.add('pop'); }
    }

    function row(ex) {
      const on = sel.has(ex.id);
      const btn = h('button', { class: 'list-item plan-pk-item' + (on ? ' on' : ''), type: 'button', 'aria-pressed': multi ? (on ? 'true' : 'false') : null, onClick: () => toggle(ex.id) },
        h('span', { class: 'li-icon plan-pk-ic', html: App.exIcon(ex, 20) }),
        h('div', { class: 'li-main' },
          h('div', { class: 'li-title' }, h('span', { class: 'plan-pk-name' }, ex.name), ex.custom ? h('span', { class: 'badge plan-pk-own' }, 'Tuo') : null),
          h('div', { class: 'li-sub' }, [ex.muscle, ex.equipment].filter(Boolean).join(' · '), ex.timed ? h('span', { class: 'plan-pk-timed', title: 'A tempo', html: icon('timer', 13) }) : null)),
        multi ? h('span', { class: 'plan-pk-check' + (on ? ' on' : ''), html: icon('check', 14) })
          : h('span', { class: 'li-trailing plan-plus', html: icon('plus', 18) }));
      rows.set(ex.id, btn);
      if (!ex.custom) return btn;
      // esercizio creato da te: si può eliminare (cestino a destra)
      const del = h('button', { class: 'icon-btn plan-pk-del', type: 'button', 'aria-label': 'Elimina ' + ex.name, title: 'Elimina esercizio', html: icon('trash', 17), onClick: e => { e.stopPropagation(); deleteCustom(ex); } });
      return h('div', { class: 'plan-pk-own-row' }, btn, del);
    }

    /** elimina un esercizio creato dall'utente: sparisce dall'elenco e dalle schede; lo storico resta leggibile */
    function deleteCustom(ex) {
      const routines = (Store.state.routines || []).filter(r => (r.exercises || []).some(x => x.exId === ex.id));
      const msg = routines.length
        ? `“${ex.name}” verrà tolto anche da ${routines.length === 1 ? 'una scheda' : routines.length + ' schede'} (${routines.map(r => r.name || 'Senza nome').slice(0, 3).join(', ')}). Gli allenamenti già fatti restano nello storico.`
        : `“${ex.name}” sparirà dall'elenco. Gli allenamenti già fatti restano nello storico.`;
      App.confirm({ title: 'Eliminare l\'esercizio?', message: msg, confirmLabel: 'Elimina', danger: true }).then(ok => {
        if (!ok) return;
        const own = (Store.state.customExercises || []).find(x => x.id === ex.id);
        if (own) own.hidden = true;                       // resta per lo storico, ma non compare più
        routines.forEach(r => { r.exercises = r.exercises.filter(x => x.exId !== ex.id); });
        sel.delete(ex.id);
        Store.save('change');
        renderList(); if (typeof updateConfirm === 'function') updateConfirm();
        App.toast('Esercizio eliminato', { kind: 'success' });
      });
    }

    function renderList() {
      listEl.innerHTML = ''; rows.clear();
      let items = [];
      try { items = Store.allExercises(); } catch (e) { items = window.GF_EXERCISES || []; }
      items = items.filter(e => e && e.id && !e.hidden && (!muscle || e.muscle === muscle) && (!query || norm(e.name + ' ' + e.muscle + ' ' + e.equipment).includes(query)));
      items.sort((a, b) => (b.custom ? 1 : 0) - (a.custom ? 1 : 0) || String(a.name).localeCompare(String(b.name), 'it'));
      if (!items.length) {
        listEl.append(h('div', { class: 'empty plan-pk-empty' },
          h('div', { class: 'empty-icon', html: icon('search', 24) }),
          h('div', { class: 'empty-title' }, 'Nessun esercizio trovato'),
          h('div', {}, 'Prova un’altra parola o crealo tu.'),
          h('button', { class: 'btn tinted sm', type: 'button', onClick: openCreate }, h('span', { class: 'icon', html: icon('plus', 16) }), 'Crea “' + (search.value.trim() || 'nuovo esercizio') + '”')));
        return;
      }
      // lista raggruppata (stile Impostazioni iOS): con "Tutti" e senza ricerca, un gruppo per muscolo; i tuoi esercizi in cima
      const groups = [];
      if (!muscle && !query) {
        const own = items.filter(e => e.custom);
        if (own.length) groups.push(['I tuoi esercizi', own]);
        const order = window.GF_MUSCLES || [];
        const by = {};
        items.filter(e => !e.custom).forEach(e => { (by[e.muscle] = by[e.muscle] || []).push(e); });
        Object.keys(by).sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)).forEach(m => groups.push([m, by[m]]));
      } else {
        groups.push([query ? (items.length === 1 ? '1 risultato' : items.length + ' risultati') : muscle, items]);
      }
      groups.forEach(([label, arr]) => {
        listEl.append(h('div', { class: 'plan-pk-group' },
          h('div', { class: 'plan-pk-gl' }, h('span', {}, label), h('span', { class: 'num' }, String(arr.length))),
          h('div', { class: 'list plan-pk-rows' }, arr.map(row))));
      });
    }

    function openCreate() {
      const muscles = window.GF_MUSCLES || [];
      const equip = window.GF_EQUIPMENT || ['Bilanciere', 'Manubri', 'Macchina', 'Cavi', 'Corpo libero', 'Kettlebell', 'Elastico', 'Altro'];
      const name = h('input', { class: 'input', placeholder: 'Es. Curl al cavo singolo', value: search.value.trim(), maxlength: 60, enterkeyhint: 'done' });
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
              search.value = ''; query = ''; clearBtn.classList.add('hidden');
              if (!multi) { finishSingle(ex.id); return; }
              sel.add(ex.id); renderList(); updateConfirm();
              App.toast('Esercizio creato', { kind: 'success' });
            }
          },
          { label: 'Annulla', kind: 'ghost' }
        ]
      });
      setTimeout(() => name.focus(), 350);
    }

    const body = h('div', { class: 'plan-pk' },
      h('div', { class: 'plan-pk-head' },
        h('div', { class: 'plan-pk-search' }, h('span', { class: 'plan-pk-search-ico', html: icon('search', 18) }), search, clearBtn),
        chipsEl),
      listEl,
      h('button', { class: 'btn ghost block plan-pk-create', type: 'button', onClick: openCreate }, h('span', { class: 'icon', html: icon('plus', 18) }), 'Crea un esercizio nuovo'));

    const actions = multi ? [{
      label: 'Aggiungi', kind: 'primary', onClick: () => { const ids = [...sel]; if (!ids.length) return false; if (opts.onPick) opts.onPick(ids); }
    }, { label: 'Annulla', kind: 'ghost' }] : [{ label: 'Chiudi', kind: 'ghost' }];

    handle = App.sheet({ title: opts.title || (multi ? 'Aggiungi esercizi' : 'Scegli esercizio'), body, actions });
    if (multi) confirmBtn = handle.el.querySelector('.sheet-actions .btn.primary');
    handle.el.classList.add('plan-pk-sheet');
    renderChips(); renderList(); updateConfirm();
    return handle;
  }

  window.App.pickExercise = pickExercise;
})();
