# sf-agentic-development

Claude Code skills and rules for Salesforce work. Point a review skill at any Apex, LWC or Flow to
find what breaks at volume, for a non-admin user, or after deploy. For a new feature, run research
and plan, then build it in the session under the authoring rules.

## Why this exists

Claude already writes Apex, LWC and Flows well. What it gets wrong are the platform's rules:
governor limits, bulk safety, FLS and sharing, trigger order, packaging. Those rules apply just as
much to the class you inherited as to code Claude writes today, so the checks here run against any
code, whoever wrote it.

Five choices shape the repo:

- **Research, then plan, then build.** Each stage writes files you review before the next starts.
- **The session is the developer.** No subagent builds. The session that holds the design writes
  the code, so nothing is lost in a hand-off. Only review runs in its own context, where the
  reviewer judges code it did not write.
- **Load knowledge only when the task needs it.** Platform rules sit in per-skill reference packs,
  so a Flow review never loads the LWC rules.
- **Route explicitly.** A skill's description does not fire reliably, so the rules files map each
  kind of work to its skill.
- **Prove it, don't claim it.** A test counts only if deleting the code it covers makes it fail. A
  deploy counts only when the code is read back from the org.

## What's inside

### Skills

| Skill | Use it to |
|---|---|
| `sf-research` | Inventory the org for the domains your prompt names (data model, security, automation, UI, integration) and write one `docs/<domain>.md` each. The agent runs it on its own when a task needs it. |
| `sf-plan` | Turn the research into a design contract: `docs/solution-design.md`, `docs/CONTEXT.md` and one `docs/contracts/<slug>.md` per story. It asks you the open decisions one at a time. |
| `reviewing-apex` | Review Apex for governor limits, trigger design, security, async, error handling and test quality. |
| `reviewing-lwc` | Review LWC for data sourcing, template and DOM traps, events and errors, performance and Jest. |
| `reviewing-flow` | Review Flows for entry conditions, loops and collections, fault paths, recursion and hardcoded IDs. |
| `generating-b2b-lwc` | Write B2B/B2C Commerce storefront LWC for an LWR store. `reviewing-lwc` reviews the result. |

### Agent

`code-reviewer` runs the review skills and the Code Analyzer over a finished build. It reports only
on what the change touched and parks older defects separately. It is the one agent here, because a
review needs a context that did not write the code.

Two companion agents live in their own repos and pair with this one:

- [sf-tester-agent](https://github.com/drsaavedra/sf-tester-agent) checks a change in the org
  through the Lightning UI, as each user the change affects.
- [sf-docs-agent](https://github.com/drsaavedra/sf-docs-agent) answers from the official Salesforce
  docs with quotes you can check.

### Rules

`CLAUDE.md` is a short pointer to four rule files that install into `.claude/rules/sf-agentic-development/`:

| File | Covers |
|---|---|
| `pipeline.md` | The research, plan and build stages, and which research doc each domain writes |
| `authoring.md` | How the session writes Apex, LWC, Flows and metadata: test first, validate the delta, read back what landed, real API names, current docs |
| `review-routing.md` | Which review skill runs on which file. Loads only when a Salesforce file is opened |
| `safety.md` | Deploys, git and secrets |

## What runs without asking

| Runs on its own | Asks you first |
|---|---|
| Validates, tests, the Code Analyzer and read-only org queries | A deploy to a sandbox, production, or any org that is not a scratch org |
| A deploy to a scratch org (`isScratch: true` in `sf org list --json`), followed by a report of the alias, deploy ID and components | A destructive deploy, or a deploy to a scratch org someone else is using |
| Local commits on a working branch, one per validated work item, plus one per story recording its hashes | A push, a PR, a merge, or rewriting a branch someone else has |

Only the main agent deploys or commits. The full rules are `[no-deploy-without-approval]` and
`[commit-locally-ask-before-push]` in `rules/safety.md`.

## Shipping a planned feature

1. **Research.** Run `/sf-research` and name the domains the feature touches. It writes a
   `docs/<domain>.md` per domain. This is where the blockers surface before design: a missing
   licence, a populated object that cannot take a master-detail, a sharing model that will not grant
   the access.
2. **Plan.** Run `/sf-plan` with the objective. It reads the research docs, asks you the open
   decisions one at a time with a recommendation each, and writes the design contract.
3. **Build.** The session builds one story at a time from its `docs/contracts/<slug>.md`, in a
   fresh session per story. Then ask it to run `code-reviewer` over what changed.

The agent can run research and planning on its own when a task needs them. You review the plan
before the build: `/sf-plan` never starts the build. For ad-hoc fixes, reviews and
single config changes, skip the pipeline and use the skills directly.

If you keep a task folder per ticket, pass `task-dir: <path>` to both skills. The findings, the
plan and one goal file per story then go into that folder, and the repo's `docs/` stays as it is.
[docs/PIPELINE.md](docs/PIPELINE.md#task-folder-mode) has the layout.

### Example

A merge console that moves Account children onto a surviving Account touches the data model,
automation and sharing, so name all three:

```text
/sf-research I want a console where a user picks two duplicate Accounts, chooses which one survives,
reparents all the child records onto it, and retires the loser. Map Account's child relationships and
their volumes, the OWD and sharing design, and the automation on Account and its children that fires
on reparenting.
```

Review the three docs it writes, then plan:

```text
/sf-plan I want a console where a user picks two duplicate Accounts, chooses which one
survives, reparents all the child records onto it, and retires the loser
```

`/sf-plan` asks what it cannot work out from the docs, for example:

- *"Reparent in the controller, or hand off to a Queueable when an Account has thousands of
  children? I'd recommend async with a synchronous fast path."*
- *"What happens to the losing Account: delete it, or deactivate it and link it to the survivor?"*

It then writes the contract: the LWC console, the Apex service, the conflict rules, a permission
set and given/when/then test scenarios. The decision packs it uses ship with the skill and are
checked against Salesforce's documentation each release, so planning needs no network access.

More detail: [docs/PIPELINE.md](docs/PIPELINE.md).

## Reviewing code you already have

Call a review skill by name and point it at existing code:

| Use it for | Example prompt |
|---|---|
| One class or a PR diff | `/reviewing-apex review OrderService.cls for bulk safety and security` |
| An inherited codebase | `/reviewing-apex assess the quality of the Apex in force-app` |
| Slow automation | `/reviewing-apex find the patterns that make our triggers slow` |
| Components | `/reviewing-lwc audit force-app/**/lwc for wire and async issues and Jest gaps` |
| Flows | `/reviewing-flow find Get Records in loops, missing fault paths and recursion` |

Reviews run as a separate pass, on request or at the end of a build, not after every edit.

Some domains need rules a general review would not know. Those ship as optional packs and load only
when the work belongs to that domain. The installer asks which to include:

| Pack | Where | Covers |
|---|---|---|
| B2B Commerce | `references/commerce-b2b.md` in the three review skills | Storefront APIs, buyer context, checkout, caching |
| Managed packages (ISV) | `references/managed-package.md` in the three review skills and `sf-plan` | What does not reach a customer org, what a release makes permanent, install scripts, versions |

## Setup

From the root of your Salesforce project (Node 18 or later):

```bash
npx github:drsaavedra/sf-agentic-development
```

The installer copies the skills and agents you pick into `.claude/`, the rules into
`.claude/rules/sf-agentic-development/` (its own folder, so your own rule files are never touched), and adds the `CLAUDE.md` pointer to your project's `CLAUDE.md` as a managed block.
Nothing else needs installing.

Optional: copy [`templates/code-analyzer.yml`](templates/code-analyzer.yml) to your project root.
It raises the security rules the review skills treat as blocking, so `sf code-analyzer run`
enforces them on every change, including quick fixes that never get a full review.

<details>
<summary><strong>Manual setup (no installer)</strong></summary>

1. Copy the skills: `cp -r skills/* .claude/skills/`
2. Copy the agents: `cp -r agents/* .claude/agents/`
3. Copy the rules: `mkdir -p .claude/rules/sf-agentic-development && cp rules/*.md .claude/rules/sf-agentic-development/`
4. Copy `CLAUDE.md` to your project root, or merge it into the one you have.

</details>

## Roadmap

The aim is delivery that runs from a rigorous design contract with a person signing off only where
it matters. The gaps, in build order:

1. **Design contract with a completeness gate.** `sf-plan` has a self-review gate today; the next
   step is a contract a machine can check.
2. **Autonomy with escalation.** Turn the remaining confirmations into checked conditions, and stop
   only at a real gap.

Running a build across sessions, and keeping its state, is a workflow's job, not this repo's.

Rationale: [docs/VISION.md](docs/VISION.md).

## Maintaining

Editing the skills and rules, re-checking the reference packs against Salesforce's docs, and the
repo layout are covered in [docs/MAINTAINING.md](docs/MAINTAINING.md).

## License

[MIT](LICENSE)
