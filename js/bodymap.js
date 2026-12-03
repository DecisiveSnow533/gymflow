/* GymFlow - tavola anatomica fronte/retro con i muscoli evidenziati (scritto dall'agente BODY)
   window.BodyMap = { compute(entries, onlyExId), card(entries, opts), svg(levels), GROUPS }
   Le regioni sono <path data-muscle="..."> con il livello 0..1 in --t (css/bodymap.css).
   Geometria originale: si disegna la metà destra (x > 100) come punti, trasformati in curve Bézier morbide
   (Catmull-Rom); la metà sinistra è lo specchio. */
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

  /* ---------------- utilità di disegno ---------------- */
  const f2 = v => Math.round(v * 100) / 100;

  // "x,y x,y* ..." -> [[x, y, spigolo]]; l'asterisco marca un vertice netto
  function pts(s) {
    return s.trim().split(/\s+/).map(t => {
      const c = t.charAt(t.length - 1) === '*';
      const a = (c ? t.slice(0, -1) : t).split(',');
      return [+a[0], +a[1], c];
    });
  }

  // punti -> curva cubica morbida (Catmull-Rom); closed = contorno chiuso
  function curve(s, closed) {
    const p = pts(s), n = p.length;
    let d = 'M' + f2(p[0][0]) + ' ' + f2(p[0][1]);
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const b = p[i], c = p[(i + 1) % n];
      const a = (!closed && i === 0) ? b : p[(i - 1 + n) % n];
      const e = (!closed && i + 2 >= n) ? c : p[(i + 2) % n];
      let x1 = b[0] + (c[0] - a[0]) / 6, y1 = b[1] + (c[1] - a[1]) / 6;
      let x2 = c[0] - (e[0] - b[0]) / 6, y2 = c[1] - (e[1] - b[1]) / 6;
      if (b[2]) { x1 = b[0]; y1 = b[1]; }
      if (c[2]) { x2 = c[0]; y2 = c[1]; }
      d += 'C' + f2(x1) + ' ' + f2(y1) + ' ' + f2(x2) + ' ' + f2(y2) + ' ' + f2(c[0]) + ' ' + f2(c[1]);
    }
    return d + (closed ? 'Z' : '');
  }
  const C = s => curve(s, true);    // forma chiusa
  const L = s => curve(s, false);   // linea aperta

  // dito: capsula verticale
  function fing(cx, y1, y2, w) {
    const r = w / 2;
    return 'M' + f2(cx - r) + ' ' + y1 + 'L' + f2(cx - r) + ' ' + f2(y2 - r) + 'A' + r + ' ' + r + ' 0 0 0 ' + f2(cx + r) + ' ' + f2(y2 - r) + 'L' + f2(cx + r) + ' ' + y1 + 'Z';
  }

  // blocco del retto addominale: bordo mediale dritto, bordo laterale rigonfio
  function blk(xi, y1, y2, xo) {
    const m = (y1 + y2) / 2, w = xo - xi;
    return C((xi) + ',' + f2(y1) + '* ' + f2(xi + w * .5) + ',' + f2(y1 - .5) + ' ' + f2(xo - 1.6) + ',' + f2(y1 + 1.4) + ' ' + f2(xo + .2) + ',' + f2(m) +
      ' ' + f2(xo - 1.6) + ',' + f2(y2 - 1.4) + ' ' + f2(xi + w * .5) + ',' + f2(y2 + .5) + ' ' + xi + ',' + f2(y2) + '*');
  }

  // dentellatura del serrato: foglia inclinata
  function serr(x, y) {
    const vx = -.88, vy = .48, nx = .48, ny = .88;
    const P = (a, b) => f2(x + vx * a + nx * b) + ',' + f2(y + vy * a + ny * b);
    return C(P(8, 0) + ' ' + P(0, 2.3) + ' ' + P(-7.4, 0) + ' ' + P(0, -2.3));
  }

  /* ---------------- sagoma (viewBox 17 0 166 448; metà destra, x > 100) ---------------- */
  const HEAD = C('99.4,3.4* 100,3.4 109,4.8 115.6,12.4 116.9,23 116.1,33 113.9,43 109.6,52 104.5,57.6 100,59.4 99.4,59.4*');
  const EAR = C('115.8,25.2 118.6,24.6 120.4,27.8 119.8,33.2 118.2,37 115.8,38.6 114.9,33');
  const BODY_F = C(
    '99.4,50* 110.8,50* 111.6,55 112.2,62 116,67.5 126,70.8 140,74.2 150,76.2 157,80.5 162.8,88 164.8,98 165,110 164.5,122 164,135 163.6,148 164.6,160 166.2,170 169.5,180 171.5,190 172.2,202 172.8,214 173.4,229* ' +
    '162.4,229* 158.5,214 155,200 152.8,186 151.6,172 149.2,156 145.6,138 142,122 139.4,109* ' +
    '138.6,120 137.6,133 136.2,148 134.4,162 133,175 133.8,188 136.4,200 139.2,213 141,228 140.8,248 140,270 138.4,292 136,308 134.2,320 133.8,330 135.6,341 136.4,352 135,364 131.6,377 128,391 126.4,402 126,414* ' +
    '112.2,414* 112.6,402 112.4,390 110,376 107,362 105.8,350 106.2,338 106.2,326 106,318 104.6,300 103.2,280 101.8,260 100.4,244 99.4,236*');
  const FOOT_F = [
    C('112,411* 126.2,411* 127.6,420 129.8,428 131.4,434 131.6,437.5* 111.6,439.5* 110.2,432 110.6,422'),
    fing(114.6, 430, 443.6, 6.6), fing(119.7, 432, 444, 4.8), fing(123.9, 433, 442.8, 4.4), fing(127.5, 433.5, 441.2, 4), fing(130.5, 434, 438.6, 3.6)
  ];
  const FOOT_B = [C('112.4,410* 126,410* 127.4,418 128.6,428 128,436 124.6,441.8 119,443.4 113.8,441.2 111.6,435 111.2,426 111.8,418')];
  const HAND = [
    C('162.4,224* 173.6,224* 175.8,236 176.6,246 176,251.4 164,251.8 162.9,246 162.2,236'),
    fing(164.9, 248, 267, 3.1), fing(168.5, 248, 273, 3.3), fing(172.2, 248, 275.5, 3.4), fing(175.8, 248, 271, 3.2),
    C('174,234 177.6,236.4 180.6,242 182.4,249 183.2,255.5 181.8,258 179.8,256.6 179,251 176.6,246 174.2,243')
  ];

  const SHAPES_F = [BODY_F, HEAD, EAR].concat(FOOT_F, HAND);
  const SHAPES_B = [BODY_F, HEAD, EAR].concat(FOOT_B, HAND);

  /* ---------------- regioni muscolari: [gruppo, punti, ombra] (ombra: h cilindro, r tondo, v dall'alto) ---------------- */
  const FRONT = [
    // zone neutre (solo ombreggiatura)
    [null, HEAD, 'o'],
    [null, C('100,57 109,50 111.6,56 112.2,62 111,66 104,70 100,72'), 'o'],
    [null, C('101,207 112,204 124,200 134,201 140,210 141.5,228 120,234 101,236'), 'r'],
    [null, C('100.4,236 112,232 125,226 128,236 111,262 104,282 103,262 101.8,248'), 'h'],
    [null, C('116,316.4 120.4,315 124.6,318 125.4,324.2 121.6,329.4 117.2,328.4 115,322.6'), 'r'],
    // trapezio (parte alta vista di fronte)
    ['Schiena', C('111.6,58 112.6,64 116.5,68.2 126,70.8 140,74.2 150,76.2 156,79.6 149,79.6 138.5,77.6 127,75.8 117,73.8 110.6,70.4 109.8,64'), 'h'],
    // deltoide (3 capi)
    ['Spalle', C('129.8,80.6 139,80.2 148.6,79.6 156.2,81.4 162.4,88.6 164.8,99 165,110 164.4,121 162,127.6 158.6,132 153.2,125.2 147.2,116.2 142.2,107.8 139,101 135,92.4'), 'r'],
    // grande pettorale
    ['Petto', C('101.2,79.8* 110,78.4 120,78.2 129,79.6 133.4,88 137.4,98 140.6,107.6 136,116.4 128,122.6 118.6,125.2 110,125.4 101.2,123.6*'), 'r'],
    // retto dell'addome (blocchi) + obliqui + serrato
    ['Addome', C('118.6,128.4 126,128.6 133,125.6 139.6,121.6 140.4,135 139.6,160 138.6,185 140,205 131,205.6 122,200 116.2,192 117.6,176 118.6,160 118.6,142'), 'h'],
    ['Addome', serr(132.4, 127.4), 'r'], ['Addome', serr(134, 135), 'r'], ['Addome', serr(135, 142.6), 'r'], ['Addome', serr(135.4, 150.2), 'r'],
    ['Addome', blk(101, 127.5, 140.5, 115.6), 'r'],
    ['Addome', blk(101, 142.3, 156, 116.2), 'r'],
    ['Addome', blk(101, 157.8, 172, 116), 'r'],
    ['Addome', blk(101, 174, 188, 114.8), 'r'],
    ['Addome', blk(101, 190, 204.6, 112), 'r'],
    // bicipite (a fuso) e capo laterale del tricipite
    ['Bicipiti', C('140.8,109.2* 146.4,116.4 152.2,124.6 157.4,132.4 160,143 160.6,154 158,163 154.6,168.8 151.6,170.4* 150,160 147.4,148 144.2,134 141.8,120'), 'h'],
    ['Tricipiti', C('158.8,132.4 161,136 163.8,146 164.4,158 166,168 163.5,170 161,162 160.2,150 159.6,140'), 'h'],
    // avambraccio: brachioradiale + flessori
    ['Avambracci', C('159,174.6 163,173.4 167,174.4 170.6,182 172,191 172.7,203 173.4,215 173.4,225.6 170.6,223 167.4,212 164.4,198 161.4,186'), 'h'],
    ['Avambracci', C('152,175.6 155.6,176.4 159,174.6 161.8,186 164.8,198 167.6,212 170.6,223 162.4,225.6 158.5,213 155.2,200 153.2,187'), 'h'],
    // quadricipite: retto femorale, vasto laterale, vasto mediale, sartorio
    ['Quadricipiti', C('121,227.6 125.6,233 128.4,243 129.4,260 128.2,280 125.6,298 122.6,311 119.6,313.8 116.6,311.2 115,296 113,276 112.8,256 114.6,240 116.4,232'), 'h'],
    ['Quadricipiti', C('131.4,232 137,229.6 141,236 141.3,250 140.4,270 138.6,292 136.2,308 134.2,319 131,321.4 128.2,316 126.4,306 128,290 129.6,272 130.2,254 130.4,240'), 'h'],
    ['Quadricipiti', C('110,278 112.6,286 114.6,296 115.8,306 116.2,314 114.4,320.4 110.8,322 107.4,319 106.2,311 107,297 108.4,286'), 'r'],
    ['Quadricipiti', C('136,203 127,214 119.4,227 114,242 110.4,258 108.6,274 108,290 107,301 105.4,291 104.8,278 106.2,262 109.2,246 113.8,231 121,217 130,205.6'), 'h'],
    // tibiale anteriore + gemelli visti di fronte
    ['Polpacci', C('117.2,334 121.6,335 124.8,343 126,358 125.4,374 123.2,390 120.8,404 118.6,409 116.6,404 116.2,388 116.2,368 116.4,350'), 'h'],
    ['Polpacci', C('124.4,335 129.6,332 135,333 137.4,343 137.4,356 134.2,370 130,382 127,386.4 126.6,372 126,356 125.2,344'), 'h'],
    ['Polpacci', C('105,342 108.6,336 114.4,335 116.2,337 115.8,354 114.6,372 113.2,388 111,384 107.4,370 105,352'), 'h']
  ];

  const BACK = [
    [null, HEAD, 'o'],
    [null, C('100,52 109,50 111.6,56 112.2,62 111,66 104,70 100,72'), 'o'],
    [null, C('101,247 108,251 120,257 132,254 141,246 141.5,226 120,234 101,236'), 'r'],
    // trapezio: alto, medio, basso
    ['Schiena', C('100,52.4* 106.4,54 111.6,58.8 113.8,64.6 121.4,68.8 131.4,71.6 141.4,74.8 150.4,76.8 155,79.8 147,83 138,85.4 128,87.6 118,88.6 109,87.4 100,84.4*'), 'h'],
    ['Schiena', C('100,84.4* 109,87.4 118,88.6 128,87.6 138,85.4 147,83 143,90.5 134,95 126,99.4 118,102.5 108,104.8 100,106.2*'), 'h'],
    ['Schiena', C('100,106.2* 108,104.8 118,102.5 124,100.4 118.8,112 112,125 106,138 100,153*'), 'h'],
    // sovraspinato/infraspinato, grande rotondo
    ['Schiena', C('125,100.6 133,96.8 141,93.2 147,91.6 147,98 146.4,104 144,110.6 140,114.8 133,114.6 127,112 122.6,107'), 'r'],
    ['Schiena', C('127,112.6 134,114.6 141,114.4 146.6,111.4 149.6,113.6 147,119 141,122.6 133,123.4 127.6,120.6'), 'r'],
    ['Schiena', C('124,100.4 122.6,107 127,112.6 127.6,120.6 120.2,124.6 115,130 110.8,138 106,138 112,125 118.8,112'), 'h'],
    // dorsale (a V verso la vita) e lombare
    ['Schiena', C('127,121.6 134,124.2 141,123 141.4,136 139,160 138,180 137.6,196 131,198.4 122,196 116.6,190 112,176 110.6,160 108.6,146 110.8,138 115,130 120.2,124.6'), 'h'],
    ['Schiena', C('101.2,142* 105.8,141 110,146 112.6,158 113.6,176 113.2,192 111,201 106.6,205.6 101.2,206*'), 'h'],
    // deltoide posteriore
    ['Spalle', C('144.6,88.6 150.6,82.6 156,80.6 162,87.4 164.8,98 165,110 164.4,121 161.6,128 158,133.4 153.6,127 151,118.6 150.2,109.6 149,100 146.6,93.6'), 'r'],
    // tricipite: capo lungo + capo laterale
    ['Tricipiti', C('142.2,123.6 147,122.4 149.4,119 151.4,119.4 153.8,127.2 158,133.6 158.4,146 157.6,158 156.8,168.4 151.6,169.6 150,160 147.2,148 144.4,136'), 'h'],
    ['Tricipiti', C('158,133.6 162.2,128.6 164.4,126 164,140 163.8,150 164.8,160 165.8,168 160.8,169.6 156.8,168.4 157.6,158 158.4,146'), 'h'],
    // estensori dell'avambraccio
    ['Avambracci', C('159,174.6 163,173.4 167,174.4 170.6,182 172,191 172.7,203 173.4,215 173.4,225.6 170.6,223 167.4,212 164.4,198 161.4,186'), 'h'],
    ['Avambracci', C('152,175.6 155.6,176.4 159,174.6 161.8,186 164.8,198 167.6,212 170.6,223 162.4,225.6 158.5,213 155.2,200 153.2,187'), 'h'],
    // glutei: grande + medio
    ['Glutei', C('100.4,208* 107,205 115,203 125,203.6 133.6,208 139,216 141.6,228 141,240 137,249 130,254.6 120,256 110.4,254.4 104,251.2 100.4,248*'), 'r'],
    ['Glutei', C('113.4,205 125,202.2 134,206.2 140,214 141.6,225 136.6,228.4 128,226 119.6,219.6 113.8,211.6'), 'h'],
    // femorali: bicipite femorale + semitendinoso
    ['Femorali', C('120.6,257.4 131,255 139.4,250 140.6,262 140,278 138.4,294 136,308 133.2,316.4 126.4,318.4 122,317 121.6,300 121,280'), 'h'],
    ['Femorali', C('101.6,254.4* 110.4,257.6 120.6,257.8 121.4,280 122,300 122.6,317.2 114,318.6 108,317 106.2,306 104.8,290 103.2,274 101.8,262*'), 'h'],
    // polpacci: gemello laterale e mediale + soleo
    ['Polpacci', C('133.4,356 135.6,364 133.6,380 130.2,394 127,406 123.6,411 122.4,402 123.8,392.4 127.4,384 130.6,374 132.4,364'), 'h'],
    ['Polpacci', C('107.4,358 105.8,366 108,378 111.2,392 115,404 118,410 119.2,402 118.2,392 115.4,384 112,376 109.8,366'), 'h'],
    ['Polpacci', C('121,324 126,322 132,324 136,331 137.4,343 136.6,355 133,368 128.4,380 124.4,388.4 121.8,391 121.4,378 121.2,358 121,338'), 'h'],
    ['Polpacci', C('120.4,324 115.4,322 109.4,324 105.6,331 104.8,345 106.4,360 110.4,374 115.4,386 119.4,391 120.4,378 120.6,358 120.6,338'), 'h']
  ];

  // linee di dettaglio: 'k' scure e sottili (fibre, ombre), 'd' chiare (separazioni)
  const FRONT_LINES = [
    ['k', L('102,72.8 111,73.2 122,74.6 135,76.4 147,77.6')],
    ['k', L('110.8,51 109,58 105,64.5 101.4,71')],
    ['k', L('102.4,86 112,88 124,92 134,98')],
    ['k', L('102.4,100 115,101 128,102.6 138.6,104')],
    ['k', L('102.4,115 115,112 128,107.4 139,104.8')],
    ['k', L('148,79.6 151,96 154.4,114 157.6,130')],
    ['k', L('141.6,92 145.5,104 150,116')],
    ['k', L('147,118 151,134 153.4,150 154,164')],
    ['k', L('100,126 100,206')],
    ['k', L('100,169.6 101.6,171.6 101.6,174.6 100,176.4')],
    ['k', L('134,201 124,208 112,219 102,231')],
    ['k', L('157,176 160,190 163.6,206 167,220')],
    ['k', L('113.2,436 113.6,442')],['k', L('117.4,437 117.6,443')], ['k', L('121.8,437.4 122,443')], ['k', L('125.6,437 125.7,441.6')], ['k', L('129,436 129,439.6')],
    ['k', L('166.7,264 166.7,272')], ['k', L('170.4,266 170.4,276')], ['k', L('174.2,265 174.2,274')],
    ['k', L('105.4,23.6 107.6,22.2 110.6,22.4 112.8,24')],
    ['k', L('106.4,27.8 109,28.3 111.6,27.7')],
    ['k', L('101.4,26 102.2,32 103,37.6 102.2,40.4 100,40.8')],
    ['k', L('103,47.6 101.6,48.2 100,48')],
    ['k', L('117.8,28.4 119.2,31.4 118,34.8 116.6,36')]
  ];
  const BACK_LINES = [
    ['k', L('100,53 100,206')],
    ['k', L('122,100 133,95.6 146,89.6')],
    ['k', L('100.6,256 110,259.6 122,259 133,254.4 140,249.4')],
    ['k', L('100,222 100,248')],
    ['k', L('119,390 118.6,402 118.4,412')], ['k', L('122.2,390 122.6,402 123,412')],
    ['k', L('166.7,264 166.7,272')], ['k', L('170.4,266 170.4,276')], ['k', L('174.2,265 174.2,274')],
    ['k', L('117.8,28.4 119.2,31.4 118,34.8 116.6,36')]
  ];

  // capelli: zona leggermente più scura
  const HAIR_F = C('99.4,3.4* 100,3.4 109,4.8 115.6,12.4 116.5,19 114.4,17.2 109.6,13.6 104.5,12.2 100,12* 99.4,12*');
  const HAIR_B = C('99.4,3.4* 100,3.4 109,4.8 115.6,12.4 116.9,23 116,32 113.4,38.6 108.6,43 104,44.4 100,45* 99.4,45*');

  const MIRROR = 'translate(200 0) scale(-1 1)';
  let uid = 0;

  function pair(d, attrs) {
    return '<path d="' + d + '"' + attrs + '/><path d="' + d + '" transform="' + MIRROR + '"' + attrs + '/>';
  }

  function figure(kind, levels) {
    const id = 'bm' + (++uid) + kind.charAt(0);
    const front = kind === 'front';
    const regs = front ? FRONT : BACK, lines = front ? FRONT_LINES : BACK_LINES, shapes = front ? SHAPES_F : SHAPES_B;
    let all = '', fill = '', out = '', m = '', l = '', clip = '';
    shapes.forEach(d => { all += pair(d, ''); });
    regs.forEach((r, i) => {
      if (r[0]) {
        const t = tOf(levels && levels[r[0]]);
        m += pair(r[1], ' class="bm-m' + (t ? ' on' : '') + '" data-muscle="' + r[0] + '" style="--t:' + t + ';--d:' + (i * 14) + 'ms"');
      }
      m += pair(r[1], ' class="bm-sh" fill="url(#' + id + (r[2] || 'h') + ')"');
    });
    lines.forEach(ln => { l += pair(ln[1], ' class="bm-' + ln[0] + '"'); });
    const grad = (n, inner, attrs) => '<' + (n === 'r' ? 'radialGradient cx=".5" cy=".4" r=".62"' : 'linearGradient ' + (n === 'h' || n === 'o' ? 'x1="0" x2="1" y1="0" y2="0"' : 'x1="0" x2="0" y1="0" y2="1"')) + ' id="' + id + n + '">' + inner + '</' + (n === 'r' ? 'radialGradient' : 'linearGradient') + '>';
    const stop = (o, a) => '<stop offset="' + o + '" class="bm-gs" stop-opacity="' + a + '"/>';
    const defs = '<defs><clipPath id="' + id + '">' + all + '</clipPath>' +
      grad('h', stop(0, .34) + stop(.3, .04) + stop(.55, 0) + stop(.8, .08) + stop(1, .36)) +
      grad('v', stop(0, 0) + stop(.6, .03) + stop(1, .3)) +
      grad('o', stop(0, 0) + stop(.55, .03) + stop(1, .3)) +
      grad('r', stop(0, 0) + stop(.55, .06) + stop(1, .4)) + '</defs>';
    return '<svg class="bm-svg" viewBox="17 0 166 448" aria-hidden="true" focusable="false">' + defs +
      '<g class="bm-out">' + all + '</g>' +
      '<g class="bm-base">' + all + '</g>' +
      '<g clip-path="url(#' + id + ')">' +
      pair(front ? HAIR_F : HAIR_B, ' class="bm-hair"') + m + '<g class="bm-lines">' + l + '</g></g>' +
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
