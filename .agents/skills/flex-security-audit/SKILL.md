---
name: flex-security-audit
description: Conduct read-only security audits and threat reviews across Flex .NET services, Angular frontend, database migrations, and Nginx/OpenBao/Kubernetes infrastructure. Use when auditing code or configuration for OWASP vulnerabilities, auth/RBAC flaws, multi-tenant isolation leaks, prompt-injection or tool-boundary risks in AI agents, secret exposure, or pre-production security readiness. Not for general maintainability reviews (use flex-codebase-architect), live server outage diagnosis (use flex-prod-troubleshooting), or applying infrastructure changes directly (use flex-devops-engineering after audit approval).
---

# Flex Security Audit

## Overview

Perform an evidence-driven, read-only security review tailored to the Flex ecosystem:
.NET microservices (`flex-auth-service`, `flex-api-gateway`, `flex-agent-service`,
`flex-exchange-service`), Angular client (`flex-microfrontend`), Liquibase SQL
migrations (`flex-database`), and runtime infrastructure (`flex-environment`,
`flex-k8s`, `flex-jenkins`).

This skill is **analysis-only by default**. It identifies concrete attack paths,
ranks them by exploitability and impact, and proposes minimal remediations. Do not
edit source or infrastructure files during an audit unless the user explicitly approves
specific findings afterward.

## When to Use

- Before releasing a sensitive feature (auth, RBAC, tenant isolation, order matching,
  external integrations, ingress/TLS/WAF changes)
- When reviewing a service, PR, or config for OWASP Top 10, secret leaks, or privilege
  escalation
- When auditing `flex-agent-service` for prompt injection, cross-tenant data leakage,
  or unsafe tool execution boundaries
- When checking `flex-environment` (Nginx, OpenBao) or `flex-k8s` manifests for
  hardening gaps

Do not use for:
- General code complexity, duplication, or refactoring reviews (`flex-codebase-architect`)
- Diagnosing a live 5xx/outage on a remote server (`flex-prod-troubleshooting`)
- Executing deployment or infrastructure fixes directly (`flex-devops-engineering`)

## Core Process

### 1. Define scope and threat surface

1. Identify target repo(s) via `flex-repo-scope` (do not scan unrelated repos).
2. Name the assets at risk (credentials, JWTs, tenant data, order state, secrets,
   cluster privileges) and the trust boundaries crossed (public internet → Nginx →
   Gateway → internal services → DB / OpenBao / LLM providers).
3. Load `references/flex-security-checklist.md` for the specific layers in scope.

### 2. Inspect actual code and configuration

1. Read the real entrypoints, middleware, auth attributes, query builders, HTTP
   interceptors, Nginx configs, and K8s manifests — never infer security posture from
   documentation or skill descriptions alone.
2. Trace concrete data flows from untrusted input (HTTP headers, query/body, JWT
   claims, SignalR hub args, LLM tool outputs) to sensitive sinks (SQL, auth checks,
   tenant filters, file paths, redirects, logs, external HTTP calls).
3. Check negative controls explicitly: verify that authentication, authorization,
   tenant scoping, rate limits, and secret redaction are actually enforced, not merely
   configured and bypassed.

### 3. Classify findings by exploitability and impact

Only report a finding when backed by a concrete file path, line range, and realistic
exploit or failure path. Separate **confirmed vulnerabilities** from **unverified
hardening gaps** (where runtime config outside the repo could mitigate or worsen it).

Severity scale:
- **Critical** — unauthenticated RCE/auth bypass, cross-tenant data breach, hardcoded
  production secret, or privilege escalation to admin/cluster-admin.
- **High** — authenticated horizontal/vertical privilege escalation, SQLi/XSS/SSRF,
  missing tenant filter on sensitive query, or exposed internal secret/admin surface.
- **Medium** — weak security headers/CORS, verbose error/stack leak, missing rate limit
  on auth endpoints, overly broad K8s RBAC/securityContext.
- **Low** — defense-in-depth hardening, minor config hygiene, non-exploitable info leak.

### 4. Report and stop for approval

Present findings ordered Critical → Low using the literal format below. Never print
raw secret values if discovered — mask them and instruct immediate rotation. End by
asking which findings the user wants fixed (and hand implementation to the owning
engineering skill).

## Report Format

Write the report in Vietnamese with diacritics using this exact structure:

```text
Báo cáo kiểm toán bảo mật
- Phạm vi đã kiểm tra: <danh sách repo, file/module chính>
- Giới hạn chưa xác minh: <config runtime/server chưa đọc được, hoặc "không">

Phát hiện (theo mức độ ưu tiên):
1. [<Critical|High|Medium|Low>] [<Đã xác nhận|Chưa xác minh runtime>] <Tiêu đề ngắn gọn>
   - Vị trí: <file:dòng>
   - Đường khai thác / Bằng chứng: <luồng dữ liệu hoặc cấu hình thực tế>
   - Tác động: <tài sản hoặc ranh giới bị ảnh hưởng>
   - Khuyến nghị khắc phục: <thay đổi tối thiểu và cách kiểm chứng>

Tóm tắt: <số lượng theo mức độ; nếu không có phát hiện nào, nêu rõ các bề mặt đã kiểm tra>
Bạn muốn áp dụng những điểm nào?
```

## Common Rationalizations

| Rationalization | Why it's wrong | Correct move |
| --- | --- | --- |
| "This endpoint is behind the API Gateway, so internal auth isn't needed." | Any SSRF, misrouted path, or compromised sibling pod reaches internal services directly. | Verify auth/tenant enforcement at the service boundary, not only at the gateway. |
| "EF Core / Liquibase is used, so SQL injection is impossible." | Raw SQL (`FromSqlRaw`), string-interpolated queries, or dynamic `ORDER BY` still allow injection. | Grep for raw SQL and string concatenation in queries before clearing SQLi. |
| "It's an internal AI agent prompt, not user input." | Retrieved documents, database rows, and tool outputs carry untrusted indirect prompt injection. | Audit tool permissions, tenant scoping, and output validation independently of prompt text. |
| "I'll just fix the quick security issue while auditing." | Unapproved edits mix audit with implementation and bypass domain skill checks. | Report the finding first and wait for user approval before editing. |

## Red Flags

- Reporting theoretical vulnerabilities without reading the actual file and tracing a path
- Printing real tokens, passwords, private keys, or internal server IPs in the report
- Clearing multi-tenant safety without verifying tenant filter enforcement on every read/write path
- Editing code or infra files during a read-only security audit request
- Missing authentication/authorization checks on SignalR hubs, background callbacks, or Swagger/admin routes

## Verification

- [ ] Target repos were scoped intentionally (no blind full-workspace scan)
- [ ] `references/flex-security-checklist.md` was consulted for the layers in scope
- [ ] Every finding cites an exact file/line, concrete exploit path, and minimal remediation
- [ ] Confirmed vulnerabilities are separated from unverified runtime risks
- [ ] No raw secret, token, or private server address appears in the report
- [ ] No files were modified during the audit; ended by asking which findings to apply
