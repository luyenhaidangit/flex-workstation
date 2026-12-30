# Authenticated Chat – Chat cá nhân sau đăng nhập

**Trạng thái** · Thiết kế đề xuất cho Phase 4–5 của [Unified Chat Architecture](./unified-chat-architecture.md). Đối chiếu mã nguồn ngày 30/12/2026.

Người dùng đăng nhập ở máy A, đặt câu hỏi rồi mở máy B bằng cùng tài khoản để đọc tiếp. Khi A đăng xuất và người khác đăng nhập, cả danh sách, nội dung đang sinh và bản nháp của A phải biến mất khỏi giao diện. PostgreSQL lưu lịch sử theo tài khoản. Cookie Guest, tab trình duyệt và từng lần đăng nhập có vòng đời riêng.

Phạm vi đầu tiên gồm `Personal`, AI mặc định, lịch sử, quota, gửi và dừng phản hồi qua HTTP. Guest tiếp tục dùng [phiên ẩn danh](./anonymous-session-chat.md). Nhận lịch sử Guest cần sự đồng ý riêng. Workspace, chia sẻ, chạy nền và đồng bộ từng token giữa thiết bị nằm ngoài phạm vi này.

## Hướng dẫn đọc

| Mục | Câu hỏi cần trả lời |
|---|---|
| 1–4 | Tài khoản nào đang chat và xử lý thế nào khi token đổi? |
| 5–7 | Client gửi, nhận và xử lý lỗi theo hợp đồng nào? |
| 8–11 | Làm sao ghi đúng một lượt, giới hạn ngữ cảnh và quyết toán quota? |
| 12–15 | Mất stream, đổi thiết bị và nhận lịch sử Guest được xử lý thế nào? |
| 16–18 | Sửa ở đâu, phát hành theo thứ tự nào và kiểm chứng ra sao? |

Các đoạn SQL, DTO User, trạng thái UI, cấu hình thời gian và ca nghiệm thu dưới đây là đề xuất triển khai. Các liên kết mã nguồn chỉ ra hành vi hiện tại để đối chiếu. Xem [bản đồ hệ thống](../system-map.md) để đặt luồng chat trong tổng thể Flex.

## 1. Điểm cần giải quyết trước khi bật User Chat

| Bằng chứng trong mã nguồn | Hệ quả |
|---|---|
| [User.cs](https://github.com/luyenhaidangit/flex-auth-service/blob/main/src/Flex.Domain/Entities/User.cs) kế thừa `EntityBase<long>`. [AuthService.cs](https://github.com/luyenhaidangit/flex-auth-service/blob/main/src/Flex.Auth/Services/AuthService.cs) ghi `UserName` vào `sub` và tra cứu theo tên ở `GetCurrentUserInfoAsync`. | Không thể ép `sub` hay khóa số thành UUID chủ hội thoại. Đổi nghĩa `sub` ngay sẽ ảnh hưởng luồng `/api/auth/me`. |
| [Migration FLX060](https://github.com/luyenhaidangit/flex-database/blob/main/databases/flex_core/changelog/releases/1.0.0.3/20261229_FLX060_add_guest_chat_tables.sql) dùng UUID cho `user_id`, `actor_id` và `claimed_by_user_id`. | Dùng một UUID ổn định xuyên suốt ba vị trí. Giữ ràng buộc mỗi hội thoại thuộc đúng một User hoặc Guest. |
| [YARP](https://github.com/luyenhaidangit/flex-api-gateway/blob/main/src/Flex.ApiGateway/yarp.json) cho phép anonymous trên các tuyến chat. [Agent API](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs) đã đăng ký JWT Bearer. [GuestChatController](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Controllers/GuestChat/GuestChatController.cs) yêu cầu phiên Guest. | Gateway chuyển tiếp Bearer. Agent API phải chọn danh tính và kiểm tra quyền trước khi chạy nghiệp vụ. Chỉ thêm header ở UI chưa đủ. |
| [Angular client](https://github.com/luyenhaidangit/flex-microfrontend/blob/main/src/app/features/public-chat/guest-chat-api.service.ts) dùng HttpClient cho REST và `fetch` cho stream. | Cả hai đường gọi phải dùng cùng nguồn token. Interceptor của HttpClient không gắn token cho `fetch`. |

### Quyết định đề xuất về định danh

1. Trong `flex-database`, thêm cột `public_id UUID` vào bảng tài khoản Identity bằng changeset mới. Cấp UUID cho bản ghi mới ngay từ khi thêm cột, backfill theo lô chỉ với dòng còn NULL. Kiểm tra trùng và thiếu trước khi bắt buộc UNIQUE và NOT NULL. Giữ nguyên khóa số, bảo toàn UUID khi đổi tên, tuyệt đối không cấp lại UUID của tài khoản đã xóa.
2. Trong `flex-auth-service`, ánh xạ `User.PublicId`, phát thêm claim `uid` bằng UUID này trong access token. Giữ `sub` cho consumer hiện tại. Hai lần đăng nhập có thể có `jti` khác nhau nhưng phải có cùng `uid`. Chỉ bật phát claim sau khi đối soát dữ liệu.
3. Trong Agent API, xác thực chữ ký, issuer, audience và thời hạn bằng JWT Bearer đã cấu hình. Đọc đúng một `uid` hợp lệ, khác UUID rỗng từ principal đã xác thực. Với issuer Flex duy nhất, tạo `ChatActor(User, uid)`. Không nhận owner, plan hoặc quyền từ body hay header tự khai.
4. Token cũ thiếu `uid` trả `401 CHAT_USER_ID_REQUIRED` cho chat. UI yêu cầu đăng nhập lại một lần. Nếu token mới vẫn thiếu claim, dừng và báo lỗi cấu hình. Không tra cứu theo email hoặc tên. Kiểm tra riêng dữ liệu User có sẵn trước rollout, dừng nếu UUID cũ chưa ánh xạ được về đúng tài khoản.

## 2. Ranh giới hệ thống

```mermaid
C4Context
    title Chat cá nhân trong Flex
    Person(member, "Người dùng", "Có thể dùng nhiều thiết bị")
    System(chat, "Flex Chat", "Quản lý hội thoại và điều phối phản hồi")
    System_Ext(identity, "Flex Auth", "Cấp token có định danh ổn định")
    System_Ext(model, "Dịch vụ AI", "Sinh phản hồi")
    Rel(member, chat, "Gửi câu hỏi và đọc lịch sử")
    Rel(chat, identity, "Đăng nhập qua giao diện")
    Rel(chat, model, "Gửi ngữ cảnh đã kiểm tra quyền")
```

```mermaid
C4Container
    title Đường đi của yêu cầu sau đăng nhập
    Container(ui, "Chat UI", "Angular", "Quản lý phiên và luồng SSE")
    Container(gw, "API Gateway", "YARP", "Chuyển tiếp HTTP")
    Container(auth, "Auth Service", ".NET", "Cấp JWT")
    Container(agent, "Agent Service", ".NET", "Xác thực và chạy Chat Engine")
    ContainerDb(pg, "flex_core", "PostgreSQL", "Hội thoại và yêu cầu")
    ContainerDb(cache, "Redis", "Redis", "Hạn mức và tín hiệu dừng")
    System_Ext(ai, "AI Provider", "Sinh nội dung")
    Rel(ui, gw, "REST và POST SSE", "HTTPS")
    Rel(gw, auth, "Đăng nhập")
    Rel(gw, agent, "Chuyển tiếp Bearer và cookie")
    Rel(agent, pg, "Đọc và ghi theo chủ sở hữu")
    Rel(agent, cache, "Giữ hạn mức và điều phối dừng")
    Rel(agent, ai, "Gọi AI sau khi ghi yêu cầu")
```

Agent xác thực JWT tại chỗ. Auth quản lý định danh. Chat Engine chỉ nhận actor đã xác minh, scope và policy qua tầng Application. Adapter HTTP chịu trách nhiệm đọc header, cookie và ghi SSE. Repository trong Infrastructures áp dụng điều kiện truy cập ngay trong truy vấn.

## 3. Mở phiên và chuyển tài khoản

| Đầu vào của tuyến dùng chung | Kết quả tại Agent API |
|---|---|
| Có Authorization hợp lệ và `uid` hợp lệ, kể cả khi có cookie Guest | User. Cookie chỉ được xem riêng khi kiểm tra khả năng nhận lịch sử. |
| Authorization sai định dạng, trùng, hết hạn hoặc không xác thực được | 401. Dừng trước khi xét Guest. |
| Thiếu Authorization, có phiên Guest hợp lệ | Guest theo chính sách hiện tại, bao gồm kiểm tra origin. |
| Không có thông tin phiên | `GET /api/session` trả anonymous. Thao tác cần actor trả 401. |

Đổi các action dùng chung từ filter bắt buộc Guest sang policy `ChatActor`. Tách `GET /api/session` thành action cho phép anonymous nhưng vẫn chạy cùng resolver, phân biệt token lỗi và không có token. Các action quản trị Agent giữ policy riêng.

```mermaid
sequenceDiagram
    participant UI as Angular
    participant Auth as Auth API
    participant API as Agent API
    participant DB as PostgreSQL
    UI->>Auth: POST /api/auth/login
    Auth-->>UI: Access token có uid
    UI->>API: GET /api/session với Bearer
    alt User hợp lệ
        API-->>UI: type=user, capabilities, hasClaimableGuestHistory
        UI->>API: GET /api/conversations với Bearer
        API->>DB: Lọc theo uid và sắp xếp
        DB-->>API: Trang hội thoại cá nhân
        API-->>UI: Danh sách và con trỏ tiếp theo
    else Token lỗi hoặc thiếu uid
        API-->>UI: 401 và mã lỗi
        UI->>UI: Khóa gửi và yêu cầu đăng nhập lại
    end
```

- Khi khởi động, chờ khôi phục trạng thái đăng nhập rồi mới gọi session. Nếu UI đang ở chế độ User mà thiếu token, chặn request ngay tại client. Nếu session trả sai loại actor, xóa dữ liệu hiển thị và xác minh lại phiên.
- REST và stream lấy token ngay trước khi gửi, chỉ gắn cho API Flex tin cậy. Giữ `credentials: 'include'` khi cần cookie Guest. Không đưa token vào URL, log, khóa cache hoặc thông báo giữa các tab. Dữ liệu riêng tư trả `Cache-Control: no-store`.
- [AuthController](https://github.com/luyenhaidangit/flex-auth-service/blob/main/src/Flex.Auth/Controllers/AuthController.cs) có login, logout và me. Thiết kế này không giả định có API refresh. Khi token hết hạn trước khi gửi, giữ nháp trong bộ nhớ của phiên hiện tại và yêu cầu đăng nhập lại. Chỉ cho gửi lại khi đã xác nhận cùng tài khoản.
- Khi logout hoặc đổi tài khoản, tăng số phiên cục bộ trước khi hủy fetch, đóng stream, xóa store, nháp, con trỏ và route chứa ID cũ. Thông báo các tab khác để chúng xác minh lại. Bỏ mọi callback, delta và kết quả REST có số phiên cũ. Dọn UI ngay cả khi logout API lỗi.
- `LogoutAsync` hiện trả thành công mà chưa thu hồi token trong phương thức này. Hủy fetch chỉ tác động kết nối tại client. Nếu yêu cầu đăng xuất có hiệu lực tức thì trên mọi thiết bị, cần bổ sung kiểm tra thu hồi phía server và hủy stream đang hoạt động trước khi cam kết hành vi đó.

## 4. Hợp đồng định danh giữa Auth và Agent

### 4.1. Những định danh không thể dùng thay nhau

| Giá trị | Vòng đời | Dùng ở đâu |
|---|---|---|
| `users.id` | Suốt đời tài khoản | Khóa BIGINT nội bộ của Identity |
| `users.public_id` → `uid` | Suốt đời tài khoản, kể cả khi đổi tên | Khóa User của Chat, owner, quota |
| `sub` hiện tại | Có thể thay đổi theo tên | Tương thích với Auth hiện tại |
| `jti` | Một token | Theo dõi thu hồi nếu triển khai, không dùng làm owner |
| `guest_id` | Một phiên ẩn danh | Chỉ được giải quyết từ phiên Guest hợp lệ |
| `clientMessageId` | Một ý định gửi | Khóa thử lại, duy nhất trong cặp loại actor và ID |
| `requestId` | Một lần thực thi được chấp nhận | Stop, trạng thái, usage, đối soát |

**Vì sao chọn UUID bổ sung?** [Bảng users](https://github.com/luyenhaidangit/flex-database/blob/main/databases/flex_core/changelog/releases/1.0.0.0/001-create-identity-tables.sql) dùng BIGINT. Đổi riêng `chat_conversations.user_id` sang BIGINT vẫn để lại `actor_id` dùng chung cho User và Guest. Một bảng ánh xạ riêng cũng khả thi nếu Identity không thể thay đổi, nhưng cần bảo đảm tạo ánh xạ đúng một lần và xử lý truy vấn khi đăng nhập. Với cùng hệ thống quản lý tài khoản, cột UUID do Auth quản lý đơn giản hơn. Không sinh một UUID mới ở mỗi lần cấp token.

### 4.2. Quy tắc lựa chọn danh tính

```mermaid
flowchart TD
    A["Nhận yêu cầu"] --> B{"Có header Authorization?"}
    B -->|Có| C{"Một Bearer hợp lệ và một uid?"}
    C -->|Không| D["401 và kết thúc"]
    C -->|Có| E{"User Chat đã bật?"}
    E -->|Có| F["User trong Personal"]
    E -->|Không| G["403 CHAT_USER_DISABLED"]
    B -->|Không| H{"Phiên Guest hợp lệ?"}
    H -->|Có| I["Guest"]
    H -->|Không| J{"Đang đọc session?"}
    J -->|Có| K["Anonymous và trạng thái hết hạn"]
    J -->|Không| D
```

Kiểm tra sự hiện diện của header trước khi đọc `User.Identity.IsAuthenticated`. Nếu middleware từ chối JWT rồi để principal rỗng, resolver vẫn phải dừng ở nhánh Bearer. Cookie hỏng không làm hỏng request User hợp lệ. Với tuyến claim, cookie hỏng làm thất bại bước xác minh thứ hai.

Ví dụ adapter C# sau khi JWT Bearer đã xác minh token. Đoạn này chỉ minh họa cách trích xuất định danh.

```csharp
static Guid? ReadUserId(ClaimsPrincipal validatedBearer)
{
    var values = validatedBearer.FindAll("uid").Take(2).ToArray();
    if (values.Length != 1) return null;

    return Guid.TryParseExact(values[0].Value, "D", out var id)
        && id != Guid.Empty ? id : null;
}
```

Dùng principal từ kết quả xác thực Bearer tường minh. Cần test token phát từ Auth qua YARP đến Agent để phát hiện claim bị đổi tên bởi middleware. Khi hỗ trợ nhiều issuer, phải thiết kế ánh xạ issuer và subject trước khi dùng chung namespace User.

### 4.3. Token cũ, đổi tên và vô hiệu hóa tài khoản

```mermaid
sequenceDiagram
    participant UI as Chat UI
    participant API as Agent API
    participant Auth as Auth Service
    UI->>API: Gửi với token cũ
    API-->>UI: 401 CHAT_USER_ID_REQUIRED
    UI->>UI: Tạm dừng gửi và giữ bản nháp trong RAM
    UI->>Auth: Đăng nhập lại theo thao tác người dùng
    Auth-->>UI: Token mới
    UI->>API: GET /api/session
    alt Cùng uid đã xác minh trước đó
        API-->>UI: Phiên User hợp lệ
        UI->>UI: Cho xác nhận gửi lại
    else Khác uid hoặc không chứng minh được cùng tài khoản
        UI->>UI: Hủy bản nháp và trạng thái yêu cầu cũ
    end
```

Đề xuất session trả `userId` lấy từ `uid` đã kiểm tra. Nếu phiên cũ chưa từng có UUID xác minh được, không chuyển bản nháp qua màn hình đăng nhập. Khi tài khoản bị khóa, kiểm tra JWT cục bộ có thể vẫn chấp nhận token còn hạn. Trước rollout phải chốt thời gian chấp nhận rủi ro theo TTL token và thời lượng stream tối đa. Nếu cần khóa tức thì, Auth phải công bố thay đổi phiên, Agent phải kiểm tra trạng thái thu hồi khi nhận request và ngắt stream tương ứng trên mọi pod.

Đổi username không đổi lịch sử Chat. Có rủi ro độc lập ở `/api/auth/me` nếu tên cũ được cấp cho người khác. Đề xuất ưu tiên tra cứu theo UUID khi token có `uid`, chỉ duy trì đường cũ trong thời gian chuyển đổi có kiểm soát. Không cho tái sử dụng tên cũ khi token phụ thuộc tên đó còn hiệu lực.

## 5. Hợp đồng API và quyền sở hữu

Các đường dẫn dưới đây theo Unified Chat. Phân trang, tra cứu trạng thái request và mã lỗi User là hợp đồng đề xuất. Giữ DTO Guest hiện có khi client không yêu cầu tính năng mới.

| API | Kiểm tra và hành vi |
|---|---|
| `GET /api/session`, `GET /api/quota` | Session trả loại actor và khả năng sử dụng. Quota yêu cầu actor, tính theo tài khoản trên mọi thiết bị. |
| `GET /api/conversations`, `POST /api/conversations` | Lọc danh sách theo owner. Khi tạo, server đặt `user_id = uid`, `guest_id = NULL`, `expires_at = NULL` cho Personal. |
| `GET /api/conversations/{id}`, `GET /api/conversations/{id}/messages` | Kiểm tra owner trước khi trả metadata, nội dung hoặc lịch sử dùng cho AI. |
| `PATCH /api/conversations/{id}`, `DELETE /api/conversations/{id}` | Ràng buộc owner trong lệnh ghi. Đổi tên cập nhật `updated_at`. Từ chối xóa khi còn request đang chạy. |
| `POST /api/chat/stream` | Kiểm tra policy, owner, idempotency, trạng thái bận và hạn mức trước khi mở SSE. |
| `GET /api/chat/requests/{id}`, `POST /api/chat/requests/{id}/stop` | Join request với hội thoại theo owner hiện tại. Stop chỉ áp dụng cho request đang chạy của actor đó. |

Ví dụ truy vấn đọc tin nhắn mới sau lần đồng bộ gần nhất. Service kiểm tra quyền trên hội thoại trước để phân biệt trang rỗng với hội thoại không truy cập được. Truy vấn đọc vẫn phải lọc owner.

```sql
SELECT m.id, m.sequence_no, m.role, m.content, m.status, m.updated_at
FROM chat_messages AS m
JOIN chat_conversations AS c ON c.id = m.conversation_id
WHERE c.id = @conversation_id
  AND c.user_id = @uid AND c.guest_id IS NULL
  AND m.sequence_no > @after_sequence
ORDER BY m.sequence_no ASC
LIMIT @page_size;
```

Trả cùng một 404 cho ID không tồn tại và ID thuộc tài khoản khác, kể cả khi replay hoặc stop. Sau khi nhận lịch sử Guest, quyền đọc theo `chat_conversations.user_id`. Giữ nguyên `chat_ai_requests.actor_type` và `actor_id` để phản ánh người thực hiện và chi phí ban đầu. Không dùng actor lịch sử làm căn cứ duy nhất để đọc hội thoại.

## 6. Hợp đồng REST cho Angular

Các ví dụ dưới đây mô tả giao thức đích cho User. [GuestChatDtos.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/DTOs/GuestChat/GuestChatDtos.cs) là mốc tương thích. Tất cả thời điểm trao đổi dưới dạng UTC. Các số giới hạn chỉ là ví dụ để viết contract test.

### 6.1. Khởi tạo phiên

`GET /api/session` với Bearer hợp lệ trả 200.

```json
{
  "type": "user",
  "userId": "7a747a06-16ef-461f-b798-aa9a5b07b9cf",
  "isAuthenticated": true,
  "canChat": true,
  "sessionExpired": false,
  "expiresAt": "2026-12-30T10:00:00Z",
  "plan": "free",
  "limits": { "maxConversations": 100, "maxInputTokens": 4096 },
  "quota": {
    "dailyLimit": 50, "used": 8, "remaining": 42,
    "showLowQuotaWarning": false, "budgetAvailable": true, "canChat": true
  },
  "capabilities": {
    "canSelectModel": false, "canUpload": false, "canUseMemory": false
  },
  "hasClaimableGuestHistory": false
}
```

`expiresAt` ở session là hạn thông tin xác thực. Trên hội thoại, trường cùng tên là hạn lưu trữ. Khi hết quota, User vẫn có thể xem lịch sử và dừng lượt đang chạy. Nếu Redis lỗi, cho phép đọc lịch sử bằng session với `quota: null`, `canChat: false`. Gọi `GET /api/quota` để thử lại, trả 503 khi chưa xác định được hạn mức. Không hiển thị lỗi hệ thống thành “đã hết lượt”.

### 6.2. Danh sách và chi tiết

`GET /api/conversations?limit=20` trả 200. Đề xuất giới hạn 1–100, mặc định 20 cho User và trả 400 cho tham số ngoài miền.

```json
{
  "items": [{
    "id": "ca552ead-1a81-4166-a017-9a37ecac396a",
    "title": "Triển khai Kubernetes",
    "createdAt": "2026-12-30T08:05:00Z",
    "updatedAt": "2026-12-30T08:06:00Z",
    "expiresAt": null,
    "activeRequestId": "885a095d-8d44-48cf-8c70-cbaf9df84503"
  }],
  "maxConversations": 100,
  "nextCursor": null
}
```

| Thao tác | Đầu vào | Thành công | Lưu ý |
|---|---|---|---|
| Tạo thủ công | POST với `{"title":"Triển khai Kubernetes"}` | 201, DTO hội thoại và Location | Không đồng thời tạo thủ công và gửi tin đầu với ID null |
| Mở từ URL | GET theo ID | 200, DTO cùng cấu trúc một item | Kiểm tra lại owner cả khi item đã có trong store |
| Đổi tên | PATCH với `{"title":"Kubernetes trên dev"}` | 200, DTO mới | Trim, 1–255 ký tự, cập nhật thời gian. Lần ghi cuối thắng trong phiên bản đầu |
| Xóa | DELETE theo ID | 204, body rỗng | 409 nếu đang chạy, 404 khi đã xóa hoặc sai owner |
| Tải lịch sử | GET messages với `limit=30&beforeSequence=51` | 200, trang tin | Các tin trước 51, trả theo thứ tự tăng dần |

```json
{
  "conversationId": "ca552ead-1a81-4166-a017-9a37ecac396a",
  "items": [{
    "id": "1eca2976-b5ac-4205-a625-721a47392577",
    "requestId": "885a095d-8d44-48cf-8c70-cbaf9df84503",
    "role": "assistant",
    "content": "Bước đầu tiên",
    "sequenceNo": 12,
    "status": "streaming",
    "createdAt": "2026-12-30T08:06:00Z",
    "updatedAt": "2026-12-30T08:06:03Z"
  }],
  "hasMoreBefore": true,
  "hasMoreAfter": false
}
```

Đối với User, chuyển `ExpiresAt` của DTO hội thoại sang kiểu nullable trong adapter mới. Giữ `GuestConversationDto.ExpiresAt` bắt buộc và cách trả danh sách Guest hiện tại. Bổ sung `updatedAt` vào DTO tin nhắn User để phân biệt checkpoint. Không tự thay `null` bằng hạn Guest hay thời gian cực đại.

### 6.3. Trạng thái và dừng

`GET /api/chat/requests/885a095d-8d44-48cf-8c70-cbaf9df84503` trả 200 cho chủ hội thoại.

```json
{
  "requestId": "885a095d-8d44-48cf-8c70-cbaf9df84503",
  "conversationId": "ca552ead-1a81-4166-a017-9a37ecac396a",
  "assistantMessageId": "1eca2976-b5ac-4205-a625-721a47392577",
  "status": "streaming",
  "checkpointAt": "2026-12-30T08:06:03Z",
  "completedAt": null,
  "canStop": true
}
```

`POST /api/chat/requests/{id}/stop` không cần body. Với User, trả 202 và `{"status":"streaming","stopRequested":true}` kèm requestId sau khi ghi nhận tín hiệu. Nếu đã kết thúc, trả 200 và trạng thái cuối. UI giữ trạng thái “Đang dừng” cho tới khi nhận trạng thái cuối từ SSE hoặc GET. Không đổi phản hồi stop của Guest cũ.

### 6.4. Lỗi trước khi mở stream

```json
{
  "code": "CHAT_REQUEST_IN_PROGRESS",
  "message": "Câu hỏi này đang được xử lý.",
  "requestId": "885a095d-8d44-48cf-8c70-cbaf9df84503",
  "retryable": false
}
```

| HTTP | Mã đề xuất | Hành động của UI |
|---|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED`, `CHAT_CONTENT_EMPTY`, `CHAT_INPUT_TOO_LONG`, `CHAT_CURSOR_INVALID` | Sửa đầu vào. Với cursor sai, tải lại trang đầu |
| 401 | `ACCESS_TOKEN_EXPIRED`, `CHAT_USER_ID_REQUIRED`, `CHAT_IDENTITY_REQUIRED` | Xác minh phiên, không chuyển sang Guest |
| 403 | `CHAT_USER_DISABLED`, `CHAT_MODEL_NOT_ALLOWED` | Tắt thao tác tương ứng, không tự retry |
| 404 | `CONVERSATION_NOT_FOUND`, `CHAT_REQUEST_NOT_FOUND` | Xóa dữ liệu không truy cập được, không tiết lộ owner |
| 409 | `CONVERSATION_BUSY`, `CHAT_REQUEST_IN_PROGRESS`, `CHAT_IDEMPOTENCY_CONFLICT` | Phân biệt hội thoại bận, trùng lượt và sai nội dung |
| 429 | `CHAT_RATE_LIMITED`, `CHAT_QUOTA_EXCEEDED` | Đọc Retry-After khi có, giữ nháp và cho xem lịch sử |
| 503 | `QUOTA_SERVICE_UNAVAILABLE`, `AI_PROVIDER_UNAVAILABLE` | Giữ khóa gửi, chỉ thử lại sau khi xác định lượt cũ chưa chạy |

## 7. Gửi tin, dừng và gửi lại

Ví dụ gửi câu đầu tiên. Angular tạo một UUID cho mỗi lần người dùng chủ động gửi và giữ nguyên UUID đó khi thử lại do lỗi mạng.

```http
POST /api/chat/stream
Authorization: Bearer <access-token>
Accept: text/event-stream
Content-Type: application/json
Idempotency-Key: 506b1ca2-5edc-43bb-84d7-9a5e8dbd18df

{"conversationId":null,"content":"Giải thích cách triển khai ứng dụng trên Kubernetes"}
```

Với câu tiếp theo, truyền `conversationId` từ sự kiện `started`. Server nạp lịch sử theo quyền hiện tại. Client chỉ gửi nội dung mới.

```mermaid
sequenceDiagram
    participant UI as Angular
    participant API as Chat Engine
    participant DB as PostgreSQL
    participant R as Redis
    participant AI as AI Provider
    UI->>API: POST stream kèm Bearer và khóa gửi
    API->>DB: Kiểm tra owner và khóa gửi
    alt Đã có request
        API-->>UI: Phát lại kết quả đã lưu hoặc trả lỗi trước SSE
    else Request mới hợp lệ
        API->>R: Giữ hạn mức theo uid và requestId
        API->>DB: Khóa hội thoại, ghi request và hai tin nhắn
        DB-->>API: Commit thành công
        API-->>UI: started
        API->>AI: Gửi ngữ cảnh có giới hạn token
        loop Trong khi sinh nội dung
            AI-->>API: Đoạn nội dung
            API-->>UI: delta
            API->>DB: Lưu checkpoint định kỳ
        end
        API->>DB: Chốt nội dung, trạng thái và usage
        API->>R: Quyết toán hạn mức
        API-->>UI: completed kèm trạng thái cuối
    end
```

### Các điều kiện bảo đảm nhất quán

- Tái sử dụng hai bước chuẩn bị và thực thi của [GuestChatStreamService](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs). Trong transaction ngắn, tạo hội thoại nếu cần, khóa dòng hội thoại hiện có, kiểm tra lại owner và trạng thái bận, cấp hai số thứ tự liên tiếp từ `last_sequence_no`, ghi request và cặp tin nhắn. Commit trước khi gọi AI. Không giữ khóa DB suốt stream.
- Unique index `(actor_type, actor_id, client_message_id)` phân xử hai request cùng khóa. Nếu thua tranh chấp, rollback cả hội thoại vừa tạo, hoàn đúng reservation của lần thua, đọc lại request thắng và áp dụng bảng dưới. Hai khóa khác nhau trên cùng hội thoại chỉ được có một request `pending` hoặc `streaming`.
- FLX060 chưa lưu dấu nhận diện payload gốc. Để so khớp chính xác, đề xuất thêm `request_fingerprint` nullable qua changeset mới trước khi bật User Chat. Tính từ biểu diễn chuẩn của ID hội thoại đầu vào (giữ nguyên null), nội dung, target và model yêu cầu. Loại token và giá trị model do server chọn. Với bản ghi cũ thiếu dấu đối chiếu, giữ hành vi Guest cũ, không tự động phát sinh lượt AI mới cho User.
- Hạn mức User dùng namespace riêng theo UUID, kỳ tính và policy. Nếu Redis lỗi trước khi giữ hạn mức, trả 503. Nếu ghi DB thất bại trước khi gọi AI, hoàn reservation. Sau khi AI chạy, chốt usage một lần theo request ID. Nếu quyết toán Redis lỗi sau khi DB đã commit, đối soát từ usage đã lưu, tránh gọi lại AI.
- Stop xác minh owner trước khi phát tín hiệu Redis đến pod giữ cancellation token. Kiểm tra lại cờ dừng khi đăng ký stream để tránh bỏ sót tín hiệu sớm. Stop lặp trả trạng thái đã biết. Dùng cập nhật có điều kiện từ trạng thái đang chạy sang trạng thái cuối để tránh ghi đè khi hoàn tất và dừng cùng lúc.

| Tình huống | Phản hồi và cách xử lý |
|---|---|
| Cùng khóa, payload khác | `409 CHAT_IDEMPOTENCY_CONFLICT`. Không ghi thêm tin. |
| Cùng khóa, đang xử lý | `409 CHAT_REQUEST_IN_PROGRESS` kèm request ID sau kiểm tra quyền. Client đọc trạng thái. |
| Cùng khóa, đã completed, cancelled hoặc interrupted | Phát lại nội dung và trạng thái đã lưu. Không trừ quota lần hai. |
| Cùng khóa, đã failed | Trả 409 `CHAT_REQUEST_FAILED` kèm request ID và trạng thái failed. Người dùng chọn tạo lượt mới với khóa mới. |
| Khóa khác, hội thoại đang chạy | `409 CONVERSATION_BUSY`. Tải lại trạng thái thay vì tự động gửi. |
| Model bị cấm hoặc hết hạn mức | 403 hoặc 429 trước SSE. Hiển thị lý do và thời điểm thử lại nếu có. |
| Mất mạng trước khi nhận started | Gửi lại cùng khóa và body nếu vẫn cùng tài khoản. Trường hợp câu đầu phải giữ `conversationId: null`. |
| Lỗi sau started | Phát `error` nếu kết nối còn mở. Không đổi HTTP status giữa stream. Đọc lại trạng thái và bản lưu cuối. |

JWT được kiểm tra khi mở stream và trên mỗi HTTP request tiếp theo. Đề xuất cho stream đã được chấp nhận kết thúc trong giới hạn thời gian của server nếu token hết hạn giữa chừng. Lệnh stop hoặc đọc mới vẫn cần token hợp lệ. Không gửi lại POST chỉ vì SSE kết thúc mà thiếu `completed`.

## 8. Dữ liệu, chỉ mục và chuyển đổi schema

### 8.1. Quan hệ và vòng đời

```mermaid
erDiagram
    USERS o|--o{ CHAT_CONVERSATIONS : owns
    GUESTS o|--o{ CHAT_CONVERSATIONS : owns
    CHAT_CONVERSATIONS ||--o{ CHAT_AI_REQUESTS : contains
    CHAT_CONVERSATIONS ||--o{ CHAT_MESSAGES : orders
    CHAT_AI_REQUESTS ||--o{ CHAT_MESSAGES : produces
    CHAT_AI_REQUESTS o|--o| CHAT_AI_USAGE : records
    USERS {
        bigint id PK
        uuid public_id UK
    }
    CHAT_CONVERSATIONS {
        uuid id PK
        uuid user_id
        uuid guest_id
        bigint last_sequence_no
        timestamptz updated_at
    }
    CHAT_AI_REQUESTS {
        uuid id PK
        uuid conversation_id FK
        uuid actor_id
        string actor_type
        uuid client_message_id
        string status
    }
    CHAT_MESSAGES {
        uuid id PK
        uuid request_id FK
        bigint sequence_no
        string status
    }
```

Quan hệ User là liên kết logic qua UUID đề xuất. FLX060 hiện chỉ có FK owner về Guest và CHECK đúng một owner. Xóa hội thoại kéo theo request và message. `chat_ai_usage.request_id` chuyển thành NULL do ON DELETE SET NULL. Vì vậy, truy vấn cộng usage bằng cách join về hội thoại sẽ bỏ sót chi phí đã phát sinh sau khi xóa.

### 8.2. Migration theo thứ tự phụ thuộc

SQL minh họa cho changeset mới trong `flex-database`. Không sửa changeset đã áp dụng. Xác nhận hàm sinh UUID khả dụng tại môi trường đích và thử trên bản sao dữ liệu trước khi phát hành.

```sql
ALTER TABLE users ADD COLUMN public_id UUID;
ALTER TABLE users ALTER COLUMN public_id SET DEFAULT gen_random_uuid();

ALTER TABLE chat_ai_requests ADD COLUMN request_fingerprint TEXT;
ALTER TABLE chat_ai_requests ADD COLUMN lease_until TIMESTAMPTZ;
ALTER TABLE chat_ai_requests ADD COLUMN stop_requested_at TIMESTAMPTZ;
```

Áp dụng hai lệnh đầu cùng transaction. Writer cũ phải bỏ cột mới khỏi INSERT để dùng default. Writer mới cần đọc lại giá trị DB sinh. Chặn ứng dụng thay đổi public_id sau khi đã cấp.

```sql
WITH batch AS (
    SELECT id FROM users WHERE public_id IS NULL
    ORDER BY id LIMIT 1000 FOR UPDATE SKIP LOCKED
)
UPDATE users AS u SET public_id = gen_random_uuid()
FROM batch WHERE u.id = batch.id AND u.public_id IS NULL;
```

Commit từng lô, lặp và kiểm tra lại sau khi các khóa đang giữ được giải phóng. Một lô rỗng do SKIP LOCKED chưa đủ để kết luận hoàn tất. Ba truy vấn sau phải trả tập rỗng trước khi siết ràng buộc.

```sql
SELECT public_id, count(*) FROM users
GROUP BY public_id HAVING public_id IS NULL OR count(*) > 1;

SELECT c.id FROM chat_conversations c
LEFT JOIN users u ON u.public_id = c.user_id
WHERE c.user_id IS NOT NULL AND u.id IS NULL;

SELECT conversation_id, count(*) FROM chat_ai_requests
WHERE status IN ('pending', 'streaming')
GROUP BY conversation_id HAVING count(*) > 1;
```

Đối soát thêm `claimed_by_user_id` và `actor_type='user'` với UUID đã cấp. Nếu có dữ liệu User cũ, phải thiết lập ánh xạ từ nguồn tin cậy **trước** khi sinh UUID ngẫu nhiên cho những tài khoản đó. Không đoán chủ sở hữu từ title hoặc nội dung chat.

```sql
ALTER TABLE users ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE users ADD CONSTRAINT uq_users_public_id UNIQUE (public_id);

CREATE UNIQUE INDEX ux_chat_one_active_turn
    ON chat_ai_requests (conversation_id)
    WHERE status IN ('pending', 'streaming');

CREATE INDEX ix_chat_user_page
    ON chat_conversations (user_id, updated_at DESC, id DESC)
    WHERE user_id IS NOT NULL;
```

Index một lượt đang chạy áp dụng cả Guest. Chỉ tạo sau khi tất cả writer đã biết chuyển lỗi tranh chấp thành 409 và đã xử lý request treo. So sánh kế hoạch truy vấn với index User sẵn có trước khi thêm index phân trang. Với bảng lớn, tách công đoạn tạo index đồng thời khỏi transaction Liquibase thông thường và đo thời gian khóa bảng.

### 8.3. Phân trang ổn định

```sql
SELECT id, title, created_at, updated_at
FROM chat_conversations
WHERE user_id = @uid AND guest_id IS NULL
  AND (updated_at, id) < (@cursor_time, @cursor_id)
ORDER BY updated_at DESC, id DESC
LIMIT @limit_plus_one;
```

Trang đầu bỏ điều kiện cursor. Đọc dư một dòng để xác định còn trang tiếp theo. Cursor lấy từ dòng cuối **đã trả**, giữ độ chính xác thời gian của DB. Dù client sửa cursor, điều kiện owner vẫn lấy từ principal. Đổi tên hoặc tin mới có thể đẩy item lên trang đầu trong lúc cuộn. Client gộp theo ID và tải lại trang đầu khi quay lại tab.

## 9. Transaction và cạnh tranh giữa thiết bị

[GuestChatRepository](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Infrastructures/GuestChat/GuestChatRepository.cs) hiện nhận sequence do phía gọi chuẩn bị, đọc lại hội thoại theo ID trong `CreateTurnAsync` và lưu qua SaveChangesAsync. Kiểm tra quyền ở preflight có thể trở nên lỗi thời trước khi ghi. Cần đưa việc cấp sequence và kiểm tra owner vào cùng transaction.

```mermaid
sequenceDiagram
    participant A as Pod A
    participant DB as PostgreSQL
    participant B as Pod B
    A->>DB: Khóa C theo owner và id
    B->>DB: Khóa cùng C và chờ
    A->>DB: Kiểm tra lượt active, cấp số 11 và 12
    A->>DB: Ghi R1 pending và commit
    DB-->>B: Nhận khóa C
    B->>DB: Đọc lại khóa gửi và lượt active
    alt Cùng khóa
        B->>B: Trả trạng thái R1
    else Khác khóa
        B->>B: Trả CONVERSATION_BUSY
    end
    B->>DB: Kết thúc transaction
```

1. Giữ quota theo request ID mới. Nếu chưa có hội thoại, khóa theo actor khi kiểm tra giới hạn số hội thoại để hai tab không cùng vượt ngưỡng. Có thể dùng một hàng điều phối riêng theo actor khi giới hạn này được bật.
2. Với hội thoại cũ, chạy truy vấn sau trong transaction và trả 404 nếu không tìm thấy. Các đường xóa, đổi tên và chuyển quyền cần cùng quy ước khóa.
3. Kiểm tra lại khóa idempotency rồi mới xét busy. Cấp hai số bằng một UPDATE. Tạo hai message có cùng request ID, cùng conversation ID và đúng thứ tự. Không sửa title do người dùng đặt khi tự tạo tiêu đề.
4. Khi commit thành công, chỉ tiến trình thắng chuyển `pending` sang `streaming` mới được gọi provider. Nếu kết quả commit chưa rõ do rớt mạng, tra cứu khóa gửi bằng kết nối mới trước khi hoàn quota hay chạy lại.

```sql
SELECT id, last_sequence_no
FROM chat_conversations
WHERE id = @cid AND user_id = @uid AND guest_id IS NULL
FOR UPDATE;

UPDATE chat_conversations
SET last_sequence_no = last_sequence_no + 2, updated_at = CURRENT_TIMESTAMP
WHERE id = @cid AND user_id = @uid AND guest_id IS NULL
RETURNING last_sequence_no - 1 AS user_seq, last_sequence_no AS assistant_seq;
```

**Trường hợp tạo mới với ID null.** Hai pod có thể tạo hai ID hội thoại khác nhau trước khi cùng ghi một khóa gửi. Unique index actor và client message phân xử ở bảng request. Transaction thua phải rollback cả INSERT hội thoại. Đọc lại bản ghi thắng sau rollback và kiểm tra owner trước khi phát lại.

**Giới hạn của idempotency khi xóa.** CASCADE xóa cả khóa gửi. Một lần thử lại câu đầu với ID null sau khi xóa có thể tạo hội thoại mới. Nếu cần bảo đảm trong một cửa sổ retry sau xóa, bổ sung sổ khóa độc lập theo actor và clientMessageId, ghi cùng transaction, giữ dấu đã xóa đến hết cửa sổ và trả 410 cho chính actor đó. Không giữ nội dung trong sổ. Nếu chưa có sổ, UI phải hủy hàng đợi retry khi xóa và hợp đồng chỉ bảo đảm chống trùng khi bản ghi request còn tồn tại.

## 10. Chat nhiều lượt và ngân sách ngữ cảnh

```mermaid
flowchart TD
    A["Actor và hội thoại đã kiểm tra quyền"] --> B["Nạp các lượt trước câu hiện tại"]
    B --> C["Chỉ lấy cặp đã hoàn tất"]
    C --> D["Chọn các cặp gần nhất vừa ngân sách"]
    D --> E["Sắp lại theo sequence tăng dần"]
    E --> F["Ghép hướng dẫn hệ thống và câu hiện tại đúng một lần"]
    F --> G{"Đủ chỗ cho đầu ra?"}
    G -->|Có| H["Gọi provider"]
    G -->|Không| I["Loại cặp cũ nhất hoặc trả lỗi nếu chỉ còn câu hiện tại"]
```

Đọc lịch sử sau khi ghi lượt mới cần điều kiện `sequence_no < user_seq` và loại request hiện tại. Ghép theo request ID, kiểm tra cả request và hai message đã hoàn tất. Không để một câu hỏi cũ đứng riêng nếu câu trả lời bị hủy. Câu trả lời dở vẫn hiển thị cho người dùng nhưng mặc định không đưa vào ngữ cảnh. Chưa dùng summary cho đến khi có mốc sequence được tóm tắt để tránh lặp dữ liệu.

| Thành phần minh họa | Token |
|---|---:|
| Cửa sổ model | 8.192 |
| Dành cho đầu ra | 2.048 |
| Hướng dẫn hệ thống | 600 |
| Dự phòng định dạng | 256 |
| Câu hiện tại | 800 |
| Còn cho lịch sử | 4.488 |

Nếu ba cặp từ mới tới cũ lần lượt cần 1.600, 2.000 và 1.200 token, chọn hai cặp gần nhất rồi xếp lại theo thời gian. Khi câu hiện tại đã vượt giới hạn, báo 400 trước khi ghi lượt. Tính lại giới hạn với model thực tế trước khi gọi. Không tự cắt câu hỏi và không đưa email, JWT hay dữ liệu tài khoản vào prompt.

## 11. Quota, Redis và chi phí

### 11.1. Các khóa đề xuất

| Khóa | Giá trị | Vòng đời |
|---|---|---|
| `chat:{user:UID}:daily:YYYYMMDD` | Lượt dùng, lượt giữ và chi phí trong ngày UTC | Qua cuối kỳ cộng khoảng đối soát |
| `chat:{user:UID}:active` | Tập request và thời hạn giữ theo từng request | Dọn thành viên hết hạn sau kiểm tra lease |
| `chat:{user:UID}:reserve:RID` | Kỳ gốc, chi phí dự trù, trạng thái quyết toán | Dài hơn timeout AI và cửa sổ khôi phục |
| `chat:{user:UID}:rate` | Bộ đếm ngắn hạn theo tài khoản | Theo cửa sổ rate limit |

Các khóa dùng chung hash tag cho một actor khi dùng Redis Cluster. Chạy một thao tác nguyên tử để kiểm tra số lượt, số stream song song và ngân sách trước khi cùng tăng các bộ đếm. Giới hạn theo IP ở gateway là lớp độc lập. ID của tab, token và thiết bị không làm thay đổi hạn mức tài khoản.

```mermaid
stateDiagram-v2
    [*] --> Reserved: Giữ lượt và chi phí dự kiến
    Reserved --> Released: Chưa gọi AI và đã xác nhận rollback
    Reserved --> Running: Đã nhận lượt
    Running --> Settled: Ghi usage và quyết toán
    Running --> Reconcile: Mất kết nối hoặc pod chết
    Reconcile --> Settled: Đã xác minh usage
    Reconcile --> Released: Xác minh chưa thực thi
    Released --> [*]
    Settled --> [*]
```

### 11.2. Ví dụ quyết toán

Giả sử giá minh họa là 1 USD cho một triệu token đầu vào và 4 USD cho một triệu token đầu ra. Với 2.000 token vào và tối đa 1.000 token ra, giữ 6.000 micro-USD. Nếu thực tế sinh 300 token, chốt 3.200 micro-USD và giải phóng 2.800 micro-USD. Lưu số nguyên khi tính trong Redis. Giá thật lấy từ cấu hình theo model tại lúc nhận lượt.

- Nếu request chạy qua nửa đêm, chốt vào kỳ đã giữ. Replay chỉ đọc kết quả. Hủy sau khi sinh một phần vẫn ghi usage, phân biệt số đo provider và ước tính.
- Để phục hồi sau sự cố, đề xuất thêm bản ghi quyết toán bền vững gồm request ID duy nhất, kỳ, actor, số đã giữ, số thực dùng và trạng thái. Ghi cùng transaction kết thúc lượt. Worker thử lại theo request ID, Redis chuyển trạng thái đúng một lần. Khi đã chốt, lần gọi lặp trả kết quả cũ.
- Nếu Redis mất dữ liệu, dựng lại kỳ từ bản ghi bền vững và các lượt đang chạy trước khi cho gửi tiếp. Không mặc định số đã dùng bằng 0. Không hoàn toàn bộ dự trù chỉ vì TTL hết khi provider có thể đã tính phí.
- Bản ghi quyết toán cần chính sách lưu riêng và không chứa nội dung chat. Trước khi bật giới hạn chi phí bắt buộc, phải kiểm thử trường hợp xóa hội thoại, Redis restart và worker chạy hai lần.

## 12. Giao thức SSE và khôi phục lượt bị gián đoạn

### 12.1. Dữ liệu trên đường truyền

Response 200 dùng `Content-Type: text/event-stream`, `Cache-Control: no-store`. Mỗi event kết thúc bằng một dòng trống. Ví dụ rút gọn một lượt thành công theo tên trường của service hiện tại.

```text
event: started
data: {"conversationId":"ca552ead-1a81-4166-a017-9a37ecac396a","requestId":"885a095d-8d44-48cf-8c70-cbaf9df84503","userMessageId":"dff50d13-fe0a-4b00-9bd2-ddbf9b4d1d64","assistantMessageId":"1eca2976-b5ac-4205-a625-721a47392577","title":"Triển khai Kubernetes"}

event: delta
data: {"content":"Bước đầu tiên"}

event: delta
data: {"content":" là kiểm tra cấu hình."}

event: completed
data: {"requestId":"885a095d-8d44-48cf-8c70-cbaf9df84503","messageId":"1eca2976-b5ac-4205-a625-721a47392577","status":"completed","remainingQuota":41,"showLowQuotaWarning":false}

```

Nếu provider lỗi sau started, kết thúc bằng event lỗi thay cho completed.

```text
event: error
data: {"code":"AI_PROVIDER_TIMEOUT","message":"AI phản hồi quá thời gian cho phép."}

```

Trình đọc ghép byte UTF-8 qua nhiều chunk, xử lý CRLF, nhiều event trong một chunk và bỏ qua dòng comment heartbeat. Flush sau mỗi event. Angular hiện bỏ qua JSON hỏng trong `parseSseBlock`. Với User, đánh dấu cần đồng bộ lại nếu thiếu started, sai thứ tự hoặc mất frame. Không coi EOF là thành công. Nếu replay, thay nội dung tạm bằng bản lưu thay vì append. Trả ID user message gốc cho replay User để UI gộp đúng dòng.

### 12.2. Máy trạng thái phía server

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> streaming: Nhận quyền thực thi
    pending --> cancelled: Dừng trước khi gọi AI
    pending --> failed: Chuẩn bị thất bại
    pending --> interrupted: Mất pod
    streaming --> completed: Ghi xong nội dung
    streaming --> cancelled: Người dùng dừng
    streaming --> interrupted: Mất kết nối hoặc hết lease
    streaming --> failed: Lỗi provider
```

`pending` và `streaming` là hai trạng thái hoạt động trong FLX060. Khi kết thúc, cập nhật request có điều kiện, assistant message, usage, thời điểm hội thoại và bản ghi chờ quyết toán trong cùng transaction. Nếu không còn hàng phù hợp, đọc kết quả thắng và không ghi tiếp. Chỉ phát completed khi DB xác nhận commit.

### 12.3. Stop từ thiết bị khác

```mermaid
sequenceDiagram
    participant B as Máy B
    participant P2 as Pod nhận stop
    participant DB as PostgreSQL
    participant R as Redis
    participant P1 as Pod đang stream
    B->>P2: POST stop với Bearer
    P2->>DB: Kiểm tra owner và ghi stop_requested_at
    alt Request vẫn hoạt động
        P2->>R: Báo dừng theo requestId
        P2-->>B: 202 đang dừng
        R-->>P1: Tín hiệu hủy
        P1->>P1: Hủy upstream và giữ phần đã sinh
        P1->>DB: Chốt cancelled nếu còn quyền ghi
        B->>P2: GET trạng thái
        P2-->>B: cancelled
    else Đã kết thúc
        P2-->>B: 200 trạng thái đã lưu
    end
```

Redis giúp báo nhanh. Dùng cờ DB để tránh mất lệnh nếu subscriber chưa đăng ký. Kiểm tra cờ trước khi gọi AI và trong vòng gia hạn lease độc lập với tốc độ phát token. Khi finalizer khóa dòng trước và đã chốt completed, stop nhận completed. Nếu cờ stop đã commit trước, finalizer chốt cancelled. Nếu không ghi được cờ, trả lỗi để UI không báo đã dừng.

### 12.4. Pod chết sau started

```mermaid
flowchart TD
    A["Worker tìm request quá lease"] --> B{"Khóa được dòng và vẫn quá hạn?"}
    B -->|Không| C["Bỏ qua"]
    B -->|Có| D{"Đã yêu cầu stop?"}
    D -->|Có| E["Chốt cancelled"]
    D -->|Không| F["Chốt interrupted"]
    E --> G["Giữ checkpoint và ghi việc đối soát"]
    F --> G
    G --> H["Mở lại hội thoại và cho người dùng quyết định"]
```

Cấp lease ngay khi ghi pending, dùng giờ DB. Ví dụ thử nghiệm lease 45 giây, gia hạn mỗi 10 giây, worker quét mỗi 15 giây. Chọn giá trị thực từ độ trễ DB và thời gian tạm dừng pod. Mỗi lần ghi checkpoint phải khóa request trong transaction ngắn, kiểm tra trạng thái đang chạy và lease còn hạn, sau đó cập nhật đúng assistant ID thuộc request. Worker chọn theo lô với FOR UPDATE SKIP LOCKED và kiểm tra lại điều kiện dưới khóa. Pod cũ mất lease phải ngừng upstream và bỏ mọi delta trễ.

Phiên bản này không chuyển quyền chạy AI sang pod khác. Sau khi mất pod, có thể mất phần văn bản phát từ checkpoint gần nhất. Không thể suy ra provider chưa tính phí từ việc DB không có kết quả cuối. Worker chỉ sửa trạng thái và đối soát, không tự động gọi AI lần hai.

## 13. Phân trang và khôi phục lịch sử

PostgreSQL là nguồn dữ liệu chuẩn. Thiết bị đang gửi nhận delta trực tiếp. Thiết bị khác đọc checkpoint và trạng thái đã lưu. Phiên bản đầu không cần mở thêm kết nối SignalR.

| Thời điểm | Cách đồng bộ đề xuất |
|---|---|
| Vào trang hoặc quay lại tab | Gọi session, nạp lại trang đầu theo `updated_at DESC, id DESC`. Con trỏ trang sau chứa cả hai giá trị. Cập nhật theo ID và bỏ hiệu lực các trang cũ khi thứ tự thay đổi. |
| Mở hội thoại | Lấy trang tin mới nhất, hiển thị theo `sequence_no ASC`. Cuộn lên dùng `beforeSequence`, nhận tin mới dùng `afterSequence`. Không gửi cả hai cùng lúc. |
| Có phản hồi đang sinh | Trả thêm `activeRequestId` trong metadata hội thoại. Thiết bị theo dõi đọc trạng thái mỗi 2–5 giây khi tab hiển thị, tải lại tin assistant hiện tại khi checkpoint thay đổi. Dừng polling khi kết thúc hoặc rời trang. |
| Tải lại trang khi đang sinh | Hủy kết nối cũ. Backend cố gắng hủy upstream, lưu phần đã sinh và đánh dấu interrupted nếu bị ngắt. Nếu pod chết, worker xử lý request quá hạn sau khi xác minh mất lease. |
| Hoàn tất, xóa hoặc mất quyền | Nạp lại trang cuối và danh sách. Khi nhận 404, xóa dữ liệu hội thoại khỏi store và quay về danh sách. |

**Ví dụ dễ bỏ sót** · Máy B đã đọc tin assistant số 12 với nội dung dở dang. Máy A nhận thêm 300 ký tự rồi hoàn tất. Truy vấn `afterSequence=12` không trả tin nào vì bản ghi số 12 chỉ được cập nhật. B phải đọc lại trang cuối hoặc dùng `afterSequence=11`, thay thế bản ghi theo ID và bỏ bản cũ hơn. Khi quay lại tab, luôn làm mới trang cuối kể cả khi `activeRequestId` đã trở về null. Không nối lại toàn bộ checkpoint vào chuỗi delta.

## 14. Angular và đồng bộ nhiều thiết bị

### 14.1. Trạng thái giao diện

```mermaid
stateDiagram-v2
    [*] --> Restoring
    Restoring --> Ready: Đã xác thực và nạp session
    Restoring --> SignIn: Token lỗi
    Ready --> Sending: Gửi một lần
    Sending --> Streaming: started
    Sending --> Ready: Lỗi đầu vào
    Sending --> SignIn: 401
    Streaming --> Stopping: Bấm dừng
    Streaming --> Syncing: EOF hoặc terminal
    Stopping --> Syncing: Truy vấn trạng thái
    Syncing --> Ready: Đã tải bản ghi cuối
    Syncing --> SignIn: 401
    SignIn --> Restoring: Đăng nhập thành công
```

Logout hoặc đổi tài khoản ở mọi trạng thái đều hủy tác vụ cũ và chuyển về Restoring. Hết quota chỉ khóa ô gửi. Khi mạng chậm, hiển thị tin người dùng bằng clientMessageId tạm thời, thay bằng userMessageId khi có started. Nếu chưa nhận được started, không tạo hội thoại vĩnh viễn trong sidebar.

### 14.2. Tách trách nhiệm trong frontend

| Thành phần đích | Dữ liệu hoặc hành vi quản lý |
|---|---|
| `ChatSessionStore` | Actor đã xác minh, số phiên, quyền, giới hạn, sự kiện logout |
| `ChatApiService` | REST, header Bearer cùng nguồn với stream, phân trang, lỗi HTTP |
| `ChatStreamClient` | POST fetch, AbortController, parser SSE kế thừa client Guest |
| `ConversationStore` | Dữ liệu theo actor và conversation ID, danh sách ID có thứ tự, tin theo message ID |
| `ChatFacade` | Điều phối gửi, retry, stop, chuyển tab và đồng bộ. Component chỉ phát hành động và render |
| `GuestSessionService` | Chỉ quản lý tạo và xóa phiên ẩn danh. Không tự chạy khi session User lỗi |

Ví dụ kiểm tra callback trong TypeScript. Hàm kiểm tra được gọi lại sau mỗi await và trước khi ghi store, bao gồm cả finally của stream cũ.

```typescript
type StreamScope = {
  epoch: number
  userId: string
  clientMessageId: string
}

function stillCurrent(scope: StreamScope, state: {
  epoch: number
  userId: string | null
  active: ReadonlySet<string>
}): boolean {
  return scope.epoch === state.epoch &&
    scope.userId === state.userId &&
    state.active.has(scope.clientMessageId)
}
```

Số phiên ngăn callback cũ khi A đăng xuất rồi đăng nhập lại chính A. Một stream còn hoạt động nhưng người dùng đã chọn hội thoại khác chỉ được cập nhật store của hội thoại gốc. Không ghi vào mục đang mở theo tham chiếu toàn cục. Dữ liệu trả sau khi đổi tài khoản phải bị loại bỏ cả ở nhánh báo lỗi.

### 14.3. Máy A gửi, máy B mở cùng cuộc chat

```mermaid
sequenceDiagram
    participant A as Máy A
    participant API as Agent API
    participant B as Máy B
    A->>API: POST stream
    API-->>A: started và delta
    B->>API: GET hội thoại và trang cuối
    API-->>B: activeRequestId và tin 12 đang sinh
    B->>API: GET trạng thái có checkpoint mới
    API-->>B: streaming và checkpointAt
    B->>API: GET messages sau số 11
    API-->>B: Bản thay thế tin 12
    API-->>A: completed
    B->>API: GET trạng thái và trang cuối
    API-->>B: Tin 12 hoàn tất
    B->>B: Dừng polling và cập nhật sidebar
```

Máy A đang nối delta không ghi đè buffer trực tiếp bằng checkpoint chậm hơn. Máy B không có stream nên thay toàn văn theo ID. Không cho trạng thái đang chạy ghi đè trạng thái cuối, ngay cả khi response HTTP về đảo thứ tự. Mỗi tab chỉ có một poll đang chờ cho một request. Dừng khi tab ẩn, lỗi 401/404 hoặc request kết thúc. Khi tab hiện lại, đồng bộ ngay một lần.

## 15. Chuyển lịch sử Guest và bảo vệ dữ liệu cá nhân

```mermaid
flowchart TD
    A["Đăng nhập thành công"] --> B{"Có phiên Guest hợp lệ và đã bật claim?"}
    B -->|Không| C["Mở lịch sử User"]
    B -->|Có| D["Xem trước số hội thoại"]
    D --> E{"Đồng ý nhận?"}
    E -->|Không| C
    E -->|Có| F{"Còn request Guest đang chạy?"}
    F -->|Có| G["409 và đợi kết thúc"]
    F -->|Không| H["Khóa phiên và chuyển owner trong DB"]
    H --> I["Thu hồi phiên Guest và đồng bộ lại"]
```

Đề xuất `GET /api/guest/claim-preview` và `POST /api/guest/claim` có route riêng tại gateway. Xác minh JWT cùng cookie Guest phía server và kiểm tra origin cho thao tác thay đổi dữ liệu. Không nhận guestId hoặc userId do client chỉ định. Hiển thị số hội thoại, tài khoản đích và lựa chọn bỏ qua, đặc biệt trên máy dùng chung.

| Tranh chấp | Quy tắc giải quyết |
|---|---|
| Hai tab cùng nhận vào cùng tài khoản | Khóa dòng Guest, kiểm tra trạng thái và claimed_by_user_id. Với bằng chứng phiên còn xác minh được, trả lại kết quả cũ nếu đúng owner |
| Hai tài khoản tranh cùng một Guest | Chỉ transaction đầu hợp lệ được chuyển owner. Lần sau từ chối và không tiết lộ tài khoản đã nhận |
| Guest gửi thêm khi claim đang chạy | Đường gửi Guest cũng phải khóa và kiểm tra lại trạng thái Guest trước khi ghi lượt |
| Cleanup chạy đồng thời | Dùng chung thứ tự khóa Guest rồi hội thoại, kiểm tra lại hạn và owner. Nếu đã hết hạn, không chuyển dữ liệu đã bị xóa |
| DB đã commit, Redis chưa thu hồi cookie | Từ chối Guest đã claim theo DB dù cache còn tồn tại. Ghi việc thử lại thu hồi và hết hạn cookie trên response |

Một transaction cập nhật `guest_id=NULL`, `user_id=uid`, `expires_at=NULL`, thời gian cập nhật và đánh dấu phiên Guest đã nhận. Không sửa actor lịch sử. Nếu vượt giới hạn số hội thoại, từ chối toàn bộ trước khi đổi owner và giải thích lý do. Sau khi cookie bị thu hồi, không dùng ID Guest cũ để thử claim lại. Tải danh sách User để xác nhận.

### Chính sách lưu và xóa

- Không áp dụng job TTL Guest cho User. `expires_at=NULL` chỉ diễn tả không có hạn Guest. Thời hạn lưu theo gói, bản sao lưu và xử lý yêu cầu xóa tài khoản phải được chốt trước khi mở rộng.
- Khi xóa hội thoại, kiểm tra owner dưới khóa, xử lý lượt active và vô hiệu cache liên quan. Bản sao đang mở ở máy khác được dọn khi đồng bộ lại. Tránh hứa xóa tức thì trên thiết bị offline.
- Nội dung AI và tiêu đề được xem là dữ liệu không tin cậy khi render Markdown. Giới hạn liên kết và HTML theo renderer an toàn của ứng dụng. Không ghi prompt, nội dung, cookie hay token vào telemetry.

## 16. Refactor backend và thứ tự phát hành

```mermaid
flowchart TD
    A["Agent API và ChatActor policy"] --> B["Application và ChatStreamService"]
    B --> C["Domain kiểm tra trạng thái và owner"]
    B --> D["IChatRepository"]
    B --> E["IChatQuotaService"]
    B --> F["IChatContextBuilder"]
    D --> G["EF Core và PostgreSQL"]
    E --> H["Redis và sổ quyết toán"]
    F --> I["AI client hiện có"]
```

| Điểm sửa | Thay đổi cần thực hiện | Bằng chứng hoàn thành |
|---|---|---|
| Auth Service và Identity | Ánh xạ PublicId, phát uid, kiểm tra me và token cũ | Hai token từ hai máy cùng uid, không lẫn người sau khi đổi tên |
| [GuestConversationsController](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Controllers/GuestChat/GuestConversationsController.cs) và GuestChatController | Thay phụ thuộc GetGuestSession trên tuyến chung bằng actor đã giải quyết. Giữ tuyến tạo Guest tách riêng | Test cả User, Guest và Bearer lỗi có cookie |
| GuestChatStreamService | Tách PrepareAsync và ExecuteStreamAsync khỏi GuestSessionInfo. Truyền actor, policy và request ID vào bước thực thi | Cả hai loại actor dùng cùng luồng ghi và gọi provider |
| GuestChatRepository | Tách thao tác phiên Guest khỏi truy vấn hội thoại. Áp dụng điều kiện owner vào list, read, update, delete, replay và stop | Integration test trên PostgreSQL thật cho race và constraint |
| GuestContextBuilder | Đọc theo actor, sequence và token budget. Giữ lịch sử đã hoàn tất | Prompt kiểm thử không lặp câu hiện tại, không lẫn hội thoại |
| RedisGuestQuotaService và registry | Dùng namespace theo actor, quyết toán lặp an toàn và kiểm tra stop liên pod | Kiểm thử Redis với hai instance Agent |
| Gateway và Angular | Giữ đường dẫn chung, chuyển tiếp Authorization, kiểm thử flush và hủy kết nối, gắn Bearer cho fetch | E2E đi qua YARP bằng hai phiên trình duyệt |

### Các giai đoạn và điều kiện chuyển tiếp

| Giai đoạn | Phạm vi | Chỉ chuyển tiếp khi |
|---|---|---|
| 0. Chốt baseline | Ghi snapshot DTO Guest, event SSE, hành vi hết hạn và stop | Có thể chạy lại regression trước và sau refactor |
| 1. Mở rộng dữ liệu | Migration cộng thêm, backfill, đọc UUID từ Auth | Không còn NULL, trùng hoặc owner chưa đối soát, ứng dụng cũ vẫn chạy |
| 2. Chạy engine chung với Guest | Đưa kiểm tra quyền và transaction vào repository, giữ adapter Guest | Regression đạt, các writer xử lý đúng index active |
| 3. Mở User nội bộ | Phát uid, bật policy theo nhóm, Angular dùng session mới | Test ma trận phân quyền và hai thiết bị đạt |
| 4. Thử sự cố và tăng tải | Hai pod, ngắt mạng, restart, đo quota và bộ nhớ | Không có lượt trùng, không rò dữ liệu, đối soát hết request treo |
| 5. Mở rộng | Tăng dần nhóm User, chỉ bật claim sau kiểm thử riêng | Đạt ngưỡng vận hành đã thống nhất và diễn tập rollback |

## 17. Vận hành, đo tải và rollback

### 17.1. Vòng đời pod

```mermaid
flowchart TD
    A["Pod nhận lệnh kết thúc"] --> B["Ngừng nhận lượt mới và báo chưa sẵn sàng"]
    B --> C{"Lượt đang chạy kết thúc trong thời gian chờ?"}
    C -->|Có| D["Commit trạng thái cuối và đóng SSE"]
    C -->|Không| E["Hủy upstream và ghi checkpoint"]
    E --> F{"DB ghi thành công?"}
    F -->|Có| G["Chốt interrupted"]
    F -->|Không| H["Worker xử lý sau khi lease hết"]
```

Kiểm thử qua đúng đường vào của môi trường. Đo thời điểm nhận started, delta đầu và completed tại client để phát hiện proxy giữ toàn bộ response. Nếu thêm heartbeat dạng comment SSE, đặt khoảng phát nhỏ hơn idle timeout ngắn nhất trên tuyến. Cấu hình thời gian chờ kết thúc pod đủ cho drain và ghi cuối. Không giữ DbContext transaction hoặc kết nối DB riêng cho toàn bộ thời lượng stream.

### 17.2. Ước lượng tải để chọn kịch bản thử

Ví dụ giả định 10 lượt mới mỗi giây, trung bình 24 giây mỗi lượt, checkpoint mỗi 4 giây và 60 thiết bị theo dõi mỗi 3 giây.

| Đại lượng | Phép tính | Ước lượng |
|---|---|---:|
| Stream đồng thời khi tải ổn định | 10 × 24 | 240 |
| Ghi checkpoint mỗi giây khi sinh đều | 240 / 4 | Khoảng 60 |
| GET trạng thái mỗi giây | 60 / 3 | 20 |
| Ghi tạo và kết thúc lượt mỗi giây | 10 × 2 | 20 transaction |

Chưa tính heartbeat DB, tải lại tin, quota, token của provider hay số lần thử lại. Checkpoint lưu toàn văn làm tăng lượng byte ghi khi câu trả lời dài. Đo riêng CPU, bộ nhớ, pool DB, độ trễ Redis và tốc độ sinh token trước khi chốt số replica. Các giá trị trên không phải số đo production.

### 17.3. Bảng xử lý sự cố

| Tín hiệu | Kiểm tra đầu tiên | Hành động |
|---|---|---|
| 401 tăng sau bản Auth mới | Phân nhóm theo mã lỗi, kiểm tra issuer, audience và mapping uid bằng tài khoản thử | Dừng mở rộng, giữ tương thích token cũ ngoài chat |
| 409 tăng cùng request quá lease | Xem worker, DB lock và vòng gia hạn | Khôi phục worker, không xóa thủ công khóa đang hoạt động |
| Delta đầu chậm trên UI nhưng nhanh ở Agent | So sánh thời điểm flush qua gateway và ingress | Kiểm tra buffering và timeout từng lớp |
| Số usage và reservation lệch | Kiểm tra backlog quyết toán, retry và kỳ gốc | Tạm ngừng nhận lượt tính phí nếu chưa xác định được ngân sách |
| Đọc được dữ liệu khác owner | Cô lập tuyến bị ảnh hưởng, kiểm tra session và predicate của repository | Dừng rollout ngay, khóa truy cập User bị ảnh hưởng và xử lý sự cố |

Đo p50, p95, p99 cho thời gian tới delta đầu và thời gian hoàn tất, tách replay khỏi lượt gọi AI thật. Đếm stream đang mở, request quá lease, stop chậm, số lần replay và lỗi quyết toán. So sánh với baseline Guest cùng tải. Không gắn ID cá nhân hay ID request vào nhãn chuỗi thời gian.

### 17.4. Checklist phát hành và rollback

1. **Dữ liệu và Auth** — Tạo changeset bổ sung trong `flex-database`, kiểm tra backfill và cập nhật `flex-auth-service`. Kiểm thử token thật qua Agent API, bao gồm mapping claim sau middleware và tương thích với `/api/auth/me`.
2. **Agent và Gateway** — Chạy regression Guest trên engine dùng chung. Kiểm tra YARP chuyển tiếp Authorization, cookie và SSE. Triển khai resolver, repository theo owner, API trạng thái và quota với `Chat.Features.AuthenticatedChatEnabled=false`. Khi cờ tắt, từ chối chat có Bearer bằng lỗi tính năng tạm ngừng, không chuyển sang Guest.
3. **Angular** — Triển khai nhánh User cho cả HttpClient và fetch, dọn cache khi đổi phiên. Bật thử cho nhóm nội bộ ở server trước khi mở UI tương ứng. Giữ Guest Claim, Workspace và chọn model tắt độc lập.
4. **Theo dõi và rollback** — Theo dõi tỷ lệ 401 theo mã lỗi, 409, thời gian tới delta đầu, request treo và reservation chưa quyết toán. Không ghi nội dung, JWT hoặc cookie vào log. Dùng request ID cho trace, không dùng UUID người dùng làm nhãn metric. Khi có lỗi phân quyền, dừng nhận lượt User mới, hủy stream bị ảnh hưởng, tắt cờ User và giữ nguyên dữ liệu để đối soát. Không xóa UUID đã cấp.

## 18. Kiểm thử nghiệm thu

### AC01–AC08 · Luồng cốt lõi

| ID | Ca kiểm thử | Kết quả cần quan sát |
|---|---|---|
| AC01 | Hai thiết bị đăng nhập cùng tài khoản, sau đó đổi tên và đăng nhập lại | Cùng UUID, cùng lịch sử và cùng hạn mức. Tài khoản khác dùng tên cũ không thấy lịch sử đó. |
| AC02 | JWT hết hạn, thiếu uid hoặc có nhiều uid cùng cookie Guest hợp lệ | 401, không tạo hội thoại Guest, không giữ quota, không gọi AI. |
| AC03 | B dùng ID của A để đọc, sửa, xóa, gửi tiếp, xem request hoặc stop | 404 cho từng thao tác. Stream của A vẫn chạy. |
| AC04 | Hai pod nhận đồng thời cùng khóa với hội thoại mới | Một hội thoại, một request, hai tin nhắn, tối đa một lần gọi AI và một bản ghi usage. |
| AC05 | Hai tab gửi hai khóa khác nhau vào cùng hội thoại | Chỉ một lượt chạy, lượt còn lại nhận 409 nếu chồng thời gian. |
| AC06 | Mất kết nối sau checkpoint, mở lại trên máy B | Tin dở dang được cập nhật đúng ID, không trùng nội dung và không tự tạo lượt mới. |
| AC07 | Đăng xuất A rồi đăng nhập B trước khi delta hoặc REST của A về | Không hiển thị tiêu đề, nháp, quota hay delta của A trong phiên B. |
| AC08 | Tắt cờ User trong lúc có phiên Guest và User | Guest vẫn chat được. User không bị ghi dữ liệu sang Guest. Lịch sử User còn nguyên khi bật lại. |

### Kịch bản kiểm thử tích hợp và sự cố

| ID | Thiết lập và thao tác | Điều kiện đạt |
|---|---|---|
| AC09 | Token hợp lệ, cookie Guest hết hạn, gọi session | User hợp lệ, không tự tạo Guest |
| AC10 | Gọi REST rồi fetch stream qua YARP bằng cùng tài khoản | Cùng uid ở cả hai đường, không ghi message vào Guest |
| AC11 | Client cũ nhận DTO Guest, client mới nhận User | Guest có expiresAt hợp lệ, User nhận null, không lỗi deserialize |
| AC12 | Cùng actor gửi lại khóa cũ với nội dung khác | 409 conflict, giữ nguyên số request, tin và usage |
| AC13 | Hai tài khoản độc lập dùng cùng clientMessageId | Hai lượt độc lập, không replay xuyên actor |
| AC14 | Câu đầu mất phản hồi trước started, retry với ID null | Một hội thoại, đúng hai message, một lượt provider |
| AC15 | Hai hội thoại trùng updated_at nằm đúng biên trang | Mỗi ID xuất hiện một lần khi tập dữ liệu đứng yên |
| AC16 | Hai request cùng hội thoại hoàn tất liên tiếp | Số sequence tăng đều, câu hiện tại xuất hiện đúng một lần trong prompt |
| AC17 | Dừng từ pod khác trước khi pod chạy đăng ký listener | Cờ DB được đọc, trạng thái cuối cancelled, không treo active |
| AC18 | Pod chết sau khi đã phát delta, worker chạy đồng thời trên hai pod | Một lần chốt interrupted, bảo toàn checkpoint, không gọi lại provider |
| AC19 | Stop và completed chạy đồng thời | Một trạng thái cuối, một usage, checkpoint trễ không ghi đè |
| AC20 | Redis lỗi trước khi reserve | Trả 503 cho gửi mới, đọc lịch sử vẫn hoạt động |
| AC21 | Chết sau commit cuối nhưng trước khi settle, chạy worker hai lần | Quyết toán một lần đúng kỳ, không sinh thêm AI |
| AC22 | Stream qua nửa đêm UTC | Chi phí thuộc kỳ gốc, hạn mức ngày mới không bị trừ lặp |
| AC23 | JWT hết hạn sau started, tiếp tục gọi API | Stream theo timeout đã chốt, request mới trả 401 |
| AC24 | Callback A về sau chuỗi đăng xuất A, đăng nhập B rồi A | Epoch cũ không thể sửa store mới |
| AC25 | Claim và cleanup cùng chạy | Không xóa hội thoại đã nhận, không tạo hai owner |
| AC26 | Xóa hội thoại rồi tính lại usage sau Redis restart | Không khôi phục quota trái phép, sổ quyết toán còn số đã dùng |
| AC27 | Chia đôi byte UTF-8 và ký tự CRLF giữa chunk SSE | Đúng dấu tiếng Việt, không mất hay lặp event |
| AC28 | Dừng pod khi stream đang chạy trong đợt rollout | Không nhận lượt mới trên pod draining, request cũ có trạng thái cuối |

Kiểm thử cạnh tranh cần PostgreSQL và Redis thực, hai instance API và provider giả đếm lần gọi. Đồng bộ các tác vụ tại điểm trước commit để tái hiện race. Kiểm tra đồng thời mã HTTP, sự kiện SSE, dữ liệu lưu và số lần gọi upstream. Với AC25 và AC26, ghi rõ phụ thuộc vào tính năng claim và sổ quyết toán trước khi đánh dấu đạt.

### Quyết định cần chốt trước production

| Quyết định | Bên phụ trách | Hệ quả nếu chưa chốt |
|---|---|---|
| Thời hạn token, thời gian thu hồi và xử lý đổi tên | Auth và đội vận hành | Chưa bảo đảm thu hồi tức thời |
| Quota theo gói, nguồn giá, kỳ tính và xử lý usage thiếu | Sản phẩm và Agent | Chưa thể cam kết giới hạn chi phí cứng |
| Thời gian lưu lịch sử, sổ khóa gửi, backup và xóa tài khoản | Sản phẩm và dữ liệu | Chưa xác định cửa sổ bảo đảm retry sau xóa |
| Timeout, lease, ngưỡng cảnh báo và mục tiêu độ trễ | Agent và vận hành | Các con số minh họa chưa thể dùng làm cấu hình thực tế |

Chỉ mở rộng rollout sau khi đối soát thành công định danh, kiểm thử cách ly tài khoản qua Gateway và xác nhận không phát sinh lượt AI trùng trong các ca retry.
