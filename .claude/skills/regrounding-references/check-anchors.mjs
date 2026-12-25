#!/usr/bin/env node
// Fetch the tracked sources of each pack and check that every anchor is still on its page.
// Usage: SF_DOCS_FETCH=<path to sf-docs-agent's fetch-docs.mjs> node check-anchors.mjs [pack path prefix ...]
// Needs the sf-docs agent (github.com/drsaavedra/sf-docs-agent). PDF sources are listed, not checked.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..', '..', '..');
const config = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const fetcher = process.env.SF_DOCS_FETCH || path.join(config, 'sf-docs', 'fetch-docs.mjs');
if (!fs.existsSync(fetcher)) {
  console.error(`No fetcher at ${fetcher}. Set SF_DOCS_FETCH.`);
  process.exit(2);
}

const { references } = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'reference-sources.json'), 'utf8'));
const prefixes = process.argv.slice(2);
const pages = new Map(); // url -> Map(anchor -> pack)
for (const [pack, entry] of Object.entries(references)) {
  if (prefixes.length && !prefixes.some((p) => pack.startsWith(p))) continue;
  for (const { url, anchors } of entry.sources || []) {
    if (!pages.has(url)) pages.set(url, new Map());
    for (const a of anchors) pages.get(url).set(a, pack);
  }
}

const pdfs = [...pages.keys()].filter((u) => u.endsWith('.pdf'));
const urls = [...pages.keys()].filter((u) => !u.endsWith('.pdf'));
const bare = (u) => u.replace(/\.(md|html)$/, '');
const plain = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/\u00a0/g, ' ').replace(/[`*\\]/g, '').toLowerCase();

const files = new Map();
const fetchAll = (list) => {
  for (let i = 0; i < list.length; i += 12) {
    const { stdout } = spawnSync('node', [fetcher, '--budget', '480', ...list.slice(i, i + 12)], { encoding: 'utf8', maxBuffer: 1e8 });
    const out = (stdout.match(/, out (.+)$/m) || [])[1];
    for (const m of stdout.matchAll(/^200 \d+ (\S+).* -> (\S+)$/gm)) files.set(bare(m[1]), path.resolve(out || '.', m[2]));
  }
};
fetchAll(urls);
fetchAll(urls.filter((u) => !files.has(bare(u)))); // a first fetch prints a different line than a cached one

let checked = 0;
let failed = 0;
for (const url of urls) {
  const file = files.get(bare(url));
  const text = file ? plain(fs.readFileSync(file, 'utf8')) : null;
  for (const [anchor, pack] of pages.get(url)) {
    checked++;
    if (text !== null && text.includes(plain(anchor))) continue;
    failed++;
    console.log(`${text === null ? 'NO PAGE' : 'MISSING'}  ${JSON.stringify(anchor)}  ${url}  <- ${pack}`);
  }
}
for (const u of pdfs) console.log(`PDF, check by hand: ${u}`);
console.log(`checked ${checked} anchors on ${urls.length} pages, failed ${failed}`);
process.exit(failed || !checked ? 1 : 0);
