---
name: "speckit-converge"
description: "Assess the current codebase against the feature's spec, plan, and tasks, then append any remaining unbuilt work as new tasks to tasks.md so implement can complete it."
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/converge.md"
user-invocable: true
disable-model-invocation: true
---


## User Input

```text
$ARGUMENTS
```

## Active Feature Reporting

In the Completion Report, print `ACTIVE_FEATURE_DIRECTORY: <resolved FEATURE_DIR>` as the first line before any other result.

Right after the setup command, tell the user in one line which feature is active and how it was chosen (`RESOLUTION_SOURCE`).

You **MUST** consider the user input before proceeding (if not empty).

## Extension Hooks Protocol

The setup command below returns `HOOKS`. Empty lists (the normal case) are skipped silently. Otherwise read `core/speckit/extension-hooks.md` and dispatch `HOOKS.before` (after Step 1) and `HOOKS.after` (Step 9, after reporting convergence outcome).

## Goal

Close the gap between what a feature's specification, plan, and tasks call for and what the
codebase currently implements. Read `spec.md`, `plan.md`, and `tasks.md` as the **sole
source of intent** (with the constitution as governing constraints), assess the current
state of the code, determine which requirements, acceptance criteria, plan decisions, and
existing tasks are unmet, incomplete, or only partially satisfied, and **append each piece
of remaining work as a new, traceable task** at the bottom of `tasks.md` so that
`/speckit-implement` can complete it. This command MUST run only after
`/speckit-implement` has run on the current, complete `tasks.md`.

This is **not** a diff tool and does **not** track changes. It assesses the present state
of the code relative to the feature's artifacts — no git, no branch comparison, no history.

## Operating Constraints

**OUTCOMES (`tasks_appended`, `blocked`, `converged` closeout)**:

- **When gaps or specialist-review violations remain (`tasks_appended`)**: the command's **only** write is appending a new `## Phase N: Convergence` section to `tasks.md`. It MUST NOT:
  - modify `spec.md` or `plan.md` in any way;
  - rewrite, renumber, reorder, or delete any existing task (including tasks from a prior Convergence phase);
  - modify, create, or delete any application code — completing the appended tasks is the job of `/speckit-implement`.
- **When there are no gaps but the feature cannot close yet (`blocked`)**: open `[OPS]` tasks, code tasks waiting for them, or `spec.md` §20 still `CẦN CẬP NHẬT`. Write nothing except the converge-state marker; report what the user must do.
- **When zero gaps remain AND Final Specialist Review passes (`converged` closeout)**: leave `tasks.md` **byte-for-byte unchanged** (no empty Convergence header), perform **Spec Reconciliation** against `spec.md`, record `**Ngày reconcile cuối**` and update `**Trạng thái**: Hoàn thành` in `spec.md` header so the feature closes cleanly in one step.

**Constitution Authority**: The project constitution (`.specify/memory/constitution.md`) is
**non-negotiable**. Code that violates a MUST principle is the highest-severity finding and
produces a corresponding remediation task. If the constitution is an unfilled template,
skip constitution checks gracefully rather than failing.

## Execution Steps

### 1. Initialize Convergence Context

Run `node scripts/speckit-cli.js check-prereqs --stage converge --require-tasks --include-tasks --json` (adding `--feature "<feature-ref>"` if the user named a feature ID/directory in `$ARGUMENTS`) once from repo root and parse `FEATURE_DIR`, `FEATURE_SPEC`, `IMPL_PLAN`, `TASKS`, `AVAILABLE_DOCS`, and `HOOKS`. Dispatch `HOOKS.before` if non-empty. Load `.specify/memory/constitution.md` if present.
If `spec.md`, `plan.md`, or `tasks.md` is missing, STOP with a clear, actionable message naming the prerequisite command to run (`/speckit-specify`, `/speckit-plan`, or `/speckit-tasks`). Do not produce partial output.
When `/speckit-implement` ran earlier in the same conversation, prefer delegating the code inspection in Step 4 to a fresh read-only subagent (Claude Code: `general-purpose`; Antigravity: `research`; tell it to edit nothing) to avoid self-grading bias. Without subagents, say the pass is a self-review.

**Skip re-assessment when nothing changed**: run `node scripts/speckit-cli.js converge-state --feature "<FEATURE_DIR>" --json`. If `UNCHANGED` is `true`, intent and code are identical to the last pass that had zero gaps and green validation: skip Steps 2–6 and the validation commands, say so, and go to the pre-close check in Step 7. If the user asks for a full re-assessment, ignore it.

### 2. Load Artifacts (Progressive Disclosure)

Load only the minimal necessary context from each artifact:

**From spec.md:**

- Objectives (MT-###)
- Functional Requirements (FR-###)
- Business Rules (BR-###)
- Security Requirements (SEC-###)
- Non-Functional Requirements (NFR-###)
- Success Criteria (SC-###) — include only items requiring buildable work; exclude
  post-launch outcome metrics and business KPIs
- User Stories and their Acceptance Scenarios
- Edge Cases (if present)

**From plan.md:**

- Architecture/stack choices and technical decisions
- Data Model references
- Phases and named touch-points (files/components the plan says will be created or edited)
- Technical constraints

**From tasks.md:**

- Task IDs (to compute the next ID and next phase number)
- Descriptions, phase grouping, and referenced file paths

**From constitution (if not an unfilled template):**

- Principle names and MUST/SHOULD normative statements

### 3. Build the Intent Inventory

Create an internal model (do not echo raw artifacts):

- **Requirements inventory**: one stable key per MT-### / FR-### / BR-### / SEC-### /
  NFR-### / buildable SC-### / user-story acceptance scenario (e.g. `US1/AC2`), plus
  the plan decisions and constitution principles that impose buildable obligations. Include
  MT-### to check traceability to FR-/SC-/validation, but do not create a finding solely
  because a pure business KPI has no direct code task.
- **Code-scope map**: from the file paths named in `plan.md` and `tasks.md`, plus a keyword
  search for the concepts each requirement describes, derive the set of source files and
  components in scope for assessment. Bound the assessment to these — do **not** infer
  scope beyond what the artifacts define.

### 4. Assess the Codebase and Classify Findings

For each item in the intent inventory, inspect the current code in scope and produce a
`Finding` only where there is a gap. Classify every finding by **gap type**:

- **`missing`**: the required work is absent from the code entirely.
- **`partial`**: the work exists but does not yet fully satisfy the requirement /
  acceptance criterion / plan decision.
- **`contradicts`**: the code does something that conflicts with stated intent or a
  constitution MUST principle.
- **`unrequested`**: the code contains work not called for by the spec, plan, or tasks
  (surfaced for awareness — converge does **not** delete code, it only appends a task to
  review/justify or remove it).

Each `Finding` records: a stable id, the `source-ref` it traces to, the `gap-type`, a
severity, and a short human-readable description with the evidence (the file/area observed).

**Edge cases:**

- **Little or no code yet**: treat the entire specified scope as `missing` remaining work
  rather than failing.
- **Nothing remains**: produce zero findings and follow the converged branch in Step 7.

**Specialist review (same pass)**: Route the changed source artifacts once via `flex-using-agent-skills` (keeping `speckit-converge` as lifecycle owner), then check them against the `Verification` checklist of each selected specialist skill (e.g. `flex-dotnet-engineering`, `flex-database-engineering`, `flex-frontend-engineering`, `flex-naming-convention`, `flex-codebase-architect`). Record each Blocker/High violation as a `contradicts` / `partial` finding whose `source-ref` names the skill, so gaps and review findings reach `tasks.md` together.

**IDs without a task**: Record each non-`SC` ID that `WARNINGS` lists as having no task as a `partial` finding, even when the code seems to satisfy it, because `--pre-close` rejects it: the appended task implements or verifies that ID. If the user decides to defer it instead, add it to `Yêu cầu hoãn` in `tasks.md`. Uncovered `SC` IDs are warnings; append a task only for buildable ones.

**Operational and waived tasks**: An open `[OPS]` task, or a code task that `WARNINGS` lists as waiting for one, is not a code gap; do not append a duplicate for it. A task marked `[Miễn: ...]` is accepted, not verified: list every waived ID in the report.

### 5. Assign Severity

- **CRITICAL**: violates a constitution MUST principle, or a `missing`/`contradicts` gap
  that blocks baseline functionality of a P1 user story.
- **HIGH**: a `missing` or `partial` gap on a core functional requirement or acceptance
  criterion.
- **MEDIUM**: a `partial` gap on a secondary requirement, or an `unrequested` addition with
  unclear justification.
- **LOW**: minor partial gaps, polish, or low-risk `unrequested` additions.

### 6. Present the In-Session Findings Summary

Before appending anything, output a compact, severity-graded summary (no file writes yet):

## Convergence Findings

| ID | Gap Type | Severity | Source | Evidence | Remaining Work |
|----|----------|----------|--------|----------|----------------|
| F1 | missing  | HIGH     | FR-008 | Example: no append-only guard detected in path/to/module.py when writing tasks.md | Add append-only enforcement |

**Summary metrics:**

- Objectives, requirements, business/security/non-functional rules, and acceptance criteria checked
- Plan decisions checked
- Constitution principles checked (or "skipped — template")
- Findings by gap type (missing / partial / contradicts / unrequested)
- Findings by severity

### 7. Append Convergence Tasks (or report converged)

**If there are one or more actionable findings** (`tasks_appended` outcome):

Append to the **end** of `tasks.md`, per the append contract:

1. Scan all existing task IDs; let `M` be the maximum. Determine the next phase number `N`
   (highest existing phase + 1).
2. Write a single new section header `## Phase N: Convergence`.
3. Emit one checklist item per actionable finding, ordered CRITICAL/HIGH first, assigning
   zero-padded IDs `T{M+1:03d}, T{M+2:03d}, …`:

   ```markdown
   - [ ] T042 <imperative description> per <source-ref> (<gap-type>)
   ```

`<source-ref>` traces the task to its origin: e.g. `FR-003`, `BR-004`, `SEC-002`,
`NFR-001`, `SC-002`, `US1/AC2`, `plan: storage decision`, `Constitution II`.

   `<gap-type>` is one of `missing`, `partial`, `contradicts`, `unrequested`.

   Constitution-violation tasks MUST be emitted first and described as
   `CRITICAL`.
4. Never reuse or renumber existing IDs. If a prior Convergence phase exists, add a new,
   separately-numbered one below it — do not touch the old one.

**If there are no findings** (code, spec/plan/task coverage and specialist review all clean):

1. Do **not** modify `tasks.md` — no empty phase header.
1a. **Run the tests**: run the `Validation Commands` section of `tasks.md` (plus the quickstart/plan verification commands when it has none). A command that needs a server or credential belongs to an `[OPS]` task: do not run it, name it. If any command fails, this is not converged: append it as a finding (`tasks_appended`). If none can run here, report `blocked`. Report each command with its result.
1b. When validation passed, run `node scripts/speckit-cli.js converge-state --feature "<FEATURE_DIR>" --save` so a later run on unchanged code goes straight to the close check.
2. **Pre-close check, before touching `spec.md`**: run `node scripts/speckit-cli.js validate --feature "<FEATURE_DIR>" --stage converge --pre-close`. If it fails (open tasks, incomplete checklist, business documentation still `CẦN CẬP NHẬT`), report `blocked` with each error and the command that resolves it (`[OPS]` tasks: list them; documentation: `/speckit-docbiz`; then `/speckit-converge` again). Do not change `**Trạng thái**`. Exception: when it rejects a requirement ID without a task, append that task as in Step 4 (`tasks_appended`).
3. **Spec Reconciliation & Header Closeout** (only when step 2 passes):
   - Compare actual implemented behavior against `spec.md`:
     - If minor implementation-time adjustments occurred within approved scope, update only the affected section(s) of `spec.md` and set `**Ngày reconcile cuối**: YYYY-MM-DD — đã cập nhật` (if business flow, role, entity, or scope changed materially, set `§20 **Trạng thái**` to `CẦN ĐÁNH GIÁ LẠI`, stop as `blocked` and ask for `/speckit-docbiz`).
     - If behavior matches `spec.md` without change, set `**Ngày reconcile cuối**: YYYY-MM-DD — không đổi`.
     - Append `; kiểm thử: pass` to that line (`--verify-closed` rejects a closeout without it); write it only when step 1a passed for this code.
   - Update `**Trạng thái**` to `Hoàn thành` (ensuring the `**Ngày reconcile cuối**` line exists beneath it in an older spec).
   - Run `node scripts/speckit-cli.js validate --feature "<FEATURE_DIR>" --stage converge --verify-closed`. If it fails, restore the previous `**Trạng thái**` and report the errors.
   - Report: **"✅ Converged & Closed — implementation, spec reconciliation, and specialist review all passed."** Include summary counts, specialist skills verified, and waived task IDs.

### 8. Provide Next Actions (Handoff)

- On `tasks_appended`: state how many tasks were appended under which phase, and recommend
  running `/speckit-implement` to complete them; note that a follow-up converge
  run will find fewer or no remaining items.
- On `blocked`: name the exact next command or manual action.
- On `converged`: report reconciliation status (`không đổi` / `đã cập nhật`), specialist skills verified, and confirm the feature is `Hoàn thành` and ready to open PR.

**HARD STOP**: This command is complete. Do NOT auto-invoke `/speckit-implement` or any other command. Report completion and wait for the user to explicitly invoke the next step.

### 9. Post-Execution Hooks

After reporting the convergence outcome (`converged` or `tasks_appended`), dispatch `HOOKS.after` if non-empty per the Extension Hooks Protocol above; otherwise skip silently.
