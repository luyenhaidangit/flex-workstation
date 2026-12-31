---
name: flex-systematic-debugging
description: Diagnose and fix local code, test, concurrency, and integration bugs using a hypothesis-driven root-cause workflow with regression tests. Use when investigating a failing unit/integration test, unexpected local runtime behavior, race condition, state corruption, or recurring bug in any Flex repo (such as flex-exchange-service matching logic, flex-agent-service SignalR/async flows, or Angular state bugs). Not for remote/live server incidents, SSH logs, or container outages (use flex-prod-troubleshooting), and not for cross-service latency/SLO audits (use flex-slo-engineering).
---

# Flex Systematic Debugging

## Overview

Eliminate trial-and-error patching ("shotgun debugging") by enforcing a disciplined
sequence: **reproduce → isolate → hypothesize → prove root cause → minimal fix +
regression test**. Never edit production code to "see if it fixes it" before
identifying the exact mechanism that caused the failure.

This skill governs **local code and test debugging**. Combine it with the owning
engineering skill (`flex-dotnet-engineering`, `flex-frontend-engineering`,
`flex-database-engineering`) and `flex-codebase-architect` when applying the fix.
If the fix requires changing business behavior rather than restoring intended behavior,
stop and switch to the Speckit Spec Track per `AGENTS.md`.

## When to Use

- A unit or integration test fails and the cause is not immediately obvious
- A bug recurs after a previous fix, or a fix seems to break another path
- Investigating concurrency, locking, async/await, or SignalR state bugs (e.g.
  `flex-exchange-service`, `flex-agent-service`)
- Tracing unexpected UI state, RxJS subscription leaks, or form/API mismatch in
  `flex-microfrontend`

Do not use for:
- Live/remote VPS errors, 5xx, unhealthy containers, or SSH log inspection
  (`flex-prod-troubleshooting`)
- End-to-end latency profiling or SLO/error-budget audits (`flex-slo-engineering`)
- Trivial compiler/syntax typos where the error message names the exact line and fix

## Core Process

### 1. Reproduce reliably before editing

1. Capture the exact failure: error message, stack trace, input payload, and command
   that triggers it.
2. Run the failing test or minimal reproduction locally (`.NET` / `Node` — never
   instruct starting Docker Desktop on the local Windows workstation).
3. If no automated test reproduces the bug yet, write a failing minimal test (Light
   Track) or concrete reproduction script first. If reproduction is impossible locally
   (depends on live server state), stop and state that gap explicitly.

### 2. Isolate the failing boundary

1. Trace data backward from the symptom to the first point where actual state diverges
   from expected state.
2. Narrow by binary search across layers (UI → API client → Controller/Hub → Service →
   Repository/DB, or Input → State transition → Output).
3. Check recent changes (`git log -n 10 --oneline`, `git diff`) when the bug is a
   regression.

### 3. Form and test a root-cause hypothesis

1. State one clear hypothesis: *"When [condition], [file:line] does [actual behavior]
   instead of [expected behavior], which causes [symptom]."*
2. Consider at least one competing hypothesis (e.g. stale cache, race condition,
   caller passing bad input, wrong DI lifetime) and check evidence that rules it out.
3. Verify the hypothesis with targeted inspection or a focused test assertion before
   changing application code.

### 4. Apply the smallest fix and lock it with a regression test

1. Fix the root cause — not a symptom wrapper (e.g. do not add a null-check band-aid
   that hides why a required value became null).
2. Confirm the failing regression test now passes and run the surrounding test suite
   for regressions.
3. If the 1st fix does not eliminate the failure, **revert only your own failed edit**
   or reassess instead of stacking a second speculative patch on top. After 2 failed
   hypotheses, stop and re-examine assumptions with the user.

## Report Format

Summarize the completed investigation in Vietnamese with diacritics using this exact
shape:

```text
Báo cáo gỡ lỗi
- Triệu chứng & tái hiện: <lỗi quan sát được và lệnh/test tái hiện>
- Nguyên nhân gốc: <file:dòng và cơ chế gây lỗi; giả thuyết loại trừ>
- Thay đổi đã áp dụng: <tóm tắt sửa đổi tối thiểu>
- Kiểm chứng: <test tái hiện trước/sau + suite liên quan đã chạy>
- Rủi ro còn lại: <điểm chưa phủ hoặc "không">
```

## Common Rationalizations

| Rationalization | Why it's wrong | Correct move |
| --- | --- | --- |
| "I already see what's wrong, let me just patch it first." | Guessing without reproducing wastes turns and often masks the true root cause. | Reproduce with a failing test or exact command before editing code. |
| "Adding a try/catch or null check will stop the crash." | Swallowing the symptom leaves corrupted state or hides an upstream contract bug. | Trace why the unexpected null/exception occurred and fix that invariant. |
| "Let me try one more tweak — the first fix was close." | Stacking speculative edits muddies the diff and introduces new bugs. | Revert the failed guess, re-check evidence, and formulate a new hypothesis. |
| "It passed manually, no need for a regression test." | Without a test, the same bug silently returns on the next refactor. | Keep the minimal failing-then-passing test in the suite (or explain why impossible). |

## Red Flags

- Editing application code before reproducing the bug or reading the failing stack trace
- Applying a null-check/retry/delay band-aid without explaining why the failure happens
- Leaving temporary debug `Console.WriteLine` / `console.log` statements in the diff
- Claiming "fixed" without re-running the reproduction test and related test suite
- Changing business behavior under the guise of a bug fix instead of routing to Speckit

## Verification

- [ ] Bug was reproduced before editing production code (or inability to reproduce locally was stated)
- [ ] Root cause points to a specific file, line, and mechanism, with at least one competing cause ruled out
- [ ] Fix addresses the root cause minimally without unrelated refactoring
- [ ] Regression test failed before the fix and passed after the fix
- [ ] Related test suite ran green and no debug logging was left behind
- [ ] Output follows the Vietnamese `Báo cáo gỡ lỗi` format
