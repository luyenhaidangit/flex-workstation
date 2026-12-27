---
name: "speckit-analyze"
description: "Perform a non-destructive cross-artifact consistency and quality analysis across spec.md, plan.md, and tasks.md after task generation."
argument-hint: "Optional focus areas for analysis"
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/analyze.md"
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
- Setup returns `HOOKS`. Skip empty lists silently; otherwise follow `core/speckit/extension-hooks.md`: `HOOKS.before` before Step 2, `HOOKS.after` after reporting.

## Goal

Find inconsistencies, duplications, ambiguities and gaps across `spec.md`, `plan.md` and `tasks.md` before implementation. Run it only after `tasks.md` is complete; a `Compact` spec needs an explicit `/speckit-tasks` first.

**STRICTLY READ-ONLY**: do **not** modify any file. Remediation needs explicit user approval and a separate command.

**Constitution Authority**: `.specify/memory/constitution.md` is **non-negotiable** here. A conflict is always CRITICAL and is fixed in the spec, plan or tasks, never by diluting or reinterpreting the principle. Changing a principle is a separate, explicit constitution update.

## Execution Steps

### 1. Initialize

Run `node scripts/speckit-cli.js check-prereqs --stage analyze --require-tasks --include-tasks --json` (adding `--feature "<feature-ref>"` if the user named a feature), then `node scripts/speckit-cli.js validate --feature "<FEATURE_DIR>" --stage tasks --json`, from repo root. Include the deterministic errors and warnings in the findings. If a required file is missing, abort and name the command that creates it.

When `speckit-plan` or `speckit-tasks` ran earlier in the same conversation, prefer delegating Step 3 to a fresh read-only subagent (Claude Code: `general-purpose`; Antigravity: `research`; tell it to edit nothing) to avoid author confirmation bias. Without subagents, say the pass is a self-review.

### 2. Build the Inventory

Load only what is needed and keep the inventory internal:

- **Requirements**: one key per `MVP`, `MT`, `FR`, `BR`, `SEC`, `NFR` and buildable `SC`, using the explicit ID. Exclude post-launch metrics and business KPIs. `MT` must trace to FR/SC/validation but needs no direct task. Each `MVP` must trace to at least one FR and one task: this is the scope-creep guard.
- **Stories**: user actions with their acceptance criteria.
- **Task coverage**: each task mapped to requirements or stories by ID or key phrase.
- **Constitution**: principle names and MUST/SHOULD statements.

### 3. Detection Passes

Limit to 50 findings; summarize the overflow. Cite specific locations and never invent missing content.

- **Duplication**: near-duplicate requirements; mark the weaker phrasing for consolidation.
- **Ambiguity**: vague adjectives (fast, scalable, secure, intuitive, robust) without a measure; unresolved placeholders (TODO, TKTK, ???, `<placeholder>`).
- **Underspecification**: requirements without an object or measurable outcome; stories without matching acceptance criteria; tasks naming files or components absent from spec/plan.
- **Constitution**: conflicts with a MUST; missing mandated sections or gates.
- **Coverage**: requirements, `BR`/`SEC`/`NFR` obligations, `MVP` items or buildable `SC` without a task; tasks without a requirement or story.
- **Inconsistency**: terminology drift; entities in only one of spec and plan; task order contradicting dependencies; conflicting requirements.

### 4. Severity

- **CRITICAL**: violates a constitution MUST, a core artifact is missing, or an uncovered requirement blocks baseline functionality
- **HIGH**: duplicate or conflicting requirement, ambiguous security/performance attribute, untestable acceptance criterion
- **MEDIUM**: terminology drift, missing non-functional coverage, underspecified edge case
- **LOW**: wording, minor redundancy

### 5. Report

Use `core/speckit/completion-report.md`.

Lead with the impact of the highest-priority findings and what must be resolved before implementation. Output Markdown, no file writes. Keep finding IDs stable and prefixed by category initial.

| ID | Category | Severity | Location(s) | Summary | Recommendation |
|----|----------|----------|-------------|---------|----------------|
| A1 | Duplication | HIGH | spec.md:L120-134 | Two similar requirements ... | Merge phrasing; keep clearer version |

- **Coverage**: `Requirement Key | Has Task or Validation? | Task IDs | Notes`, for `MVP`/`MT`/`US`/`FR`/`BR`/`SEC`/`NFR`/`SC`.
- **Constitution issues** and **unmapped tasks**, if any.
- **Metrics**: total requirements, total tasks, coverage % (requirements with >=1 task), ambiguity, duplication and critical counts.

With zero issues, still report the coverage statistics.

### 6. Next Actions

- CRITICAL issues: recommend resolving them before `/speckit-implement` and name the commands to run (`/speckit-specify`, `/speckit-plan`, `/speckit-tasks`).
- Only LOW/MEDIUM: list improvements, then "Next step: `/speckit-implement`".
- None: "All clear — next step: `/speckit-implement`".
- Always end with one concrete command, and ask whether the user wants concrete remediation edits for the top issues. Do NOT apply them.

**HARD STOP**: This command is complete after all steps above (including extension hooks). Do NOT auto-invoke `/speckit-implement` or any other command — even if no CRITICAL issues were found. Report completion and wait for the user to explicitly invoke the next step.
