/* GymFlow — promemoria allenamenti.
   Onesto: il web non può impostare sveglie di sistema. Facciamo (a) notifiche/banner mentre l'app è aperta o in background,
   (b) export .ics con eventi ricorrenti + VALARM da importare nel calendario del telefono. */
(function () {
  const FIRED_KEY = 'gymflow.alarmfired';
  const GRACE_MIN = 90;           // dopo l'orario dell'allenamento non avvisiamo più
  const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const DAYS = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
  let timer = null, bannerTimer = null;

  const pad = n => String(n).padStart(2, '0');
  const schedule = () => (window.Store && Store.state && Store.state.schedule) || {};
  const routineOf = id => ((Store.state.routines || []).find(r => r.id === id)) || null;

  function parseTime(t) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
    if (!m) return { h: 18, m: 0 };
    return { h: Math.min(23, +m[1]), m: Math.min(59, +m[2]) };
  }
  function at(date, t) { const d = new Date(date); const p = parseTime(t); d.setHours(p.h, p.m, 0, 0); return d; }
  function leadOf(e) { const n = parseInt(e && e.lead, 10); return isFinite(n) && n > 0 ? n : 0; }

  // ---------- prossimo allenamento ----------
  function nextWorkout(from) {
    try {
      const now = from ? new Date(from) : new Date();
      const sch = schedule();
      for (let i = 0; i < 22; i++) {
        const day = new Date(now); day.setDate(day.getDate() + i); day.setHours(0, 0, 0, 0);
        const e = Store.entryOn(day);   // eccezione di quel giorno oppure piano settimanale
        if (!e || !e.routineId) continue;
        const routine = routineOf(e.routineId);
        if (!routine) continue;
        const dt = at(day, e.time || '18:00');
        if (dt.getTime() > now.getTime()) return { date: dt, day: day.getDay(), routine, time: e.time || '18:00' };
      }
    } catch (err) { console.warn('Alarms.nextWorkout', err); }
    return null;
  }

  // ---------- controllo periodico ----------
  function readFired() { try { return JSON.parse(localStorage.getItem(FIRED_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function writeFired(o) {
    const keys = Object.keys(o).sort().slice(-14); const out = {}; keys.forEach(k => out[k] = o[k]);
    try { localStorage.setItem(FIRED_KEY, JSON.stringify(out)); } catch (e) { }
  }

  function check() {
    try {
      const now = new Date();
      if (Store.state.settings.notify === false) return;   // promemoria spenti dall'utente
      const e = Store.entryOn(now);
      if (!e || !e.alarm || !e.routineId) return;
      const routine = routineOf(e.routineId); if (!routine) return;
      const start = at(now, e.time || '18:00');
      const lead = leadOf(e);
      const fireAt = new Date(start.getTime() - lead * 60000);
      if (now < fireAt || now > new Date(start.getTime() + GRACE_MIN * 60000)) return;
      const key = Store.dayKey(now);
      const fired = readFired();
      if (fired[key]) return;
      fired[key] = Date.now(); writeFired(fired);
      fire(routine, start, lead);
    } catch (err) { console.warn('Alarms.check', err); }
  }

  function messageFor(routine, start, lead) {
    const hhmm = pad(start.getHours()) + ':' + pad(start.getMinutes());
    const diff = Math.round((start.getTime() - Date.now()) / 60000);
    const when = diff > 1 ? `Tra ${diff} min (${hhmm})` : diff >= -1 ? `È ora (${hhmm})` : `Era previsto alle ${hhmm}`;
    return { title: 'Palestra — ' + routine.name, body: when + ' · Pronto ad allenarti?' };
  }

  function fire(routine, start, lead) {
    const msg = messageFor(routine, start, lead);
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { }
    showBanner(routine, msg);
    if (window.App && App.toast) App.toast(msg.title + ' · ' + msg.body, { ms: 4000 });
    notify(msg, routine);
  }

  function notify(msg, routine) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const opts = { body: msg.body, tag: 'gymflow-alarm', icon: 'icons/icon.svg', badge: 'icons/icon.svg', data: { routineId: routine.id }, vibrate: [200, 100, 200] };
      const plain = () => { try { new Notification(msg.title, opts); } catch (e) { } };
      if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(reg => { if (reg && reg.showNotification) reg.showNotification(msg.title, opts); else plain(); }).catch(plain);
      } else plain();
    } catch (e) { }
  }

  function showBanner(routine, msg) {
    if (!window.App) return;
    const root = App.$('#overlay-root'); if (!root) return;
    App.$$('.plan-alarm-banner', root).forEach(b => b.remove());
    clearTimeout(bannerTimer);
    const { h, icon } = App;
    const close = () => { b.classList.remove('show'); setTimeout(() => b.remove(), 300); };
    const b = h('div', { class: 'plan-alarm-banner glass-strong', role: 'alert' },
      h('span', { class: 'plan-alarm-ico', html: icon('bell', 18) }),
      h('div', { class: 'plan-alarm-txt' }, h('strong', {}, msg.title), h('span', {}, msg.body)),
      h('button', { class: 'btn primary sm', type: 'button', onClick: () => { close(); App.navigate('workout', { routineId: routine.id }); } }, 'Inizia'),
      h('button', { class: 'icon-btn plan-alarm-x', type: 'button', 'aria-label': 'Chiudi', onClick: close, html: icon('x', 18) }));
    root.append(b);
    requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('show')));
    bannerTimer = setTimeout(close, 60000);
  }

  // ---------- export .ics ----------
  const icsEsc = s => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  function fold(line) {
    const out = []; let s = line;
    while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); }
    out.push(s); return out;
  }
  const stamp = d => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
  const stampUTC = d => d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';

  /** date (di questo giorno della settimana) in cui il piano ripetuto è sostituito da un'eccezione: il calendario le salta */
  function exdatesFor(day, e) {
    const ov = Store.state.overrides || {}, todayKey = Store.dayKey(new Date()), out = [];
    Object.keys(ov).forEach(k => { if (k < todayKey) return; const d = new Date(k + 'T12:00:00'); if (d.getDay() === day) out.push('EXDATE:' + stamp(at(d, e.time || '18:00'))); });
    return out;
  }

  function buildICS() {
    const now = new Date(); const sch = schedule();
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GymFlow//Piano allenamenti//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:GymFlow'];
    let count = 0;
    [1, 2, 3, 4, 5, 6, 0].forEach(day => {
      const e = sch[day]; if (!e || !e.routineId) return;
      const routine = routineOf(e.routineId); if (!routine) return;
      // prima occorrenza: oggi (se l'orario non è passato) o il prossimo giorno corrispondente
      let d = new Date(now); d.setHours(0, 0, 0, 0);
      for (let i = 0; i < 8; i++) { const c = new Date(d); c.setDate(c.getDate() + i); if (c.getDay() === day && at(c, e.time).getTime() > now.getTime()) { d = c; break; } if (i === 7) d = c; }
      const start = at(d, e.time || '18:00');
      const dur = Math.min(180, Math.max(30, ((routine.exercises || []).length || 6) * 8));
      const end = new Date(start.getTime() + dur * 60000);
      lines.push('BEGIN:VEVENT',
        'UID:gymflow-' + day + '-' + String(routine.id).replace(/[^\w-]/g, '') + '@gymflow.app',
        'DTSTAMP:' + stampUTC(now),
        'DTSTART:' + stamp(start),
        'DTEND:' + stamp(end),
        'RRULE:FREQ=WEEKLY;BYDAY=' + BYDAY[day],
        ...exdatesFor(day, e),
        'SUMMARY:' + icsEsc('Palestra — ' + routine.name),
        'DESCRIPTION:' + icsEsc(((routine.exercises || []).length) + ' esercizi · ' + DAYS[day] + (routine.notes ? ' · ' + routine.notes : '')),
        'CATEGORIES:GymFlow');
      if (e.alarm) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Palestra — ' + routine.name), 'TRIGGER:-PT' + leadOf(e) + 'M', 'END:VALARM');
      lines.push('END:VEVENT'); count++;
    });
    // allenamenti di una sola volta (eccezioni impostate su un giorno preciso)
    const ov = Store.state.overrides || {}, todayKey = Store.dayKey(now);
    Object.keys(ov).sort().forEach(k => {
      const o = ov[k]; if (k < todayKey || !o || o.skip || !o.routineId) return;
      const routine = routineOf(o.routineId); if (!routine) return;
      const d = new Date(k + 'T12:00:00'), start = at(d, o.time || '18:00');
      const dur = Math.min(180, Math.max(30, ((routine.exercises || []).length || 6) * 8));
      lines.push('BEGIN:VEVENT', 'UID:gymflow-once-' + k + '-' + String(routine.id).replace(/[^\w-]/g, '') + '@gymflow.app',
        'DTSTAMP:' + stampUTC(now), 'DTSTART:' + stamp(start), 'DTEND:' + stamp(new Date(start.getTime() + dur * 60000)),
        'SUMMARY:' + icsEsc('Palestra — ' + routine.name), 'DESCRIPTION:' + icsEsc(((routine.exercises || []).length) + ' esercizi · ' + DAYS[d.getDay()]), 'CATEGORIES:GymFlow');
      if (o.alarm) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Palestra — ' + routine.name), 'TRIGGER:-PT' + leadOf(o) + 'M', 'END:VALARM');
      lines.push('END:VEVENT'); count++;
    });
    lines.push('END:VCALENDAR');
    return { count, text: lines.flatMap(fold).join('\r\n') + '\r\n' };
  }

  function exportICS() {
    try {
      const { count, text } = buildICS();
      if (!count) { if (window.App) App.toast('Nessun giorno nel piano: assegna prima una scheda a un giorno.'); return false; }
      const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'gymflow-piano.ics';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (window.App) App.toast('File calendario creato — aprilo per importarlo');
      return true;
    } catch (err) { console.error(err); if (window.App) App.toast('Impossibile creare il file .ics', { kind: 'error' }); return false; }
  }

  function init() {
    if (timer) return;
    timer = setInterval(check, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    setTimeout(check, 1500);
  }

  window.Alarms = { init, nextWorkout, exportICS, check, buildICS };
})();
