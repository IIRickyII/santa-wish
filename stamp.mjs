// Marks every file with the version it belongs to, so a phone never mixes old files with new ones.
// Run `node stamp.mjs` after changing a .js or .css file, before publishing. `--check` only looks.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const files = ['index.html', ...readdirSync('.').filter((name) => /\.(js|css)$/.test(name)).sort()];
const LINK = /((?:from |import\()'\.\/[\w-]+\.js|(?:src|href)="[\w-]+\.(?:js|css))(?:\?v=\w+)?(?=['"])/g;
const plain = files.map((name) => readFileSync(name, 'utf8').replace(LINK, '$1'));
const version = createHash('sha256').update(plain.join('\0')).digest('hex').slice(0, 10);
const stale = files.filter((name, i) => {
  const stamped = plain[i].replace(LINK, `$1?v=${version}`);
  if (readFileSync(name, 'utf8') === stamped) return false;
  if (process.argv[2] !== '--check') writeFileSync(name, stamped);
  return true;
});
console.log(stale.length ? `${process.argv[2] === '--check' ? 'Out of date' : 'Marked'}: ${stale.join(', ')}` : `All files carry version ${version}.`);
if (stale.length && process.argv[2] === '--check') process.exit(1);
