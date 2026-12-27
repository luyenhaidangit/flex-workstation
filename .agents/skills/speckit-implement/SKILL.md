---
name: "speckit-implement"
description: "Execute the implementation plan by processing and executing all tasks defined in tasks.md"
argument-hint: "Optional implementation guidance or task filter"
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/implement.md"
user-invocable: true
disable-model-invocation: true
---

## User Input

```text
$ARGUMENTS
```

Consider this input before proceeding (if not empty).

## Shared Protocol

- Right after setup, tell the user in one line which feature is active and how it was chosen (`RESOLUTION_SOURCE`). Print `ACTIVE_FEATURE_DIRECTORY: <relative feature directory>` as the first line of the Completion Report, using the setup result's `ACTIVE_FEATURE_DIRECTORY` value.
- Setup returns `HOOKS`. Skip empty lists silently; otherwise follow `core/speckit/extension-hooks.md`: `HOOKS.before` after Step 1, `HOOKS.after` before the Completion Report.

## Outline

1. Run `node scripts/speckit-cli.js check-prereqs --stage implement --require-tasks --include-tasks --json` (adding `--feature "<feature-ref>"` if the user named a feature) from repo root and parse `FEATURE_DIR`, `AVAILABLE_DOCS`, `CHECKLISTS`, `TASKS_MISSING` and `HOOKS`. If it exits non-zero, stop before editing anything, show its errors and name the command that fixes them. Show every entry of `WARNINGS`. If one says `plan.md` changed after tasks were generated, stop and recommend `/speckit-tasks`; continue only when the user confirms the tasks still hold.

1a. **Generate missing tasks (Compact only)**: if `TASKS_MISSING` is `true`, run `node scripts/speckit-cli.js setup-tasks --feature "<FEATURE_DIR>" --json`, then follow steps 2–5 of `.agents/skills/speckit-tasks/SKILL.md`, including its plan-readiness stop, size limit and `validate --stage tasks --stamp`. Stop on validation errors. Report the task count and IDs, then rerun step 1 and continue without a separate user command.

2. **Checklists**: show `Checklist | Total | Completed | Incomplete | Status` from `CHECKLISTS`. Checked items count as complete, including `Status: Không áp dụng` and `Status: Fail (ngoại lệ đã phê duyệt)`; unchecked items and `[Status: Chưa kiểm]` do not.
   - Any `FAIL`: **STOP** and ask in Vietnamese: `"Một số checklist chưa hoàn tất (còn mục chưa tick hoặc Chưa kiểm). Bạn có muốn tiếp tục triển khai không? (có/không)"`. Continue only on an explicit `"có"` / `"yes"` / `"tiếp tục"`.
   - All pass: continue automatically.

3. **Load context**: read `tasks.md` and `plan.md` (required), then those that exist: `data-model.md`, `contracts/`, `research.md`, `quickstart.md`, `.specify/memory/constitution.md` and `repos.md`. Edit code only in `Edit` repos; re-run `flex-repo-scope` (updating `repos.md`) if a task needs a repo not listed.

3a. **Route specialist skills**: use `flex-using-agent-skills` once with the concrete file paths and artifact types in the plan and tasks. Keep `speckit-implement` as the lifecycle skill and do not route it again; select only additional specialist skills, read them and apply them before editing source. Re-route only when a later task introduces an uncovered artifact domain; record when no specialist skill applies.

3b. **Sync spec status**: if `**Trạng thái**` in the `spec.md` header reads `Bản nháp`, `Chờ vận hành` or `Hoàn thành` while `tasks.md` still has an open task without `[OPS]` that is not waiting for an `[OPS]` task (see `WARNINGS`), set it to `Đang triển khai`. Change only that value.

4. **Ignore files**: create or verify ignore files only when a Setup task names them, and only for the files and technologies it names.

5. **Execute the tasks**:
   - Complete each phase and verify it before the next. Follow the dependencies: tasks touching the same file run sequentially; `[P]` tasks may run together.
   - Run test tasks before the implementation they cover.
   - Mark each finished task `[X]` in `tasks.md` right away and report progress.
   - If a sequential task fails, halt and report the error with context and the next step. If a `[P]` task fails, continue with the others and report it.
   - **Filter**: if the user names a story, phase or task IDs (`US1`, `Phase 3`, `T010-T020`), execute only those plus their unfinished prerequisites, then report what remains. With more than ~40 open tasks and no filter, recommend one user story at a time before starting.
   - **Operational tasks (`[OPS]`)**: finish every non-`[OPS]` task that is not waiting for one first. Run an `[OPS]` task only when the user has authorized that action in this session; otherwise leave it `[ ]`. When done, mark it `[X]` and append `[Bằng chứng: <kết quả>, <YYYY-MM-DD>]` on the same line, without secrets.
   - **Waivers**: only on the user's explicit decision, using `[Miễn: <lý do>, <người duyệt>, <YYYY-MM-DD>]`.

6. **Validate completion**:
   - Check the result against the spec and the plan. If you had to edit `plan.md` and the tasks still match it, rerun `validate --stage tasks --stamp`.
   - Run the `Validation Commands` of `tasks.md` and report each result. Leave commands that need a server or credential to their `[OPS]` task.
   - Check the changed files against the `Verification` checklist of every selected specialist skill. Fix violations now, within task scope, and rerun the affected commands; do not leave them for `/speckit-converge`. Record any approved exception in the relevant artifact.
   - If only `[OPS]` tasks, or code tasks waiting for them, remain, set `**Trạng thái**` to `Chờ vận hành` and end the report with one list of the `[OPS]` tasks (command, where to run it, expected evidence), ordered by `node scripts/speckit-cli.js status --ops --feature "<FEATURE_DIR>"`. Otherwise keep `Đang triển khai`. Only `/speckit-converge` sets `Hoàn thành` and `Ngày reconcile cuối`.

If `tasks.md` is missing or fails prerequisite validation, suggest `speckit-tasks` when a task-list update resolves the error.

## Completion Report

Use `core/speckit/completion-report.md`.

Describe the user-visible behavior delivered, tasks completed vs remaining, validation results and blockers.

Suggest the action that resolves the current blocker first. If runnable code tasks remain after a filtered run, suggest `/speckit-implement` for the next task group. If only `[OPS]` or tasks waiting on them remain, give the next manual action and expected evidence. Once implementation and operational prerequisites are complete, suggest `/speckit-docbiz` when §20 reads `CẦN CẬP NHẬT`, and `/speckit-converge` or `/speckit-converge fix` otherwise.

**HARD STOP**: This command is complete. Do NOT auto-invoke `/speckit-docbiz`, `/speckit-converge` or any other command. Report completion and wait for the user to explicitly invoke the next step.
