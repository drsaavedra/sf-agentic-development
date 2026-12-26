# Maintaining

How this repo is kept current. This is maintainer documentation — consumers who install the toolkit
don't need any of it.

- **Changes reach `main` only through a PR.** Cut a branch for every change, ideally in a worktree under `.claude/worktrees/` so the main checkout (which `install.sh` links live) stays on `main`; push the branch and raise a PR. `githooks/pre-push` refuses any push that updates or deletes `main`. Turn it on once per clone with `git config core.hooksPath githooks`.
- **Skills, agents & rules** — `skills/`, `agents/` and `rules/` are the only source of truth. Edit them, then re-run the installer (or re-copy) into `.claude/`. Never edit the installed copies — they're lost on the next install. If you link them with `install.sh` instead, edits are live at once and you rerun it only when a skill or agent is added or removed.
- **`install.sh` (maintainer)** — links each skill and agent into your Claude config dir (`$CLAUDE_CONFIG_DIR`, else `~/.claude`) and, with `--project <path>`, links `rules/` into that project's `.claude/rules/sf-agentic-development`. `--check` reports a missing, wrong or overwritten link, and any dangling skill or agent link (usually one retired from the repo; delete it), and exits 1 on any of them; `--pull` copies a file that replaced a link back into the repo. Whatever a link displaces goes to the ignored `.install-backup/`.
- **CLAUDE.md** — a short pointer to the rule files; the rules themselves are edited in `rules/`. Edit `CLAUDE.md` only to change the pointer table, which a test keeps in step with `rules/`. The installer injects it into a consuming project's `CLAUDE.md` as a managed block. There is no render step.
- **Maintainer runbooks (how I keep the repo current).** Two recurring chores are captured as committed, agent-runnable skills under `.claude/skills/`: re-grounding the packs against the docs each release (`regrounding-references`), and carrying lessons from my own work into them about once a month (`mining-lessons`). These are **maintainer-only tooling**: the installer ships only the top-level `skills/` tree, so consumers never see them, and they're Claude Code-only (where I do this work). When maintaining the repo in Claude Code, invoke the skill and follow its checklist; the prose in the bullet below is the re-grounding workflow written out for reading without an agent. Editing the skill is itself a maintenance act — keep it in step with the script/manifest it drives.
- **Reference packs** (skill: `regrounding-references`) — the skills' decision/quality reference packs are kept grounded in official Salesforce docs by the maintainer, so installs ship no runtime doc-fetch dependency. Each release, re-check every `salesforce-docs` pack, even when the audit is green, because it knows only age. Between releases, run `npm run validate:refs`: it audits `scripts/reference-sources.json` and flags packs that are stale, never-validated, or untracked, with the sources to re-check. Re-ground a flagged pack by fetching its sources, fact-checking each claim, **removing anything inaccurate or deprecated**, updating the pack, then bumping its `lastValidated` date in the manifest. Classify any new pack as `salesforce-docs` (track sources) or `expertise` (judgment/pattern content with no single normative page — skipped by the gate). The grounding playbook:
  - **Fetching sources.** `developer.salesforce.com` answers 403 to WebFetch, so use the
    [`sf-docs` agent's](https://github.com/drsaavedra/sf-docs-agent) `fetch-docs.mjs`, which reads the
    developer, help, architect and design system sites (checked 2026-12-25). Without it, most
    developer guides are PDFs at
    `https://resources.docs.salesforce.com/latest/latest/en-us/sfdc/pdf/<guide>.pdf` (e.g.
    `api_meta`, `lightning`, `platform_events`, `salesforce_apex_developer_guide`); the LWC guide has
    none, so use WebSearch for it. Put `&release=<n>` on every release-note URL, or Help can serve the
    next release's preview.
  - **Checking sources.** `check-anchors.mjs`, beside the skill, fetches every tracked URL and reports
    a page that is gone or an anchor that is no longer on it.
  - **Prefer the canonical reference page** over release notes or blogs as the tracked source, but
    release-note URLs are the right source for a "removed/changed in vNN" claim (e.g.
    `WITH SECURITY_ENFORCED` removal at API v67).
- **Lessons** (skill: `mining-lessons`) — `lessonsMinedThrough` in the manifest is the last day of my
  own notes already carried into the packs. `npm run validate:refs` prints a note once it is over
  `lessonsDueDays` (30) old. The notes are private and this repo is public, so the skill takes their
  paths as input and runs a privacy check before anything is committed.

## Repository layout

```
skills/<name>/              ← authored Salesforce skills (canonical source: SKILL.md + references/)
agents/<name>.md            ← the code-reviewer agent (canonical source)
rules/<topic>.md            ← the four rule files CLAUDE.md points at (canonical source)
scripts/install.js          ← the interactive installer (npx entry point)
install.sh                  ← maintainer installer: symlinks instead of copies
CLAUDE.md                   ← short pointer to the rules (hand-edited)
```

Claude Code reads each installed skill from `.claude/skills/<name>/SKILL.md`, using the `name` +
`description` frontmatter.
