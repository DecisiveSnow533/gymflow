/* GymFlow — gestione tema: applica le impostazioni di aspetto su <html>. */
(function () {
  // v3.0/v4.0: "Blu notte" (il blu del sito) è il primo preset e il default. In scuro diventa più luminoso (#3B6FF0, come il sito).
  // Grafite = monocromatico: accento nero in chiaro, quasi bianco in scuro.
  const BLU_NOTTE = '#1D4ED8', BLU_NOTTE_DARK = '#3B6FF0';
  const GRAPHITE = '#1C1C1E', GRAPHITE_DARK = '#F4F5F8';
  const PRESETS = [
    { id: 'blunotte', name: 'Blu notte', accent: BLU_NOTTE, accent2: '#4F46E5' },
    { id: 'grafite', name: 'Grafite', accent: GRAPHITE, accent2: GRAPHITE },
    { id: 'oceano', name: 'Oceano', accent: '#0A84FF', accent2: '#5AC8FA' },
    { id: 'tramonto', name: 'Tramonto', accent: '#FF9F0A', accent2: '#FF453A' },
    { id: 'foresta', name: 'Foresta', accent: '#30D158', accent2: '#0FA968' },
    { id: 'viola', name: 'Viola', accent: '#BF5AF2', accent2: '#5E5CE6' },
    { id: 'rosa', name: 'Rosa', accent: '#FF375F', accent2: '#FF7AB6' },
    { id: 'notte', name: 'Ghiaccio', accent: '#64D2FF', accent2: '#5E5CE6', theme: 'dark', radius: 'xl', font: 'rounded', glass: true },
    { id: 'carta', name: 'Carta', accent: '#A2845E', accent2: '#E3C9A0', theme: 'light', radius: 'md', font: 'serif', glass: false }
  ];
  const BG = { light: '#F5F5F7', dark: '#000000' };
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let inited = false;

  function parseHex(hex) {
    let h = String(hex || '').trim().replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  function luminance([r, g, b]) {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function toHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }
  function fromHsl(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }
  function resolveTheme(t) {
    if (t === 'light' || t === 'dark') return t;
    return mq && mq.matches ? 'dark' : 'light';
  }
  // accento effettivo per il tema (schiarimento in scuro, leggibilità)
  function effectiveAccent(accent, theme) {
    let acc = String(accent || '').toUpperCase() || BLU_NOTTE;
    if (theme === 'dark' && acc === GRAPHITE) acc = GRAPHITE_DARK;     // monocromatico: in scuro l'accento diventa chiaro
    if (theme === 'dark' && acc === BLU_NOTTE) acc = BLU_NOTTE_DARK;   // blu notte più luminoso sul nero
    let rgb = parseHex(acc) || parseHex(BLU_NOTTE);
    // mai accento scuro-su-scuro (quasi nero in scuro => grigio chiaro) né chiaro-su-chiaro
    if (theme === 'dark' && luminance(rgb) < 0.06) rgb = parseHex(GRAPHITE_DARK);
    else if (theme === 'light' && luminance(rgb) > 0.8) rgb = parseHex(GRAPHITE);
    return rgb;
  }
  const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // v4.0: accento usato come TESTO/icone su fondo neutro. In chiaro = accento (scurito solo se poco leggibile sul bianco);
  // in scuro = accento schiarito finché è leggibile sulle card #141416 (AA 4.5:1).
  function accentText(rgb, theme) {
    const bg = theme === 'dark' ? [20, 20, 22] : [255, 255, 255], to = theme === 'dark' ? [255, 255, 255] : [0, 0, 0];
    const min = theme === 'dark' ? 5 : 4.5;
    let t = 0, c = rgb;
    while (contrast(c, bg) < min && t < 1) { t = Math.min(1, t + 0.04); c = mix(rgb, to, t); }
    return c.map(Math.round);
  }

  // secondo colore del marchio (solo gradienti): quello del preset, altrimenti l'accento ruotato verso l'indaco (+20°), come nel sito
  function accentTwo(accentHex, rgb, theme) {
    const A = String(accentHex || '').toUpperCase();
    if (A === BLU_NOTTE || A === BLU_NOTTE_DARK) return parseHex(theme === 'dark' ? '#6366F1' : '#4F46E5');
    const p = PRESETS.find(x => x.accent.toUpperCase() === A);
    if (p && p.accent2 && p.accent2.toUpperCase() !== A) return parseHex(p.accent2);
    const [hh, ss, ll] = toHsl(rgb);
    if (ss < 12) return rgb;   // grigi: gradiente monocromatico
    return fromHsl(hh + 20, Math.min(100, ss + 4), ll).map(Math.round);
  }

  // cambio tema/accento con dissolvenza morbida (View Transitions) invece dello scatto
  let lastLook = null;
  function apply() {
    const s0 = (window.Store && Store.state && Store.state.settings) || {};
    const look = [resolveTheme(s0.theme), s0.accent, s0.radius, s0.font, s0.glass].join('|');
    const changed = lastLook !== null && look !== lastLook;
    lastLook = look;
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (changed && !reduce && document.startViewTransition && document.visibilityState === 'visible') {
      try {
        // cambi rapidi o pagina nascosta: la transizione viene saltata (AbortError/TimeoutError) → niente errori in console
        const t = document.startViewTransition(applyNow), quiet = p => { if (p && p.catch) p.catch(() => { }); };
        quiet(t.ready); quiet(t.finished); quiet(t.updateCallbackDone);
        return;
      } catch (e) { }
    }
    applyNow();
  }
  function applyNow() {
    migrate();
    const s = (window.Store && Store.state && Store.state.settings) || {};
    const root = document.documentElement;
    const theme = resolveTheme(s.theme);
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-radius', ['sm', 'md', 'lg', 'xl'].includes(s.radius) ? s.radius : 'xl');
    root.setAttribute('data-font', ['system', 'rounded', 'serif', 'mono'].includes(s.font) ? s.font : 'system');
    root.setAttribute('data-glass', s.glass === false || s.glass === 'off' ? 'off' : 'on');

    const rgb = effectiveAccent(s.accent, theme);
    const hex = toHex(rgb);
    const txt = accentText(rgb, theme);
    const fg = luminance(rgb) > 0.5 ? '#000000' : '#FFFFFF';
    root.style.setProperty('--accent', hex);
    root.style.setProperty('--accent-rgb', rgb.join(', '));
    root.style.setProperty('--accent-soft', 'rgba(' + rgb.join(',') + ',' + (theme === 'dark' ? '.18' : '.12') + ')');
    root.style.setProperty('--accent-fg', fg);
    root.toggleAttribute('data-accent-light', fg === '#000000');
    root.style.setProperty('--accent-text', toHex(txt));
    // v5.0: secondo colore del marchio (indaco del sito) e tinta chiara, SOLO per gradienti e riflessi
    const two = accentTwo(s.accent, rgb, theme);
    const light = mix(rgb, [255, 255, 255], 0.45).map(Math.round);
    root.style.setProperty('--accent-2', toHex(two));
    root.style.setProperty('--accent-2-rgb', two.join(', '));
    root.style.setProperty('--accent-light-rgb', (hex === BLU_NOTTE || hex === BLU_NOTTE_DARK ? [120, 160, 255] : light).join(', '));
    root.style.setProperty('--accent-light', 'rgb(' + (hex === BLU_NOTTE || hex === BLU_NOTTE_DARK ? '120,160,255' : light.join(',')) + ')');
    // colori dell'animazione di apertura (parte prima dell'app): accento, fondo e testo del tema attivo
    try {
      localStorage.setItem('gf-brand', JSON.stringify({
        a: hex.toLowerCase(), a2: toHex(two).toLowerCase(), fg, bg: BG[theme],
        ink: theme === 'dark' ? '#f5f5f7' : '#0b0b0f', ink2: theme === 'dark' ? '#8e8e93' : '#6e6e73'
      }));
    } catch (e) { }

    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
    meta.setAttribute('content', BG[theme]);
  }

  // Migrazioni una tantum (ognuna col suo flag; le scelte successive dell'utente restano)
  function migrate() {
    const s = window.Store && Store.state && Store.state.settings;
    if (!s) return;
    let changed = false;
    // Redesign v2: il vecchio default salvato ('lg') diventa 'xl'
    if (!s.radiusV2) { if (!s.radius || s.radius === 'lg') s.radius = 'xl'; s.radiusV2 = true; changed = true; }
    // v3.0: il vecchio accento di default (grafite o blu iOS) diventa "Blu notte". Il tema scelto NON cambia.
    if (!s.accentV3) {
      const a = String(s.accent || '').toUpperCase();
      if (!a || a === GRAPHITE || a === '#0A84FF') s.accent = BLU_NOTTE;
      s.accentV3 = true; changed = true;
    }
    if (changed) { try { Store.save('theme-migrate'); } catch (e) { } }
  }

  // v4 "Elegante": migrazione una tantum — tema chiaro per tutti (poi l'utente può rimettere Auto/Scuro dal Profilo)
  function migrateV4() {
    const s = window.Store && Store.state && Store.state.settings;
    if (!s || s.themeV4) return;
    s.theme = 'light';
    s.themeV4 = true;
    try { Store.save('change'); } catch (e) { }
  }

  function init() {
    migrateV4();
    apply();
    if (inited) return;
    inited = true;
    if (window.Store) Store.on((st, reason) => { if (reason === 'change' || reason === 'import' || reason === 'reset') apply(); });
    if (mq) {
      const onMq = () => { const s = (window.Store && Store.state.settings) || {}; if (!s.theme || s.theme === 'auto') apply(); };
      if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
    }
  }

  /** colori pronti per un tema ('light' | 'dark') con l'accento scelto: servono ai widget Android, che si disegnano fuori dall'app.
      a/a2 = gradiente, l = riflesso chiaro, on = testo sopra l'accento, t = accento come testo, b = accento come testo su bianco */
  function palette(theme) {
    const s = (window.Store && Store.state && Store.state.settings) || {};
    const rgb = effectiveAccent(s.accent, theme), hex = toHex(rgb);
    const light = hex === BLU_NOTTE || hex === BLU_NOTTE_DARK ? [120, 160, 255] : mix(rgb, [255, 255, 255], 0.45);
    return { a: hex, a2: toHex(accentTwo(s.accent, rgb, theme)), l: toHex(light), on: luminance(rgb) > 0.5 ? '#000000' : '#FFFFFF', t: toHex(accentText(rgb, theme)), b: toHex(accentText(rgb, 'light')) };
  }

  window.Theme = { init, apply, palette, PRESETS, resolveTheme, BLU_NOTTE };
})();
