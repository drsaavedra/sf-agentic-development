# Managed package Flows

> Part of `reviewing-flow` — see SKILL.md for the always-on Quick Reference and routing. Applies only
> when the repo builds a 1GP or 2GP managed package: `sfdx-project.json` has a `namespace`, and
> `sf package list` shows a Managed package (2GP) or `sf package1 version list`, run against the
> packaging org, lists one (1GP). An unlocked package can have a namespace too and follows other rules;
> if you cannot tell, ask.

- **Assignment targets need the namespace prefix.** See `triggers-recursion.md`: a bare
  `$Record.Field__c` target deploys, then every save fails. Reads and start filters stay bare. An API
  name held as text, in a formula literal for example, is not prefixed for you.
- **Customers cannot open a packaged flow** unless it is a template or overridable, so they cannot see
  why it stopped them. Flag a fault path or custom error that tells the user to check the flow, and
  one with no message. The error email leaves out the element details too. Put what a customer may
  need to tune in a setting they can edit (next point), not in the flow.
- **An upgrade turns your flow on, even where the customer had switched it off.** A new active version
  replaces and deactivates the old one. Flag a packaged triggered flow with no off switch the customer
  can edit: a public custom setting, or a subscriber-editable field on a public custom metadata type.
  Flag one that reads a missing value as "off", since a custom setting installs empty. Interviews already running
  finish on the old version, so keep whatever a paused one still needs.
- **Do not count on shipping a flow inactive to stop it.** No doc was found that says an upgrade
  switches a running flow off. To retire one, ship an active version that does nothing (an entry
  condition that never matches, or for a screen or autolaunched flow a first Decision that ends it),
  and prove it on an upgraded org. A flow removed from the package stays in the customer's org marked
  deprecated.
- **Flows cannot go in a patch version.** A flow fix needs a new minor version.
- **Check which version you package.** The active version ships; with none active, the latest does. A
  version activated by mistake goes to every customer.
- **An Apex action customers use in their own flows must be `global`.** One that only packaged flows
  call stays `public`, because a `global` member can never be changed after release.
