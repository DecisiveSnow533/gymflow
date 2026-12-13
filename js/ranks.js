/* GymFlow — Rank dei muscoli (5.2).
   Punti per muscolo calcolati da TUTTO lo storico (funzione pura dello stato, niente dati salvati: vale anche per il passato e per la demo).
   Regole "v2" (intensità, volume utile, costanza, record): vedi il commento sopra compute().
   8 livelli, ciascuno con 3 divisioni III → II → I (tranne Leggenda). Rank atleta = media dei punti dei muscoli allenati + grandi gruppi.
   window.GF_RANKS = { TIERS, MUSCLES, scores(state?), rankFor(points), list(state?), overall(state?), rankUps(sessionId), badge(rank, size) } */
(function () {
  'use strict';

  const TIERS = [
    // Legno = non classificato: muscoli mai allenati o sotto i 10 punti (niente gradini)
    { id: 'legno', name: 'Legno', min: 0, color: '#D6A574', color2: '#7A4B26', unranked: true },
    { id: 'ferro', name: 'Ferro', min: 10, color: '#A3A9B1', color2: '#4D535B' },
    { id: 'bronzo', name: 'Bronzo', min: 40, color: '#E7A275', color2: '#8B4A26' },
    { id: 'argento', name: 'Argento', min: 120, color: '#E4E9EF', color2: '#7F8A97' },
    { id: 'oro', name: 'Oro', min: 280, color: '#FFDC7A', color2: '#C4850C' },
    { id: 'platino', name: 'Platino', min: 550, color: '#7BE8D6', color2: '#16827E' },
    { id: 'diamante', name: 'Diamante', min: 950, color: '#B5ECFF', color2: '#3A72E6' },
    { id: 'maestro', name: 'Maestro', min: 1500, color: '#D2A8FF', color2: '#6532CC' },
    { id: 'leggenda', name: 'Leggenda', min: 2300, color: '#FFC94D', color2: '#F0384B' }
  ];
  const ROMAN = { 3: 'III', 2: 'II', 1: 'I', 0: '' };

  // muscoli con un rank (come GF_MUSCLES, senza "Corpo intero" che si divide tra i grandi gruppi)
  const MUSCLES = ['Petto', 'Schiena', 'Spalle', 'Bicipiti', 'Tricipiti', 'Avambracci', 'Quadricipiti', 'Femorali', 'Glutei', 'Polpacci', 'Addome', 'Cardio'];
  // grandi gruppi: contano sempre nel Rank atleta (anche a zero), così allenare solo il petto non basta
  const BIG = ['Petto', 'Schiena', 'Spalle', 'Quadricipiti', 'Femorali', 'Glutei'];
  const NOT_OVERALL = { 'Cardio': 1 };
  const AREA = {
    busto: ['Petto', 'Schiena', 'Spalle', 'Bicipiti', 'Tricipiti', 'Avambracci', 'Addome'],
    gambe: ['Quadricipiti', 'Femorali', 'Glutei', 'Polpacci']
  };

  // muscoli secondari per muscolo principale (0,5 punti a serie)
  const SECONDARY = {
    'Petto': ['Tricipiti', 'Spalle'],
    'Schiena': ['Bicipiti'],
    'Spalle': ['Tricipiti'],
    'Bicipiti': ['Avambracci'],
    'Quadricipiti': ['Glutei'],
    'Femorali': ['Glutei'],
    'Glutei': ['Femorali']
  };
  // eccezioni per esercizio (multiarticolari che il catalogo mette sotto un solo muscolo)
  const EX = {
    'stacco-da-terra': { p: ['Schiena', 'Femorali'], s: ['Glutei', 'Avambracci'] },
    'stacco-rumeno': { p: ['Femorali'], s: ['Glutei', 'Schiena'] },
    'stacco-rumeno-manubri': { p: ['Femorali'], s: ['Glutei', 'Schiena'] },
    'stacco-gamba-tesa': { p: ['Femorali'], s: ['Glutei', 'Schiena'] },
    'face-pull': { p: ['Schiena'], s: ['Spalle'] },
    'shrug-manubri': { p: ['Schiena'], s: ['Avambracci'] },
    'hyperextension': { p: ['Schiena'], s: ['Glutei', 'Femorali'] },
    'dip-petto': { p: ['Petto'], s: ['Tricipiti', 'Spalle'] },
    'farmer-walk': { p: ['Avambracci'], s: ['Spalle', 'Addome'] }
  };
  const FULL_BODY = ['Quadricipiti', 'Glutei', 'Schiena', 'Spalle', 'Addome'];

  const exMap = {};
  function musclesOf(exId) {
    if (EX[exId]) return EX[exId];
    let m;
    try { m = (window.Store && Store.exercise(exId) || {}).muscle; } catch (e) { m = undefined; }
    if (m === 'Corpo intero') return { p: [], s: FULL_BODY };
    if (!m || MUSCLES.indexOf(m) < 0) return { p: [], s: [] };
    return { p: [m], s: SECONDARY[m] || [] };
  }
  // la cache delle mappature si azzera con la cache dei punti (gli esercizi personali possono cambiare muscolo)
  function mus(exId) { return exMap[exId] || (exMap[exId] = musclesOf(exId)); }

  /* ---------------- punti ---------------- */
  const est1RM = (w, r) => (window.Store ? Store.est1RM(w, r) : (!w || !r ? 0 : r === 1 ? w : w * (1 + r / 30)));
  /* Punti v2 — contano QUALITÀ e COSTANZA, non solo quante serie fai:
     - serie: 1 punto al muscolo principale, 0,5 ai secondari, moltiplicato per l'INTENSITÀ della serie rispetto al tuo meglio
       precedente in quell'esercizio (carico stimato, ripetizioni a corpo libero o durata): ×0,6 (serie leggera) … ×1,25 (al tuo
       massimo). La prima volta che fai un esercizio vale ×1;
     - volume utile: in una settimana, per ogni muscolo, oltre 15 punti di serie quelli in più valgono solo un quarto;
     - costanza: +2 per ogni settimana in cui un muscolo prende almeno 4 punti, +1 in più se anche la settimana prima;
     - record: +3 ai muscoli principali (una volta per esercizio per allenamento, dalla seconda volta; stesse regole di
       Store.sessionPRs: forza stimata che batte la migliore, "Peso massimo" e "Più ripetizioni" da soli non contano). */
  const WEEK_CAP = 15, CAP_REST = 0.25, WEEK_MIN = 4, WEEK_BONUS = 2, STREAK_BONUS = 1, PR_BONUS = 3;
  const intensity = ratio => (!ratio || !isFinite(ratio)) ? 1 : Math.max(0.6, Math.min(1.25, 0.6 + (ratio - 0.6) * 1.6));
  const weekOf = d => { try { return +Store.startOfWeek(new Date(d)); } catch (e) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return +x; } };
  /** calcolo in un solo passaggio cronologico. skipId = sessione da ignorare (per i rank-up) */
  function compute(sessions, skipId, until) {
    const pts = {}; MUSCLES.forEach(m => { pts[m] = 0; });
    const best = {};   // exId -> {e1, bw, sec, r (fatto a ripetizioni), t (fatto a tempo)}
    const asc = (sessions || []).filter(s => s && s.id !== skipId && Array.isArray(s.entries) && (!until || String(s.date) <= until)).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    let wk = null, raw = {}, lastActive = {};          // settimana in corso, punti grezzi per muscolo, ultima settimana "attiva" per muscolo
    const closeWeek = () => {
      if (wk === null) return;
      for (const g in raw) {
        const r = raw[g];
        pts[g] += Math.min(r, WEEK_CAP) + Math.max(0, r - WEEK_CAP) * CAP_REST;
        if (r >= WEEK_MIN) {
          pts[g] += WEEK_BONUS;
          if (lastActive[g] === wk - 7 * 864e5 || (lastActive[g] && wk - lastActive[g] < 8 * 864e5)) pts[g] += STREAK_BONUS;
          lastActive[g] = wk;
        }
      }
      raw = {};
    };
    const add = (g, v) => { raw[g] = (raw[g] || 0) + v; };
    asc.forEach(s => {
      const w = weekOf(s.date);
      if (w !== wk) { closeWeek(); wk = w; }
      const recs = {};
      s.entries.forEach(e => {
        if (!e || !Array.isArray(e.sets)) return;
        const m = mus(e.exId);
        const b = best[e.exId] || (best[e.exId] = { e1: 0, bw: 0, sec: 0, r: false, t: false });
        // il "meglio precedente" è quello degli allenamenti PRIMA: lo si aggiorna a fine allenamento
        const nb = { e1: b.e1, bw: b.bw, sec: b.sec, r: b.r, t: b.t };
        e.sets.forEach(x => {
          if (!x || x.done === false || x.type === 'warmup') return;
          let f = 1;
          if (x.sec && !x.reps) {
            if (b.t && b.sec) f = intensity(x.sec / b.sec);
            if (b.t && x.sec > b.sec) recs[e.exId] = 1;
            nb.t = true; nb.sec = Math.max(nb.sec, x.sec);
          } else if (x.reps) {
            if (x.weight) {
              const v = est1RM(x.weight, x.reps);
              if (b.r && b.e1) f = intensity(v / b.e1);
              if (b.r && (window.Store && Store.beats ? Store.beats(v, b.e1) : v > b.e1 + 1e-6)) recs[e.exId] = 1;   // 5.3.2: forza stimata bilanciata (+0,25%), il solo peso più alto non è un record
              nb.e1 = Math.max(nb.e1, v);
            } else {
              if (b.r && b.bw) f = intensity(x.reps / b.bw);
              if (b.r && x.reps > b.bw) recs[e.exId] = 1;
              nb.bw = Math.max(nb.bw, x.reps);
            }
            nb.r = true;
          }
          m.p.forEach(g => add(g, f));
          m.s.forEach(g => add(g, f * 0.5));
        });
        best[e.exId] = nb;
      });
      Object.keys(recs).forEach(id => mus(id).p.forEach(g => { pts[g] += PR_BONUS; }));
    });
    closeWeek();
    for (const g in pts) pts[g] = Math.round(pts[g] * 10) / 10;
    return pts;
  }

  // cache: chiave economica (n. allenamenti, primo/ultimo, carico e serie totali, esercizi personali)
  let cache = { st: null, key: '', pts: null, ups: {} };
  function keyOf(st) {
    const ss = st.sessions || [];
    let v = 0, n = 0;
    for (let i = 0; i < ss.length; i++) { const s = ss[i]; v += +s.volume || 0; n += (s.entries || []).length; }
    return ss.length + '|' + (ss[0] && ss[0].id) + '|' + (ss[ss.length - 1] && ss[ss.length - 1].id) + '|' + Math.round(v) + '|' + n + '|' + (st.customExercises || []).length;
  }
  function stateOf(state) { return state || (window.Store && Store.state) || { sessions: [] }; }
  function fresh(st) {
    const k = keyOf(st);
    if (cache.st !== st || cache.key !== k) {
      for (const id in exMap) delete exMap[id];
      cache = { st, key: k, pts: compute(st.sessions), ups: {} };
    }
    return cache;
  }
  /** {Petto: 132.5, ...} */
  function scores(state) { return Object.assign({}, fresh(stateOf(state)).pts); }

  /* ---------------- rank ---------------- */
  function tierIndex(points) {
    let i = 0;
    for (let k = 0; k < TIERS.length; k++) if (points >= TIERS[k].min) i = k;
    return i;
  }
  function rankFor(points) {
    points = Math.max(0, +points || 0);
    const ti = tierIndex(points), t = TIERS[ti], next = TIERS[ti + 1];
    const base = { tierId: t.id, tierName: t.name, tier: ti, points, color: t.color, color2: t.color2, unranked: !!t.unranked };
    if (t.unranked) return Object.assign(base, { div: 0, name: t.name, min: t.min, nextName: next.name + ' III', nextAt: next.min, progress: Math.max(0, Math.min(1, (points - t.min) / (next.min - t.min))) });
    if (!next) return Object.assign(base, { div: 0, name: t.name, min: t.min, nextName: null, nextAt: null, progress: 1 });
    const step = (next.min - t.min) / 3;
    const d = Math.min(2, Math.floor((points - t.min) / step));   // 0,1,2 -> III, II, I
    const div = 3 - d, lo = t.min + d * step, hi = d === 2 ? next.min : t.min + (d + 1) * step;
    const nextName = d === 2 ? next.name + (next.id === 'leggenda' ? '' : ' III') : t.name + ' ' + ROMAN[div - 1];
    return Object.assign(base, { div, name: t.name + ' ' + ROMAN[div], min: lo, nextName, nextAt: hi, progress: Math.max(0, Math.min(1, (points - lo) / (hi - lo))) });
  }
  /** gradini di un livello: [{div, name, at}] (Legno e Leggenda: uno solo) */
  function steps(ti) {
    const t = TIERS[ti], next = TIERS[ti + 1];
    if (t.unranked || !next) return [{ div: 0, name: t.name, at: t.min }];
    const step = (next.min - t.min) / 3;
    return [3, 2, 1].map((div, d) => ({ div, name: t.name + ' ' + ROMAN[div], at: Math.round(t.min + d * step) }));
  }
  /** valore crescente per confrontare due rank (livello e divisione) */
  const order = r => r.tier * 3 + (r.div ? 3 - r.div : 0);

  /** muscoli allenati dal più forte: [{muscleId, label, points, rank}]. withIdle = anche quelli a zero (Legno; Cardio solo se allenato) */
  function list(state, withIdle) {
    const pts = fresh(stateOf(state)).pts;
    return MUSCLES.filter(m => pts[m] > 0 || (withIdle && m !== 'Cardio'))
      .map(m => ({ muscleId: m, label: m, points: pts[m], rank: rankFor(pts[m]) }))
      .sort((a, b) => b.points - a.points || MUSCLES.indexOf(a.muscleId) - MUSCLES.indexOf(b.muscleId));
  }

  /** Rank atleta: media dei punti dei muscoli allenati + i grandi gruppi (anche se a zero) */
  function overall(state) {
    const pts = fresh(stateOf(state)).pts;
    const set = MUSCLES.filter(m => !NOT_OVERALL[m] && (pts[m] > 0 || BIG.indexOf(m) >= 0));
    const trained = MUSCLES.filter(m => pts[m] > 0).length;
    const avg = trained ? set.reduce((t, m) => t + pts[m], 0) / set.length : 0;
    const r = rankFor(avg);
    r.muscles = trained;
    r.total = MUSCLES.reduce((t, m) => t + pts[m], 0);
    return r;
  }

  /** muscoli che salgono di rank con quell'allenamento: [{muscleId, label, from, to}].
      Storico fino a quell'allenamento compreso contro lo stesso storico senza di lui (per l'ultimo = tutto lo storico con/senza). */
  function rankUps(sessionId, state) {
    const st = stateOf(state), c = fresh(st);
    const ses = sessionId && (st.sessions || []).find(s => s.id === sessionId);
    if (!ses) return [];
    if (c.ups[sessionId]) return c.ups[sessionId];
    const until = String(ses.date), last = !(st.sessions || []).some(s => String(s.date) > until);
    const after = last ? c.pts : compute(st.sessions, null, until), before = compute(st.sessions, sessionId, until), out = [];
    MUSCLES.forEach(m => {
      if (!(after[m] > before[m])) return;
      const from = rankFor(before[m]), to = rankFor(after[m]);
      if (order(to) > order(from)) out.push({ muscleId: m, label: m, from, to });
    });
    out.sort((a, b) => order(b.to) - order(a.to) || b.to.points - a.to.points);
    c.ups[sessionId] = out;
    return out;
  }

  /* ---------------- badge (scudo con il gradiente del livello) ---------------- */
  let uid = 0;
  const SHIELD = 'M24 2.5 43 9.6c1.1.4 1.8 1.4 1.8 2.6V27c0 12.4-8.2 21.6-19.6 26.2a3.3 3.3 0 0 1-2.4 0C11.4 48.6 3.2 39.4 3.2 27V12.2c0-1.2.7-2.2 1.8-2.6z';
  const INNER = 'M24 7.4 39.4 13.2V27c0 9.9-6.4 17.5-15.4 21.4C15 44.5 8.6 36.9 8.6 27V13.2z';
  const SHINE = 'M24 2.5 43 9.6c1.1.4 1.8 1.4 1.8 2.6V22C34 18.5 16 18.5 3.2 24.5V12.2c0-1.2.7-2.2 1.8-2.6z';
  // simbolo di Leggenda: corona
  const CROWN = 'M14.5 31.5 12.6 19.8l6.1 4.9L24 16.4l5.3 8.3 6.1-4.9-1.9 11.7z';
  /** badge(rank, size, {plain}) -> stringa SVG. rank: oggetto di rankFor() (o un numero di punti); plain = senza divisione */
  function badge(rank, size, opts) {
    if (typeof rank === 'number') rank = rankFor(rank);
    rank = rank || rankFor(0);
    size = size || 40;
    const id = 'gfrk' + (++uid), w = size, hgt = Math.round(size * 56 / 48);
    const label = 'Rank ' + (rank.name || '');
    const small = size < 30;
    let center;
    if (opts && opts.plain && rank.div) center = '<path d="M24 20.5 29.6 28 24 35.5 18.4 28z" fill="#fff" stroke="rgba(0,0,0,.18)" stroke-width=".8" stroke-linejoin="round"/>';
    else if (rank.tierId === 'legno') center = '<circle cx="24" cy="28" r="8.2" fill="none" stroke="#fff" stroke-width="2" stroke-opacity=".9"/><circle cx="24" cy="28" r="4.4" fill="none" stroke="#fff" stroke-width="1.8" stroke-opacity=".75"/><circle cx="24" cy="28" r="1.4" fill="#fff"/>';
    else if (!rank.div) center = '<path d="' + CROWN + '" fill="#fff" stroke="rgba(0,0,0,.22)" stroke-width=".8" stroke-linejoin="round"/>';
    else if (small) {
      // badge piccolo: la divisione diventa 1-3 tacche (più leggibili di un numero romano minuscolo)
      const n = 4 - rank.div, gap = 7.5, x0 = 24 - (n - 1) * gap / 2;
      center = Array.from({ length: n }, (_, i) => '<rect x="' + (x0 + i * gap - 2.4).toFixed(1) + '" y="21.5" width="4.8" height="11" rx="2.4" fill="#fff" stroke="rgba(0,0,0,.18)" stroke-width=".7"/>').join('');
    } else {
      center = '<text x="24" y="28.6" text-anchor="middle" dominant-baseline="middle" font-size="' + (rank.div === 3 ? 14.5 : 16) + '" font-weight="800" letter-spacing="-.4" fill="#fff" stroke="rgba(0,0,0,.2)" stroke-width="1.1" paint-order="stroke" font-family="Geist, system-ui, sans-serif">' + ROMAN[rank.div] + '</text>';
    }
    return '<svg class="gf-rank-badge" width="' + w + '" height="' + hgt + '" viewBox="0 0 48 56" role="img" aria-label="' + label + '" data-tier="' + rank.tierId + '">' +
      '<defs>' +
      '<linearGradient id="' + id + 'g" x1="0" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="' + rank.color + '"/><stop offset="1" stop-color="' + rank.color2 + '"/></linearGradient>' +
      '<linearGradient id="' + id + 'h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + id + 'r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient>' +
      '</defs>' +
      '<path d="' + SHIELD + '" fill="url(#' + id + 'g)"/>' +
      '<path d="' + SHINE + '" fill="url(#' + id + 'h)" opacity=".7"/>' +
      '<path d="' + INNER + '" fill="none" stroke="url(#' + id + 'r)" stroke-width="1.3"/>' +
      '<path d="' + SHIELD + '" fill="none" stroke="' + rank.color2 + '" stroke-opacity=".55" stroke-width="1"/>' +
      center + '</svg>';
  }

  window.GF_RANKS = { TIERS, MUSCLES, BIG, AREA, scores, rankFor, list, overall, rankUps, badge, order, steps };
})();
