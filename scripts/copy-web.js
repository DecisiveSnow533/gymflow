// Copia i file web dell'app in www/ (cartella che Capacitor impacchetta nell'APK)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const item of ['index.html', 'manifest.json', 'sw.js', 'css', 'js', 'icons', 'fonts']) {
  if (fs.existsSync(path.join(root, item))) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
}
console.log('www/ aggiornata');
