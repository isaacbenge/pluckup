import { cp, lstat, mkdir, readdir, rm } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'dist/itch');
const rel = relative(root, output);
if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Unsafe build output');
// Reject links in output ancestors before deleting only our fixed generated tree.
for (const directory of [resolve(root, 'dist'), output]) {
  const info = await lstat(directory).catch(error => { if (error.code !== 'ENOENT') throw error; });
  if (info?.isSymbolicLink()) throw new Error(`Linked output directory: ${directory}`);
}
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

async function assertNoLinks(path) {
  const info = await lstat(path);
  if (info.isSymbolicLink()) throw new Error(`Runtime links are not portable: ${path}`);
  if (info.isDirectory()) {
    for (const entry of await readdir(path)) await assertNoLinks(resolve(path, entry));
  }
}

for (const name of ['index.html', 'styles.css', 'src', 'assets', 'licenses']) {
  const source = resolve(root, name);
  const info = await lstat(source).catch(error => { if (error.code !== 'ENOENT') throw error; });
  if (!info) {
    if (['assets', 'licenses'].includes(name)) continue;
    throw new Error(`Missing runtime input: ${name}`);
  }
  await assertNoLinks(source);
  await cp(source, resolve(output, name), {
    recursive: true,
    filter: path => !/(?:^|[\\/])(?:test|tests|__tests__)(?:[\\/]|$)|\.(?:test|spec)\.[cm]?js$/i.test(path),
  });
}
console.log(`Built ${output}`);
