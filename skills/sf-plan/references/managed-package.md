# Managed package decisions

> Part of `sf-plan` — see SKILL.md → *Decision references*. Read this when the repo builds a managed
> package: `sfdx-project.json` has a `namespace`, and `sf package list` shows a Managed package (2GP)
> or `sf package1 version list`, run against the packaging org, lists one (1GP). The project file does
> not record the type, and an unlocked package can have a namespace too and follows other rules, so ask
> if you cannot tell. This covers second-generation
> packages (2GP). A 1GP package differs in versioning, in what can be removed, and in what it can carry
> (restriction rules, for one). Code-level rules live in the `managed-package.md` of each
> `reviewing-*` skill.

A package changes two things about a design: **some of it never reaches the customer**, and **some of
it can never be taken back**. Settle both before the first version that carries the feature.

## What does not arrive, or does not update

Check every metadata type the design uses against the 2GP guide's component list and the Metadata
Coverage Report's 2GP column. The usual surprises:

| Design uses | What the customer gets | Plan instead |
|---|---|---|
| Change to a **page layout**, list view, report, dashboard, email template or remote site | New installs only. An upgrade leaves the customer's copy alone | A Lightning page, which does upgrade, or a release-note step for the admin |
| Change to a shipped **quick action** | Only its field overrides reach existing customers; label, layout and the rest reach new installs only | A release-note step, or a new action on a Lightning page (a new action on a page layout never shows for existing customers) |
| New value in a **global value set** | Never added by an upgrade; labels, defaults and active flags stay as they were too | A release-note step, and code that tolerates the missing value. For a field's own picklist the guide states no rule: test an upgrade |
| **Any picklist value named in code** | Customers can rename, add, edit or delete values on a packaged field | Compare API names, and handle an unknown value |
| **Standard-object permissions** in a permission set or group | Ignored at install | A permission set the customer's admin creates |
| Permissions on a custom object whose **master or required lookup is a standard object** | A dependency error at install | Leave them out, and list them as an admin step |
| **User permissions**, or **standard tab** visibility, in a permission set | Not packaged | An admin step |
| **Sharing rules or restriction rules** | No 2GP support | Apex managed sharing, or rules the admin creates |
| **Profiles** | Only settings for packaged metadata survive, merged into existing profiles | Permission sets, which upgrade; the customer assigns them |
| **Certificates, tokens, or a link to an auth provider** behind a named credential | Not packaged. The named and external credential definitions are | An admin step to fill in the principal and grant access to it |
| **External Client App** | The app and its packageable OAuth settings. Consumer credentials stay in the Dev Hub org, where the app has to be defined | See *Inbound access* below |

A property that both sides can edit (a field's help text, a validation rule's or record type's
*Active*) takes your change **on new installs only**, so an upgrade never overwrites the customer. Do
not plan to switch something off by shipping it inactive.

**Flows are the exception.** An upgrade that carries a new active version turns the flow on, even where
the customer had switched it off. Give each packaged automation an off switch the customer can edit,
such as a public custom setting, or a subscriber-editable field on a public custom metadata type, and
have the entry logic read it. A missing value must mean "on", since a custom setting installs empty.

**Prove grants in an installed org.** A scratch org that got the source by deploy holds every
permission; the installed package does not. Query `ObjectPermissions` in an org that installed the
version.

### Inbound access through a packaged External Client App

Measured in installed orgs, not documented: the app arrives with its policy set to let users
self-authorize, so a JWT bearer login fails with `user hasn't approved this consumer` until an admin
pre-authorizes the app by permission set. **Reinstalling the package resets that policy.** The same
message comes back for a username that does not exist, so test with a user known to work. Plan the
policy as a post-install step, and list it again under uninstall and reinstall.

## What can never be taken back

Once a promoted version ships them, these are fixed. Decide them in the plan, not in review.

- **Every API name.** Renaming is a new component, and the old one stays.
- **A field's shape:** data type, External ID, Unique, child relationship name, and a roll-up's object,
  field and type. An object's record-name type is fixed too. Getting one wrong means a second field
  and a data migration in every customer org.
- **What you cannot add later.** An auto-number field cannot be added to an object that has shipped,
  and a field cannot be added directly to a custom metadata type that has. The guide contradicts itself
  on a required field with a default value, so test that with a version build.
- **`global` Apex.** It cannot be deleted, renamed or narrowed, and signatures are frozen. Default to
  `public`; `global` needs a named customer use.
- **An exposed LWC** (`isExposed` true). It cannot be unexposed, and its targets and `@api`
  properties cannot be removed.
- **An unprotected component.** Custom labels, custom permissions, custom settings, custom metadata
  types and custom objects can be marked **protected**: customer components cannot reference them, so
  removing one later cannot break a customer's own work. Choose protected unless customers must
  reference it. A protected custom setting's data is also hidden from the customer, so it can hold a
  secret; a public one cannot. The component list marks a custom metadata type as not removable at
  all, protected or not.

**Removing a component** needs a Salesforce Partner Support case first. Then the upgrade hard-deletes
a few types (non-global Apex classes, triggers, non-global Visualforce components, platform event
channels and members, External Client App headers and settings, custom metadata records the customer
cannot see) and only marks the rest deprecated: fields, objects, flows, LWCs, pages and permission
sets stay in the customer's org until an admin deletes them. Never reuse the name of a deprecated
component, because the upgrade fails wherever the old copy remains, nor that of a deleted protected
custom metadata record, which the platform refuses to create again. Retire in two versions: first
relabel it "(Deprecated)" and point at the replacement, then remove it and name it in the release
notes.

## Post-install script

One Apex class per package can run after install and upgrade. Use it for defaults, a backfill batch or
scheduling a job. Its limits shape the design:

- **A failure aborts the install.** Catch and log anything the customer can live without.
- It runs as a system user that stands for the package, so do not assume it holds your permission sets.
- Callouts only from async work it starts, which runs after the install commits.
- It cannot call a package class that runs `with sharing` or `inherited sharing`; doing so can stop the
  package installing. Put its work in a small class that only the script calls, declared
  `without sharing`. **Never change the sharing of a class that controllers, invocables or other code
  also use:** that drops record security for every user.
- From API 67.0 a class with no keyword defaults to `with sharing`, and queries and DML default to user
  mode. State the sharing and the access mode on the install path. What the system user may access,
  and whether the default keyword alone stops an install, are untested: prove both with a real install.
- It does not run in a trial org created through Trialforce.
- `Test.testInstall` runs as the test user, not as that system user, so a passing test proves the
  logic and not the access. Only a real install proves the access.

Configuration the feature needs ships as custom metadata records, which install and upgrade with the
package. Business records are created by the script, an import or an admin.

## Versions and release

- **Beta versions install only in scratch orgs and sandboxes, and an installed beta cannot be
  upgraded.** Never put one in an org you mean to keep.
- **Promotion cannot be undone**, and needs a version created with `--code-coverage`, at 75% or more,
  with a test for every trigger. One built without that flag, or with `--skip-validation`, can never
  be promoted.
- **Always pass `--definition-file`.** It names the features and settings the metadata needs. Measured:
  a large package built without it failed on default org limits, with errors that looked like
  metadata faults.
- **Numbers only go up.** A promoted major.minor.patch is closed. Measured: a new beta's patch number
  must also be above the highest released patch of its major.minor. Pass `--version-number` instead of
  editing the project file.
- **Keep `ancestorVersion: HIGHEST`.** Upgrades follow the ancestry line only, so breaking it with
  `--skip-ancestor-check` strands every customer on the version you left behind.
- **A patch version is for fixes only.** Its ancestor is a released version with the same major.minor;
  `HIGHEST` still works, because for a patch the CLI resolves it to that line's released `.0`. It
  cannot add or remove components, features or dependencies, deprecate Apex or add access modifiers,
  and it cannot include flows. It also needs a passed security review and a support case to turn it
  on.
- **Record where a build came from.** Pass `--tag` with the commit hash; a version made without it
  cannot be traced to its source. The command also writes an alias into `sfdx-project.json`, so check
  the diff before you commit.
- **A CI job that stops waiting has not failed the build.** The version keeps building after the
  CLI's `--wait` ends. Read `sf package version create report`, not the job's status.
- **Push upgrades and AgentExchange listing need a passed security review.** Code Analyzer results are
  part of the submission.

## Acceptance boxes a package story needs

A source deploy proves none of these, so each is a box in the story that ships the feature:

- [ ] Installed in an org that never had the package, and used there by a persona who is not an admin
      and holds only the shipped permission sets plus the documented admin steps.
- [ ] Upgraded from the **latest promoted version**, with existing data, and the feature works.
- [ ] Every admin step is in the release notes, and was followed word for word during the check.
