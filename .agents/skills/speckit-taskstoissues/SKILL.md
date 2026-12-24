---
name: "speckit-taskstoissues"
description: "Convert existing tasks into actionable, dependency-ordered GitHub issues for the feature based on available design artifacts."
argument-hint: "Optional filter or label for GitHub issues"
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/taskstoissues.md"
user-invocable: true
disable-model-invocation: true
---


## User Input

```text
$ARGUMENTS
```

## Active Feature Reporting

In the Completion Report, print `ACTIVE_FEATURE_DIRECTORY: <resolved FEATURE_DIR>` as the first line before any other result.

You **MUST** consider the user input before proceeding (if not empty).

## Extension Hooks Protocol

`scripts/speckit-cli.js check-prereqs --stage taskstoissues ... --json` reads `.specify/extensions.yml` and returns `HOOKS: { before: [...], after: [...] }`.
- If a hook list is empty, skip silently without reading `.specify/extensions.yml` again.
- For each entry in `HOOKS.before` (after Step 1) or `HOOKS.after` (before finishing): if `optional: true`, display `Command: \`{slashCommand}\``, `Description`, and `Prompt`; if `optional: false`, emit `EXECUTE_COMMAND: {command}`, invoke it, and wait for completion.

## Outline

1. Run `node scripts/speckit-cli.js check-prereqs --stage taskstoissues --require-tasks --include-tasks --json` (adding `--feature "<feature-ref>"` if the user named a feature ID/directory in `$ARGUMENTS`) from repo root and parse `FEATURE_DIR`, `TASKS`, `AVAILABLE_DOCS`, and `HOOKS`. Dispatch `HOOKS.before` if non-empty. All paths must be absolute.
2. **IF EXISTS**: Load `.specify/memory/constitution.md` for project principles and governance constraints.
3. From the executed script, extract the path to **tasks**.
4. Get the Git remote by running:

```bash
git config --get remote.origin.url
```

> [!CAUTION]
> ONLY PROCEED TO NEXT STEPS IF THE REMOTE IS A GITHUB URL

5. **Fetch existing issues for deduplication**: Before creating anything, set `FEATURE_LABEL` to `feature:<basename of FEATURE_DIR>` (for example, `feature:000015-single-broker-pretrade`), then build the set of task IDs you are about to process from `tasks.md` (each is a `T` followed by three digits, e.g. `T001`). Prefer the GitHub MCP server's `list_issues` tool with `labels: [FEATURE_LABEL]` to look for issues that already cover those IDs. Task IDs restart at `T001` in every feature, so never match against issues without this label. Do not pass a `state` value, since omitting it makes the tool return both open and closed issues. Request `perPage: 100` to keep the number of calls down, and since the tool uses cursor-based pagination, request pages with the `after` parameter (using the `endCursor` from the previous response). For each issue title, match it against the task ID pattern `\bT\d{3}\b` (word boundaries so tokens like `ST001` or `T0010` are not matched by mistake; this also recognises titles written as `T001 ...`, `T001: ...` or `[T001] ...`) and, when it matches one of your task IDs, mark that ID as already having an issue. Stop paginating as soon as every task ID has been matched, or when there are no more pages, so you do not keep fetching the whole repository's issue history once all task IDs are accounted for.

   If the GitHub MCP server or `list_issues` is unavailable, use this `gh` CLI fallback:
   - Confirm `gh` is installed and `gh auth status` succeeds. If either check fails, STOP and report that issue deduplication cannot be completed; do not create any issue.
   - Derive `<owner>/<repo>` from the GitHub `origin` remote already validated above and pass it explicitly as `--repo <owner>/<repo>` to every `gh` command.
   - Run `gh issue list --repo <owner>/<repo> --label "<FEATURE_LABEL>" --state all --limit 1000 --json number,title`, then apply the same task-ID title matching. If the command fails, STOP without creating issues.
   - Report that the fallback was used. If the returned list reaches the 1000-item limit before every task ID is found, warn that historical deduplication may be incomplete and ask the user whether to continue; do not create issues until they confirm.
6. **Build self-contained issue context** before creating any issue:
   - Reuse the `FEATURE_LABEL` from step 5. Use that exact GitHub label if it exists; otherwise create it with a neutral color and description `Tasks for <FEATURE_DIR>`. Apply it to every issue created for this feature. When using `gh`, check/create the label with `gh label list` and `gh label create --repo <owner>/<repo>` before issue creation; do not use `--force` on an existing label.
   - Resolve a GitHub artifact base URL from the validated `<owner>/<repo>` and the current branch from `git branch --show-current`; if detached, use the repository default branch. Use it to link the feature's `spec.md`, `plan.md` (if present), and `tasks.md`. Also include their repository paths as code literals so the context remains usable if a link is temporarily unavailable.
   - Parse each task's markers before removing them from the title. Preserve every `[US#]` marker as traceability in the body; if no user-story marker exists, write `User story: Không áp dụng`.
   - Construct this Markdown body for every issue, replacing placeholders with the parsed task and resolved links:

     ```md
     ## Task

     <task description>

     - **Task ID**: `T001`
     - **Feature**: `FEATURE_DIR`
     - **User story**: `[US1]` hoặc `Không áp dụng`

     ## Artifacts

     - [spec.md](<spec URL>) — `FEATURE_DIR/spec.md`
     - [plan.md](<plan URL>) — `FEATURE_DIR/plan.md` (bỏ dòng này nếu file không có)
     - [tasks.md](<tasks URL>) — `FEATURE_DIR/tasks.md`
     ```

7. For each task in the list, create a new issue in the repository that is representative of the Git remote. Use the GitHub MCP server when available and pass the canonical title, constructed body, and `FEATURE_LABEL`; otherwise use `gh issue create --repo <owner>/<repo> --title "T001: <description>" --body "$ISSUE_BODY" --label "$FEATURE_LABEL"`. Task lines in `tasks.md` start with a markdown checkbox, so first strip the leading `- [ ]` (and any `[P]` / `[US#]` markers) to recover the task ID and its description. Create the issue with a single canonical title of the form `T001: <description>`, with the ID written once followed by the task description (for example, the line `- [ ] T001 Create project structure` becomes the title `T001: Create project structure`).
   - **Skip** any task whose ID is already present in the set of existing issues from the previous step, and report it (for example, `T001 already has an issue, skipping`).
   - Only create issues for tasks that do not yet have a matching issue.

> [!CAUTION]
> UNDER NO CIRCUMSTANCES EVER CREATE ISSUES IN REPOSITORIES THAT DO NOT MATCH THE REMOTE URL

## Post-Execution Checks

Dispatch `HOOKS.after` if non-empty per the Extension Hooks Protocol above; otherwise skip silently.

**HARD STOP**: This command is complete. Do NOT auto-invoke any other `/speckit-*` command. Report completion and wait for the user to explicitly invoke the next step.
