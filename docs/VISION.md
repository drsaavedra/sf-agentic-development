# Vision: Salesforce know-how for a developer session

> Status: **direction-setting** (living document). Started 2026-06-14, re-scoped 2026-12-04.
> Where this doc and the current `README.md` / `CLAUDE.md` disagree, the shipped behaviour is what's
> installed.

## 1. What this repo is

A Claude Code session is the developer. It holds the requirement, the design and the code it
edits, and it builds. This repo gives that session the Salesforce knowledge it cannot be trusted
to carry alone:

- **Research and plan** (`sf-research`, `sf-plan`): read the org before designing, and write a
  design contract complete enough that a fresh session can build one story from it.
- **Authoring rules** (`rules/authoring.md`): test first, validate the delta, read back what landed,
  real API names, current docs.
- **Review** (`reviewing-apex`, `reviewing-lwc`, `reviewing-flow`, and the `code-reviewer` agent):
  the quality bar, applied in a context that did not write the code.
- **Safety** (`rules/safety.md`): what runs on its own and what asks first.

## 2. What it is not

- **Not a builder subagent.** Handing the build to a subagent drops the design context at the
  hand-off and gives the work to a context that loads none of the session's rules. The session
  builds; only review gets its own context.
- **Not an orchestrator.** Running a build across several sessions, tracking its state and deciding
  when to stop is a workflow's job. This repo works with any workflow, or none.
- **Not the specialist agents.** UI testing ([sf-tester-agent](https://github.com/drsaavedra/sf-tester-agent))
  and docs lookup ([sf-docs-agent](https://github.com/drsaavedra/sf-docs-agent)) live in their own
  repos, so each can be installed and released alone.

## 3. The thesis still holds

The output is a reflection of the design it is given. A rigorous design produces a rigorous
solution; a vague one produces a confident, wrong one. So the leverage is in the **design contract**:
complete enough that the session building it stops at a genuine gap instead of guessing past it.

## 4. Roadmap

1. **Design contract with a completeness gate** *(keystone)*: a contract a machine can check, and a
   gate that refuses to build an incomplete design. `sf-plan` has a self-review gate today.
2. **Autonomy with escalation**: turn the remaining confirmations into checked conditions. A gap is
   worth escalating when the session cannot resolve it from the contract, the org (read-only) or an
   established repo pattern, and the choice changes behaviour.

## 5. Boundaries that never move

- **Production keeps a human signature.** Scratch orgs run freely; every other deploy asks.
- **No secrets, credentials, session IDs, tokens or PII** in code, tests, logs or generated files.
- **Destructive and irreversible operations** (destructive deploys, data deletes, history rewrites)
  always ask.
- **The org is the source of truth for schema.** Verify API names by read-only introspection before
  writing anything that touches them.

## 6. Principles

- **The contract is the product.** Effort spent making the design rigorous beats effort spent making
  the agent clever.
- **Know when you don't know.** Stopping at a real gap beats guessing past it.
- **Machine-gate the routine; human-gate the irreversible.**
- **Prove it, don't claim it.** A test counts only if deleting the code it covers makes it fail. A
  deploy counts only when the code is read back from the org.
