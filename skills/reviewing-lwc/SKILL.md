---
name: reviewing-lwc
description: "Use when reviewing or auditing Lightning Web Components — a review pass over existing or freshly built components, run as a discrete step at the end of a build or on demand, not chained onto every edit. Covers component architecture, LDS/Apex/GraphQL data sourcing, template directives, async/event patterns, performance, and Jest testing. Detailed rules live in references/ — read the file(s) matching the artifact's domains. If the component has an Apex controller, also load reviewing-apex. TRIGGER when: the task is to review or audit LWC, or to review a completed build before deploy. DO NOT TRIGGER as the authoring skill, and do not auto-fire after each generated file — authoring happens directly (base model; generating-b2b-lwc for Commerce storefront LWC); this skill is the quality gate afterward."
---

# Salesforce LWC Quality

Invoke when reviewing or auditing LWC components — as the end-of-build quality pass or on demand. These are the patterns that work in a developer sandbox but fail in Lightning Web Security, Experience Cloud/LWR, or at scale.

**Cross-domain:** an `@AuraEnabled` Apex controller pairs with `reviewing-apex`, a Flow screen component or embedded Flow with `reviewing-flow` — see Cross-Skill Integration below.

Authoring is done directly by the base model (or `generating-b2b-lwc` for Commerce storefronts); this skill specifies the quality bar every component must meet, no matter who or what wrote it.

**Schema truth:** flag any guessed object, field, or relationship API name (including `@salesforce/schema` imports). Verify names against local metadata (`force-app/**`) first, then the org — the org wins on divergence. Use read-only sf CLI commands (`sf sobject describe`, `sf data query`) to confirm; never rely on Developer Console snippets.

## Quick Reference (always apply)

Scan every artifact against this checklist.

| Anti-pattern | Fix |
|---|---|
| LWC: wrong data source | LDS for CRUD, Apex for complex, GraphQL for graph-shaped |
| LWC: hardcoded object/field strings | Import references from `@salesforce/schema` |
| LWC: layout / `getRecordUi` requests | `getRecord` with only the fields you need |
| LWC: same data fetched per component | Pass down via `@api` or a UI-less service component; filter/sort client-side |
| LWC: duplicated state fields | Single source of truth; derive the rest with getters |
| LWC: public `@api` Boolean initialized to `true` | Default it `false` (else `LWC1503`); invert the property name or derive the effective value with a getter |
| LWC: light DOM on sensitive data | Keep shadow DOM; light DOM only for styling/a11y-linking/analytics/SSR |
| LWC: `for:each` index key | Use a stable id (`key={item.Id}`), never the loop index |
| LWC: `lwc:if` sibling beside `for:each` items, or two keyed siblings per iteration | Stable child shape — unconditional sibling, one keyed wrapper per iteration |
| LWC: `splice(indexOf(obj), 1)` / `includes(obj)` on copied objects | Match by key with `findIndex`; guard `-1` |
| LWC: `checked={false}` to reset a ticked box | Reset `input.checked` imperatively |
| LWC: `on*` binding to an undefined method | Silent at compile, deploy and runtime — check each binding resolves |
| LWC: `if:true`/`if:false` | No longer recommended, may be removed — use `lwc:if` / `lwc:elseif` / `lwc:else` |
| LWC: mutating wire data | Shallow-copy first (`{ ...data }`); wire data is frozen |
| LWC: `JSON.parse(JSON.stringify())` copy | Shallow-copy the level you edit; never JSON round-trip |
| LWC: `querySelector` for owned elements | `lwc:ref` + `this.refs` (not in `connectedCallback` or `for:each`) |
| LWC: template query (`this.template`, `this.refs`) in constructor or `connectedCallback` | Move to `renderedCallback`; children don't exist earlier. Host access and listeners stay in `connectedCallback` |
| LWC: connectedCallback fires twice | Guard with `if (this._initialized) return` |
| LWC: renderedCallback mutation | Gate with `if (this._hasRendered) return`; avoid reactive mutations there |
| LWC: `@api`/wire read too early | `@api` is `undefined` in the constructor; wire data can arrive before or after connection — react in the wired function or a getter |
| LWC: no error boundary | `errorCallback(error, stack)` on the container; log and render fallback UI |
| LWC: no error branch | Handle both `data` and `error` on every wire / promise; the GraphQL wire and `executeMutation` return `errors`, not `error` |
| LWC: raw error in UI | Normalize via `reduceErrors`-style util; shared error component |
| LWC: custom form validation UI | `reportValidity()` / `setCustomValidity()` on base components |
| LWC: stale UI after DML | `refreshApex` (wired Apex) / `notifyRecordUpdateAvailable` (LDS) / `refresh` from the wire result (`lightning/graphql`) / RefreshView API (cross-component) |
| LWC: object arg into an untyped Apex `Object` / `Map<String,Object>` param | Match the Apex inbound type — send primitives / `Map<String,String>`; untyped `Object` params fail JSON deserialization and the arg arrives `null` |
| LWC: bare `Event` / object in `detail` | `CustomEvent` with primitive payload; copy objects; pass record Id only |
| LWC: `window.location` navigation | `NavigationMixin` from `lightning/navigation` |
| LWC: `NavigationMixin` in a `LightningModal` class | Silent no-op — navigate from a `LightningElement` child or from the launcher after `close()` |
| LWC: `blob:` / `data:` URI as iframe `src` | LWS allows `http://` / `https://` only — use a relative page URL |
| LWC: guard/teardown keyed on a value the template never reads | No re-render is scheduled — bind it, use a setter, or dispatch from each mutation site |
| LWC: own namespace in a `@salesforce/schema` module id | Compile error `LWC1504` — omit the prefix; UI API *string* field names keep it |
| LWC: error handler referencing an undefined identifier | It throws before reporting, so the failure is silent — lint it and test a failure path |
| LWC: `.catch(() => undefined)` / empty `catch {}` | Surface or log the failure; test that path once |
| LWC: `message` listener trusting `event.origin` alone | Check `event.source === iframe.contentWindow` — VF pages in a namespace share an origin |
| LWC: LMS subscription leak | `unsubscribe(this._subscription)` in `disconnectedCallback` |
| LWC: window/document listener leak | `removeEventListener` in `disconnectedCallback` |
| LWC: cross-shadow DOM access | Communicate via `@api` methods and events |
| LWC: edited bundle with `apiVersion` behind the orgs' latest | Bump to what `/services/data/` lists last on the org and Dev Hub; prove it with a validate |
| LWC: hardcoded SLDS tokens | Use SLDS 2 styling hooks (CSS custom properties) |
| LWC: bubbles+composed by default | Set only when the event must cross component namespace boundaries |
| LWC: unjustified `setTimeout`/`setInterval` | Lint-restricted; debounce/poll only, with cleanup in `disconnectedCallback` |
| LWC: heavy third-party library | Justify >30 KB min+gzip; modern JS first; ESM copy over `loadScript` |
| LWC test: asserting internal state | Black-box: assert DOM and events; never add `@api` for tests |
| LWC test: wire never emits | Append to `document.body` first; `await flushPromises()` |
| LWC test: stale state between tests | `document.body.removeChild(element)` in `afterEach` |
| LWC test: hand-rolled LDS mock | Derive from real UI API snapshot; emit through `sfdx-lwc-jest` |
| LWC test: `toEqual` on DOM nodes / `clearAllMocks` with `Once` mocks | `toBe` for identity; `mockReset()` drains queued values |
| LWC test: only 1–3 row fixtures | Add one fixture at production size |

## Detailed Rules (read the file matching the artifact)

Load a reference file when either applies:
- the artifact **contains** that domain (an `.html` template → templates-dom; `@wire`/`getRecord`/Apex imports or `.css` → architecture-data; `dispatchEvent`/LMS/imperative Apex → async-events-errors; lifecycle hooks or third-party libraries → lifecycle-performance; a `__tests__/` file → testing), or
- the Quick Reference scan **flags a suspected violation** and you need the detailed *why it fails* / *fix* to confirm and explain it.

| Artifact contains / suspicion | Read |
|---|---|
| Data sourcing (LDS / Apex / GraphQL), `@salesforce/schema`, state design, SLDS styling, accessibility, light DOM | `references/architecture-data.md` |
| `.html` templates — `for:each` keys, conditionals, wire-data copies, `lwc:ref` / `querySelector` | `references/templates-dom.md` |
| Imperative Apex, error handling, `CustomEvent` / LMS, navigation, cache refresh, `.js-meta.xml` | `references/async-events-errors.md` |
| Lifecycle hooks, `errorCallback`, timers, lazy loading, third-party libraries, large lists/datatables, lint baseline | `references/lifecycle-performance.md` |
| Jest tests (`__tests__/*.test.js`) | `references/testing.md` |
| B2B Commerce storefront LWC — Storefront APIs, checkout adapters, product/search/quick-order, storefront caching & performance | `references/commerce-b2b.md` | <!-- domain:commerce -->
| Managed package components — `isExposed`, `@api` and target permanence, removal, licence checks | `references/managed-package.md` | <!-- domain:isv -->

A component usually spans several domains — read every file that applies before delivering the review.

## Cross-Skill Integration

This skill owns the LWC side of a review. Delegate the rest:

| Need | Delegate to |
|---|---|
| Component is backed by an `@AuraEnabled` Apex controller | `reviewing-apex` — load alongside; this skill reviews the consumer, `reviewing-apex` reviews the Apex contract |
| Component targets `lightning__FlowScreen`, or launches/embeds a Flow (`lightning-flow`, `lightning/flowSupport`) | `reviewing-flow` — load alongside to review the Flow side of the integration |
| Audit the component for SLDS compliance | SLDS Linter — `npx @salesforce-ux/slds-linter lint`, or `sf code-analyzer run --rule-selector eslint:slds --workspace <path>`; SLDS docs (lightningdesignsystem.com) for blueprints and hooks |
| Static analysis (ESLint, RetireJS) over the reviewed code | Code Analyzer CLI — `sf code-analyzer run --target <files>` |
