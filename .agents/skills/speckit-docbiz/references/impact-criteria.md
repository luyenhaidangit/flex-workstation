# Documentation Impact Criteria

Shared by `speckit-specify`, `speckit-clarify` and `speckit-docbiz` when filling `spec.md` §20.

Compare the feature's business scope with the existing documentation and classify the result:

- **Material — update required** (`CẦN CẬP NHẬT`): the spec adds or changes an end-to-end business
  flow, actor responsibility or hand-off, business rule, business entity/lifecycle,
  business scope, or a stakeholder-facing compliance obligation.
- **Not material — no update required** (`KHÔNG CẦN CẬP NHẬT`): the change is implementation-only,
  refactoring, test/observability/performance work, or does not alter the business
  meaning already documented.

Do not treat a new feature number, a new API, or a technical design decision alone
as evidence of material documentation impact. State the concrete spec sections and
business facts that support the decision.
