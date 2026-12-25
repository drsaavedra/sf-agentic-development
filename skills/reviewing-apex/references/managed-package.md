# Managed package Apex

> Part of `reviewing-apex` — see SKILL.md for the always-on Quick Reference and routing. Applies only
> when the repo builds a 1GP or 2GP managed package: `sfdx-project.json` has a `namespace`, and
> `sf package list` shows a Managed package (2GP) or `sf package1 version list`, run against the
> packaging org, lists one (1GP). An unlocked package can have a namespace too and follows other rules;
> if you cannot tell, ask.

## `global` is permanent

Once a package version ships a `global` member, subscriber code may be compiled against it. Verbatim
from the Apex Developer Guide: *"You can't delete a global class, interface, method, variable, or
enum"*, *"You can't change the name of…"*, and *"You can't change the access modifier … from global to
another access modifier."* The same page also freezes a method's parameters and return type, a
`global static final` value, most annotations (`@AuraEnabled` and the REST ones included), `static`
and `final`, and a zero-argument constructor, which you remove by accident when you add the first
constructor that takes arguments. A new `abstract` method on a global interface or abstract class is
refused too.

- Flag every `global` class, method, inner class, `@InvocableMethod`, or `@InvocableVariable` that is
  not deliberately part of the subscriber-facing API. An invocable called only by an in-package Flow —
  and its Request/Result wrappers and their `@InvocableVariable` members — must be `public`: the Flow
  can still call it and the shape stays free to change. Customers see an action in Flow Builder only
  when its method is `global`. **The only chance to catch this is before the first package version
  containing the member.**
- To change a global method, add an overload and mark the old one `@Deprecated`. New customers stop
  seeing it, existing callers keep working, and the annotation can never be removed. Every `global`
  method that uses a deprecated type in its signature must be deprecated as well.
- To share `public` Apex with another package in the same namespace, use `@NamespaceAccessible`, not
  `global`. It is not allowed on `@AuraEnabled` or `@InvocableMethod` methods. The platform lets you
  remove it at any time, but a sibling package a customer has installed may depend on it, so check
  those first.

## Names and the namespace

- **Namespacing does not rewrite text.** API names inside static-resource JSON, Custom Metadata
  values, labels, Apex string literals, flow formulas and LWC `targetConfig` values stay as written and
  break in the namespaced package. Grep for every prefix form (`ns__`, `ns.Class`, `ns:component`), not
  just `ns__`.
- **Inside the package, SOQL and field names need no prefix.** Map keys are different:
  `Schema.getGlobalDescribe()` returns them with the prefix (`ns__Order__c`), so a lookup by the bare
  name finds nothing. Prefer a compile-time token (`Order__c.SObjectType`).
- **`Type.forName('Name')` returns null for a customer's own class** when it runs from the installed
  package in an org with no namespace. Use `Type.forName('', 'Name')` there. A customer org with its own
  namespace needs that namespace, so store namespace and class name apart and pass them as the two arguments. Flag any plug-in or
  handler lookup that uses the one-argument form.
- **Outside the package, write the prefix.** API and CLI queries need `ns__` on custom names, so a
  query copied from a class fails in the CLI. Anonymous Apex in a customer org reaches only `global`
  members, so a support step that calls a `public` method cannot work there.
- In a namespaced scratch org `Organization.NamespacePrefix` returns null (read
  `ActiveScratchOrg.Namespace` on the Dev Hub), and locally deployed components carry the namespace in
  their own `NamespacePrefix`, so it does not mean a managed package is installed.

## Removing a class or component

Removal from 2GP source needs a Partner Support case, then deletes some types and only deprecates
most: non-global Apex classes and triggers are hard-deleted from customer orgs, while LWCs, fields,
objects, flows and pages stay there marked deprecated. Flag the name of a deprecated component that
comes back in a later version (the upgrade fails where the old copy remains; a hard-deleted class name
is safe to reuse), and a customer-visible component removed without an earlier version that relabelled
it "(Deprecated)".

## Code that runs in the customer's org

- **Tests must survive an org you did not build.** An install or upgrade can fail on a packaged test.
  Flag a test that reads existing records, or that inserts a standard object without allowing for a
  customer's validation rule, required field or trigger.
- **Picklist values are the customer's to change.** They can rename, add or delete values on a
  packaged field. Flag an `if`/`switch` on a value with no fallback branch.
- **Install scripts** (`InstallHandler`): flag a call into a class that runs `with sharing` or
  `inherited sharing`, which can stop the package installing. From API 67.0 a class with no keyword
  defaults to `with sharing` and its queries and DML to user mode, so ask for both to be stated
  (whether the defaults alone stop an install is untested). The fix is a small class that only the
  script calls, declared `without sharing`; flag a shared service whose sharing was changed for the
  script. Also flag a synchronous callout, use of the session ID, a scheduled job with
  no check for an existing one (the script runs on every upgrade), and an uncaught exception, which
  aborts the install.
- **Limits are only partly your own.** A package that passed security review gets its own SOQL, DML
  and most other per-transaction limits. **Heap, CPU time and transaction time are shared** with the
  customer's own code and every other package. Without that review nothing is separate.
- **A licence is not checked for you.** LWC does not enforce package licences, so an expired trial
  still runs. Where the feature is licensed, the Apex behind it checks
  `UserInfo.isCurrentUserLicensed('ns')`.
- **An unguarded `without sharing` or system-mode method is a hole in every customer org.** Anyone
  with access to the class can call an `@AuraEnabled` method directly, so a check that lives only in
  the component is not a guard. Put the check in the class, and hold an invocable to the same rule
  rather than trusting the flow that calls it.
