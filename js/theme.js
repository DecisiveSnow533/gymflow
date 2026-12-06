/* GymFlow — gestione tema: applica le impostazioni di aspetto su <html>. */
(function () {
  // v3.0: "Blu notte" (il blu del sito) è il primo preset e il default. In scuro diventa più luminoso (#3B6FF0, come il sito).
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
  // colori derivati: secondo colore dei gradienti (verso l'indaco) e tinta chiara per riflessi/inizio grafici
  function derived(rgb, theme) {
    const hex = toHex(rgb);
    if (hex === BLU_NOTTE) return { a2: '#4F46E5', light: [120, 160, 255] };
    if (hex === BLU_NOTTE_DARK) return { a2: '#6366F1', light: [120, 160, 255] };
    const [h, s, l] = toHsl(rgb);
    if (s < 8) return { a2: hex, light: theme === 'dark' ? [200, 200, 206] : [150, 150, 158] };   // grafite: niente colore
    return {
      a2: toHex(fromHsl(h + 18, Math.min(100, s), Math.max(35, Math.min(62, l)))),
      light: fromHsl(h, Math.min(100, Math.max(70, s)), 74)
    };
  }

  function apply() {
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
    const d = derived(rgb, theme);
    root.style.setProperty('--accent', hex);
    root.style.setProperty('--accent-rgb', rgb.join(', '));
    root.style.setProperty('--accent-soft', 'rgba(' + rgb.join(',') + ',' + (theme === 'dark' ? '.18' : '.12') + ')');
    root.style.setProperty('--accent-fg', luminance(rgb) > 0.5 ? '#000000' : '#FFFFFF');
    root.style.setProperty('--accent-2', d.a2);
    root.style.setProperty('--accent-light', 'rgb(' + d.light.map(Math.round).join(', ') + ')');
    // colore del logo per l'animazione di apertura (che parte prima dell'app e ha sempre lo sfondo nero)
    try {
      const sp = effectiveAccent(s.accent, 'dark');
      localStorage.setItem('gf-brand', JSON.stringify({ a: toHex(sp).toLowerCase(), fg: luminance(sp) > 0.5 ? '#000000' : '#FFFFFF' }));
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

  window.Theme = { init, apply, PRESETS, resolveTheme, BLU_NOTTE };
})();
