/* GymFlow — grafici SVG leggeri · stile v8 "Liquid" (versione 5.0), come il sito e Apple Salute/Fitness.
   - area/line: linea liscia (gradiente accento chiaro → accento), area sfumata accento → trasparente che sale, punto finale con alone,
     scrub al tocco con guida, punto e capsula di vetro con l'etichetta.
   - bar: barre arrotondate; quella di oggi/selezionata piena d'accento, le altre --fill-strong; tocco = selezione (opts.onSelect).
   - spark: mini linea per tessere e righe. hbar: barre orizzontali. ring: anello con tratto a gradiente --accent → --accent-2.
   - donut, heat: torta ad anello e calendario a celle (scala di opacità dell'accento).
   opts.tone = 'spot' → disegno bianco per stare dentro la Spotlight (.spot). Solo token, nessuna libreria.
   Ogni funzione svuota `el` e ridisegna; si adatta alla larghezza (ResizeObserver). Le firme pubbliche non cambiano. */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  let uid = 0;

  // ---------- stili (iniettati una volta sola) ----------
  (function injectCSS() {
    if (document.getElementById('gf-charts-css')) return;
    const st = document.createElement('style');
    st.id = 'gf-charts-css';
    st.textContent = `
.ch-wrap{position:relative;width:100%;font-family:inherit;--ch-ease:cubic-bezier(.16,1,.3,1);--ch-spring:cubic-bezier(.34,1.56,.64,1);--ch-area-top:.24}
html[data-theme="dark"] .ch-wrap{--ch-area-top:.38}
.ch-svg{display:block;width:100%;height:auto;overflow:visible;touch-action:pan-y;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.ch-svg text{font-family:inherit;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.ch-areafill{stop-opacity:var(--ch-area-top)}
.ch-tip{position:absolute;left:0;top:0;z-index:5;pointer-events:none;display:flex;align-items:baseline;gap:6px;padding:6px 12px;border-radius:999px;white-space:nowrap;
  background:var(--glass-bg-strong,var(--bg-elev));-webkit-backdrop-filter:var(--glass-blur,none);backdrop-filter:var(--glass-blur,none);box-shadow:var(--glass-box,0 8px 24px -8px rgba(0,0,0,.3));
  color:var(--fg);font-size:12.5px;line-height:1.2;font-weight:600;letter-spacing:-.01em;font-variant-numeric:tabular-nums;
  opacity:0;transform:translate(-50%,-100%) translateY(-4px) scale(.9);transition:opacity .16s ease-out,transform .35s var(--ch-spring)}
.ch-tip.show{opacity:1;transform:translate(-50%,-100%) translateY(-8px)}
.ch-tip b{font-weight:700;font-size:13.5px}
.ch-tip small{font-size:12px;font-weight:500;color:var(--fg-2)}
.ch-empty{display:grid;place-items:center;min-height:96px;color:var(--fg-3);font-size:14px;text-align:center}
.ch-empty.spot{color:color-mix(in srgb,var(--spot-fg,#fff) 70%,transparent)}
.ch-draw{stroke-dasharray:1 1;animation:ch-draw 1.25s var(--ch-ease) both}
.ch-area{transform-box:fill-box;transform-origin:50% 100%;animation:ch-rise 1.1s var(--ch-ease) .2s both}
.ch-pop{transform-box:fill-box;transform-origin:center;animation:ch-pop .6s var(--ch-spring) both;animation-delay:var(--d,0ms)}
.ch-halo{transform-box:fill-box;transform-origin:center;animation:ch-pulse 1.6s var(--ch-ease) both;animation-delay:var(--d,1200ms)}
.ch-fade{animation:ch-fade .5s var(--ch-ease) both;animation-delay:var(--d,0ms)}
.ch-bar{transform-box:fill-box;transform-origin:50% 100%;animation:ch-grow .75s var(--ch-ease) both;animation-delay:calc(var(--i,0) * 28ms);transition:fill .25s ease-out,opacity .2s ease-out}
.ch-seg{animation:ch-seg .9s var(--ch-ease) both;transition:opacity .15s}
.ch-ring{transition:stroke-dashoffset 1.2s var(--ch-ease)}
.ch-noanim .ch-draw,.ch-noanim .ch-area,.ch-noanim .ch-pop,.ch-noanim .ch-fade,.ch-noanim .ch-bar,.ch-noanim .ch-seg{animation:none}
.ch-noanim .ch-halo{display:none}
.ch-noanim .ch-ring{transition:none}
@keyframes ch-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes ch-rise{from{opacity:0;transform:scaleY(.4)}to{opacity:1;transform:none}}
@keyframes ch-pop{0%{transform:scale(.2);opacity:0}60%{opacity:1}100%{transform:none;opacity:1}}
@keyframes ch-pulse{0%{transform:scale(.6);opacity:.55}100%{transform:scale(2.4);opacity:0}}
@keyframes ch-fade{from{opacity:0}to{opacity:1}}
@keyframes ch-grow{from{transform:scaleY(0)}to{transform:none}}
@keyframes ch-seg{from{stroke-dasharray:0 100}}
.ch-hb{display:flex;flex-direction:column;gap:12px}
.ch-hb-row{display:grid;grid-template-columns:minmax(0,6.2rem) minmax(0,1fr) 2.4rem;gap:12px;align-items:center}
.ch-hb-l{font-size:14px;font-weight:550;color:var(--fg);letter-spacing:-.01em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ch-hb-v{font-size:13.5px;font-weight:600;color:var(--fg-2);text-align:right;font-variant-numeric:tabular-nums}
.ch-hb-track{position:relative;height:8px;border-radius:999px;background:var(--fill)}
.ch-hb-fill{position:absolute;left:0;top:0;bottom:0;display:block;border-radius:999px;clip-path:inset(0 100% 0 0 round 999px);transition:clip-path 1.2s var(--ch-ease);transition-delay:calc(120ms + var(--i,0) * 80ms)}
.ch-hb-fill.on{clip-path:inset(0 0 0 0 round 999px)}
.ch-noanim .ch-hb-fill{transition:none}
.ch-donut{display:flex;flex-wrap:wrap;align-items:center;gap:14px 20px}
.ch-donut .ch-svg{width:min(100%,160px);flex:0 0 auto;margin:0 auto}
.ch-legend{flex:1 1 150px;min-width:0;display:flex;flex-direction:column;gap:2px}
.ch-leg{display:flex;align-items:center;gap:10px;padding:6px;border-radius:10px;font-size:14px;cursor:default;transition:background-color .15s,opacity .15s}
.ch-leg.on{background:var(--fill)}
.ch-leg i{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
.ch-leg b{flex:1;font-weight:500;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ch-leg span{color:var(--fg-2);font-variant-numeric:tabular-nums;font-size:13px}
@media (prefers-reduced-motion:reduce){.ch-draw,.ch-area,.ch-pop,.ch-fade,.ch-bar,.ch-seg{animation:none!important}.ch-halo{display:none}.ch-tip,.ch-hb-fill,.ch-ring{transition:none!important}}
`;
    document.head.appendChild(st);
  })();

  // ---------- util ----------
  // monocromatica: accento a intensità decrescente (poi grigio)
  const PALETTE = [100, 76, 58, 44, 32, 22].map(p => p === 100 ? 'var(--accent)' : `color-mix(in srgb, var(--accent) ${p}%, var(--bg-elev))`).concat(['var(--fg-3)']);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const numFmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('it-IT', { maximumFractionDigits: d });
  const SPOT = 'var(--spot-fg, #fff)';
  const spotA = a => `color-mix(in srgb, ${SPOT} ${a}%, transparent)`;

  function s(tag, attrs, style) {
    const el = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
    if (style) el.setAttribute('style', style);
    return el;
  }
  function div(cls, html) { const d = document.createElement('div'); if (cls) d.className = cls; if (html != null) d.innerHTML = html; return d; }
  function makeFormat(opts, d = 1) {
    if (typeof opts.format === 'function') return opts.format;
    return v => numFmt(v, d) + (opts.unit ? ' ' + opts.unit : '');
  }
  function isReduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  /** gradiente lineare (id univoco) con una lista di [offset, colore, opacità?] */
  function grad(defs, attrs, stops) {
    const id = 'chg' + (++uid);
    const g = s('linearGradient', Object.assign({ id }, attrs));
    stops.forEach(([o, c, op, cls]) => g.append(s('stop', { offset: o, class: cls || null }, `stop-color:${c}` + (op != null ? `;stop-opacity:${op}` : ''))));
    defs.append(g);
    return `url(#${id})`;
  }

  /** Gestisce larghezza reattiva: disegna draw(wrap, W) e ridisegna (senza animazione) al resize. */
  function mount(el, opts, draw) {
    if (!el) return;
    el.innerHTML = '';
    const wrap = div('ch-wrap');
    el.append(wrap);
    let lastW = 0, pending = false;
    function paint(animate) {
      wrap.innerHTML = '';
      wrap.classList.toggle('ch-noanim', !animate || isReduced());
      const cw = Math.round(el.clientWidth);
      pending = !cw;
      const W = Math.max(opts.minW || 180, cw || 320);
      lastW = W;
      draw(wrap, W);
    }
    paint(opts.animate !== false);
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        if (!wrap.isConnected) { ro.disconnect(); return; }
        const cw = Math.round(el.clientWidth);
        if (!cw) return;
        if (pending) { paint(opts.animate !== false); return; }
        if (Math.abs(cw - lastW) >= 6) paint(false);
      });
      ro.observe(el);
    }
    return wrap;
  }

  /** capsula di vetro che segue il dito (x, y in coordinate del viewBox; la capsula sta SOPRA y) */
  function makeTip(wrap, svgEl, W) {
    const t = div('ch-tip');
    wrap.append(t);
    const onDoc = e => { if (!wrap.isConnected) { document.removeEventListener('pointerdown', onDoc, true); return; } if (!wrap.contains(e.target)) t.classList.remove('show'); };
    document.addEventListener('pointerdown', onDoc, true);
    return {
      el: t,
      show(x, y, html) {
        t.innerHTML = html;
        t.classList.add('show');
        const k = svgEl.getBoundingClientRect().width / W || 1;
        const w = wrap.clientWidth, hw = t.offsetWidth / 2;
        t.style.left = Math.min(Math.max(x * k, hw + 2), w - hw - 2) + 'px';
        t.style.top = (y * k) + 'px';
      },
      hide() { t.classList.remove('show'); }
    };
  }

  function empty(el, msg, tone) {
    el.innerHTML = '';
    el.append(div('ch-empty' + (tone === 'spot' ? ' spot' : ''), esc(msg || 'Nessun dato')));
  }

  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function labelStep(n, slot, minPx) { return Math.max(1, Math.ceil(minPx / slot)); }

  /** curva monotona (niente "pance" oltre i dati) */
  function smoothPath(p) {
    const n = p.length;
    if (n < 3) return p.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ',' + q.y.toFixed(1)).join('');
    const d = [], m = [];
    for (let i = 0; i < n - 1; i++) { const dx = p[i + 1].x - p[i].x; d[i] = dx ? (p[i + 1].y - p[i].y) / dx : 0; }
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], q = a * a + b * b;
      if (q > 9) { const t = 3 / Math.sqrt(q); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    let out = `M${p[0].x.toFixed(1)},${p[0].y.toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const dx = (p[i + 1].x - p[i].x) / 3;
      out += `C${(p[i].x + dx).toFixed(1)},${(p[i].y + m[i] * dx).toFixed(1)} ${(p[i + 1].x - dx).toFixed(1)},${(p[i + 1].y - m[i + 1] * dx).toFixed(1)} ${p[i + 1].x.toFixed(1)},${p[i + 1].y.toFixed(1)}`;
    }
    return out;
  }
  const smoothD = pts => pts.length < 2 ? '' : (pts.length < 3 ? pts.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ',' + q.y.toFixed(1)).join('') : smoothPath(pts));

  /** colori per tono: normale (accento su card) o "spot" (bianco dentro la Spotlight) */
  function palette(spot) {
    return spot ? {
      line0: spotA(62), line1: SPOT, fill: SPOT, top: .3,
      grid: spotA(16), axis: spotA(66), axisNow: SPOT, guide: spotA(60), dot: SPOT, ring: 'var(--accent)', mid: spotA(85), bar: spotA(30), barHi: SPOT, label: SPOT
    } : {
      line0: 'rgb(var(--accent-light-rgb))', line1: 'var(--accent)', fill: 'var(--accent)', top: null,
      grid: 'var(--sep)', axis: 'var(--fg-3)', axisNow: 'var(--fg-2)', guide: 'var(--fg-3)', dot: 'var(--accent)', ring: 'var(--bg-elev)', mid: 'var(--bg-elev)', bar: 'var(--fill-strong)', barHi: null, label: 'var(--fg)'
    };
  }

  // ============================================================ BAR
  /** Barre arrotondate. data: [{label, value, highlight?, tip?}]
   *  opts: {height, format, unit, emptyText, animate, mini, tone:'spot', onSelect(d|null, i), allowZero}
   *  Evidenziate (piene d'accento): quelle con highlight, altrimenti l'ultima (oggi / periodo in corso). Tocco = selezione. */
  function bar(el, data, opts) {
    opts = opts || {};
    if (!el) return;
    if (!data || !data.length || (!opts.allowZero && !data.some(d => d.value > 0))) return empty(el, opts.emptyText, opts.tone);
    const fmtV = makeFormat(opts);
    const mini = !!opts.mini, spot = opts.tone === 'spot';
    const H = opts.height || (mini ? 40 : 170);
    const C = palette(spot);
    mount(el, Object.assign({ minW: mini ? 40 : 180 }, opts), (wrap, W) => {
      const top = mini ? 2 : 24, bottom = mini ? 0 : 22, plotH = H - top - bottom;
      const n = data.length, slot = W / n, bw = Math.max(3, Math.min(slot * (mini ? .64 : .6), mini ? 12 : 30));
      const r = Math.min(bw / 2, mini ? 3 : 7);
      const max = Math.max(...data.map(d => d.value)) || 1;
      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-hidden': mini ? 'true' : null });
      const defs = s('defs'); svg.append(defs);
      const hiFill = C.barHi || grad(defs, { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', 'rgb(var(--accent-light-rgb))'], ['.35', 'var(--accent)'], ['1', 'var(--accent-2)']]);
      if (!mini) svg.append(s('line', { x1: 0, x2: W, y1: top + plotH + .5, y2: top + plotH + .5 }, `stroke:${C.grid};stroke-width:1`));
      const anyHi = data.some(d => d.highlight);
      const defHi = i => anyHi ? !!data[i].highlight : i === n - 1;
      const step = labelStep(n, slot, Math.max(26, Math.max(...data.map(d => String(d.label || '').length)) * 6.3 + 10));
      const bars = [], vals = [];
      const hOf = d => d.value > 0 ? Math.max(4, plotH * d.value / max) : 3;
      data.forEach((d, i) => {
        const cx = slot * i + slot / 2, h = hOf(d);
        const p = s('rect', { x: (cx - bw / 2).toFixed(1), y: (top + plotH - h).toFixed(1), width: bw.toFixed(1), height: h.toFixed(1), rx: Math.min(r, h / 2).toFixed(1), class: 'ch-bar' }, `--i:${i}`);
        svg.append(p); bars.push(p);
        if (!mini) {
          const t = s('text', { x: cx, y: top + plotH - h - 7, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 650, class: 'ch-fade' }, `fill:${C.label};--d:450ms`);
          t.textContent = d.value > 0 ? fmtV(d.value) : '';
          vals.push(t); svg.append(t);
          if ((n - 1 - i) % step === 0) {
            const lt = s('text', { x: cx, y: H - 5, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': i === n - 1 ? 600 : 500 }, `fill:${i === n - 1 ? C.axisNow : C.axis}`);
            lt.textContent = d.label; svg.append(lt);
          }
        }
      });
      let sel = -1;
      function paintSel() {
        bars.forEach((b, i) => {
          const on = sel >= 0 ? i === sel : defHi(i);
          b.style.fill = data[i].value > 0 ? (on ? hiFill : C.bar) : C.grid;
          if (vals[i]) vals[i].style.visibility = on && (sel >= 0 || anyHi) ? 'visible' : 'hidden';
        });
      }
      paintSel();
      if (!mini) {
        const tip = opts.onSelect ? null : makeTip(wrap, svg, W);
        const pick = i => {
          sel = sel === i ? -1 : i;
          paintSel();
          if (opts.onSelect) opts.onSelect(sel >= 0 ? data[sel] : null, sel);
          else if (tip) { if (sel >= 0) tip.show(slot * sel + slot / 2, top + plotH - hOf(data[sel]) - 18, `<b>${esc(fmtV(data[sel].value))}</b><small>${esc(data[sel].tip || data[sel].label)}</small>`); else tip.hide(); }
        };
        data.forEach((d, i) => {
          const hit = s('rect', { x: slot * i, y: 0, width: slot, height: H, fill: 'transparent' }, 'cursor:pointer');
          hit.addEventListener('click', () => pick(i));
          svg.append(hit);
        });
        const off = e => {
          if (!wrap.isConnected) return document.removeEventListener('pointerdown', off, true);
          if (sel >= 0 && !wrap.contains(e.target)) { sel = -1; paintSel(); if (opts.onSelect) opts.onSelect(null, -1); if (tip) tip.hide(); }
        };
        document.addEventListener('pointerdown', off, true);
      }
      wrap.prepend(svg);
    });
  }

  // ============================================================ LINE (compatibilità: stesso disegno dell'area, con asse)
  function line(el, data, opts) {
    opts = Object.assign({}, opts || {});
    return area(el, data, opts);
  }

  // ============================================================ AREA
  /** Linea liscia con area sfumata, punto finale con alone, scrub al tocco.
   *  data: [{x:Date|number, y:number, label?, xl?}]
   *  opts: {height, smooth, scrub, onScrub(point|null,i), tone:'spot', dark (= spot), format, unit, zero, axis, xFormat, animate, dots, tipValue} */
  function area(el, data, opts) {
    opts = opts || {};
    if (!el) return;
    data = (data || []).filter(d => d && d.y != null && isFinite(d.y));
    const spot = opts.tone === 'spot' || !!opts.dark;
    if (!data.length) return empty(el, opts.emptyText, spot ? 'spot' : '');
    const scrub = opts.scrub !== false;
    const fmtV = makeFormat(opts, 1);
    const H = opts.height || 190, axis = opts.axis !== false;
    const timeBased = data.every(d => d.x instanceof Date || typeof d.x === 'number');
    if (timeBased) data = data.slice().sort((a, b) => +a.x - +b.x);
    const dShort = d => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }).replace('.', '');
    const xFmt = opts.xFormat || dShort;
    const labelOf = d => d.label || (timeBased ? new Date(d.x).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : String(d.x));
    const C = palette(spot);
    mount(el, opts, (wrap, W) => {
      const padL = 6, padR = 12, padT = scrub ? 30 : 12, padB = axis ? 24 : 8;
      const pw = W - padL - padR, ph = H - padT - padB, n = data.length;
      const ys = data.map(d => d.y);
      let lo = Math.min(...ys), hi = Math.max(...ys);
      if (opts.zero) lo = Math.min(0, lo);
      if (hi === lo) { const e = Math.abs(hi) * .05 || 1; hi += e; if (!opts.zero) lo -= e; }
      if (!opts.zero) { const sp = hi - lo; lo -= sp * .22; hi += sp * .1; } else hi += (hi - lo) * .08;
      const Y = v => padT + ph * (1 - (v - lo) / (hi - lo));
      let X;
      if (timeBased && n > 1) { const t0 = +data[0].x, t1 = +data[n - 1].x; X = i => padL + (t1 === t0 ? pw / 2 : pw * (+data[i].x - t0) / (t1 - t0)); }
      else X = i => padL + (n === 1 ? pw / 2 : pw * i / (n - 1));
      const pts = data.map((d, i) => ({ x: X(i), y: Y(d.y) }));
      const baseY = padT + ph;
      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img' });
      const defs = s('defs'); svg.append(defs);
      const areaFill = grad(defs, { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0%', C.fill, C.top, C.top == null ? 'ch-areafill' : null], ['100%', C.fill, 0]]);
      const lineFill = grad(defs, { gradientUnits: 'userSpaceOnUse', x1: padL, x2: W - padR, y1: 0, y2: 0 }, [['0', C.line0], ['1', C.line1]]);
      // griglia quasi invisibile (tratteggio a metà) + linea di base
      svg.append(s('line', { x1: padL, x2: W - padR, y1: padT + ph / 2, y2: padT + ph / 2 }, `stroke:${C.grid};stroke-width:1;stroke-dasharray:2 5`));
      svg.append(s('line', { x1: padL, x2: W - padR, y1: baseY + .5, y2: baseY + .5 }, `stroke:${C.grid};stroke-width:1`));
      if (axis) {
        const cnt = n === 1 ? 1 : (n < 4 ? 2 : 3);
        for (let k = 0; k < cnt; k++) {
          const f = cnt === 1 ? .5 : k / (cnt - 1);
          const i = Math.round((n - 1) * f);
          const last = k === cnt - 1;
          const tx = s('text', { x: cnt === 1 ? W / 2 : (k === 0 ? padL : last ? W - padR : pts[i].x), y: H - 5, 'text-anchor': cnt === 1 ? 'middle' : (k === 0 ? 'start' : last ? 'end' : 'middle'), 'font-size': 11, 'font-weight': last ? 600 : 500 }, `fill:${last ? C.axisNow : C.axis}`);
          tx.textContent = data[i].xl || (timeBased ? xFmt(data[i].x) : String(data[i].x));
          svg.append(tx);
        }
      }
      const smooth = opts.smooth !== false;
      const dPath = n === 1 ? '' : (smooth ? smoothD(pts) : pts.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ',' + q.y.toFixed(1)).join(''));
      const lineG = s('g');
      if (n > 1) {
        lineG.append(s('path', { d: dPath + `L${pts[n - 1].x.toFixed(1)},${baseY}L${pts[0].x.toFixed(1)},${baseY}Z`, class: 'ch-area' }, `fill:${areaFill}`));
        lineG.append(s('path', { d: dPath, pathLength: 1, class: 'ch-draw', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, `stroke:${lineFill};stroke-width:2.75`));
      }
      svg.append(lineG);
      // punti intermedi (solo se pochi e ben distanziati)
      const dots = opts.dots !== false && n > 2 && n <= 24 && pw / (n - 1) >= 16;
      if (dots) pts.slice(0, -1).forEach((q, i) => svg.append(spot
        ? s('circle', { cx: q.x, cy: q.y, r: 2.4, class: 'ch-pop' }, `fill:${C.mid};--d:${Math.round(200 + 900 * i / (n - 1))}ms`)
        : s('circle', { cx: q.x, cy: q.y, r: 2.6, class: 'ch-pop' }, `fill:${C.mid};stroke:${C.line1};stroke-width:1.6;--d:${Math.round(200 + 900 * i / (n - 1))}ms`)));
      // punto finale: alone fisso + un'onda all'arrivo
      const L = pts[n - 1], dEnd = n > 1 ? 1150 : 150;
      const endG = s('g');
      endG.append(s('circle', { cx: L.x, cy: L.y, r: 11, class: 'ch-pop' }, `fill:${C.dot};fill-opacity:.16;--d:${dEnd}ms`));
      endG.append(s('circle', { cx: L.x, cy: L.y, r: 7, class: 'ch-halo' }, `fill:${C.dot};--d:${dEnd + 150}ms`));
      endG.append(s('circle', { cx: L.x, cy: L.y, r: 5, class: 'ch-pop' }, `fill:${C.dot};stroke:${C.ring};stroke-width:${spot ? 0 : 2.5};--d:${dEnd}ms`));
      svg.append(endG);

      if (scrub) {
        const guide = s('line', { y1: padT - 4, y2: baseY, visibility: 'hidden' }, `stroke:${C.guide};stroke-width:1;stroke-dasharray:3 3`);
        const dot = s('circle', { r: 6, visibility: 'hidden' }, `fill:${C.dot};stroke:${C.ring};stroke-width:${spot ? 0 : 3}`);
        const dotHalo = s('circle', { r: 13, visibility: 'hidden' }, `fill:${C.dot};fill-opacity:.18`);
        svg.append(guide, dotHalo, dot);
        const tip = makeTip(wrap, svg, W);
        const hit = s('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent' });
        let down = false, cur = -1;
        const near = e => {
          const r = svg.getBoundingClientRect();
          const px = (e.clientX - r.left) * (W / (r.width || W));
          let bi = 0, bd = Infinity;
          pts.forEach((q, i) => { const dd = Math.abs(q.x - px); if (dd < bd) { bd = dd; bi = i; } });
          if (bi === cur) return;
          cur = bi;
          const q = pts[bi];
          [guide].forEach(g => { g.setAttribute('x1', q.x); g.setAttribute('x2', q.x); g.setAttribute('visibility', 'visible'); });
          [dot, dotHalo].forEach(c => { c.setAttribute('cx', q.x); c.setAttribute('cy', q.y); c.setAttribute('visibility', 'visible'); });
          endG.style.opacity = bi === n - 1 ? '0' : '.35';
          const html = opts.tipValue === false ? `<small style="color:var(--fg)">${esc(labelOf(data[bi]))}</small>` : `<b>${esc(fmtV(data[bi].y))}</b><small>${esc(labelOf(data[bi]))}</small>`;
          tip.show(q.x, padT - 4, html);
          if (opts.onScrub) opts.onScrub(data[bi], bi);
          if (navigator.vibrate && e.pointerType === 'touch') { try { navigator.vibrate(4); } catch (x) { /* */ } }
        };
        const end = () => {
          if (cur < 0) return;
          cur = -1; tip.hide();
          [guide, dot, dotHalo].forEach(x => x.setAttribute('visibility', 'hidden'));
          endG.style.opacity = '';
          if (opts.onScrub) opts.onScrub(null, -1);
        };
        hit.addEventListener('pointerdown', e => { down = true; try { hit.setPointerCapture(e.pointerId); } catch (x) { /* */ } near(e); });
        hit.addEventListener('pointermove', e => { if (down || e.pointerType === 'mouse') near(e); });
        const up = e => { down = false; if (e.pointerType !== 'mouse') end(); };
        hit.addEventListener('pointerup', up);
        hit.addEventListener('pointercancel', up);
        hit.addEventListener('pointerleave', e => { if (!down && e.pointerType === 'mouse') end(); });
        svg.append(hit);
      }
      wrap.prepend(svg);
    });
  }

  // ============================================================ SPARK
  /** Mini linea senza assi per tessere e righe. data: [numeri] o [{y}] · opts {color, height, zero, animate, tone} */
  function spark(el, data, opts) {
    opts = Object.assign({}, opts || {});
    if (!el) return;
    const ys = (data || []).map(d => typeof d === 'number' ? d : d && d.y).filter(v => v != null && isFinite(v));
    if (!ys.length) { el.innerHTML = ''; return; }
    const H = opts.height || 34, n = ys.length, spot = opts.tone === 'spot';
    const C = palette(spot);
    const color = opts.color || C.line1, from = opts.color || C.line0;
    opts.minW = 30;
    mount(el, opts, (wrap, W) => {
      const p = 4, pw = W - p * 2, ph = H - p * 2;
      let lo = Math.min(...ys), hi = Math.max(...ys);
      if (opts.zero) lo = Math.min(0, lo);
      if (hi === lo) { hi += 1; lo -= 1; }
      const pts = ys.map((v, i) => ({ x: p + (n === 1 ? pw / 2 : pw * i / (n - 1)), y: p + ph * (1 - (v - lo) / (hi - lo)) }));
      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-hidden': 'true' });
      svg.style.touchAction = 'auto';
      const defs = s('defs'); svg.append(defs);
      const af = grad(defs, { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0%', color, spot ? .3 : null, spot ? null : 'ch-areafill'], ['100%', color, 0]]);
      const lf = grad(defs, { gradientUnits: 'userSpaceOnUse', x1: p, x2: W - p, y1: 0, y2: 0 }, [['0', from], ['1', color]]);
      if (n > 1) {
        const d = smoothD(pts);
        svg.append(s('path', { d: d + `L${pts[n - 1].x.toFixed(1)},${H}L${pts[0].x.toFixed(1)},${H}Z`, class: 'ch-area' }, `fill:${af}`));
        svg.append(s('path', { d, pathLength: 1, class: 'ch-draw', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, `stroke:${lf};stroke-width:2.2`));
      }
      const L = pts[n - 1];
      svg.append(s('circle', { cx: L.x, cy: L.y, r: 3.2, class: 'ch-pop' }, `fill:${color};stroke:${spot ? 'none' : 'var(--bg-elev)'};stroke-width:1.6;--d:${n > 1 ? 1000 : 100}ms`));
      wrap.append(svg);
    });
  }

  // ============================================================ HBAR
  /** Barre orizzontali: nome · barra che cresce · valore. data: [{label, value, color?}] · opts {animate, format(value,total)} */
  function hbar(el, data, opts) {
    opts = opts || {};
    if (!el) return;
    data = (data || []).filter(d => d && d.value > 0);
    const total = data.reduce((t, d) => t + d.value, 0);
    if (!total) return empty(el, opts.emptyText);
    const max = Math.max(...data.map(d => d.value));
    const vf = typeof opts.format === 'function' ? opts.format : (v => Math.round(v / total * 100) + '%');
    el.innerHTML = '';
    const still = opts.animate === false || isReduced();
    const box = div('ch-hb' + (still ? ' ch-noanim' : ''));
    const fills = [];
    data.forEach((d, i) => {
      const row = div('ch-hb-row');
      const bg = d.color || 'linear-gradient(90deg, rgb(var(--accent-light-rgb)), var(--accent))';
      row.innerHTML = `<span class="ch-hb-l">${esc(d.label)}</span><span class="ch-hb-track"><span class="ch-hb-fill" style="background:${bg};width:${Math.max(4, d.value / max * 100).toFixed(1)}%;--i:${i}"></span></span><span class="ch-hb-v">${esc(vf(d.value, total))}</span>`;
      fills.push(row.querySelector('.ch-hb-fill'));
      box.append(row);
    });
    el.append(box);
    const go = () => fills.forEach(f => f.classList.add('on'));
    if (still) go(); else requestAnimationFrame(() => requestAnimationFrame(go));
  }

  // ============================================================ RING
  /** Anello di avanzamento (track --fill, tratto a gradiente --accent → --accent-2) che si disegna.
   *  frac 0..1 · opts {size=72, stroke=8, animate, label (testo al centro), sub, tone} */
  function ring(el, frac, opts) {
    opts = opts || {};
    if (!el) return;
    const size = opts.size || 72, sw = opts.stroke || 8, R = (size - sw) / 2, spot = opts.tone === 'spot';
    frac = Math.max(0, Math.min(1, +frac || 0));
    el.innerHTML = '';
    const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: 'img', 'aria-label': Math.round(frac * 100) + '%' });
    svg.style.width = size + 'px';
    const defs = s('defs'); svg.append(defs);
    const g = spot ? SPOT : grad(defs, { x1: 0, y1: 0, x2: 1, y2: 1 }, [['0', 'var(--accent)'], ['1', 'var(--accent-2)']]);
    svg.append(s('circle', { cx: size / 2, cy: size / 2, r: R, fill: 'none' }, `stroke:${spot ? spotA(22) : 'var(--fill)'};stroke-width:${sw}`));
    const arc = s('circle', { cx: size / 2, cy: size / 2, r: R, fill: 'none', pathLength: 100, transform: `rotate(-90 ${size / 2} ${size / 2})`, 'stroke-linecap': 'round', 'stroke-dasharray': '100 100', 'stroke-dashoffset': 100, class: 'ch-ring' }, `stroke:${g};stroke-width:${sw}`);
    if (frac > 0) svg.append(arc);
    if (opts.label != null) {
      const t = s('text', { x: size / 2, y: size / 2 + (opts.sub ? 1 : 5), 'text-anchor': 'middle', 'font-size': Math.round(size * .24), 'font-weight': 700 }, `fill:${spot ? SPOT : 'var(--fg)'};letter-spacing:-.04em`);
      t.textContent = opts.label; svg.append(t);
      if (opts.sub) { const u = s('text', { x: size / 2, y: size / 2 + size * .19, 'text-anchor': 'middle', 'font-size': Math.round(size * .14), 'font-weight': 600 }, `fill:${spot ? spotA(75) : 'var(--fg-2)'}`); u.textContent = opts.sub; svg.append(u); }
    }
    const wrap = div('ch-wrap' + (opts.animate === false || isReduced() ? ' ch-noanim' : ''));
    wrap.style.width = size + 'px';
    wrap.append(svg); el.append(wrap);
    const target = String(100 - frac * 100);
    if (opts.animate === false || isReduced()) arc.setAttribute('stroke-dashoffset', target);
    else requestAnimationFrame(() => requestAnimationFrame(() => arc.setAttribute('stroke-dashoffset', target)));
  }

  // ============================================================ DONUT
  function donut(el, data, opts) {
    opts = opts || {};
    if (!el) return;
    data = (data || []).filter(d => d && d.value > 0);
    const total = data.reduce((t, d) => t + d.value, 0);
    if (!total) return empty(el, opts.emptyText);
    const fmtV = makeFormat(opts, 0);
    const C = opts.center;
    mount(el, opts, (wrap) => {
      const box = div('ch-donut');
      const svg = s('svg', { class: 'ch-svg', viewBox: '0 0 160 160', role: 'img' });
      const R = 64, SW = 12;
      svg.append(s('circle', { cx: 80, cy: 80, r: R, fill: 'none' }, `stroke:var(--fill);stroke-width:${SW}`));
      const segs = [], rows = [];
      let acc = 0;
      const cVal = s('text', { x: 80, y: 84, 'text-anchor': 'middle', 'font-size': 28, 'font-weight': 700 }, 'fill:var(--fg);letter-spacing:-.04em');
      const cLab = s('text', { x: 80, y: 102, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600 }, 'fill:var(--fg-2)');
      function setCenter(d) {
        if (d) {
          cVal.textContent = Math.round(d.value / total * 100) + '%';
          cLab.textContent = d.label.length > 16 ? d.label.slice(0, 15) + '…' : d.label;
        } else {
          cVal.textContent = C && C.value != null ? C.value : numFmt(total, 0);
          cLab.textContent = C && C.label != null ? C.label : (opts.unit || '');
        }
      }
      function setActive(i) {
        segs.forEach((sg, j) => { sg.style.opacity = i < 0 || i === j ? 1 : .35; });
        rows.forEach((r, j) => { r.classList.toggle('on', j === i); });
        setCenter(i < 0 ? null : data[i]);
      }
      data.forEach((d, i) => {
        const color = d.color || PALETTE[i % PALETTE.length];
        d.color = color;
        const frac = d.value / total * 100, len = Math.max(0, frac - (data.length > 1 ? 1.2 : 0));
        const c = s('circle', { cx: 80, cy: 80, r: R, fill: 'none', pathLength: 100, transform: 'rotate(-90 80 80)', 'stroke-dasharray': `${len} ${100 - len}`, 'stroke-dashoffset': -(acc + (data.length > 1 ? .6 : 0)), class: 'ch-seg' }, `stroke:${color};stroke-width:${SW};animation-delay:${i * 60}ms`);
        acc += frac;
        c.addEventListener('pointerenter', () => setActive(i));
        c.addEventListener('pointerdown', () => setActive(i));
        c.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') setActive(-1); });
        svg.append(c); segs.push(c);
      });
      svg.append(cVal, cLab);
      setCenter(null);
      box.append(svg);
      const legend = div('ch-legend');
      data.forEach((d, i) => {
        const row = div('ch-leg');
        row.innerHTML = `<i style="background:${d.color}"></i><b>${esc(d.label)}</b><span>${fmtV(d.value)} · ${Math.round(d.value / total * 100)}%</span>`;
        row.addEventListener('pointerenter', () => setActive(i));
        row.addEventListener('pointerleave', () => setActive(-1));
        row.addEventListener('click', () => setActive(i));
        legend.append(row); rows.push(row);
      });
      box.append(legend);
      wrap.append(box);
    });
  }

  // ============================================================ HEAT
  /** Calendario a celle (settimane in colonna, giorni in riga), scala di opacità dell'accento; oggi ha un anello.
   *  values: {'YYYY-MM-DD': numero} · opts {weeks=12, unit, format, animate, emptyText} */
  function heat(el, values, opts) {
    opts = opts || {};
    if (!el) return;
    values = values || {};
    const weeks = opts.weeks || 12;
    const fmtV = typeof opts.format === 'function' ? opts.format : (v => numFmt(v, 0) + (opts.unit ? ' ' + opts.unit : ''));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const monday = new Date(today); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const first = new Date(monday); first.setDate(first.getDate() - (weeks - 1) * 7);
    const key = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const cells = [];
    let max = 0;
    for (let w = 0; w < weeks; w++) for (let r = 0; r < 7; r++) {
      const d = new Date(first); d.setDate(d.getDate() + w * 7 + r);
      if (d > today) continue;
      const v = +values[key(d)] || 0;
      max = Math.max(max, v);
      cells.push({ w, r, d, v });
    }
    if (!max && opts.emptyText !== false && !Object.keys(values).length) return empty(el, opts.emptyText);
    mount(el, opts, (wrap, W) => {
      const left = 16, top = 18, gap = 4;
      const cs = Math.max(8, Math.min(24, Math.floor((W - left - gap * (weeks - 1)) / weeks)));
      const gridW = left + weeks * cs + (weeks - 1) * gap;
      const H = top + 7 * cs + 6 * gap + 2;
      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img' });
      const ox = Math.max(0, (W - gridW) / 2);
      ['L', '', 'M', '', 'V', '', 'D'].forEach((t, r) => {
        if (!t) return;
        const tx = s('text', { x: ox, y: top + r * (cs + gap) + cs / 2 + 4, 'font-size': 10.5, 'font-weight': 500 }, 'fill:var(--fg-3)');
        tx.textContent = t; svg.append(tx);
      });
      let lastMonth = -1;
      for (let w = 0; w < weeks; w++) {
        const d = new Date(first); d.setDate(d.getDate() + w * 7);
        if (d.getMonth() !== lastMonth && (d.getDate() <= 7)) {
          lastMonth = d.getMonth();
          const tx = s('text', { x: ox + left + w * (cs + gap), y: 10, 'font-size': 10.5, 'font-weight': 500 }, 'fill:var(--fg-3)');
          tx.textContent = d.toLocaleDateString('it-IT', { month: 'short' }).replace('.', ''); svg.append(tx);
        }
      }
      const tip = makeTip(wrap, svg, W);
      const OP = [0, .3, .52, .76, 1];
      cells.forEach(c => {
        const x = ox + left + c.w * (cs + gap), y = top + c.r * (cs + gap);
        const lvl = !c.v ? 0 : (c.v / max > .75 ? 4 : c.v / max > .5 ? 3 : c.v / max > .25 ? 2 : 1);
        const isToday = +c.d === +today;
        const rect = s('rect', { x, y, width: cs, height: cs, rx: Math.max(3, cs * .3), class: 'ch-fade' },
          (lvl ? `fill:var(--accent);fill-opacity:${OP[lvl]}` : 'fill:var(--fill)') + (isToday ? ';stroke:var(--accent);stroke-width:1.6' : '') + `;--d:${c.w * 22}ms`);
        const show = () => tip.show(x + cs / 2, y - 2, `<b>${c.v ? esc(fmtV(c.v)) : 'Riposo'}</b><small>${esc(c.d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }))}</small>`);
        rect.addEventListener('pointerenter', show);
        rect.addEventListener('pointerdown', show);
        rect.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') tip.hide(); });
        svg.append(rect);
      });
      wrap.append(svg);
    });
  }

  window.Charts = { bar, line, area, spark, hbar, ring, donut, heat, PALETTE };
})();
