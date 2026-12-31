---
name: flex-using-agent-skills
description: Routes a task to the smallest applicable set of installed workspace skills. Use when starting any task that reads, analyzes, reviews, or changes workspace or repository files.
---

# Using Agent Skills

## Purpose

Route each task to the smallest applicable set of installed workspace skills before
working on files. This skill selects the workflow; it does not replace the selected
skill's instructions or duplicate general behavior already defined in `AGENTS.md` or
`CLAUDE.md`.

As a meta/routing skill, it intentionally departs from the house section set in
`flex-workspace-spec.md` (no `Overview`/`Core Process`/`Red Flags`) — the routing
table and combination rules below serve that purpose instead.

## Mandatory routing rule

Before reading, analyzing, reviewing, or changing workspace or repository files:

1. Identify the task's intent and primary artifact.
2. Select the applicable skill or skills from the table below.
3. Báo kết quả định tuyến bằng đúng khối ở mục `Routing result`, ngay sau khi chọn skill và trước mọi tool call khác; lời dẫn giữa các lần gọi tool cũng bằng tiếng Việt có dấu và không thay thế khối.
4. Read and apply every selected skill before continuing.

When the user types a `/speckit-*` (or `$speckit-*`) command, the command is the route:
print the block with it as `Primary` and follow it without loading this skill. Load this
skill only when that command asks for specialist skills.

Do not invoke this skill recursively when the task is solely to review or update
`flex-using-agent-skills`. Use `flex-skill-creator` instead.

Reuse the selected skills while the task scope remains unchanged. Route again only
when the repository, primary artifact, or lifecycle changes; for example, from a C#
review to a Liquibase migration, from planning to implementation, or from a read-only
status check to guiding/changing infrastructure, secrets, or deployment configuration.

## Speckit integration

Speckit owns the feature lifecycle; it does not replace the engineering skill that
governs a planned or changed artifact. Apply routing in two stages when a Speckit
workflow makes the technical scope concrete:

1. The initial route selects the invoked `speckit-*` lifecycle skill.
2. After `plan.md` or `tasks.md` identifies the affected artifacts, route once more
   to select **additional** specialist skills before planning or editing source.

For this nested route, retain the active Speckit skill as the lifecycle owner and
return only additional specialist skills. Do not route the same `speckit-*` skill
again and do not recursively invoke this router.

Note on catalog visibility: `speckit-specify` is model-invocable so natural-language
feature requests route to it directly; the remaining 9 `speckit-*` skills set
`disable-model-invocation: true` to enforce user-gated transitions and reside on disk
under `.agents/skills/speckit-*/SKILL.md` (even when hidden from auto-invoked `<skills>`
lists until explicitly invoked via `/speckit-*` or `$speckit-*`).

| Speckit lifecycle | Required routing behavior |
| --- | --- |
| `speckit-plan` | Ensure `repos.md` exists via `flex-repo-scope` when child repos are touched, then select applicable specialist skills before making architecture, data, API, or test decisions. |
| `speckit-tasks` | If a task description already names a concrete artifact, symbol, or endpoint, route the applicable specialist skills before finalizing that task's wording; otherwise task breakdown stays artifact-agnostic and no additional route is needed. |
| `speckit-implement` | After loading plan and tasks, select and apply applicable specialist skills before editing source; re-route only if a later task introduces a new artifact domain. |
| `speckit-converge` | In the same pass as the spec/plan/task coverage assessment, route changed artifacts to applicable specialist skills and record their violations as findings; close (`Trạng thái: Hoàn thành`) only when nothing remains. |

Examples: C# changes add `flex-dotnet-engineering` (which also covers backend/realtime
naming); database migrations add `flex-database-engineering`; Angular UI adds
`flex-frontend-engineering`.

## Routing table

Select only skills that directly govern the task.

| Task or primary artifact | Primary skill |
| --- | --- |
| Reviewing existing code for unnecessary complexity, maintainability, duplication or simpler alternatives; or adding a feature, fixing a bug, refactoring, creating a new file/module/class, or scaffolding a project/module/API client — architectural placement, reuse, hardcoding, and coupling discipline | `flex-codebase-architect` |
| PostgreSQL schema, Liquibase changelog, migration, seed, index, constraint, database function, view, or trigger | `flex-database-engineering` |
| C#/.NET, ASP.NET Core, EF Core, dependency injection, tests, architecture, service implementation, or backend/realtime naming | `flex-dotnet-engineering` |
| Angular UI in `flex-microfrontend`, including components, templates, forms, modals, tables, and post-change UI/E2E verification | `flex-frontend-engineering` |
| Dockerfile, Docker Compose, Nginx, Jenkins, CI/CD, deployment scripts, OpenBao, secrets, ExternalSecret, environment configuration, container networking, health checks, observability, rollout, rollback, or setting up/provisioning/rebuilding/migrating a new Flex server | `flex-devops-engineering` |
| Server error, outage, 5xx, unhealthy container, or a request to check logs/state on a remote Flex server (dev or prod, SSH) | `flex-prod-troubleshooting` |
| Security audit, OWASP review, auth/RBAC flaws, multi-tenant isolation, AI agent prompt-injection/tool boundaries, secret exposure, or pre-production security readiness | `flex-security-audit` |
| Local code, unit/integration test, concurrency, or state bug diagnosis (reproduce, isolate, root-cause, regression test) — not remote server outages | `flex-systematic-debugging` |
| Packaging active multi-repo session state into a handoff brief for a fresh context window or another agent tool | `flex-session-handoff` |
| Pre-PR git diff hygiene check, conventional commit/PR description drafting, or cross-repo merge order planning | `flex-pr-prep` |
| Draw or document system architecture as C4 Mermaid diagrams (context, container, component, deployment, dynamic) written to `core/architecture/` | `flex-c4-architecture` |
| Cross-service system performance audit, SLI/SLO definition, error budget, or tracing a slow/unreliable user journey end-to-end | `flex-slo-engineering` |
| Add a repo/project to the workstation manifest (`workstation.json`) and its ignore rules, or fix a repo that is not cloned, is skipped by the sync script, or shows as untracked | `flex-repo-onboarding` |
| A task that reads or changes code in child repos from `workstation.json`, **or a question/review/design about how Flex infrastructure or services currently work** (Nginx, Docker Compose, TLS, WAF, ingress, deploy, CI/CD, gateway) even if no code change is requested — choosing which repos to read/edit without scanning all (local: print the plan only; cloud, `CLAUDE_CODE_REMOTE=true`: also attach/clone) | `flex-repo-scope` |
| `AGENTS.md`, `CLAUDE.md`, `.claude/rules/`, decisions about persistent agent context, an agent-facing prose audit or `/no-prose`, a request to review/improve a specific project's context, or a session id (`session_...`) to review why an agent misread context | `flex-context-engineering` |
| Create, review, evaluate, optimize, merge, retire, or package a skill, or run a session retrospective on skill misreads | `flex-skill-creator` |
| New feature without an existing business spec | `speckit-specify` |
| Clarify an existing feature spec | `speckit-clarify` |
| Create a feature plan | `speckit-plan` |
| Create an implementation task list | `speckit-tasks` |
| Analyze consistency of spec, plan, and tasks | `speckit-analyze` |
| Implement approved tasks | `speckit-implement` |
| Assess remaining implementation gaps | `speckit-converge` |
| Create a feature checklist | `speckit-checklist` |
| Assess a feature's business-documentation impact and update the relevant documentation | `speckit-docbiz` |
| Create or update the project constitution | `speckit-constitution` |

## Combination rules

- Any non-trivial code change adds `flex-codebase-architect` alongside the
  domain-specific engineering skill that governs the artifact (e.g. a C# change
  uses `flex-dotnet-engineering` and `flex-codebase-architect` together).
- A review of code complexity or maintainability uses `flex-codebase-architect`
  alongside the applicable domain skill, and `flex-repo-scope` for child repos.
- A database migration that also changes C# persistence uses
  `flex-database-engineering` and `flex-dotnet-engineering`.
- Infrastructure work that also changes application code or database schema uses
  `flex-devops-engineering` plus the applicable frontend, .NET, or database skill.
  Keep artifact ownership distinct rather than duplicating domain rules.
- A question, review, or design about how Flex infrastructure currently works uses
  `flex-repo-scope` to choose which repos to read, plus `flex-devops-engineering` to
  analyze what it finds.
- A server incident uses `flex-prod-troubleshooting` to diagnose; once the cause
  needs an infrastructure, code, or schema change, add the skill that owns that
  artifact (e.g. `flex-devops-engineering`) rather than fixing under diagnosis rules.
- A security audit of child repos uses `flex-repo-scope` plus `flex-security-audit`
  (read-only); any approved fix afterwards adds the owning engineering skill.
- Local bug fixing that requires root-cause investigation uses
  `flex-systematic-debugging` alongside the owning engineering skill and
  `flex-codebase-architect`.
- A feature request without an existing spec routes to `speckit-specify` as the
  lifecycle owner. Gate enforcement between Speckit steps is defined in `AGENTS.md`,
  not repeated here.
- An active Speckit workflow is not an exclusive route. Use the Speckit integration
  rules to add only the specialist skills that govern its concrete artifacts.
- A task editing rules or skills uses `flex-context-engineering` or
  `flex-skill-creator` respectively; do not add engineering skills unless their
  artifacts are also in scope.
- Select multiple skills only when each governs a distinct artifact or decision.
  Do not add a skill merely because it appears later in a generic delivery lifecycle.

## Priority & Execution Order

When multiple instructions or skills apply to the same task:

1. **Instruction precedence:** Explicit user instructions and `AGENTS.md` override
   skills; workspace skills override default agent behavior.
2. **Execution order (scope/process before domain):** Run scope and read-only
   diagnostic skills first (`flex-repo-scope`, `speckit-*`,
   `flex-prod-troubleshooting`, `flex-security-audit`, `flex-systematic-debugging`),
   then apply the owning domain engineering skill (`flex-dotnet-engineering`,
   `flex-frontend-engineering`, `flex-database-engineering`, `flex-devops-engineering`)
   and `flex-codebase-architect`.
3. **Conflict resolution:** When two active skills overlap, the skill owning the
   specific artifact wins on domain rules, while read-only or safety-gate skills
   always win on whether a write or mutation is permitted.

## Routing result

Before performing the task, report:

```text
Kết quả định tuyến
- Primary: <skill hoặc none>
- Additional: <danh sách skill hoặc none>
- Lý do: <một câu>
- Cần định tuyến lại: <có chỉ khi phạm vi đã đổi; ngược lại không>
```

Sao chép khối này nguyên văn, giữ nguyên nhãn và tên skill: không thêm câu dẫn, không checkbox, không đổi nhãn.

Chỉ khi người dùng hỏi đáp thuần, không đọc hay sửa file và không gọi tool nào, mới trả lời thẳng không cần khối định tuyến. Yêu cầu review, phân tích hoặc giải thích dựa trên file trong workspace vẫn phải có khối.

## Common Rationalizations

| Rationalization | Why it's wrong | Correct move |
| --- | --- | --- |
| "I already selected a skill earlier in this session." | Reuse is only valid while scope is unchanged; the artifact, repository, or lifecycle can shift without feeling like a new task. | Check scope against the reuse rule above before skipping re-route. |
| "No skill matches exactly, I'll use the closest one." | Forcing an unrelated skill applies instructions written for a different artifact and produces confidently wrong guidance. | Record that no skill applies and continue under `AGENTS.md`/`CLAUDE.md` instead. |
| "Let me read a few files or run `git status` first, then route." | Scope and diagnostic skills govern *how* and *where* you inspect from the very first tool call. | Print `Kết quả định tuyến` and load the selected skill(s) before any other tool call. |
| "I just need to ask the user a clarifying question first." | Clarifying questions are still part of the routed task and may depend on the skill's own clarification gate. | Print `Kết quả định tuyến` before asking the user. |
| "I remember what this skill says, no need to read `SKILL.md`." | Skills in `.agents/skills/` evolve; relying on memory applies stale rules or misses new gates. | Read the current `SKILL.md` on disk before acting. |
| "It's a small 1–2 line change, skipping the router is faster." | Small edits to Nginx, OpenBao, migrations, or public contracts carry the highest blast radius when conventions are skipped. | Route whenever a workspace or repo file is touched; keep the selected set minimal instead of skipping. |

## Verification

- [ ] Every selected skill exists in the installed workspace catalog.
- [ ] Selected skills directly govern the task's artifact or decision.
- [ ] The selected skill instructions were read before file or tool work began.
- [ ] No non-existent lifecycle skill or broken reference was used.
- [ ] A re-route happened only after a concrete scope change.
