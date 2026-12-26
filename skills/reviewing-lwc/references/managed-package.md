# Managed package LWC

> Part of `reviewing-lwc` — see SKILL.md for the always-on Quick Reference and routing. Applies only
> when the repo builds a 1GP or 2GP managed package: `sfdx-project.json` has a `namespace`, and
> `sf package list` shows a Managed package (2GP) or `sf package1 version list`, run against the
> packaging org, lists one (1GP). An unlocked package can have a namespace too and follows other rules;
> if you cannot tell, ask. Namespace rules for
> `@salesforce/schema`, UI API strings and GraphQL are in `architecture-data.md`; template expressions
> in packages are in `templates-dom.md`.

- **`isExposed` is a one-way switch.** After release it can go from `false` to `true`, never back. An
  exposed component in a published package cannot lose a target or an `@api` property, and that holds
  even for one added after the last release. The component's name is locked as well. Flag `isExposed`
  true on a component that only other package components use, and an `@api` property with no consumer
  on an exposed one. Internal children stay unexposed.
- **Changing what an `@api` property means is a breaking change.** Customers have placed the component
  and saved values for it. Add a new property and keep the old one working. Give a new property a
  default that behaves as before, because pages already saved do not set it.
- **Removing a component leaves it behind.** An upgrade marks a removed LWC deprecated and it stays in
  the customer's org, so relabel it "(Deprecated)" in one version before removing it in another. Never
  reuse the name: the upgrade fails where the old copy remains.
- **Package licences are not enforced on components.** Anyone who can open the page can use it, even
  after a trial ends. Flag a licensed feature whose Apex does not check the licence.
- **`targetConfig` text is not namespaced for you.** An API name written there stays as typed and
  breaks in the installed package.
- **Test it installed.** Installed code is minified, and field names arrive with the prefix, so a bare
  key read from an Apex or UI API result is `undefined` there and can work in an org without the
  namespace. After an upgrade, check in a private window: an open tab keeps the old bundle.
