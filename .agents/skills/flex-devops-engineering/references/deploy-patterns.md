# Deploy Script Patterns

Read when a task adds, changes, or reviews how a pipeline deploys to a server: a Jenkinsfile stage, a GitHub Actions deploy job, a `deploy.sh`/`restart.sh`, or an SSH step.

## Where deploy logic lives

| Logic | Put it | Why |
| --- | --- | --- |
| 1-5 plain lines (`docker compose pull && docker compose up -d`) | Inline in the pipeline file | Short enough to review in place; no extra file to keep in sync |
| Branching, loops, variables, backup before deploy, health wait | A script in the repo (`scripts/`, `setup/`), called by the pipeline | Reviewable in a PR, lintable and runnable locally, portable across CI tools, and avoids Groovy/Bash `$var` escaping |
| A script that exists only on the server | Not acceptable as the source of truth | Hand edits are invisible (configuration drift), and a rebuilt or rolled-back server loses them |

If an existing deploy script lives only on a server, the first step is to commit it to the repo, then make the pipeline run the committed copy. Do not extend the server-only copy.

## Script checklist

- Starts with `set -euo pipefail`; quotes variables and paths; non-interactive.
- Safe to rerun: a second run after a half-finished first run converges instead of failing or duplicating resources. Offer a `--check` (read-only) mode when the script changes host state.
- Targets named services or paths explicitly; no wildcard or broad cleanup.
- Passes `shellcheck` locally before it is wired into a pipeline.
- Keeps host-side logic minimal: the server runs the repo's script, it does not carry its own divergent logic.

## SSH from CI to a server

- Giving the pipeline a full shell with a powerful key means a leaked CI credential exposes the host. Prefer a dedicated low-privilege account whose key can run only fixed commands (a launcher with an allowlisted argument, for example `reload` or `recreate`) that executes the committed script.
- Scope the key per job, keep it in the CI secret store, and never print it.
- To run a repo script without copying it first, the pipeline may stream it: `ssh <host> 'bash -s' < scripts/deploy.sh`. Prefer the launcher pattern when the job needs privileges beyond the SSH user.
- Report what ran on the target. A green pipeline that only executed the SSH command is not proof the service is healthy; check health afterward (see Core Process, step 7).

## CI versus CD

- CI builds, tests, and pushes an immutable image. It does not touch a server.
- Deploy is a separate, serialized step that pulls a known version or digest.
- Where Flex already runs k3s with Argo CD, deploy there by updating the manifest repo, not by SSH. Introduce Ansible or another tool only if the user asks for it and justifies the change.

## Flex wiring (this repo only)

Verified in `flex-environment`: Jenkins jobs in `mounts/jenkins/jobs/infra.groovy` fetch their Jenkinsfile from Git and call host launchers installed by `setup/05-init-host-ops.sh` (`flex-git-pull`, `flex-nginx-deploy` with `reload|recreate`, `flex-host-ops` with `check|apply`, `flex-openbao-sync`). The account `flex-ops` has no root shell, and each launcher runs a script from the repo clone. When adding a deploy action, extend this launcher pattern and the repo script rather than adding a server-local script. Launchers are installed by hand once; later script changes are applied through the job.
