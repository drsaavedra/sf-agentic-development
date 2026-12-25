#!/usr/bin/env node
// Fetch the tracked sources of each pack and check that every anchor is still on its page.
// Usage: SF_DOCS_FETCH=<path to sf-docs-agent's fetch-docs.mjs> node check-anchors.mjs [pack path prefix ...]
// Needs the sf-docs agent (github.com/drsaavedra/sf-docs-agent). PDF sources are listed, not checked.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const config = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const fetcher = process.env.SF_DOCS_FETCH || path.join(config, 'sf-docs', 'fetch-docs.mjs');
if (!fs.existsSync(fetcher)) {
  console.error(`No fetcher at ${fetcher}. Set SF_DOCS_FETCH.`);
  process.exit(2);
}

const { references } = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'reference-sources.json'), 'utf8'));
const prefixes = process.argv.slice(2);
const pages = new Map(); // url -> Map(anchor -> packs that rely on it)
for (const [pack, entry] of Object.entries(references)) {
  if (prefixes.length && !prefixes.some((p) => pack.startsWith(p))) continue;
  for (const { url, anchors } of entry.sources || []) {
    if (!pages.has(url)) pages.set(url, new Map());
    for (const a of anchors) pages.get(url).set(a, [...(pages.get(url).get(a) || []), pack]);
  }
}

const pdfs = [...pages.keys()].filter((u) => u.endsWith('.pdf'));
const urls = [...pages.keys()].filter((u) => !u.endsWith('.pdf'));
const bare = (u) => u.replace(/\.(md|html)$/, '');
const plain = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/\u00a0/g, ' ').replace(/[`*\\]/g, '').toLowerCase();

// Whole words only, so "cause" is not found inside "because". An anchor that starts or ends with
// punctuation ("--slds-g-") is a prefix or suffix, so that side stays open.
const holds = (text, anchor) => {
  const esc = anchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const before = /^[a-z0-9]/.test(anchor) ? '(?<![a-z0-9])' : '';
  const after = /[a-z0-9]$/.test(anchor) ? '(?![a-z0-9])' : '';
  return new RegExp(before + esc + after).test(text);
};

const files = new Map();
const skipped = new Set();
const fetchAll = (list) => {
  for (let i = 0; i < list.length; i += 12) {
    const run = spawnSync(process.execPath, [fetcher, '--budget', '480', ...list.slice(i, i + 12)], {
      encoding: 'utf8',
      maxBuffer: 1e8,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const out = (run.stdout || '').match(/^fetched .*, out (.+)$/m);
    // A broken fetcher must not read as a list of dead pages.
    if (run.error || !out || /^BLOCKED/m.test(run.stdout)) {
      console.error(`The fetcher failed (${run.error?.message || `exit ${run.status}`}), so no page was judged:\n${run.stdout || ''}`);
      process.exit(2);
    }
    for (const m of run.stdout.matchAll(/^200 \d+ (\S+).* -> (\S+)$/gm)) files.set(bare(m[1]), path.resolve(out[1], m[2]));
    for (const m of run.stdout.matchAll(/^not fetched.*$/gm)) skipped.add(m[0]);
  }
};
fetchAll(urls);
skipped.clear();
fetchAll(urls.filter((u) => !files.has(bare(u)))); // a first fetch prints a different line than a cached one

let checked = 0;
let failed = 0;
for (const url of urls) {
  const file = files.get(bare(url));
  const text = file ? plain(fs.readFileSync(file, 'utf8')) : null;
  for (const [anchor, packs] of pages.get(url)) {
    checked++;
    if (text !== null && holds(text, plain(anchor))) continue;
    failed++;
    console.log(`${text === null ? 'NO PAGE' : 'MISSING'}  ${JSON.stringify(anchor)}  ${url}  <- ${packs.join(', ')}`);
  }
}
for (const line of skipped) console.log(`SKIPPED by the fetcher, not a dead page: ${line}`);
for (const u of pdfs) console.log(`PDF, check by hand: ${u}`);
console.log(`checked ${checked} anchors on ${urls.length} pages, failed ${failed}`);
process.exit(failed || !checked ? 1 : 0);
