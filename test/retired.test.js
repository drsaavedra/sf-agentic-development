'use strict';
// findRetired lists copies of removed skills and agents left by an older install.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { findRetired, assistant, RETIRED } = require('../scripts/install.js');

test('findRetired reports retired copies and ignores current ones', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'retired-'));
  try {
    fs.mkdirSync(path.join(dir, assistant.skillsDir, 'sf-build'), { recursive: true });
    fs.mkdirSync(path.join(dir, assistant.skillsDir, 'sf-plan'), { recursive: true });
    fs.mkdirSync(path.join(dir, assistant.agentsDir), { recursive: true });
    fs.writeFileSync(path.join(dir, assistant.agentsDir, 'architect.md'), '');
    fs.writeFileSync(path.join(dir, assistant.agentsDir, 'code-reviewer.md'), '');
    assert.deepEqual(findRetired(dir).sort(), [
      path.join(assistant.agentsDir, 'architect.md'),
      path.join(assistant.skillsDir, 'sf-build'),
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('findRetired returns nothing for a clean project', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'retired-'));
  try {
    assert.deepEqual(findRetired(dir), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('RETIRED names nothing the repo still ships', () => {
  const root = path.join(__dirname, '..');
  const current = new Set([
    ...fs.readdirSync(path.join(root, 'skills')),
    ...fs.readdirSync(path.join(root, 'agents')),
  ]);
  const clash = RETIRED.map((p) => path.basename(p)).filter((n) => current.has(n));
  assert.deepEqual(clash, []);
});
