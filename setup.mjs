// Creates the two private links and the matching database rules. See README.md.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { openPair } from './pair.js';

const writeRules = (letterbox) =>
  writeFileSync('private/firestore.rules', readFileSync('firestore.rules', 'utf8').replace('__LETTERBOX__', letterbox), { mode: 0o600 });

// After an update of this repository: fill the new rules with the letterbox you already have.
if (process.argv[2] === '--rules') {
  const [, secret] = readFileSync('private/links.txt', 'utf8').match(/#[^.]+\.([\w-]{43})\./);
  writeRules((await openPair(secret)).letterbox);
  console.log('Done. private/firestore.rules is up to date. Deploy it to finish.');
  process.exit();
}

const [project, site] = process.argv.slice(2);
if (!/^[a-z][a-z\d-]{4,28}[a-z\d]$/.test(project ?? '') || !/^https:\/\/\S+\/$/.test(site ?? '')) {
  console.error('Usage: node setup.mjs <firebase-project-id> <https://your-site/>');
  process.exit(1);
}
if (existsSync('private')) {
  console.error('The private folder already exists. Delete it only if you want new links: letters sent with the old ones can no longer be opened.');
  process.exit(1);
}

const secret = randomBytes(32).toString('base64url');
const { letterbox } = await openPair(secret);
const link = (person) => `${site}#${project}.${secret}.${person}`;

mkdirSync('private', { mode: 0o700 });
writeRules(letterbox);
writeFileSync('private/links.txt', `Your link:\n${link('a')}\n\nTheir link:\n${link('b')}\n`, { mode: 0o600 });
console.log('Done. Your two links are in private/links.txt. Treat them like passwords.');
