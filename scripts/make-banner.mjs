/* Rebuild the BARNEYSPLAT! banner from the real ANSI Shadow figlet font. */
import fs from 'node:fs';

const raw = fs.readFileSync('/tmp/ansi-shadow.flf', 'utf8').replace(/\r\n/g, '\n');
const lines = raw.split('\n');
const header = lines[0].split(/\s+/);
const hardblank = header[0].slice(-1); // char after flf2a
const height = Number(header[1]);
const commentLines = Number(header[5]);

let i = 1 + commentLines;
const glyphs = {}; // code -> string[]
for (let code = 32; code <= 126 && i < lines.length; code++) {
  const rows = [];
  for (let r = 0; r < height; r++) {
    let line = lines[i++] ?? '';
    line = line.replace(/@+$/, ''); // strip one or more trailing endmarks
    rows.push(line.replaceAll(hardblank, ' '));
  }
  glyphs[code] = rows;
}

const WORD = 'BARNEYSPLAT!';
const out = Array.from({ length: height }, () => '');
for (const ch of WORD) {
  const g = glyphs[ch.charCodeAt(0)];
  if (!g) {
    console.error('missing glyph:', ch);
    process.exit(1);
  }
  g.forEach((row, r) => (out[r] += row + ' '));
}
const banner = out.map((r) => r.replace(/\s+$/, '')).join('\n').trim();
console.log(banner);
console.log('\n--- row widths:', out.map((r) => r.length).join(', '));
fs.writeFileSync('/tmp/banner.txt', banner + '\n');
