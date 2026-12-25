# Security & sharing: choosing the access model

> Part of `sf-plan` — see SKILL.md. Use this when a feature changes **who can see or do what** — a new
> object's visibility, record-level access for a role or community, field exposure, or programmatic
> sharing. Lock the baseline down with **org-wide defaults**, then widen access with the most
> declarative tool that meets the requirement; reach for Apex sharing only when config can't express
> it. Grant permissions with **permission sets**, never by editing profiles. Record each choice and
> its reason in the spec.

## Foundation — permissions via permission sets (always)

- **Object (CRUD) and field (FLS) permissions** come from **permission sets** and **permission set
  groups**, not profiles. A user has **one profile but many permission sets**; the permission-set
  model is Salesforce's recommended way to grant access, and field-level security on permission sets
  is GA.
- Keep **profiles minimal** — use them only for the defaults a user can hold one of (default app,
  record types, page layouts, login hours/IP). Move every functional grant to a permission set so
  access is composable and auditable.
- **Permissions grant, never deny.** Profiles and permission sets can only *add* access. A **muting
  permission set** removes a permission inside its own permission set group, and does not touch the
  same permission granted elsewhere. To *narrow* what sharing already granted, use a **restriction
  rule** (below).
- **In a managed package, plan the grants the subscriber must create.** Sharing rules have no 2GP
  support in the Metadata Coverage Report. Packaged permission sets do not carry standard-object
  permissions, so plan a subscriber-side permission set as a post-install step, and check
  `ObjectPermissions` in an installed org, not a scratch org.

## The record-access ladder — lock down, then widen

Object permissions say *whether* a user can touch an object; **record-level access** says *which
rows*. Start at the most restrictive OWD and add access outward — never the reverse.

1. **Org-wide defaults (OWD)** — the per-object baseline. Set the most restrictive level the feature
   can tolerate (**Private** when records must be siloed), then widen. Options: Private · Public Read
   Only · Public Read/Write · (Public Read/Write/Transfer for Leads and Cases) · **Controlled by
   Parent** (a master-detail child inherits the parent's sharing — see the data-model pack).
2. **Role hierarchy** — automatically grants users access to records owned by their subordinates.
   Comes with the hierarchy; design roles before reaching for rules.
3. **Sharing rules** — the standing exception to OWD, granting access to **public groups / roles** by
   **record owner** (owner-based) or **field values** (criteria-based). Declarative, and the default
   way to open access to a group. (Criteria-based rules are capped per object.)
4. **Manual sharing** — one-off, owner-granted Read/Edit on a single record; not automated. For
   genuine exceptions only, not a design mechanism. Deleted when the owner changes, unless *Keep
   manual shares when transferring records* (Winter '27, off by default) is on.
5. **Apex managed sharing** — programmatic `__Share` rows for access rules the declarative tools
   can't express (computed, multi-criteria, cross-object). The last rung — reach here only when role
   hierarchy + sharing rules can't model the requirement. Built as Apex at the build stage, gated by
   `reviewing-apex`. Since Winter '27 a standard object's share can also use a custom sharing reason
   (a `SharingReason` component), so it survives an owner change.

**To narrow, not widen:** a **restriction rule** scopes a user's existing read access *down* to
records matching its criteria (supported on custom and external objects, quotes, contracts, events,
tasks, time sheets and time sheet entries; two active rules per object in Enterprise and Developer,
five in Performance and Unlimited). Only one active restriction or scoping rule may apply to a given
user on an object: Salesforce does not check this, observes just one, and can expose the records the
other should hide. Don't confuse it with a **scoping rule**, which only changes the *default* set of
records a user sees — it filters the view, it does **not** enforce security.

**Restriction-rule limits to design around:** View All / Modify All (on the object or org-wide) and
system-mode code bypass them. They do not reach master-detail children, so a hidden parent's Name
still resolves through a visible child — each child needs its own rule reading the master's field
through one-level dot notation. Criteria cannot use formulas. They are enforced inside Apex tests,
so a test persona the rule hides fails on the wrong check. `targetEntity` carries the namespace in a
packaged org, and they can't ship in a 2GP managed package (Metadata Coverage Report; unlocked
packages and 1GP can carry them). User criteria are not limited to `$User` fields: in Setup,
Permission Criteria selects users with or without a **custom permission**, combined with the record
criteria (the Metadata API guide shows only `$User` examples). Prove each behaviour the design leans
on with a probe validate and a failing control.

## Experience Cloud / guest access (only when the feature has a public or community surface)

- **Guest (unauthenticated) users** — the **only** way to grant them record access is a **guest user
  sharing rule** (a criteria-based rule that grants **Read Only** and counts against the per-object
  criteria-sharing limit). Secure guest user access is on in every org with an Experience Cloud site
  and can't be disabled. Which User fields a guest sees has its own field set,
  `Guest_PersonalInfo_EPIM` (Winter '27 release update, enforced Spring '27); portal users stay on
  `PersonalInfo_EPIM`.
- **Authenticated site users** — use **sharing sets** to grant access to records tied to the user's
  own account/contact, and **share groups** to share high-volume site users' records with other
  internal and external users.
- This rung pairs with the `sf-research` ui-domain internal-vs-Experience-Cloud fork — a public
  surface changes the security design, not just the UI.

## Where it meets the rest of the design

- **Reparenting / ownership change recomputes sharing.** Moving a record to a new parent or owner
  triggers sharing recalculation — costly at volume and a correctness risk (access can shift). Flag
  it when the feature reparents or mass-transfers records (see the data-model pack's ownership-skew
  and large-data-volume notes). After a role or group-membership change, a heavily skewed org may
  recalculate shares asynchronously (enforced Spring '27): never design code or a flow that reads
  the new shares in the same transaction.
- **Field exposure** — a new field holding sensitive data needs an FLS decision per permission set;
  removing it from a page layout is **not** a security control.
- **Encryption & compliance** — Shield Platform Encryption (a licensed add-on) and any compliance
  constraints come from the security-model research doc; decide them there, not from memory.
- **Apex's default access mode depends on the class's API version.** From 67.0, database operations
  run in user mode and a class with no sharing keyword is `with sharing`; at 66.0 and earlier the
  defaults are system mode and, mostly, `without sharing`. Setting both explicitly is the Apex
  build's concern, gated by `reviewing-apex`. This pack picks the *sharing model*; the code enforces
  it.

## Guardrails

- **Most-restrictive OWD first, then widen.** Never open with Public and try to claw access back —
  tightening OWD later forces a sharing recalculation and can break existing access.
- **Permission sets over profiles**, always; never grant new functional access by editing a profile.
- **Apex managed sharing is the last rung** — exhaust role hierarchy + sharing rules first; it's code
  to maintain and test.
- **License gate first.** Whether the target users even *hold* the license or feature the access needs
  is the named surprise the security-model research doc exists to catch — confirm it there before
  designing access.
- These criteria are maintained against official Salesforce docs; if a limit or capability looks like
  it may have changed, flag it for the maintainer rather than guessing.
