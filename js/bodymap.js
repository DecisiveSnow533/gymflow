/* GymFlow - sagoma del corpo con i muscoli evidenziati (scritto dall'agente BODY)
   window.BodyMap = { compute(entries, onlyExId), card(entries, opts), svg(levels), GROUPS }
   Le regioni sono <path data-muscle="..."> con il livello 0..1 in --t (css/bodymap.css). Metà destra disegnata a mano, la sinistra è lo specchio. */
(function () {
  'use strict';

  const GROUPS = ['Petto', 'Schiena', 'Spalle', 'Bicipiti', 'Tricipiti', 'Avambracci', 'Quadricipiti', 'Femorali', 'Glutei', 'Polpacci', 'Addome', 'Cardio', 'Corpo intero'];
  const NO_REST = { 'Cardio': 1, 'Corpo intero': 1 };   // fuori dalla riga "Non allenati" e dal massimo della sagoma

  // contributo ai sinergici per ogni serie del muscolo primario
  const SYN = {
    'Petto': { 'Tricipiti': .45, 'Spalle': .35 },
    'Schiena': { 'Bicipiti': .45, 'Avambracci': .3, 'Spalle': .2 },
    'Spalle': { 'Tricipiti': .3 },
    'Bicipiti': { 'Avambracci': .3 },
    'Tricipiti': { 'Spalle': .15 },
    'Quadricipiti': { 'Glutei': .4, 'Polpacci': .1 },
    'Femorali': { 'Glutei': .4, 'Polpacci': .15 },
    'Glutei': { 'Femorali': .35, 'Quadricipiti': .25 }
  };

  /* ---------------- calcolo ---------------- */
  function muscleOf(exId) {
    try { return (window.Store && Store.exercise(exId) || {}).muscle; } catch (e) { return undefined; }
  }

  function compute(entries, onlyExId) {
    const val = {}, sets = {}, levels = {};
    GROUPS.forEach(g => { val[g] = 0; sets[g] = 0; });
    let total = 0;
    (entries || []).forEach(en => {
      if (!en || (onlyExId && en.exId !== onlyExId)) return;
      const n = (en.sets || []).filter(s => s && s.done !== false && s.type !== 'warmup').length;
      const m = muscleOf(en.exId);
      if (!n || !(m in val)) return;
      total += n; sets[m] += n; val[m] += n;
      if (m === 'Corpo intero') GROUPS.forEach(g => { if (g !== m && g !== 'Cardio') val[g] += .5 * n; });
      else if (SYN[m]) Object.keys(SYN[m]).forEach(g => { val[g] += SYN[m][g] * n; });
    });
    let mapMax = 0, allMax = 0;
    GROUPS.forEach(g => { allMax = Math.max(allMax, val[g]); if (!NO_REST[g]) mapMax = Math.max(mapMax, val[g]); });
    GROUPS.forEach(g => {
      const mx = NO_REST[g] ? allMax : mapMax;
      levels[g] = mx > 0 ? Math.min(1, Math.round(val[g] / mx * 1000) / 1000) : 0;
    });
    return { levels, sets, total };
  }

  /* ---------------- geometria (viewBox 0 0 200 440, metà destra; x>100) ---------------- */
  const BODY_REST =
    'C110 56 111 62 114.5 66.5 C123 69.5 135 72 146 77 C153 79.5 158 86 159 95 ' +                       // collo, trapezio, spalla
    'C160.6 114 163.5 140 165 158 C166.6 180 169.5 206 171.5 228 ' +                                     // braccio esterno
    'C173.5 238 176.5 250 175.5 261 C174.8 269 168.5 272 166.5 265.5 C163.5 255 160.5 244 158.5 233 ' +   // mano
    'C154.5 207 148.5 183 146.2 166 C144.3 142 141.3 122 140 108 L137.5 104.5 ' +                         // braccio interno, ascella
    'C136.8 118 135.5 140 133.5 158 C131.5 168 130.8 176 131.2 184 C132.5 196 136.5 206 137.5 218 ' +      // fianco
    'C138.6 228 140 238 140 246 C140 270 137.5 296 133.5 316 C132.5 326 134 340 134.4 352 ' +             // coscia, ginocchio, polpaccio
    'C134.4 372 129 390 124.5 402 C125 410 131 418 132.5 427 C133.5 434 118 438 109.5 434 ' +             // caviglia, piede
    'C107 432 108 427 108.5 424 C108.5 412 107.5 404 108 396 C107 372 104.5 352 105 336 ' +
    'C105.4 322 105.4 308 105.4 296 C104.5 276 102.2 260 100.6 247';
  const BODY_FILL = 'M99.6 44 L109.6 44 ' + BODY_REST + ' L99.6 247 Z';
  const BODY_LINE = 'M109.6 44 ' + BODY_REST;

  // blocchi del retto addominale (retto "a tartaruga")
  function ab(x1, y1, x2, y2, r, rb) {
    rb = rb || r;
    return 'M' + (x1 + 1) + ' ' + y1 + ' L' + (x2 - r) + ' ' + y1 + ' Q' + x2 + ' ' + y1 + ' ' + x2 + ' ' + (y1 + r) +
      ' L' + x2 + ' ' + (y2 - rb) + ' Q' + x2 + ' ' + y2 + ' ' + (x2 - rb) + ' ' + y2 + ' L' + (x1 + 1) + ' ' + y2 + ' Z';
  }
  const FOREARM = 'M144 160.8 C152 161.3 160 161 167.5 159.8 C169 180 172 206 175 230 C170 233 163 234 157 232.5 C153 207 147.5 183 144 161 Z';

  const FRONT = [
    ['Spalle', 'M130 79 C137 75 144 75.5 148 77.5 C156 80 162 88 162.5 97 C163 106 162.5 114 161.5 121 C154 118 146 113 139 107.5 C136 101 133 90 130 79 Z'],
    ['Petto', 'M101.4 84 C110 81.5 121 80.5 129.5 80.5 C133 90 136 98 139 107 C133 120 118 124.5 101.4 120 Z'],
    ['Addome', ab(101.4, 126, 113.5, 143, 5)],
    ['Addome', ab(101.4, 145, 114.4, 162, 5)],
    ['Addome', ab(101.4, 164, 113.5, 181, 5)],
    ['Addome', ab(101.4, 183, 111.5, 206, 5, 11)],
    ['Addome', 'M115.5 128 C123 127 130 124 134 119 L141 119 C140 135 138 150 135.5 160 C133.5 170 133 180 134 190 C135.5 198 138 208 140 221 C131 215 122 208 115.5 202 Z'],
    ['Bicipiti', 'M138.5 107.5 C146 113 154 117.5 161.5 121 C164 134 166 147 167 158 C160 159.8 152 160 144 159.2 C142.5 143 140 124 138.5 107.5 Z'],
    ['Avambracci', FOREARM],
    ['Quadricipiti', 'M121 237 C129 233 137 229 145 226 L145 250 C144 272 140 296 136.5 316.5 C130 318.5 124.5 318.5 121 317.5 C124 292 125 262 121 237 Z'],
    ['Quadricipiti', 'M108 244 C113 240 117 238.5 121 237 C125 262 124 292 121 317.5 C117 317 113.5 315.5 111 312 C112.5 290 110.5 264 108 244 Z'],
    ['Quadricipiti', 'M99 248 C102 245.5 105 244.5 108 244 C110.5 264 112.5 290 111 312 C109 316 107 318 104 318.5 L99 318.5 Z'],
    ['Polpacci', 'M104.5 326 C112 323 117 322.5 120.5 323.5 C121 350 123 376 125.5 397 C119.5 399.5 112.5 399 108 396.5 C106 372 104.5 346 104.5 326 Z'],
    ['Polpacci', 'M120.5 323.5 C126 322.5 130 322.5 135 326 L135 345 C135 365 131 384 126 398 C124 380 121.5 352 120.5 323.5 Z']
  ];

  const BACK = [
    ['Spalle', 'M140 78 C147 76 152 77 154 79 C160 83 163 90 163.5 98 C164 107 163 114 161.5 121 C154 118 146 113 139 107.5 C139 98 139.5 88 140.5 78 Z'],
    ['Schiena', 'M101.2 57 C104.5 57 107.5 58 109 60.5 C110.5 64 112 66 115 68 C124 71 134 74 140.5 77.5 C135 88 126 100 118 111.5 C112 119 106 127 101.2 136 Z'],
    ['Schiena', 'M140.5 77.5 C135 88 126 100 118 111.5 C124 108.5 131 106 138 105.5 C139.5 97 140.5 88 140.5 77.5 Z'],
    ['Schiena', 'M138 105.5 C131 106 124 108.5 118 111.5 C114.5 115.5 111.5 119.5 109 123 C110.5 143 112 165 113.5 184 C120 194 128 201 137 207 L139.5 209 L139.5 105.5 Z'],
    ['Schiena', 'M109.2 123.2 C106 127.5 103.5 131.5 101.2 136 L101.2 206 C107 203.5 111.5 196 113.5 184 C112 165 110.5 143 109.2 123.2 Z'],
    ['Tricipiti', 'M138.5 107.5 C146 113 150 115.5 152.5 117 C152 130 153 145 154 159.8 C151 160 147 160 144 159.5 C142.5 143 140 124 138.5 107.5 Z'],
    ['Tricipiti', 'M152.5 117 C155 118 158 119.5 161.5 121 C164 134 166 147 167 158 C162 159.5 158 160 154 159.8 C153 145 152 130 152.5 117 Z'],
    ['Avambracci', FOREARM],
    ['Glutei', 'M101.2 208 C108 203.5 124 203 134 209 C141 216 142 235 134 246 C124 253 110 253.5 101.2 249 Z'],
    ['Femorali', 'M116.5 253 C122 254 128 251 134 246 L142 246 C141 270 139 296 136 316 C128 318.5 121 319 116.5 318 C117.5 295 117.5 272 116.5 253 Z'],
    ['Femorali', 'M99 250 C105 254 111 254.5 116.5 253.5 C117.5 273 117.5 296 116.5 318 C112 318.5 108 317 105 313.5 L99 313.5 Z'],
    ['Polpacci', 'M120 322.5 C126 321.5 131 322.5 135.5 326 C136 345 134 364 127.5 380 C124.5 385 122 388 120 390 C120.5 366 120.5 344 120 322.5 Z'],
    ['Polpacci', 'M120 322.5 C114 321.5 109 322.5 104 326 C103 344 105.5 362 112.5 378 C115 384 117.5 388 120 391 C119.5 366 119.5 344 120 322.5 Z']
  ];

  // linee di dettaglio (non regioni): clavicole, rotule, divisione dei tricipiti ecc.
  const FRONT_LINES = [];
  const BACK_LINES = ['M101.2 100 L101.2 134'];

  const MIRROR = 'translate(200 0) scale(-1 1)';
  let uid = 0;

  function pair(d, attrs) {
    return '<path d="' + d + '"' + attrs + '/><path d="' + d + '" transform="' + MIRROR + '"' + attrs + '/>';
  }

  function figure(kind, levels) {
    const id = 'bm' + (++uid) + kind[0];
    const regs = kind === 'front' ? FRONT : BACK;
    const lines = kind === 'front' ? FRONT_LINES : BACK_LINES;
    let m = '';
    regs.forEach((r, i) => {
      const t = tOf(levels && levels[r[0]]);
      m += pair(r[1], ' class="bm-m' + (t ? ' on' : '') + '" data-muscle="' + r[0] + '" style="--t:' + t + ';--d:' + (i * 14) + 'ms"');
    });
    let l = '';
    lines.forEach(d => { l += pair(d, ' class="bm-d"'); });
    return '<svg class="bm-svg" viewBox="14 0 172 442" aria-hidden="true" focusable="false">' +
      '<defs><clipPath id="' + id + '">' + pair(BODY_FILL, '') + '</clipPath></defs>' +
      '<g class="bm-base">' + pair(BODY_FILL, '') + '<ellipse cx="100" cy="28" rx="16" ry="21"/>' +
      (kind === 'front' ? '<ellipse cx="84" cy="30.5" rx="2.4" ry="4.6"/><ellipse cx="116" cy="30.5" rx="2.4" ry="4.6"/>' : '') + '</g>' +
      '<g clip-path="url(#' + id + ')">' + m + '</g>' +
      '<g class="bm-lines">' + l + '</g>' +
      '<g class="bm-out">' + pair(BODY_LINE, '') + '<ellipse cx="100" cy="28" rx="16" ry="21"/></g>' +
      '</svg>';
  }

  // livello 0..1 -> intensità visiva: 0 resta neutro, qualsiasi valore > 0 parte da ~30%
  function tOf(level) {
    level = +level || 0;
    return level > 0 ? Math.round((0.3 + 0.7 * Math.min(1, level)) * 1000) / 1000 : 0;
  }

  /* ---------------- testo accessibile ---------------- */
  function ariaFor(levels) {
    const worked = GROUPS.filter(g => levels[g] > 0).sort((a, b) => levels[b] - levels[a]);
    if (!worked.length) return 'Nessun muscolo allenato';
    return 'Muscoli più allenati: ' + worked.slice(0, 4).map(g => g.toLowerCase()).join(', ') + '.';
  }

  /* ---------------- BodyMap.svg ---------------- */
  function svg(levels) {
    levels = levels || {};
    const el = document.createElement('div');
    el.className = 'bm-figs';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', ariaFor(levels));
    el.innerHTML =
      '<figure class="bm-fig">' + figure('front', levels) + '<figcaption class="bm-cap">Fronte</figcaption></figure>' +
      '<figure class="bm-fig">' + figure('back', levels) + '<figcaption class="bm-cap">Retro</figcaption></figure>';
    el.setLevels = function (lv) {
      lv = lv || {};
      el.querySelectorAll('.bm-m').forEach(p => {
        const t = tOf(lv[p.getAttribute('data-muscle')]);
        p.style.setProperty('--t', t);
        p.classList.toggle('on', t > 0);
      });
      el.setAttribute('aria-label', ariaFor(lv));
    };
    return el;
  }

  /* ---------------- BodyMap.card ---------------- */
  function h(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function card(entries, opts) {
    opts = opts || {};
    const st = { entries: entries || [], only: opts.filter || null };
    const root = h('section', 'bm-card');
    const head = h('div', 'bm-head');
    head.append(h('h3', 'bm-title', opts.title || 'Muscoli allenati'));
    const sub = h('p', 'bm-sub');
    head.append(sub);
    const figs = svg({});
    const legend = h('div', 'bm-legend');
    [['Non allenato', 0], ['Poco', tOf(0.05)], ['Molto', 1]].forEach(([label, t]) => {
      const it = h('span', 'bm-leg');
      const sw = h('i', 'bm-dot' + (t ? ' on' : '')); sw.style.setProperty('--t', t);
      it.append(sw, label);
      legend.append(it);
    });
    const chips = h('ul', 'bm-chips');
    const rest = h('p', 'bm-rest');
    root.append(head, figs, legend, chips, rest);

    function exName(id) {
      try { return Store.exercise(id).name || id; } catch (e) { return id; }
    }

    function draw(animate) {
      const r = compute(st.entries, st.only);
      sub.textContent = (st.only ? 'Solo: ' + exName(st.only) : 'Tutto l\'allenamento') + (r.total ? ' · ' + r.total + ' serie' : '');
      figs.setLevels(animate === false ? {} : r.levels);
      // lista dei gruppi lavorati (per carico) e dei non allenati
      chips.textContent = '';
      const worked = GROUPS.filter(g => r.levels[g] > 0).sort((a, b) => r.levels[b] - r.levels[a] || r.sets[b] - r.sets[a]);
      worked.forEach(g => {
        const li = h('li', 'bm-chip' + (r.sets[g] ? '' : ' ind'));
        const dot = h('i', 'bm-dot on'); dot.style.setProperty('--t', tOf(r.levels[g]));
        li.append(dot, g + ' · ' + (r.sets[g] ? r.sets[g] + ' serie' : 'secondario'));
        chips.append(li);
      });
      if (!worked.length) { const li = h('li', 'bm-none', 'Nessuna serie completata'); chips.append(li); }
      const none = GROUPS.filter(g => !NO_REST[g] && !(r.levels[g] > 0));
      rest.textContent = worked.length && none.length ? 'Non allenati: ' + none.join(', ') : '';
      rest.hidden = !rest.textContent;
      return r;
    }

    // primo disegno: sagoma neutra, poi i colori compaiono con la transizione quando la card è in pagina
    draw(false);
    let tries = 0;
    (function waitShown() {
      if (root.isConnected || tries++ > 60) setTimeout(() => draw(true), 90);
      else setTimeout(waitShown, 40);
    })();

    root.setFilter = function (exId) { st.only = exId || null; draw(true); return root; };
    root.setEntries = function (en) { st.entries = en || []; draw(true); return root; };
    return root;
  }

  window.BodyMap = { compute, card, svg, GROUPS };
})();
