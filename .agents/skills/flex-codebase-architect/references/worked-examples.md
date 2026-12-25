# Worked Examples

Illustrations of the decision framework in `SKILL.md`.

**Example 1 — Resisting a god service.** *(Change mode)*
Request: "Add a method to `OrderService` to email the customer a receipt."
Wrong: add `sendReceiptEmail()` to a 900-line `OrderService` that already does
pricing, inventory, and fulfillment.
Right: orders shouldn't own email transport. Create/locate a `Notifications`
boundary, have `OrderService` depend on a `ReceiptNotifier` interface, and place
the email logic there. Decision log notes: "Email is a separate concern;
coupling kept via an interface so the channel (email/SMS) can change."

**Example 2 — Resisting premature abstraction.** *(Change mode)*
Request: "We need to import CSV users. We'll probably add XLSX and JSON later."
Wrong: build a generic `ImporterFactory` + `ImportStrategy` interface now.
Right: write a direct `importUsersFromCsv()`. Note in "Not abstracting yet":
"Single format today; introduce a strategy interface when the 2nd real format
lands." The abstraction arrives with evidence, not on speculation.

**Example 3 — Resisting hardcoding + wrong placement.** *(Change mode)*
Request: "Cache the dashboard for 5 minutes."
Wrong: `setTimeout(refresh, 300000)` inline in a React component.
Right: `CACHE_TTL` as a named, config-driven constant; caching concern handled
in the data layer, not the view. View just renders. Decision log notes the TTL
source and why the view stays presentation-only.

**Example 4 — A new third-party client.** *(Bootstrap mode)*
Request: "Build a client for the provider's API — we need messaging now,
analytics later."
Wrong: one `ProviderClient` class holding every endpoint, credentials read from
config inside it, every failure wrapped in one generic exception, and wrapper
methods written for endpoints nobody calls yet.
Right: split contracts from implementation; one interface per provider domain
with a façade over them; credentials behind a token-provider seam because their
lifecycle differs from config's; a typed error that classifies retryable vs
auth-expired vs fatal *before* the first call site exists; wrap only messaging,
list analytics under Debt. When the second domain arrives, the shared transport
comes out then — the standing plumbing exception — rather than being pasted a
third time. See `integration-clients.md`.
