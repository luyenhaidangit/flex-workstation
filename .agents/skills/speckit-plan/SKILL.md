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

## Active Feature Reporting

In the Completion Report, print `ACTIVE_FEATURE_DIRECTORY: <resolved FEATURE_DIR>` as the first line before any other result.

Right after the setup command, tell the user in one line which feature is active and how it was chosen (`RESOLUTION_SOURCE`).

You **MUST** consider the user input before proceeding (if not empty).

## Extension Hooks Protocol

The setup command below returns `HOOKS`. Empty lists (the normal case) are skipped silently. Otherwise read `core/speckit/extension-hooks.md` and dispatch `HOOKS.before` (after Step 1 setup) and `HOOKS.after` (before the Completion Report).

## Outline

1. **Setup**: Run `node scripts/speckit-cli.js setup-plan --json` (adding `--feature "<feature-ref>"` if the user named a feature ID/directory in `$ARGUMENTS`) from repo root and parse JSON for `FEATURE_SPEC`, `IMPL_PLAN`, `SPECS_DIR`, `REPOS_FILE`, `REPOS_EXISTS`, `SPEC_MODE`, and `BRANCH`. `setup-plan` refuses to start when `spec.md` is missing, `§20` is still pending, a `[CẦN LÀM RÕ: ...]` marker is open, or `checklists/requirements.md` has an unresolved item; a first plan also requires `validate --stage specify` to pass. Show every entry of `WARNINGS`. If it exits non-zero, stop, show its errors and name the command each one points to.

2. **Load context & Repo Scope**: Read `FEATURE_SPEC` and `.specify/memory/constitution.md`, plus the `IMPL_PLAN` template (already copied if new: `setup-plan` picks `plan-template-compact.md` for `Compact` specs, `plan-template.md` for `Full`). An existing plan keeps its current structure.
   - **Repo Scope Gate**: If `REPOS_EXISTS` is `true`, read `REPOS_FILE` (`specs/<id>/repos.md`) as the repo scope (`Edit`/`Read`/`Skip`). If `REPOS_EXISTS` is `false` and the feature touches any child repo in `workstation.json` (or if the plan needs an unlisted child repo), **run `flex-repo-scope` now and write/update `FEATURE_DIR/repos.md`** before filling `plan.md`.
   - If the feature touches database/schema/migration, also read `core/architecture/system-map.md` (Projects, Data Architecture sections) before filling "Dữ liệu & Migration" — per Constitution VI, the target database and the repo that owns its migration script must be analyzed and cited, never assumed by habit.

3. **Route specialist skills**: Use `flex-using-agent-skills` once with the technical
   context and planned artifacts. Keep `speckit-plan` as the active lifecycle skill;
   select only additional specialist skills, read them, and apply their planning
   guidance before making architecture, data, API, security, or test decisions. Do
   not route `speckit-plan` again.

4. **Execute plan workflow** (respecting `SPEC_MODE` from `spec.md` — `Compact` vs `Full`):
   - Fill Technical Context, `Chế độ Spec`, and copy the completed Documentation Impact Gate result from `spec.md` §20 into `Tác động tài liệu nghiệp vụ` (naming any existing document + section that still needs post-implementation updates).
   - Fill Constitution Check section from constitution and evaluate gates (ERROR if violations unjustified).
   - **If `SPEC_MODE == Compact`** (at most two `Edit` repos, no shared DB schema migration, no breaking public contract): record research decisions, entity changes, contracts, and quickstart validation commands **inline inside `plan.md`** without creating separate `research.md`, `data-model.md`, or `quickstart.md` files unless complexity genuinely requires splitting. Do not restate `spec.md` or add sections the compact template does not have; keep the file under ~14,000 characters.
   - **If `SPEC_MODE == Full`**:
     - Phase 0: Generate `research.md` (resolve all `NEEDS CLARIFICATION` / `TQ-###`).
     - Phase 1: Generate `data-model.md`, `contracts/`, and `quickstart.md`.
   - Re-evaluate Constitution Check post-design and tick completed items in `Checklist sẵn sàng cho /speckit-tasks`.
   - Run `node scripts/speckit-cli.js validate --feature "<SPECS_DIR>" --stage plan --stamp` (only after `plan.md` reflects the current spec: `--stamp` records the spec fingerprint when validation passes) to confirm zero leftover sample trees (`# [XÓA NẾU KHÔNG DÙNG]`), zero unfilled tokens, and valid `repos.md` coverage.

## Completion Report

Command ends after Phase 2 planning. Report branch, IMPL_PLAN path, and generated artifacts.

Suggested next step: `/speckit-implement` for `Compact` specs (it generates `tasks.md` itself; `/speckit-tasks` stays available to review tasks first), otherwise `/speckit-tasks`. When `tasks.md` already exists, always suggest `/speckit-tasks`: it updates the affected tasks and keeps recorded progress.

**HARD STOP**: This command is complete. Do NOT auto-invoke `/speckit-tasks` or any other command. Report completion and wait for the user to explicitly invoke the next step.

## Phases

### Phase 0: Outline & Research

Kiểm tra cách triển khai và dependency hiện có trong repo trước. Nếu một quyết định kỹ thuật quan trọng vẫn chưa có lời giải, tra tài liệu chính thức và tham khảo dự án mã nguồn mở khi cần. Khi cân nhắc thêm package hoặc dùng lại mã, kiểm tra giấy phép, tình trạng bảo trì, an toàn và khả năng tương thích với kiến trúc hiện tại. Dừng khi đủ căn cứ để chọn, rồi ghi nguồn và lý do vào phần research.

1. **Resolve each unknown** in Technical Context: every NEEDS CLARIFICATION, material dependency question and material integration question. Research them in this session.

2. **Consolidate findings** inline in `plan.md` for Compact or in `research.md` for Full, using this format:
   - Decision: [what was chosen]
   - Rationale: [why chosen]
   - Alternatives considered: [what else evaluated]
   - Sources: [links to sources used to support the decision, when applicable]

**Output**: Research in `plan.md` (Compact) or `research.md` (Full) with all NEEDS CLARIFICATION resolved.

### Phase 1: Design & Contracts (Full only)

`Compact` specs record entities, contracts and validation commands inside `plan.md` (step 4) and skip this phase.

**Prerequisites:** Phase 0 research complete in `research.md`.

1. **Extract entities from feature spec** → `data-model.md`:
   - Entity name, fields, relationships
   - Validation rules from requirements
   - State transitions if applicable

2. **Define interface contracts** (if project has external interfaces) → `/contracts/`:
   - Identify what interfaces the project exposes to users or other systems
   - Document the contract format appropriate for the project type
   - Examples: public APIs for libraries, command schemas for CLI tools, endpoints for web services, grammars for parsers, UI contracts for applications
   - Skip if project is purely internal (build scripts, one-off tools, etc.)

3. **Create quickstart validation guide** → `quickstart.md`:
   - Document runnable validation scenarios that prove the feature works end-to-end
   - Include prerequisites, setup commands, test/run commands, and expected outcomes
   - Use links or references to contracts and data model details instead of duplicating them
   - Do not include full implementation code, model/service/controller bodies, migrations, or complete test suites
   - Keep this artifact as a validation/run guide; implementation details belong in `tasks.md` and the implementation phase

**Output**: data-model.md, /contracts/*, quickstart.md

## Key rules

- If spec file (`FEATURE_SPEC`) is missing, instruct user to run `/speckit-specify` first (do not create or plan without a spec)
- Use absolute paths for filesystem operations; use project-relative paths for references in documentation
- ERROR on gate failures or unresolved clarifications
- Do not make a technical decision governed by an applicable specialist skill before
  routing to and applying that skill.
- If the target database/repo for a migration is ambiguous or `system-map.md` conflicts with actual precedent in other specs, record it as `NEEDS CLARIFICATION` in Phase 0 research (with evidence from the conflicting sources) instead of picking a location without analysis

## Done When

- [ ] Plan workflow executed and design artifacts generated
- [ ] Completion reported to user with branch, plan path, and generated artifacts
