---
name: "speckit-plan"
description: "Execute the implementation planning workflow using the plan template to generate design artifacts."
argument-hint: "Optional guidance for the planning phase"
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/plan.md"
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

1. **Setup**: run `node scripts/speckit-cli.js setup-plan --json` (adding `--feature "<feature-ref>"` if the user named a feature) from repo root and parse `FEATURE_SPEC`, `IMPL_PLAN`, `SPECS_DIR`, `REPOS_FILE`, `REPOS_EXISTS`, `SPEC_MODE`, `BRANCH` and `HOOKS`. It refuses to start when `spec.md` is missing (never plan without a spec), `§20` is pending, a `[CẦN LÀM RÕ: ...]` marker is open, or `checklists/requirements.md` has an unresolved item; a first plan must also pass `validate --stage specify`. Show every entry of `WARNINGS`. If it exits non-zero, stop, show its errors and name the command each one points to.

2. **Load context & Repo Scope**: read `FEATURE_SPEC`, `.specify/memory/constitution.md` and `IMPL_PLAN` (the template for the spec's mode, already copied if new). An existing plan keeps its current structure.
   - **Repo Scope Gate**: if `REPOS_EXISTS` is `true`, `REPOS_FILE` is the repo scope (`Edit`/`Read`/`Skip`). If it is `false` and the feature touches a child repo in `workstation.json`, or the plan needs an unlisted one, **run `flex-repo-scope` now and write/update `FEATURE_DIR/repos.md`** before filling `plan.md`.
   - Recheck Compact after recording the final scope. With more than two `Edit` repos, stop and ask the user to choose Full or split the feature via `speckit-specify`. Also recheck shared database migrations and breaking public contracts when the design makes them apparent.
   - **Database (Constitution VI)**: if the feature touches database/schema/migration, read `core/architecture/system-map.md` (Projects, Data Architecture) before filling "Dữ liệu & Migration". Analyze and cite the target database and the repo that owns the migration. If that is ambiguous, or `system-map.md` conflicts with precedent in other specs, record `NEEDS CLARIFICATION` with the conflicting evidence instead of picking one.

3. **Route specialist skills**: use `flex-using-agent-skills` once with the technical context and planned artifacts. Keep `speckit-plan` as the lifecycle skill and do not route it again; select only additional specialist skills, read them and apply them before any architecture, data, API, security or test decision they govern.

4. **Research**: check the existing implementation and dependencies in the repo first. Only when an important technical decision is still open, use official documentation and, if needed, open-source projects. Before adding a package or reusing code, check license, maintenance, security and fit with the current architecture. Resolve every `NEEDS CLARIFICATION` / `TQ-###`, stop when there is enough evidence to choose, and record Decision, Rationale, Alternatives considered and Sources.

5. **Fill the plan**:
   - Technical context, `Chế độ Spec`, and the `spec.md` §20 result in `Tác động tài liệu nghiệp vụ` (naming any document and section still to update after implementation).
   - Constitution Check: evaluate every gate. ERROR on an unjustified violation or an unresolved clarification.
   - **`Compact`** (at most two `Edit` repos, no shared DB schema migration, no breaking public contract; if planning shows otherwise, stop and ask the user to switch the spec to `Full`): record research, entity changes, contracts and validation commands **inline in `plan.md`**, without separate `research.md`, `data-model.md` or `quickstart.md` unless complexity genuinely requires it. Do not restate `spec.md` or add sections the template lacks; keep it under ~14,000 characters.
   - **`Full`**: write the separate files in "Full Artifacts" below.
   - Re-evaluate the Constitution Check after design and tick the completed items in `Checklist sẵn sàng cho /speckit-tasks`.
   - Use project-relative paths in documents.

6. **Validate**: once `plan.md` reflects the current spec, run `node scripts/speckit-cli.js validate --feature "<SPECS_DIR>" --stage plan --stamp` (`--stamp` records the spec fingerprint) and fix every error. If it warns that a Compact `plan.md` is over its limit, shorten it and rerun. If necessary content keeps it over, never drop a requirement: add `<!-- Vượt ngưỡng: <lý do> -->` to the file and give the reason in the report with a proposal (switch to `Full`, split the feature, or keep).

## Full Artifacts

- `research.md`: the decisions from step 4.
- `data-model.md`: entities, fields, relationships, validation rules, state transitions.
- `contracts/`: the interfaces exposed to users or other systems, in the format the project uses; skip if purely internal.
- `quickstart.md`: runnable end-to-end validation scenarios with prerequisites, commands and expected outcomes. Link to contracts and the data model instead of duplicating them; no implementation code, migrations or full test suites.

## Completion Report

Use `core/speckit/completion-report.md`.

Summarize the chosen approach, why it fits, and what will verify it. Include the branch, `IMPL_PLAN` link and generated artifacts.

Suggested next step: `/speckit-implement` for `Compact` specs (it generates `tasks.md` itself; `/speckit-tasks` stays available to review tasks first), otherwise `/speckit-tasks`. When `tasks.md` already exists, always suggest `/speckit-tasks`: it updates the affected tasks and keeps recorded progress.

**HARD STOP**: This command is complete. Do NOT auto-invoke `/speckit-tasks` or any other command. Report completion and wait for the user to explicitly invoke the next step.
