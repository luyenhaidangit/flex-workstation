# Stateful Service Access Patterns

Read when a task decides how people (developers, DBAs, support) reach a database or other stateful service (broker, cache, object store) running in Kubernetes or Docker, or reviews an existing exposure of such a service.

This covers human access. Service-to-service traffic stays on internal discovery (ClusterIP, Compose network); do not route it through any pattern below.

## Service type by role

| Role | Service type | Why |
| --- | --- | --- |
| Database, cache, message broker (PostgreSQL, Redis, Qdrant, RabbitMQ) | `ClusterIP` | Only apps inside the cluster connect; nothing needs to be reachable from outside. |
| Internal microservice called only by other services | `ClusterIP` | End users never talk to it directly; reach it by Service DNS name. |
| HTTP/Web UI or public API | `ClusterIP` behind Ingress or the existing reverse proxy | One controlled entry point for HTTP. |
| A person or external client must reach a stateful service | Keep the `ClusterIP` Service for apps and add a second Service (`NodePort` or `LoadBalancer`) for people | Apps keep the internal DNS name; removing outside access later means deleting one resource. |

Choose the type for the role first; add outside exposure only for a named human use case, with the controls below.

## Why HTTP ingress is not the answer

An Ingress or an HTTP reverse proxy routes HTTP/HTTPS only. A database speaks raw TCP (PostgreSQL 5432), so it needs a TCP path: `port-forward`, a TCP Service (`LoadBalancer`/`NodePort`), a proxy `stream` block, or a tunnel. Pick one deliberately; do not publish the port just to make a client connect.

## Choosing a pattern

| Pattern | How it works | Use for |
| --- | --- | --- |
| Local database per developer | Each dev runs the same engine locally (Compose) and builds schema and seed from the migration repo. No network path needed. | Default for daily coding |
| Stable endpoint (internal `LoadBalancer` or fixed `NodePort`) + VPN or firewall allowlist | The shared dev/staging database has one fixed address and DNS name; only the VPN or office range can reach it. Clients (app, DataGrip) keep one connection string. | Shared dev/staging data; see "NodePort or LoadBalancer" |
| `kubectl port-forward svc/<name> 5432:5432 -n <ns>` | Dev holds a kubeconfig; RBAC limits namespaces and verbs. Nothing is opened on the network, but the session dies on pod restart and must be started by hand. | Ad-hoc debugging, or a stopgap before a stable endpoint exists. Not a daily workflow |
| Bastion / jump host | `ssh -L 5432:<db-host>:5432 <bastion>`; the bastion is the only audited entry point. | Production when the team is small |
| Access broker with SSO (Teleport, Boundary, Cloudflare Access) | Per-person, time-boxed grants with session recording. | Production at scale or when compliance requires audit |
| Public `LoadBalancer`/`NodePort` | Port reachable from the Internet, protected only by allowlist and TLS. | Avoid. Temporary last resort with explicit owner and expiry |

Default: daily coding uses a local database; shared dev/staging use a stable endpoint behind VPN or allowlist; `port-forward` is for ad-hoc debugging; production uses bastion or a broker with a read-only role. Developers do not use production day to day; give each environment its own database. A workflow that needs a person to start a tunnel before every coding session is a sign the stable endpoint is missing.

## NodePort or LoadBalancer for the stable endpoint

Prefer `LoadBalancer` when the cluster has a controller that provides it (cloud, MetalLB, or ServiceLB): the address is independent of any node, health-checked, and survives node replacement. Use a fixed `NodePort` when no controller exists (for example single-node k3s with ServiceLB disabled): pin `nodePort` to a chosen value in the NodePort range, reach it by a DNS name, and restrict it by firewall. Because clients use the DNS name, moving later from `NodePort` to `LoadBalancer` changes only the DNS record.

| | `LoadBalancer` | Fixed `NodePort` |
| --- | --- | --- |
| Needs | A load-balancer controller | Nothing extra |
| Address | Stable IP, independent of nodes | A node IP plus a high port; changes if the node does |
| Fit | Cloud, multi-node, or MetalLB present | Single-node or bare metal without a controller |
| Always required | Firewall allowlist and TLS | Firewall allowlist and TLS (a NodePort is open on every node interface by default) |

Either way the service stays unreachable from outside the allowed range; confirm it with the outside port check below. Opening a new `NodePort` or external port needs the owner's approval in repositories that gate it.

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
