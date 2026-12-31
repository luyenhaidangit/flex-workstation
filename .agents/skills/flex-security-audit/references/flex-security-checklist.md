# Flex Security Audit Checklist

Load only the sections matching the repos in scope.

## 1. .NET Services & Auth (`flex-auth-service`, `flex-api-gateway`, `flex-exchange-service`)

- **Authentication & JWT**: Signature validation (`ValidateIssuerSigningKey`, `ValidateIssuer`, `ValidateAudience`, `ValidateLifetime`), no `alg=none`, short-lived access tokens, refresh token rotation and revocation, signing key sourced from env/OpenBao (never hardcoded in `appsettings*.json`).
- **Authorization**: Default-deny posture (`FallbackPolicy` or explicit `[Authorize]`), role/policy checks on every state-changing endpoint, protection against IDOR (verify resource ownership, not just authenticated identity).
- **Gateway (`flex-api-gateway`)**: Upstream header stripping/overwriting (prevent client spoofing `X-Forwarded-*`, `X-Tenant-Id`, `X-User-Id`), path traversal normalization, rate limiting on login/token endpoints, no unintended exposure of internal/metrics/Swagger endpoints.
- **Order/Matching (`flex-exchange-service`)**: Input bounds (negative/zero quantity or price, decimal overflow), race conditions or lock bypass on in-memory order book state, idempotency on order submission/cancellation.
- **Error & Logging Hygiene**: No stack traces or internal exception details in production responses; no logging of `Authorization` headers, passwords, JWTs, or PII.

## 2. Multi-Tenant AI Agent Runtime (`flex-agent-service`)

- **Tenant Isolation**: Every DB query, cache key, SignalR group, and background job carries and enforces `TenantId` from verified auth context (never trusting client-supplied tenant IDs without membership validation).
- **Prompt Injection & Tool Boundaries**: Untrusted text (user prompts, retrieved docs, external API responses) cannot escalate tool privileges, read other tenants' data, or trigger destructive actions without deterministic authorization checks outside the LLM.
- **SignalR Security**: Hub methods require `[Authorize]`, token transport avoids leaking long-lived secrets in logs, group join/leave validates tenant/user membership.
- **Outbound Calls (SSRF)**: Any user- or agent-supplied URL is allowlisted or blocked from private/link-local/metadata IP ranges (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.169.254`, internal cluster DNS).

## 3. Angular Frontend (`flex-microfrontend`)

- **XSS**: Avoid `bypassSecurityTrust*` (`DomSanitizer`) and `[innerHTML]` with untrusted data; inspect rich-text editors (e.g. CKEditor) for sanitization.
- **Token & Session Handling**: Check how tokens are stored (`localStorage` vs `HttpOnly` cookie), cleared on logout/401, and attached by `AppHttpInterceptor` (avoid leaking tokens to third-party origins).
- **Client-Only Guards**: Treat route guards and hidden buttons as UX only — verify the corresponding backend API enforces the same permission.
- **Sensitive Data Exposure**: No API keys, internal URLs, or debug bypass flags in `environment*.ts` or production builds.

## 4. Database & Migrations (`flex-database`)

- **SQL Injection**: Inspect dynamic SQL in functions/procedures and raw SQL in .NET services (`FromSqlRaw`, `ExecuteSqlRaw`, Dapper string interpolation).
- **Least Privilege & Seed Data**: No default weak admin passwords in production seed changesets; verify schema grants do not over-privilege application DB users.

## 5. Infrastructure & CI/CD (`flex-environment`, `flex-k8s`, `flex-jenkins`)

- **Secrets Management**: Secrets come from OpenBao / `ExternalSecret` / Jenkins credentials — never committed plaintext in YAML, `.env`, `Jenkinsfile`, or Dockerfiles.
- **Nginx & Ingress**: TLS configuration, HSTS/CSP/`X-Frame-Options`/`X-Content-Type-Options`, request body size limits, rate limiting on auth routes, internal admin tools (Jenkins, OpenBao, Portainer) not exposed publicly without strong access control.
- **Kubernetes (`flex-k8s`)**: `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem` where feasible, dropped Linux capabilities, resource limits, minimal RBAC `ServiceAccount`, NetworkPolicy boundaries.
- **CI/CD (`flex-jenkins`)**: No credential echo in build logs, pinned base images/actions, no untrusted PR code executing with production deploy credentials.
