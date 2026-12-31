# FLEX Backend & Realtime Naming Convention

Read this reference during Phase 2 (Design) or final review in `flex-dotnet-engineering`
whenever a .NET task creates, renames, exposes, or changes the responsibility of classes,
methods, DTOs, commands, queries, events, endpoints, repositories, services, providers,
configuration, or realtime contracts.

## Overview

Ensure names communicate what a component represents, which responsibility it owns, and
how it fits the existing backend architecture. Treat casing and language style as the
lowest-priority checks; a correctly cased name is still wrong when it misrepresents the
domain or responsibility.

Naming review is a design quality gate. Do not rename public APIs, wire events, database
objects, or persisted types for preference alone; identify compatibility impact and
require an explicit migration decision for breaking changes.

## Core Process

### 1. Identify the symbol

Determine what is being named:

- domain concept, entity, value object, enum, or exception;
- class, interface, record, method, property, variable, parameter, or constant;
- controller, endpoint, command, query, handler, DTO, repository, service, provider,
  factory, or configuration;
- integration event, realtime event, group, channel, or wire contract.

Never recommend a name before identifying the symbol's role.

### 2. Determine responsibility

Describe the symbol's actual primary responsibility in one sentence. Inspect its call
path and contents rather than trusting its current name.

If one symbol has several unrelated responsibilities, report the abstraction problem
before proposing a rename. A better name cannot repair a class that should be split.

### 3. Determine domain vocabulary

Search the bounded context and affected feature for canonical terms. Prefer vocabulary
already used consistently by the project over personal preference.

Do not introduce synonyms for one concept without a semantic reason. Terms such as
`Conversation`, `ChatRoom`, `Thread`, and `ChatSession` may coexist only when the domain
distinguishes them.

### 4. Inspect existing conventions

Search nearby and sibling code for equivalent roles and naming patterns:

- `*Command`, `*Query`, `*Handler`, `*Request`, and `*Response`;
- `*Repository`, `*Provider`, `*Mapper`, `*Validator`, and `*Options`;
- event names, error codes, configuration keys, namespaces, and folders;
- realtime method, event, group, and channel names.

Existing consistent project conventions take precedence over generic preferences. If the
convention is inconsistent or misleading, report the inconsistency instead of silently
copying it.

### 5. Evaluate semantic correctness

Check whether the name describes the symbol's actual meaning:

- Classes use a precise noun or role: `MessageRepository`, `TokenProvider`, `RealtimeConnectionManager`.
- Methods use an action and object: `CreateMessage`, `FindConversation`, `ValidateAccess`, `MarkAsRead`.
- Booleans read as propositions: `IsActive`, `HasPermission`, `CanSendMessage`, `ShouldReconnect`.
- Collections are plural unless the collection type is business-significant: `messages`, `conversationIds`, `connectedUsers`.
- Generic suffixes such as `Manager`, `Service`, `Helper`, `Utils`, `Common`, `Processor`, and `Handler` require a responsibility-based justification; they are not automatic errors.

### 6. Evaluate architectural role

Use names that distinguish intent from fact:

- Commands express intent: `SendMessageCommand`, `CreateConversationCommand`.
- Queries express information retrieval: `GetConversationQuery`, `SearchMessagesQuery`.
- Events express facts that already happened: `MessageCreated`, `AgentAssigned`, `ConversationClosed`.
- Realtime or integration wire names follow the existing contract. Prefer fact-oriented names such as `message.created` only when the contract and project convention support them.
- DTO names identify transport purpose: `CreateMessageRequest`, `MessageResponse`, `MessageCreatedPayload`.
- A repository, provider, validator, mapper, or service name must match the responsibility it actually owns.

Do not rename a public route, event, Hub method, queue key, or serialized field solely to
satisfy this reference. Record compatibility impact and propose a migration or alias when
a rename is genuinely required.

### 7. Report recommendations

Use this format for each naming finding:

```text
Current name: [name]
Symbol type: [type and architectural role]
Responsibility: [what it actually does]
Issue: [semantic, architectural, ambiguity, or style problem]
Severity: [ERROR | WARNING | SUGGESTION]
Recommended name: [name]
Reason: [why the recommendation is more accurate]
Alternatives: [only when meaningful]
Compatibility impact: [none, internal, or public-contract migration required]
```

`ERROR` means semantic or architectural mismatch. `WARNING` means ambiguous or misleading
naming. `SUGGESTION` means style or consistency improvement without behavior impact.

## Realtime Naming

Realtime contracts — Hub methods, wire events, channel names, and payload records —
follow dedicated conventions that differ from general C# naming. Apply this section
whenever a symbol belongs to the realtime surface.

### The four-layer separation

| Layer | Direction | Convention | Example |
| --- | --- | --- | --- |
| Command | Client → Server | `<resource>.<verb>` (dot) or `PascalCase` Hub method | `message.send` / `SendMessage` |
| Event | Server → Client | `<resource>.<past-tense-event>` (lowercase dot) | `message.created` |
| Group / Channel | Routing | `<resource>:<id>` (colon) | `conversation:123` |
| Payload | Data | `<EventName>Payload` (PascalCase) | `MessageCreatedPayload` |

**Command = intention. Event = fact.** The same business flow produces both:
`message.send` (command) causes `message.created` (event). These are never the same string.

### Event names

Events describe what already happened in the domain, not what the server is transmitting.
Use **lowercase dot-separated** format, past tense or state-completed form:

```text
message.created     message.edited      message.deleted     message.read
conversation.created                    conversation.updated
member.joined       member.left
typing.started      typing.stopped
presence.changed    agent.status.changed
```

- **Name events after the business fact, not the receiver.** Avoid `receiveMessage`, `incomingMessage`, `messageForAdmin`, `directMessage`, `senderMessage` → map to `message.created`.
- **Do not embed transport technology in event names.** Avoid `signalRMessage`, `socketMessage`, `websocketNotification`, `hubMessage`, `pushMessage` → map to `message.created`.
- **Prefer domain-specific events over generic CRUD** (`order.paid`, `order.cancelled`, `ticket.assigned`, `message.recalled` over `order.updated`, `ticket.changed`). Reserve `*.changed` for generic state synchronization.

### Command names

Commands express client intent. In C# use **PascalCase** Hub method names, or **lowercase dot** form for cross-language consistency (`SendMessage` / `message.send`, `JoinConversation` / `conversation.join`). Choose one form per project and do not mix.

### Group and channel names

Use **`<resource>:<id>`** with a colon separator (`conversation:123`, `user:admin`, `agent:456`, `tenant:abc`; multi-level: `tenant:abc:conversation:123`). Do not reuse dot-separated event format for groups.

### Payload names

Derive the record name from the event name in PascalCase with the `Payload` suffix (`message.created` → `MessageCreatedPayload`). Populate any `Type` discriminator from the same constant used in `SendAsync`, never an inline string literal.

### Namespace for large systems

When bounded contexts share a Hub or broker, use a three-part pattern (`<domain>.<resource>.<past-tense-event>`, e.g. `chat.message.created`, `support.ticket.assigned`). Do not exceed three levels without a strong reason.

### Centralizing constants

Define one constants class per project surface (e.g. `RealtimeEvents.Message.Created = "message.created"`) and mirror the exact same string values in the frontend `RealtimeEvents` object. Never scatter duplicate inline literals.

## Verification Checklist

- [ ] Symbol type and primary responsibility are explicitly identified before recommending a name.
- [ ] Domain vocabulary and sibling conventions were searched; no unnecessary synonym was introduced.
- [ ] Semantic and architectural role were checked before casing/style.
- [ ] Public-contract compatibility was assessed before recommending any rename.
- [ ] Realtime symbols (when in scope) separate Command, Event (past-tense dot), Group (`<resource>:<id>`), and `<EventName>Payload`, with no transport/receiver qualifiers and shared BE/FE constants.
