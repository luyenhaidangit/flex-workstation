# Logging Pattern Gate

Required when creating a service or changing its host, configuration or operational behavior.

When creating a service or updating a backend service's host, configuration, or
operational behavior, logging review is a required design gate:

1. Select one or more current repository services as canonical examples and read the
   source configuration, not generated `bin/` output. Prefer the closest service with
   the same hosting and deployment model; if examples disagree, record the conflict
   and follow the explicit repository/template rule.
2. Verify the complete path, not just application code:
   `host bootstrap → structured logger → sink/transport → collector or Logstash →
   Elasticsearch/index or other approved backend`.
3. Match the current pattern for `service.name`, environment/host fields, trace/span
   correlation, exception fields, minimum levels, batching/backpressure, local
   fallback, and graceful `Log.CloseAndFlush()`/shutdown behavior.
4. For centralized logging, verify the sink is actually present in `WriteTo`, the
   endpoint is configuration-driven or deliberately fixed by the repository pattern,
   credentials are secret-safe, and the target is reachable from the service's real
   process/container network. A package listed in `csproj` or `Using` alone does not
   count.
5. Check the receiving route and index naming. Confirm the collector can preserve or
   derive the service identity so a new service cannot silently fall into another
   service's default index.
6. Confirm safe telemetry: no tokens, credentials, authorization headers, connection
   strings, raw sensitive bodies, or unbounded high-cardinality payloads. Log once at
   the handling boundary and keep useful error context plus correlation identifiers.

For a service creation or backend update, Phase 4 must include at least a static
configuration check and a runtime smoke check when the logging infrastructure is
available. If the service was not restarted or the backend/index was not queried,
report logging as configured-but-unverified rather than claiming end-to-end delivery.
