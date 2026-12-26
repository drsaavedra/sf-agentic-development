---
name: reviewing-flow
description: "Use when reviewing or auditing Salesforce Flows — a review pass over existing or freshly built Flows, run as a discrete step at the end of a build or on demand, not chained onto every edit. Covers loop and collection optimization (Get Records in loop, Collection Filter/Sort, Transform, early exit), entry-condition discipline, Send Email limits, fault handling and Custom Error, DML-in-loop prevention, hardcoded ID elimination, recursion guards, async paths, complexity limits, flow tests, and naming conventions. Detailed rules live in references/ — read the file(s) matching the artifact's domains. If the Flow invokes Apex actions, also load reviewing-apex. TRIGGER when: the task is to review or audit Flows, or to review a completed build before deploy. DO NOT TRIGGER as the authoring skill, and do not auto-fire after each generated file — authoring happens directly (base model); this skill is the quality gate afterward."
---

# Salesforce Flow Quality

Invoke when reviewing or auditing Flows — as the end-of-build quality pass or on demand. These are the patterns that work in a developer sandbox but fail in production with real data volumes, non-admin profiles, or after deployment to a different org.

**Cross-domain:** an `@InvocableMethod` Apex action pairs with `reviewing-apex`, an embedded LWC screen component with `reviewing-lwc` — see Cross-Skill Integration below.

Authoring is done directly by the base model; this skill specifies the quality bar every Flow must meet, no matter who or what wrote it.

**Schema truth:** flag any guessed object, field, or relationship API name. Verify names against local metadata (`force-app/**`) first, then the org — the org wins on divergence. Use read-only sf CLI commands (`sf sobject describe`, `sf data query`) to confirm; never rely on Developer Console snippets.

## Quick Reference (always apply)

Scan every flow against this checklist.

| Anti-pattern | Fix |
|---|---|
| Flow: logic runs on every record update | Entry conditions: `ISNEW()` formula for inserts, `ISCHANGED()` for updates, "only when a record is updated to meet the condition requirements" — **flag this to the user** |
| Flow: Get Records in loop | Fetch all before the loop (`In`/`Not In` operators); distribute with Assignment elements |
| Flow: loop only to filter a collection | Collection Filter element — no SOQL, no per-item element executions |
| Flow: loop only to map/aggregate a collection | Transform element (GA Summer '24) — one element, no loop; not available in before-save, schedule-triggered or platform-event flows |
| Flow: no early exit from loop | Decision inside the loop routes out once the match/count is reached |
| Flow: linear search loop (min/max/top-N) | Collection Sort + keep first N (it truncates the source collection in place); first match in screen/autolaunched flows → Collection Filter Criteria resource (Winter '27); before-save flows have neither: sort in Get Records and store the first record (for a min, filter out blanks); in a loop, exit early only for a first match, never for min/max/top-N |
| Flow: DML in loop | Collect in loop via Assignment, DML outside the loop |
| Flow: same-record update in after-save | Before-save flow — assign to `$Record`, no second save cycle |
| Flow: recursion | Before-save first; `ISCHANGED()` / `$Record__Prior` entry conditions; Apex invocable guard |
| Flow: Send Email recipient overflow | Validate and chunk to ≤ 150 recipients per action; fault connector on the action |
| Flow: no fault connector | Fault connector on every faulting element; log `{!$Flow.FaultMessage}` |
| Flow: blocking a save via generic fault | Custom Error element — inline/window message, rolls back the change |
| Flow: Roll Back Records after the error screen | Roll back before the screen — a screen commits the transaction |
| Flow: Get Records filter on `RecordType.DeveloperName` | Look up the Id first; filters cannot traverse relationships |
| Flow: uninitialised Boolean compared to `false` | Explicit default — null is not false |
| Flow: `$Permission` in screen-component visibility | Set a Boolean in a Decision; key visibility off it |
| Flow: DateTime − DateTime used as hours | It returns days — multiply by 24 |
| Flow: callout on the synchronous path | Run Asynchronously path (or scheduled path); fault handling on that path too |
| Flow: hardcoded IDs | Get Records by DeveloperName or Custom Metadata resource |
| Flow: complex branching | Subflows first, then `@InvocableMethod` Apex action |
| Flow: mixed automation | One automation strategy per object; document division; explicit trigger order for coexisting flows |
| Flow: assumes the user's FLS/sharing applies | Record-triggered = system context without sharing; screen/autolaunched inherit a system-context caller's access — set "How to Run the Flow" deliberately; enforce FLS with **User Context–Enforces User Permissions** (screen/autolaunched, API 68.0+) or invocable Apex (`WITH USER_MODE`) |
| Flow: no flow tests | Flow Tests per decision path; Apex tests for invocables |
| Flow: stale versions | Deactivate and delete obsolete versions after deployment |
| Flow: unlabeled decision outcomes | Label every outcome and loop element descriptively |
| Flow: Process Builder | Do not extend — support ended Dec 31, 2025; migrate to Record-Triggered Flow or Apex |

## Detailed Rules (read the file matching the artifact)

Load a reference file when either applies:
- the flow **contains** that domain (a Loop element → loops-collections; a record-triggered flow → triggers-recursion; Send Email / callouts / fault paths → actions-faults; complexity, IDs, naming, tests → architecture-config), or
- the Quick Reference scan **flags a suspected violation** and you need the detailed *why it fails* / *fix* to confirm and explain it.

| Artifact contains / suspicion | Read |
|---|---|
| Loop elements, Get Records, Collection Filter/Sort, Transform, DML placement | `references/loops-collections.md` |
| Record-triggered flows — entry conditions, before/after-save choice, recursion, trigger order, mixed automation | `references/triggers-recursion.md` |
| Send Email, callouts/external services, fault connectors, Custom Error, async paths | `references/actions-faults.md` |
| Hardcoded IDs, complexity / subflow / Apex extraction, flow tests, naming, versioning | `references/architecture-config.md` |
| B2B Commerce automation — buyer entitlement / effective-account / catalog / pricebook context, Commerce-object record-triggered flows, checkout-owned state | `references/commerce-b2b.md` | <!-- domain:commerce -->
| Managed package flows — namespace prefixes, upgrades and active versions, retiring a flow, what customers can see | `references/managed-package.md` | <!-- domain:isv -->

A flow usually spans several domains — read every file that applies before delivering the review.

## Cross-Skill Integration

This skill owns the Flow side of a review. Delegate the rest:

| Need | Delegate to |
|---|---|
| Flow invokes an `@InvocableMethod` Apex action | `reviewing-apex` — load alongside to apply bulk safety, security, and testing rules to the action class |
| Screen Flow embeds a custom LWC screen component, or an LWC launches this Flow | `reviewing-lwc` — load alongside to review the component side of the integration |
| Static analysis (Flow scanner, SFGE) over the reviewed Flow | Code Analyzer CLI — `sf code-analyzer run --target <files>` |
