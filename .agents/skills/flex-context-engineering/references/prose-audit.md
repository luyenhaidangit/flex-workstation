# Agent-facing prose audit

Use this for every project or workspace context review, an explicit audit of agent-facing prose, or `/no-prose`. Respect the caller's requested scope and whether they requested review or edits. A review reports findings and asks which to apply; it does not edit files or create enforcement. Follow workspace approval and routing rules for any later implementation, including changes to shared skills, hooks, or permissions.

## Inventory and classify

Honor a requested file, directory, or topic. For an unqualified workspace context review, inventory the current repository's agent context files, including applicable `AGENTS.md`, `CLAUDE.md`, `.claude/rules/`, and `.cursor/rules/`; do not automatically audit every skill or general document. Include skills or other documents when explicitly in scope, and architecture or spec documents only where they actually instruct agents; preserve their separate value to human readers. Treat nested independent repositories as separate scope: do not scan or change them without authorization and the applicable repo-scope workflow. Record file sizes and totals before and after edits for multi-file changes.

Classify each relevant claim as code or type restatement, mechanically enforceable, or requiring judgment. Cite the source and inspect the actual code, configuration, and checks before asserting that a claim is redundant or enforced. If evidence or a claim cannot be checked, identify it as unverified and explain the limitation; do not claim complete coverage. Propose concise root instructions and task-specific guidance in on-demand skills or scoped rules, respecting existing instruction precedence.

## Enforcement and pruning

When implementation is authorized, remove genuine restatements only after checking that the authoritative code or check covers the same behavior and scope. For enforceable claims, consider types, typed APIs, lints, tests, or existing hooks; choose a proportionate mechanism and identify the replacement in a useful failure message. Verify each new check rejects a representative real violation and passes the valid case before removing the replaced prose. Do not remove operational, runtime, security, or policy guardrails based on an unimplemented or unverified mechanism. Preserve user-facing documentation and instructions serving a distinct purpose; avoid duplicating the same rule without a reason.

Report findings with file and claim, classification, evidence, proposed disposition, and any residual risk. Report checks actually run and bytes before/after when applicable. If no prose survives or a single short file retains only concise unencodable operational or policy guardrails, stop without an ablation or byte-count ceremony. For a multi-file audit without an ablation request, point briefly to the optional evaluation for survivors.

## Optional blinded ablation

Run this only when requested and feasible. For skill-specific evaluation, reuse the baseline and independent-review guidance in `../../flex-skill-creator/references/evaluation-and-iteration.md`.

1. Select one or two representative real tasks, objective rubrics, and automated probes. Pre-register the pruning rule, including required score improvement and probe regressions, before any run.
2. Prepare clean, isolated states that differ only in the text under test: A with full instructions and skills, B with domain-only instructions, and C with minimal root instructions and no skills or extra docs. Define precisely what each contains and ensure runtime-injected instructions do not invalidate the comparison. Run three fresh independent replicates per condition.
3. Audit raw transcripts for actual file opens and distinguish them from instructions injected into the prompt. Flag access to other runs, sibling branches, or git history that could leak condition information; exclude or rerun contaminated results.
4. Strip condition identifiers, branch names, commit hashes, and agent notes from diffs and artifacts. Grade those artifacts with automated probes and an independent judge model from another vendor; counterbalance pairwise order. Report individual scores, medians, probe results, contamination, and the pre-registered decision.

If independent runs, isolation, transcript evidence, automated probes, or a different-vendor judge are unavailable, state exactly what is missing. A reduced or self-reviewed comparison may be reported with its actual method and limitations, but is not a completed blinded ablation and cannot justify a claimed ablation-based deletion.
