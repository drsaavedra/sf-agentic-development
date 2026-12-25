---
name: mining-lessons
description: "Use to carry Salesforce lessons from the maintainer's own work (ticket gotchas, retros, a rule ledger, private rules) into this repo's packs. Covers picking what is new since the last run, the bar a lesson must pass, docs and org checks, the privacy scrub for a public repo, and moving the saved date. Maintainer-only tooling for this repo, not shipped to consumers. TRIGGER when: asked to mine lessons or learnings into the skills, or `npm run validate:refs` notes LESSONS DUE. DO NOT TRIGGER when: checking packs against Salesforce docs for a release (use regrounding-references)."
---

# Mining Lessons into the Packs

`regrounding-references` keeps the packs true to the docs. This skill adds what the docs do not say:
what cost time in real orgs. Notes are collected elsewhere, while the work happens; this skill only
filters, checks and lands them.

**This repo is public and the sources are not.** Take the source paths from the maintainer, and never
write one into a commit, a pack or this file.

## Checklist

- [ ] **1. Find the window.** `lessonsMinedThrough` in `scripts/reference-sources.json` is the last day
  already mined. Read only entries dated after it.
- [ ] **2. Name the sources.** Dated ticket gotchas (the richest), retros, the rule ledger, private
  Salesforce rules. Ask for the paths if the session does not have them. Filter a large ledger by
  script; do not read it whole.
- [ ] **3. Mine with one read-only agent per source group.** Give each the bar below and the report
  shape. Agents propose; the main session edits.
- [ ] **4. Read contradictions first.** A place where a pack says the opposite of a measurement is worth
  more than any new line, but the measurement can be the wrong side: settle it in step 5 before
  changing the pack.
- [ ] **5. Check each survivor.** A limit, default or release-dependent claim gets a quoted doc line.
  A contested behaviour gets a probe with a control that must succeed and one that must fail, on every
  API version the pack covers. Throwaway classes in a check-only validate do this without saving
  anything to the org. For a documented claim, add its page and an anchor to the pack's `sources` in
  the manifest, so the next re-grounding checks it. When the lesson lands in `rules/` or an
  `expertise` pack, which the audit does not track, add the page to the docs pack that owns the topic.
- [ ] **6. Land it.** One or two lines beside the related rule, in that file's voice. Prefer a reference
  pack (loaded on demand) over `rules/` (loaded every session).
- [ ] **7. Scrub, with a control.** Run the maintainer's identity check (ask for its path if the
  session does not have it) over every changed file, every commit message on the branch (`git log
  origin/main..HEAD --format=%B`) and the PR body, for names and for client terms, and once over a
  planted name, which it must catch. No list on this machine means the check did not run: stop and say
  so.
- [ ] **8. Move the date and verify.** Set `lessonsMinedThrough` to the last day every source was
  covered to, never later than yesterday, or the rest of today is lost. If a filter left entries
  inside that window unread, the next run will not see them, so either read them now or list the count
  and the filter in the PR. `npm run validate:refs` and `npm test` must pass. Open a PR.

## The bar

Keep a lesson only when all five hold:

1. It is about Salesforce, not git, tooling, writing style or how the maintainer likes to work.
2. It holds for any Salesforce project, not one package or org.
3. It was measured in an org, a test or a deploy, or it came up in two or more tickets.
4. A grep of `skills/`, `rules/` and `agents/` shows the repo does not carry it.
5. A capable model would not already do it unprompted.

Twenty per source group at most, ranked by cost. A lesson with no pack to hold it goes in the PR
report, not into the nearest file.

## Report shape for an agent

```
N. [measured|inferred] (xN tickets) <the lesson in one sentence>
   Target: <file and the line it goes beside>
   Proposed text: <one or two lines, no private detail>
   Not in repo: <grep terms and result>
   Evidence: <source file:line and the verbatim quote; private, never committed>
   Doc check needed: yes | no
```

It ends with what was cut and why, and the denominators: lines read, candidates, kept.

## Common mistakes

| Mistake | Why it's wrong |
|---|---|
| Rewriting a pack from one sample | It can be wrong, and so can a probe that is too narrow. Twelve refused writes seemed to disprove one note about sharing; the note was about an owner change, which none of the twelve tried. Find out what the sample did before you test it. |
| Loosening `rules/safety.md` because a lesson says it over-asks | It widens what an agent may do without asking. Report it; the maintainer decides. |
| Moving the date past a source nobody opened | The next run starts after it, so those days are never looked at. |
| Copying a lesson with its ticket key, org alias or class name | The repo is public, and GitHub keeps a force-pushed commit reachable. |
