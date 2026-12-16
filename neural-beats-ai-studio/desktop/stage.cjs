'use strict';
// Kopiert das gebaute Frontend (../dist) und das Backend (../server) neben die Hülle, damit electron-builder sie ins Paket nimmt.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) { console.error('../dist fehlt – zuerst `npm run build` im Projektordner.'); process.exit(1); }
for (const d of ['dist', 'server']) {
  fs.rmSync(path.join(__dirname, d), { recursive: true, force: true });
  fs.cpSync(path.join(root, d), path.join(__dirname, d), { recursive: true });
}
console.log('Staging fertig: desktop/dist, desktop/server');
