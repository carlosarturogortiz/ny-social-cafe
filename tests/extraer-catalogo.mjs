import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const respaldo = join(raiz, 'ny-workcafe-respaldo-2026-11-28');
const rx = /NYWCart\.add\('((?:[^'\\]|\\.)*)'\s*,\s*(\d+)/g; // nombre con \' desescapado, precio entero

// El navegador decodifica las entidades del atributo onclick antes de ejecutarlo.
const entidades = { amp: '&', quot: '"', lt: '<', gt: '>', '#39': "'" };
const decodificar = (t) => t.replace(/&(amp|quot|lt|gt|#39);/g, (_, e) => entidades[e]);

const catalogo = {};
let total = 0;
for (const archivo of readdirSync(respaldo).filter((f) => f.endsWith('.html')).sort()) {
  const html = readFileSync(join(respaldo, archivo), 'utf8');
  const vistos = new Map();
  for (const [, crudo, precio] of html.matchAll(rx)) {
    const nombre = decodificar(crudo).replace(/\\(.)/g, '$1');
    vistos.set(`${nombre}\u0000${precio}`, [nombre, Number(precio)]);
  }
  if (!vistos.size) continue;
  const pares = [...vistos.values()].sort((a, b) => a[0].localeCompare(b[0], 'es') || a[1] - b[1]);
  catalogo[archivo] = pares;
  total += pares.length;
}
writeFileSync(join(raiz, 'tests/fixtures/catalogo.json'), JSON.stringify(catalogo, null, 2) + '\n');
console.log(`${total} pares en ${Object.keys(catalogo).length} páginas`);
