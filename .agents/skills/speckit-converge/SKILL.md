---
name: "speckit-converge"
description: "Assess the current codebase against the feature's spec, plan, and tasks, then append any remaining unbuilt work as new tasks to tasks.md so implement can complete it."
argument-hint: "Optional: fix (repair small gaps in this run)"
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

Consider this input before proceeding. A standalone `fix` argument turns on fix mode (Step 8) for this run only; `fix` inside a feature name, or in a sentence that declines it, does not.

## Shared Protocol

- Right after setup, tell the user in one line which feature is active and how it was chosen (`RESOLUTION_SOURCE`). Print `ACTIVE_FEATURE_DIRECTORY: <FEATURE_DIR>` as the first line of the Completion Report.
- Setup returns `HOOKS`. Skip empty lists silently; otherwise follow `core/speckit/extension-hooks.md`: `HOOKS.before` after Step 1, `HOOKS.after` after reporting the outcome.

## Goal

Compare the code as it is now with `spec.md`, `plan.md` and `tasks.md`, the **sole source of intent** (the constitution governs them), and append every piece of unmet work to `tasks.md` as a traceable task. Run it only after `/speckit-implement` has run on the current, complete `tasks.md`. It is **not** a diff tool: no git, branch or history comparison.

## Outcomes and Write Limits

- **`tasks_appended`** (gaps or specialist violations remain): the only write is a new `## Phase N: Convergence` section at the end of `tasks.md`. Never modify `spec.md` or `plan.md`; never rewrite, renumber, reorder or delete an existing task, including earlier Convergence phases; never touch application code, except in fix mode.
- **`blocked`** (no gap, but open `[OPS]` tasks, code tasks waiting for them, or §20 still `CẦN CẬP NHẬT`): write nothing except the converge-state marker and report what the user must do.
- **`converged`** (no gap and specialist review clean): leave `tasks.md` **byte-for-byte unchanged** apart from tasks done in fix mode, reconcile `spec.md` and close the feature.

The constitution (`.specify/memory/constitution.md`) is **non-negotiable**: violating a MUST principle is the highest severity and always produces a task. If it is an unfilled template, skip these checks.

## Execution Steps

### 1. Initialize

Run `node scripts/speckit-cli.js check-prereqs --stage converge --require-tasks --include-tasks --json` (adding `--feature "<feature-ref>"` if the user named a feature) once from repo root. If it exits non-zero, a file is missing or `plan.md`/`tasks.md` is invalid: STOP before assessing anything, show every error and the command that fixes it, and produce no partial output. Show every entry of `WARNINGS`. Load the constitution if present.

When `/speckit-implement` ran earlier in the same conversation, prefer delegating the inspection in Step 4 to a fresh read-only subagent (Claude Code: `general-purpose`; Antigravity: `research`; tell it to edit nothing) to avoid self-grading bias. Without subagents, say the pass is a self-review.

**Skip re-assessment when nothing changed**: run `node scripts/speckit-cli.js converge-state --feature "<FEATURE_DIR>" --json`. `UNCHANGED: true` means intent and code match the last pass with zero gaps and green validation: skip Steps 2–6 and the validation commands, say so, and go to the pre-close check in Step 7. `REVIEWED: true` with `UNCHANGED: false` means the gap review can be reused, then resume at validation in Step 7. Reassess if the user asks for a full review.

### 2. Load Artifacts

Read only what the assessment needs: requirement IDs, acceptance scenarios and edge cases from `spec.md`; technical decisions, constraints and named files from `plan.md`; IDs, phases and paths from `tasks.md`; MUST/SHOULD statements from the constitution.

### 3. Build the Intent Inventory

Keep it internal; do not echo raw artifacts.

- **Requirements**: one key per `MT`/`FR`/`BR`/`SEC`/`NFR`, buildable `SC`, and acceptance scenario (`US1/AC2`), plus plan decisions and constitution principles that need code. Exclude post-launch metrics. Use `MT` to check traceability, but a pure business KPI without a code task is not a finding.
- **Code scope**: the files named in `plan.md` and `tasks.md`, plus a keyword search for each requirement's concepts. Do **not** widen scope beyond what the artifacts define.

### 4. Assess and Classify

Record a finding only where there is a gap: stable ID, `source-ref`, gap type, severity, and evidence (file or area observed).

- **`missing`**: absent from the code. With little or no code yet, the whole scope is `missing`.
- **`partial`**: exists but does not fully satisfy the source.
- **`contradicts`**: conflicts with stated intent or a constitution MUST.
- **`unrequested`**: not called for by the artifacts. Append a task to justify or remove it; never delete it here.

**Specialist review (same pass)**: route the changed artifacts once via `flex-using-agent-skills` (`speckit-converge` stays lifecycle owner) and check them against each selected skill's `Verification` checklist. Record each Blocker/High violation as a `contradicts`/`partial` finding whose `source-ref` names the skill.

**IDs without a task**: record each non-`SC` ID that `WARNINGS` lists as having no task as `partial`, even when the code seems to satisfy it, because `--pre-close` rejects it. If the user decides to defer it, add it to `Yêu cầu hoãn` in `tasks.md` instead. For `SC` IDs, append a task only when buildable.

**Operational and waived tasks**: an open `[OPS]` task, or a code task waiting for one, is not a code gap; do not append a duplicate. A `[Miễn: ...]` task is accepted, not verified: list every waived ID in the report.

### 5. Assign Severity

- **CRITICAL**: violates a constitution MUST, or a `missing`/`contradicts` gap blocks baseline functionality of a P1 story.
- **HIGH**: `missing`/`partial` on a core requirement or acceptance criterion.
- **MEDIUM**: `partial` on a secondary requirement, or an `unrequested` addition with unclear justification.
- **LOW**: minor gaps, polish, low-risk `unrequested` additions.

### 6. Present Findings

Before any write, show the table `ID | Gap Type | Severity | Source | Evidence | Remaining Work`, then counts of requirements, plan decisions and constitution principles checked (or "skipped — template"), and findings by gap type and severity.

### 7. Append Tasks or Close

**With findings (`tasks_appended`)**: append one `## Phase N: Convergence` (highest phase + 1) at the end of `tasks.md`, one task per finding, constitution violations first and marked `CRITICAL`, then by severity. IDs continue from the highest existing one; never reuse one:

```markdown
- [ ] T042 <imperative description> per <source-ref> (<gap-type>)
```

`<source-ref>` is e.g. `FR-003`, `US1/AC2`, `plan: storage decision`, `Constitution II`. In fix mode continue with Step 8.

**Without findings**:

1. **Run the tests**: run the `Validation Commands` of `tasks.md` that can run here and report each result. Commands needing a server or credential belong to `[OPS]`. A failure becomes a finding (`tasks_appended`). If the remaining validation is assigned to open `[OPS]` tasks, record the clean review with `converge-state --feature "<FEATURE_DIR>" --save --review-only`, report the pending validation, and use `status --json` for the next action. On return, inspect the actual evidence for those validation tasks. Without runnable validation or evidence that the required tests passed, report `blocked`.
2. When validation passed, run `node scripts/speckit-cli.js converge-state --feature "<FEATURE_DIR>" --save`.
3. **Pre-close check, before touching `spec.md`**: run `node scripts/speckit-cli.js validate --feature "<FEATURE_DIR>" --stage converge --pre-close`. If it fails, report `blocked` with each error and what resolves it. For open `[OPS]` tasks, list the ready work from `status --ops`; for completed operations missing evidence, list IDs and request the actual result and date or an approved waiver. Use `status --json` for the action and reason, then stop without changing `**Trạng thái**`. Exception: a requirement ID without a task gets a task as in Step 4 (`tasks_appended`).
4. **Spec Reconciliation**, only when the pre-close check passes. Compare actual behavior with `spec.md`:
   - No change: `**Ngày reconcile cuối**: YYYY-MM-DD — không đổi; kiểm thử: pass`.
   - Minor adjustments within approved scope: update only the affected sections and write `— đã cập nhật; kiểm thử: pass`.
   - Business flow, role, entity or scope changed materially: set §20 `**Trạng thái**` to `CẦN ĐÁNH GIÁ LẠI`, stop as `blocked` and ask for `/speckit-docbiz`.
   - Write `kiểm thử: pass` only when the tests passed for this code. Older specs may lack the line: add it below `**Trạng thái**`.
5. Set `**Trạng thái**` to `Hoàn thành` and run `node scripts/speckit-cli.js validate --feature "<FEATURE_DIR>" --stage converge --verify-closed`. If it fails, restore the previous `**Trạng thái**` and report the errors.

### 8. Fix Mode

Only when this invocation has the standalone `fix` argument. The run qualifies when **all** hold: at most 3 findings, none CRITICAL, and no fix changes the spec, plan, data, a contract or permissions, or needs an operational action. Otherwise stop at `tasks_appended` and say which condition failed.

1. Apply the specialist skills already routed and complete exactly the tasks just appended, marking each `[X]`. Set `**Trạng thái**` to `Đang triển khai` if it differs. Never commit, push, deploy or run an `[OPS]` task.
2. Run the `Validation Commands`, then re-assess those findings and every file you edited, with a fresh read-only subagent when available (otherwise say it is a self-review).
3. Clean: continue with "Without findings" in Step 7. If that ends `blocked` with only `[OPS]` work left, set `**Trạng thái**` to `Chờ vận hành`. A gap or failing test remains: append it as a new task, keep `Đang triển khai`, stop and report. There is **no second fix round**.

## Completion Report

Use `core/speckit/completion-report.md`.

- `tasks_appended`: state the impact of the gaps, number of tasks and phase, and `/speckit-implement` as the next step.
- `blocked`: the exact next command or manual action.
- `converged`: "✅ Converged & Closed", reconciliation result, test results, specialist skills verified, waived IDs, and the `UNCOMMITTED` repos from `--verify-closed`. Say it is ready to open a PR only when none is listed.
- Fix mode: also the tasks fixed and files changed.

**HARD STOP**: This command is complete. Do NOT auto-invoke `/speckit-implement` or any other command. Report completion and wait for the user to explicitly invoke the next step.
