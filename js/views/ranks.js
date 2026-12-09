/* GymFlow — vista "ranks": Rank atleta (Spotlight), classifica dei muscoli (podio + righe), mappa del corpo, livelli, come funziona.
   Stile v8 "Liquid" (prefisso rk-). Colori dei livelli SOLO dentro i badge e in piccoli accenti; il resto usa i token.
   Si apre da Progressi (#/ranks); la freccia torna indietro con App.goBack('progress'). */
(function () {
  const { h, fmt } = App;
  const R = () => window.GF_RANKS;
  const ic = (n, s) => h('span', { class: 'rk-i', 'aria-hidden': 'true', html: App.icon(n, s || 20) });
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const pts = p => fmt.num(Math.floor(p), 0);
  const need = r => Math.max(1, Math.ceil(r.nextAt - r.points));
  const badgeEl = (rank, size, cls, o) => h('span', { class: 'rk-badge' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true', html: R().badge(rank, size, o) });
  const tierVars = r => ({ '--tc': r.color, '--tc2': r.color2 });
  /** barra di avanzamento: si riempie con scaleX (solo transform) */
  function bar(p, cls, animate) {
    const fill = h('i', { class: 'rk-bar-fill' });
    const el = h('span', { class: 'rk-bar' + (cls ? ' ' + cls : ''), role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(p * 100)) }, fill);
    if (animate && !reduced()) { fill.style.transform = 'scaleX(0)'; requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transform = 'scaleX(' + p + ')'; })); }
    else fill.style.transform = 'scaleX(' + p + ')';
    return el;
  }
  const nextTxt = r => r.nextName ? 'Mancano ' + need(r) + (need(r) === 1 ? ' punto' : ' punti') + ' per ' + r.nextName : 'Livello massimo raggiunto';

  function emptyState() {
    return h('div', { class: 'empty rk-empty' },
      h('div', { class: 'empty-icon', html: App.icon('award', 26) }),
      h('div', { class: 'empty-title' }, 'Nessun rank ancora'),
      h('p', {}, 'Completa un allenamento: ogni serie fa salire il rank dei muscoli che lavori.'),
      h('div', { class: 'rk-empty-actions' },
        h('button', { class: 'btn primary', type: 'button', onClick: () => App.navigate('workout') }, ic('play', 18), h('span', {}, 'Inizia un allenamento')),
        window.GF_DEMO ? h('button', { class: 'btn ghost', type: 'button', onClick: () => { GF_DEMO.load(); App.toast('Dati di esempio caricati'); } }, 'Prova con dati di esempio') : null));
  }

  // ---------- Spotlight: Rank atleta ----------
  function hero(o, list) {
    const numEl = h('span', { class: 'rk-hero-pts num' });
    const el = h('div', { class: 'spot rk-hero' },
      h('div', { class: 'rk-hero-top' },
        badgeEl(o, 76, 'rk-hero-badge'),
        h('div', { class: 'rk-hero-text' },
          h('div', { class: 'spot-eyebrow' }, 'Rank atleta'),
          h('div', { class: 'spot-title rk-hero-name' }, o.name),
          h('div', { class: 'rk-hero-line' }, numEl, h('small', {}, ' punti di media')))),
      h('div', { class: 'rk-hero-prog' }, bar(o.progress, 'on-spot', true), h('div', { class: 'spot-sub rk-hero-next' }, nextTxt(o))),
      h('div', { class: 'spot-chips' },
        h('span', { class: 'spot-chip' }, ic('activity', 14), o.muscles + (o.muscles === 1 ? ' muscolo allenato' : ' muscoli allenati')),
        list[0] ? h('span', { class: 'spot-chip' }, ic('trophy', 14), 'Il più forte: ' + list[0].label) : null));
    requestAnimationFrame(() => App.countUp(numEl, Math.floor(o.points), { dur: 900, format: v => fmt.num(v, 0) }));
    return el;
  }

  // ---------- podio dei primi tre ----------
  function podium(top) {
    const slots = [top[1], top[0], top[2]];
    return h('div', { class: 'rk-podium' }, slots.map((m, k) => {
      if (!m) return h('div', { class: 'rk-pod rk-pod-empty', 'aria-hidden': 'true' });
      const pos = k === 1 ? 1 : k === 0 ? 2 : 3;
      return h('div', { class: 'rk-pod rk-pod-' + pos, style: Object.assign({ '--d': String(pos) }, tierVars(m.rank)) },
        badgeEl(m.rank, pos === 1 ? 64 : 50, 'rk-pod-badge'),
        h('div', { class: 'rk-pod-name' }, m.label),
        h('div', { class: 'rk-pod-rank' }, m.rank.name),
        h('div', { class: 'rk-pod-step' }, h('span', { class: 'rk-pod-pos num' }, String(pos)), h('span', { class: 'rk-pod-pts num' }, pts(m.points) + ' pt')));
    }));
  }

  function rows(rest, startPos) {
    return h('div', { class: 'list rk-list stagger' }, rest.map((m, i) => h('div', { class: 'list-item rk-row' + (i >= 8 ? ' rk-still' : ''), style: Object.assign({ '--i': String(i) }, tierVars(m.rank)) },
      h('span', { class: 'rk-pos num' }, String(startPos + i)),
      badgeEl(m.rank, 34, 'rk-row-badge'),
      h('span', { class: 'li-main' },
        h('span', { class: 'li-title' }, m.label),
        h('span', { class: 'li-sub rk-row-sub' }, h('b', {}, m.rank.name), m.rank.unranked ? ' · non classificato' : ' · ' + pts(m.points) + ' pt')),
      h('span', { class: 'rk-row-end' }, bar(m.rank.progress, 'sm', false),
        h('span', { class: 'rk-row-next' }, m.rank.nextName ? 'mancano ' + need(m.rank) : 'Max')))));
  }

  // ---------- classifica con filtro Tutti / Busto / Gambe ----------
  function board(all) {
    const AREA = R().AREA;
    const FILTERS = [['all', 'Tutti'], ['busto', 'Busto'], ['gambe', 'Gambe']];
    let cur = 'all';
    const seg = h('div', { class: 'segmented rk-seg', role: 'tablist', 'aria-label': 'Filtra i muscoli' });
    const body = h('div', { class: 'rk-board' });
    function draw(animate) {
      seg.replaceChildren(...FILTERS.map(([k, l], i) => h('button', { type: 'button', role: 'tab', class: cur === k ? 'active' : '', 'aria-selected': cur === k ? 'true' : 'false', onClick: () => { if (cur !== k) { cur = k; App.haptic && App.haptic(6); draw(true); } } }, l)));
      seg.style.setProperty('--i', String(FILTERS.findIndex(f => f[0] === cur)));
      const items = cur === 'all' ? all : all.filter(m => AREA[cur].indexOf(m.muscleId) >= 0);
      body.replaceChildren();
      body.classList.remove('rk-swap'); if (animate && !reduced()) { void body.offsetWidth; body.classList.add('rk-swap'); }
      if (!items.length) { body.append(h('div', { class: 'card pad rk-none' }, ic('info', 18), h('span', {}, 'Nessun muscolo allenato in questa zona.'))); return; }
      body.append(podium(items.slice(0, 3)));
      if (items.length > 3) body.append(rows(items.slice(3), 4));
    }
    draw(false);
    return h('section', { class: 'rk-sect' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, 'Classifica'), h('span', { class: 'rk-sect-sub' }, 'I tuoi muscoli')),
      seg, body);
  }

  // ---------- mappa dei rank: sagoma fronte/retro, ogni muscolo del colore del suo livello (Legno = non classificato) ----------
  function bodyMap(all) {
    const BM = window.BodyMap;
    if (!BM || !BM.svg) return null;
    const by = {};
    all.forEach(m => { by[m.muscleId] = m; });
    const entry = g => by[g] || { muscleId: g, label: g, points: 0, rank: R().rankFor(0) };
    const figs = BM.svg({}, {
      fill: g => (g === 'Cardio' || g === 'Corpo intero') ? null : { color: entry(g).rank.color, color2: entry(g).rank.color2 },
      label: 'Mappa dei rank: ' + all.filter(m => m.muscleId !== 'Cardio').map(m => m.label + ' ' + m.rank.name).join(', ')
    });
    figs.classList.add('rk-figs');
    const caps = figs.querySelectorAll('.bm-fig');
    ['Fronte', 'Retro'].forEach((c, i) => { if (caps[i]) caps[i].append(h('figcaption', { class: 'bm-cap' }, c)); });

    // toccando un muscolo: si ingrandisce appena, gli altri si schiariscono, e sotto compare il suo rank
    const info = h('div', { class: 'rk-map-info', 'aria-live': 'polite', hidden: true });
    BM.selectable(figs, g => {
      if (!g) { info.hidden = true; info.replaceChildren(); return; }
      const m = entry(g);
      info.hidden = false;
      info.replaceChildren(badgeEl(m.rank, 28, 'rk-map-badge'),
        h('span', { class: 'rk-map-text' }, h('b', {}, m.label),
          h('span', {}, m.rank.unranked ? m.rank.name + ' · non classificato' : m.rank.name + ' · ' + pts(m.points) + ' pt')));
      info.classList.remove('rk-map-swap'); if (!reduced()) { void info.offsetWidth; info.classList.add('rk-map-swap'); }
    });

    return h('section', { class: 'rk-sect rv' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, 'Il tuo corpo'), h('span', { class: 'rk-sect-sub' }, 'Colore del rank')),
      h('div', { class: 'card rk-map' }, figs, info));
  }

  // ---------- livelli: un percorso verticale. Il tuo livello è aperto con i tre gradini (III → II → I) e dove sei;
  //            gli altri sono una riga sola (badge, nome, "da N punti"); toccandoli si aprono (uno alla volta) ----------
  function ladder(o) {
    const T = R().TIERS;
    let open = -1;
    const items = [];

    // tre segmenti (III, II, I): pieni se superati, il tuo riempito a metà, poi i punti di ciascun gradino
    function stepsBody(i, state) {
      const t = T[i], next = T[i + 1];
      if (t.unranked) return h('p', { class: 'rk-lv-note' }, 'Sotto ' + fmt.num(next.min, 0) + ' punti un muscolo non ha ancora un rank. Allenalo per arrivare a ' + next.name + ' III.');
      if (!next) return h('p', { class: 'rk-lv-note' }, state === 'here' ? 'Sei al livello più alto. Complimenti!' : 'Il livello più alto: niente gradini, solo la corona.');
      const st = R().steps(i);
      const segs = h('div', { class: 'rk-lv-segs' }, st.map(s => {
        const cur = state === 'here' && o.div === s.div;
        const full = state === 'done' || (state === 'here' && s.div > o.div);
        return h('div', { class: 'rk-lv-seg' + (cur ? ' on' : '') + (full ? ' got' : '') },
          bar(full ? 1 : cur ? o.progress : 0, 'rk-lv-bar', cur),
          h('span', { class: 'rk-lv-step num' }, h('b', {}, ['', 'I', 'II', 'III'][s.div]), h('span', {}, fmt.num(s.at, 0) + ' pt')));
      }));
      const foot = state === 'here' ? nextTxt(o)
        : state === 'done' ? 'Superato: hai già ' + pts(o.points) + ' punti di media.'
        : 'Ti mancano ' + fmt.num(Math.max(1, Math.ceil(t.min - o.points)), 0) + ' punti per arrivarci.';
      return h('div', {}, segs, h('p', { class: 'rk-lv-note' }, foot));
    }

    function setOpen(i) {
      open = i;
      items.forEach((it, k) => {
        const on = k === open;
        it.el.classList.toggle('open', on);
        it.btn.setAttribute('aria-expanded', on ? 'true' : 'false');
        if (on && !it.body.firstChild) it.body.append(stepsBody(k, it.state));
        it.body.hidden = !on;
      });
    }

    const list = h('div', { class: 'card rk-path', role: 'list' }, T.map((t, i) => {
      const state = o.tier === i ? 'here' : o.tier > i ? 'done' : 'todo';
      const r = R().rankFor(t.min);
      const sub = t.unranked ? 'Non classificato · 0–' + fmt.num(T[i + 1].min - 1, 0) + ' punti'
        : !T[i + 1] ? 'Da ' + fmt.num(t.min, 0) + ' punti · livello massimo'
        : 'Da ' + fmt.num(t.min, 0) + ' punti';
      const body = h('div', { class: 'rk-lv-body', hidden: true });
      const btn = h('button', { class: 'rk-lv-head', type: 'button', 'aria-expanded': 'false', onClick: () => { App.haptic && App.haptic(6); setOpen(open === i ? -1 : i); } },
        h('span', { class: 'rk-lv-dot' }, badgeEl(r, 40, '', { plain: true })),
        h('span', { class: 'rk-lv-main' },
          h('span', { class: 'rk-lv-name' }, t.name, state === 'here' ? h('span', { class: 'rk-tier-you' }, 'Tu') : null,
            state === 'done' ? h('span', { class: 'rk-lv-ok', title: 'Superato', html: App.icon('check', 12) }) : null),
          h('span', { class: 'rk-lv-sub num' }, state === 'here' && !t.unranked && T[i + 1] ? o.name + ' · ' + pts(o.points) + ' punti' : sub)),
        h('span', { class: 'rk-lv-chev', 'aria-hidden': 'true', html: App.icon('chevron-down', 18) }));
      const el = h('div', { class: 'rk-lv ' + state + (i === 0 ? ' first' : '') + (i === T.length - 1 ? ' last' : ''), role: 'listitem', style: tierVars(r) }, btn, body);
      items.push({ el, btn, body, state });
      return el;
    }));
    setOpen(o.tier);   // all'inizio è aperto il tuo livello
    return h('section', { class: 'rk-sect rv' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, 'Livelli'), h('span', { class: 'rk-sect-sub' }, 'Tocca per i gradini')),
      list,
      h('p', { class: 'rk-ladder-note' }, 'Ogni livello ha tre gradini: III, poi II, poi I.'));
  }

  function howTo() {
    const row = (icn, title, sub) => h('div', { class: 'list-item' }, h('span', { class: 'li-icon accent', html: App.icon(icn, 18) }), h('span', { class: 'li-main' }, h('span', { class: 'li-title' }, title), h('span', { class: 'li-sub' }, sub)));
    return h('section', { class: 'rk-sect rv' },
      h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, 'Come funziona')),
      h('div', { class: 'list rk-how' },
        row('dumbbell', 'Ogni serie conta', '1 punto al muscolo principale, mezzo ai secondari.'),
        row('flame', 'Più pesante, più punti', 'Vicino al tuo massimo la serie vale fino a 1,25.'),
        row('calendar', 'Premio costanza', '+2 a settimana per ogni muscolo allenato bene, +1 se anche la scorsa.'),
        row('trophy', '+3 per ogni record', 'Quando batti il tuo meglio in un esercizio.')),
      h('p', { class: 'rk-foot' }, 'Il riscaldamento non conta. Sotto i 10 punti un muscolo è Legno, cioè non classificato. Il Rank atleta è la media dei muscoli allenati e dei grandi gruppi.'));
  }

  function friends() {
    return h('div', { class: 'card rk-friends rv' },
      h('span', { class: 'li-icon', html: App.icon('lock', 18) }),
      h('span', { class: 'rk-friends-text' }, h('b', {}, 'Classifica amici'), h('span', {}, 'Arriva con gli account: potrai sfidare i tuoi amici.')));
  }

  App.registerView('ranks', {
    render(container) {
      const head = h('header', { class: 'page-head rk-head' },
        h('div', { class: 'page-head-text' },
          h('button', { class: 'rk-back', type: 'button', 'aria-label': 'Indietro', onClick: () => App.goBack('progress') }, ic('chevron-left', 20), h('span', {}, 'Progressi')),
          h('h1', { class: 'large-title' }, 'Rank')));
      const body = h('div', { class: 'rk-body' });
      container.append(head, body);
      let sig = '';
      const sigOf = () => R() ? R().list().map(m => m.muscleId + m.points).join() : '';
      function draw() {
        sig = sigOf();
        body.replaceChildren();
        if (!R()) { body.append(h('div', { class: 'empty' }, 'Rank non disponibili.')); return; }
        const list = R().list(), o = R().overall();
        if (!list.length) { body.append(emptyState()); return; }
        const all = R().list(null, true);
        body.append(hero(o, list), board(all));
        const map = bodyMap(all);
        if (map) body.append(map);
        body.append(ladder(o), howTo(), friends());
      }
      draw();
      let raf = 0;
      const off = Store.on((s, reason) => {
        if (reason === 'active' || sigOf() === sig) return;   // ridisegna solo se i punti cambiano (non per tema, accento...)
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => { if (!body.isConnected) return; const y = window.scrollY; draw(); if (y) window.scrollTo(0, y); });
      });
      return () => { off(); cancelAnimationFrame(raf); };
    }
  });
})();
