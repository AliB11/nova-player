#!/usr/bin/env node
/* Build the single-file app from src/ + design/, then sync all three targets.
 *
 *   node build-app.mjs            # build and copy
 *   node build-app.mjs --check    # fail if any generated file is stale
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const checkOnly = process.argv.includes('--check');

const tokens = readFileSync(join(root, 'design', 'tokens.css'), 'utf8');
const kit = readFileSync(join(root, 'design', 'kit.css'), 'utf8');
const app = readFileSync(join(root, 'src', 'app.html'), 'utf8');
const jsDir = join(root, 'src', 'js');
const js = readdirSync(jsDir)
  .filter(f => f.endsWith('.js'))
  .sort()
  .map(f => `/* ---- ${f} ---- */\n` + readFileSync(join(jsDir, f), 'utf8'))
  .join('\n');

const inlinedTokens = tokens.replaceAll('../static/', 'static/');
let html = app
  .replace('/*@TOKENS@*/', () => inlinedTokens)
  .replace('/*@KIT@*/', () => kit)
  .replace('//@APP@', () => js);

const unresolved = html.match(/\/\*@(?:TOKENS|KIT)@\*\/|\/\/@APP@/);
if (unresolved) {
  console.error('build-app: unresolved placeholder', unresolved[0]);
  process.exit(1);
}

const targets = [
  join(root, 'index.html'),
  join(root, 'android', 'app', 'src', 'main', 'assets', 'index.html'),
  join(root, 'desktop', 'index.html')
];

const staticTargets = [
  join(root, 'android', 'app', 'src', 'main', 'assets', 'static'),
  join(root, 'desktop', 'static')
];

if (checkOnly) {
  let bad = 0;
  for (const file of targets) {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== html) {
      console.error('build-app: stale ' + file.slice(root.length + 1));
      bad++;
    }
  }
  for (const dir of staticTargets) {
    if (!existsSync(dir)) { console.error('build-app: missing ' + dir.slice(root.length + 1)); bad++; }
  }
  if (bad) process.exit(1);
  console.log('build-app: generated files are current');
  process.exit(0);
}

writeFileSync(targets[0], html);
for (const file of targets.slice(1)) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, html); }
for (const dir of staticTargets) {
  rmSync(dir, { recursive: true, force: true });
  cpSync(join(root, 'static'), dir, { recursive: true });
}
console.log(`build-app: index.html ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB — synced ${targets.length} targets + static assets`);
