# Managed package Flows

> Part of `reviewing-flow` — see SKILL.md for the always-on Quick Reference and routing. Applies only
> when the repo builds a managed package (`sfdx-project.json` has a `namespace`).

- **Assignment targets need the namespace prefix.** See `triggers-recursion.md`: a bare
  `$Record.Field__c` target deploys, then every save fails. API names inside formulas and text are not
  prefixed for you either.
- **Customers cannot open a packaged flow** unless it is a template or overridable, so they cannot see
  why it stopped them. Flag a fault path or custom error that tells the user to check the flow, and
  one with no message. The error email leaves out the element details too. Put what a customer may
  need to tune in custom metadata, not in the flow.
- **An upgrade makes your version the active one.** It installs a new version when you ship a newer
  one, and the version that was active is deactivated. Interviews already running finish on the old
  version, so keep whatever a paused one still needs.
- **Shipping a flow as inactive does not reliably stop it.** Status is editable by both sides, and
  your changes to such a property reach new installs only. To retire a flow, ship a version whose
  entry condition never matches, and prove it on an upgraded org. A flow removed from the package
  stays in the customer's org marked deprecated.
- **Flows cannot go in a patch version.** A flow fix needs a new minor version.
- **Check which version you package.** The active version ships; with none active, the latest does. A
  version activated by mistake goes to every customer.
- **An Apex action customers use in their own flows must be `global`.** One that only packaged flows
  call stays `public`; see `reviewing-apex`'s `managed-package.md`.
