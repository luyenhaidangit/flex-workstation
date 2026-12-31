---
name: flex-pr-prep
description: Run a pre-PR diff hygiene check and generate a structured, ready-to-paste Pull Request description (including cross-repo merge order when multiple Flex repos change). Use when preparing commits or Pull Requests after implementation, reviewing staged/unstaged diffs for stray edits, secrets, or missing tests, or synchronizing PR descriptions across multiple child repos. Not for deep architectural/code-quality reviews (use flex-codebase-architect), security audits (use flex-security-audit), or Speckit spec-coverage convergence (use speckit-converge).
---

# Flex PR Preparation

## Overview

Inspect the actual git diff across the workstation and any touched child repos before
opening Pull Requests, catch common pre-merge mistakes (stray debug code, unintended
files, secret patterns, missing test evidence, wrong merge order across repos), and
generate a clean, consistent PR description per repo.

This skill is **read-only by default**: it inspects git state and drafts PR content.
It never runs `git push`, `gh pr create`, or destructive git commands unless the user
explicitly asks and confirms.

## When to Use

- Implementation is complete and the user wants to review their diff before committing
  or opening a PR
- A feature touches multiple Flex repos (e.g. `flex-database` + `flex-auth-service` +
  `flex-microfrontend`) and needs coordinated PR descriptions and merge order
- Generating a conventional commit message or PR summary grounded in actual diffs and
  verified test runs

Do not use for:
- Reviewing architecture, coupling, or refactoring opportunities (`flex-codebase-architect`)
- Auditing vulnerabilities or OWASP/security posture (`flex-security-audit`)
- Assessing Speckit spec/plan/task completion (`speckit-converge`)

## Core Process

### 1. Inspect actual diffs per touched repo

1. Identify touched repos from the current task (or check `git status --short` on
   workstation and scoped child repos from `workstation.json`).
2. For each touched repo, inspect:
   - Current branch and base branch (`git branch --show-current`)
   - Working tree status (`git status --short`)
   - Diff summary and actual hunks (`git diff --stat` + `git diff`, `git diff --cached --stat` + `git diff --cached`, or `git diff <base>...HEAD` if already committed; also inspect any untracked files listed by `git status --short`)

### 2. Run pre-PR hygiene checks

Check the diff for:
- **Scope creep / stray edits**: unrelated formatting, dead-code deletions not asked
  for, temporary files, debug logs (`console.log`, `Console.WriteLine`, `TODO` leftovers).
- **Secret & config safety**: tokens, passwords, connection strings, real SSH IP/user,
  accidental `.env` or local override files.
- **Test & build evidence**: confirm which build/test/validator commands actually ran
  after the latest edit; explicitly mark anything not run as unverified.
- **Cross-repo dependencies**: when multiple repos change, determine safe merge/deploy
  order (typically: `flex-database` migration → backend services / `flex-api-gateway` →
  `flex-microfrontend` → `flex-k8s` / `flex-environment` / `flex-jenkins` as applicable).

### 3. Draft PR summary and stop before any push

Present hygiene findings first (Blockers that must be fixed before PR vs minor notes),
then the ready-to-paste PR description(s) and cross-repo merge order. If a secret
pattern is found, mask the raw value — never echo secrets into the report. Do not push
branches or create remote PRs without explicit user instruction.

## Output Format

Write the pre-PR report and PR template in Vietnamese with diacritics using this exact
shape:

```text
Kiểm tra trước PR
- Repo trong phạm vi: <danh sách repo + branch>
- Cảnh báo trước PR: <liệt kê theo repo kèm nhãn [Blocker|Lưu ý], hoặc "không">
- Thứ tự merge khuyến nghị (đa repo): <1 → 2 → 3, hoặc "chỉ 1 repo">

---
### PR: <tên repo> (`<branch>` → `<base>`)
**Tiêu đề gợi ý:** `<type>(<scope>): <mô tả ngắn>`

**Tóm tắt thay đổi**
- <gạch đầu dòng bám sát diff thực tế>

**Phạm vi ảnh hưởng & phụ thuộc**
- <repo/service/migration liên quan, hoặc "độc lập">

**Kiểm chứng đã chạy**
- [x] <lệnh đã chạy và pass>
- [ ] <lệnh chưa chạy — nêu lý do>

**Rủi ro / lưu ý triển khai**
- <cấu hình/migration/rollback cần chú ý, hoặc "không">
```

## Common Rationalizations

| Rationalization | Why it's wrong | Correct move |
| --- | --- | --- |
| "I know what I changed, I can write the PR description without checking `git diff`." | Forgotten edits, deleted lines, or uncommitted files make the PR description inaccurate. | Always inspect `git status` and `git diff --stat` first. |
| "All tests should pass, I'll check the box in the PR template." | Marking unrun tests as passed misleads reviewers and hides regressions. | Mark `[x]` only for commands actually executed after the final edit; leave others `[ ]`. |
| "I'll push the branch now to save the user a step." | Pushing or opening a PR is an outward-facing action that may publish unreviewed work. | Stop after drafting; push only when the user explicitly asks. |

## Red Flags

- Drafting a PR description from memory without reading `git status` / `git diff`
- Checking off test/build verification boxes that were not actually run
- Running `git push` or `gh pr create` without explicit user confirmation
- Ignoring cross-repo merge order when schema, API contract, and UI change together
- Allowing secrets, `.env` files, or leftover debug prints into the PR summary without flagging them

## Verification

- [ ] `git status --short` and diff summary were inspected for every repo in scope
- [ ] Stray edits, debug leftovers, and potential secret leaks were checked and reported
- [ ] Cross-repo merge order is stated whenever 2+ repos are touched
- [ ] Only actually-executed checks are marked `[x]` in the PR description
- [ ] No `git push` or remote PR creation was executed without explicit confirmation
- [ ] Output matches the literal Vietnamese `Kiểm tra trước PR` format
