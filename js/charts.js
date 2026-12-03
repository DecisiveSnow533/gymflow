/* GymFlow — grafici SVG leggeri v5: area liscia con scrub, sparkline, barre arrotondate, barre orizzontali (+ bar, line, donut, heat). Nessuna libreria, colori da variabili CSS.
   Uso: Charts.bar(el, data, opts) ecc. Ogni funzione svuota `el` e ridisegna; si adatta alla larghezza (ResizeObserver). */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  let uid = 0;

  // ---------- stili (iniettati una volta sola) ----------
  (function injectCSS() {
    if (document.getElementById('gf-charts-css')) return;
    const st = document.createElement('style');
    st.id = 'gf-charts-css';
    st.textContent = `
.ch-wrap{position:relative;width:100%;font-family:var(--font,system-ui,sans-serif)}
.ch-svg{display:block;width:100%;height:auto;overflow:visible;touch-action:pan-y;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.ch-svg text{font-family:inherit;font-variant-numeric:tabular-nums}
.ch-tip{position:absolute;left:0;top:0;pointer-events:none;background:var(--fg,#000);color:var(--bg,#fff);padding:6px 10px;border-radius:12px;font-size:12.5px;line-height:1.3;font-weight:500;white-space:nowrap;opacity:0;transform:translate(-50%,-100%) translateY(-8px);transition:opacity .18s ease-out;z-index:5;font-variant-numeric:tabular-nums}
.ch-tip.show{opacity:1}
.ch-tip small{display:block;font-size:11px;font-weight:400;opacity:.7}
.ch-empty{display:grid;place-items:center;min-height:90px;color:var(--fg-3,#888);font-size:14px;text-align:center}
.ch-bar{transform-box:fill-box;transform-origin:50% 100%;animation:ch-grow .24s ease-out both;animation-delay:calc(var(--i,0) * 12ms);transition:opacity .15s}
.ch-line{stroke-dasharray:1;animation:ch-draw .6s ease-out both}
.ch-fade{animation:ch-fade .24s ease-out both;animation-delay:var(--d,0ms)}
.ch-seg{animation:ch-seg .5s ease-out both;transition:opacity .15s}
.ch-noanim .ch-bar,.ch-noanim .ch-line,.ch-noanim .ch-fade,.ch-noanim .ch-seg{animation:none}
.ch-tip.dark{background:#fff;color:#0B0C10}
.ch-tip.row{display:flex;align-items:baseline;gap:8px;padding:6px 11px;border-radius:999px;font-size:13px;box-shadow:0 6px 18px rgba(0,0,0,.18)}
.ch-tip.row b{font-weight:700;font-size:14px}
.ch-tip.row small{display:inline;font-size:12px;opacity:.62}
.ch-draw{stroke-dasharray:1;animation:ch-draw .9s cubic-bezier(.3,.7,.2,1) both}
.ch-area{animation:ch-fade .9s ease-out .15s both}
.ch-halo{transform-box:fill-box;transform-origin:center;animation:ch-fade .3s ease-out .8s both,ch-pulse 2.4s ease-in-out 1.1s infinite}
.ch-noanim .ch-draw,.ch-noanim .ch-area,.ch-noanim .ch-halo{animation:none}
@keyframes ch-pulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.35);opacity:.45}}
.ch-hb{display:flex;flex-direction:column;gap:14px}
.ch-hb-row{display:grid;grid-template-columns:1fr auto;gap:6px 12px;align-items:baseline}
.ch-hb-l{font-size:15px;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ch-hb-v{font-size:14px;font-weight:650;color:var(--fg-2);font-variant-numeric:tabular-nums}
.ch-hb-track{grid-column:1/-1;height:10px;border-radius:999px;background:var(--fill);overflow:hidden}
.ch-hb-fill{display:block;height:100%;width:0;border-radius:999px;transition:width .8s cubic-bezier(.22,.9,.28,1);transition-delay:calc(var(--i,0) * 60ms)}
.ch-noanim .ch-hb-fill{transition:none}
@keyframes ch-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes ch-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes ch-fade{from{opacity:0}to{opacity:1}}
@keyframes ch-seg{from{stroke-dasharray:0 100}}
@media (prefers-reduced-motion:reduce){.ch-bar,.ch-line,.ch-fade,.ch-seg,.ch-draw,.ch-area,.ch-halo{animation:none!important}.ch-tip,.ch-hb-fill{transition:none}}
.ch-donut{display:flex;flex-wrap:wrap;align-items:center;gap:14px 20px}
.ch-donut .ch-svg{width:min(100%,160px);flex:0 0 auto;margin:0 auto}
.ch-legend{flex:1 1 150px;min-width:0;display:flex;flex-direction:column;gap:2px}
.ch-leg{display:flex;align-items:center;gap:10px;padding:6px 6px;border-radius:10px;font-size:14px;cursor:default;transition:background .15s,opacity .15s}
.ch-leg.on{background:var(--fill,rgba(120,120,128,.12))}
.ch-leg i{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
.ch-leg b{flex:1;font-weight:500;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ch-leg span{color:var(--fg-2,#555);font-variant-numeric:tabular-nums;font-size:13px}
`;
    document.head.appendChild(st);
  })();

  // ---------- util ----------
  // monocromatica: accent a intensita' decrescente (poi grigio)
  const PALETTE = [100, 76, 58, 44, 32, 22].map(p => p === 100 ? 'var(--accent)' : `color-mix(in srgb, var(--accent) ${p}%, var(--bg-elev))`).concat(['var(--fg-3)']);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const numFmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('it-IT', { maximumFractionDigits: d });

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
  function isReduced() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }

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

  function empty(el, msg) {
    el.innerHTML = '';
    el.append(div('ch-empty', esc(msg || 'Nessun dato')));
  }

  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  /** barra con angoli arrotondati (sopra raggio r, sotto raggio <=3) */
  function roundedTop(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    const b = Math.min(r, 3);
    return `M${x},${y + h - b}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - b}Q${x + w},${y + h} ${x + w - b},${y + h}H${x + b}Q${x},${y + h} ${x},${y + h - b}Z`;
  }
  function labelStep(n, slot, minPx) { return Math.max(1, Math.ceil(minPx / slot)); }

  // ============================================================ BAR
  function bar(el, data, opts) {
    opts = opts || {};
    if (!el) return;
    if (!data || !data.length || !data.some(d => d.value > 0)) return empty(el, opts.emptyText);
    const fmtV = makeFormat(opts);
    const H = opts.height || 170;
    mount(el, opts, (wrap, W) => {
      const top = 20, bottom = 24, plotH = H - top - bottom;
      const n = data.length, slot = W / n, bw = Math.min(slot * 0.56, 32);
      const max = Math.max(...data.map(d => d.value)) || 1;
      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img' });
      svg.style.height = 'auto';
      // solo la linea di base, tenue
      svg.append(s('line', { x1: 0, x2: W, y1: top + plotH, y2: top + plotH }, 'stroke:var(--sep);stroke-width:1'));
      const anyHi = data.some(d => d.highlight);
      const step = labelStep(n, slot, 38);
      const bars = [];
      const tip = makeTip(wrap, svg, W);
      let activeI = -1;
      function setActive(i) {
        activeI = i;
        bars.forEach((b, j) => { if (b) b.style.opacity = i < 0 ? b.dataset.base : (j === i ? 1 : .25); });
      }
      data.forEach((d, i) => {
        const cx = slot * i + slot / 2;
        const h = d.value > 0 ? Math.max(3, plotH * d.value / max) : 0;
        const hi = anyHi ? !!d.highlight : true;
        if (h > 0) {
          const p = s('path', { d: roundedTop(cx - bw / 2, top + plotH - h, bw, h, Math.min(9, bw / 2)), class: 'ch-bar' }, `fill:${hi ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 28%, var(--bg-elev))'};--i:${i}`);
          p.dataset.base = 1;
          svg.append(p); bars.push(p);
        } else {
          svg.append(s('rect', { x: cx - bw / 2, y: top + plotH - 2, width: bw, height: 2, rx: 1 }, 'fill:var(--sep)')); bars.push(null);
        }
        if (anyHi && d.highlight && d.value > 0) {
          const t = s('text', { x: cx, y: top + plotH - h - 6, 'text-anchor': 'middle', class: 'ch-fade', 'font-size': 12, 'font-weight': 600 }, 'fill:var(--fg);--d:300ms');
          t.textContent = fmtV(d.value); svg.append(t);
        }
        if ((n - 1 - i) % step === 0) {
          const t = s('text', { x: cx, y: H - 6, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 500 }, 'fill:var(--fg-2)');
          t.textContent = d.label; svg.append(t);
        }
      });
      // aree di tocco
      data.forEach((d, i) => {
        const hit = s('rect', { x: slot * i, y: 0, width: slot, height: H, fill: 'transparent' });
        const show = () => {
          setActive(i);
          const h = d.value > 0 ? Math.max(3, plotH * d.value / max) : 0;
          tip.show(slot * i + slot / 2, top + plotH - h, `${fmtV(d.value)}<small>${esc(d.tip || d.label)}</small>`);
        };
        hit.addEventListener('pointerenter', show);
        hit.addEventListener('pointerdown', show);
        hit.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { tip.hide(); setActive(-1); } });
        svg.append(hit);
      });
      document.addEventListener('pointerdown', function off(e) { if (!wrap.isConnected) return document.removeEventListener('pointerdown', off, true); if (!wrap.contains(e.target)) setActive(-1); }, true);
      wrap.prepend(svg);
    });
  }

  // ============================================================ LINE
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

  function line(el, data, opts) {
    opts = opts || {};
    if (!el) return;
    data = (data || []).filter(d => d && d.y != null && isFinite(d.y));
    if (!data.length) return empty(el, opts.emptyText);
    const fmtV = makeFormat(opts, 1);
    const H = opts.height || 180, mini = !!opts.mini;
    const timeBased = data.every(d => d.x instanceof Date || typeof d.x === 'number');
    if (timeBased) data = data.slice().sort((a, b) => +a.x - +b.x);
    const dFmt = d => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
    const dFmtFull = d => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
    const labelOf = d => timeBased ? dFmtFull(d.x) : String(d.x);

    mount(el, opts, (wrap, W) => {
      const padL = mini ? 6 : 40, padR = mini ? 8 : 14, padT = mini ? 8 : 16, padB = mini ? 8 : 26;
      const pw = W - padL - padR, ph = H - padT - padB;
      const ys = data.map(d => d.y);
      let lo = Math.min(...ys), hi = Math.max(...ys);
      if (opts.zero) lo = Math.min(lo, 0);
      if (hi === lo) { const e = Math.abs(hi) * 0.05 || 1; hi += e; lo -= e; }
      const padv = (hi - lo) * 0.1;
      lo -= padv; hi += padv;
      if (opts.zero && lo < 0 && Math.min(...ys) >= 0) lo = 0;
      const step = niceStep((hi - lo) / 3);
      const ticks = [];
      for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
      const Y = v => padT + ph * (1 - (v - lo) / (hi - lo));
      const n = data.length;
      let X;
      if (timeBased) {
        const t0 = +data[0].x, t1 = +data[n - 1].x;
        X = i => padL + (t1 === t0 ? pw / 2 : pw * (+data[i].x - t0) / (t1 - t0));
      } else X = i => padL + (n === 1 ? pw / 2 : pw * i / (n - 1));
      const pts = data.map((d, i) => ({ x: X(i), y: Y(d.y) }));

      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img' });

      if (!mini) {
        const decimals = step < 0.1 ? 2 : step < 1 ? 1 : 0;
        ticks.forEach(t => {
          const y = Y(t);
          svg.append(s('line', { x1: padL, x2: W - padR, y1: y, y2: y }, 'stroke:var(--sep);stroke-width:1'));
          const tx = s('text', { x: padL - 8, y: y + 4, 'text-anchor': 'end', 'font-size': 11 }, 'fill:var(--fg-2)');
          tx.textContent = numFmt(t, decimals); svg.append(tx);
        });
        // etichette asse x
        if (timeBased) {
          const cnt = n === 1 ? 1 : (pw > 300 ? 4 : 3);
          const t0 = +data[0].x, t1 = +data[n - 1].x;
          for (let k = 0; k < cnt; k++) {
            const f = cnt === 1 ? .5 : k / (cnt - 1);
            const tx = s('text', { x: padL + pw * f, y: H - 6, 'text-anchor': cnt === 1 ? 'middle' : (k === 0 ? 'start' : k === cnt - 1 ? 'end' : 'middle'), 'font-size': 11 }, 'fill:var(--fg-2)');
            tx.textContent = dFmt(t0 + (t1 - t0) * f); svg.append(tx);
          }
        } else {
          const slot = n > 1 ? pw / (n - 1) : pw, st = labelStep(n, slot, 52);
          data.forEach((d, i) => {
            if ((n - 1 - i) % st) return;
            const tx = s('text', { x: pts[i].x, y: H - 6, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', 'font-size': 11 }, 'fill:var(--fg-2)');
            tx.textContent = String(d.x); svg.append(tx);
          });
        }
      }

      const smooth = opts.smooth !== false && n > 2;
      const dPath = n === 1 ? '' : (smooth ? smoothPath(pts) : pts.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ',' + q.y.toFixed(1)).join(''));
      if (n > 1) {
        svg.append(s('path', { d: dPath, pathLength: 1, class: 'ch-line', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, 'stroke:var(--accent);stroke-width:1.8'));
      }
      // ultima punta
      const L = pts[n - 1];
      svg.append(s('circle', { cx: L.x, cy: L.y, r: 4, class: 'ch-fade' }, 'fill:var(--bg-elev);stroke:var(--accent);stroke-width:1.8;--d:400ms'));
      if (!mini) {
        const lt = s('text', { x: Math.min(L.x, W - 4), y: L.y - 14, 'text-anchor': L.x > W - 50 ? 'end' : 'middle', 'font-size': 12, 'font-weight': 600, class: 'ch-fade' }, 'fill:var(--fg);--d:450ms');
        lt.textContent = fmtV(data[n - 1].y); svg.append(lt);
      }

      // interazione
      const guide = s('line', { y1: padT, y2: padT + ph, visibility: 'hidden' }, 'stroke:var(--sep);stroke-width:1');
      const dot = s('circle', { r: 4, visibility: 'hidden' }, 'fill:var(--bg-elev);stroke:var(--accent);stroke-width:1.8');
      svg.append(guide, dot);
      const tip = makeTip(wrap, svg, W);
      const hit = s('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent' });
      function near(e) {
        const r = svg.getBoundingClientRect();
        const px = (e.clientX - r.left) * (W / r.width);
        let bi = 0, bd = Infinity;
        pts.forEach((q, i) => { const dd = Math.abs(q.x - px); if (dd < bd) { bd = dd; bi = i; } });
        const q = pts[bi];
        guide.setAttribute('x1', q.x); guide.setAttribute('x2', q.x); guide.setAttribute('visibility', 'visible');
        dot.setAttribute('cx', q.x); dot.setAttribute('cy', q.y); dot.setAttribute('visibility', 'visible');
        tip.show(q.x, q.y - 4, `${fmtV(data[bi].y)}<small>${esc(data[bi].label || labelOf(data[bi]))}</small>`);
      }
      hit.addEventListener('pointerdown', near);
      hit.addEventListener('pointermove', near);
      hit.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { tip.hide(); guide.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); } });
      svg.append(hit);
      wrap.prepend(svg);
    });
  }

  // ============================================================ AREA
  const smoothD = pts => pts.length < 2 ? '' : (pts.length < 3 ? pts.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ',' + q.y.toFixed(1)).join('') : smoothPath(pts));

  /** Grafico ad area liscio con gradiente, punto finale con alone e scrub (pointer events).
   *  data: [{x:Date|number, y:number, label?}] · opts: {height, smooth, scrub, onScrub(point|null,i), dark, format, unit, zero, axis, xFormat, animate} */
  function area(el, data, opts) {
    opts = opts || {};
    if (!el) return;
    data = (data || []).filter(d => d && d.y != null && isFinite(d.y));
    if (!data.length) return empty(el, opts.emptyText);
    const dark = !!opts.dark, scrub = opts.scrub !== false;
    const fmtV = makeFormat(opts, 1);
    const H = opts.height || 190, axis = opts.axis !== false;
    const timeBased = data.every(d => d.x instanceof Date || typeof d.x === 'number');
    if (timeBased) data = data.slice().sort((a, b) => +a.x - +b.x);
    const dShort = d => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }).replace('.', '');
    const xFmt = opts.xFormat || dShort;
    const labelOf = d => d.label || (timeBased ? new Date(d.x).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : String(d.x));
    const C = {
      stroke: dark ? 'color-mix(in srgb, var(--accent) 42%, #fff)' : 'var(--accent)',
      top: dark ? .40 : .30,
      axis: dark ? 'rgba(255,255,255,.55)' : 'var(--fg-2)',
      base: dark ? 'rgba(255,255,255,.12)' : 'var(--sep)',
      guide: dark ? 'rgba(255,255,255,.45)' : 'var(--fg-3)',
      dotFill: dark ? '#fff' : 'var(--bg-elev)'
    };
    mount(el, opts, (wrap, W) => {
      const padL = 6, padR = 10, padT = scrub ? 38 : 18, padB = axis ? 24 : 10;
      const pw = W - padL - padR, ph = H - padT - padB, n = data.length;
      const ys = data.map(d => d.y);
      let lo = Math.min(...ys), hi = Math.max(...ys);
      if (opts.zero) lo = Math.min(0, lo);
      if (hi === lo) { const e = Math.abs(hi) * .05 || 1; hi += e; if (!opts.zero) lo -= e; }
      if (!opts.zero) { const pv = (hi - lo) * .12; lo -= pv; hi += pv; } else hi += (hi - lo) * .08;
      const Y = v => padT + ph * (1 - (v - lo) / (hi - lo));
      let X;
      if (timeBased && n > 1) { const t0 = +data[0].x, t1 = +data[n - 1].x; X = i => padL + (t1 === t0 ? pw / 2 : pw * (+data[i].x - t0) / (t1 - t0)); }
      else X = i => padL + (n === 1 ? pw / 2 : pw * i / (n - 1));
      const pts = data.map((d, i) => ({ x: X(i), y: Y(d.y) }));
      const baseY = padT + ph;
      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img' });
      const gid = 'cha' + (++uid);
      const defs = s('defs');
      const g = s('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
      g.append(s('stop', { offset: '0%' }, `stop-color:${C.stroke};stop-opacity:${C.top}`), s('stop', { offset: '100%' }, `stop-color:${C.stroke};stop-opacity:0`));
      defs.append(g); svg.append(defs);
      svg.append(s('line', { x1: padL, x2: W - padR, y1: baseY, y2: baseY }, `stroke:${C.base};stroke-width:1`));
      if (axis) {
        const cnt = n === 1 ? 1 : (n < 4 ? 2 : 3);
        for (let k = 0; k < cnt; k++) {
          const f = cnt === 1 ? .5 : k / (cnt - 1);
          const i = Math.round((n - 1) * f);
          const tx = s('text', { x: cnt === 1 ? W / 2 : (k === 0 ? padL : k === cnt - 1 ? W - padR : pts[i].x), y: H - 5, 'text-anchor': cnt === 1 ? 'middle' : (k === 0 ? 'start' : k === cnt - 1 ? 'end' : 'middle'), 'font-size': 11, 'font-weight': 500 }, `fill:${C.axis}`);
          tx.textContent = data[i].xl || (timeBased ? xFmt(data[i].x) : String(data[i].x));
          svg.append(tx);
        }
      }
      const smooth = opts.smooth !== false;
      const dPath = n === 1 ? '' : (smooth ? smoothD(pts) : pts.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ',' + q.y.toFixed(1)).join(''));
      if (n > 1) {
        svg.append(s('path', { d: dPath + `L${pts[n - 1].x.toFixed(1)},${baseY}L${pts[0].x.toFixed(1)},${baseY}Z`, class: 'ch-area' }, `fill:url(#${gid})`));
        svg.append(s('path', { d: dPath, pathLength: 1, class: 'ch-draw', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, `stroke:${C.stroke};stroke-width:2.6`));
      }
      const L = pts[n - 1];
      svg.append(s('circle', { cx: L.x, cy: L.y, r: 11, class: 'ch-halo' }, `fill:${C.stroke};fill-opacity:.28`));
      svg.append(s('circle', { cx: L.x, cy: L.y, r: 4.8, class: 'ch-fade' }, `fill:${C.dotFill};stroke:${C.stroke};stroke-width:2.4;--d:700ms`));

      if (scrub) {
        const guide = s('line', { y1: padT - 6, y2: baseY, visibility: 'hidden' }, `stroke:${C.guide};stroke-width:1;stroke-dasharray:3 3`);
        const dot = s('circle', { r: 6, visibility: 'hidden' }, `fill:${C.dotFill};stroke:${C.stroke};stroke-width:3`);
        svg.append(guide, dot);
        const tip = makeTip(wrap, svg, W);
        tip.el.classList.add('row'); if (dark) tip.el.classList.add('dark');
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
          guide.setAttribute('x1', q.x); guide.setAttribute('x2', q.x); guide.setAttribute('visibility', 'visible');
          dot.setAttribute('cx', q.x); dot.setAttribute('cy', q.y); dot.setAttribute('visibility', 'visible');
          tip.show(q.x, 36, `<b>${esc(fmtV(data[bi].y))}</b><small>${esc(labelOf(data[bi]))}</small>`);
          if (opts.onScrub) opts.onScrub(data[bi], bi);
        };
        const end = () => {
          if (cur < 0) return;
          cur = -1; tip.hide(); guide.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden');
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
  /** Mini grafico senza assi per tessere e righe. data: [numeri] o [{y}] · opts {color, height, zero, animate} */
  function spark(el, data, opts) {
    opts = Object.assign({}, opts || {});
    if (!el) return;
    const ys = (data || []).map(d => typeof d === 'number' ? d : d && d.y).filter(v => v != null && isFinite(v));
    if (!ys.length) { el.innerHTML = ''; return; }
    const H = opts.height || 34, color = opts.color || 'var(--accent)', n = ys.length;
    opts.minW = 30;
    mount(el, opts, (wrap, W) => {
      const p = 4, pw = W - p * 2, ph = H - p * 2;
      let lo = Math.min(...ys), hi = Math.max(...ys);
      if (opts.zero) lo = Math.min(0, lo);
      if (hi === lo) { hi += 1; lo -= 1; }
      const pts = ys.map((v, i) => ({ x: p + (n === 1 ? pw / 2 : pw * i / (n - 1)), y: p + ph * (1 - (v - lo) / (hi - lo)) }));
      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-hidden': 'true' });
      svg.style.touchAction = 'auto';
      const gid = 'chs' + (++uid);
      const g = s('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
      g.append(s('stop', { offset: '0%' }, `stop-color:${color};stop-opacity:.28`), s('stop', { offset: '100%' }, `stop-color:${color};stop-opacity:0`));
      const defs = s('defs'); defs.append(g); svg.append(defs);
      if (n > 1) {
        const d = smoothD(pts);
        svg.append(s('path', { d: d + `L${pts[n - 1].x.toFixed(1)},${H}L${pts[0].x.toFixed(1)},${H}Z`, class: 'ch-area' }, `fill:url(#${gid})`));
        svg.append(s('path', { d, pathLength: 1, class: 'ch-draw', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, `stroke:${color};stroke-width:2`));
      }
      const L = pts[n - 1];
      svg.append(s('circle', { cx: L.x, cy: L.y, r: 3, class: 'ch-fade' }, `fill:${color};--d:500ms`));
      wrap.append(svg);
    });
  }

  // ============================================================ HBAR
  /** Barre orizzontali arrotondate con percentuale. data: [{label, value, color?}] · opts {animate} */
  function hbar(el, data, opts) {
    opts = opts || {};
    if (!el) return;
    data = (data || []).filter(d => d && d.value > 0);
    const total = data.reduce((t, d) => t + d.value, 0);
    if (!total) return empty(el, opts.emptyText);
    const max = Math.max(...data.map(d => d.value));
    const OP = [100, 82, 66, 54, 44, 36, 30];
    el.innerHTML = '';
    const still = opts.animate === false || isReduced();
    const box = div('ch-hb' + (still ? ' ch-noanim' : ''));
    const fills = [];
    data.forEach((d, i) => {
      const row = div('ch-hb-row');
      const bg = d.color || `color-mix(in srgb, var(--accent) ${OP[Math.min(i, OP.length - 1)]}%, transparent)`;
      row.innerHTML = `<span class="ch-hb-l">${esc(d.label)}</span><span class="ch-hb-v">${Math.round(d.value / total * 100)}%</span><span class="ch-hb-track"><span class="ch-hb-fill" style="background:${bg};--i:${i}"></span></span>`;
      fills.push([row.querySelector('.ch-hb-fill'), Math.max(4, d.value / max * 100)]);
      box.append(row);
    });
    el.append(box);
    const go = () => fills.forEach(([f, w]) => { f.style.width = w + '%'; });
    if (still) go(); else requestAnimationFrame(() => requestAnimationFrame(go));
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
    mount(el, opts, (wrap, W) => {
      const box = div('ch-donut');
      const svg = s('svg', { class: 'ch-svg', viewBox: '0 0 160 160', role: 'img' });
      const R = 64, SW = 9;
      svg.append(s('circle', { cx: 80, cy: 80, r: R, fill: 'none' }, `stroke:var(--fill);stroke-width:${SW}`));
      const segs = [], rows = [];
      let acc = 0;
      const cVal = s('text', { x: 80, y: 82, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 500 }, 'fill:var(--fg)');
      const cLab = s('text', { x: 80, y: 100, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 500 }, 'fill:var(--fg-2)');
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
        const frac = d.value / total * 100, len = Math.max(0, frac - (data.length > 1 ? 1 : 0));
        const c = s('circle', { cx: 80, cy: 80, r: R, fill: 'none', pathLength: 100, transform: 'rotate(-90 80 80)', 'stroke-dasharray': `${len} ${100 - len}`, 'stroke-dashoffset': -(acc + (data.length > 1 ? .5 : 0)), class: 'ch-seg' }, `stroke:${color};stroke-width:${SW};animation-delay:${i * 60}ms`);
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
      const left = 18, top = 18, gap = 3;
      const cs = Math.max(8, Math.min(26, Math.floor((W - left - gap * (weeks - 1)) / weeks)));
      const gridW = left + weeks * cs + (weeks - 1) * gap;
      const H = top + 7 * cs + 6 * gap + 2;
      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img' });
      const ox = Math.max(0, (W - gridW) / 2);
      ['L', '', 'M', '', 'V', '', 'D'].forEach((t, r) => {
        if (!t) return;
        const tx = s('text', { x: ox, y: top + r * (cs + gap) + cs / 2 + 4, 'font-size': 10.5, 'font-weight': 500 }, 'fill:var(--fg-2)');
        tx.textContent = t; svg.append(tx);
      });
      let lastMonth = -1;
      for (let w = 0; w < weeks; w++) {
        const d = new Date(first); d.setDate(d.getDate() + w * 7);
        if (d.getMonth() !== lastMonth && (d.getDate() <= 7)) {
          lastMonth = d.getMonth();
          const tx = s('text', { x: ox + left + w * (cs + gap), y: 10, 'font-size': 10.5, 'font-weight': 500 }, 'fill:var(--fg-2)');
          tx.textContent = d.toLocaleDateString('it-IT', { month: 'short' }).replace('.', ''); svg.append(tx);
        }
      }
      const tip = makeTip(wrap, svg, W);
      const OP = [0, .3, .52, .76, 1];
      cells.forEach(c => {
        const x = ox + left + c.w * (cs + gap), y = top + c.r * (cs + gap);
        const lvl = !c.v ? 0 : (c.v / max > .75 ? 4 : c.v / max > .5 ? 3 : c.v / max > .25 ? 2 : 1);
        const isToday = +c.d === +today;
        const rect = s('rect', { x, y, width: cs, height: cs, rx: Math.max(3, cs * .34), class: 'ch-fade' },
          (lvl ? `fill:var(--accent);fill-opacity:${OP[lvl]}` : 'fill:var(--fill)') + (isToday ? ';stroke:var(--fg-3);stroke-width:1' : '') + `;--d:${c.w * 8}ms`);
        const show = () => tip.show(x + cs / 2, y, `${c.v ? fmtV(c.v) : 'Riposo'}<small>${c.d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })}</small>`);
        rect.addEventListener('pointerenter', show);
        rect.addEventListener('pointerdown', show);
        rect.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') tip.hide(); });
        svg.append(rect);
      });
      wrap.append(svg);
    });
  }


  // ============================================================ MINIBARS
  /** Mini barre arrotondate senza assi per le tessere. data: [numeri] · opts {color, height, animate}; l'ultima barra è piena, le altre più tenui. */
  function minibars(el, data, opts) {
    opts = Object.assign({}, opts || {});
    if (!el) return;
    const ys = (data || []).map(d => typeof d === 'number' ? d : d && d.y).filter(v => v != null && isFinite(v));
    if (!ys.length) { el.innerHTML = ''; return; }
    const H = opts.height || 56, color = opts.color || 'var(--accent)', n = ys.length, gap = n > 20 ? 2 : 3;
    opts.minW = 30;
    mount(el, opts, (wrap, W) => {
      const bw = Math.max(2, Math.min(22, (W - gap * (n - 1)) / n));
      const total = bw * n + gap * (n - 1), ox = Math.max(0, (W - total) / 2);
      const mx = Math.max(1, ...ys);
      const svg = s('svg', { class: 'ch-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-hidden': 'true' });
      svg.style.touchAction = 'auto';
      ys.forEach((v, i) => {
        const hh = v > 0 ? Math.max(5, (H - 2) * v / mx) : 3;
        const x = ox + i * (bw + gap);
        const op = v <= 0 ? .22 : (i === n - 1 ? 1 : .5);
        svg.append(s('path', { d: roundedTop(x, H - hh, bw, hh, Math.min(bw / 2, 6)), class: 'ch-bar' }, `fill:${color};fill-opacity:${op};--i:${i}`));
      });
      wrap.append(svg);
    });
  }

  // ============================================================ RING
  /** Anello di avanzamento. frac 0..1 · opts {size, stroke, color, animate} */
  function ring(el, frac, opts) {
    opts = opts || {};
    if (!el) return;
    const size = opts.size || 56, sw = opts.stroke || 6, r = (size - sw) / 2, C = 2 * Math.PI * r;
    frac = Math.max(0, Math.min(1, +frac || 0));
    el.innerHTML = '';
    const svg = s('svg', { class: 'ch-ring', viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: 'img', 'aria-hidden': 'true' });
    svg.style.display = 'block';
    svg.append(s('circle', { cx: size / 2, cy: size / 2, r, fill: 'none' }, `stroke:var(--fill-strong,var(--fill));stroke-width:${sw}`));
    const fg = s('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-linecap': 'round', transform: `rotate(-90 ${size / 2} ${size / 2})`, 'stroke-dasharray': C }, `stroke:${opts.color || 'var(--accent)'};stroke-width:${sw};transition:stroke-dashoffset .9s cubic-bezier(.22,.9,.28,1)`);
    const target = C * (1 - frac);
    const still = opts.animate === false || isReduced();
    fg.setAttribute('stroke-dashoffset', still ? target : C);
    svg.append(fg);
    el.append(svg);
    if (!still) requestAnimationFrame(() => requestAnimationFrame(() => fg.setAttribute('stroke-dashoffset', target)));
  }

  window.Charts = { bar, line, area, spark, hbar, donut, heat, minibars, ring, PALETTE };
})();
