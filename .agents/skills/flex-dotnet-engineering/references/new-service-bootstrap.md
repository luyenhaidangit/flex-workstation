# Bootstrap a New Service

Read before creating a service or restructuring an existing one.

Use the executable scaffold at [`templates/clean-architecture-service`](../templates/clean-architecture-service) as the starting point for a new ASP.NET Core service. The scaffold contains `.template` source files with `{Company}`, `{Service}`, `{company}`, and `{service}` placeholders and a `render.ps1` script for safe copy-and-substitute generation. Keep [`templates/clean-architecture-template.md`](../templates/clean-architecture-template.md) as the architecture rationale and review checklist; it is not a substitute for the code scaffold.

The scaffold's `src/{Company}.{Service}.Api/Logging/` directory is the reference code
sample for service logging. Reuse its shape and update only repository-approved
differences: `SeriLogger.cs` owns logger construction, `LogFields.cs` owns stable
field names, `EcsLogEnricher.cs` adds correlation and safe exception fields, and
`serilog.json` owns Console/file/HTTP sink configuration. Do not create a second
logging sample elsewhere in the skill; keep this scaffold and the live repository
pattern aligned when either changes.

When creating a new service or restructuring an existing one, apply this short checklist:

1. Choose the service identity and project names first: `{Company}.{Service}.Domain`, `{Company}.{Service}.Api` or `{Company}.{Service}.Worker`, and add `Infrastructure` or `Application` only when their boundaries are real.
2. Create the solution at the repository root with `src/` and `tests/`; keep project paths and namespaces identical to the chosen names.
3. Centralize SDK defaults, package versions, formatting, and package sources at the repository root. Pin the SDK with `global.json` when reproducible local and CI builds matter.
4. Add focused domain tests and at least one boundary/integration test for an API or worker. For ASP.NET Core integration tests, expose `public partial class Program;` when `WebApplicationFactory<Program>` is used.
5. Add CI before the first feature is merged and verify with `dotnet restore`, `dotnet build --configuration Release`, `dotnet test`, and `git diff --check`.
6. Establish logging before the service is considered operational: reuse the approved
   repository pattern, configure structured service identity and correlation, retain
   a safe local/console fallback, and verify delivery to the configured collector and
   backend when those dependencies are available.
