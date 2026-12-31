---
name: flex-session-handoff
description: Package active multi-repo session state into a concise, self-contained handoff brief for continuing work in a fresh context window or another agent tool (Codex, Claude Code, Antigravity). Use when ending a long session mid-task, switching AI tools, compacting context before hitting limits, or handing off an in-progress Speckit feature or multi-repo task. Not for preparing Pull Requests or reviewing git diffs before merge (use flex-pr-prep).
---

# Flex Session Handoff

## Overview

Produce a verified, fact-based handoff brief so the next session (or another agent
tool: Codex, Claude Code, Antigravity) can resume work immediately without re-reading
the whole conversation or repeating completed steps. Every claimed file change, branch,
test status, and Speckit state must come from actual tool output, never from memory.

## When to Use

- Ending a work session while a feature, bug fix, or investigation is still in progress
- Switching between Antigravity, Claude Code, and Codex CLI on the same task
- Before compacting or starting a fresh conversation to avoid context bloat
- Handing off an open Speckit feature (especially multi-repo Compact/Full Spec Track)

Do not use for:
- Pre-PR diff hygiene checks or generating Pull Request descriptions (`flex-pr-prep`)
- Updating permanent project rules or documentation (`flex-context-engineering`)

## Core Process

### 1. Collect live state (do not guess)

1. Check workstation git status (`git status --short`, current branch, recent commit).
2. For every child repo touched during the session (listed in `workstation.json`), check
   its current branch, `git status -sb`, and whether commits are local-only or pushed.
3. If an active Speckit feature exists, run `node scripts/speckit-cli.js status --json`
   (or `--feature <id> --json`) to capture the exact phase and next gated command.
4. Separate **verified** facts (commands actually run with pass/fail output) from
   **unverified** assumptions or pending checks.

### 2. Distill only what the next session needs

Include:
- **Goal & active Speckit feature** (if any) and current status
- **Completed work** (exact files/repos modified and key decisions already locked in —
  especially user choices so the next agent does not re-ask or revert them)
- **Current repo state** (branch, dirty files, unpushed commits per touched repo)
- **Verification status** (what passed, what failed, what has not been run yet)
- **Blockers / open questions** and the **single exact next step** (command or prompt)

Exclude:
- Long transcripts, raw logs, or full file contents (link file paths instead)
- Speculative future ideas not requested by the user
- Any secrets, tokens, passwords, or real remote server IPs/users

### 3. Emit the handoff brief

Output the brief in chat using the literal format below. Only write it to a scratch
file if the user explicitly asks for a saved file (do not pollute tracked repo folders
with temporary handoff notes).

## Output Format

Write the handoff brief in Vietnamese with diacritics using this exact shape:

```text
Bản bàn giao phiên làm việc
- Mục tiêu: <1–2 câu mô tả yêu cầu hiện tại>
- Speckit feature: <id + trạng thái + lệnh kế tiếp, hoặc "không áp dụng">
- Trạng thái repo đã chạm:
  - <tên repo> (<branch>): <chưa commit / đã commit (chưa push | đã push) / file chính đã đổi>
- Đã hoàn thành & quyết định đã chốt:
  - <mục đã xong hoặc lựa chọn của người dùng không được đảo ngược>
- Đã kiểm chứng vs chưa kiểm chứng:
  - Đã chạy: <lệnh + kết quả pass/fail>
  - Chưa chạy: <phần còn thiếu và lý do>
- Vướng mắc / điểm mở: <liệt kê hoặc "không">
- Bước tiếp theo ngay lập tức: <1 hành động hoặc lệnh cụ thể để phiên sau chạy tiếp>
```

## Common Rationalizations

| Rationalization | Why it's wrong | Correct move |
| --- | --- | --- |
| "I remember which files I edited, no need to run `git status`." | Uncommitted stray files, wrong branches, or reverted edits get missed and break the next session. | Run `git status --short` on the workstation and every touched child repo first. |
| "I'll dump the whole conversation summary so nothing is lost." | A bloated handoff wastes the fresh context window and buries the actual next step. | Keep it scannable: decisions, exact state, verification, and one concrete next step. |
| "I'll save a `HANDOFF.md` in the repo root automatically." | Untracked temp files pollute git status and risk getting committed. | Print the brief in chat; write a file only if the user asks. |

## Red Flags

- Reporting repo state or Speckit status from memory without running git/CLI checks
- Omitting user decisions made in the session (causing the next agent to re-ask or undo them)
- Claiming tests passed when they were not run after the last edit
- Including tokens, secrets, or real SSH host/IP/user details in the handoff brief
- Automatically writing temporary handoff files into git-tracked directories

## Verification

- [ ] `git status --short` and branch were checked on workstation and every touched child repo
- [ ] Active Speckit status (if applicable) came from `node scripts/speckit-cli.js status`
- [ ] Verified checks are clearly separated from unverified/pending checks
- [ ] Locked-in user decisions are recorded so the next session respects them
- [ ] No secrets or real server credentials appear in the brief
- [ ] Output matches the literal Vietnamese `Bản bàn giao phiên làm việc` format
