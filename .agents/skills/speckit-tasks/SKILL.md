---
name: "speckit-tasks"
description: "Generate an actionable, dependency-ordered tasks.md for the feature based on available design artifacts."
argument-hint: "Optional task generation constraints"
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/tasks.md"
user-invocable: true
disable-model-invocation: true
---

## User Input

```text
$ARGUMENTS
```

Consider this input before proceeding (if not empty).

## Shared Protocol

- Right after setup, tell the user in one line which feature is active and how it was chosen (`RESOLUTION_SOURCE`). Print `ACTIVE_FEATURE_DIRECTORY: <FEATURE_DIR>` as the first line of the Completion Report.
- Setup returns `HOOKS`. Skip empty lists silently; otherwise follow `core/speckit/extension-hooks.md`: `HOOKS.before` after Step 1, `HOOKS.after` before the Completion Report.

## Outline

1. **Setup**: run `node scripts/speckit-cli.js setup-tasks --json` (adding `--feature "<feature-ref>"` if the user named a feature) from repo root and parse `FEATURE_DIR`, `TASKS_TEMPLATE`, `AVAILABLE_DOCS`, `EXISTING_TASKS`, `PLAN_READINESS` and `HOOKS`. If it exits non-zero, stop, show its errors and name the command that fixes them. Show every entry of `WARNINGS` before generating tasks.

2. **Load documents & rules**:
   - `.agents/skills/speckit-tasks/references/task-generation-rules.md`: the single source of truth for task size, Foundational scope, `[P]` conflicts, tests, migrations, contracts, `[OPS]`, waivers and requirement coverage.
   - `plan.md` and `spec.md` (required), then whatever `AVAILABLE_DOCS` lists and `.specify/memory/constitution.md` if present.
   - Never add a task for business documents, whatever the plan or §20 says: `/speckit-docbiz` updates them at closeout.

3. **Check plan readiness**: if `PLAN_READINESS.incomplete > 0`, list `PLAN_READINESS.incompleteItems`, **STOP** and ask: "Plan chưa đủ sẵn sàng cho `/speckit-tasks` (còn N item chưa tick). Bạn muốn tiếp tục sinh tasks hay quay lại `/speckit-plan`? (tiếp tục/quay lại)". Otherwise continue automatically.

3a. **Update mode**: if `EXISTING_TASKS` is not null, `tasks.md` already holds progress. Do not regenerate it: read it and apply "Updating an Existing `tasks.md`" in the rules file, changing only what the current plan and spec require; steps 4 and 5 then apply only to added or changed tasks. Regenerate from scratch only when the user explicitly asks, after telling them how many done tasks (`EXISTING_TASKS.done`) lose their record.

4. **Generate `tasks.md`** from `TASKS_TEMPLATE` (fallback: `.specify/templates/tasks-template.md`):
   - Phases in order: Setup, Foundational (blocks all stories), one per user story by priority, Polish, and a final `Vận hành` phase for `[OPS]` tasks. Omit phases with no task.
   - Each story phase has its goal, independent test criteria, the test tasks required by the risks in `plan.md`, and implementation tasks. Map entities, contracts and research decisions to the story that needs them.
   - Format: `- [ ] T### [P?] [US#?] [OPS?] Description with backticked file path or command`. IDs are sequential; `[US#]` is required in story phases and only there.
   - Code tasks must not depend on an `[OPS]` task: put an edit that needs its result (e.g. an image tag) inside that `[OPS]` task. If a dependency is unavoidable, write `(phụ thuộc T###)` so the CLI can report it.
   - Cover every `MVP`/`FR`/`BR`/`SEC`/`NFR`/`SC` ID in `spec.md`; list IDs left out of this delivery, with the reason, in `Yêu cầu hoãn`.
   - Fill `Validation Commands` with the real commands, or `Không áp dụng — <lý do>`.
   - Show story completion order and parallel opportunities when the template has a section for them.
   - Over ~40 tasks: say so and propose splitting the feature by user story before `/speckit-implement`.

5. **Validate**: run `node scripts/speckit-cli.js validate --feature "<FEATURE_DIR>" --stage tasks --stamp` (`--stamp` records the plan fingerprint, so later commands warn when `plan.md` changes) and fix every error and `[P]` conflict before reporting. If it warns that a Compact `tasks.md` is over its limit, shorten it and rerun. If necessary content keeps it over, never drop a requirement: add `<!-- Vượt ngưỡng: <lý do> -->` to the file and give the reason in the report with a proposal (switch to `Full`, split the feature, or keep).

## Completion Report

Use `core/speckit/completion-report.md`.

- Lead with the first deliverable and its dependencies. Include the `tasks.md` link, total and per-story counts, and in update mode the IDs added, changed and removed and the done count before and after.
- Parallel opportunities, independent test criteria per story, and suggested MVP scope (typically User Story 1).
- Validation result, and how the tasks cover every risk identified in `plan.md`.
- Next step: `/speckit-implement`. If GitHub Issues are used, `/speckit-taskstoissues` first; if a cross-artifact quality gate is needed, `/speckit-analyze` first.

**HARD STOP**: This command is complete. Do NOT auto-invoke `/speckit-analyze`, `/speckit-implement`, or any other command. Report completion and wait for the user to explicitly invoke the next step.
