# Unified Chat Architecture – Kiến trúc Chat thống nhất cho Flex Workspace

Sau khi kiểm tra lại source code hiện tại trên GitHub, tôi đề xuất triển khai **Unified Chat Architecture theo hướng dùng chung một Chat Engine, phân tách định danh người dùng, đối tượng hội thoại, chính sách sử dụng và cơ chế thực thi AI**.

Kiến trúc này sẽ kế thừa trực tiếp Guest Chat đã triển khai, giữ nguyên nền tảng Clean Architecture của `flex-agent-service` và PostgreSQL hiện tại.

Mục tiêu dài hạn là để Flex có thể phát triển thành một AI Workspace tương tự các nền tảng Chat AI hiện đại mà không phải xây dựng lại luồng xử lý mỗi khi bổ sung một loại người dùng hoặc Agent mới.

---

# 1. Mục tiêu kiến trúc

## 1.1. Các nghiệp vụ cần hỗ trợ

| Nghiệp vụ | Guest | User | Workspace User |
|---|:---:|:---:|:---:|
| Chat với Mây | ✅ | ✅ | ✅ |
| Chat với Published Agent | ✅ | ✅ | ✅ |
| Lưu lịch sử hội thoại | Tạm thời | ✅ | ✅ |
| Đồng bộ nhiều thiết bị | ❌ | ✅ | ✅ |
| Chuyển lịch sử khi đăng nhập | ✅ | — | — |
| Lựa chọn AI Model | Giới hạn | ✅ | Theo quyền |
| Tạo Agent riêng | ❌ | ✅ | ✅ |
| Upload tài liệu | Giới hạn | ✅ | ✅ |
| AI Memory | Trong phiên | ✅ | ✅ |
| Knowledge Base | Công khai | Cá nhân | Tổ chức |
| Tool Calling | Giới hạn | Theo quyền | Theo quyền |
| Quản lý quota | Guest | Cá nhân | Tổ chức |
| Chia sẻ hội thoại | ❌ | Có thể | Có thể |

Đây là phạm vi kiến trúc mục tiêu. Không cần triển khai toàn bộ chức năng trong đợt refactor đầu tiên.

## 1.2. Nguyên tắc thiết kế

Tôi đề xuất 8 nguyên tắc xuyên suốt.

1. Một Chat Engine dùng chung cho mọi loại người dùng.
2. Một hệ thống quản lý Conversation và Message.
3. Một cơ chế Streaming thống nhất.
4. Mọi request đều phải xác định được danh tính người thực hiện.
5. Chính sách sử dụng được phân giải động theo từng request.
6. AI Provider có thể thay thế độc lập.
7. Quyền truy cập được kiểm tra tại Backend.
8. Refactor tương thích ngược với Guest Chat hiện tại.

---

# 2. Phân tích kiến trúc hiện tại trong Flex Workspace

## 2.1. Các repository liên quan

| Repository | Vai trò hiện tại | Phạm vi thay đổi |
|---|---|---|
| [flex-workstation](https://github.com/luyenhaidangit/flex-workstation) | Tài liệu và điều phối workspace | Bổ sung tài liệu kiến trúc |
| [flex-microfrontend](https://github.com/luyenhaidangit/flex-microfrontend) | Angular, Public Chat Mây | Tách Chat UI dùng chung |
| [flex-api-gateway](https://github.com/luyenhaidangit/flex-api-gateway) | YARP Gateway | Chuẩn hóa routing và authentication |
| [flex-auth-service](https://github.com/luyenhaidangit/flex-auth-service) | Xác thực tài khoản | Tái sử dụng JWT |
| [flex-agent-service](https://github.com/luyenhaidangit/flex-agent-service) | Agent, Guest Chat, AI | Refactor chính |
| [flex-database](https://github.com/luyenhaidangit/flex-database) | PostgreSQL, Liquibase | Migration bổ sung khi cần |
| [flex-k8s](https://github.com/luyenhaidangit/flex-k8s) | Triển khai Kubernetes | Cấu hình và rollout |
| [flex-ai-gateway](https://github.com/luyenhaidangit/flex-ai-gateway) | FastAPI, Ollama, RAG | Tích hợp ở giai đoạn sau |

## 2.2. Kiến trúc Guest Chat hiện tại

Dựa trên source code trong [Guest Chat implementation](https://github.com/luyenhaidangit/flex-agent-service/commit/2bd87291517e8731279877ae86b4bee1906678be), hệ thống hiện tại có luồng xử lý sau.

```mermaid
flowchart TB
    USER["Guest User"] --> UI["Public Chat Page Component"]

    UI --> CLIENT["GuestChatApiService"]
    CLIENT --> GW["Flex API Gateway - YARP"]

    GW --> MW["GuestOriginValidationMiddleware"]
    MW --> FILTER["GuestSessionAuthenticationFilter"]

    FILTER --> SESSION["GuestSessionService"]
    SESSION --> REDIS[("Redis")]

    FILTER --> CTRL["GuestChatController"]

    CTRL --> PRE["GuestChatStreamService.PrepareAsync"]

    PRE --> QUOTA["RedisGuestQuotaService"]
    PRE --> REPO["GuestChatRepository"]

    QUOTA --> REDIS
    REPO --> DB[("PostgreSQL")]

    PRE --> EXEC["ExecuteStreamAsync"]

    EXEC --> CONTEXT["GuestContextBuilder"]
    EXEC --> REG["InProcessGuestGenerationRegistry"]
    EXEC --> AI["AI Chat Client"]

    REG --> REDIS
    AI --> LLM["Ollama / AI Provider"]

    EXEC --> SSE["SSE Response"]
    SSE --> UI
```

## 2.3. Những thành phần đã triển khai tốt

| Thành phần | Hiện trạng | Đề xuất |
|---|---|---|
| Guest Session | Cookie và Redis Session Store | Giữ lại |
| Origin Validation | Đã có middleware | Mở rộng theo loại xác thực |
| Idempotency | Kiểm tra `clientMessageId` | Mở rộng theo Actor |
| Quota | Redis Lua Script | Tổng quát hóa |
| Streaming | SSE | Giữ lại |
| Stop Generation | CancellationToken và Redis | Giữ và chuẩn hóa |
| Context Builder | Quản lý token và lịch sử | Tổng quát hóa |
| Checkpoint | Lưu nội dung đang streaming | Giữ lại |
| Usage Tracking | Ghi nhận token và chi phí ước tính | Mở rộng |
| Cleanup Worker | Xóa Guest hết hạn | Giữ lại |
| Database | Đã hỗ trợ Guest và User | Tái sử dụng |
| Automated Tests | Đã có nhiều nhóm test Guest | Dùng làm regression test |

## 2.4. Những điểm cần refactor

Trong [GuestChatStreamService.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/HEAD/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs), logic xử lý hiện đang phụ thuộc trực tiếp vào Guest.

Ví dụ.

```csharp
ChatActorTypes.Guest
```

```csharp
command.Session.GuestId
```

```csharp
GuestChatOptions
```

```csharp
GuestContextBuilder
```

Repository hiện tại cũng sử dụng điều kiện truy vấn chuyên biệt.

```csharp
x.GuestId == guestId
&& x.ExpiresAt != null
&& x.ExpiresAt > now
```

Redis Key đang gắn với Guest.

```text
quota:guest:{guestId}:{date}
budget:guest:{date}
chat:lock:{guestId}
```

Nếu giữ nguyên thiết kế này và bổ sung User Chat bằng cách copy source code, phần lớn logic sẽ bị trùng lặp.

Ngoài ra, tôi nhận thấy một số điểm cần xử lý trong đợt refactor.

| Phát hiện | Ảnh hưởng |
|---|---|
| Controller sử dụng `AllowAnonymous` và `RequireGuestSession` | Chưa hỗ trợ linh hoạt JWT và Guest |
| `CreateTurnAsync` truy vấn lại Conversation bằng ID sau bước kiểm tra ban đầu | Cần kiểm tra lại ownership trong giao dịch ghi |
| Context Builder lấy cấu hình Guest | Khó tùy chỉnh theo Agent, User |
| Angular Streaming dùng `fetch()` trực tiếp | Cần chủ động gắn Bearer Token khi User đăng nhập |
| Xử lý lỗi persist cuối stream đang log lỗi rồi tiếp tục | Có nguy cơ báo hoàn thành dù dữ liệu chưa lưu thành công |
| Quota và chi phí gắn với cấu hình Guest | Khó quản lý nhiều gói sử dụng |

---

# 3. Kiến trúc Unified Chat tổng thể

```mermaid
flowchart TB
    subgraph CLIENT["Presentation Layer"]
        PUBLIC["Public Chat Mây"]
        USER["Authenticated Chat"]
        AGENT["Published Agent Chat"]
        WORKSPACE["Workspace Chat"]
    end

    PUBLIC --> GW["Flex API Gateway"]
    USER --> GW
    AGENT --> GW
    WORKSPACE --> GW

    GW --> API["Unified Chat API"]

    subgraph IDENTITY["Identity & Access"]
        API --> RESOLVER["Chat Identity Resolver"]
        RESOLVER --> GUEST["Guest Session"]
        RESOLVER --> JWT["JWT Authentication"]
        GUEST --> ACTOR["Chat Actor"]
        JWT --> ACTOR
    end

    subgraph APPLICATION["Flex.Agent.Application"]
        ACTOR --> TARGET["Chat Target Resolver"]
        TARGET --> AUTH["Chat Authorization"]
        AUTH --> POLICY["Chat Policy Resolver"]
        POLICY --> ORCH["Chat Orchestrator"]

        ORCH --> CONV["Conversation Service"]
        ORCH --> QUOTA["Quota Service"]
        ORCH --> CONTEXT["Context Builder"]
        ORCH --> GEN["Generation Service"]
    end

    subgraph INFRA["Infrastructure"]
        CONV --> PG[("PostgreSQL")]
        QUOTA --> REDIS[("Redis")]
        GEN --> MODEL["Model Gateway"]
        MODEL --> PROVIDER["AI Providers"]
    end

    GEN --> SSE["Streaming Response"]
    SSE --> CLIENT
```

## 3.1. Phân chia trách nhiệm

| Thành phần | Trách nhiệm |
|---|---|
| Chat Identity Resolver | Xác định ai đang thực hiện request |
| Chat Target Resolver | Xác định người dùng đang chat với ai |
| Chat Authorization | Kiểm tra quyền truy cập |
| Chat Policy Resolver | Xác định hạn mức và tính năng được phép |
| Chat Orchestrator | Điều phối toàn bộ vòng đời request |
| Conversation Service | Quản lý hội thoại |
| Message Service | Quản lý tin nhắn |
| Context Builder | Xây dựng dữ liệu gửi AI |
| Quota Service | Kiểm soát hạn mức và chi phí |
| Generation Service | Thực thi quá trình sinh phản hồi |
| Generation Registry | Theo dõi và hủy request đang chạy |
| Model Gateway | Trừu tượng hóa AI Provider |
| Usage Service | Ghi nhận token, chi phí, độ trễ |

---

# 4. Thiết kế Domain Model

Đây là phần quan trọng nhất của kiến trúc.

Tôi đề xuất phân tách thành 6 khái niệm.

```mermaid
flowchart TD
    A["Chat Actor<br/>Ai thực hiện?"]
    B["Chat Target<br/>Chat với ai?"]
    C["Chat Scope<br/>Trong phạm vi nào?"]
    D["Chat Policy<br/>Được phép làm gì?"]

    A --> E["Chat Execution Context"]
    B --> E
    C --> E
    D --> E

    E --> F["Conversation"]
    F --> G["Chat Turn"]
    G --> H["AI Request"]
    G --> I["Messages"]
    H --> J["AI Usage"]
```

## 4.1. Chat Actor

Đại diện cho chủ thể đang thực hiện request.

```csharp
public enum ChatActorType
{
    Guest = 1,
    User = 2
}
```

```csharp
public sealed record ChatActor(
    Guid Id,
    ChatActorType Type
);
```

Ví dụ Guest.

```json
{
  "id": "019fd51b-7eb0-741d-8f94-c1c180b823f9",
  "type": "guest"
}
```

Ví dụ User.

```json
{
  "id": "019fd51b-7eb0-741d-8f94-c1c180b823f8",
  "type": "user"
}
```

Không nên phân loại Actor theo Free, Pro, Admin hoặc Enterprise.

Một User có thể thay đổi gói đăng ký hoặc tham gia nhiều Workspace nhưng vẫn giữ nguyên định danh.

---

## 4.2. Chat Target

Đại diện cho đối tượng mà người dùng đang trò chuyện.

```csharp
public enum ChatTargetType
{
    DefaultAssistant = 1,
    PublishedAgent = 2,
    WorkspaceAgent = 3
}
```

```csharp
public sealed record ChatTarget(
    ChatTargetType Type,
    Guid? AgentId,
    Guid? AgentVersionId,
    Guid? PublicationId
);
```

Ví dụ.

| Người dùng | Chat Target |
|---|---|
| Guest truy cập trang Mây | DefaultAssistant |
| User chat với Mây | DefaultAssistant |
| Guest mở link Agent công khai | PublishedAgent |
| User mở Agent do mình tạo | WorkspaceAgent |

Một cuộc hội thoại sau khi được tạo nên gắn với Target cụ thể. Khi gửi tin nhắn tiếp theo, Backend lấy Target từ Conversation đã lưu.

---

## 4.3. Chat Scope

Xác định phạm vi dữ liệu và quyền truy cập.

```csharp
public enum ChatScopeType
{
    Personal = 1,
    Workspace = 2
}
```

```csharp
public sealed record ChatScope(
    ChatScopeType Type,
    Guid? WorkspaceId
);
```

Ví dụ một User tham gia hai tổ chức.

```mermaid
flowchart TD
    U["User A"] --> P["Personal"]
    U --> W1["Workspace A"]
    U --> W2["Workspace B"]

    P --> C1["Conversation 01"]
    W1 --> C2["Conversation 02"]
    W2 --> C3["Conversation 03"]
```

Các cuộc hội thoại phải được cách ly theo đúng phạm vi dữ liệu.

Giai đoạn đầu có thể chỉ triển khai `Personal`, giữ điểm mở rộng `Workspace` cho các giai đoạn sau.

---

## 4.4. Chat Policy

Đại diện cho các chính sách áp dụng lên request hiện tại.

```csharp
public sealed record ChatPolicy
{
    public required string PlanCode { get; init; }

    public int MaxInputTokens { get; init; }

    public int MaxOutputTokens { get; init; }

    public int MaxContextTokens { get; init; }

    public int DailyRequestLimit { get; init; }

    public int MaxConcurrentRequests { get; init; }

    public int MaxConversations { get; init; }

    public TimeSpan? Retention { get; init; }

    public bool AllowUpload { get; init; }

    public bool AllowMemory { get; init; }

    public bool AllowTools { get; init; }

    public IReadOnlySet<string> AllowedModels
        { get; init; } = new HashSet<string>();
}
```

Cấu hình minh họa.

| Policy | Guest | Free | Pro |
|---|---:|---:|---:|
| Request/ngày | 10 | 50 | 500 |
| Request đồng thời | 1 | 2 | 5 |
| Conversation | 5 | 100 | 1.000 |
| Input Token | 2.000 | 8.000 | 32.000 |
| Output Token | 1.000 | 4.000 | 8.000 |
| Context Token | 8.000 | 32.000 | 128.000 |
| Lưu lịch sử | 24 giờ | 30 ngày | Theo gói |
| Upload | ❌ | ✅ | ✅ |
| Memory | ❌ | Giới hạn | ✅ |
| Tools | ❌ | Giới hạn | ✅ |

Các con số là đề xuất cấu hình ban đầu, không phải giá trị đã xác nhận trong môi trường Flex.

### Cách xác định Policy cuối cùng

```mermaid
flowchart TD
    GLOBAL["Global Policy"] --> RESOLVE["Policy Resolver"]
    PLAN["Subscription Plan"] --> RESOLVE
    WORKSPACE["Workspace Policy"] --> RESOLVE
    AGENT["Agent Policy"] --> RESOLVE
    MODEL["Model Capabilities"] --> RESOLVE

    RESOLVE --> FINAL["Effective Chat Policy"]
```

Ví dụ.

- Gói Pro cho phép output 8.000 token.
- Agent cho phép output 4.000 token.
- Model hỗ trợ output 16.000 token.
- Hệ thống giới hạn output 6.000 token.

Kết quả cuối cùng.

```text
MaxOutputTokens = MIN(8000, 4000, 16000, 6000)
                = 4000
```

Đối với quyền sử dụng tính năng, áp dụng giao của các tập quyền được cấp. Quy định cấm ở cấp hệ thống hoặc Workspace luôn được ưu tiên.

---

## 4.5. Chat Execution Context

Đối tượng được sử dụng xuyên suốt quá trình xử lý request.

```csharp
public sealed record ChatExecutionContext
{
    public required Guid RequestId { get; init; }

    public required Guid ClientMessageId { get; init; }

    public Guid? ConversationId { get; init; }

    public required ChatActor Actor { get; init; }

    public required ChatTarget Target { get; init; }

    public required ChatScope Scope { get; init; }

    public required ChatPolicy Policy { get; init; }

    public required string ModelCode { get; init; }

    public required string TraceId { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }
}
```

Ví dụ sau khi Backend phân giải request.

```json
{
  "requestId": "R001",
  "clientMessageId": "M001",
  "conversationId": "C001",
  "actor": {
    "id": "U001",
    "type": "user"
  },
  "target": {
    "type": "publishedAgent",
    "agentId": "A001",
    "agentVersionId": "V002"
  },
  "scope": {
    "type": "personal"
  },
  "policy": {
    "planCode": "free",
    "maxInputTokens": 8000,
    "maxOutputTokens": 4000
  },
  "modelCode": "default"
}
```

Các ID rút gọn trong JSON chỉ dùng để minh họa.

Đối tượng này được xây dựng phía Backend, tránh để Frontend quyết định các giá trị liên quan đến quyền hạn hoặc quota.

---

# 5. Kiến trúc Authentication và Identity Resolver

## 5.1. Hiện trạng

Controller Guest hiện tại sử dụng cơ chế.

```csharp
[ApiController]
[AllowAnonymous]
[Route("api/chat")]
public sealed class GuestChatController
{
    [HttpPost("stream")]
    [RequireGuestSession(requireEnabled: true)]
    public async Task Stream(...)
}
```

Trong khi đó `flex-agent-service` đã cấu hình JWT Bearer Authentication và Fallback Authorization Policy.

Đây là nền tảng thuận lợi để bổ sung cơ chế xác thực dùng chung.

## 5.2. Kiến trúc đề xuất

```mermaid
flowchart TD
    REQ["HTTP Request"] --> TOKEN{"Có Bearer Token?"}

    TOKEN -->|Có| VALID{"JWT hợp lệ?"}

    VALID -->|Có| USER["User Actor"]
    VALID -->|Không| E401["401 Unauthorized"]

    TOKEN -->|Không| COOKIE{"Có Guest Cookie?"}

    COOKIE -->|Có| SESSION{"Session hợp lệ?"}

    SESSION -->|Có| GUEST["Guest Actor"]
    SESSION -->|Không| EXPIRED["401 Guest Session Expired"]

    COOKIE -->|Không| ANON["Anonymous"]

    USER --> ACTOR["Resolved ChatActor"]
    GUEST --> ACTOR
```

## 5.3. Quy tắc ưu tiên

| Bearer Token | Guest Cookie | Kết quả |
|---|---|---|
| Không | Không | Anonymous |
| Không | Hợp lệ | Guest |
| Hợp lệ | Không | User |
| Hợp lệ | Hợp lệ | User |
| Không hợp lệ | Hợp lệ | 401 |
| Hết hạn | Hợp lệ | 401, thực hiện refresh token nếu hỗ trợ |
| Không | Hết hạn | Guest Session Expired |

**Không tự động chuyển từ JWT không hợp lệ sang Guest.**

Điều này tránh trường hợp người dùng đang chat bằng tài khoản nhưng token hết hạn khiến câu hỏi tiếp theo được lưu sang một phiên Guest khác.

## 5.4. Interface đề xuất

```csharp
public interface IChatIdentityResolver
{
    Task<ChatActor?> ResolveAsync(
        CancellationToken cancellationToken);
}
```

Việc đọc `HttpContext`, JWT và Cookie được đặt tại tầng API hoặc adapter phù hợp để `Application` không phụ thuộc trực tiếp ASP.NET Core.

## 5.5. Chính sách truy cập endpoint

| Endpoint | Anonymous | Guest | User |
|---|:---:|:---:|:---:|
| GET `/api/session` | ✅ | ✅ | ✅ |
| POST `/api/guest/session` | ✅ | ✅ | Theo luồng |
| DELETE `/api/guest/session` | ❌ | ✅ | Khi có phiên Guest |
| GET `/api/conversations` | ❌ | ✅ | ✅ |
| GET `/api/quota` | ❌ | ✅ | ✅ |
| POST `/api/chat/stream` | ❌ | ✅ | ✅ |
| POST `/api/chat/requests/{id}/stop` | ❌ | ✅ | ✅ |
| POST `/api/guest/claim` | ❌ | ❌ | ✅ + Guest Session |
| Quản lý Agent riêng | ❌ | ❌ | ✅ |

### Tại Flex API Gateway

Các route Chat hỗ trợ cả hai loại danh tính có thể tiếp tục cho phép request đi qua YARP với policy `anonymous`, tương tự cấu hình hiện tại.

Tại `flex-agent-service`, áp dụng authorization policy riêng, ví dụ.

```csharp
[Authorize(Policy = "ChatActor")]
```

Policy này phải tích hợp cả JWT và Guest Session Authentication Scheme hoặc cơ chế authorization tương đương.

Endpoint Claim yêu cầu JWT hợp lệ và xác minh bổ sung Guest Session.

---

# 6. Luồng xử lý số 01 — Truy cập trang Chat

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant FE as Angular
    participant GW as API Gateway
    participant API as Agent Service
    participant R as Redis
    participant DB as PostgreSQL

    U->>FE: Mở trang Chat
    FE->>GW: GET /api/session
    GW->>API: Forward request

    alt JWT hợp lệ
        API->>API: Resolve User Actor
        API-->>FE: User profile và policy
    else Có Guest Cookie
        API->>R: Resolve Guest Session
        R-->>API: Guest Session
        API-->>FE: Guest profile và policy
    else Chưa có danh tính
        API-->>FE: Anonymous
    end

    opt Có Actor
        FE->>API: GET /api/conversations
        API->>DB: Query theo Actor và Scope
        DB-->>API: Conversations
        API-->>FE: Danh sách hội thoại
    end

    FE-->>U: Hiển thị trang Chat
```

### Response khi Anonymous

```json
{
  "type": "anonymous",
  "canChat": true,
  "requiresGuestSession": true
}
```

### Response khi Guest

```json
{
  "type": "guest",
  "plan": "guest",
  "isAuthenticated": false,
  "expiresAt": "2026-12-31T08:00:00Z",
  "capabilities": {
    "canUpload": false,
    "canUseMemory": false,
    "canSelectModel": false
  }
}
```

### Response khi User

```json
{
  "type": "user",
  "plan": "free",
  "isAuthenticated": true,
  "capabilities": {
    "canUpload": true,
    "canUseMemory": true,
    "canSelectModel": true
  },
  "hasClaimableGuestHistory": true
}
```

Frontend sử dụng `capabilities` để điều khiển giao diện. Backend vẫn kiểm tra quyền độc lập cho từng request.

---

# 7. Luồng xử lý số 02 — Gửi tin nhắn Chat

Đây là luồng nghiệp vụ trung tâm.

## 7.1. Luồng tổng thể

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant FE as Angular
    participant API as Chat API
    participant APP as Chat Orchestrator
    participant R as Redis
    participant DB as PostgreSQL
    participant AI as AI Provider

    U->>FE: Gửi câu hỏi
    FE->>API: POST /api/chat/stream

    API->>API: Resolve Actor
    API->>APP: SendMessageCommand

    APP->>DB: Kiểm tra Idempotency

    alt Request đã hoàn thành và còn quyền
        DB-->>APP: Nội dung đã lưu
        APP-->>FE: Replay SSE
    else Request mới
        APP->>DB: Resolve Conversation và Target
        APP->>APP: Authorization và Policy
        APP->>R: Reserve Quota

        alt Vượt quota
            APP-->>FE: HTTP 429
        else Được phép
            APP->>DB: Create Turn trong transaction
            APP-->>FE: SSE started
            APP->>DB: Load Context
            APP->>APP: Build Prompt
            APP->>AI: Stream Response

            loop AI đang sinh nội dung
                AI-->>APP: Delta
                APP-->>FE: SSE delta
                APP->>DB: Checkpoint định kỳ
            end

            AI-->>APP: Finish và Usage
            APP->>DB: Complete Turn
            APP->>R: Settle Quota
            APP-->>FE: SSE completed
        end
    end
```

## 7.2. Phân chia thành hai giai đoạn

Code hiện tại đã phân chia thành `PrepareAsync` và `ExecuteStreamAsync`. Tôi khuyến nghị giữ nguyên ý tưởng này.

### Giai đoạn A — Preflight

Thực hiện trước khi response streaming bắt đầu.

| Bước | Xử lý |
|---:|---|
| 1 | Xác thực Actor |
| 2 | Kiểm tra cấu trúc request |
| 3 | Kiểm tra Idempotency Key |
| 4 | Kiểm tra request trùng và quyền replay |
| 5 | Resolve Conversation |
| 6 | Resolve Chat Target |
| 7 | Kiểm tra quyền sử dụng Agent |
| 8 | Resolve Chat Policy |
| 9 | Validate Model |
| 10 | Kiểm tra input token |
| 11 | Ước tính chi phí tối đa |
| 12 | Reserve Quota |
| 13 | Khóa và kiểm tra lại quyền ghi |
| 14 | Tạo Conversation nếu cần |
| 15 | Tạo AI Request và Messages |
| 16 | Commit transaction |

Nếu bất kỳ bước nào thất bại trước khi mở stream, trả HTTP Error tương ứng và giải phóng reservation nếu đã giữ.

### Giai đoạn B — Execution

| Bước | Xử lý |
|---:|---|
| 1 | Đăng ký Generation Registry |
| 2 | Khởi tạo CancellationToken |
| 3 | Gửi SSE `started` |
| 4 | Lấy lịch sử hội thoại |
| 5 | Xây dựng Context |
| 6 | Gọi AI Provider |
| 7 | Nhận Delta |
| 8 | Streaming về Frontend |
| 9 | Ghi checkpoint |
| 10 | Kiểm tra Stop hoặc Timeout |
| 11 | Ghi nhận Usage |
| 12 | Lưu trạng thái cuối cùng |
| 13 | Đối soát quota |
| 14 | Giải phóng Generation Registry |
| 15 | Gửi sự kiện kết thúc |

---

# 8. Thiết kế API Contract

Tôi đề xuất giữ nguyên URL hiện tại để hạn chế thay đổi cho `flex-microfrontend`.

## 8.1. Danh sách API

| Method | Endpoint | Thay đổi |
|---|---|---|
| GET | `/api/session` | Hỗ trợ thêm User |
| POST | `/api/guest/session` | Giữ nguyên |
| DELETE | `/api/guest/session` | Giữ nguyên |
| GET | `/api/conversations` | Unified Actor |
| POST | `/api/conversations` | Bổ sung Target |
| GET | `/api/conversations/{id}` | Unified Authorization |
| GET | `/api/conversations/{id}/messages` | Unified Authorization |
| PATCH | `/api/conversations/{id}` | Unified Authorization |
| DELETE | `/api/conversations/{id}` | Unified Authorization |
| POST | `/api/chat/stream` | Unified Streaming |
| POST | `/api/chat/requests/{id}/stop` | Unified Stop |
| GET | `/api/chat/requests/{id}` | Bổ sung |
| GET | `/api/quota` | Unified Policy |
| GET | `/api/guest/claim-preview` | Bổ sung |
| POST | `/api/guest/claim` | Bổ sung |
| GET | `/api/chat/models` | Bổ sung sau |

## 8.2. API gửi tin nhắn hiện tại

```http
POST /api/chat/stream
Content-Type: application/json
Accept: text/event-stream
Idempotency-Key: 019fd51b-7eb0-741d-8f94-c1c180b823f9
```

```json
{
  "conversationId": null,
  "content": "Giải thích kiến trúc Kubernetes"
}
```

Request này tiếp tục hoạt động sau khi refactor.

## 8.3. API gửi tin nhắn khi User đăng nhập

```http
POST /api/chat/stream
Authorization: Bearer <access-token>
Content-Type: application/json
Accept: text/event-stream
Idempotency-Key: 019fd51b-7eb0-741d-8f94-c1c180b823f9
```

```json
{
  "conversationId": null,
  "content": "Giải thích kiến trúc Kubernetes",
  "model": "auto"
}
```

## 8.4. Chat với Published Agent

```json
{
  "conversationId": null,
  "content": "Phân tích câu query PostgreSQL sau",
  "target": {
    "type": "publishedAgent",
    "publicationId": "019fd51b-7eb0-741d-8f94-c1c180b823f9"
  }
}
```

Backend chịu trách nhiệm phân giải.

- Agent tương ứng.
- Agent Version được publish.
- Quyền truy cập.
- System Prompt.
- Model được phép.
- Knowledge Base.
- Tool được phép sử dụng.

## 8.5. Chat tiếp theo

```json
{
  "conversationId": "019fd51b-7eb0-741d-8f94-c1c180b823f9",
  "content": "Có thể tối ưu thêm không?"
}
```

Không cần Frontend truyền lại toàn bộ lịch sử hoặc cấu hình Agent.

---

# 9. Thiết kế Conversation và Database

## 9.1. Tận dụng Database hiện tại

Migration [1.0.0.3](https://github.com/luyenhaidangit/flex-database/commit/ad79ba5849bea4000456f352461c3b8208a506a8) đã có các bảng.

```text
guests
chat_conversations
chat_messages
chat_ai_requests
chat_ai_usage
```

Đặc biệt, `chat_conversations` đã có thiết kế.

```sql
user_id UUID,
guest_id UUID,
expires_at TIMESTAMPTZ,
last_sequence_no BIGINT NOT NULL DEFAULT 0
```

Cùng điều kiện ownership.

```sql
CHECK (
    (user_id IS NOT NULL AND guest_id IS NULL)
    OR
    (user_id IS NULL AND guest_id IS NOT NULL)
)
```

**Tôi khuyến nghị giữ nguyên thiết kế hai cột `user_id` và `guest_id` ở giai đoạn hiện tại.**

Không cần thực hiện migration lớn để chuyển sang thiết kế polymorphic `owner_type + owner_id`.

## 9.2. ERD mục tiêu

```mermaid
erDiagram
    USERS o|--o{ CHAT_CONVERSATIONS : owns
    GUESTS o|--o{ CHAT_CONVERSATIONS : owns
    WORKSPACES o|--o{ CHAT_CONVERSATIONS : scopes
    AGENT_VERSIONS o|--o{ CHAT_CONVERSATIONS : serves

    CHAT_CONVERSATIONS ||--o{ CHAT_MESSAGES : contains
    CHAT_CONVERSATIONS ||--o{ CHAT_AI_REQUESTS : processes

    CHAT_AI_REQUESTS ||--o{ CHAT_MESSAGES : generates
    CHAT_AI_REQUESTS o|--o| CHAT_AI_USAGE : records

    CHAT_CONVERSATIONS {
        uuid id PK
        uuid guest_id
        uuid user_id
        uuid workspace_id
        string target_type
        uuid agent_id
        uuid agent_version_id
        uuid publication_id
        string title
        text summary
        bigint last_sequence_no
        timestamp expires_at
    }

    CHAT_AI_REQUESTS {
        uuid id PK
        uuid conversation_id FK
        uuid client_message_id
        string actor_type
        uuid actor_id
        string model
        string status
        string policy_code
        string payload_hash
    }

    CHAT_MESSAGES {
        uuid id PK
        uuid conversation_id FK
        uuid request_id FK
        string role
        text content
        bigint sequence_no
        string status
    }

    CHAT_AI_USAGE {
        uuid id PK
        uuid request_id FK
        string provider
        int input_tokens
        int output_tokens
        decimal estimated_cost_usd
    }
```

Các quan hệ tới Workspace và Agent Version là thiết kế dự kiến. Cần đối chiếu schema thực tế trước khi bổ sung foreign key.

## 9.3. Migration nên chia theo từng giai đoạn

| Giai đoạn | Thay đổi Database |
|---|---|
| Unified Guest và User | Có thể tận dụng schema hiện tại |
| Idempotency nâng cao | Bổ sung `payload_hash` |
| Agent Runtime | Bổ sung thông tin Target và Version |
| Workspace | Bổ sung Workspace Scope |
| Model Gateway | Model Catalog và Pricing |
| Quota nâng cao | Bổ sung Reservation Ledger |
| Background Execution | Outbox và Worker Lease |

Không nên bổ sung hàng loạt bảng chưa có nghiệp vụ sử dụng.

## 9.4. Migration minh họa

Khi bắt đầu tích hợp Agent Runtime.

```sql
ALTER TABLE chat_conversations
ADD COLUMN target_type VARCHAR(30)
    NOT NULL DEFAULT 'default_assistant',

ADD COLUMN agent_id UUID,

ADD COLUMN agent_version_id UUID,

ADD COLUMN publication_id UUID;
```

```sql
ALTER TABLE chat_ai_requests
ADD COLUMN policy_code VARCHAR(50),

ADD COLUMN payload_hash VARCHAR(64);
```

```sql
CREATE INDEX ix_chat_conversations_agent_updated
ON chat_conversations (
    agent_id,
    updated_at DESC
)
WHERE agent_id IS NOT NULL;
```

Đây là SQL đề xuất, chưa phải migration đã thực thi. Khi triển khai cần đưa vào release Liquibase mới theo convention của `flex-database`.

---

# 10. Refactor Repository và Ownership

## 10.1. Hiện tại

```csharp
Task<ChatConversation?> GetActiveConversationAsync(
    Guid conversationId,
    Guid guestId,
    DateTimeOffset now,
    CancellationToken cancellationToken);
```

Repository đang gắn trực tiếp với Guest.

## 10.2. Sau khi refactor

```csharp
public interface IChatConversationRepository
{
    Task<ChatConversation?> GetAccessibleAsync(
        Guid conversationId,
        ChatActor actor,
        ChatScope scope,
        DateTimeOffset now,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<ChatConversation>> ListAsync(
        ChatActor actor,
        ChatScope scope,
        DateTimeOffset now,
        CancellationToken cancellationToken);
}
```

## 10.3. Xây dựng truy vấn dùng chung

Ví dụ cho phạm vi Personal.

```csharp
private IQueryable<ChatConversation> ApplyOwnership(
    IQueryable<ChatConversation> query,
    ChatActor actor,
    DateTimeOffset now)
{
    return actor.Type switch
    {
        ChatActorType.Guest => query.Where(x =>
            x.GuestId == actor.Id &&
            x.UserId == null &&
            x.ExpiresAt != null &&
            x.ExpiresAt > now),

        ChatActorType.User => query.Where(x =>
            x.UserId == actor.Id &&
            x.GuestId == null &&
            (x.ExpiresAt == null ||
             x.ExpiresAt > now)),

        _ => throw new UnauthorizedAccessException()
    };
}
```

Khi bổ sung Workspace, truy vấn phải áp dụng thêm điều kiện Scope và membership trước khi trả dữ liệu.

## 10.4. Phân biệt Conversation Owner và Request Actor

Đây là điểm quan trọng khi chuyển lịch sử Guest sang User.

Giả sử trước khi đăng nhập.

**chat_conversations**

| ID | GuestId | UserId |
|---|---|---|
| C001 | G001 | NULL |

**chat_ai_requests**

| ID | ConversationId | ActorType | ActorId |
|---|---|---|---|
| R001 | C001 | Guest | G001 |
| R002 | C001 | Guest | G001 |

Sau khi đăng nhập và nhận lịch sử.

**chat_conversations**

| ID | GuestId | UserId |
|---|---|---|
| C001 | NULL | U001 |

**chat_ai_requests**

| ID | ConversationId | ActorType | ActorId |
|---|---|---|---|
| R001 | C001 | Guest | G001 |
| R002 | C001 | Guest | G001 |
| R003 | C001 | User | U001 |

Không cập nhật lại Actor của request cũ.

Lý do là phải bảo toàn thông tin người thực hiện tại thời điểm phát sinh request để đối soát usage, quota và audit.

Quyền đọc lịch sử được kiểm tra theo chủ sở hữu hiện tại của Conversation.

---

# 11. Luồng xử lý số 03 — Chat nhiều lượt và quản lý Context

## 11.1. Kiến trúc Context Builder

```mermaid
flowchart TD
    A["Chat Execution Context"] --> B["Context Builder"]

    S["System Prompt"] --> B
    AG["Agent Instructions"] --> B
    H["Recent Messages"] --> B
    SUM["Conversation Summary"] --> B
    MEM["User Memory"] --> B
    RAG["Knowledge Documents"] --> B
    Q["Current User Message"] --> B

    B --> TOKEN["Token Budget Manager"]

    TOKEN --> CHECK{"Đủ Context?"}

    CHECK -->|Không| TRIM["Loại bỏ dữ liệu ưu tiên thấp"]
    TRIM --> TOKEN

    CHECK -->|Có| AI["Model Gateway"]
```

## 11.2. Refactor từ GuestContextBuilder

Hiện tại `GuestContextBuilder` sử dụng cấu hình Guest và Default System Prompt.

Đề xuất chuyển sang.

```csharp
public interface IChatContextBuilder
{
    Task<ChatPrompt> BuildAsync(
        ChatExecutionContext context,
        IReadOnlyList<ChatMessage> history,
        string currentMessage,
        CancellationToken cancellationToken);
}
```

## 11.3. Phân bổ Token Budget

Ví dụ User có context 32.000 token.

| Thành phần | Token |
|---|---:|
| System Prompt | 1.000 |
| Agent Instructions | 1.000 |
| Memory | 2.000 |
| Knowledge Base | 5.000 |
| Conversation Summary | 2.000 |
| Recent Messages | 13.000 |
| Current User Message | 4.000 |
| Output Reserve | 4.000 |
| **Tổng** | **32.000** |

Giai đoạn đầu chỉ cần các thành phần hiện có gồm System Prompt, Recent Messages, Current User Message và Output Reserve.

## 11.4. Quy tắc xây dựng lịch sử

- Không đưa câu hỏi hiện tại vào prompt hai lần.
- Không lấy tin nhắn thuộc Conversation khác.
- Loại bỏ request thất bại khỏi context mặc định.
- Quy định rõ cách xử lý nội dung đã bị Stop hoặc Interrupted.
- Không cắt rời các đoạn hội thoại có quan hệ bắt buộc như Tool Call và Tool Result.
- Giữ các chỉ dẫn hệ thống trong phạm vi token hợp lệ.
- Sử dụng bộ đếm token phù hợp từng model khi tích hợp nhiều nhà cung cấp.

`SimpleGuestTokenCounter` hiện tại có thể giữ làm giải pháp ước tính cho giai đoạn đầu.

---

# 12. Luồng xử lý số 04 — Quota và kiểm soát chi phí

## 12.1. Kiến trúc Quota

```mermaid
flowchart TD
    REQ["Chat Request"] --> RATE["IP Rate Limit"]
    RATE --> ACTOR["Actor Rate Limit"]
    ACTOR --> DAILY["Daily Quota"]
    DAILY --> CONCURRENT["Concurrency Limit"]
    CONCURRENT --> MODEL["Model Limit"]
    MODEL --> BUDGET["Budget Reservation"]

    BUDGET --> AI["AI Execution"]

    AI --> USAGE["Calculate Usage"]
    USAGE --> SETTLE["Settle Reservation"]
```

## 12.2. Redis Key đề xuất

| Mục đích | Redis Key |
|---|---|
| Guest Session | `guest:session:{tokenHash}` |
| Guest Daily Quota | `quota:guest:{guestId}:{date}` |
| User Daily Quota | `quota:user:{userId}:{date}` |
| Workspace Quota | `quota:workspace:{workspaceId}:{date}` |
| Rate Limit | `rate:{actorType}:{actorId}:{minute}` |
| Actor Concurrency | `chat:active:{actorType}:{actorId}` |
| Conversation Lock | `chat:lock:conversation:{conversationId}` |
| Cancel Request | `chat:cancel:{requestId}` |
| Reservation | `chat:reservation:{requestId}` |
| Guest Budget | `budget:guest:{date}` |
| User Budget | `budget:user:{date}` |
| Global Budget | `budget:global:{date}` |

Nên duy trì key Guest hiện tại trong quá trình rollout để tránh reset quota hoặc tạo hai bộ khóa độc lập khi các Pod đang chạy khác phiên bản.

## 12.3. Interface sau refactor

```csharp
public interface IChatQuotaService
{
    Task<QuotaReservationResult> ReserveAsync(
        ChatExecutionContext context,
        long estimatedCostMicroUsd,
        CancellationToken cancellationToken);

    Task SettleAsync(
        Guid requestId,
        ChatUsage usage,
        CancellationToken cancellationToken);

    Task ReleaseAsync(
        Guid requestId,
        CancellationToken cancellationToken);
}
```

## 12.4. Vòng đời Reservation

```mermaid
stateDiagram-v2
    [*] --> Requested
    Requested --> Rejected: Vượt giới hạn
    Requested --> Reserved: Được phép
    Reserved --> Released: Chưa gọi AI và có lỗi
    Reserved --> Executing: Gọi AI
    Executing --> Settled: Có Usage
    Executing --> PendingReconciliation: Chưa rõ chi phí
    PendingReconciliation --> Settled: Đối soát
    Released --> [*]
    Settled --> [*]
    Rejected --> [*]
```

### Chính sách xử lý quota

| Tình huống | Lượt chat | Chi phí |
|---|---|---|
| Validation thất bại | Không trừ | Không phát sinh |
| Vượt quota | Không trừ | Không phát sinh |
| Lỗi DB trước khi gọi AI | Hoàn lại | Giải phóng |
| AI hoàn thành | Trừ | Theo usage |
| Người dùng Stop | Theo chính sách | Phần đã phát sinh |
| User mất mạng | Theo chính sách | Phần đã phát sinh |
| AI timeout | Theo chính sách | Đối soát nếu chưa rõ |
| Replay request | Không trừ thêm | Không gọi AI lại |

Khi ghi nhận usage chưa chắc chắn, nên lưu trạng thái chờ đối soát thay vì mặc định chi phí bằng 0.

---

# 13. Luồng xử lý số 05 — Streaming, Stop và Refresh

## 13.1. Streaming Event Contract

Duy trì SSE hiện tại của Flex.

| Event | Ý nghĩa |
|---|---|
| `started` | Khởi tạo thành công |
| `delta` | Nội dung AI đang trả về |
| `completed` | Kết thúc với trạng thái cuối |
| `error` | Xảy ra lỗi |
| `heartbeat` | Giữ kết nối, có thể bổ sung |
| `usage` | Thống kê token, có thể bổ sung |

Ví dụ.

```text
event: started
data: {"requestId":"R001","conversationId":"C001"}

event: delta
data: {"content":"Kubernetes"}

event: delta
data: {"content":" là một nền tảng..."}

event: completed
data: {"status":"completed","remainingQuota":49}
```

Đối với hành vi Cancelled và Interrupted, có thể giữ contract `completed` kèm `status` như luồng hiện tại để tương thích với Angular.

## 13.2. Stop Generation khi chạy nhiều Pod

Code hiện tại đã có `InProcessGuestGenerationRegistry`, sử dụng `CancellationTokenSource` cục bộ kết hợp Redis Cancel Key.

Tiếp tục kế thừa thiết kế này.

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Frontend
    participant P1 as Pod 1
    participant P2 as Pod 2
    participant R as Redis
    participant AI as AI Provider

    FE->>P1: POST /api/chat/stream
    P1->>AI: Start Generation

    AI-->>P1: Delta
    P1-->>FE: SSE Delta

    U->>FE: Stop
    FE->>P2: POST /api/chat/requests/R001/stop

    P2->>P2: Kiểm tra ownership
    P2->>R: Ghi Cancel Key

    P1->>R: Kiểm tra Cancel
    R-->>P1: Cancelled

    P1->>AI: Cancel Request
    P1->>P1: Lưu partial response
    P1-->>FE: Completed với trạng thái cancelled
```

Ở phiên bản nâng cấp, có thể bổ sung Redis Pub/Sub để thông báo hủy nhanh hơn và giữ Cancel Key làm cơ chế dự phòng.

Đặc biệt cần xử lý trường hợp Provider đang chờ token đầu tiên. Nếu chỉ kiểm tra Redis sau khi nhận Delta thì thời gian Stop có thể kéo dài.

## 13.3. Refresh khi AI đang trả lời

Giai đoạn Unified Chat nên giữ cơ chế HTTP Request hiện tại.

| Hành động | Kết quả |
|---|---|
| Refresh khi AI đã hoàn thành | Khôi phục từ PostgreSQL |
| Refresh khi đang streaming | Hủy upstream nếu hỗ trợ, lưu partial response |
| Mở lại hội thoại | Hiển thị phần nội dung đã lưu |
| Pod restart | Recovery Job đánh dấu request bị gián đoạn |
| Retry | Kiểm tra idempotency trước khi thực hiện |

Việc AI tiếp tục chạy sau khi người dùng đóng trình duyệt sẽ được giải quyết tại kiến trúc AI Execution Engine sau này.

---

# 14. Idempotency và xử lý đồng thời

## 14.1. Idempotency

Database hiện tại đã có unique index tương đương.

```sql
CREATE UNIQUE INDEX ux_chat_ai_requests_actor_client_message
ON chat_ai_requests (
    actor_type,
    actor_id,
    client_message_id
);
```

Thiết kế này phù hợp với Unified Chat.

## 14.2. Luồng xử lý

```mermaid
flowchart TD
    A["Nhận Idempotency-Key"] --> B{"Đã tồn tại?"}

    B -->|Không| C["Tạo Request"]
    B -->|Có| D["Kiểm tra quyền hiện tại"]

    D --> E{"Payload giống nhau?"}

    E -->|Không| F["409 Payload Conflict"]
    E -->|Có| G{"Trạng thái?"}

    G -->|Pending hoặc Streaming| H["409 In Progress"]
    G -->|Completed| I["Replay Response"]
    G -->|Cancelled hoặc Interrupted| J["Replay Partial Response"]
    G -->|Failed| K["Trả trạng thái lỗi đã lưu"]

    C --> L["Thực thi AI"]
```

Nên bổ sung `payload_hash` để phát hiện cùng Idempotency Key nhưng nội dung khác nhau.

Frontend khi retry do lỗi mạng phải sử dụng lại Idempotency Key cũ. Khi người dùng chủ động yêu cầu AI trả lời lại, tạo key mới.

## 14.3. Conversation Concurrency

Giả sử User được phép chạy 3 request đồng thời.

| Request | Conversation | Cho phép |
|---|---|---|
| R001 | C001 | ✅ |
| R002 | C002 | ✅ |
| R003 | C003 | ✅ |
| R004 | C001 | ❌ |
| R005 | C004 | ❌ khi đã đủ 3 request |

Tôi đề xuất giới hạn một generation đang chạy trên mỗi Conversation ở giai đoạn đầu.

Điều này giúp tránh tình trạng hai request đồng thời cùng đọc một lịch sử và sinh `sequence_no` trùng nhau.

Có thể bổ sung ràng buộc PostgreSQL sau khi rà soát dữ liệu hiện tại.

```sql
CREATE UNIQUE INDEX ux_chat_single_active_request
ON chat_ai_requests (conversation_id)
WHERE status IN ('pending', 'streaming');
```

Cần có Recovery Job xử lý request bị treo để tránh khóa vĩnh viễn cuộc hội thoại.

Khi cấp `last_sequence_no`, sử dụng row lock hoặc cập nhật nguyên tử trong transaction ngắn.

---

# 15. Luồng xử lý số 06 — Guest đăng nhập và nhận lịch sử

Đây là nghiệp vụ quan trọng nhất sau khi hoàn thành Unified Chat.

## 15.1. Luồng nghiệp vụ

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant FE as Angular
    participant AUTH as Auth Service
    participant API as Agent Service
    participant R as Redis
    participant DB as PostgreSQL

    U->>FE: Đăng nhập
    FE->>AUTH: Authentication
    AUTH-->>FE: Access Token

    FE->>API: GET /api/guest/claim-preview
    API->>R: Xác minh Guest Cookie
    API->>DB: Kiểm tra lịch sử hợp lệ
    API-->>FE: Có 3 cuộc hội thoại

    FE-->>U: Đề nghị nhận lịch sử
    U->>FE: Đồng ý

    FE->>API: POST /api/guest/claim

    API->>API: Xác minh JWT và Guest
    API->>DB: Begin Transaction
    API->>DB: Lock Guest
    API->>DB: Kiểm tra generation đang chạy
    API->>DB: Chuyển quyền Conversation
    API->>DB: Đánh dấu Guest Claimed
    API->>DB: Commit

    API->>R: Thu hồi Guest Session
    API-->>FE: Xóa Guest Cookie
    FE->>API: Reload Conversations
    API-->>FE: Lịch sử User mới
```

## 15.2. Transaction chuyển quyền

Minh họa bằng PostgreSQL.

```sql
BEGIN;

SELECT id, status, expires_at
FROM guests
WHERE id = @guest_id
FOR UPDATE;
```

Backend kiểm tra các điều kiện.

- Guest tồn tại.
- Guest đang Active.
- Guest chưa hết hạn.
- Guest chưa được Claim.
- JWT hợp lệ.
- Người dùng đã đồng ý.
- Không còn generation đang thực thi.

```sql
UPDATE chat_conversations
SET
    user_id = @user_id,
    guest_id = NULL,
    expires_at = @user_retention_expiry
WHERE guest_id = @guest_id
  AND user_id IS NULL
  AND expires_at > NOW();
```

```sql
UPDATE guests
SET
    status = 'claimed',
    claimed_by_user_id = @user_id
WHERE id = @guest_id
  AND status = 'active'
  AND expires_at > NOW();

COMMIT;
```

Nếu bất kỳ điều kiện nào không còn đúng hoặc số dòng cập nhật Guest khác một, phải rollback transaction.

## 15.3. Xử lý race condition

Một trường hợp cần đặc biệt chú ý với code hiện tại.

```mermaid
sequenceDiagram
    participant A as Tab A
    participant B as Tab B
    participant API as Agent Service
    participant DB as PostgreSQL

    A->>API: Gửi câu hỏi Guest
    B->>API: Claim Guest sang User

    API->>DB: Lock Guest Row
    API->>DB: Kiểm tra trạng thái

    alt Chat được chấp nhận trước
        DB-->>API: Có generation đang chạy
        API-->>B: 409 Claim Busy
    else Claim hoàn thành trước
        DB-->>API: Guest đã Claimed
        API-->>A: 401 Guest không còn hiệu lực
    end
```

Cả luồng tạo Turn và Claim phải cùng tuân thủ thứ tự khóa Guest rồi đến Conversation.

Trong code hiện tại, `GuestSessionService` xác minh Session từ Redis. Sau khi có Claim, PostgreSQL cần là nguồn xác định trạng thái Guest cuối cùng cho các thao tác ghi quan trọng, phòng trường hợp đã commit Claim nhưng Redis chưa được thu hồi.

## 15.4. Khi người dùng từ chối nhận lịch sử

Đề xuất UX.

> Bạn có 3 cuộc trò chuyện từ phiên khách. Bạn có muốn lưu chúng vào tài khoản này không?

- **Lưu vào tài khoản** — Thực hiện Claim.
- **Bỏ qua** — Không chuyển quyền dữ liệu.

Khi đăng xuất trên máy dùng chung, nên thu hồi Guest Session cũ đã được liên kết với luồng đăng nhập để tránh người tiếp theo truy cập nhầm lịch sử.

---

# 16. Refactor source code Backend chi tiết

## 16.1. Cấu trúc mục tiêu

```text
flex-agent-service/
├── src/
│   ├── Flex.Agent.Domain/
│   │   ├── Chat/
│   │   │   ├── ChatConversation.cs
│   │   │   ├── ChatMessage.cs
│   │   │   ├── ChatAiRequest.cs
│   │   │   ├── ChatAiUsage.cs
│   │   │   ├── ChatActor.cs
│   │   │   ├── ChatTarget.cs
│   │   │   └── ChatEnums.cs
│   │   │
│   │   └── Guests/
│   │       └── Guest.cs
│   │
│   ├── Flex.Agent.Application/
│   │   ├── Chat/
│   │   │   ├── Abstractions/
│   │   │   ├── Commands/
│   │   │   ├── Models/
│   │   │   ├── Policies/
│   │   │   ├── Options/
│   │   │   └── Services/
│   │   │       ├── ChatOrchestrator.cs
│   │   │       ├── ChatPreflightService.cs
│   │   │       ├── ChatGenerationService.cs
│   │   │       ├── ChatContextBuilder.cs
│   │   │       ├── ConversationService.cs
│   │   │       └── ChatPolicyResolver.cs
│   │   │
│   │   └── Guests/
│   │       ├── GuestSessionService.cs
│   │       └── GuestClaimService.cs
│   │
│   ├── Flex.Agent.Infrastructures/
│   │   ├── Chat/
│   │   │   ├── ChatConversationRepository.cs
│   │   │   ├── ChatRequestRepository.cs
│   │   │   ├── RedisChatQuotaService.cs
│   │   │   ├── ChatGenerationRegistry.cs
│   │   │   ├── ChatRecoveryWorker.cs
│   │   │   └── TokenCounter.cs
│   │   │
│   │   └── Guests/
│   │       ├── RedisGuestSessionStore.cs
│   │       ├── GuestRepository.cs
│   │       └── GuestDataCleanupWorker.cs
│   │
│   └── Flex.Agent.Api/
│       ├── Authentication/
│       ├── Authorization/
│       ├── Controllers/
│       │   ├── Chat/
│       │   │   ├── ChatController.cs
│       │   │   ├── ConversationsController.cs
│       │   │   ├── QuotaController.cs
│       │   │   └── SessionController.cs
│       │   └── Guests/
│       │       ├── GuestSessionController.cs
│       │       └── GuestClaimController.cs
│       ├── DTOs/
│       ├── Middleware/
│       └── Mappers/
│
└── tests/
    └── Flex.Agent.Tests/
```

## 16.2. Mapping từng class hiện tại

| Class hiện tại | Class sau refactor | Hành động |
|---|---|---|
| `GuestChatController` | `ChatController` | Refactor |
| `GuestConversationsController` | `ConversationsController` | Refactor |
| `GuestQuotaController` | `QuotaController` | Refactor |
| `GuestSessionController` | `SessionController` + `GuestSessionController` | Tách trách nhiệm |
| `GuestChatStreamService` | `ChatOrchestrator` + `ChatPreflightService` + `ChatGenerationService` | Tách logic |
| `GuestContextBuilder` | `ChatContextBuilder` | Tổng quát hóa |
| `GuestConversationService` | `ConversationService` | Tổng quát hóa |
| `GuestSessionService` | `GuestSessionService` | Giữ lại |
| `GuestChatRepository` | Chat Repository + Guest Repository | Tách trách nhiệm |
| `RedisGuestQuotaService` | `RedisChatQuotaService` | Tổng quát hóa |
| `RedisGuestSessionStore` | Giữ nguyên | Giữ lại |
| `SimpleGuestTokenCounter` | `SimpleTokenCounter` | Tổng quát hóa |
| `InProcessGuestGenerationRegistry` | `ChatGenerationRegistry` | Tổng quát hóa |
| `GuestDataCleanupWorker` | Giữ nguyên | Giữ lại |
| `GuestChatMetrics` | `ChatMetrics` | Mở rộng |
| `GuestChatOptions` | Chat Options + Policy Options | Tách cấu hình |
| `GuestChatConfigurations` | Chat Entity Configurations | Đổi namespace cẩn thận |

## 16.3. Refactor GuestChatStreamService

Đây là class cần ưu tiên xử lý.

### Trước refactor

```mermaid
flowchart TD
    A["GuestChatStreamService"] --> B["Validation"]
    A --> C["Idempotency"]
    A --> D["Conversation"]
    A --> E["Quota"]
    A --> F["Context"]
    A --> G["AI Streaming"]
    A --> H["Persistence"]
    A --> I["Usage"]
    A --> J["Cancellation"]
```

### Sau refactor

```mermaid
flowchart TD
    CTRL["ChatController"] --> ORCH["ChatOrchestrator"]

    ORCH --> PRE["ChatPreflightService"]
    ORCH --> EXEC["ChatGenerationService"]
    ORCH --> STOP["Generation Registry"]

    PRE --> POLICY["Policy Resolver"]
    PRE --> CONV["Conversation Service"]
    PRE --> QUOTA["Quota Service"]

    EXEC --> CONTEXT["Context Builder"]
    EXEC --> AI["AI Chat Client"]
    EXEC --> FINAL["Turn Finalizer"]

    FINAL --> DB[("PostgreSQL")]
    FINAL --> QUOTA
```

### Interface Chat Orchestrator

```csharp
public interface IChatOrchestrator
{
    Task<ChatPreflightResult> PrepareAsync(
        SendChatMessageCommand command,
        CancellationToken cancellationToken);

    IAsyncEnumerable<ChatStreamEvent> ExecuteStreamAsync(
        PreparedChatTurn turn,
        CancellationToken cancellationToken);

    Task<bool> StopAsync(
        ChatActor actor,
        Guid requestId,
        CancellationToken cancellationToken);
}
```

### Command

```csharp
public sealed record SendChatMessageCommand(
    ChatActor Actor,
    Guid ClientMessageId,
    Guid? ConversationId,
    string Content,
    ChatTargetSelection? Target,
    string? RequestedModel
);
```

### PreparedChatTurn

```csharp
public sealed record PreparedChatTurn(
    ChatExecutionContext Context,
    Guid ConversationId,
    Guid UserMessageId,
    Guid AssistantMessageId,
    Guid ReservationId,
    string Content
);
```

Nhờ đó `ExecuteStreamAsync` không cần phụ thuộc `GuestSessionInfo` hoặc trực tiếp xác định quyền của người dùng lần nữa từ dữ liệu Frontend.

---

# 17. Refactor Frontend Angular

## 17.1. Hiện trạng

Trong [flex-microfrontend](https://github.com/luyenhaidangit/flex-microfrontend/commit/fd7aa97f05d776e982e78b78d90e9510c3acc58b), chức năng hiện tại được đặt trong.

```text
src/app/features/public-chat/
├── guest-chat-api.service.ts
├── guest-chat-api.service.spec.ts
├── guest-chat.models.ts
├── public-chat-page.component.ts
├── public-chat-page.component.html
├── public-chat-page.component.scss
└── public-chat-page.component.spec.ts
```

## 17.2. Cấu trúc mục tiêu

```text
src/app/features/
├── chat/
│   ├── components/
│   │   ├── chat-shell/
│   │   ├── chat-sidebar/
│   │   ├── chat-message-list/
│   │   ├── chat-message/
│   │   ├── chat-composer/
│   │   ├── chat-model-selector/
│   │   └── chat-quota-indicator/
│   │
│   ├── services/
│   │   ├── chat-api.service.ts
│   │   ├── chat-stream.service.ts
│   │   ├── chat-session.service.ts
│   │   ├── chat-identity.service.ts
│   │   └── guest-claim.service.ts
│   │
│   ├── state/
│   │   ├── chat.store.ts
│   │   ├── conversation.store.ts
│   │   └── generation.store.ts
│   │
│   └── models/
│       ├── chat.models.ts
│       ├── chat-session.models.ts
│       └── chat-stream.models.ts
│
├── public-chat/
│   └── public-chat-page.component.ts
│
└── workspace-chat/
    └── workspace-chat-page.component.ts
```

## 17.3. Sử dụng chung UI Component

```mermaid
flowchart TD
    PUB["Public Chat Page"] --> SHELL["Chat Shell"]
    AUTH["Authenticated Chat Page"] --> SHELL
    AGENT["Published Agent Page"] --> SHELL

    SHELL --> SIDE["Chat Sidebar"]
    SHELL --> LIST["Message List"]
    SHELL --> INPUT["Chat Composer"]
    SHELL --> MODEL["Model Selector"]

    SHELL --> STORE["Chat Store"]

    STORE --> API["Chat API Service"]
    STORE --> STREAM["Chat Stream Service"]
    STORE --> SESSION["Chat Session Service"]
```

## 17.4. Lưu ý quan trọng về Angular HTTP Interceptor

Trong `guest-chat-api.service.ts` hiện tại, Streaming đang sử dụng.

```typescript
const response = await fetch(
  `${this.baseUrl}/chat/stream`,
  {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream',
      'Idempotency-Key': idempotencyKey
    }
  }
);
```

`fetch()` trực tiếp không đi qua Angular `HttpClient` Interceptor.

Vì vậy khi bổ sung User Chat, cần xử lý authentication cho Streaming.

Ví dụ theo phương án JWT Bearer.

```typescript
const headers = new Headers({
  'Content-Type': 'application/json',
  'Accept': 'text/event-stream',
  'Idempotency-Key': idempotencyKey
});

const accessToken = this.authService.getAccessToken();

if (accessToken) {
  headers.set(
    'Authorization',
    `Bearer ${accessToken}`
  );
}

const response = await fetch('/api/chat/stream', {
  method: 'POST',
  headers,
  credentials: 'include',
  body: JSON.stringify(request),
  signal: abortController.signal
});
```

Cần tích hợp với cơ chế quản lý token thực tế trong Flex và tránh tự động retry một stream đã phát nội dung.

## 17.5. Trạng thái giao diện

```mermaid
stateDiagram-v2
    [*] --> Initializing
    Initializing --> Ready
    Ready --> Sending
    Sending --> Streaming
    Sending --> QuotaExceeded
    Sending --> Error
    Streaming --> Completed
    Streaming --> Stopping
    Stopping --> Cancelled
    Streaming --> Interrupted
    Completed --> Ready
    Cancelled --> Ready
    Interrupted --> Ready
    Error --> Ready
    QuotaExceeded --> Login
    Login --> Ready
```

---

# 18. Xử lý lỗi và chuẩn hóa Error Code

## 18.1. HTTP Error trước khi Streaming

| HTTP | Error Code | Ý nghĩa |
|---:|---|---|
| 400 | `CHAT_CONTENT_EMPTY` | Nội dung trống |
| 400 | `CHAT_INPUT_TOO_LONG` | Vượt token |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Thiếu key |
| 401 | `CHAT_IDENTITY_REQUIRED` | Chưa có danh tính |
| 401 | `GUEST_SESSION_EXPIRED` | Guest hết hạn |
| 401 | `ACCESS_TOKEN_EXPIRED` | JWT hết hạn |
| 403 | `CHAT_MODEL_NOT_ALLOWED` | Không có quyền dùng model |
| 403 | `CHAT_TARGET_FORBIDDEN` | Không có quyền sử dụng Agent |
| 404 | `CONVERSATION_NOT_FOUND` | Không tìm thấy hoặc không được truy cập |
| 409 | `CHAT_REQUEST_IN_PROGRESS` | Request đang xử lý |
| 409 | `CHAT_IDEMPOTENCY_CONFLICT` | Key trùng nhưng payload khác |
| 409 | `CONVERSATION_BUSY` | Hội thoại đang có generation |
| 409 | `GUEST_CLAIM_BUSY` | Guest đang có request chạy |
| 429 | `CHAT_QUOTA_EXCEEDED` | Hết lượt |
| 429 | `CHAT_RATE_LIMITED` | Gửi quá nhanh |
| 503 | `AI_PROVIDER_UNAVAILABLE` | AI không khả dụng |
| 503 | `QUOTA_SERVICE_UNAVAILABLE` | Không xác minh được quota |

## 18.2. Lỗi sau khi Streaming đã bắt đầu

Khi HTTP Response đã bắt đầu, Backend không thể tùy ý chuyển sang HTTP 500.

Sử dụng SSE Error.

```text
event: error
data: {"code":"AI_PROVIDER_TIMEOUT","requestId":"R001","retryable":true}
```

Trường hợp lưu PostgreSQL thất bại sau khi AI đã sinh nội dung, nên xử lý riêng.

```text
event: error
data: {"code":"CHAT_PERSISTENCE_FAILED","requestId":"R001","retryable":false}
```

Đồng thời ghi metric, cảnh báo và đưa request vào quy trình khôi phục nếu có đủ dữ liệu.

---

# 19. Monitoring và Observability

Mở rộng `GuestChatMetrics` hiện tại sang `ChatMetrics`.

| Metric | Ý nghĩa |
|---|---|
| `chat_requests_total` | Tổng số request |
| `chat_active_generations` | Số generation đang chạy |
| `chat_time_to_first_token_seconds` | Thời gian token đầu tiên |
| `chat_generation_duration_seconds` | Thời gian xử lý |
| `chat_input_tokens_total` | Tổng input token |
| `chat_output_tokens_total` | Tổng output token |
| `chat_estimated_cost_usd_total` | Chi phí ước tính |
| `chat_quota_rejections_total` | Số lần vượt quota |
| `chat_idempotency_replays_total` | Số request replay |
| `chat_persistence_failures_total` | Lỗi ghi dữ liệu |
| `chat_interrupted_total` | Số request gián đoạn |
| `guest_claim_total` | Số lần chuyển lịch sử |

Các label nên giới hạn ở những giá trị có số lượng hữu hạn.

```text
actor_type
plan_code
provider
model
target_type
status
error_code
```

Không đặt `UserId`, `GuestId`, `ConversationId`, `RequestId` làm Prometheus label vì có thể gây cardinality quá lớn.

Các định danh truy vết nên đưa vào structured log hoặc distributed tracing với chính sách bảo vệ dữ liệu phù hợp.

---

# 20. Chiến lược Refactor thực tế trong Flex Workspace

Tôi đề xuất chia thành từng phase để có thể merge, test và deploy độc lập.

## Phase 0 — Baseline

**Mục tiêu:** Đảm bảo Guest Chat đã có bộ kiểm thử đủ để refactor an toàn.

Tận dụng các test hiện tại.

```text
GuestChatStreamTests
GuestContextBuilderTests
GuestConversationAuthorizationTests
GuestQuotaConcurrencyTests
GuestSessionAndCleanupTests
EndpointAuthorizationTests
```

Bổ sung test cho các trường hợp.

- Request trùng.
- Hai request đồng thời.
- Stop Generation giữa hai Pod.
- Lỗi lưu dữ liệu cuối stream.
- Refresh khi AI đang trả lời.
- Guest hết hạn trong quá trình chat.

**Không thay đổi hành vi nghiệp vụ ở phase này.**

---

## Phase 1 — Extract Shared Chat Domain

Tạo các thành phần.

```text
ChatActor
ChatActorType
ChatTarget
ChatScope
ChatPolicy
ChatExecutionContext
```

Chuyển các entity dùng chung từ namespace `GuestChat` sang `Chat`.

```text
ChatConversation
ChatMessage
ChatAiRequest
ChatAiUsage
```

Giữ nguyên mapping EF Core, tên bảng và tên cột.

**Kết quả:** Domain không còn phụ thuộc riêng Guest.

---

## Phase 2 — Refactor Repository

Tách.

```text
GuestChatRepository
```

Thành.

```text
ChatConversationRepository
ChatRequestRepository
GuestRepository
```

Bổ sung.

- Actor-based ownership.
- User ownership.
- Scope validation.
- Transactional Turn Creation.
- Kiểm soát concurrency.

**Kết quả:** Repository hỗ trợ Guest và User, API hiện tại vẫn phục vụ Guest như cũ.

---

## Phase 3 — Refactor Chat Engine

Tách.

```text
GuestChatStreamService
```

Thành.

```text
ChatOrchestrator
ChatPreflightService
ChatGenerationService
ChatTurnFinalizer
```

Refactor thêm.

```text
GuestContextBuilder
RedisGuestQuotaService
GuestChatMetrics
InProcessGuestGenerationRegistry
```

Trong giai đoạn chuyển đổi, có thể giữ `GuestChatStreamService` làm adapter gọi engine mới.

```mermaid
flowchart LR
    OLD["GuestChatController"] --> ADAPTER["Guest Adapter"]
    ADAPTER --> ENGINE["Unified Chat Engine"]
    ENGINE --> DB[("PostgreSQL")]
    ENGINE --> AI["AI Provider"]
```

**Kết quả:** Guest đang sử dụng Chat Engine mới nhưng API Contract được giữ nguyên.

---

## Phase 4 — Unified Authentication

Bổ sung.

```text
ChatIdentityResolver
ChatActorAuthorizationHandler
ChatAuthenticationPolicy
ChatPolicyResolver
```

Mở khả năng nhận JWT cho Chat API.

Chuẩn hóa các endpoint Guest và User.

**Kết quả:** User đăng nhập có thể sử dụng cùng Chat Engine.

---

## Phase 5 — Refactor Angular

- Tách `ChatShellComponent`.
- Tách `ChatStreamService`.
- Tách `ChatSessionService`.
- Tách State Management.
- Hỗ trợ JWT cho Fetch Streaming.
- Đồng bộ lịch sử User.
- Xóa state cũ khi thay đổi danh tính.
- Giữ giao diện Public Chat Mây hiện tại.

**Kết quả:** Guest và User sử dụng chung hệ thống component.

---

## Phase 6 — Guest Claim

Bổ sung.

```text
GuestClaimService
GuestClaimController
GuestClaimPreview
```

Triển khai.

- Kiểm tra lịch sử Guest.
- Xác nhận nhận lịch sử.
- Transaction chuyển quyền.
- Thu hồi Guest Session.
- Xử lý login/logout.
- Kiểm thử race condition.

**Kết quả:** Người dùng có thể đăng nhập và tiếp tục cuộc hội thoại Guest.

---

## Phase 7 — Production Hardening

- Recovery Worker.
- Quota Reconciliation.
- Monitoring Dashboard.
- Rate Limit theo Plan.
- Kiểm thử tải.
- Graceful Shutdown.
- Kiểm thử nhiều Pod.
- Kiểm thử rollback.
- Loại bỏ adapter cũ khi hệ thống đã ổn định.

---

# 21. Deployment và Rollback

Vì Flex đang sử dụng nhiều repository độc lập, cần kiểm soát thứ tự release.

```mermaid
flowchart TD
    DOC["flex-workstation<br/>Architecture & Contract"]
    --> DB["flex-database<br/>Additive Migration nếu cần"]

    DB --> BE["flex-agent-service<br/>Unified Engine"]

    BE --> GW["flex-api-gateway<br/>Routing và Authorization"]

    GW --> FE["flex-microfrontend<br/>Unified Chat UI"]

    FE --> ENABLE["Bật Feature Flag"]

    ENABLE --> MONITOR["Monitor và Verify"]

    MONITOR --> CLEAN["Remove Legacy Code"]
```

## 21.1. Feature Flag đề xuất

```json
{
  "Chat": {
    "Features": {
      "UnifiedEngineEnabled": true,
      "AuthenticatedChatEnabled": false,
      "GuestClaimEnabled": false,
      "PublishedAgentChatEnabled": false,
      "ModelSelectionEnabled": false,
      "WorkspaceChatEnabled": false
    }
  }
}
```

## 21.2. Rollout

| Release | Unified Engine | User Chat | Guest Claim |
|---|:---:|:---:|:---:|
| Release 1 | Tắt | Tắt | Tắt |
| Release 2 | Bật | Tắt | Tắt |
| Release 3 | Bật | Bật | Tắt |
| Release 4 | Bật | Bật | Bật |
| Release 5 | Xóa code legacy sau xác minh | Bật | Bật |

Lưu ý quan trọng khi rollback.

- Chỉ dùng migration bổ sung trong giai đoạn chuyển tiếp.
- Không xóa cột cũ trong cùng release với refactor.
- Giữ tương thích Redis Key giữa các phiên bản Pod.
- Không tự động chuyển ngược dữ liệu User đã Claim sang Guest.
- Sau khi đã có dữ liệu User, phiên bản rollback phải hiểu và bảo vệ được dữ liệu User.

Đối với `flex-database`, tôi khuyến nghị tách bước phê duyệt và triển khai migration khỏi CI kiểm tra migration để bạn có thể kiểm soát thời điểm thay đổi schema.

---

# 22. Test Case bắt buộc

| ID | Test Case | Kết quả mong đợi |
|---|---|---|
| TC01 | Guest chat lần đầu | Tạo Session và Conversation |
| TC02 | Guest chat tiếp | Giữ context |
| TC03 | Guest refresh | Khôi phục lịch sử |
| TC04 | User đăng nhập chat | Lưu theo UserId |
| TC05 | User đăng nhập thiết bị khác | Thấy cùng lịch sử |
| TC06 | Guest A đọc Conversation Guest B | Từ chối |
| TC07 | User A đọc Conversation User B | Từ chối |
| TC08 | JWT hết hạn nhưng tồn tại Guest Cookie | 401 |
| TC09 | Gửi request trùng | Không gọi AI hai lần |
| TC10 | Cùng key nhưng khác content | 409 |
| TC11 | Hai tab gửi cùng Conversation | Chỉ một generation được chạy |
| TC12 | User hết quota | 429 |
| TC13 | Guest chọn model không được phép | 403 |
| TC14 | Stop Generation khác Pod | Dừng đúng request |
| TC15 | User Claim Guest | Chuyển quyền thành công |
| TC16 | Claim lần hai | Không chuyển quyền lần nữa |
| TC17 | Claim khi AI đang chạy | 409 hoặc chờ |
| TC18 | Guest hết hạn | Không truy cập được |
| TC19 | Cleanup sau khi Claim | Không xóa Conversation của User |
| TC20 | Redis mất kết nối | Không vượt quota ngoài kiểm soát |
| TC21 | PostgreSQL lỗi khi hoàn thành | Không báo lưu thành công sai |
| TC22 | Pod restart | Recovery xử lý request treo |
| TC23 | User logout | Không hiển thị lịch sử tài khoản cũ |
| TC24 | Guest API cũ sau refactor | Tiếp tục hoạt động |
| TC25 | Retry sau khi chuyển Actor | Không tự động gửi lại dưới Actor mới |

---

# 23. Những gì chưa nên triển khai trong Unified Chat

Để tránh phạm vi quá lớn, tôi đề xuất giới hạn rõ ràng.

| Thành phần | Triển khai ngay? |
|---|---|
| Unified Chat Identity | ✅ |
| Unified Conversation | ✅ |
| Unified Streaming | ✅ |
| Unified Quota | ✅ |
| Authenticated User Chat | ✅ |
| Guest Claim | ✅ |
| Chat Target abstraction | ✅ |
| Chat Policy abstraction | ✅ |
| Recovery và Idempotency | ✅ |
| Tách Chat thành microservice mới | ❌ |
| RabbitMQ cho mọi request Chat | ❌ |
| Redis Streams để replay realtime | Để sau |
| AI Model Gateway độc lập | Để sau |
| Agent Versioning hoàn chỉnh | Để sau |
| Vector Database cho lịch sử Chat | Để sau |
| Long-term Memory | Để sau |
| Multi-Agent Orchestration | Để sau |
| Workflow Engine | Để sau |

---

# 24. Chốt kiến trúc đề xuất cho Flex Workspace

Kiến trúc tôi lựa chọn triển khai ở thời điểm hiện tại.

```mermaid
flowchart TB
    GUEST["Guest"] --> UI["Angular Shared Chat UI"]
    USER["User"] --> UI

    UI --> GW["Flex API Gateway"]

    GW --> AUTH["Unified Chat Authentication"]

    AUTH --> GS["Guest Session"]
    AUTH --> JWT["JWT User"]

    GS --> CTX["Chat Execution Context"]
    JWT --> CTX

    subgraph AGENT["Flex Agent Service"]
        CTX --> POLICY["Policy Resolver"]
        POLICY --> ORCH["Chat Orchestrator"]

        ORCH --> PRE["Preflight Service"]
        ORCH --> GEN["Generation Service"]

        PRE --> CONV["Conversation Repository"]
        PRE --> QUOTA["Quota Service"]

        GEN --> BUILDER["Context Builder"]
        GEN --> MODEL["AI Chat Client"]
        GEN --> FINAL["Turn Finalizer"]
    end

    CONV --> DB[("PostgreSQL")]
    FINAL --> DB
    QUOTA --> R[("Redis")]
    GS --> R

    MODEL --> AI["Ollama / LLM Provider"]

    GEN --> SSE["SSE Streaming"]
    SSE --> UI

    style CTX fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    style ORCH fill:#dcfce7,stroke:#16a34a,color:#14532d
```

| Hạng mục | Quyết định kiến trúc |
|---|---|
| Service xử lý Chat | `flex-agent-service` |
| Kiến trúc Backend | Clean Architecture hiện tại |
| Frontend | Angular Shared Chat Components |
| Authentication | JWT + Guest Session |
| Authorization | Actor + Ownership + Scope |
| Database | PostgreSQL `flex_core` |
| Migration | Liquibase qua `flex-database` |
| Cache và Quota | Redis |
| Streaming | HTTP POST + SSE |
| AI Execution | Trực tiếp qua HTTP Request |
| AI Provider | Tái sử dụng AI Client hiện tại |
| Agent | Chuẩn bị Chat Target abstraction |
| Deployment | Kubernetes |
| Rollout | Feature Flag |
| Chiến lược refactor | Incremental, backward compatible |

## Tài liệu kiến trúc nên bổ sung

Trong `flex-workstation`, tôi đề xuất tổ chức như sau.

```text
core/architecture/chat/
├── anonymous-session-chat.md
├── unified-chat-architecture.md
├── unified-chat-refactoring-plan.md
├── authenticated-chat.md
├── guest-conversation-claim.md
└── chat-execution-engine.md
```

Thứ tự thực hiện.

1. **`unified-chat-architecture.md`** — Kiến trúc tổng thể và các nguyên tắc.
2. **`unified-chat-refactoring-plan.md`** — Mapping source code, từng phase, migration và kiểm thử.
3. **`authenticated-chat.md`** — Luồng User Chat, JWT và đồng bộ lịch sử.
4. **`guest-conversation-claim.md`** — Chuyển quyền hội thoại Guest.
5. **`chat-execution-engine.md`** — Xử lý AI bất đồng bộ ở giai đoạn tiếp theo.

**Khuyến nghị cuối cùng của tôi là chưa vội phát triển thêm User Chat bằng một bộ source code riêng. Hãy refactor Guest Chat thành Chat Engine dùng chung trước, chạy lại toàn bộ regression test Guest, sau đó mới bổ sung JWT User và Guest Claim.**

Cách triển khai này tận dụng phần lớn code hiện tại, hạn chế thay đổi Database và tạo nền tảng cho các kiến trúc Model Gateway, Agent Runtime, Knowledge Base và AI Memory tiếp theo.

Phần trên là thiết kế và kế hoạch refactor dựa trên source code GitHub đã kiểm tra. Tôi chưa thay đổi repository, chạy test hay thực hiện migration.
