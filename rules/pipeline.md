# Research → Plan → Build

> **Three stages for a planned feature — Research → Plan → Build, with one human gate: before Build.**
> The agent runs `sf-research` and `sf-plan` on its own when a task needs them; it never starts a
> build from a plan nobody has asked it to build. Approving a plan is not a request to build it: the
> build starts only when the user says build.
> **Research:** run `/sf-research` — one prompt-driven skill that reads which domains your prompt
> names and writes a state-of-the-world `docs/<domain>.md` per in-scope domain. **Plan:** `/sf-plan` turns those docs into a
> design contract — `docs/solution-design.md` + a lean `docs/CONTEXT.md` + per-story
> `docs/contracts/<slug>.md` (it runs Research first if a needed doc is missing).
> **Build:** the session is the developer. Work one story at a time — open its
> `docs/contracts/<slug>.md` (with the research docs and `docs/solution-design.md` as context; a
> fresh session per story keeps context lean) and build it under the rules in `authoring.md`. Start
> with any acceptance box marked **before building**: build nothing that rests on it until it passes,
> and if it fails, stop and revise the plan. No subagent builds; the only review subagent is `code-reviewer`. Commit each work item once its
> validate passes. When the story's items are built, run `code-reviewer` over the story and commit
> its fixes. Then record the story's hashes, fix commits included (the `Commit` cells in
> `docs/CONTEXT.md` and the contract's Build log), in one bookkeeping commit; never amend to fit
> them in. Tick an acceptance box only on evidence, with the result and date beside it. A story with
> an open box is not finished, so report the box and what it needs; it does not hold back the next
> story. If the session must end mid-story, make the bookkeeping commit first for what it has built.
> In task-folder mode, the workflow that owns the folder records hashes (the goal's STEPS lines and
> `built.md`) and moves goal status; follow its build command. With no such command, the session
> ticks each STEPS line with its hash, appends one `built.md` line per item (`>>`, never a
> rewrite), and sets a finished goal `done` and the next in build order `active`. A built goal with an
> open box stays `active` too; the goal to build is the one with unticked STEPS. The rules in
> `authoring.md`, `review-routing.md` and `safety.md` govern the build and everything else — ad-hoc
> edits, fixes, reviews, audits, config, and ops.

---

## Research Routing

Research is the **first stage of a planned feature** — discovery before design. A single
prompt-driven skill, **`/sf-research`**, reads which domains your prompt names and inventories only
those (scoped to the feature, not an org census), writing one `docs/<domain>.md` per in-scope domain
for `/sf-plan` to build on. The prompt is the optimizer — name the domains and what to
look at, and `sf-research` loads the matching domain checklists. When several domains are in scope it
researches them in **discovery order** — data-model → security → automation → ui → integration — so
each builds on the earlier findings (security is per-object, automation runs on those objects,
integration depends on the automation that drives it). Domain → doc, in that order:

| Domain (in scope when the prompt names it) | Writes |
|---|---|
| Objects, fields, relationships, record types, volumes, config storage, org-wide settings | `docs/data-model.md` |
| OWD, sharing rules, permission sets vs profiles, FLS, record-level access, and the user/feature **license** inventory | `docs/security-model.md` |
| Automation already firing on the target objects (Flows, triggers, validation rules, roll-ups, async) + the framework new automation plugs into | `docs/automation.md` |
| Existing LWC/Flow/page surfaces & reusable components, placement, internal-vs-Experience-Cloud, design/accessibility constraints | `docs/ui-design.md` |
| External systems, the auth they support, existing Named/External Credentials, data format & limits, events | `docs/integration-patterns.md` |

`sf-research` only ever writes these `docs/<domain>.md` files (or, given `task-dir:`, dated findings in
that task folder; see `docs/PIPELINE.md#task-folder-mode`) — never `docs/CONTEXT.md` (that is
`/sf-plan`'s, built from the objective you give `/sf-plan` directly). It can also run on a schedule to
keep the org docs in sync. The research docs are `/sf-plan`'s required input — it runs research first
if one a feature needs is missing. `/sf-plan` then refines `docs/data-model.md` and
`docs/automation.md` in place, except in task-folder mode, where it never writes `docs/`.
