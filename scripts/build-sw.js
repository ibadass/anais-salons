import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const dist = 'dist';
async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  }));
  return nested.flat();
}

const files = (await filesIn(dist)).sort();
const hash = createHash('sha256');
for (const file of files) {
  hash.update(relative(dist, file).split(sep).join('/'));
  hash.update(await readFile(file));
}
const assets = files.map(file => './' + relative(dist, file).split(sep).join('/'));
const template = await readFile('scripts/sw-template.js', 'utf8');
const worker = template
  .replace('/* CACHE_NAME */', JSON.stringify('anais-salons-' + hash.digest('hex').slice(0, 16)))
  .replace('/* ASSETS */', JSON.stringify(assets));
await writeFile(join(dist, 'sw.js'), worker);
