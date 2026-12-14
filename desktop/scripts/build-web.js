// Builds the GitHub Pages site into site/: the game as table.html, the web start screen as index.html.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), game = path.join(root, 'game'), out = path.join(root, 'site');
if (!fs.existsSync(path.join(game, 'vendor', 'rtc.js'))) { console.error('Run npm run build:rtc first.'); process.exit(1); }
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(game, out, { recursive: true });
fs.renameSync(path.join(out, 'index.html'), path.join(out, 'table.html'));
fs.copyFileSync(path.join(root, 'web', 'index.html'), path.join(out, 'index.html'));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('Built', path.relative(process.cwd(), out));
