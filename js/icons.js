/* GymFlow — icone SVG inline, stile v7 "GLASS MINIMAL": lineari, stroke 1.6 su viewBox 24, estremi e giunzioni arrotondati,
   currentColor, nessuna icona piena. Le dimensioni visive sono uniformate (area utile ~16-17px dentro i 24).
   Icons.svg(name, size = 20, {stroke, filled}) — `filled` è solo una velatura morbida (18% di colore), mai un riempimento pieno. */
(function () {
  // "punto" = tratto di lunghezza zero con cap tondo (resta una linea, ma visibile come puntino)
  const DOT = 'stroke-width="2.7"';
  const P = {
    'home': '<path d="M4 10.4 12 4l8 6.4V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.6 20.5v-5.4a1 1 0 0 1 1-1h2.8a1 1 0 0 1 1 1v5.4"/>',
    'calendar': '<rect x="4" y="5" width="16" height="15.5" rx="3.6"/><path d="M4 10h16M8.5 3.4v3.2M15.5 3.4v3.2"/>',
    'dumbbell': '<rect x="5.2" y="6.4" width="3" height="11.2" rx="1.3"/><rect x="15.8" y="6.4" width="3" height="11.2" rx="1.3"/><path d="M2.6 9.8v4.4M21.4 9.8v4.4M8.2 12h7.6"/>',
    // ---- icone delle schede (le sceglie l'utente al posto del colore) ----
    'w-chest': '<path d="M4.6 7.2C6.6 5.6 9.2 5 12 5s5.4.6 7.4 2.2v4.6c0 4.6-3.2 8.2-7.4 8.2s-7.4-3.6-7.4-8.2z"/><path d="M7.4 11.4c1.6 1.4 3.2 1.4 4.6 0 1.4 1.4 3 1.4 4.6 0M12 5v6.4"/>',
    'w-back': '<path d="M5.6 5.4 12 8.4l6.4-3v5.8l-2.2 8.6H7.8L5.6 11.2z"/><path d="M12 8.4v11.4M8.6 13.4 12 15l3.4-1.6"/>',
    'w-legs': '<path d="M8.6 3.4v6.8l-1.4 5.2 1.4 5.2H5.8M15.4 3.4v6.8l1.4 5.2-1.4 5.2h2.8"/><path d="M8.6 3.4h6.8"/>',
    'w-arm': '<path d="M5 20.2c-.4-4.4.6-8.2 3.4-10.8l2.2-4c.6-1 1.9-1.2 2.7-.4l.5.5c.7.7.6 1.8-.2 2.3l-1.8 1.4c2.8-.8 5.8.4 6.6 3.4.9 3.2-1.4 6.6-4.8 6.6z"/><path d="M9.4 15.2c1.6.6 3.4.4 4.6-.8"/>',
    'w-shoulders': '<circle cx="12" cy="6" r="2.6"/><path d="M4 19.6v-3.4c0-3.2 2.4-5.4 5.2-5.4h5.6c2.8 0 5.2 2.2 5.2 5.4v3.4"/><path d="M8.6 14.2v5.4M15.4 14.2v5.4"/>',
    'w-core': '<rect x="7" y="3.8" width="10" height="16.4" rx="4.2"/><path d="M12 3.8v16.4M7 9.2h10M7 14.6h10"/>',
    'w-run': '<circle cx="14.6" cy="4.6" r="1.9"/><path d="M7 21l3.2-5.4 3 2.2V22M10.2 15.6l1.6-6.2 3.6 2.4 3 .6M11.8 9.4 8 9.8 6 12.4"/>',
    'w-bike': '<circle cx="6" cy="16" r="3.6"/><circle cx="18" cy="16" r="3.6"/><path d="M6 16l3.8-7h5.4M18 16l-3.2-7M9.8 9l2.6 7H6M13.4 6H16"/>',
    'w-stretch': '<circle cx="12" cy="4.8" r="1.9"/><path d="M4 9.4l8 1.6 8-1.6M12 11v4.2l-4 5.4M12 15.2l4 5.4"/>',
    'w-full': '<circle cx="12" cy="4.6" r="1.9"/><path d="M5 9.2h14M12 9.2v5.4M12 14.6l-3.4 6M12 14.6l3.4 6"/><path d="M3.4 7.6v3.2M20.6 7.6v3.2"/>',
    // ---- icone per tipo di attrezzo (esercizi) ----
    'eq-barbell': '<path d="M2.5 12h19"/><rect x="4.8" y="6.2" width="2.6" height="11.6" rx="1.1"/><rect x="16.6" y="6.2" width="2.6" height="11.6" rx="1.1"/><path d="M9.2 9v6M14.8 9v6"/>',
    'eq-dumbbell': '<rect x="3" y="8" width="4.6" height="8" rx="1.7"/><rect x="16.4" y="8" width="4.6" height="8" rx="1.7"/><path d="M7.6 12h8.8M1.6 11v2M22.4 11v2"/>',
    'eq-machine': '<rect x="4" y="3.6" width="8.6" height="12.6" rx="1.6"/><path d="M4 7.8h8.6M4 12h8.6M12.6 9.6h4.2a2.2 2.2 0 0 1 2.2 2.2V16"/><path d="M3 20.4h18M8.3 16.2v4.2"/>',
    'eq-cable': '<circle cx="12" cy="6" r="3"/><path d="M9 6v9.2M15 6v4.6"/><circle cx="9" cy="17.8" r="2.3"/><rect x="13.2" y="10.6" width="3.6" height="5" rx="1.2"/>',
    'eq-body': '<circle cx="12" cy="5.2" r="2.2"/><path d="M12 8.4v6M6.4 11.4 12 9.4l5.6 2M12 14.4l-3.2 5.8M12 14.4l3.2 5.8"/>',
    'eq-kettlebell': '<path d="M8.6 9.6V7.8a3.4 3.4 0 0 1 6.8 0v1.8"/><path d="M12 9.6c-3.6 0-6 2.4-6 5.5 0 3 2.2 5 6 5s6-2 6-5c0-3.1-2.4-5.5-6-5.5z"/>',
    'eq-band': '<circle cx="6.2" cy="6.2" r="1.9"/><circle cx="17.8" cy="6.2" r="1.9"/><path d="M6.2 8.1C6.2 20 17.8 20 17.8 8.1"/>',
    'eq-cardio': '<path d="M12 20.2s-7.4-4.7-7.4-10.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.4 2.2c0 5.7-7.4 10.4-7.4 10.4z"/><path d="M7.4 12.4h2.4l1.2-2.4 2 4.4 1.2-2h2.4"/>',
    'eq-other': '<rect x="4" y="15.6" width="16" height="3.8" rx="1.3"/><rect x="6.4" y="10.4" width="11.2" height="3.8" rx="1.3"/><rect x="8.8" y="5.2" width="6.4" height="3.8" rx="1.3"/>',
    'chart': '<path d="M4.5 20.5h15"/><rect x="5.5" y="11.5" width="3.4" height="9" rx="1.2"/><rect x="10.3" y="4.5" width="3.4" height="16" rx="1.2"/><rect x="15.1" y="8.5" width="3.4" height="12" rx="1.2"/>',
    'gear': '<circle cx="12" cy="12" r="3"/><path stroke-width="1.9" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" transform="translate(12 12) scale(.84) translate(-12 -12)"/>',
    'plus': '<path d="M12 5v14M5 12h14"/>',
    'minus': '<path d="M5 12h14"/>',
    'check': '<path d="M5 12.6l4.6 4.6L19 7.6"/>',
    'x': '<path d="M6 6l12 12M18 6 6 18"/>',
    'play': '<path d="M8 5.9v12.2a.9.9 0 0 0 1.38.76l9.2-6.1a.9.9 0 0 0 0-1.52l-9.2-6.1A.9.9 0 0 0 8 5.9z"/>',
    'pause': '<rect x="6.4" y="5" width="3.8" height="14" rx="1.5"/><rect x="13.8" y="5" width="3.8" height="14" rx="1.5"/>',
    'stop': '<rect x="6" y="6" width="12" height="12" rx="3"/>',
    'timer': '<circle cx="12" cy="13.4" r="7.4"/><path d="M12 13.4V9.4M9.6 3h4.8M12 3v3M18.2 6.6l1.3-1.3"/>',
    'clock': '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>',
    'bell': '<path d="M6.2 16.4V11a5.8 5.8 0 0 1 11.6 0v5.4l1.6 2.1H4.6z"/><path d="M10 20.9a2 2 0 0 0 4 0"/>',
    'bell-off': '<path d="M8.4 5.8A5.8 5.8 0 0 1 17.8 11v5.4l1.6 2.1H7.6M6.2 11v5.4l-1.6 2.1h2"/><path d="M10 20.9a2 2 0 0 0 4 0M4 4l16 16"/>',
    'trash': '<path d="M4.5 7h15M9.5 7V4.6h5V7"/><path d="M6.4 7l.9 12.3a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5L17.6 7M10 11v6M14 11v6"/>',
    'edit': '<path d="M4.2 19.8l1-4 10.6-10.6a2.1 2.1 0 0 1 3 0l.1.1a2.1 2.1 0 0 1 0 3L8.3 18.8z"/><path d="M14 7l3 3"/>',
    'chevron-right': '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
    'chevron-left': '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    'chevron-down': '<path d="M5.5 9.5 12 16l6.5-6.5"/>',
    'chevron-up': '<path d="M5.5 14.5 12 8l6.5 6.5"/>',
    'flame': '<path d="M12 3.2c.4 3-1.6 4.4-3.1 6.3C7.7 11 6.7 12.8 6.7 15a5.3 5.3 0 0 0 10.6 0c0-1.9-.9-3.3-1.9-4.6-.3 1.2-1 2-1.8 2.3.5-3-.2-6.4-2.6-9.5z"/>',
    'trophy': '<path d="M8 4.2h8v4.8a4 4 0 0 1-8 0z"/><path d="M8 6H5.4a.9.9 0 0 0-.9 1c.2 1.8 1.7 3.3 3.7 3.6M16 6h2.6a.9.9 0 0 1 .9 1c-.2 1.8-1.7 3.3-3.7 3.6M12 13v3.6M9 20.4h6M10 16.6h4v3.8h-4z"/>',
    'search': '<circle cx="11" cy="11" r="6.4"/><path d="M15.8 15.8l4.2 4.2"/>',
    'copy': '<rect x="8.6" y="8.6" width="11" height="11" rx="2.8"/><path d="M15.4 8.6V6.9a2.4 2.4 0 0 0-2.4-2.4H6.9a2.4 2.4 0 0 0-2.4 2.4V13a2.4 2.4 0 0 0 2.4 2.4h1.7"/>',
    'download': '<path d="M12 4v10.4M7.6 10.2l4.4 4.4 4.4-4.4M5 19.5h14"/>',
    'upload': '<path d="M12 14.6V4.2M7.6 8.6 12 4.2l4.4 4.4M5 19.5h14"/>',
    'moon': '<path d="M19.6 14.4A7.8 7.8 0 0 1 9.6 4.4a7.8 7.8 0 1 0 10 10z"/>',
    'sun': '<circle cx="12" cy="12" r="3.8"/><path d="M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M18.2 5.8l-1.4 1.4M7.2 16.8l-1.4 1.4"/>',
    'drop': '<path d="M12 3.6c3.4 4 5.8 7 5.8 10.1a5.8 5.8 0 0 1-11.6 0c0-3.1 2.4-6.1 5.8-10.1z"/>',
    'user': '<circle cx="12" cy="8.2" r="3.8"/><path d="M4.8 20c.8-3.5 3.6-5.3 7.2-5.3s6.4 1.8 7.2 5.3"/>',
    'list': '<path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10"/><path ' + DOT + ' d="M5 6.5h.01M5 12h.01M5 17.5h.01"/>',
    'grid': '<rect x="4.2" y="4.2" width="6.4" height="6.4" rx="1.8"/><rect x="13.4" y="4.2" width="6.4" height="6.4" rx="1.8"/><rect x="4.2" y="13.4" width="6.4" height="6.4" rx="1.8"/><rect x="13.4" y="13.4" width="6.4" height="6.4" rx="1.8"/>',
    'target': '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.6"/><path ' + DOT + ' d="M12 12h.01"/>',
    'scale': '<rect x="3.8" y="4" width="16.4" height="16" rx="4.4"/><path d="M8 10.2a5.4 5.4 0 0 1 8 0M12 12.6l1.8-2.4"/>',
    'bolt': '<path d="M13 3 6 13.4h5.4L10.6 21 18 10.6h-5.4z"/>',
    'star': '<path d="M12 3.8l2.5 5.1 5.6.8-4.1 4 1 5.6L12 16.6l-5 2.7 1-5.6-4.1-4 5.6-.8z"/>',
    'info': '<circle cx="12" cy="12" r="8.6"/><path d="M12 11.2v5"/><path ' + DOT + ' d="M12 7.9h.01"/>',
    'refresh': '<path d="M19.2 12a7.2 7.2 0 1 1-2.1-5.1"/><path d="M19.3 4.6v4.3h-4.3"/>',
    'arrow-up': '<path d="M12 19V5.5M6.4 11 12 5.4l5.6 5.6"/>',
    'arrow-down': '<path d="M12 5v13.5M6.4 13 12 18.6l5.6-5.6"/>',
    'dots': '<path ' + DOT + ' d="M5.5 12h.01M12 12h.01M18.5 12h.01"/>',
    'notes': '<rect x="4.6" y="3.6" width="14.8" height="16.8" rx="3.2"/><path d="M8.6 9h6.8M8.6 13h6.8M8.6 17h3.8"/>',
    'sparkles': '<path d="M10 4.6c.6 3.6 1.9 5 5.4 5.4-3.5.6-4.8 1.9-5.4 5.4-.6-3.5-1.9-4.8-5.4-5.4C8.1 9.6 9.4 8.2 10 4.6z"/><path d="M18 3.6c.25 1.4.7 1.8 2.1 2.1-1.4.25-1.85.7-2.1 2.1-.25-1.4-.7-1.85-2.1-2.1 1.4-.3 1.85-.7 2.1-2.1z"/><path d="M17.6 15c.3 1.6.8 2.1 2.4 2.4-1.6.3-2.1.8-2.4 2.4-.3-1.6-.8-2.1-2.4-2.4 1.6-.3 2.1-.8 2.4-2.4z"/>',
    'rocket': '<path d="M12 3c3 2 4.8 5 4.8 8.4 0 1.6-.4 3-1 4.4H8.2c-.6-1.4-1-2.8-1-4.4C7.2 8 9 5 12 3z"/><circle cx="12" cy="10.2" r="1.7"/><path d="M8.2 14.4 5.6 16.6l.6 2.8 2.6-1M15.8 14.4l2.6 2.2-.6 2.8-2.6-1M12 17.6v3.4"/>',
    'hand': '<path d="M8.2 12.4V6.4a1.3 1.3 0 0 1 2.6 0v4.6M10.8 10.6V4.9a1.3 1.3 0 0 1 2.6 0v5.7M13.4 10.6V5.8a1.3 1.3 0 0 1 2.6 0v6.1M16 9a1.3 1.3 0 0 1 2.6 0v5c0 4-2.6 6.4-6 6.4-2.5 0-4.1-1-5.3-3L4.6 13.7a1.3 1.3 0 0 1 2.1-1.4l1.5 1.8"/>',
    'lightbulb': '<path d="M12 3.4a5.8 5.8 0 0 0-3.5 10.4c.6.5.8 1.1.8 1.7v.7h5.4v-.7c0-.6.2-1.2.8-1.7A5.8 5.8 0 0 0 12 3.4z"/><path d="M9.8 19h4.4M10.6 21h2.8"/>',
    'lock': '<rect x="5" y="10.4" width="14" height="10" rx="2.8"/><path d="M8.2 10.4V8a3.8 3.8 0 0 1 7.6 0v2.4"/><path ' + DOT + ' d="M12 15.4h.01"/>',
    'heart': '<path d="M12 20s-7.6-4.6-7.6-10.2a4.2 4.2 0 0 1 7.6-2.4 4.2 4.2 0 0 1 7.6 2.4C19.6 15.4 12 20 12 20z"/>',
    'layers': '<path d="M12 3.6 4 7.8l8 4.2 8-4.2z"/><path d="M4 12.2l8 4.2 8-4.2M4 16.4l8 4.2 8-4.2"/>',
    // aggiunte v4 (righe impostazioni e dettagli)
    'palette': '<path d="M12 3.6a8.4 8.4 0 1 0 0 16.8c1.2 0 1.8-.8 1.8-1.6 0-1.4-1.2-1.6-1.2-2.8 0-.9.7-1.5 1.7-1.5h2.1a3.4 3.4 0 0 0 3.4-3.4C19.8 6.8 16.3 3.6 12 3.6z"/><path ' + DOT + ' d="M7.8 11.2h.01M10 7.6h.01M14.2 7.6h.01"/>',
    'volume': '<path d="M4.4 9.8h3l4.2-3.6v11.6l-4.2-3.6h-3z"/><path d="M15.4 9.2a4 4 0 0 1 0 5.6M17.8 6.8a7.4 7.4 0 0 1 0 10.4"/>',
    'vibrate': '<rect x="8.4" y="4" width="7.2" height="16" rx="2"/><path d="M4.6 9v6M2.8 10.8v2.4M19.4 9v6M21.2 10.8v2.4"/>',
    'sliders': '<path d="M4.5 7h8M17.5 7h2M4.5 17h2M11.5 17h8"/><circle cx="15" cy="7" r="2.3"/><circle cx="9" cy="17" r="2.3"/>',
    'database': '<ellipse cx="12" cy="6.4" rx="7" ry="2.8"/><path d="M5 6.4v11.2c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6.4M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/>',
    'help': '<circle cx="12" cy="12" r="8.6"/><path d="M9.6 9.6a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2-2.4 3.4"/><path ' + DOT + ' d="M12 17h.01"/>',
    'book': '<path d="M5 5.4A1.9 1.9 0 0 1 6.9 3.5H19v14.9H6.9A1.9 1.9 0 0 0 5 20.3z"/><path d="M5 20.3A1.9 1.9 0 0 0 6.9 22H19M9 8h6"/>',
    'text': '<path d="M5 7.5V5.8h14v1.7M12 5.8V19M9.2 19h5.6"/>',
    // aggiunte v5 (variazioni, riconoscimenti, attività)
    'trending-up': '<path d="M3.6 16.4 9.4 10.6l3.6 3.6 7.4-7.6"/><path d="M15.2 6.6h5.2v5.2"/>',
    'trending-down': '<path d="M3.6 7.6l5.8 5.8 3.6-3.6 7.4 7.6"/><path d="M15.2 17.4h5.2v-5.2"/>',
    'award': '<circle cx="12" cy="9.4" r="5.6"/><path d="M8.6 14l-1.4 6.6 4.8-2.6 4.8 2.6-1.4-6.6"/>',
    'medal': '<circle cx="12" cy="14.6" r="5.2"/><path d="M8.6 10.4 6.2 3.8h4.4l1.4 3.4M15.4 10.4l2.4-6.6h-4.4L12 7.2"/><path d="M12 12.4v4.4M10.4 14.2 12 12.4"/>',
    'zap': '<path d="M13.4 3 5.6 13.2a.7.7 0 0 0 .55 1.1h4.9l-.9 6.7 7.8-10.2a.7.7 0 0 0-.55-1.1h-4.9z"/>',
    'activity': '<path d="M3.4 12.4h3.6l2.4-6.8 4.4 12.8 2.6-6h4.2"/>',
    'arrow-right': '<path d="M5 12h13.5M13 6.4l5.6 5.6-5.6 5.6"/>',
    'arrow-left': '<path d="M19 12H5.5M11 6.4 5.4 12l5.6 5.6"/>',
    'check-circle': '<circle cx="12" cy="12" r="8.6"/><path d="M8.2 12.4l2.6 2.6 5-5.4"/>',
    'shield': '<path d="M12 3.4 5 6v5.6c0 4.2 2.9 7.2 7 9 4.1-1.8 7-4.8 7-9V6z"/>',
    // aggiunte v7
    'repeat': '<path d="M17 3.8l2.6 2.6L17 9"/><path d="M4.4 11.4v-1a4 4 0 0 1 4-4h11.2M7 20.2l-2.6-2.6L7 15"/><path d="M19.6 12.6v1a4 4 0 0 1-4 4H4.4"/>',
    'flag': '<path d="M5.4 20.6V4.4"/><path d="M5.4 4.6c4-2 6.4 1.6 12.8-.2v8.4c-6.4 1.8-8.8-1.8-12.8.2"/>',
    'calendar-check': '<rect x="4" y="5" width="16" height="15.5" rx="3.6"/><path d="M4 10h16M8.5 3.4v3.2M15.5 3.4v3.2"/><path d="M9.2 15.1l1.9 1.9 3.8-4"/>',
    'minimize': '<path d="M6 13.2 12 19l6-5.8M6 5.6l6 5.8 6-5.8"/>',
    'more': '<circle cx="12" cy="12" r="8.6"/><path ' + DOT + ' d="M8.4 12h.01M12 12h.01M15.6 12h.01"/>'
  };
  const names = Object.keys(P);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  /** Icons.svg(name, size = 20, {stroke = 1.6, filled}) — nome sconosciuto => cerchio, mai errore. */
  function svg(name, size, opts) {
    size = size || 20;
    const o = opts || {};
    const stroke = o.stroke != null ? o.stroke : 1.6;
    const inner = has(P, name) ? P[name] : '<circle cx="12" cy="12" r="8"/>';
    const fill = o.filled ? 'currentColor" fill-opacity=".14' : 'none';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' + size + '" height="' + size +
      '" fill="' + fill + '" stroke="currentColor" stroke-width="' + stroke + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  window.Icons = { svg, names };
})();
