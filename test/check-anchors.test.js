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
const { references } = require('../scripts/reference-sources.json');
const anchorsOf = (p) => references[p].sources.flatMap((s) => s.anchors);
const allAnchors = [...anchorsOf(pack), ...anchorsOf('skills/reviewing-apex/SKILL.md')].join(' | ');

// The stub prints what the real fetcher prints: status lines and a summary on stdout, BLOCKED on stderr.
function run(body, packs = [pack]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anchors-'));
  const stub = path.join(dir, 'stub.mjs');
  fs.writeFileSync(
    stub,
    `import fs from 'node:fs';
const dir = ${JSON.stringify(dir)};
const all = ${JSON.stringify(allAnchors)};
const urls = process.argv.slice(4);
const summary = () => console.log('fetched ' + urls.length + ', 200 0, unique bodies 0, out ' + dir);
const page = (u, text) => {
  const name = 'p' + Math.random().toString(36).slice(2) + '.md';
  fs.writeFileSync(dir + '/' + name, text);
  console.log('200 99 ' + u.replace(/\\.html$/, '.md') + ' (cached) -> ' + name);
};
${body}
summary();`
  );
  const r = spawnSync(process.execPath, [checker, ...packs], { encoding: 'utf8', env: { ...process.env, SF_DOCS_FETCH: stub } });
  fs.rmSync(dir, { recursive: true, force: true });
  return r;
}

test('passes when every page holds its anchors', () => {
  const r = run(`for (const u of urls) page(u, all);`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /checked [1-9]\d* anchors on \d+ pages, failed 0/);
});

for (const [where, word] of [['start', 'readdError'], ['end', 'addErrorless']]) {
  test(`fails when an anchor is only the ${where === 'start' ? 'end' : 'start'} of a longer word`, () => {
    const r = run(`for (const u of urls) page(u, all.replaceAll('addError', '${word}'));`);
    assert.equal(r.status, 1);
    assert.ok(r.stdout.includes('MISSING  "addError"'), r.stdout);
  });
}

test('names every pack that relies on a lost anchor', () => {
  const both = ['skills/reviewing-apex/SKILL.md', pack];
  const r = run(`for (const u of urls) page(u, all.replaceAll('addError', ''));`, both);
  const line = r.stdout.split('\n').find((l) => l.includes('"addError"'));
  for (const p of both) assert.ok(line.includes(p), line);
});

test('stops with exit 2 when the fetcher has no browser, and judges no page', () => {
  const r = run(`console.error('BLOCKED: no browser');
for (const u of urls) console.log('not fetched (no browser) ' + u);
process.exitCode = 3;`);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /BLOCKED: no browser/);
  assert.ok(!r.stdout.includes('NO PAGE'), r.stdout);
});

test('fails on one page skipped for time, as not read and never as dead', () => {
  const r = run(`for (const u of urls) u.includes('apex-triggers.html') ? console.log('not fetched (time limit) ' + u) : page(u, all);`);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /checked [1-9]\d* anchors .*failed 0, pages not read 1$/m);
  assert.ok(!r.stdout.includes('NO PAGE'), r.stdout);
});

test('retries a page that the first pass did not print', () => {
  const r = run(`const seen = dir + '/seen';
if (fs.existsSync(seen)) for (const u of urls) page(u, all);
else fs.writeFileSync(seen, '');`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('a page missing on both passes is dead', () => {
  const r = run('');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /NO PAGE/);
});

test('a page skipped on the first pass and gone on the second is dead, not unread', () => {
  const r = run(`const seen = dir + '/seen';
if (!fs.existsSync(seen)) {
  fs.writeFileSync(seen, '');
  for (const u of urls) console.log('not fetched (time limit) ' + u);
}`);
  assert.equal(r.status, 1);
  assert.ok(r.stdout.includes('NO PAGE') && !r.stdout.includes('NOT READ'), r.stdout);
});

test('reports a network error as not read, never as dead', () => {
  const r = run(`for (const u of urls) console.log('0 17 ' + u + ' (.md) error: ENOTFOUND');`);
  assert.equal(r.status, 1);
  assert.ok(r.stdout.includes('NOT READ') && !r.stdout.includes('NO PAGE'), r.stdout);
});

test('names the new address of a page that moved', () => {
  const r = run(`for (const u of urls) {
  fs.writeFileSync(dir + '/moved.md', all);
  console.log('200 99 ' + u.replace(/\\.html$/, '.md') + ' [redirected https://example.com/new] -> moved.md');
}`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /MOVED, update the manifest: \S+ -> https:\/\/example\.com\/new/);
});

test('ignores case, curly quotes, no-break spaces and code marks when it compares', () => {
  const p = 'skills/sf-plan/references/automation-decision.md';
  const text = anchorsOf(p).join(' | ');
  assert.ok(text.includes("'"), 'this pack must track an anchor with an apostrophe');
  const shown = text.toUpperCase().replaceAll("'", '\u2019').replaceAll(' ', '\u00a0').replaceAll('QUEUEABLE', '`QUEUEABLE`');
  const r = run(`for (const u of urls) page(u, ${JSON.stringify(shown)});`, [p]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('stops with exit 2 when the fetcher crashes or is missing', () => {
  const crashed = run(`throw new Error('boom');`);
  assert.equal(crashed.status, 2);
  const env = { ...process.env, SF_DOCS_FETCH: path.join(os.tmpdir(), 'no-such-fetcher.mjs') };
  const missing = spawnSync(process.execPath, [checker, pack], { encoding: 'utf8', env });
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /No fetcher at .*Set SF_DOCS_FETCH/);
});

test('a misspelled pack stops the run, even beside a good one', () => {
  const r = run(`for (const u of urls) page(u, all);`, [pack, 'skills/no-such-pack']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /No pack starts with: skills\/no-such-pack/);
});

test('reports a throttled or failing site as not read', () => {
  const r = run(`urls.forEach((u, i) => console.log((i % 2 ? '429' : '503') + ' 20 ' + u));`);
  assert.ok(r.stdout.includes('NOT READ') && !r.stdout.includes('NO PAGE'), r.stdout);
});

test('a redirect the fetcher refused is dead, not moved', () => {
  const r = run(`for (const u of urls) console.log('200 99 ' + u + ' [redirected https://example.com/] not saved: landed on another page');`);
  assert.equal(r.status, 1);
  assert.ok(r.stdout.includes('NO PAGE') && !r.stdout.includes('MOVED'), r.stdout);
});

test('a pack with no docs source checks nothing, so it does not pass', () => {
  assert.equal(run(`for (const u of urls) page(u, all);`, ['skills/sf-research/SKILL.md']).status, 1);
});
