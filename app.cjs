// Entrada de Passenger. Igual que la de producción, más la capa SEO
// antes de cargar server.cjs. No reemplaza server.cjs ni dist.
process.chdir(__dirname);
const fs = require('fs');
const path = require('path');
try {
  const text = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
} catch (e) {}
try { require('./seo-layer.cjs'); } catch (e) { console.error('[seo-layer] desactivada:', e && e.message); }
require('./server.cjs');
