---
name: flex-prod-troubleshooting
description: Diagnoses incidents on remote Flex servers (the shared dev VPS today, production once it exists) with read-only commands first, over SSH or directly when the session already runs on the server, then reporting evidence and proposing a fix. Use when the user reports a server error, outage, 5xx, slow response, unhealthy container, failed deployment, or asks to check logs or state on a Flex server. Not for local workstation environments; infrastructure fixes after diagnosis go to flex-devops-engineering.
---

# Flex Server Troubleshooting

## Overview

Investigate a live server issue by running diagnostic commands on the server: over SSH
(`ssh ...`) from a workstation, or directly when the session already runs on that server. Treat every remote server
as live and shared, whatever its environment label.
Evidence comes first, mutation comes last, and every mutation needs explicit user
confirmation.

SSH setup: Windows host with `~/.ssh/config` aliases named
`flex-prod-<role>` (`C:\Users\<user>\.ssh\config`); the `prod` prefix is a legacy
identifier, not a statement about the server's environment. Real hosts, IPs, users and keys
live only in that file, never in the repo, docs or command output. See
`references/ssh-config.example`.

This skill owns the incident diagnosis procedure. Infrastructure changes that follow
from the diagnosis (Compose, Nginx, Jenkins, rollout) belong to
`flex-devops-engineering`; code or schema fixes belong to the relevant engineering skill.

## When to Use

- A user reports a server error, outage, 5xx, timeout, slow flow, or crashed or
  unhealthy container.
- A deployment just finished and behaves differently from staging.
- The user asks to check logs, disk, memory, service state, or container state on a Flex server.

Do not use for environments on the user's own workstation; use the local tooling directly.

## Core Process

### 1. Establish scope before touching the server

1. Identify symptom, first-seen time, affected service and user impact.
2. Pick the mode. Run `docker ps --format '{{.Names}}'`: if `flex-platform-*` containers are
   listed, the session is on the server itself, so use **on-server mode** (step 2) and skip
   the alias. Do not use this mode for a local Docker Desktop stack on a workstation.
   Otherwise pick the alias from `grep '^Host ' ~/.ssh/config`.
   If no `flex-prod-*` alias exists, stop and point the user to
   `references/server-access-setup.md` (script plus server-side steps) and
   `references/ssh-config.example`; never ask for or write credentials. If the user pastes a password, key or token into the chat anyway, do not use or repeat it, and tell them to rotate it now.
3. Check whether the cause is visible without the server first: recent commits,
   deployment history, repo logs, and the MCP database tools when connected.

### 2. Gather read-only evidence

**On-server mode:** run the same read-only commands below without the `ssh` wrapper. The
`prod-ssh-guard.js` hook does not see them, so nothing classifies them for you: every rule
in this section (bounded output, no streaming, no secrets) still applies, and any command
that is not in the read-only lists needs the user's confirmation first.

**SSH mode:** use one of the forms below so the `prod-ssh-guard.js` hook can classify it:

```bash
ssh -o BatchMode=yes flex-prod-<role> '<one command>'
```

- Agent access is key-only (`BatchMode=yes`). Password authentication is not supported
  for the agent: never accept a password, put one in a command, environment, config
  or file, or bypass the guard. If a connection fails, set up the key with
  `references/server-access-setup.md`. Verify the server's host key through a trusted
  channel before the first connection.
- One simple command per call: no `;`, `&&`, pipes, redirects or `$(...)`. Bound
  output (`--tail 200`, `--since 30m`, `-n 200`).
- Preferred order: `docker ps` → `docker logs --tail 200 <name>` → `systemctl status
  <svc> --no-pager` → `journalctl -u <svc> -n 200 --no-pager` → `df -h`, `free -m`,
  `uptime` → `tail -n 200 /var/log/<file>`.
- For k3s workloads: `kubectl get pods -A` → `kubectl get endpoints` (a Service with no
  endpoints explains a 504) → `kubectl logs <pod> --tail=50` → `kubectl describe pod <pod>`
  (prints container env: mask any secret). Probe reachability from the server with
  `curl -m 8 -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:<port>/`.
- Never stream (`-f`, `--follow`). Never read `.env`, key files or secret stores; do
  not `docker inspect` without need, because it prints environment variables.
- Do not prefix env vars or pipe the ssh command: the hook rejects it. Keep the remote
  command as one quoted argument (e.g. `'tail -n 200 /var/log/syslog'`); Git Bash does
  not rewrite paths inside it.
- If a secret appears in output, do not repeat it in the report; mask it.

### 3. Form a hypothesis from evidence

State the timeline, the failing component, the evidence line that supports it, and what
would disprove it. Test a competing hypothesis with one more read-only command before
proposing a fix. Do not guess from a single log line.

### 4. Propose, then act only with confirmation

- Restart (`docker restart`, `systemctl restart`) is allowed only after the user
  confirms the exact service. The hook will prompt; still explain impact and
  rollback first.
- Anything beyond restart (deploy, config edit, delete, DB write, rollback) is out of
  scope: present the plan and hand it to the user or to `flex-devops-engineering`.
- After any mutation, re-check health and logs, then report observed results.

### 5. Report

Write the report in Vietnamese with diacritics, in this exact shape (state "không" if
nothing was done on the server):

```text
Báo cáo sự cố
- Triệu chứng: <mô tả, thời điểm>
- Bằng chứng: <lệnh và dòng log chính, đã che secret>
- Nguyên nhân: <đã xác nhận | nghi ngờ>
- Hành động đã làm trên server: <không | liệt kê>
- Đề xuất tiếp theo và rủi ro còn lại: <...>
```

## Common Rationalizations

| Rationalization | Reality |
| --- | --- |
| "Restarting will probably fix it." | It destroys in-memory evidence and may hide the cause. Collect logs first. |
| "I'll chain commands to save calls." | Chained commands bypass the read-only classification and escalate to a prompt. Run them one by one. |
| "`cat .env` shows the config quickly." | It exposes secrets into the transcript. Ask the user for the specific non-secret value. |
| "`docker logs -f` will show the next error." | It never returns and blocks the session. Use `--since` and re-run. |
| "The hook allowed it, so it is safe." | The hook is a guardrail, not the boundary. The server user must be least-privilege. |

## Red Flags

- Running a mutating command on a server without explicit user confirmation.
- Real hostname, IP, user or key path written to a repo file or printed in the report.
- Streaming or unbounded log output.
- Root cause stated as fact with a single log line as evidence.
- Report claiming "fixed" without post-action health and log verification.
- The alias uses `root`: the hook is then the only guard. Treat it as temporary and move
  to a least-privilege user (`references/server-access-setup.md`).

## Verification

- [ ] Symptom, time window and target service were stated before the first server command.
- [ ] In SSH mode, every ssh call used the standard `ssh flex-prod-<role> '<cmd>'` form.
- [ ] Only read-only commands ran, apart from confirmed restarts.
- [ ] No secret was read, repeated or written to a file.
- [ ] Root cause is backed by evidence and a competing hypothesis was considered.
- [ ] Any server mutation is listed in the report with before and after health.
