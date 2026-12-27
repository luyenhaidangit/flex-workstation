---
name: "speckit-clarify"
description: "Identify underspecified areas in the current feature spec by asking up to 5 highly targeted clarification questions and encoding answers back into the spec."
argument-hint: "Optional areas to clarify in the spec"
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/clarify.md"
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
- Setup returns `HOOKS`. Skip empty lists silently; otherwise follow `core/speckit/extension-hooks.md`: `HOOKS.before` before Step 2, `HOOKS.after` before the Completion Report.

## Goal

Reduce ambiguity in the active spec and record the answers in the spec file. Run it BEFORE `/speckit-plan`. If the user explicitly skips clarification (e.g. an exploratory spike), proceed but warn that rework risk increases.

## Execution Steps

1. Run `node scripts/speckit-cli.js check-prereqs --paths-only --stage clarify --json` (adding `--feature "<feature-ref>"` if the user named a feature) from repo root **once** and parse `FEATURE_DIR`, `FEATURE_SPEC`, `HOOKS`. If it fails or the spec is missing, tell the user to run `/speckit-specify` or fix the feature reference; never create a spec here.

2. **IF EXISTS**: load `.specify/memory/constitution.md`.

3. Read the spec and mark each category Clear / Partial / Missing (internal map; output it only when no question will be asked):
   - Functional scope: goals, success criteria, out-of-scope, roles
   - Data: entities, identity and uniqueness, lifecycle, volume
   - UX flow: critical journeys, error/empty/loading states, accessibility, localization
   - Quality: performance, scalability, reliability, observability, security and privacy, compliance
   - Integration: external services and their failure modes, formats, versioning
   - Edge cases: negative scenarios, throttling, concurrent edits
   - Constraints: technical limits, tradeoffs, rejected alternatives
   - Terminology: canonical terms, avoided synonyms
   - Completion: testable acceptance criteria, measurable done signals
   - Placeholders: TODO markers, unquantified adjectives ("robust", "intuitive")

   Each Partial/Missing category is a candidate question unless the answer would not change implementation or validation, or belongs to planning (note it internally).

4. Build an internal queue of **at most 5 questions for the whole session**, ranked by Impact × Uncertainty:
   - Each is answerable by 2–5 mutually exclusive options or a short phrase (<=5 words).
   - Ask only what materially affects architecture, data, tasks, tests, UX, operations or compliance. Exclude answered questions, style preferences, plan-level details and speculative tech-stack questions, unless they block correctness.
   - Cover the highest-impact categories first; do not spend two questions on low-impact areas while a high-impact one is open.

5. Ask:
   - **Interactive picker (preferred when `ask_question` / `AskUserQuestion` exists)**: group independent questions in one call, at most 4 per call; a 5th goes in a second call. Put the best option first, marked `(Recommended)`, with a brief rationale. Ask a dependent follow-up in a later turn, within the limit of 5.
   - **Text fallback (no picker, or each question depends on the previous answer)**: ONE question at a time. Multiple choice: `**Recommended:** Option [X] - <reasoning>` plus an `Option | Description` table; accept the letter, `"yes"`/`"recommended"` or a short answer. Short answer: `**Suggested:** <answer> - <reasoning>`; accept `"yes"`/`"suggested"` or custom text.
   - Retrying the same question does not count as a new one. Stop when critical ambiguities are resolved, the user signals completion (`"stop"`, `"done"`, `"proceed"`), or 5 questions were asked.
   - With no valid question, answer "No critical ambiguities detected worth formal clarification.", show the coverage summary and suggest proceeding.

6. After each answered batch (or each answer in text mode), write the spec once:
   - Keep `## Clarifications` immediately after `## 18. Câu hỏi mở` and before `## 19. Điều kiện sẵn sàng để lập plan kỹ thuật` (create it there if missing), with `### Session YYYY-MM-DD` for today and exactly one `- Q: <question> → A: <final answer>` per accepted answer. Add no other heading.
   - Apply each answer to the sections it affects, replacing the invalidated text instead of duplicating it, and use one canonical term everywhere.
   - In §18, remove the resolved `[CẦN LÀM RÕ]` marker or replace it with `[ĐÃ LÀM RÕ → Clarifications / Session YYYY-MM-DD]`.
   - **Documentation Impact Gate**: if an answer materially changes `§3`, `§5`, `§7`, `§8`, `§9` or `§15`, or `§20` is still pending, re-assess `§20` in the same write with `.agents/skills/speckit-docbiz/references/impact-criteria.md` (`CẦN CẬP NHẬT` or `KHÔNG CẦN CẬP NHẬT`, with evidence). Edit nothing under `docs/`.
   - Preserve heading hierarchy and unrelated formatting. Then check that no contradictory statement, vague placeholder or resolved `[CẦN LÀM RÕ]` remains.

7. **Re-validate `checklists/requirements.md`** (skip silently if missing) against the saved spec, for every checkbox outside code fences:
   - `Status: Pass` uses `[x]`; an unapproved `Status: Fail` uses `[ ]`.
   - `Status: Không áp dụng` stays `[x]`; re-evaluate it only when an answer makes the criterion applicable.
   - `Status: Fail (ngoại lệ đã phê duyệt)` stays `[x]` while its exception is valid. Change it to `Pass` when the condition is resolved, or to unapproved `Fail` and `[ ]` when approval is withdrawn.
   - Change only `Status:` text and `[ ]`/`[x]` markers that are wrong. Preserve everything else: metadata, fail evidence, exceptions, order and whitespace.
   - Note the checked/total count before and after, and items newly checked, regressed, changed in `Status:` only, or still open.

8. **Re-check domain checklists**: re-evaluate the open `[ ]` items of every other file in `FEATURE_DIR/checklists/` with the same rules.

## Completion Report

Use `core/speckit/completion-report.md`.

- Lead with the decisions made and how each changed a requirement. Include the questions answered, spec link and sections touched.
- Requirements checklist before/after (e.g. "4/6 → 5/6") with the changes from step 7; list open items as needing attention.
- Coverage table by category: Resolved, Deferred (over quota or better suited to planning, with the reason), Clear, Outstanding (low impact).
- With Outstanding or Deferred items, recommend `/speckit-clarify` again or `/speckit-plan`; otherwise `/speckit-plan`. State the `§20` result if it changed.

**HARD STOP**: This command is complete. Do NOT auto-invoke `/speckit-plan`, or any other command. Report completion and wait for the user to explicitly invoke the next step.
