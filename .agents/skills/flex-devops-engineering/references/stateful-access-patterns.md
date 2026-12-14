# Stateful Service Access Patterns

Read when a task decides how people (developers, DBAs, support) reach a database or other stateful service (broker, cache, object store) running in Kubernetes or Docker, or reviews an existing exposure of such a service.

This covers human access. Service-to-service traffic stays on internal discovery (ClusterIP, Compose network); do not route it through any pattern below.

## Why HTTP ingress is not the answer

An Ingress or an HTTP reverse proxy routes HTTP/HTTPS only. A database speaks raw TCP (PostgreSQL 5432), so it needs a TCP path: `port-forward`, a TCP Service (`LoadBalancer`/`NodePort`), a proxy `stream` block, or a tunnel. Pick one deliberately; do not publish the port just to make a client connect.

## Choosing a pattern

| Pattern | How it works | Use for |
| --- | --- | --- |
| `kubectl port-forward svc/<name> 5432:5432 -n <ns>` | Dev holds a kubeconfig; RBAC limits namespaces and verbs. Nothing is opened on the network. | Early dev/staging, small team, ad-hoc debugging |
| VPN + internal TCP Service | Dev joins a VPN (WireGuard, Tailscale, OpenVPN); the Service is reachable only from the VPN range, enforced by firewall/bind address. | Standard enterprise choice for dev and staging |
| Bastion / jump host | `ssh -L 5432:<db-host>:5432 <bastion>`; the bastion is the only audited entry point. | Production when the team is small |
| Access broker with SSO (Teleport, Boundary, Cloudflare Access) | Per-person, time-boxed grants with session recording. | Production at scale or when compliance requires audit |
| Public `LoadBalancer`/`NodePort` | Port reachable from the Internet, protected only by allowlist and TLS. | Avoid. Temporary last resort with explicit owner and expiry |

Default: dev/staging use `port-forward` first, then VPN; production uses bastion or a broker with a read-only role. Developers do not use production day to day; give each environment its own database.

## Pitfall: "internal" LoadBalancer is not automatically internal

On k3s and bare metal there is no cloud load balancer. The bundled ServiceLB (klipper) or MetalLB publishes the Service on node IPs, so a `LoadBalancer` or `NodePort` can be reachable from anywhere the node is reachable. Docker-published ports also bypass `ufw`. Treat the Service as internal only after confirming one of:

- the provider/network firewall admits only the VPN or office range to that port, or
- the Service binds to a VPN/private interface address only.

Prove it from outside the allowed range with `nc -zv -w 5 <node-ip> <port>` expecting `timed out`; an "it should be closed" claim is not a verification.

## Rules that apply to every pattern

- One account per person, not the shared application user. Grant roles, not superuser; production defaults to a read-only role, and write access is granted temporarily.
- Restrict at the network layer too: a `NetworkPolicy` that admits only the application namespace and the access path (VPN/bastion range) to the database port.
- Authentication `scram-sha-256` (no `trust`); TLS on, clients using `sslmode=verify-full` where certificates are available.
- Credentials come from the secret store, never from source, chat, or shared notes; prefer short-lived credentials where the store supports them.
- Enable connection and statement auditing (for example `pgaudit`) for production so access is attributable.
- When a database operator manages the cluster, use its read-write and read-only Services rather than hand-built ones.
- Record the chosen pattern, the allowed ranges, and who approves access in the repo's operations docs.
