# Bootstrap Mode

Read when no sibling code exists to copy: new project, new module, or first client for an external API.

Run these in order *before* writing implementation code. The output is a
**Bootstrap Plan** (see Output Format).

1. **Name the boundaries first.** What are the 2–5 top-level concerns, and what
   is each one's single responsibility? If you cannot name a boundary's job in
   one phrase, it isn't a boundary yet.

2. **Decide the layer split and write it down.** Which package/namespace holds
   contracts (interfaces + data shapes), which holds implementations, which
   holds wiring. Domain code should be able to compile without the transport or
   SDK layer present — if it can't, the split is wrong.

3. **Fix the naming scheme once.** Method naming, async suffixes, file-per-type
   vs grouped, test file location and naming, error type naming. Write one
   example of each and make every subsequent file match it. Inconsistency
   introduced in week one is permanent.

4. **Identify seams before the first implementation.** Anything non-deterministic
   or externally owned — clock, network, DB, third-party SDK, credentials — gets
   an interface now, because retrofitting a seam after ten call sites exist is
   expensive and always gets deferred.

5. **Decide the error model before the first call site.** What exception/result
   type crosses the boundary, what information it carries, and how a caller
   distinguishes *retryable* from *fatal* from *needs-reauth*. This must exist
   before the first unit ships, not after — every retry, circuit-breaker and
   alerting decision upstream depends on it, and code written against a
   structureless error type has to be rewritten, not patched.

6. **Write the second unit before declaring the pattern good.** One unit proves
   nothing. The second reveals what was accidental in the first; fold the shared
   plumbing out then (see the standing exception above).

7. **Record the conventions where the next person will find them** — a short
   README beside the code, not a commit message. Include: the layer map, the
   naming rules, what is deliberately not implemented yet.

For building clients against an external API or SDK — including LLM/AI
providers — read `integration-clients.md`; it turns the above into a
concrete checklist and lists the failure modes specific to that shape of work.
