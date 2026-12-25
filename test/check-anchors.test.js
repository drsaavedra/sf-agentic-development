'use strict';

// The checker parses another tool's printed output, so run it against a stub fetcher: a page that
// holds its anchors passes, one that lost them fails, and a broken fetcher is never a dead page.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const checker = path.join(root, '.claude', 'skills', 'regrounding-references', 'check-anchors.mjs');
const pack = 'skills/reviewing-apex/references/trigger-design.md';
const { sources } = require('../scripts/reference-sources.json').references[pack];
const allAnchors = sources.flatMap((s) => s.anchors).join(' | ');

function run(body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anchors-'));
  const stub = path.join(dir, 'stub.mjs');
  fs.writeFileSync(
    stub,
    `import fs from 'node:fs';
const dir = ${JSON.stringify(dir)};
const urls = process.argv.slice(4);
const page = (text) => {
  urls.forEach((u, i) => {
    fs.writeFileSync(dir + '/p' + i + '.md', text);
    console.log('200 99 ' + u.replace(/\\.html$/, '.md') + ' (cached) -> p' + i + '.md');
  });
  console.log('fetched ' + urls.length + ', 200 ' + urls.length + ', out ' + dir);
};
${body}`
  );
  const r = spawnSync(process.execPath, [checker, pack], { encoding: 'utf8', env: { ...process.env, SF_DOCS_FETCH: stub } });
  fs.rmSync(dir, { recursive: true, force: true });
  return r;
}

test('passes when every page holds its anchors', () => {
  const r = run(`page(${JSON.stringify(allAnchors)});`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /checked [1-9]\d* anchors on \d+ pages, failed 0/);
});

test('fails and names the pack when an anchor is only part of a longer word', () => {
  const r = run(`page(${JSON.stringify(allAnchors)}.replaceAll('addError', 'addErrorless'));`);
  assert.equal(r.status, 1);
  assert.ok(r.stdout.includes('MISSING') && r.stdout.includes('addError') && r.stdout.includes(pack), r.stdout);
});

test('stops with the reason when the fetcher is blocked, and reports no dead page', () => {
  const r = run(`console.log('BLOCKED: no browser'); process.exit(3);`);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /BLOCKED: no browser/);
  assert.ok(!r.stdout.includes('NO PAGE'), r.stdout);
});
