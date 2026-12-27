---
name: "speckit-docbiz"
description: "Use when a built feature is about to close and its business documents must be written, or when spec.md §20 (business-documentation impact) is missing or needs a manual re-assessment."
argument-hint: "Optional notes or extra context for the business doc"
compatibility: "Requires .specify/feature.json and a completed spec.md"
metadata:
  author: "flex-workstation"
  source: "local"
user-invocable: true
disable-model-invocation: true
---

## User Input

```text
$ARGUMENTS
```

Consider this input before proceeding (if not empty).

## Shared Protocol

Right after setup, tell the user in one line which feature is active and how it was chosen (`RESOLUTION_SOURCE`). Print `ACTIVE_FEATURE_DIRECTORY: <FEATURE_DIR>` as the first line of the Completion Report.

## Outline

### 1. Locate the current feature spec

Run `node scripts/speckit-cli.js check-prereqs --paths-only --json` (adding `--feature "<feature-ref>"` if the user named a feature ID/directory in `$ARGUMENTS`) to resolve `FEATURE_DIR`. Load `<FEATURE_DIR>/spec.md`; if it does not exist, stop with: "spec.md not found in {FEATURE_DIR}. Run /speckit-specify first."

### 1b. Pick the phase

- **Assess** (only when §20 is missing or pending, or the user asks; `/speckit-specify` and `/speckit-clarify` normally fill it): run steps 2, 3 and 6 only. Edit no document under `docs/`. Record `CẦN CẬP NHẬT` or `KHÔNG CẦN CẬP NHẬT` in §20, naming the target documents.
- **Apply** (after the code exists): when §20 reads `CẦN CẬP NHẬT` and every task without `[OPS]` in `tasks.md` is checked, or the user asks to write the document now. Run steps 2–6 against what was actually built, then record `CÓ CẬP NHẬT`.

State the chosen phase in the report. Documents describe behavior that exists, which is why writing waits for the code.

### 2. Assess documentation impact

Mandatory even when no document will change. Classify the feature with
`.agents/skills/speckit-docbiz/references/impact-criteria.md`.

### 3. Find the right document before creating anything

Scan existing Markdown under `docs/business/` first, including
`business-docs-index.md`. Then scan other stakeholder-facing files under `docs/`
when the business subject is documented there. Match candidates in this order:

1. Explicit links to `FEATURE_DIR` or its feature number.
2. The same business domain, actor chain, entity, or end-to-end flow.
3. A cross-cutting document whose stated scope includes the changed rule or flow.

Do not select a document merely because it shares a generic word. Record the
evidence for every selected candidate.

- If the impact is **not material**, set `MODE = no-change`; do not create or edit a
  business document.
- If one or more suitable documents exist, set `MODE = update` and keep their
  existing filenames. Multiple documents may be updated when the change genuinely
  affects each of them.
- Create `docs/business/<NN>-<slug>.md` only when the impact is material and no
  suitable document exists. Derive `<NN>` from the highest existing two-digit
  business-document prefix, not from the number of Markdown files.

### 4. Extract only the business content needed for the change

Read `spec.md` and extract only the business-relevant elements below. Skip
implementation details and acceptance-criteria mechanics.

| Spec section | What to extract |
|---|---|
| Header + Section 1 (Bối cảnh & vấn đề) | Feature name, MVP number (from dir prefix), business problem being solved, brief purpose |
| Section 2 (Mục tiêu) | Business objectives (MT-*) — rewrite as business outcomes in plain language |
| Section 3 (Phạm vi MVP) | What is in scope for this MVP (MVP-* items) |
| Section 4 (Người dùng) | Actors: roles, real-world responsibilities, FlexSim mapping |
| Section 5 (Kịch bản) | Derive the end-to-end business flow narrative from user stories (US-*); omit AC-* details |
| Section 8 (Quy tắc nghiệp vụ) | Business rules (BR-*); rephrase for non-technical audience; keep the WHY |
| Section 9 (Thực thể dữ liệu) | Key business entities and their business meaning; strip technical field details |
| Section 15 (Ngoài phạm vi) | Out-of-scope items; group by theme |
| Section 17 (Phụ thuộc) | Related documents for the reference section |

### 5. Update conservatively or create a narrowly scoped document

Apply phase only.

Write entirely in Vietnamese for BA and non-technical stakeholders.

For `MODE = update`, edit only the sections affected by the assessed change. Preserve
unrelated content, existing structure, history, links, and filename. Do not replace
the whole document with a fresh feature narrative, duplicate an existing flow, or
invent a new document just to match the current feature number. Add or adjust the
spec trace link where appropriate.

For `MODE = create`, write one business narrative with the structure and writing
rules in `.agents/skills/speckit-docbiz/references/business-doc-template.md`.

### 6. Record the gate decision and update the index when needed

Update `spec.md` section `## 20. Đánh giá tác động tài liệu nghiệp vụ` with:

- assessment status: `CẦN CẬP NHẬT` (assess phase, material impact), `CÓ CẬP NHẬT` (apply phase, documents written) or `KHÔNG CẦN CẬP NHẬT`;
- concise evidence from the spec;
- every document changed (assess phase: documents to change), or `Không áp dụng` for `MODE = no-change`.

If that section is absent in an older spec, add it after section 19 without
reordering unrelated content.

In the apply phase with `MODE = create`, also update `docs/business/business-docs-index.md` in its
appropriate existing category. Do not add an index row for a no-change assessment.

### 7. Completion Report

Use `core/speckit/completion-report.md`.

Lead with the changed business behavior and what readers of the documentation need to know:
- Documentation impact: material / not material, with the reason
- Mode: no change / updated / created
- `DOC_FILES` — paths changed, if any
- Sections updated and documents considered
- Next step if applicable (assess: `/speckit-plan`; apply: `/speckit-converge` to close)

**HARD STOP**: This command is complete. Do NOT auto-invoke `/speckit-plan` or any other command. Report completion and wait for the user to explicitly invoke the next step.
