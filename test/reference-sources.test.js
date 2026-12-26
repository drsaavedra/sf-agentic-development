'use strict';

// Release-validation tests for the reference-pack source manifest and its auditor — run on every
// PR via `npm test`. These assert STRUCTURAL consistency only (manifest shape, files exist,
// classifier logic on fixtures). The date-based staleness gate lives in the CLI
// (`npm run validate:refs`) and is intentionally NOT asserted here, so the suite can't time-bomb
// in CI as packs naturally age.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { discoverReferenceFiles, classify, loadManifest, manifestPath, parseDate } = require('../scripts/validate-references.js');

const root = path.join(__dirname, '..');
const manifest = loadManifest(manifestPath);

// --- manifest shape -----------------------------------------------------------------------------

test('manifest parses and declares a positive stalenessDays', () => {
  assert.equal(typeof manifest.stalenessDays, 'number');
  assert.ok(manifest.stalenessDays > 0, 'stalenessDays must be positive');
  assert.equal(typeof manifest.references, 'object');
  assert.ok(parseDate(manifest.lessonsMinedThrough), 'lessonsMinedThrough must be a real YYYY-MM-DD date');
});

test('every manifest entry is well-formed and its file exists', () => {
  for (const [key, entry] of Object.entries(manifest.references)) {
    assert.ok(
      ['salesforce-docs', 'expertise'].includes(entry.basis),
      key + ': basis must be "salesforce-docs" or "expertise"'
    );
    assert.ok(fs.existsSync(path.join(root, key)), key + ': manifest tracks a file that does not exist');

    if (entry.basis === 'salesforce-docs') {
      assert.ok(Array.isArray(entry.sources), key + ': salesforce-docs entry needs a sources array');
      for (const s of entry.sources) {
        assert.ok(typeof s.url === 'string' && s.url.startsWith('http'), key + ': each source needs a url');
        assert.ok(Array.isArray(s.anchors) && s.anchors.length > 0, key + ': each source needs at least one anchor, or nothing checks it');
      }
      assert.ok(
        entry.lastValidated === null || parseDate(entry.lastValidated),
        key + ': lastValidated must be null or a real YYYY-MM-DD date'
      );
    }
  }
});

// --- discovery ----------------------------------------------------------------------------------

test('discovery finds the sf-plan decision packs', () => {
  const files = discoverReferenceFiles(root);
  for (const f of [
    'skills/sf-plan/references/automation-decision.md',
    'skills/sf-plan/references/ui-decision.md',
    'skills/sf-plan/references/data-model-decision.md',
  ]) {
    assert.ok(files.includes(f), 'expected discovery to include ' + f);
  }
});

test('discovery recurses into references/ subdirectories (sf-research grouped packs)', () => {
  const files = discoverReferenceFiles(root);
  for (const f of [
    'skills/sf-research/references/data-model/inventory.md',
    'skills/sf-research/references/automation/automation-framework.md',
    'skills/sf-research/references/ui/surfaces-and-reuse.md',
  ]) {
    assert.ok(files.includes(f), 'expected discovery to include nested pack ' + f);
  }
});

test('discovery includes each skill SKILL.md body', () => {
  const files = discoverReferenceFiles(root);
  for (const f of [
    'skills/reviewing-apex/SKILL.md',
    'skills/reviewing-flow/SKILL.md',
    'skills/reviewing-lwc/SKILL.md',
    'skills/sf-plan/SKILL.md',
  ]) {
    assert.ok(files.includes(f), 'expected discovery to include ' + f);
  }
});

// --- classifier logic (fixtures, fixed clock — never time-bombs) --------------------------------

test('classify flags stale, untracked, missing, never-validated, and passes fresh/expertise', () => {
  const today = new Date('2026-06-17');
  const m = {
    stalenessDays: 180,
    references: {
      'skills/a/references/fresh.md': { basis: 'salesforce-docs', lastValidated: '2026-06-01', sources: [{ url: 'https://x', anchors: ['y'] }] },
      'skills/a/references/stale.md': { basis: 'salesforce-docs', lastValidated: '2025-01-01', sources: [{ url: 'https://x', anchors: ['y'] }] },
      'skills/a/references/new.md': { basis: 'salesforce-docs', lastValidated: null, sources: [{ url: 'https://x', anchors: ['y'] }] },
      'skills/a/references/rules.md': { basis: 'expertise' },
      'skills/a/references/gone.md': { basis: 'expertise' },
    },
  };
  const files = [
    'skills/a/references/fresh.md',
    'skills/a/references/stale.md',
    'skills/a/references/new.md',
    'skills/a/references/rules.md',
    'skills/a/references/untracked.md',
  ];
  const { errors, warnings, ok } = classify(m, files, today);

  assert.ok(errors.some((e) => e.includes('STALE') && e.includes('stale.md')), 'stale pack should error');
  assert.ok(errors.some((e) => e.includes('MISSING FILE') && e.includes('gone.md')), 'missing file should error');
  assert.ok(warnings.some((w) => w.includes('UNTRACKED') && w.includes('untracked.md')), 'untracked should warn');
  assert.ok(warnings.some((w) => w.includes('NEVER VALIDATED') && w.includes('new.md')), 'null date should warn');
  assert.ok(ok.some((o) => o.includes('fresh.md')), 'fresh pack should pass');
  assert.ok(ok.some((o) => o.includes('rules.md')), 'expertise pack should pass');
});

test('classify rejects a malformed lastValidated date', () => {
  const { errors } = classify(
    { stalenessDays: 180, references: { 'skills/a/references/b.md': { basis: 'salesforce-docs', lastValidated: 'June 2026', sources: [] } } },
    ['skills/a/references/b.md'],
    new Date('2026-06-17')
  );
  assert.ok(errors.some((e) => e.includes('BAD DATE')), 'a non-ISO date should error');
});

test('classify rejects a lastValidated in the future, which would never go stale', () => {
  const m = { references: { 'a.md': { basis: 'salesforce-docs', lastValidated: '2027-06-17', sources: [{ url: 'https://x', anchors: ['y'] }] } } };
  assert.ok(classify(m, ['a.md'], new Date('2026-06-17')).errors.some((e) => e.includes('BAD DATE')));
});

test('classify notes when lessons are due, without a warning, and rejects a bad or future date', () => {
  const run = (mined, dueDays = 30) =>
    classify({ lessonsDueDays: dueDays, lessonsMinedThrough: mined, references: {} }, [], new Date('2026-06-30T00:00:00Z'));
  assert.ok(run('2026-05-30').notices.some((n) => n.includes('LESSONS DUE')), '31 days old should be noted');
  assert.equal(run('2026-05-30').warnings.length, 0, 'a notice must not trip --strict or the re-grounding gate');
  assert.equal(run('2026-05-31').notices.length, 0, '30 days old should be quiet');
  assert.equal(run('2026-06-29', 0).notices.length, 1, 'lessonsDueDays 0 must not fall back to the default');
  assert.equal(run('2026-07-01').errors.length, 0, 'tomorrow in UTC can be today for the maintainer');
  for (const bad of ['last month', '2026-06', '2026-02-30', '2026-07-02']) {
    assert.ok(run(bad).errors.some((e) => e.includes('BAD DATE')), bad + ' should error');
  }
});

const audit = (...args) =>
  spawnSync(process.execPath, [path.join(root, 'scripts', 'validate-references.js'), ...args], { encoding: 'utf8' });

test('an invalid --today stops the audit instead of passing it', () => {
  assert.equal(audit('--today=2028-13-45').status, 2);
  assert.equal(audit('--today', '2099-01-01').status, 2, 'a space instead of = must not be ignored');
});

test('the audit exits 1 once packs are stale', () => {
  const r = audit('--today=2099-01-01');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /STALE/);
});
