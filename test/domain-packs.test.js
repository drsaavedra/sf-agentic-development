'use strict';

// Tests for the installer's domain-pack filtering — run on every release via `npm test`.
// Zero dependencies: Node's built-in test runner + assert. The contract under test
// (applyDomainPacks mutates an already-copied skill dir in place):
//   1. UNSELECTED pack → its reference files are deleted and the marked SKILL.md rows
//      are dropped entirely.
//   2. SELECTED pack → the reference files are kept and the SKILL.md rows survive, but
//      the trailing marker comment is stripped so it never ships to the user.
//   3. Either way, no `<!-- domain: ... -->` marker is ever left behind.
// Every test works on a throwaway COPY of a real skill dir, never the repo source.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { applyDomainPacks, DOMAIN_PACKS } = require('../scripts/install.js');

const root = path.join(__dirname, '..');

// Skills that genuinely carry each pack: a references/<file> AND a marked SKILL.md row.
const REVIEWERS = ['reviewing-apex', 'reviewing-lwc', 'reviewing-flow'];
const CARRIERS = { commerce: REVIEWERS, isv: [...REVIEWERS, 'sf-plan'] };

// Copy a real skill dir into a fresh temp dir and hand both back. The caller owns
// cleanup of `tmp` (rm -rf in a finally).
function copySkill(skillName) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sfad-dp-'));
  const skillDir = path.join(tmp, skillName);
  fs.cpSync(path.join(root, 'skills', skillName), skillDir, { recursive: true });
  return { tmp, skillDir };
}

const readSkillMd = (skillDir) => fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
const refPath = (skillDir, file) => path.join(skillDir, 'references', file);

// --- applies across every pack and carrier skill ----------------------------------------

test('every pack lists its carriers, and only they ship its files', () => {
  assert.deepEqual(DOMAIN_PACKS.map((p) => p.key).sort(), Object.keys(CARRIERS).sort());
  for (const pack of DOMAIN_PACKS) {
    const shipping = fs
      .readdirSync(path.join(root, 'skills'))
      .filter((s) => pack.files.some((f) => fs.existsSync(refPath(path.join(root, 'skills', s), f))));
    assert.deepEqual(shipping.sort(), [...CARRIERS[pack.key]].sort(), pack.key);
  }
});

test('each pack is kept or dropped on its own in every carrier skill', () => {
  for (const pack of DOMAIN_PACKS) {
    const others = DOMAIN_PACKS.filter((p) => p !== pack).map((p) => p.key);
    for (const skillName of CARRIERS[pack.key]) {
      for (const [selected, kept] of [[[pack.key], true], [others, false], [[], false]]) {
        const { tmp, skillDir } = copySkill(skillName);
        const label = skillName + ' with [' + selected + '], pack ' + pack.key;
        try {
          const before = readSkillMd(skillDir).split('\n');
          assert.ok(before.some((l) => l.includes('<!-- ' + pack.marker + ' -->')), label + ': no marked row');
          applyDomainPacks(skillDir, selected);
          const after = readSkillMd(skillDir);
          for (const f of pack.files) {
            assert.equal(fs.existsSync(refPath(skillDir, f)), kept, label + ': references/' + f);
            assert.equal(after.includes('references/' + f), kept, label + ': SKILL.md row');
          }
          assert.ok(!after.includes('<!-- domain:'), label + ': a marker leaked');
          // an unselected row is removed, not blanked, which would split its table
          const dropped = DOMAIN_PACKS.filter((p) => !selected.includes(p.key));
          const rows = before.filter((l) => dropped.some((p) => l.includes('<!-- ' + p.marker + ' -->')));
          assert.equal(after.split('\n').length, before.length - rows.length, label + ': line count');
        } finally {
          fs.rmSync(tmp, { recursive: true, force: true });
        }
      }
    }
  }
});

// --- DOMAIN_PACKS shape sanity (light) -------------------------------------------------

test('DOMAIN_PACKS defines the commerce pack with the expected marker and file', () => {
  const commerce = DOMAIN_PACKS.find((p) => p.key === 'commerce');
  assert.ok(commerce, 'a commerce pack must exist in DOMAIN_PACKS');
  assert.equal(commerce.marker, 'domain:commerce');
  assert.ok(
    commerce.files.includes('commerce-b2b.md'),
    'commerce pack files must include commerce-b2b.md'
  );
});
