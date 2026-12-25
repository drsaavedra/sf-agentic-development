#!/usr/bin/env node
// Release-time auditor for skill/agent reference packs. Zero dependencies.
//
// What it does (deterministic, CI-safe):
//   - discovers every reference pack under skills/*/references/ (and agents/*/references/ if any),
//   - cross-checks each against scripts/reference-sources.json,
//   - flags packs that are UNTRACKED (not classified), NEVER-VALIDATED, STALE
//     (lastValidated older than stalenessDays), or whose manifest file is MISSING,
//   - notes (never fails) when the maintainer's own lessons were last mined over lessonsDueDays ago,
//   - prints a re-grounding worklist and exits non-zero when the release gate trips.
//
// What it does NOT do: semantically fact-check the prose. Re-grounding is a maintainer step —
// fetch each pack's `sources` (see the regrounding-references skill), update the pack, and bump
// `lastValidated`. This script tells you WHICH packs need that and against WHICH sources.
//
// Usage:  node scripts/validate-references.js [--strict] [--today=YYYY-MM-DD]
//   --strict  treat warnings (untracked / never-validated / no-sources) as failures too.

'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const manifestPath = path.join(root, 'scripts', 'reference-sources.json');

// Discover groundable docs: each skill/agent's own body (skills/<name>/SKILL.md) plus its
// reference packs (skills/<name>/references/**/*.md and agents/<name>/references/**/*.md). The
// SKILL.md Quick Reference carries the same release-sensitive claims as the packs, so it is audited
// too. references/ is walked recursively so skills that group packs into subdirectories (e.g.
// sf-research's data-model/, automation/) are covered, not just flat top-level packs.
// Returns repo-relative POSIX paths so they match the manifest keys on every OS.
function discoverReferenceFiles(repoRoot) {
  const found = [];
  for (const top of ['skills', 'agents']) {
    const topDir = path.join(repoRoot, top);
    if (!fs.existsSync(topDir)) continue;
    for (const entry of fs.readdirSync(topDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      // The skill/agent body itself, tracked alongside its reference packs.
      const skillFile = path.join(topDir, entry.name, 'SKILL.md');
      if (fs.existsSync(skillFile)) found.push(`${top}/${entry.name}/SKILL.md`);
      const refsDir = path.join(topDir, entry.name, 'references');
      if (!fs.existsSync(refsDir)) continue;
      const base = `${top}/${entry.name}/references`;
      for (const rel of walkMarkdown(refsDir)) found.push(`${base}/${rel}`);
    }
  }
  return found.sort();
}

// Yield every .md file under `dir` as a POSIX-relative path, recursing into subdirectories.
function walkMarkdown(dir, prefix = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      out.push(...walkMarkdown(path.join(dir, e.name), `${prefix}${e.name}/`));
    } else if (e.name.endsWith('.md')) {
      out.push(`${prefix}${e.name}`);
    }
  }
  return out;
}

// A real YYYY-MM-DD date as UTC midnight, or null.
function parseDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const when = new Date(text + 'T00:00:00Z');
  // The round trip rejects a day that does not exist: 2026-02-30 would roll over to March.
  return !Number.isNaN(when.getTime()) && when.toISOString().startsWith(text) ? when : null;
}

// One day of slack: the maintainer writes a local date, which can be a day ahead of UTC.
function inFuture(when, today) {
  return when.getTime() - today.getTime() > 86400000;
}

function daysBetween(a, b) {
  return Math.floor((a.getTime() - b.getTime()) / 86400000);
}

// Pure classifier — returns { errors, warnings, notices, ok } given the manifest, the discovered files,
// and "today". Kept side-effect-free so it can be unit-tested.
function classify(manifest, files, today) {
  const errors = [];
  const warnings = [];
  const notices = [];
  const ok = [];
  const tracked = manifest.references || {};
  const staleDays = typeof manifest.stalenessDays === 'number' ? manifest.stalenessDays : 180;
  const fileSet = new Set(files);

  // Manifest entries whose file no longer exists.
  for (const key of Object.keys(tracked)) {
    if (!fileSet.has(key)) errors.push(`MISSING FILE: manifest tracks ${key} but it does not exist`);
  }

  for (const file of files) {
    const entry = tracked[file];
    if (!entry) {
      warnings.push(`UNTRACKED: ${file} — classify it in scripts/reference-sources.json (salesforce-docs | expertise)`);
      continue;
    }
    if (entry.basis === 'expertise') {
      ok.push(`${file} (expertise — no doc source tracked)`);
      continue;
    }
    if (entry.basis !== 'salesforce-docs') {
      errors.push(`BAD BASIS: ${file} — "basis" must be "salesforce-docs" or "expertise"`);
      continue;
    }
    const sources = Array.isArray(entry.sources) ? entry.sources : [];
    if (sources.length === 0) {
      warnings.push(`NO SOURCES: ${file} — add the official doc URLs it should be grounded against`);
    }
    if (!entry.lastValidated) {
      warnings.push(`NEVER VALIDATED: ${file} — re-ground against ${sourceList(sources)} then set lastValidated`);
      continue;
    }
    const when = parseDate(entry.lastValidated);
    if (!when || inFuture(when, today)) {
      errors.push(`BAD DATE: ${file} — lastValidated "${entry.lastValidated}" is not a past YYYY-MM-DD date`);
      continue;
    }
    const age = Math.max(0, daysBetween(today, when));
    if (age > staleDays) {
      errors.push(`STALE (${age}d > ${staleDays}d): ${file} — re-ground against ${sourceList(sources)} then bump lastValidated`);
    } else {
      ok.push(`${file} (validated ${entry.lastValidated}, ${age}d ago)`);
    }
  }

  // A separate chore from re-grounding, so it is a notice: never a warning, never a --strict failure.
  if (manifest.lessonsMinedThrough !== undefined) {
    const when = parseDate(manifest.lessonsMinedThrough);
    const dueDays = manifest.lessonsDueDays ?? 30;
    if (!when || inFuture(when, today)) {
      errors.push(`BAD DATE: lessonsMinedThrough "${manifest.lessonsMinedThrough}" is not a past YYYY-MM-DD date`);
    } else if (daysBetween(today, when) > dueDays) {
      notices.push(`LESSONS DUE: mined through ${manifest.lessonsMinedThrough} — run the mining-lessons skill`);
    }
  }
  return { errors, warnings, notices, ok };
}

function sourceList(sources) {
  return sources.length ? sources.map((s) => s.url).join(', ') : '(no sources listed)';
}

function loadManifest(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a !== '--strict' && !a.startsWith('--today='));
  if (unknown.length) {
    console.error(`Unknown argument: ${unknown.join(' ')}. Usage: [--strict] [--today=YYYY-MM-DD]`);
    process.exit(2);
  }
  const strict = args.includes('--strict');
  const todayArg = (args.find((a) => a.startsWith('--today=')) || '').split('=')[1];
  const today = todayArg === undefined ? new Date() : parseDate(todayArg);
  if (!today) {
    console.error(`--today "${todayArg}" is not a YYYY-MM-DD date`);
    process.exit(2);
  }

  const manifest = loadManifest(manifestPath);
  const files = discoverReferenceFiles(root);
  const { errors, warnings, notices, ok } = classify(manifest, files, today);

  for (const line of ok) console.log('  ok    ' + line);
  for (const line of warnings) console.log('  warn  ' + line);
  for (const line of errors) console.log('  FAIL  ' + line);
  for (const line of notices) console.log('  note  ' + line);

  console.log(
    `\nreference packs: ${files.length} | ok: ${ok.length} | warnings: ${warnings.length} | failures: ${errors.length}`
  );

  const failing = errors.length > 0 || (strict && warnings.length > 0);
  if (failing) {
    console.error(
      '\nRelease gate: re-ground the flagged packs against their tracked sources (see the regrounding-references skill), ' +
        'update them, and bump lastValidated in scripts/reference-sources.json. Fix a BAD DATE in the same file.'
    );
    process.exit(1);
  }
  if (!warnings.length) console.log('\nNo tracked pack is past its age limit. After a Salesforce release, re-check them all anyway.');
}

if (require.main === module) main();

module.exports = { discoverReferenceFiles, classify, loadManifest, manifestPath, parseDate };
