# The Research → Plan → Build Pipeline

> The summary lives in the [README](../README.md#shipping-a-planned-feature); this is the full
> detail — why a custom planning skill (not plan mode, not a generic brainstormer), the grilling
> pattern, the spec / work-item contract, and how the session builds from it.

## Summary

Two skills and one way of building, for planned feature work:

1. **`sf-research`**: a discovery skill that inventories the current org and repo for the domains
   the request names and writes one reviewable `docs/<domain>.md` each, which `sf-plan` reads.
2. **`sf-plan`** — a Salesforce-native planning/brainstorming skill that interrogates the
   requirement, makes the declarative-vs-code decisions, verifies the schema, and writes a
   completeness-checked design contract: a shared `docs/CONTEXT.md` (objective, user-story index,
   work-item table) plus one `docs/contracts/<slug>.md` per user story.
3. **Build** — the session is the developer. It builds one story at a time from that story's
   contract under `rules/authoring.md`, then dispatches `code-reviewer` over what changed. No
   subagent builds.

`sf-plan` replaces reliance on the CLI agent's native **plan mode**. Both skills are
model-invocable, so the agent researches and plans on its own when a task needs it. The build
starts only when the user says build. Plan and build are joined by files on disk
(`docs/CONTEXT.md` and the per-story `docs/contracts/*.md`), not by conversation context.

---

## Background — why a custom planning skill?

`sf-plan` exists because neither obvious alternative fits: native **plan mode** is the wrong
*mechanism*, and a **generic brainstorming skill** is the wrong *shape* for Salesforce.

### Plan mode is the wrong mechanism

Plan mode is an enforced read-only permission gate — good at *safety*, but bad as the front of a
build, for two reasons:

1. **"Accept plan and build" can't live in a prompt.** While plan mode is active the gate is
   closed; approval is a dialog action, not prose, so it can't be folded into the request to build.
2. **Approval can wipe context.** The exit dialog has an option that clears context on approval. If
   chosen, the build starts with no memory of the plan it is supposed to execute.

Both are symptoms of the same root causes: a *hard gate* plus *ephemeral context*. A planning
skill fixes both — it runs in normal mode (context preserved) and **persists the plan to files**
(`docs/CONTEXT.md` plus the per-story `docs/contracts/*.md`) instead of relying on the conversation.
Because the plan is on disk, a fresh session can build any one story from its contract alone.

### A generic brainstormer is the wrong shape

The *spine* of [superpowers' brainstorming](https://github.com/obra/superpowers) is sound (explore
→ questions one at a time → approaches → design doc → self-review → hand off), and we borrow it. But
a Salesforce build is a fundamentally different shape of problem:

| Generic brainstorming assumes | Salesforce reality | What `sf-plan` does instead |
|---|---|---|
| You design a data layer (DB, schema, migrations) | The platform owns the data layer; you pick a **standard object** or declare a **custom object/field** | A **declarative-first triage**: standard-before-custom, config-before-code |
| Security is something you design | FLS / CRUD / sharing are platform primitives | Security becomes a **permission-set + `with sharing`** decision, not an auth design |
| "What framework / stack?" | It's **Apex** (Java-*ish*, not Java) and **LWC** (its own framework) — non-negotiable | Skips stack questions; asks the Salesforce fork questions (Screen Flow vs LWC, Flow vs Apex, sync vs async) |
| Brainstorm → `writing-plans` → implement | The work-item table already decomposes the build | **Collapse** brainstorm + writing-plans into one skill; the session builds straight from its output |
| You build integrations (auth, servers, API plumbing) | **External Client Apps**, **Named Credentials**, and **External Services** are platform primitives | Routes integration to Named Credential / External Service config, not bespoke plumbing |
| You build and host an external-facing web app / SPA | **Experience Cloud** delivers external-facing sites on-platform | Routes a public/partner site to an **Experience site**, not a from-scratch web app |
| Unconstrained OOP / high-level paradigms | **Governor limits** cap SOQL / DML / CPU / heap per transaction — the same patterns don't carry over | Designs **bulk-safe by construction**: no per-record SOQL/DML, batch/async for volume |

The distinctive Salesforce move — the one a generic skill cannot have — is the **config-vs-code
gate**: for every requirement, ask whether a rollup field, validation rule, Flow, or standard
object can do it *before* any Apex is written. We do not stand up databases or build auth; we decide
what the platform already does declaratively, and write code only for what it can't. The same gate
runs for UI: **Screen Flow vs LWC** turns on complexity and use case — a guided, admin-maintainable
process leans Screen Flow, rich client-side interactivity leans LWC — and because Screen Flow's
reach grows each release (it now supports reactive screens and can embed LWCs), `sf-plan` makes the
call from the maintainer-grounded `ui-decision` pack, not stale assumptions about what Screen Flow
can't do. Two more Salesforce-native habits follow: schema is **verified against the org, not guessed**, and scale is
treated as a **constant** — every design is bulk-safe by construction, never sized per feature.

That is the whole answer: a Salesforce-native planning skill that persists a reviewable design
contract.

---

## The resulting pipeline

```
/sf-research → docs/<domain>.md → /sf-plan → docs/CONTEXT.md + docs/contracts/<slug>.md
                                              → [spec reviewed] → [user says build]
                                              → session builds one story → code-reviewer
```

**Output contract.** The plan is written in **three tiers**:

- `docs/solution-design.md`: the design narrative a reviewer reads, holding the solution shape,
  the declarative-vs-code triage, a schema design summary and cross-cutting decisions.
- `docs/CONTEXT.md` — the shared master: objective, a **user-story index**, and a **work-item
  table** (columns `# | Story | Work item | Metadata type | Config or code | Depends on | Commit`),
  plus cross-cutting decisions. That table is the build's work index and dependency graph; the
  session fills its `Commit` column with each work item's commit hash (the per-story detail lands
  in that contract's Build log), giving a handover an at-a-glance map of what passed and where.
- `docs/contracts/<slug>.md` — one file per user story, holding that story's work-item detail
  (Schema context, Test scenarios, Constraints, Expected outputs, Validation criteria), complete
  enough that a fresh session builds the story from it alone. Its acceptance criteria are checkboxes.
  They include one for each unproved outside fact, checked before building, and one for each real
  step the tests skip. A story with an open box is not finished.

`Config or code` records the declarative-vs-code call for each item. The session builds both.

### Task-folder mode

Pass `task-dir: <path>` to either skill and the pipeline writes into a task folder
instead of the project's `docs/`. That folder is the shape a workflow's `/task-init` creates, and
holds `specs/`, `findings/`, `plans/`, `goals/` and the `decided.md`, `ruled-out.md` and `built.md`
ledgers. `sf-research` writes one dated `findings/finding-YYYY-MM-DD-research-<domain>.md` per
domain. `sf-plan` writes a dated `plans/plan-YYYY-MM-DD-<slug>.md` with the design and the work-item
table, plus one `goals/<story>.md` per story. That goal is the story's contract, so nothing is
tracked twice. The workflow that owns the folder records each commit hash in the goal's STEPS lines
and `built.md`, and moves goal status; with no workflow, the session does it. `code-reviewer`, given
`task-dir:`, writes each review as `findings/finding-YYYY-MM-DD-code-review-<subject-slug>.md`.
Both research and planning read only the spec's committed requirements. Use this mode in a team
repo, where a per-ticket plan must not rewrite the shared `docs/solution-design.md`.

### Spec review and hand-off

The spec review is a **manual step between `/sf-plan` and the build**, owned by the human — not
automated inside the skill. The flow at the end of `/sf-plan`:

1. `sf-plan` announces: *"Plan generated at `docs/solution-design.md` + `docs/CONTEXT.md`."*
2. It prints a **high-level summary to the CLI** — objective, the config-vs-code work-item list,
   key design decisions, and risks, unproved facts included — so the user can review without opening the file.
3. If the summary leaves the user doubtful, that is the cue to open `docs/CONTEXT.md` (and the
   relevant `docs/contracts/<slug>.md`) for the full detail, and to have a person review the spec.
4. Only then does the build proceed, when the user says build. `sf-plan` never chains into a build
   itself, so the review checkpoint holds.

---

## Connection to the roadmap

This is not just a plan-mode replacement. README roadmap item #1 (the keystone) is *"Design
contract + completeness gate — refuses to build an incomplete design."* `sf-plan`'s completeness
self-review **is** that gate, and `docs/CONTEXT.md` + the per-story `docs/contracts/*.md` are the
design contract. The session then builds against a contract already checked for completeness.

---

## Settled names and defaults

- Planning skill: **`sf-plan`**. There is no build skill: the session builds under
  `rules/authoring.md`, and `code-reviewer` is the only subagent.
- Spec output paths: **`docs/CONTEXT.md`** (shared index + work-item table) and
  **`docs/contracts/<slug>.md`** (one per user story, holding the detail).
- Questioning follows the **grill-me pattern**: explore the code/org first to build a candidate
  solution map, then confirm it one decision at a time through the **`AskUserQuestion` picker**,
  offering the deduced choices with a recommended answer, until shared understanding.
- Planning stays **pure design**; it never starts the build.
