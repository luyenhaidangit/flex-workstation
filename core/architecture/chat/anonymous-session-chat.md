# Giải pháp kiến trúc trang Chat AI cho người dùng chưa đăng nhập

Nếu xây dựng một sản phẩm Chat AI tương tự ChatGPT, Gemini, Claude, cho phép người dùng truy cập và chat ngay mà không cần đăng nhập, tôi đề xuất triển khai theo mô hình **Anonymous Session (phiên người dùng ẩn danh) kết hợp Server-side Conversation Management (quản lý hội thoại phía server)**.

Người dùng chưa đăng nhập vẫn được hệ thống cấp một định danh tạm thời để quản lý hội thoại, ngữ cảnh, giới hạn sử dụng và chi phí AI.

Tôi sẽ thiết kế theo hướng có thể triển khai Production, sử dụng **.NET, Redis, PostgreSQL, Kubernetes** để phù hợp với các công nghệ bạn đang làm việc.

---

# 1. Yêu cầu nghiệp vụ

## 1.1. Trải nghiệm người dùng

| Chức năng | Chưa đăng nhập | Đã đăng nhập |
|---|---|---|
| Truy cập và chat ngay | ✅ | ✅ |
| Chat nhiều lượt liên tiếp | ✅ | ✅ |
| AI nhớ ngữ cảnh hội thoại | ✅ | ✅ |
| Refresh trang không mất chat | ✅ | ✅ |
| Đóng trình duyệt và mở lại | Trong thời hạn phiên | ✅ |
| Tạo cuộc hội thoại mới | ✅ | ✅ |
| Xem lịch sử hội thoại | Có giới hạn | ✅ |
| Đồng bộ nhiều thiết bị | ❌ | ✅ |
| Sử dụng model cao cấp | Hạn chế | Theo gói |
| Upload file | Hạn chế | ✅ |
| Lưu hội thoại lâu dài | ❌ | ✅ |
| Chuyển lịch sử khi đăng nhập | ✅ | — |

## 1.2. Chính sách sử dụng đề xuất

Các thông số dưới đây là cấu hình khởi điểm, có thể điều chỉnh theo ngân sách và lưu lượng thực tế.

| Thông số | Guest | Free | Pro |
|---|---:|---:|---:|
| Số lượt chat/ngày | 10 | 50 | Theo gói |
| Số request/phút | 5 | 15 | 60 |
| Số request AI đồng thời | 1 | 2 | 5 |
| Thời gian lưu lịch sử | 24 giờ | 30 ngày | Theo chính sách |
| Số hội thoại được lưu | 5 | 100 | Theo gói |
| Input tối đa/lượt | 2.000 token | 8.000 token | 32.000 token |
| Output tối đa/lượt | 1.000 token | 4.000 token | 8.000 token |
| Context tối đa | 8.000 token | 32.000 token | Theo model |

---

# 2. Kiến trúc tổng thể hệ thống

```mermaid
flowchart TB
    U["Người dùng"] --> WEB["Web Chat AI"]

    WEB --> CF["CDN / WAF / Anti Bot"]
    CF --> GW["API Gateway / Ingress"]

    subgraph APP["Application Layer"]
        GW --> API["Chat API"]
        API --> AUTH["Identity & Session"]
        API --> RATE["Rate Limit & Quota"]
        API --> CONV["Conversation Service"]
        API --> AI["AI Orchestrator"]
    end

    subgraph DATA["Data Layer"]
        REDIS[("Redis")]
        DB[("PostgreSQL")]
        MQ["Message Queue"]
        LOG[("ClickHouse")]
    end

    AUTH --> REDIS
    RATE --> REDIS
    CONV --> DB
    CONV --> REDIS

    AI --> ROUTER["Model Gateway"]
    AI --> MQ
    MQ --> LOG

    ROUTER --> GPT["OpenAI"]
    ROUTER --> GEM["Gemini"]
    ROUTER --> CLA["Claude"]
    ROUTER --> LOCAL["Self-hosted LLM"]
```

## 2.1. Vai trò từng thành phần

| Thành phần | Trách nhiệm |
|---|---|
| Web Chat AI | Hiển thị hội thoại, nhập câu hỏi, nhận streaming |
| CDN/WAF | Chống bot, spam, DDoS |
| API Gateway | Điều hướng request, giới hạn kích thước và lưu lượng |
| Identity & Session | Xác định người dùng Guest hoặc đã đăng nhập |
| Rate Limit & Quota | Kiểm soát số lượt chat, token, ngân sách |
| Conversation Service | Quản lý hội thoại và tin nhắn |
| AI Orchestrator | Xây dựng prompt, context và xử lý phản hồi AI |
| Model Gateway | Điều phối các nhà cung cấp AI |
| Redis | Session, cache, quota, khóa đồng thời |
| PostgreSQL | Lưu hội thoại, tin nhắn, thông tin tài khoản |
| Message Queue | Xử lý các tác vụ bất đồng bộ |
| ClickHouse | Phân tích usage, hiệu năng, chi phí |

**Lưu ý:** Các service trong sơ đồ là các thành phần logic. Giai đoạn đầu hoàn toàn có thể triển khai chung trong một ứng dụng .NET theo kiến trúc Modular Monolith.

---

# 3. Giải quyết bài toán định danh người dùng chưa đăng nhập

Đây là phần quan trọng nhất của kiến trúc.

Khi người dùng chưa đăng nhập, hệ thống cần trả lời được những câu hỏi sau.

- Làm sao biết hai request thuộc cùng một người dùng?
- Làm sao biết hội thoại nào thuộc về người dùng nào?
- Làm sao giới hạn số lượt chat?
- Làm sao refresh trang không mất hội thoại?
- Làm sao chuyển dữ liệu khi người dùng đăng nhập?
- Làm sao hạn chế việc xóa cookie để chat miễn phí liên tục?

## 3.1. So sánh các phương án định danh

| Phương án | Ưu điểm | Nhược điểm | Đề xuất |
|---|---|---|---|
| IP Address | Đơn giản | Nhiều người chung IP, IP thay đổi | Bổ trợ |
| LocalStorage UUID | Dễ triển khai | Dễ chỉnh sửa, JavaScript đọc được | Không dùng làm xác thực |
| SessionStorage | Đơn giản | Mất khi đóng tab | Trạng thái giao diện |
| Browser Fingerprint | Có thể nhận diện tương đối | Sai số, quyền riêng tư | Chỉ cân nhắc khi cần |
| Anonymous JWT | Dễ xác thực phân tán | Khó thu hồi nếu hoàn toàn stateless | Có thể dùng |
| HttpOnly Cookie + Redis | Dễ quản lý, thu hồi, đặt TTL | Phụ thuộc Redis | **Khuyến nghị** |

OWASP cũng có hướng dẫn sử dụng session để nhận diện người dùng ẩn danh qua nhiều request. [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html?trk=public_post_comment-text\&utm_source=chatgpt.com)

## 3.2. Phương án đề xuất

Sử dụng ba định danh riêng biệt.

| Định danh | Mục đích | Nơi lưu |
|---|---|---|
| `SessionToken` | Xác thực phiên Guest | HttpOnly Cookie |
| `GuestId` | Định danh nội bộ của khách | Redis, Database |
| `ConversationId` | Định danh cuộc hội thoại | Database, URL |

Ví dụ.

```text
SessionToken   = <256-bit-random-token>
GuestId        = 019fd51b-7eb0-741d-8f94-c1c180b823f9
ConversationId = 019fd52a-8ca1-712e-9a62-d4c280c324e1
```

Một Guest có thể có nhiều Conversation.

Một Conversation có thể có nhiều Message.

```mermaid
flowchart TD
    B["Browser"] --> C["HttpOnly Cookie"]
    C --> S["Guest Session"]
    S --> G["GuestId"]

    G --> C1["Conversation 01"]
    G --> C2["Conversation 02"]
    G --> C3["Conversation 03"]

    C1 --> M1["User Message"]
    C1 --> M2["AI Message"]
    C1 --> M3["User Message tiếp theo"]
```

## 3.3. Cookie được cấp cho người dùng

Backend trả về HTTP Header.

```http
Set-Cookie: __Host-guest_session=<random-token>; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400
```

| Thuộc tính | Ý nghĩa |
|---|---|
| HttpOnly | JavaScript không đọc được cookie |
| Secure | Chỉ truyền qua HTTPS |
| SameSite=Lax | Hạn chế một số request cross-site |
| Max-Age=86400 | Tồn tại tối đa 24 giờ theo cấu hình |
| Path=/ | Áp dụng trên toàn bộ website |
| __Host- | Ràng buộc cookie với host, không khai báo Domain |

Backend sinh token bằng bộ sinh số ngẫu nhiên an toàn, chỉ lưu giá trị băm của token tại Redis. Cookie cần kết hợp kiểm tra CSRF cho các API thay đổi dữ liệu. [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet?utm_source=chatgpt.com)

## 3.4. Dữ liệu lưu trong Redis

**Key**

```text
guest:session:{sha256_session_token}
```

**Value**

```json
{
  "guestId": "019fd51b-7eb0-741d-8f94-c1c180b823f9",
  "type": "guest",
  "createdAt": "2026-12-29T08:00:00Z",
  "lastActiveAt": "2026-12-29T08:15:00Z",
  "expiresAt": "2026-12-30T08:00:00Z",
  "status": "active",
  "policy": "guest_default"
}
```

```text
TTL = 86400 seconds
```

Tôi đề xuất sử dụng thời hạn tuyệt đối 24 giờ cho Guest ở phiên bản đầu tiên. Việc chat tiếp không tự động gia hạn vô thời hạn.

---

# 4. Luồng xử lý khi người dùng truy cập website

Có hai thời điểm có thể khởi tạo Guest Session.

| Phương án | Mô tả |
|---|---|
| Eager Initialization | Tạo Guest ngay khi mở website |
| Lazy Initialization | Chỉ tạo Guest khi gửi câu hỏi đầu tiên |

**Tôi khuyến nghị Lazy Initialization** để tránh tạo hàng loạt session cho bot, crawler hoặc người chỉ truy cập trang rồi thoát.

## 4.1. Luồng mở trang

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Frontend
    participant BE as Chat API
    participant R as Redis
    participant DB as PostgreSQL

    U->>FE: Truy cập website
    FE->>BE: GET /api/session

    alt Đã đăng nhập
        BE-->>FE: User profile và quota
    else Có Guest Cookie
        BE->>R: Kiểm tra Session
        alt Session hợp lệ
            R-->>BE: GuestId
            BE->>DB: Lấy danh sách hội thoại
            DB-->>BE: Conversations
            BE-->>FE: Guest và lịch sử
        else Session hết hạn
            BE-->>FE: Anonymous
        end
    else Chưa có Cookie
        BE-->>FE: Anonymous
    end

    FE-->>U: Hiển thị giao diện Chat
```

Khi người dùng chỉ mở website, hệ thống chưa cần tạo GuestId, chưa cần ghi Database và chưa gọi AI.

## 4.2. Các trạng thái định danh

```mermaid
stateDiagram-v2
    [*] --> Anonymous
    Anonymous --> Guest: Gửi tin nhắn đầu tiên
    Anonymous --> Authenticated: Đăng nhập
    Guest --> Guest: Tiếp tục chat
    Guest --> Authenticated: Đăng nhập và nhận lịch sử
    Guest --> Anonymous: Hết hạn hoặc xóa phiên
    Authenticated --> Anonymous: Đăng xuất
```

---

# 5. Luồng xử lý gửi câu hỏi đầu tiên

Đây là luồng chính của toàn bộ hệ thống.

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Frontend
    participant API as Chat API
    participant R as Redis
    participant DB as PostgreSQL
    participant AI as AI Provider

    U->>FE: Nhập câu hỏi
    FE->>API: POST /api/guest/session
    API->>R: Tạo Guest Session
    API-->>FE: Set-Cookie

    FE->>API: POST /api/chat/stream
    API->>R: Xác thực Session
    R-->>API: GuestId

    API->>DB: Kiểm tra request trùng
    API->>R: Kiểm tra và giữ quota

    alt Vượt giới hạn
        API-->>FE: HTTP 429
        FE-->>U: Đề nghị đăng nhập
    else Được phép
        API->>DB: Tạo Conversation
        API->>DB: Lưu User Message
        API->>API: Xây dựng Prompt
        API->>AI: Gửi yêu cầu Streaming

        loop Nhận từng phần nội dung
            AI-->>API: Text Delta
            API-->>FE: SSE Delta
            FE-->>U: Hiển thị nội dung
        end

        AI-->>API: Hoàn thành và Usage
        API->>DB: Lưu AI Message và Usage
        API->>R: Đối soát quota
        API-->>FE: SSE Completed
    end
```

## 5.1. Chi tiết các bước xử lý Backend

| Bước | Xử lý |
|---:|---|
| 1 | Kiểm tra kích thước request và định dạng dữ liệu |
| 2 | Xác thực Guest Session hoặc User |
| 3 | Kiểm tra quyền truy cập hội thoại nếu có |
| 4 | Kiểm tra request đã xử lý hay chưa |
| 5 | Kiểm tra rate limit, token và ngân sách |
| 6 | Giữ quota, giới hạn request đồng thời |
| 7 | Tạo Conversation nếu là chat mới |
| 8 | Lưu tin nhắn người dùng |
| 9 | Lấy lịch sử hội thoại |
| 10 | Xây dựng context gửi AI |
| 11 | Gọi AI Provider |
| 12 | Streaming kết quả về Frontend |
| 13 | Lưu phản hồi AI |
| 14 | Ghi nhận chi phí thực tế |
| 15 | Giải phóng khóa và quota còn dư |

---

# 6. Luồng chat tiếp theo và cách AI nhớ ngữ cảnh

Giả sử người dùng thực hiện hội thoại sau.

> **User:** Tôi đang sử dụng PostgreSQL 16.
>
> **AI:** Bạn cần hỗ trợ vấn đề gì với PostgreSQL?
>
> **User:** Làm sao kiểm tra các câu query chậm?

Để AI hiểu câu hỏi thứ hai đang đề cập đến PostgreSQL 16, Backend cần quản lý context hội thoại.

## 6.1. Frontend gửi lên Backend

```json
{
  "conversationId": "conv_001",
  "clientMessageId": "msg_003",
  "content": "Làm sao kiểm tra các câu query chậm?"
}
```

Frontend chỉ cần gửi câu hỏi mới cùng định danh hội thoại.

## 6.2. Backend xây dựng request gửi AI

```json
{
  "model": "guest-default",
  "messages": [
    {
      "role": "system",
      "content": "Bạn là trợ lý AI hữu ích."
    },
    {
      "role": "user",
      "content": "Tôi đang sử dụng PostgreSQL 16."
    },
    {
      "role": "assistant",
      "content": "Bạn cần hỗ trợ vấn đề gì với PostgreSQL?"
    },
    {
      "role": "user",
      "content": "Làm sao kiểm tra các câu query chậm?"
    }
  ],
  "stream": true
}
```

Đây là cấu trúc minh họa nội bộ. Model Gateway sẽ chuyển đổi sang định dạng tương ứng của từng nhà cung cấp.

## 6.3. Kiến trúc quản lý Context

```mermaid
flowchart TD
    A["Câu hỏi mới"] --> B["Context Builder"]

    S["System Prompt"] --> B
    H["Lịch sử gần nhất"] --> B
    M["Tóm tắt lịch sử cũ"] --> B
    K["Dữ liệu RAG nếu có"] --> B

    B --> T["Token Counter"]
    T --> D{"Vượt giới hạn?"}

    D -->|Có| R["Rút gọn lịch sử"]
    R --> T

    D -->|Không| AI["AI Provider"]
```

## 6.4. Chiến lược tối ưu Context

| Phương án | Chi phí | Khả năng nhớ |
|---|---|---|
| Gửi toàn bộ lịch sử | Cao khi chat dài | Tốt trong giới hạn context |
| Chỉ gửi 5–10 lượt gần nhất | Thấp | Mất thông tin cũ |
| Tóm tắt lịch sử cũ | Trung bình | Có thể mất chi tiết |
| Summary + Recent Messages | Cân bằng | Tốt |
| Vector Search + Memory | Phức tạp hơn | Phù hợp hội thoại dài |

Đối với Guest, tôi đề xuất sử dụng Sliding Window theo token ở giai đoạn đầu, chỉ bổ sung Summary khi cần.

Ví dụ phân bổ context 8.000 token.

| Thành phần | Token |
|---|---:|
| System Prompt | 500 |
| Summary | 1.000 |
| Recent Messages | 3.500 |
| Câu hỏi hiện tại | 2.000 |
| Dự phòng Output | 1.000 |
| **Tổng** | **8.000** |

Chưa cần triển khai Vector Database chỉ để phục vụ chức năng nhớ các tin nhắn trong cùng một cuộc hội thoại.

---

# 7. Giải pháp lưu trữ dữ liệu

## 7.1. So sánh các phương án

| Tiêu chí | LocalStorage | Redis | PostgreSQL | Redis + PostgreSQL |
|---|---|---|---|---|
| Refresh không mất chat | ✅ | ✅ | ✅ | ✅ |
| Quản lý quyền phía server | ❌ | ✅ | ✅ | ✅ |
| Tự động hết hạn | Tự xử lý | ✅ | Cần Job | ✅ |
| Tốc độ truy xuất | Cao | Rất cao | Tốt | Rất cao |
| Khả năng phục hồi dữ liệu | Thấp | Tùy cấu hình | Cao | Cao |
| Chuyển lịch sử khi login | Phức tạp | Được | Tốt | Tốt |
| Kiểm soát chi phí | Hạn chế | Tốt | Tốt | Tốt |
| Độ phức tạp | Thấp | Thấp | Trung bình | Trung bình |

### Phương án tôi đề xuất

| Loại dữ liệu | Nơi lưu |
|---|---|
| Guest Session | Redis |
| Rate Limit | Redis |
| Token Quota | Redis |
| Distributed Lock | Redis |
| Context Cache | Redis |
| Conversation | PostgreSQL |
| Message | PostgreSQL |
| AI Request | PostgreSQL |
| Usage và chi phí cần đối soát | PostgreSQL |
| Analytics | ClickHouse nếu cần |
| Cấu hình giao diện | LocalStorage |
| Nội dung đang nhập | SessionStorage nếu cần |

PostgreSQL là nguồn dữ liệu chính của hội thoại. Redis phục vụ những dữ liệu ngắn hạn và truy xuất thường xuyên.

---

# 8. Thiết kế Database

## 8.1. Sơ đồ ERD

```mermaid
erDiagram
    USERS o|--o{ CONVERSATIONS : owns
    GUESTS o|--o{ CONVERSATIONS : owns
    CONVERSATIONS ||--o{ MESSAGES : contains
    CONVERSATIONS ||--o{ AI_REQUESTS : generates
    AI_REQUESTS ||--o{ MESSAGES : produces
    AI_REQUESTS ||--o{ AI_USAGE : records

    USERS {
        uuid id PK
        string email
        string plan
        timestamptz created_at
    }

    GUESTS {
        uuid id PK
        string status
        timestamptz created_at
        timestamptz expires_at
        uuid claimed_by
    }

    CONVERSATIONS {
        uuid id PK
        uuid user_id FK
        uuid guest_id FK
        string title
        text summary
        timestamptz created_at
        timestamptz updated_at
        timestamptz expires_at
    }

    MESSAGES {
        uuid id PK
        uuid conversation_id FK
        uuid request_id FK
        string role
        text content
        bigint sequence_no
        int token_count
        string status
        timestamptz created_at
    }

    AI_REQUESTS {
        uuid id PK
        uuid conversation_id FK
        uuid client_message_id
        string model
        string status
        timestamptz created_at
        timestamptz completed_at
    }

    AI_USAGE {
        uuid id PK
        uuid request_id FK
        string provider
        int input_tokens
        int output_tokens
        numeric cost
        int latency_ms
    }
```

## 8.2. Bảng Conversations

```sql
CREATE TABLE conversations (
    id UUID PRIMARY KEY,

    user_id UUID NULL,
    guest_id UUID NULL,

    title VARCHAR(255) NULL,
    summary TEXT NULL,

    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NULL,

    CONSTRAINT chk_conversation_owner CHECK (
        (user_id IS NOT NULL AND guest_id IS NULL)
        OR
        (user_id IS NULL AND guest_id IS NOT NULL)
    )
);

CREATE INDEX idx_conversations_user_updated
    ON conversations (user_id, updated_at DESC)
    WHERE user_id IS NOT NULL;

CREATE INDEX idx_conversations_guest_updated
    ON conversations (guest_id, updated_at DESC)
    WHERE guest_id IS NOT NULL;

CREATE INDEX idx_conversations_expires_at
    ON conversations (expires_at)
    WHERE guest_id IS NOT NULL AND expires_at IS NOT NULL;
```

PostgreSQL hỗ trợ kiểu `UUID` native (nên sinh `UUIDv7` ở tầng ứng dụng để tối ưu locality cho B-tree index; từ PostgreSQL 18 có thể dùng `uuidv7()` native) và Partial Index giúp giảm đáng kể kích thước index cho các truy vấn theo `user_id`, `guest_id` và cleanup dữ liệu hết hạn.

Ví dụ dữ liệu.

| id | user_id | guest_id | title | expires_at |
|---|---|---|---|---|
| C001 | NULL | G001 | Tối ưu PostgreSQL | 30/12/2026 |
| C002 | NULL | G001 | Kubernetes | 30/12/2026 |
| C003 | U001 | NULL | CI/CD Database | NULL |

Một cuộc hội thoại chỉ có duy nhất một chủ sở hữu tại một thời điểm.

## 8.3. Bảng Messages

```sql
CREATE TABLE messages (
    id UUID PRIMARY KEY,

    conversation_id UUID NOT NULL,
    request_id UUID NOT NULL,

    role VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,

    sequence_no BIGINT NOT NULL,
    token_count INTEGER NOT NULL DEFAULT 0,

    status VARCHAR(20) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL,

    CONSTRAINT uq_messages_conversation_sequence
        UNIQUE (conversation_id, sequence_no),

    CONSTRAINT fk_messages_conversation
        FOREIGN KEY (conversation_id)
        REFERENCES conversations(id)
        ON DELETE CASCADE
);

CREATE INDEX idx_messages_request_id
    ON messages (request_id);
```

Các trạng thái Message có thể sử dụng.

| Status | Ý nghĩa |
|---|---|
| `pending` | Đang chờ xử lý |
| `streaming` | AI đang trả lời |
| `completed` | Đã hoàn thành |
| `failed` | Xử lý thất bại |
| `cancelled` | Người dùng dừng |
| `interrupted` | Bị gián đoạn |

Hai đoạn SQL trên minh họa các bảng chính. Khi triển khai cần bổ sung đầy đủ foreign key tới bảng Guest, User, AI Request và quy tắc xóa dữ liệu tương ứng.

---

# 9. Thiết kế Redis

Đề xuất quy ước Redis Key như sau.

| Redis Key | Kiểu dữ liệu | TTL |
|---|---|---|
| `guest:session:{tokenHash}` | String | 24h |
| `guest:profile:{guestId}` | Hash | 24h |
| `quota:guest:{guestId}:{date}` | Counter | Đến kỳ reset |
| `quota:ip:{ipHash}:{date}` | Counter | Đến kỳ reset |
| `rate:guest:{guestId}:{minute}` | Counter | 60–120s |
| `rate:ip:{ipHash}:{minute}` | Counter | 60–120s |
| `chat:context:{conversationId}` | String | 30 phút |
| `chat:lock:{guestId}` | String | 120s, có gia hạn |
| `chat:request:{requestId}` | Hash | 15 phút |
| `chat:cancel:{requestId}` | String | 120s |
| `budget:guest:{date}` | Counter | Đến kỳ reset |

TTL của cache chứa nội dung Guest không được vượt quá thời điểm hết hạn của hội thoại.

Khi xóa hội thoại hoặc chuyển chủ sở hữu cần chủ động invalidate cache liên quan.

---

# 10. Thiết kế API

## 10.1. Danh sách API

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | `/api/session` | Kiểm tra phiên hiện tại |
| POST | `/api/guest/session` | Khởi tạo Guest Session |
| DELETE | `/api/guest/session` | Xóa phiên Guest |
| GET | `/api/conversations` | Danh sách hội thoại |
| POST | `/api/conversations` | Tạo hội thoại |
| GET | `/api/conversations/{id}` | Chi tiết hội thoại |
| GET | `/api/conversations/{id}/messages` | Lấy tin nhắn |
| DELETE | `/api/conversations/{id}` | Xóa hội thoại |
| PATCH | `/api/conversations/{id}` | Đổi tên hội thoại |
| POST | `/api/chat/stream` | Gửi tin nhắn |
| GET | `/api/chat/requests/{id}` | Kiểm tra trạng thái |
| POST | `/api/chat/requests/{id}/stop` | Dừng AI |
| GET | `/api/quota` | Lấy hạn mức |
| POST | `/api/guest/claim` | Nhận lịch sử Guest khi đăng nhập |

## 10.2. API kiểm tra Session

```http
GET /api/session
```

Khi chưa có session.

```json
{
  "type": "anonymous",
  "isAuthenticated": false,
  "canChat": true
}
```

Khi đã có Guest Session.

```json
{
  "type": "guest",
  "isAuthenticated": false,
  "canChat": true,
  "expiresAt": "2026-12-30T08:00:00Z",
  "quota": {
    "limit": 10,
    "used": 3,
    "remaining": 7
  }
}
```

## 10.3. API gửi tin nhắn

```http
POST /api/chat/stream
Content-Type: application/json
Idempotency-Key: 019fd51b-7eb0-741d-8f94-c1c180b823f9
```

```json
{
  "conversationId": null,
  "content": "Giải thích kiến trúc Kubernetes",
  "model": "auto"
}
```

Nếu `conversationId = null`, Backend tự tạo cuộc hội thoại mới.

Nếu `conversationId` có giá trị, Backend kiểm tra quyền sở hữu trước khi xử lý.

Frontend không truyền `guestId`, `userId`, `role`, `systemPrompt` hoặc giá model để quyết định quyền sử dụng.

---

# 11. Giải pháp Streaming phản hồi AI

## 11.1. So sánh các giao thức

| Tiêu chí | HTTP thông thường | SSE | WebSocket |
|---|---|---|---|
| Hiển thị từng phần câu trả lời | ❌ | ✅ | ✅ |
| Giao tiếp hai chiều liên tục | ❌ | ❌ | ✅ |
| Độ phức tạp | Thấp | Thấp | Cao |
| Triển khai qua Gateway | Dễ | Dễ nếu cấu hình đúng | Cần cấu hình phù hợp |
| Chat AI dạng text | Trung bình | Rất phù hợp | Phù hợp |
| Voice AI realtime | Hạn chế | Hạn chế | Phù hợp |

**Khuyến nghị sử dụng HTTP POST + SSE Response thông qua Fetch API.**

Fetch API cho phép Frontend đọc từng phần dữ liệu từ `ReadableStream` khi Backend đang trả kết quả. [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Response/body?utm_source=chatgpt.com)

## 11.2. Ví dụ dữ liệu Streaming

```http
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-store
X-Accel-Buffering: no
```

```text
event: started
data: {"conversationId":"C001","requestId":"R001"}

event: delta
data: {"content":"Kubernetes"}

event: delta
data: {"content":" là một nền tảng"}

event: delta
data: {"content":" điều phối container."}

event: completed
data: {"messageId":"M002","remainingQuota":9}
```

## 11.3. Luồng ghi dữ liệu khi Streaming

```mermaid
flowchart TD
    AI["AI Provider"] --> API["Chat API"]

    API --> BUF["Buffer trong bộ nhớ"]
    API --> SSE["SSE Response"]
    SSE --> UI["Frontend"]

    BUF --> DONE{"Hoàn thành?"}

    DONE -->|Chưa| CHECK["Checkpoint định kỳ nếu cần"]
    CHECK --> DB[("PostgreSQL")]

    DONE -->|Rồi| SAVE["Lưu nội dung hoàn chỉnh"]
    SAVE --> DB
```

Không nên ghi PostgreSQL theo từng token vì sẽ phát sinh quá nhiều thao tác ghi.

Đề xuất thực hiện như sau.

- Lưu User Message ngay khi chấp nhận request.
- Tạo Assistant Message trạng thái `streaming`.
- Tổng hợp nội dung bằng buffer.
- Có thể checkpoint mỗi 3–5 giây đối với phản hồi dài.
- Khi hoàn thành, cập nhật toàn bộ nội dung và usage.
- Khi bị gián đoạn, lưu phần đã nhận và đánh dấu `interrupted`.

---

# 12. Giải pháp chống lạm dụng và kiểm soát chi phí

Đây là rủi ro lớn nhất khi mở tính năng Chat AI miễn phí cho người dùng chưa đăng nhập.

Nếu chỉ giới hạn theo GuestId, người dùng có thể xóa cookie để tạo phiên mới.

Nếu chỉ giới hạn theo IP, nhiều người trong cùng công ty hoặc mạng di động có thể bị ảnh hưởng.

Do đó cần triển khai nhiều lớp kiểm soát.

```mermaid
flowchart TD
    R["Request"] --> W["WAF / Bot Detection"]
    W --> IP["IP Rate Limit"]
    IP --> S["Session Rate Limit"]
    S --> Q["Daily Quota"]
    Q --> T["Token Limit"]
    T --> C["Concurrent Request Limit"]
    C --> B["Global Budget Limit"]
    B --> AI["AI Provider"]

    IP -.-> D["Từ chối hoặc yêu cầu xác minh"]
    S -.-> D
    Q -.-> D
    T -.-> D
    C -.-> D
    B -.-> D
```

OWASP khuyến nghị kiểm soát đồng thời request, số token, chi phí dự kiến và áp dụng trần ngân sách có khả năng dừng xử lý thực tế. [OWASP Gen AI Security Project](https://genai.owasp.org/llm2026/llm062026-unbounded-consumption/?utm_source=chatgpt.com)

## 12.1. Chính sách Rate Limit đề xuất

| Điều kiện | Giới hạn minh họa | Xử lý |
|---|---:|---|
| Guest chat/phút | 5 | HTTP 429 |
| Guest chat/ngày | 10 | Yêu cầu đăng nhập |
| IP chat/phút | 30 | Xác minh hoặc giới hạn |
| IP tạo Guest/giờ | 20 | CAPTCHA |
| Guest request đồng thời | 1 | HTTP 409 hoặc 429 |
| Input | 2.000 token | Yêu cầu rút gọn |
| Output | 1.000 token | Giới hạn tại AI Provider |
| Thời gian xử lý | 90 giây | Hủy request |
| Ngân sách Guest/ngày | 100 USD | Tạm dừng Guest khi hết |

Không nên hiển thị CAPTCHA ngay từ đầu cho tất cả người dùng. Chỉ kích hoạt khi có tín hiệu bất thường.

## 12.2. Cơ chế giữ quota trước khi gọi AI

Giả sử người dùng chỉ còn một lượt chat nhưng đồng thời gửi 10 request.

Nếu hệ thống xử lý lần lượt theo logic đọc quota, gọi AI rồi mới trừ quota, có nguy cơ cả 10 request cùng được chấp nhận.

Giải pháp là sử dụng thao tác nguyên tử trong Redis, ví dụ Lua Script hoặc Redis Functions cho những key có thể xử lý nguyên tử cùng nhau.

```mermaid
sequenceDiagram
    participant A as Request A
    participant B as Request B
    participant R as Redis
    participant AI as AI Provider

    A->>R: Reserve quota
    R-->>A: Thành công, còn 0 lượt

    B->>R: Reserve quota
    R-->>B: Từ chối

    A->>AI: Gọi AI
    AI-->>A: Response và Usage

    A->>R: Đối soát quota
```

Ngoài số lượt chat, nên giữ trước chi phí tối đa dự kiến của request và đối soát theo chi phí thực tế sau khi AI trả lời.

Với Redis Cluster, cần thiết kế hash slot phù hợp hoặc tách cơ chế giữ ngân sách toàn hệ thống sang thành phần có giao dịch riêng.

## 12.3. Người dùng xóa cookie thì xử lý thế nào?

| Hành động | Hệ thống xử lý |
|---|---|
| Refresh trang | Giữ nguyên Guest |
| Mở tab mới | Dùng chung cookie |
| Đóng và mở trình duyệt | Giữ Guest nếu cookie còn hạn |
| Xóa cookie | Mất quyền truy cập Guest cũ |
| Mở trình duyệt ẩn danh | Guest mới |
| Đổi trình duyệt | Guest mới |
| Đổi IP nhưng giữ cookie | Vẫn là Guest cũ |
| Tạo nhiều Guest bất thường | Giới hạn IP, CAPTCHA, kiểm tra rủi ro |

**Không thể đảm bảo tuyệt đối một người thật chỉ sử dụng đúng 10 lượt miễn phí nếu không yêu cầu xác thực danh tính.**

Mục tiêu thực tế là tăng chi phí lạm dụng và giới hạn tổng thiệt hại tài chính.

---

# 13. Luồng đăng nhập và chuyển lịch sử Guest

Đây là tính năng quan trọng để tăng tỷ lệ chuyển đổi từ người dùng Guest sang tài khoản đăng ký.

## 13.1. Trước khi đăng nhập

| Conversation | GuestId | UserId |
|---|---|---|
| C001 | G001 | NULL |
| C002 | G001 | NULL |
| C003 | G001 | NULL |

## 13.2. Luồng xử lý

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Frontend
    participant AUTH as Auth Service
    participant API as Chat API
    participant DB as PostgreSQL
    participant R as Redis

    U->>FE: Đăng nhập
    FE->>AUTH: Xác thực tài khoản
    AUTH-->>FE: Phiên đăng nhập mới

    FE-->>U: Đề nghị lưu lịch sử Guest
    U->>FE: Đồng ý

    FE->>API: POST /api/guest/claim
    API->>R: Xác minh Guest Session
    API->>DB: Bắt đầu Transaction
    API->>DB: Khóa và xác minh Guest
    API->>DB: Chuyển quyền Conversation
    API->>DB: Đánh dấu Guest đã nhận
    API->>DB: Commit

    API->>R: Thu hồi Guest Session
    API-->>FE: Xóa Guest Cookie
    FE-->>U: Hiển thị lịch sử đã lưu
```

## 13.3. SQL chuyển hội thoại

Trong transaction, sau khi khóa bản ghi Guest và xác minh quyền sở hữu.

```sql
UPDATE conversations
SET
    user_id = @UserId,
    guest_id = NULL,
    expires_at = NULL
WHERE guest_id = @GuestId
  AND user_id IS NULL
  AND expires_at > NOW();
```

Nếu gói tài khoản có chính sách giới hạn lưu trữ thì cập nhật `expires_at` theo gói tương ứng.

## 13.4. Sau khi đăng nhập

| Conversation | GuestId | UserId |
|---|---|---|
| C001 | NULL | U001 |
| C002 | NULL | U001 |
| C003 | NULL | U001 |

Không cần copy dữ liệu bảng Messages vì `ConversationId` vẫn giữ nguyên.

Các điểm cần chú ý.

- Guest chỉ được chuyển quyền một lần.
- Xác minh đồng thời phiên Guest và phiên đăng nhập mới.
- Không nhận GuestId tùy ý từ Frontend.
- Khóa Guest khi chuyển quyền, xử lý request đang chạy.
- Thu hồi phiên Guest sau khi hoàn thành.
- Không tự động chuyển lịch sử nhạy cảm trên máy tính dùng chung nếu người dùng chưa đồng ý.

---

# 14. Xử lý các trường hợp bất thường

## 14.1. Người dùng refresh khi AI đang trả lời

Có hai phương án triển khai.

### Phương án A — Xử lý trực tiếp trong HTTP Request

```mermaid
flowchart LR
    FE["Frontend"] --> API["Chat API"]
    API --> AI["AI Provider"]
    AI --> API
    API --> FE
```

Khi trình duyệt mất kết nối, Backend yêu cầu hủy xử lý AI, lưu phần nội dung đã nhận, cập nhật trạng thái và đối soát chi phí.

Ưu điểm là đơn giản, tiết kiệm tài nguyên.

Nhược điểm là refresh trang có thể làm gián đoạn câu trả lời.

### Phương án B — Tách AI Worker khỏi HTTP Request

```mermaid
flowchart TD
    FE["Frontend"] --> API["Chat API"]
    API --> Q["Job Queue"]
    Q --> W["AI Worker"]
    W --> AI["AI Provider"]
    AI --> W

    W --> R[("Redis Streams")]
    W --> DB[("PostgreSQL")]

    R --> SSE["Streaming API"]
    SSE --> FE
```

API trả về `requestId`. Worker tiếp tục xử lý ngay cả khi người dùng refresh trang.

Frontend kết nối lại để nhận nội dung đang xử lý, dựa trên `requestId` và vị trí sự kiện cuối cùng đã nhận.

| Tiêu chí | Phương án A | Phương án B |
|---|---|---|
| Độ phức tạp | Thấp | Cao |
| Chi phí hạ tầng | Thấp | Cao hơn |
| Refresh vẫn tiếp tục sinh câu trả lời | ❌ | ✅ |
| Khôi phục streaming | Hạn chế | Tốt |
| Phù hợp MVP | ✅ | Tùy nhu cầu |
| Tác vụ AI kéo dài | Hạn chế | ✅ |
| AI Agent | Hạn chế | ✅ |

Tôi đề xuất phương án A cho Chat AI dạng text thông thường ở giai đoạn đầu. Phương án B phù hợp khi sản phẩm yêu cầu tiếp tục xử lý sau khi mất kết nối hoặc có các tác vụ AI kéo dài.

## 14.2. Các tình huống khác

| Tình huống | Giải pháp |
|---|---|
| Người dùng nhấn gửi hai lần | Idempotency Key |
| Hai tab cùng gửi câu hỏi | Khóa đồng thời theo Guest hoặc Conversation |
| AI Provider timeout | Timeout, lưu trạng thái thất bại |
| AI Provider trả 429 | Backoff hoặc fallback có kiểm soát |
| Mất mạng khi streaming | Lưu partial response |
| Redis mất kết nối | Tạm từ chối Guest nếu không xác minh được quota |
| PostgreSQL mất kết nối | Không tiếp nhận request mới nếu chưa lưu được |
| Pod restart | Reconciliation Job xử lý request bị treo |
| Người dùng bấm Stop | Hủy upstream và ghi nhận chi phí |
| Request bị retry | Tra cứu kết quả theo Idempotency Key |
| Session hết hạn | Yêu cầu tạo phiên mới |
| Hội thoại hết hạn | Từ chối truy cập và đưa vào luồng xóa |
| Đăng nhập khi AI đang trả lời | Chờ hoàn thành hoặc hủy trước khi claim |

### Tránh gọi AI hai lần

Nên có unique constraint trong Database theo định danh người gửi và `client_message_id`.

```sql
CONSTRAINT uq_ai_requests_actor_client_message UNIQUE (
    actor_type,
    actor_id,
    client_message_id
)
```

Việc giữ bản ghi request phải được thực hiện nguyên tử trước khi gọi AI, kể cả khi cuộc hội thoại mới chưa tồn tại.

Nếu request đang chạy, trả trạng thái hiện tại. Nếu đã hoàn thành, trả kết quả đã lưu. Nếu không xác định được nhà cung cấp đã xử lý hay chưa, tránh tự động gọi lại gây tính phí hai lần.

---

# 15. Thiết kế bảo mật

## 15.1. Kiểm tra quyền sở hữu hội thoại

Đây là yêu cầu bắt buộc đối với tất cả API đọc, sửa, xóa và tiếp tục hội thoại.

Ví dụ truy vấn cho Guest.

```sql
SELECT
    id,
    title,
    created_at
FROM conversations
WHERE id = @ConversationId
  AND guest_id = @CurrentGuestId
  AND user_id IS NULL
  AND expires_at > NOW();
```

`@CurrentGuestId` được Backend xác định từ session đã xác thực.

Việc biết `ConversationId` không đồng nghĩa với việc có quyền xem nội dung.

## 15.2. Các lớp bảo mật cần có

| Rủi ro | Giải pháp |
|---|---|
| Đọc hội thoại của người khác | Ownership Check |
| Đánh cắp Session | HttpOnly, Secure, HTTPS |
| CSRF | Origin Validation, CSRF Token, SameSite |
| XSS từ nội dung AI | Markdown Sanitization, CSP |
| Lộ API Key | Chỉ lưu tại Backend, Secret Manager |
| Giả mạo model cao cấp | Backend kiểm tra quyền sử dụng model |
| Prompt Injection | Tách chỉ dẫn hệ thống, giới hạn quyền Tool |
| Spam request | Rate Limit, CAPTCHA |
| Request kích thước lớn | Giới hạn Body và Token |
| Lộ nội dung qua log | Masking, không log prompt mặc định |
| Lộ dữ liệu qua cache | Cache-Control no-store, kiểm tra ownership |
| Lạm dụng công cụ AI | Guest chỉ được sử dụng danh sách Tool cho phép |

Đối với Guest, tôi đề xuất ban đầu chỉ cho phép chat text, không cấp quyền thao tác Database nội bộ, thực thi lệnh server hoặc truy cập dữ liệu riêng của tài khoản.

---

# 16. Chính sách xóa dữ liệu Guest

Nếu quy định Guest chỉ được lưu lịch sử trong 24 giờ, cần xử lý ở cả tầng truy cập và tầng lưu trữ.

```mermaid
flowchart TD
    A["Guest được tạo"] --> B["expires_at = thời điểm tạo + 24h"]
    B --> C{"Đã hết hạn?"}

    C -->|Chưa| D["Cho phép truy cập"]
    C -->|Rồi| E["Chặn truy cập ngay"]

    E --> R["Redis Session hết TTL"]
    E --> J["Cleanup Job"]

    J --> M["Xóa Messages"]
    J --> V["Xóa Conversations"]
    J --> G["Xóa Guest"]
    J --> F["Xóa file và cache liên quan"]
```

Đề xuất chạy Kubernetes CronJob mỗi 10 phút.

```yaml
schedule: "*/10 * * * *"
```

Xóa dữ liệu theo batch để hạn chế ảnh hưởng Database (PostgreSQL không hỗ trợ `ORDER BY ... LIMIT` trực tiếp trong `DELETE`, nên dùng subquery kèm `FOR UPDATE SKIP LOCKED` để an toàn khi chạy đồng thời).

```sql
DELETE FROM conversations
WHERE id IN (
    SELECT id
    FROM conversations
    WHERE expires_at <= NOW()
      AND guest_id IS NOT NULL
    ORDER BY expires_at
    LIMIT 1000
    FOR UPDATE SKIP LOCKED
);
```

Cần cấu hình quan hệ cascade hoặc xóa dữ liệu liên quan theo đúng thứ tự, bao gồm AI Request. Với lưu lượng Guest lớn, cần tinh chỉnh `autovacuum` cho bảng `conversations` và `messages` để tránh phình bảng (table bloat) do thao tác xóa định kỳ.

Ngoài ra, phải xác định chính sách lưu trữ của backup, log và nhà cung cấp AI. Không nên cam kết mọi bản sao dữ liệu biến mất tuyệt đối sau 24 giờ nếu các thành phần này có thời hạn lưu trữ khác.

---

# 17. Kiến trúc triển khai trên Kubernetes

Với stack hiện tại của bạn, tôi đề xuất triển khai như sau.

```mermaid
flowchart TB
    USER["Internet"] --> CF["CDN / WAF"]
    CF --> ING["Ingress Controller"]

    subgraph K8S["Kubernetes Cluster"]
        ING --> WEB["Frontend Service"]
        ING --> SVC["Chat API Service"]

        WEB --> FE1["Frontend Pod 1"]
        WEB --> FE2["Frontend Pod 2"]

        SVC --> P1["Chat API Pod 1"]
        SVC --> P2["Chat API Pod 2"]
        SVC --> P3["Chat API Pod 3"]

        JOB["Cleanup CronJob"]
        WORKER["Background Worker"]
        HPA["HPA"]
    end

    P1 --> DATA["Data Access Layer"]
    P2 --> DATA
    P3 --> DATA

    DATA --> REDIS[("Redis HA")]
    DATA --> PG[("PostgreSQL HA")]

    JOB --> PG
    WORKER --> PG

    P1 --> LLM["AI Provider Gateway"]
    P2 --> LLM
    P3 --> LLM

    HPA -.-> SVC
```

## 17.1. Công nghệ đề xuất

| Layer | Công nghệ |
|---|---|
| Frontend | Next.js hoặc React + TypeScript |
| Backend | ASP.NET Core |
| Streaming | SSE + Fetch API |
| ORM | EF Core (Npgsql) hoặc Dapper |
| Distributed Cache | Redis |
| Database | PostgreSQL 16+ |
| Message Queue | RabbitMQ hoặc Kafka khi cần |
| Container | Docker |
| Orchestration | Kubernetes |
| Gateway | Ingress hoặc Gateway API |
| Monitoring | Prometheus + Grafana |
| Distributed Tracing | OpenTelemetry |
| Logging | Loki hoặc ELK |
| Analytics | ClickHouse |
| CI/CD | GitLab CI + Argo CD |
| Secret Management | Vault hoặc hệ thống quản lý secret tương đương |

## 17.2. Có cần Sticky Session không?

**Không cần Sticky Session** nếu Session, Conversation, Quota và trạng thái dùng chung đã được quản lý bên ngoài từng Pod.

```mermaid
sequenceDiagram
    participant U as User
    participant LB as Load Balancer
    participant P1 as Pod 1
    participant P2 as Pod 2
    participant R as Redis
    participant DB as PostgreSQL

    U->>LB: Câu hỏi 1
    LB->>P1: Forward
    P1->>R: Kiểm tra Session
    P1->>DB: Lưu hội thoại
    P1-->>U: Trả lời

    U->>LB: Câu hỏi 2
    LB->>P2: Forward
    P2->>R: Kiểm tra cùng Session
    P2->>DB: Lấy lịch sử
    P2-->>U: Trả lời
```

Kết nối streaming đang mở vẫn gắn với Pod đang xử lý cho đến khi kết thúc hoặc bị ngắt.

## 17.3. Những điểm cần lưu ý khi chạy Kubernetes

- Tắt response buffering cho endpoint SSE.
- Cấu hình timeout của Gateway phù hợp với thời gian AI trả lời.
- Gửi heartbeat định kỳ khi AI chưa trả nội dung.
- Sử dụng graceful shutdown khi rollout.
- Ngừng nhận request mới trước khi Pod bị terminate.
- Cấu hình thời gian graceful termination đủ cho các request đang xử lý.
- Không giữ PostgreSQL Connection trong suốt quá trình AI streaming (cân nhắc dùng PgBouncer khi số Pod tăng).
- Không giữ Database Transaction trong lúc chờ AI.
- Không lưu Session duy nhất trong RAM của Pod.

## 17.4. Autoscaling

Chat AI thường có nhiều request mở kết nối lâu nhưng CPU sử dụng thấp do đang chờ AI Provider.

Vì vậy, ngoài CPU và RAM, nên theo dõi thêm các metric liên quan đến kết nối.

| Metric | Mục đích |
|---|---|
| `active_streams` | Số kết nối AI đang hoạt động |
| `requests_per_second` | Lưu lượng request |
| `inflight_requests` | Số request chưa hoàn thành |
| `queue_depth` | Số tác vụ đang chờ |
| `time_to_first_token` | Thời gian AI trả token đầu tiên |
| `provider_rate_limit` | Tình trạng giới hạn từ nhà cung cấp |
| `memory_usage` | Bộ nhớ sử dụng |
| `cpu_usage` | CPU sử dụng |

Ngưỡng scale theo số kết nối đồng thời trên mỗi Pod cần xác định bằng load test.

---

# 18. Kiến trúc source code Backend .NET

Giai đoạn đầu tôi khuyến nghị triển khai Modular Monolith.

```text
AIChat/
├── src/
│   ├── AIChat.Api/
│   │   ├── Controllers/
│   │   ├── Middleware/
│   │   ├── Endpoints/
│   │   └── Program.cs
│   │
│   ├── AIChat.Application/
│   │   ├── Sessions/
│   │   ├── Guests/
│   │   ├── Conversations/
│   │   ├── Messages/
│   │   ├── Chat/
│   │   ├── Quotas/
│   │   └── Usage/
│   │
│   ├── AIChat.Domain/
│   │   ├── Entities/
│   │   ├── Enums/
│   │   └── Policies/
│   │
│   ├── AIChat.Infrastructure/
│   │   ├── PostgreSql/
│   │   ├── Redis/
│   │   ├── Providers/
│   │   │   ├── OpenAI/
│   │   │   ├── Gemini/
│   │   │   └── Claude/
│   │   └── Monitoring/
│   │
│   └── AIChat.Worker/
│       ├── GuestCleanupJob/
│       ├── UsageReconciliationJob/
│       └── RequestRecoveryJob/
│
├── tests/
├── deploy/
└── .gitlab-ci.yml
```

## 18.1. Các Interface chính

```csharp
public interface IGuestSessionService
{
    Task<GuestSession> CreateAsync();

    Task<GuestSession?> ResolveAsync(
        string sessionToken);

    Task RevokeAsync(
        string sessionToken);
}
```

```csharp
public interface IConversationService
{
    Task<Conversation> GetOrCreateAsync(
        Guid? conversationId,
        ChatIdentity identity);

    Task<IReadOnlyList<Message>> GetHistoryAsync(
        Guid conversationId,
        ChatIdentity identity);
}
```

```csharp
public interface IQuotaService
{
    Task<QuotaReservation> ReserveAsync(
        ChatIdentity identity,
        Guid requestId,
        int estimatedTokens);

    Task SettleAsync(
        Guid reservationId,
        TokenUsage usage);

    Task ReleaseAsync(
        Guid reservationId);
}
```

```csharp
public interface IAIProvider
{
    IAsyncEnumerable<AIStreamEvent> StreamAsync(
        AIRequest request,
        CancellationToken cancellationToken);
}
```

## 18.2. Thống nhất định danh Guest và User

Đây là một quyết định thiết kế tôi đánh giá rất quan trọng.

```csharp
public enum IdentityType
{
    Guest = 1,
    User = 2
}

public sealed record ChatIdentity(
    Guid Id,
    IdentityType Type,
    string Plan
);
```

Ví dụ Guest.

```csharp
new ChatIdentity(
    guestId,
    IdentityType.Guest,
    "guest"
);
```

Ví dụ người dùng đăng nhập.

```csharp
new ChatIdentity(
    userId,
    IdentityType.User,
    "pro"
);
```

Các module phía sau như Chat, Conversation, Quota, AI Provider đều có thể sử dụng chung `ChatIdentity`.

```mermaid
flowchart TD
    R["HTTP Request"] --> M["Identity Middleware"]

    M --> G["Guest Session Resolver"]
    M --> U["User Authentication"]

    G --> I["ChatIdentity"]
    U --> I

    I --> Q["Quota Policy"]
    I --> C["Conversation Service"]
    I --> A["AI Orchestrator"]
```

Như vậy khi phát triển chức năng đăng nhập, gói Free, Pro hoặc Enterprise, bạn có thể tái sử dụng phần lớn luồng xử lý Chat AI.

---

# 19. Thiết kế UX/UI cho người dùng chưa đăng nhập

## 19.1. Khi truy cập lần đầu

Giao diện nên tập trung vào ô nhập câu hỏi.

- Không bắt buộc đăng nhập trước khi chat.
- Hiển thị nút đăng nhập ở góc trên bên phải.
- Cho phép tạo cuộc trò chuyện mới.
- Có các câu hỏi gợi ý.
- Thông báo ngắn gọn về thời gian lưu trữ.

Ví dụ nội dung dưới ô chat.

> Bạn đang sử dụng chế độ khách. Hội thoại được lưu tối đa 24 giờ trên trình duyệt này. Đăng nhập để lưu lịch sử lâu dài.

## 19.2. Khi gần hết quota

Khi còn hai lượt chat, hiển thị cảnh báo nhẹ.

> Bạn còn 2 lượt chat miễn phí hôm nay. Đăng nhập để nhận thêm lượt sử dụng.

## 19.3. Khi hết quota

Giữ nguyên toàn bộ nội dung hội thoại, cho phép người dùng đọc và copy.

Hiển thị thông báo.

> **Bạn đã sử dụng hết lượt chat miễn phí.**
>
> Đăng nhập để tiếp tục trò chuyện và lưu lại cuộc hội thoại này.
>
> **[Tiếp tục với Google]**
>
> **[Đăng nhập bằng Email]**

## 19.4. Khi đăng nhập thành công

> **Bạn có 3 cuộc trò chuyện chưa được lưu vào tài khoản.**
>
> Bạn có muốn thêm các cuộc trò chuyện này vào lịch sử của mình?
>
> **[Lưu vào tài khoản]** &nbsp; **[Bỏ qua]**

---

# 20. Ước tính tải và chi phí vận hành

Giả sử hệ thống có quy mô sau.

| Thông số | Giá trị giả định |
|---|---:|
| Guest mỗi ngày | 10.000 |
| Số lượt chat trung bình | 5 |
| Tổng request AI/ngày | 50.000 |
| Input trung bình/request, gồm context | 1.500 token |
| Output trung bình/request | 500 token |
| Tổng input/ngày | 75 triệu token |
| Tổng output/ngày | 25 triệu token |
| Thời gian trả lời trung bình | 10 giây |

## 20.1. Chi phí AI

Giả sử đơn giá minh họa của model là 0,2 USD cho một triệu input token và 0,8 USD cho một triệu output token. Đây là giả định tính toán, chưa phải báo giá của nhà cung cấp cụ thể.

| Loại | Chi phí/ngày |
|---|---:|
| Input | 15 USD |
| Output | 20 USD |
| Tổng | **35 USD** |
| Tổng 30 ngày | **1.050 USD** |

Chưa bao gồm hạ tầng, retry, phí công cụ, chi phí tóm tắt và các loại token tính phí khác.

## 20.2. Tải hệ thống

Với 50.000 request/ngày.

- Trung bình khoảng 0,58 request/giây.
- Giả sử giờ cao điểm gấp 20 lần trung bình, khoảng 11,6 request/giây.
- Nếu mỗi request mất 10 giây, khoảng 116 kết nối AI đồng thời tại mức tải này.

Đây là cơ sở để xây dựng kịch bản load test, chưa đủ để kết luận số lượng Pod cần sử dụng.

## 20.3. Tối ưu chi phí

| Giải pháp | Mục đích |
|---|---|
| Model giá thấp cho Guest | Giảm chi phí mỗi lượt |
| Giới hạn Input | Ngăn prompt quá dài |
| Giới hạn Output | Kiểm soát chi phí sinh nội dung |
| Sliding Window | Giảm token lịch sử |
| Prompt Caching nếu provider hỗ trợ | Giảm chi phí phần prompt lặp lại |
| Cancel khi disconnect | Giảm xử lý không cần thiết |
| Global Budget | Giới hạn tổng chi phí |
| Model Routing | Chọn model theo loại yêu cầu |
| CAPTCHA thích ứng | Giảm bot sử dụng tài nguyên |

---

# 21. Monitoring và Dashboard vận hành

Tôi đề xuất chia thành ba nhóm dashboard.

### Dashboard kỹ thuật

| Metric | Ý nghĩa |
|---|---|
| Request per second | Lưu lượng |
| Active Streams | Kết nối đang mở |
| TTFT P95 | Thời gian chờ token đầu tiên |
| Response Time P95 | Thời gian hoàn thành |
| Error Rate | Tỷ lệ lỗi |
| Provider Error Rate | Lỗi từ AI Provider |
| Redis Latency | Độ trễ Redis |
| PostgreSQL Slow Query | Truy vấn chậm (pg_stat_statements) |
| Interrupted Streams | Streaming bị ngắt |

### Dashboard chi phí

| Metric | Ý nghĩa |
|---|---|
| Total Input Tokens | Tổng token đầu vào |
| Total Output Tokens | Tổng token đầu ra |
| Cost per Request | Chi phí mỗi request |
| Cost per Guest | Chi phí mỗi Guest |
| Daily AI Cost | Chi phí theo ngày |
| Cost by Model | Chi phí theo model |
| Budget Remaining | Ngân sách còn lại |

### Dashboard nghiệp vụ

| Metric | Ý nghĩa |
|---|---|
| Daily Active Guests | Guest hoạt động mỗi ngày |
| Guest Sessions Created | Số phiên Guest được tạo |
| Messages per Guest | Số câu hỏi trung bình |
| Quota Exhaustion Rate | Tỷ lệ hết hạn mức |
| Guest to User Conversion | Tỷ lệ Guest đăng ký |
| Conversation Claim Rate | Tỷ lệ nhận lịch sử sau đăng nhập |
| Bot Block Rate | Tỷ lệ chặn bot |

Với hệ thống có ClickHouse, có thể đẩy các sự kiện usage bất đồng bộ sang ClickHouse để phân tích, tránh tạo tải báo cáo trực tiếp lên PostgreSQL. Hạn chế lưu nội dung chat trong dữ liệu analytics.

---

# 22. Lộ trình triển khai đề xuất

## Giai đoạn 1 — MVP

Triển khai các thành phần cần thiết để sản phẩm hoạt động an toàn.

- Guest Session bằng HttpOnly Cookie.
- Redis quản lý Session và Quota.
- PostgreSQL lưu Conversation và Message.
- Một AI Provider.
- Backend quản lý Context.
- Streaming SSE.
- Rate Limit theo Guest và IP.
- Giới hạn ngân sách toàn hệ thống.
- Chức năng Stop Generation.
- Cleanup Job.
- Monitoring cơ bản.

## Giai đoạn 2 — Production

- Đăng nhập Google, Email.
- Chuyển lịch sử Guest sang User.
- Idempotency và xử lý request lỗi hoàn chỉnh.
- CAPTCHA thích ứng.
- Model Gateway.
- Token Usage và quản lý chi phí.
- Dashboard Grafana.
- Autoscaling.
- Redis HA và PostgreSQL HA.
- Load test và kiểm thử bảo mật.

## Giai đoạn 3 — Mở rộng

- AI Worker độc lập.
- Redis Streams để khôi phục streaming.
- Multi-model routing.
- Upload file.
- RAG.
- Long-term Memory.
- Voice Chat.
- AI Agent.
- Gói Free, Pro và thanh toán.
- ClickHouse Analytics.

---

# 23. Chốt phương án kiến trúc tôi khuyến nghị

Nếu trực tiếp thiết kế hệ thống này cho dự án của bạn, tôi sẽ lựa chọn kiến trúc ban đầu dưới đây.

```mermaid
flowchart TB
    U["Người dùng"] --> FE["Next.js / React"]
    FE --> WAF["WAF / Ingress"]

    WAF --> API["ASP.NET Core Chat API"]

    subgraph APP["Modular Monolith"]
        API --> ID["Identity Resolver"]
        ID --> Q["Quota Manager"]
        Q --> C["Conversation Manager"]
        C --> CT["Context Builder"]
        CT --> AI["AI Orchestrator"]
    end

    ID --> R[("Redis")]
    Q --> R
    C --> R

    C --> DB[("PostgreSQL")]
    AI --> DB

    AI --> LLM["AI Provider"]
    AI --> STREAM["SSE Streaming"]
    STREAM --> FE

    JOB["Cleanup CronJob"] --> DB
    MON["Prometheus / Grafana"] -.-> API
```

| Hạng mục | Phương án chốt |
|---|---|
| Kiến trúc Backend | Modular Monolith |
| Định danh Guest | Random Session Token |
| Lưu thông tin xác thực | HttpOnly Cookie |
| Quản lý phiên | Redis |
| Thời hạn Guest | 24 giờ |
| Lưu hội thoại | PostgreSQL |
| Quản lý Context | Backend |
| Context Strategy | Sliding Window theo token |
| Streaming | HTTP POST + SSE |
| Rate Limit | Redis |
| Chống lạm dụng | Guest + IP + CAPTCHA + Budget |
| Giới hạn Guest | 10 lượt/ngày ban đầu |
| Chuyển lịch sử | Update Conversation Owner |
| Xóa dữ liệu | TTL + CronJob |
| Deployment | Kubernetes |
| Sticky Session | Không cần |
| Message Queue | Bổ sung khi có nhu cầu |
| Vector Database | Chưa cần ở MVP |
| Microservices | Chưa cần ở MVP |

**Quan điểm thiết kế quan trọng nhất của tôi là coi Guest như một loại người dùng có định danh tạm thời và chính sách sử dụng riêng.** Guest và User đăng nhập dùng chung hệ thống Chat, Conversation, Message và AI Orchestrator. Sự khác biệt tập trung tại tầng xác thực, phân quyền, hạn mức và thời gian lưu trữ.

Cách này giúp bạn triển khai tính năng chat không cần đăng nhập ngay từ đầu, đồng thời giữ được khả năng mở rộng sang tài khoản trả phí và các tính năng AI nâng cao mà không phải viết lại kiến trúc lõi.