#!/usr/bin/env node
// Moves data between private/ (plain, git-ignored) and docs/vault.json (encrypted, published).
//
//   node tools/vault.mjs open         decrypt docs/vault.json into private/
//   node tools/vault.mjs seal         validate private/ and encrypt it into docs/vault.json
//   node tools/vault.mjs check        validate private/ and print what the site will show
//   node tools/vault.mjs passphrase   suggest a strong passphrase
//
// The passphrase is read from CALLBOARD_PASSPHRASE. Changing it and running seal re-keys the site.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomInt, pbkdf2Sync, createCipheriv, createDecipheriv } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalise } from '../docs/lock.js';
import { review, defaultPrefs, today } from '../docs/engine.js';
import { validate } from './schema.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const VAULT = join(root, 'docs/vault.json');
const ITERATIONS = 600000;
const FILES = { profile: 'profile.json', listings: 'listings.json', runs: 'runs.json', rejected: 'rejected.json', decisions: 'decisions.json', watch: 'watch.json', sources: 'sources.md' };

const die = (m) => { console.error(m); process.exit(1); };
const pass = () => {
  const p = normalise(process.env.CALLBOARD_PASSPHRASE || '');
  if (!p) die('Set CALLBOARD_PASSPHRASE first. Ask the owner for it; never write it to a file in this repository.');
  if (p.length < 14 && process.argv[2] === 'seal') console.warn('Warning: that passphrase is easy to guess, and the encrypted file is public. Four random words is much safer.');
  return p;
};
const key = (p, salt, n) => pbkdf2Sync(p, salt, n, 32, 'sha256');

function decrypt(p) {
  const v = JSON.parse(readFileSync(VAULT, 'utf8'));
  const raw = Buffer.from(v.data, 'base64'), d = createDecipheriv('aes-256-gcm', key(p, Buffer.from(v.salt, 'base64'), v.iterations), Buffer.from(v.iv, 'base64'));
  d.setAuthTag(raw.subarray(-16));
  try { return JSON.parse(gunzipSync(Buffer.concat([d.update(raw.subarray(0, -16)), d.final()]))); }
  catch { return null; }
}

function load() {
  const out = {};
  for (const [k, f] of Object.entries(FILES)) {
    const path = join(root, 'private', f);
    if (!existsSync(path)) die(`Missing private/${f}. Run "open" first.`);
    const text = readFileSync(path, 'utf8');
    out[k] = f.endsWith('.json') ? JSON.parse(text) : text;
  }
  const problems = validate(out);
  if (problems.length) die(`Fix these before publishing:\n  ${problems.join('\n  ')}`);
  return out;
}

function report(b) {
  const { open, culled } = review(b.listings, b.profile, defaultPrefs);
  console.log(`\n${open.length} shown, ${culled.length} culled (${today()})\n`);
  for (const l of open) console.log(`${String(l.score).padStart(3)}  ${l.matched}/6  ${(l.deadline || 'open').padEnd(10)}  ${l.kind.padEnd(5)}  ${l.title}`);
  for (const l of culled) console.log(`  x  ${l.reason.padEnd(32)}  ${l.title}`);
}

const cmd = process.argv[2];
if (cmd === 'open') {
  const b = decrypt(pass());
  if (!b) die('That passphrase does not open the vault.');
  mkdirSync(join(root, 'private'), { recursive: true });
  for (const [k, f] of Object.entries(FILES)) writeFileSync(join(root, 'private', f), f.endsWith('.json') ? JSON.stringify(b[k], null, 2) + '\n' : b[k]);
  console.log(`Opened. ${b.listings.length} listings, last run ${b.runs.at(-1)?.date}.`);
} else if (cmd === 'seal') {
  const p = pass(), b = load();
  try {
    if (execFileSync('git', ['ls-files', 'private'], { cwd: root, encoding: 'utf8' }).trim()) die('private/ is tracked by git. Remove it from the index before publishing.');
  } catch (e) { if (e.status) console.warn('Not a git checkout; skipped the tracked-files check.'); }
  // Same passphrase keeps the same salt, so devices that chose to stay unlocked still are.
  const old = existsSync(VAULT) && decrypt(p) ? JSON.parse(readFileSync(VAULT, 'utf8')) : null;
  const salt = old && old.iterations === ITERATIONS ? Buffer.from(old.salt, 'base64') : randomBytes(16);
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(p, salt, ITERATIONS), iv);
  const data = Buffer.concat([c.update(gzipSync(JSON.stringify(b))), c.final(), c.getAuthTag()]);
  writeFileSync(VAULT, JSON.stringify({ v: 1, iterations: ITERATIONS, salt: salt.toString('base64'), iv: iv.toString('base64'), data: data.toString('base64') }) + '\n');
  report(b);
  console.log(`\nSealed docs/vault.json (${data.length} bytes)${old ? '' : ' with a new key'}.`);
} else if (cmd === 'check') {
  report(load());
} else if (cmd === 'passphrase') {
  const words = readFileSync(join(root, 'tools/words.txt'), 'utf8').trim().split('\n');
  console.log(Array.from({ length: 5 }, () => words[randomInt(words.length)]).join('-'));
} else die('Use: open, seal, check or passphrase');
