# Evaluation & Iteration — proving the skill works and making it better

Read this at Steps 8–9, when the user wants to validate a skill rather than just generate it. The loop is: write test cases → run the skill on them → review the outputs with the user → improve the skill → rerun → repeat until satisfied.

The mechanics differ by platform. **Claude.ai is the default below** because that's the most common environment; subagent-based platforms (Claude Code, Cowork) get a richer harness, noted in "Platform variations."

## Writing test cases

After the draft exists, come up with 2–3 realistic test prompts — the kind of thing a real user would actually type, with concrete detail (file names, real-sounding context, casual phrasing), not sanitized abstractions. Share them first: "Here are a few test cases I'd like to try — do these look right, or want to add any?" Then run them.

A test prompt must be substantive enough that Claude would genuinely benefit from the skill. Trivial one-step prompts ("read this file") are poor tests — Claude handles them directly and the skill may not even engage.

If you're tracking these in a file, a minimal shape is:

```json
{
  "skill_name": "example-skill",
  "evals": [
    {
      "id": 1,
      "prompt": "User's task prompt",
      "expected_output": "What a good result looks like (human-readable)",
      "assertions": ["A checkable condition, e.g. 'output file contains a Verification section'"]
    }
  ]
}
```

Write `assertions` only for what can be checked objectively (a file exists, a section is present, a command exits 0, a literal format matches) — prefer a script or a file check over judgment. Leave subjective qualities (tone, clarity) to `expected_output` and human review; forcing a mechanical assertion on them gives false confidence.

**Where to keep them, for a skill targeting `.agents/skills/` (this repo):** if the test/trigger-eval set is worth reusing on the next optimize pass rather than throwing away, commit it to `.agents/skills/<skill-name>/evals/` (e.g. `evals/test-cases.json`, `evals/trigger-eval.json`) alongside the skill it belongs to — not a scratch/tmp path. That gives the next iteration a real baseline instead of re-deriving test cases from scratch. Skip this for a one-off sanity check the user doesn't ask to keep, or for a skill targeting somewhere outside this repo (e.g. the user's personal `~/.claude/skills/`), which has no shared repo to commit into.

## Running the test cases (Claude.ai)

Claude.ai has no subagents, so run tests **inline, one at a time**:

1. Read the skill's SKILL.md.
2. Follow its instructions to complete the test prompt yourself, producing the real output.
3. If the output is a file the user needs to see (a `.docx`, `.xlsx`, chart, etc.), save it to the filesystem and tell them where, so they can open and inspect it.

This is less rigorous than an independent agent running the skill blind — you wrote it and you're running it, so you have full context — but it's a solid sanity check, and the human review step compensates. Skip multi-run quantitative benchmarking on Claude.ai; it relies on independent runs that aren't meaningful when you're both author and runner. Still do one lightweight inline "without skill" vs "with skill" comparison per test prompt (see "Value-add, regression, and independent review" below) and label it a self-comparison.

## Reviewing outputs with the user

Present results directly in the conversation. For each test case, show the prompt and the output. Where the output is a file, point the user to it for download. Then ask for feedback inline: "How does this look? Anything you'd change?"

Empty/positive feedback means it's fine — focus your energy on the cases where the user had specific complaints.

## Improving the skill — the heart of the loop

This is where the real value is created. When rewriting based on feedback:

1. **Generalize from the feedback.** The skill will run across thousands of prompts; you iterate on a handful only because it's fast. If you fix the skill so it only works for these examples, it's useless. Resist fiddly overfit patches and oppressive MUSTs. For a stubborn issue, try a different framing or metaphor, or recommend a different working pattern — it's cheap to try and often lands better than another constraint.

2. **Keep the prompt lean.** Cut anything not pulling its weight. If a part of the skill is making the model waste time on unproductive steps, remove it and see what happens.

3. **Explain the why.** Even when feedback is terse or frustrated, understand the underlying need and encode *that* understanding, with its rationale, into the instructions. The generic rationale for explaining rules is in SKILL.md's Core Principles — this point is specifically about mining that rationale out of terse feedback, not a restatement.

4. **Look for repeated work across runs.** If every test run independently wrote a similar helper script or took the same multi-step approach, that's a signal to bundle a script (`scripts/`) so future invocations don't reinvent it.

Take your time here — thinking is not the bottleneck. Write a draft revision, then re-read it fresh and improve it. Get into the user's head: what do they actually want and need?

## The iteration loop

After improving the skill:

1. Apply the changes.
2. Rerun the test cases and produce fresh outputs.
3. Show the user the new outputs (and, helpfully, what changed since last time).
4. Read the feedback, improve again.

Keep going until the user says they're happy, the feedback is all positive/empty, or you've stopped making meaningful progress. Then optionally expand the test set and try once more at a larger scale to catch overfitting.

## Value-add, regression, and independent review

- **Value-add check.** For each test prompt, also run it once without the skill. If the skill's output is not clearly better, the skill is redundant: say so and recommend not shipping it. This single comparison works inline, no subagents needed.
- **Regression check.** When editing an existing skill, rerun every case that passed before the edit (the committed `evals/test-cases.json` and `evals/trigger-eval.json`), not only the new ones. An edit that fixes one case and breaks an old one is a failed edit.
- **Independent review.** The author running its own tests is the weakest form of review. Where subagents exist, have a fresh `Agent` run the cases and the audit rubric (`audit-rubric.md`) without the design context; otherwise label the result "self-review, not independent."

## Grading and model coverage

- **Grader is separate from the author.** The session that designed the skill holds the whole design discussion, so it must not test or grade its own skill when a fresh `Agent` (or fresh session) is available. The grader marks each assertion `PASS` or `FAIL` and **quotes the evidence** from the transcript or output file for every verdict; a verdict without a quote does not count. It then critiques the eval itself: list any assertion that would pass even for a wrong or empty output, because those create false confidence.
- **Record cost, not only correctness.** When a subagent finishes, note `total_tokens`, `duration_ms`, and tool-call count for the with-skill and baseline runs (`<workspace>/iteration-N/timing.json` or a small table in the chat). A skill that passes but costs 3x the tokens of baseline needs trimming.
- **Try more than one model tier** when the harness allows (the `model` parameter of `Agent`): a smaller, faster model shows whether the instructions are explicit enough; the strongest model shows whether the skill over-explains what the model already knows. Report a tier you could not run as untested.

## Platform variations

**Claude Code / Cowork (have subagents):** the richer harness becomes available. For each test case you can spawn two subagents in the same turn — one *with* the skill, one *without* (the baseline) — so the comparison is independent. Organize results under a `<skill-name>-workspace/` sibling directory, by iteration (`iteration-1/`, `eval-0/`, ...). You can then grade objective assertions and aggregate a quantitative benchmark (pass rate, time, tokens). This workspace has not ported Anthropic's public skill-creator scripts (`eval-viewer/generate_review.py`, `scripts.run_loop`, `scripts.package_skill`) — `flex-skill-creator`'s `scripts/` holds only `sync-skills.ps1` (workspace wiring). Don't spend a step checking for them; present the raw outputs directly in the conversation for the human to inspect *before* you start critiquing them yourself.

  - **When improving an existing skill on these platforms**, snapshot the old version first (`cp -r <skill-path> <workspace>/skill-snapshot/`) and use the snapshot as the baseline, so you can tell whether the new version is actually better.
  - **Blind comparison** (optional, subagents only): for a rigorous "is the new one really better?" check, give two outputs to an independent agent without telling it which is which and let it judge, then analyze why the winner won. Most skills don't need this; the human review loop is usually enough.

If timeouts make parallel subagents painful, fall back to running the test prompts in series.

The judgment, generalize-don't-overfit, and lean-prompt principles above apply identically on every platform — only the running and reviewing machinery changes.
