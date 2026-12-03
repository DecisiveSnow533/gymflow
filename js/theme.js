/* GymFlow — gestione tema: applica le impostazioni di aspetto su <html>. */
(function () {
  // Grafite = monocromatico: accento nero in chiaro, quasi bianco in scuro (vedi GRAPHITE sotto). accent2 non più usato dalla UI (v3: niente gradienti).
  const GRAPHITE = '#1C1C1E', GRAPHITE_DARK = '#F4F5F8';
  const PRESETS = [
    { id: 'grafite', name: 'Grafite', accent: GRAPHITE, accent2: GRAPHITE },
    { id: 'oceano', name: 'Oceano', accent: '#0A84FF', accent2: '#5AC8FA' },
    { id: 'tramonto', name: 'Tramonto', accent: '#FF9F0A', accent2: '#FF453A' },
    { id: 'foresta', name: 'Foresta', accent: '#30D158', accent2: '#0FA968' },
    { id: 'viola', name: 'Viola', accent: '#BF5AF2', accent2: '#5E5CE6' },
    { id: 'rosa', name: 'Rosa', accent: '#FF375F', accent2: '#FF7AB6' },
    { id: 'notte', name: 'Notte', accent: '#64D2FF', accent2: '#5E5CE6', theme: 'dark', radius: 'xl', font: 'rounded', glass: true },
    { id: 'carta', name: 'Carta', accent: '#A2845E', accent2: '#E3C9A0', theme: 'light', radius: 'md', font: 'serif', glass: false }
  ];
  const BG = { light: '#F3F4F7', dark: '#0E0F13' };
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let inited = false;

  function parseHex(hex) {
    let h = String(hex || '').trim().replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function luminance([r, g, b]) {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function resolveTheme(t) {
    if (t === 'light' || t === 'dark') return t;
    return mq && mq.matches ? 'dark' : 'light';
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

    let acc = String(s.accent || '').toUpperCase();
    if (theme === 'dark' && acc === GRAPHITE) acc = GRAPHITE_DARK;   // monocromatico: in scuro l'accento diventa chiaro
    let rgb = parseHex(acc) || [10, 132, 255];
    // leggibilità: mai accento scuro-su-scuro (quasi nero in scuro => grigio chiaro) né chiaro-su-chiaro
    if (theme === 'dark' && luminance(rgb) < 0.1) rgb = parseHex(GRAPHITE_DARK);
    else if (theme === 'light' && luminance(rgb) > 0.8) rgb = parseHex(GRAPHITE);
    const hex = '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
    root.style.setProperty('--accent', hex);
    root.style.setProperty('--accent-soft', 'rgba(' + rgb.join(',') + ',' + (theme === 'dark' ? '.14' : '.10') + ')');
    root.style.setProperty('--accent-fg', luminance(rgb) > 0.5 ? '#000000' : '#FFFFFF');
    // colore del logo per l'animazione di apertura (che parte prima dell'app e ha sempre lo sfondo scuro)
    try {
      let sp = parseHex(String(s.accent || '').toUpperCase() === GRAPHITE ? GRAPHITE_DARK : s.accent) || [10, 132, 255];
      if (luminance(sp) < 0.1) sp = parseHex(GRAPHITE_DARK);
      const spHex = '#' + sp.map(v => v.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('gf-brand', JSON.stringify({ a: spHex, fg: luminance(sp) > 0.5 ? '#000000' : '#FFFFFF' }));
    } catch (e) { }

    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
    meta.setAttribute('content', BG[theme]);
  }

  // Redesign v2: il vecchio default salvato ('lg') diventa 'xl' una sola volta (flag radiusV2); le scelte successive restano.
  function migrate() {
    const s = window.Store && Store.state && Store.state.settings;
    if (!s || s.radiusV2) return;
    if (!s.radius || s.radius === 'lg') s.radius = 'xl';
    s.radiusV2 = true;
    try { Store.save('theme-migrate'); } catch (e) { }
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

  window.Theme = { init, apply, PRESETS, resolveTheme };
})();
