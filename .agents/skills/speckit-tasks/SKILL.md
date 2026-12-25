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

## Active Feature Reporting

In the Completion Report, print `ACTIVE_FEATURE_DIRECTORY: <resolved FEATURE_DIR>` as the first line before any other result.

Right after the setup command, tell the user in one line which feature is active and how it was chosen (`RESOLUTION_SOURCE`).

You **MUST** consider the user input before proceeding (if not empty).

## Extension Hooks Protocol

The setup command below returns `HOOKS`. Empty lists (the normal case) are skipped silently. Otherwise read `core/speckit/extension-hooks.md` and dispatch `HOOKS.before` (after Step 1 setup) and `HOOKS.after` (before the Completion Report).

## Outline

1. **Setup**: Run `node scripts/speckit-cli.js setup-tasks --json` (adding `--feature "<feature-ref>"` if the user named a feature ID/directory in `$ARGUMENTS`) from repo root and parse `FEATURE_DIR`, `TASKS_TEMPLATE`, `AVAILABLE_DOCS`, `EXISTING_TASKS`, and `PLAN_READINESS`. If the command exits non-zero, stop, show its errors and name the command that fixes them. Show every entry of `WARNINGS` to the user before generating tasks.

2. **Load design documents & rules**:
   - Read `.agents/skills/speckit-tasks/references/task-generation-rules.md` for atomic task sizing, Foundational scope boundaries, `[P]` file-conflict handling, Data/Migration safety, Contract rules, and multi-clause requirement coverage.
   - Read from `FEATURE_DIR`:
     - **Required**: `plan.md` (tech stack, libraries, structure, inline design if `Compact` mode), `spec.md` (user stories with priorities)
     - **Optional** (present in `AVAILABLE_DOCS`): `data-model.md`, `contracts/`, `research.md`, `quickstart.md`, `repos.md`
     - **IF EXISTS**: Load `.specify/memory/constitution.md` for project principles and governance constraints
     - Read `plan.md` section `Tác động tài liệu nghiệp vụ` and `spec.md` §20. Do not infer a documentation task from the feature name or an example task.

3. **Check plan readiness checklist** (using `PLAN_READINESS` returned by `setup-tasks`):
   - **If `PLAN_READINESS.incomplete > 0`**:
     - List `PLAN_READINESS.incompleteItems`
     - **STOP** and ask: "Plan chưa đủ sẵn sàng cho `/speckit-tasks` (còn N item chưa tick). Bạn muốn tiếp tục sinh tasks hay quay lại `/speckit-plan`? (tiếp tục/quay lại)"
     - Wait for user response before continuing; halt if user chooses to go back.
   - **If `PLAN_READINESS.incomplete == 0`**: proceed to step 4 automatically.

3a. **Update mode**: If `EXISTING_TASKS` is not null, `tasks.md` already holds progress. Do not regenerate it: read it and apply "Updating an existing tasks.md" in `task-generation-rules.md`, changing only what the current plan and spec require. Steps 4 and 5 then apply to the added or changed tasks only. Regenerate from scratch only when the user explicitly asks, after telling them how many done tasks (`EXISTING_TASKS.done`) lose their record.

4. **Execute task generation workflow**:
   - Load plan.md and extract tech stack, libraries, project structure
   - Load spec.md and extract user stories with their priorities (P1, P2, P3, etc.)
   - If data-model.md exists: Extract entities and map to user stories
   - If contracts/ exists: Map interface contracts to user stories
   - If research.md exists: Extract decisions for setup tasks
   - Generate tasks organized by user story (see Task Generation Rules below)
   - Generate dependency graph showing user story completion order
   - Create parallel execution examples per user story
   - Validate task completeness (each user story has all needed tasks, independently testable)

5. **Generate tasks.md**: Read the tasks template from TASKS_TEMPLATE (from the JSON output above) and use it as structure. If TASKS_TEMPLATE is empty, fall back to `.specify/templates/tasks-template.md`. Fill with:
   - Correct feature name from plan.md
   - Phase 1: Setup tasks (project initialization)
   - Phase 2: Foundational tasks (blocking prerequisites for all user stories)
   - Phase 3+: One phase per user story (in priority order from spec.md); final `Vận hành` phase for `[OPS]` tasks
   - Each phase includes: story goal, independent test criteria, test tasks required by risks and test strategy in `plan.md`, implementation tasks
   - Never add a task for business documents: `/speckit-docbiz` updates them at closeout.
   - Tag `[OPS]` every task that needs a real server, a credential, a push/deploy, or the user's permission or manual action, and put those tasks in the final `Vận hành` phase. Code tasks must not depend on an `[OPS]` task: put an edit that needs its result (e.g. an image tag) inside that `[OPS]` task. If a dependency is unavoidable, write `(phụ thuộc T###)` so the CLI can report it.
   - Cover every `MVP`/`FR`/`BR`/`SEC`/`NFR`/`SC` ID in `spec.md`. List IDs intentionally left out of this delivery, with the reason, in section `Yêu cầu hoãn`.
   - If the list exceeds ~40 tasks, say so and propose splitting the feature (per user story) before the user runs `/speckit-implement`.
   - Final Phase: Polish & cross-cutting concerns
   - All tasks must follow the strict checklist format (see Task Generation Rules below)
   - Clear file paths for each task
   - Dependencies section showing story completion order and parallel opportunities
   - Run `node scripts/speckit-cli.js validate --feature "<FEATURE_DIR>" --stage tasks --stamp` (`--stamp` records the plan fingerprint, so later commands warn when `plan.md` changes) to verify zero leftover template tokens, real `Validation Commands`, unique sequential `T###` IDs, and zero `[P]` same-file conflicts before reporting completion.

## Completion Report

Output path to generated tasks.md and summary:
- Total task count; in update mode, also the IDs added, changed and removed, and the done count before and after
- Task count per user story
- Parallel opportunities identified
- Independent test criteria for each story
- Suggested MVP scope (typically just User Story 1)
- Format validation: Confirm ALL tasks follow the checklist format (checkbox, ID, labels, file paths)
- Suggested next step: `/speckit-implement` to begin executing tasks. If GitHub Issues are used, run `/speckit-taskstoissues` first. If a cross-artifact quality gate is needed, run `/speckit-analyze` first.

**HARD STOP**: This command is complete. Do NOT auto-invoke `/speckit-analyze`, `/speckit-implement`, or any other command. Report completion and wait for the user to explicitly invoke the next step.

## Checklist Format Quick Reference

Every task MUST strictly follow: `- [ ] T### [P?] [US#?] [OPS?] Description with backticked \`file/path\`` (sequential `T001+`; `[P]` only when touching distinct files with no dependency on incomplete tasks in the same phase; `[US#]` required only in User Story phases).
All detailed sizing, Foundational boundary, `[P]` conflict, Test Gate, migration, contract, and multi-clause FR rules live in `.agents/skills/speckit-tasks/references/task-generation-rules.md` — follow that file as the single source of truth.

## Done When

- [ ] tasks.md generated with all phases, task IDs, and file paths
- [ ] Test tasks or documented manual/command validation cover every risk identified in `plan.md`
- [ ] Completion reported to user with task count, story breakdown, and MVP scope
