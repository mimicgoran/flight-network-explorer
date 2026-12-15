// Kopira kurirane podatke iz ../data/curated u public/data da bi ih Vite servirao.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const src = resolve(root, '..', 'data', 'curated');
const dst = resolve(root, 'public', 'data');
mkdirSync(dst, { recursive: true });
for (const f of ['airports.json', 'routes.json', 'meta.json']) {
  cpSync(resolve(src, f), resolve(dst, f));
}
console.log(`Podaci kopirani u ${dst}`);
