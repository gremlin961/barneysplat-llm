/* Splice the generated banner into web/src/ansi.ts byte-exactly. */
import fs from 'node:fs';

const banner = fs.readFileSync('/tmp/banner.txt', 'utf8').replace(/\n$/, '');
const path = '/Users/rkiles/git/barney-splat/web/src/ansi.ts';
const src = fs.readFileSync(path, 'utf8');

const start = src.indexOf('export const BANNER = String.raw`');
const end = src.indexOf('`.trim();', start);
if (start === -1 || end === -1) {
  console.error('BANNER block not found');
  process.exit(1);
}
const updated = src.slice(0, start) + 'export const BANNER = String.raw`' + banner + src.slice(end);
fs.writeFileSync(path, updated);
console.log('banner replaced,', banner.split('\n').length, 'rows');
