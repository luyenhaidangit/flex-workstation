# Chat Execution Engine – Tiếp tục sinh phản hồi khi người dùng rời trang

**Trạng thái** · Thiết kế đề xuất cho Flex, đối chiếu mã nguồn ngày 30/12/2026. Các endpoint mới, schema bổ sung, cấu hình và thông số vận hành bên dưới chưa được triển khai. Những đoạn SQL minh họa ranh giới transaction để đội phát triển chuyển thành migration và repository theo quy ước dự án.

Người dùng gửi một câu hỏi dài từ máy A. Sau khi thấy hệ thống đã nhận câu hỏi, họ đóng tab. Một phút sau, họ mở cùng hội thoại trên điện thoại. Nếu AI còn chạy, điện thoại hiển thị phần đã lưu và tiếp tục nhận cập nhật. Nếu AI đã hoàn tất, điện thoại đọc kết quả từ lịch sử. Mở lại hội thoại không tạo thêm lượt AI.

**Quyết định chính** · Ghi yêu cầu và công việc cần chạy trong cùng transaction PostgreSQL. Worker giữ quyền thực thi có thời hạn và gọi AI. Trình duyệt chỉ đăng ký xem kết quả. Mất kết nối xem không hủy công việc. Khi mất worker sau thời điểm có thể đã gọi AI, giữ phần đã lưu và báo gián đoạn nếu chưa thể xác minh kết quả từ provider.

| Phần | Nội dung cần quyết định |
|---|---|
| 1–4 | Phạm vi, hiện trạng, kiến trúc và trách nhiệm |
| 5–8 | Trạng thái, hợp đồng HTTP, schema và transaction nhận lượt |
| 9–13 | Phân phối việc, gọi AI, checkpoint, SSE và đồng bộ lại |
| 14–17 | Stop, phục hồi sự cố, quota, Guest và chuyển quyền |
| 18–21 | Angular, .NET, Kubernetes, tải và giám sát |
| 22–24 | Phát hành, rollback, kiểm thử và tiêu chí mở rộng |

## 1. Phạm vi và quan hệ với các tài liệu trước

### 1.1. Hành vi theo chế độ

| Tình huống | Chế độ hiện hành gắn với HTTP | Chế độ nền đề xuất |
|---|---|---|
| Nhận câu hỏi | POST stream vừa nhận vừa thực thi | POST trả 202 sau khi commit. GET riêng để theo dõi |
| Đóng tab, refresh, đổi trang | Có thể hủy upstream theo vòng đời HTTP | Đóng kênh xem. Worker tiếp tục trong giới hạn thực thi |
| Mạng đứt trước khi thấy mã lượt | Có thể chưa biết yêu cầu đã ghi chưa | Thử lại cùng khóa và body, nhận lại đúng requestId |
| Mở máy khác | Đọc lịch sử hoặc checkpoint | Đọc snapshot và đăng ký SSE nếu còn hoạt động |
| Người dùng bấm Dừng | Tín hiệu hủy qua registry | Ghi ý định dừng bền vững, worker xác nhận trạng thái cuối |
| Pod API chết | Tác vụ đang chạy trong API có thể bị ngắt | Worker độc lập tiếp tục. Client nối sang API khác |
| Pod Worker chết | Chưa áp dụng | Phân biệt chưa gọi AI với có thể đã gọi AI |

Đợt đầu mở cho User đã đăng nhập trong phạm vi Personal, model mặc định, một lượt hoạt động mỗi hội thoại. Guest giữ POST stream cũ trong lúc kiểm chứng. Mở Guest chạy nền sau khi có đủ kiểm soát TTL, quota, cleanup và claim. Chưa triển khai agent nhiều bước, tool có tác dụng phụ, chuyển provider giữa lượt hoặc tự tiếp tục suy luận từ token cuối.

### 1.2. Hợp đồng kế thừa

| Tài liệu | Giữ nguyên | Thay đổi khi bật chạy nền |
|---|---|---|
| [Anonymous Session Chat](./anonymous-session-chat.md) | Cookie HttpOnly, TTL, hạn mức Guest | Phiên hết hạn phải dừng công việc Guest theo chính sách mục 17 |
| [Unified Chat Architecture](./unified-chat-architecture.md) | Actor, Target, Scope, Policy, repository dùng chung | Tách nhận lượt, thực thi và phân phối phản hồi |
| [Authenticated Chat](./authenticated-chat.md) | uid ổn định, quyền Personal, khóa gửi, phân trang và quota | Refresh không còn là nguyên nhân hủy lượt nền. Recovery phân biệt trước và sau khi bắt đầu gọi provider |
| [Guest Conversation Claim](./guest-conversation-claim.md) | Khóa Guest trước hội thoại, chỉ chuyển khi hết pending và streaming | Request đang xếp hàng được tính là đang hoạt động, kể cả chưa có người xem |

Các thay đổi hành vi chỉ áp dụng cho request có chế độ nền đã lưu. Không suy ra chế độ từ cờ hiện tại khi một lượt đang chạy. Không để worker mới nhận các request streaming cũ.

### 1.3. Điều kiện luôn phải đúng

| ID | Điều kiện | Cách kiểm chứng |
|---|---|---|
| I1 | Mỗi ý định gửi của cùng actor chỉ tạo một lượt trong cửa sổ chống trùng | Unique key và so khớp nội dung |
| I2 | API chỉ trả 202 sau khi có đủ request, cặp message, công việc và dấu vết quota | Ngắt tiến trình ở từng mốc trước commit |
| I3 | Mỗi hội thoại có tối đa một request pending hoặc streaming | Khóa hội thoại và partial unique index |
| I4 | Chỉ worker còn lease và đúng phiên bản quyền ghi được cập nhật nội dung | Cố tình cho worker cũ trả dữ liệu muộn |
| I5 | Không phát hoàn tất trước khi DB chốt. Trạng thái cuối không lùi | Lỗi lưu cuối, checkpoint muộn và stop đồng thời |
| I6 | Đọc, theo dõi, dừng và replay luôn kiểm tra quyền hiện hành | Test chéo User, Guest, sau claim và sau khi xóa |
| I7 | Đóng hoặc mở thêm kênh xem không gọi thêm AI | Đếm lần gọi provider bằng client giả |
| I8 | Chỉ quyết toán một lần theo request, kể cả khi phát lại tác vụ hậu xử lý | Kiểm tra ledger và số dư sau retry |

## 2. Đối chiếu source code hiện tại

| Nguồn | Hành vi đã quan sát | Việc cần thay đổi |
|---|---|---|
| [GuestChatController.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Controllers/GuestChat/GuestChatController.cs) | POST stream gọi ExecuteStreamAsync với HttpContext.RequestAborted và flush từng sự kiện. Stop trả cancelled khi service chấp nhận tín hiệu | Giữ adapter cũ. Thêm controller nhận lượt và endpoint đọc độc lập. Tách yêu cầu dừng khỏi xác nhận đã dừng |
| [GuestChatStreamService.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs) | PrepareAsync kiểm tra clientMessageId, giữ quota và tạo request streaming. ExecuteStreamAsync liên kết requestAborted, stop và timeout | Chế độ nền tạo pending. Chuyển vòng đọc provider sang worker. Không truyền cancellation token của trình duyệt qua biên commit |
| [GuestChatRepository.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Infrastructures/GuestChat/GuestChatRepository.cs) | CreateTurnAsync lưu các entity. CheckpointAssistantMessageAsync đọc theo ID message. CompleteTurnAsync cập nhật kết quả cuối | Thêm giao dịch, điều kiện owner, lease, phiên bản và trạng thái cuối |
| [InProcessGuestGenerationRegistry.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Infrastructures/GuestChat/InProcessGuestGenerationRegistry.cs) | Registry trong process kết hợp key Redis `chat:cancel:` có TTL 120 giây | Giữ tín hiệu nhanh, bổ sung ý định dừng bền vững kiểm tra độc lập với tốc độ trả token |
| [GuestContextBuilder.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Application/GuestChat/Services/GuestContextBuilder.cs) | Chọn lịch sử theo ngân sách, chấp nhận cả completed, cancelled và interrupted | Quy định rõ chế độ nền chỉ mặc định lấy cặp completed trước lượt hiện tại |
| [RedisGuestQuotaService.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Infrastructures/GuestChat/RedisGuestQuotaService.cs) | Lua quản lý ngân sách, rate, lượt ngày và khóa có TTL | Bảo đảm quota bao phủ cả thời gian xếp hàng. Bổ sung sổ bền vững và quyết toán lặp an toàn |
| [ServiceExtensions.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs) | Đăng ký GuestChatStreamService, repository scoped và GuestDataCleanupWorker | Tạo scope riêng mỗi tác vụ, tránh giữ DbContext theo vòng đời stream |
| [20261229_FLX060_add_guest_chat_tables.sql](https://github.com/luyenhaidangit/flex-database/blob/main/databases/flex_core/changelog/releases/1.0.0.3/20261229_FLX060_add_guest_chat_tables.sql) | Sáu trạng thái request và message, unique actor/client_message_id, sequence và usage | Tận dụng trạng thái hiện có. Bổ sung bảng điều phối và ledger qua changeset mới |
| [guest-chat-api.service.ts](https://github.com/luyenhaidangit/flex-microfrontend/blob/main/src/app/features/public-chat/guest-chat-api.service.ts) | streamMessage dùng fetch, AbortSignal và callback started, delta, completed, error | Thêm submit, reader SSE có revision, snapshot và reconnect. Không dùng reader cũ để retry POST tự động |

### 2.1. Đường thực thi hiện tại

```mermaid
sequenceDiagram
    participant UI as Angular
    participant API as GuestChatController
    participant S as GuestChatStreamService
    participant DB as PostgreSQL
    participant AI as AI client
    UI->>API: POST stream
    API->>S: PrepareAsync
    S->>DB: CreateTurnAsync
    API->>S: ExecuteStreamAsync với RequestAborted
    S->>AI: Mở luồng phản hồi
    loop Mỗi đoạn nội dung
        AI-->>S: Token hoặc văn bản
        S-->>API: delta
        API-->>UI: Flush SSE
    end
    UI--xAPI: Tab đóng
    API-->>S: Báo hủy kết nối
    S->>AI: Hủy qua linked token
```

Đường xử lý hiện tại có nhánh chuyển sang interrupted khi phát hiện request bị hủy. Không thể dựa vào nhánh đó để bảo đảm lưu cuối trong mọi lỗi ghi socket hoặc pod bị dừng đột ngột. Trong service, exception từ CompleteTurnAsync được ghi log rồi luồng tiếp tục sang SettleAsync. Với engine nền, kết quả commit phải được xác minh trước khi thông báo thành công và quyết toán.

### 2.2. Các phương án đã cân nhắc

| Phương án | Khi phù hợp | Giới hạn và lựa chọn |
|---|---|---|
| Tiếp tục gắn AI vào POST | Guest MVP, không cần chạy sau khi rời trang | Giữ để tương thích trong quá trình chuyển đổi |
| Task.Run hoặc Channel trong API | Tín hiệu đánh thức cục bộ | Hàng đợi trong RAM mất khi pod chết. Không dùng làm nơi duy nhất lưu công việc |
| PostgreSQL và worker lease | Đã lưu request trong PostgreSQL, cần nhận lượt nguyên tử và khôi phục | Chọn cho giai đoạn đầu. Phải theo dõi polling, số lần ghi và độ trễ chờ |
| Broker cùng transactional outbox | Nhiều cụm worker, routing theo model, áp lực polling lớn | Đánh giá sau đo tải. Vẫn cần DB kiểm tra quyền thực thi và chống xử lý trùng |

Không có yêu cầu cài thêm RabbitMQ hoặc Kafka để bắt đầu. PostgreSQL lưu trực tiếp công việc cần chạy. Bảng outbox riêng dùng cho tác vụ hậu xử lý cần giao lại sau commit.

## 3. Kiến trúc tổng thể

### 3.1. C4 Context

```mermaid
C4Context
    title Sinh phản hồi độc lập với kết nối xem
    Person(member, "Người dùng", "Gửi câu hỏi và theo dõi trên nhiều thiết bị")
    System(chat, "Flex Chat", "Nhận lượt, thực thi và lưu lịch sử")
    System_Ext(auth, "Flex Auth", "Cấp danh tính User")
    System_Ext(model, "AI Provider", "Sinh phản hồi theo model")
    Rel(member, chat, "Gửi, xem lại và dừng")
    Rel(member, auth, "Đăng nhập")
    Rel(auth, chat, "Cung cấp danh tính qua JWT")
    Rel(chat, model, "Yêu cầu sinh nội dung")
```

### 3.2. C4 Container

```mermaid
C4Container
    title Các thành phần của Chat Execution Engine
    Container(ui, "Chat UI", "Angular", "Gửi và theo dõi")
    Container(gw, "Gateway", "YARP", "Chuyển tiếp HTTP và SSE")
    Container(api, "Agent API", ".NET", "Xác thực, nhận lượt và đọc kết quả")
    Container(worker, "Chat Worker", ".NET Worker", "Nhận việc và gọi AI")
    ContainerDb(db, "flex_core", "PostgreSQL", "Request, việc, nội dung và chi phí")
    ContainerDb(redis, "Redis", "Cache và tín hiệu", "Quota, thông báo và stop")
    System_Ext(ai, "AI Provider", "Streaming")
    Rel(ui, gw, "POST và GET SSE")
    Rel(gw, api, "Chuyển tiếp")
    Rel(api, db, "Ghi ý định và đọc kết quả")
    Rel(api, redis, "Quota và theo dõi thay đổi")
    Rel(worker, db, "Lease, checkpoint và commit")
    Rel(worker, redis, "Báo phiên bản mới")
    Rel(worker, ai, "Thực thi có giới hạn")
```

Đề xuất cùng codebase flex-agent-service, hai tiến trình có thể tăng giảm replica độc lập. Không tạo hai bộ quy tắc quyền hoặc hai schema lịch sử. API không đợi worker sẵn sàng nếu hàng đợi vẫn trong ngưỡng tiếp nhận. Nếu worker không hoạt động quá ngưỡng, tạm ngừng nhận lượt mới và giữ các API đọc.

### 3.3. Phân định nguồn dữ liệu

| Câu hỏi | Nguồn quyết định | Bộ nhớ tạm được phép |
|---|---|---|
| Ai được đọc hoặc dừng? | Actor xác minh cùng owner hiện tại trong DB | Cache metadata để hiển thị, không cấp quyền thay DB |
| Câu hỏi đã được nhận? | Request và khóa gửi đã commit | Trạng thái gửi tạm ở Angular |
| Ai đang chạy? | Hàng execution với worker, epoch và hạn lease | CancellationTokenSource cục bộ |
| Nội dung nào có thể đọc lại? | Assistant message và revision cùng transaction | Buffer chưa checkpoint chỉ tồn tại ở worker |
| Lượt có bị dừng? | stop_requested_at và trạng thái request | Redis đánh thức nhanh |
| Đã quyết toán? | Bản ghi ledger và trạng thái hậu xử lý | Bộ đếm Redis có thể dựng lại |

## 4. Luồng từ lúc gửi đến lúc máy khác xem lại

```mermaid
sequenceDiagram
    participant A as Máy A
    participant API as Agent API
    participant DB as PostgreSQL
    participant W as Worker
    participant B as Máy B
    A->>API: POST requests với khóa K
    API->>DB: Tạo request, cặp tin và job
    DB-->>API: Commit R1
    API-->>A: 202 và requestId R1
    A->>API: GET events R1
    W->>DB: Nhận lease R1
    W->>W: Dựng context và gọi AI
    W->>DB: Lưu checkpoint phiên bản 3
    API-->>A: snapshot 3
    A--xAPI: Đóng tab
    W->>DB: Lưu checkpoint phiên bản 4
    B->>API: Mở hội thoại bằng cùng tài khoản
    API-->>B: activeRequestId và snapshot 4
    B->>API: GET events sau phiên bản 4
    W->>DB: Commit kết quả, usage và việc quyết toán
    API-->>B: completed phiên bản 5
```

Nếu máy B mở sau khi R1 kết thúc, metadata không còn activeRequestId. UI vẫn phải tải trang cuối vì nội dung của assistant đã thay đổi dù sequence_no giữ nguyên. Nếu kết quả hoàn tất đúng giữa GET trạng thái và GET events, lần đọc đầu của endpoint events phải trả trạng thái cuối ngay.

### 4.1. Bốn khái niệm không được gộp

| Khái niệm | Định danh | Vòng đời |
|---|---|---|
| Ý định gửi | actor và clientMessageId | Giữ nguyên khi thử lại do lỗi mạng |
| Lượt xử lý | requestId | Từ commit đầu tới trạng thái cuối |
| Quyền thực thi | requestId và lease_epoch | Thay đổi khi được nhận lại an toàn trước mốc gọi AI |
| Kết nối xem | Một HTTP GET | Có thể có 0, 1 hoặc nhiều kết nối cho cùng request |

Một lần “Tạo lại câu trả lời” là hành động mới có khóa mới, có thể phát sinh chi phí. Nút “Kết nối lại” chỉ mở đường đọc. Hai hành động cần nhãn và xử lý khác nhau.

## 5. Máy trạng thái và quyền chuyển trạng thái

### 5.1. Trạng thái công khai tương thích FLX060

```mermaid
stateDiagram-v2
    [*] --> pending: Đã commit
    pending --> pending: Nhận lại an toàn trước khi gọi AI
    pending --> streaming: Đã ghi ý định gọi provider
    pending --> cancelled: Dừng trong hàng đợi
    pending --> failed: Quá hạn hoặc lỗi chuẩn bị
    streaming --> completed: Commit kết quả
    streaming --> cancelled: Xác nhận dừng
    streaming --> interrupted: Mất lease sau mốc gọi AI
    streaming --> failed: Lỗi provider hoặc timeout đã xác định
```

Giữ nguyên sáu giá trị trong constraint. Dùng phase suy ra để UI phân biệt queued, preparing, generating và stopping. Không thêm chuỗi queued hoặc stopping trực tiếp vào status DB. Trạng thái streaming có thể bắt đầu trước token đầu tiên.

| Điều kiện | Phase UI | Hành động |
|---|---|---|
| pending, chưa được giữ lease | queued | Hiện đang chờ, cho dừng |
| pending, lease hợp lệ | preparing | Dựng context, kiểm tra quyền và policy |
| streaming, chưa có nội dung | generating | Chờ phản hồi đầu, theo dõi timeout |
| streaming, đã có nội dung | generating | Cập nhật theo revision |
| Chưa terminal, stop_requested_at có giá trị | stopping | Khóa nút dừng, chờ xác nhận |
| completed, cancelled, failed, interrupted | terminal | Đọc nội dung cuối, không tự gửi lại |

### 5.2. Ai được thay đổi?

- API nhận lượt tạo pending, đặt stop_requested_at hoặc chốt cancelled khi chưa qua mốc gọi AI và đã khóa hợp lệ.
- Worker đang giữ lease chuyển pending sang streaming, checkpoint và chốt kết quả. Sau khi mất lease, mọi UPDATE nội dung và trạng thái của worker đó phải thất bại.
- Recovery worker chỉ can thiệp khi quá hạn theo đồng hồ DB và đã kiểm tra lại dưới khóa. Không tự động gọi lại AI sau mốc có thể đã phát sinh chi phí.
- Reader SSE, client và thông báo Redis không được đổi trạng thái chạy.

## 6. Hợp đồng API

### 6.1. Endpoint và tương thích

| Method | Đường dẫn | Hành vi |
|---|---|---|
| POST | `/api/chat/stream` | Giữ giao thức cũ cho client chưa chuyển đổi |
| POST | `/api/chat/requests` | Nhận ý định mới cho chế độ nền, trả 202 hoặc kết quả replay |
| GET | `/api/chat/requests/{id}` | Trạng thái cùng snapshot mới nhất, kể cả khi đã terminal |
| GET | `/api/chat/requests/{id}/events` | Đăng ký SSE từ revision đã thấy |
| POST | `/api/chat/requests/{id}/stop` | Tuyến dùng chung, chọn cách xử lý theo mode đã lưu |
| GET | `/api/conversations/{id}` | Trả activeRequestId, mode và revision nếu có |
| GET | `/api/conversations/{id}/messages` | Lịch sử đã lưu, gồm phần assistant đang sinh |
| GET | `/api/session` | Công bố khả năng `capabilities.backgroundExecution` cho actor hiện tại |

[Gateway chính](https://github.com/luyenhaidangit/flex-api-gateway/blob/main/src/Flex.ApiGateway/yarp.json) và [gateway dev](https://github.com/luyenhaidangit/flex-api-gateway/blob/main/src/Flex.ApiGateway/yarp.Development.json) có tuyến `/api/chat/{**catch-all}`. Kiểm chứng forwarding cho các method mới trước khi thêm route. Policy anonymous ở gateway không thay thế kiểm tra quyền trong Agent API.

### 6.2. Gửi câu hỏi

```http
POST /api/chat/requests HTTP/1.1
Authorization: Bearer <access-token>
Idempotency-Key: 36d651d0-56aa-42c9-878d-e82fd5a03920
Content-Type: application/json

{"conversationId":null,"content":"Giải thích quy trình triển khai ứng dụng trên Kubernetes."}
```

Câu đầu có conversationId null. Các câu tiếp theo gửi UUID hội thoại. Không cho client gán actorId, owner, worker, priority, token budget hoặc trạng thái. Nếu body có model hoặc target, kiểm tra cờ và policy rồi lưu lựa chọn thực tế trước khi commit.

HTTP 202 Accepted kèm Location trỏ tới GET request.

```json
{
  "requestId": "2d63bf2a-c0cd-4917-ac9e-8b75f287927b",
  "conversationId": "24012b3e-6dc8-46e6-8dd0-418c84f363bb",
  "userMessageId": "32898231-c4ba-4673-a229-85e592602273",
  "assistantMessageId": "8ab22fe8-110f-4e61-9b3b-ad0f3ac0b2ec",
  "mode": "background",
  "status": "pending",
  "revision": 1,
  "replayed": false,
  "eventsUrl": "/api/chat/requests/2d63bf2a-c0cd-4917-ac9e-8b75f287927b/events"
}
```

202 có nghĩa đã nhận bền vững, không cam kết provider đã bắt đầu. Angular thay ID tạm bằng ID thật, sau đó dùng GET. Không phụ thuộc vào tốc độ mở SSE. Có thể worker đã hoàn tất trước khi client nhận 202.

### 6.3. Đọc trạng thái và snapshot

```json
{
  "requestId": "2d63bf2a-c0cd-4917-ac9e-8b75f287927b",
  "conversationId": "24012b3e-6dc8-46e6-8dd0-418c84f363bb",
  "mode": "background",
  "status": "streaming",
  "phase": "generating",
  "revision": 4,
  "assistantMessage": {
    "id": "8ab22fe8-110f-4e61-9b3b-ad0f3ac0b2ec",
    "sequenceNo": 2,
    "content": "Trước tiên, hãy chuẩn bị manifest cho Deployment.",
    "updatedAt": "2026-12-30T08:00:05.350Z"
  },
  "canStop": true,
  "stopRequested": false,
  "completedAt": null,
  "error": null
}
```

Đọc request, message, execution và quyền owner trong một truy vấn nhất quán. Cấm cache dùng chung, trả `Cache-Control: no-store, private`. Không trả lease, prompt hệ thống, credential hoặc stack trace. Với lỗi cuối, trả mã an toàn và chỉ dẫn có thể khởi tạo lượt mới hay cần kiểm tra lại. GET trạng thái không được tạo job hoặc gọi provider.

### 6.4. Khóa gửi và phản hồi lỗi

| Tình huống | HTTP và mã | Client xử lý |
|---|---|---|
| Cùng actor, khóa và payload, lượt nền còn active | 202, replayed=true | Dùng requestId cũ, mở GET thay vì tạo lượt |
| Cùng khóa và nội dung, đã terminal | 200, replayed=true | Đọc kết quả cũ, không tính thêm quota |
| Cùng khóa khác body hoặc khác mode | 409 CHAT_IDEMPOTENCY_CONFLICT | Không tự đổi khóa. Xác minh thao tác trước |
| Khóa khác trong hội thoại còn active | 409 CONVERSATION_BUSY | Hiện lượt đang chạy sau khi kiểm tra owner |
| Khóa đã xóa trong cửa sổ giữ dấu | 410 CHAT_REQUEST_DELETED | Dừng retry, không phục hồi dữ liệu |
| Khóa không phải UUID hoặc nội dung sai | 400 IDEMPOTENCY_KEY_REQUIRED hoặc CHAT_CONTENT_EMPTY | Sửa đầu vào |
| Token hết hạn hoặc Guest bị thu hồi | 401 ACCESS_TOKEN_EXPIRED hoặc GUEST_SESSION_EXPIRED | Đóng reader, xác minh đúng actor |
| Actor chưa được mở tính năng | 403 CHAT_BACKGROUND_DISABLED | Chỉ dùng chế độ cũ cho ý định mới |
| Sai owner hoặc ID không tồn tại | 404 CHAT_REQUEST_NOT_FOUND | Dọn trạng thái hiển thị không còn hợp lệ |
| Vượt lượt hoặc số tác vụ cùng lúc | 429 CHAT_QUOTA_EXCEEDED hoặc CHAT_CONCURRENCY_LIMIT | Giữ nháp, tôn trọng Retry-After |
| Hàng đợi quá tải trước khi nhận | 503 CHAT_QUEUE_FULL | Thử lại có giới hạn với khóa gốc |
| Kết quả COMMIT chưa xác minh được | 503 CHAT_SUBMIT_UNKNOWN | Thử lại đúng khóa, body và mode, không tự chuyển endpoint |

Đây là khác biệt có chủ đích với POST stream cũ có thể trả 409 khi trùng lượt đang chạy. POST mới trả lại tài nguyên đã nhận. Luôn xác minh owner trước replay. Không trả ID request thuộc tài khoản khác cho người thử khóa.

## 7. Mô hình dữ liệu và migration

### 7.1. Quan hệ

```mermaid
erDiagram
    CHAT_CONVERSATIONS ||--o{ CHAT_AI_REQUESTS : contains
    CHAT_AI_REQUESTS ||--o{ CHAT_MESSAGES : produces
    CHAT_AI_REQUESTS ||--o| CHAT_EXECUTIONS : schedules
    CHAT_AI_REQUESTS o|--o| CHAT_AI_USAGE : measures
    CHAT_AI_REQUESTS o|--o| CHAT_SUBMISSIONS : deduplicates
    CHAT_AI_REQUESTS o|--o| CHAT_EXECUTION_LEDGER : accounts
    CHAT_EXECUTION_LEDGER ||--o| CHAT_SETTLEMENT_OUTBOX : publishes
    CHAT_EXECUTIONS {
        uuid request_id PK
        bigint lease_epoch
        timestamptz lease_until
        timestamptz provider_started_at
        bigint revision
        timestamptz finished_at
    }
```

Một hàng execution là công việc bền vững đồng thời là mốc tiến độ. Status nghiệp vụ vẫn nằm trên chat_ai_requests. Hàng execution còn tồn tại sau khi hoàn tất để đọc mode và revision. Hàng cũ không có execution thuộc đường inline. Không backfill job cho request cũ đang chạy.

### 7.2. Kiểm kê trước khi viết changeset

Authenticated Chat đã đề xuất request_fingerprint, stop_requested_at, lease_until và partial unique index. Cần kiểm kê release thực tế. Thiết kế bên dưới đặt stop và fingerprint trên request, quyền giữ việc nền trên execution. Nếu lease_until đã thêm cho inline, chỉ sử dụng nó ở inline. Recovery cũ phải loại mọi request có execution. Không để hai worker recovery quyết định cùng một request.

```sql
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = current_schema()
  AND table_name = 'chat_ai_requests'
  AND column_name IN ('request_fingerprint', 'stop_requested_at', 'lease_until');

SELECT conversation_id, count(*) AS active_count
FROM chat_ai_requests
WHERE status IN ('pending', 'streaming')
GROUP BY conversation_id HAVING count(*) > 1;
```

Dừng tạo index nếu còn nhiều lượt active cùng hội thoại. Đối soát từng trường hợp với service hiện hành. Không cập nhật hàng loạt sang completed để vượt migration.

### 7.3. Bảng công việc

DDL tham khảo cho môi trường chỉ có FLX060. Bỏ các phần đã có tương đương khi tích hợp. Tách từng thay đổi thành changeset mới, kiểm tra writer cũ trước khi siết ràng buộc.

```sql
ALTER TABLE chat_ai_requests ADD COLUMN request_fingerprint TEXT;
ALTER TABLE chat_ai_requests ADD COLUMN stop_requested_at TIMESTAMPTZ;

CREATE UNIQUE INDEX ux_chat_one_active_turn
ON chat_ai_requests (conversation_id)
WHERE status IN ('pending', 'streaming');

CREATE TABLE chat_executions (
    request_id UUID PRIMARY KEY REFERENCES chat_ai_requests(id) ON DELETE CASCADE,
    available_at TIMESTAMPTZ NOT NULL,
    queue_deadline TIMESTAMPTZ NOT NULL,
    run_deadline TIMESTAMPTZ,
    lease_owner TEXT,
    lease_epoch BIGINT NOT NULL DEFAULT 0 CHECK (lease_epoch >= 0),
    lease_until TIMESTAMPTZ,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    provider_started_at TIMESTAMPTZ,
    first_output_at TIMESTAMPTZ,
    revision BIGINT NOT NULL DEFAULT 1 CHECK (revision > 0),
    checkpoint_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    error_code VARCHAR(64),
    policy_version VARCHAR(80) NOT NULL,
    prompt_version VARCHAR(80) NOT NULL,
    execution_options JSONB NOT NULL,
    CHECK ((lease_owner IS NULL) = (lease_until IS NULL)),
    CHECK (finished_at IS NULL OR lease_until IS NULL)
);

CREATE INDEX ix_chat_execution_ready
ON chat_executions (available_at, request_id)
WHERE finished_at IS NULL AND lease_until IS NULL
  AND provider_started_at IS NULL;

CREATE INDEX ix_chat_execution_expiring
ON chat_executions (lease_until, request_id)
WHERE finished_at IS NULL AND lease_until IS NOT NULL;

CREATE INDEX ix_chat_execution_queue_deadline
ON chat_executions (queue_deadline, request_id)
WHERE finished_at IS NULL AND provider_started_at IS NULL;
```

execution_options chỉ chứa tham số đã cho phép như ID cấu hình provider, maxOutputTokens, contextBudget và sequence câu hiện tại. Không lưu JWT, cookie, connection string, toàn bộ prompt hoặc bản sao lịch sử ở đây. Phiên bản prompt cần tham chiếu nội dung bất biến có thể đọc tới khi hàng đợi rỗng.

### 7.4. Sổ chống trùng và sổ chi phí

FLX060 xóa request theo hội thoại và đặt usage.request_id về NULL. Unique key trên request chỉ tồn tại đến lúc xóa. Tái sử dụng sổ độc lập của Authenticated Chat nếu đã có. Nếu chưa có, cấu trúc tối thiểu đề xuất như sau.

```sql
CREATE TABLE chat_submissions (
    actor_type VARCHAR(20) NOT NULL,
    actor_id UUID NOT NULL,
    client_message_id UUID NOT NULL,
    request_id UUID UNIQUE REFERENCES chat_ai_requests(id) ON DELETE SET NULL,
    fingerprint TEXT NOT NULL,
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('inline','background')),
    retain_until TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (actor_type, actor_id, client_message_id)
);

CREATE TABLE chat_execution_ledger (
    request_id UUID PRIMARY KEY,
    actor_type VARCHAR(20) NOT NULL,
    actor_id UUID NOT NULL,
    billing_period DATE NOT NULL,
    reserved_micro_usd BIGINT NOT NULL CHECK (reserved_micro_usd >= 0),
    actual_micro_usd BIGINT CHECK (actual_micro_usd >= 0),
    price_version VARCHAR(80) NOT NULL,
    state VARCHAR(20) NOT NULL CHECK (
        state IN ('reserved','charge_due','release_due','uncertain','settled','released')
    ),
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE chat_settlement_outbox (
    request_id UUID PRIMARY KEY REFERENCES chat_execution_ledger(request_id),
    available_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    lease_id UUID,
    lease_until TIMESTAMPTZ,
    last_error_code VARCHAR(64),
    CHECK ((lease_id IS NULL) = (lease_until IS NULL))
);

CREATE INDEX ix_chat_settlement_due
ON chat_settlement_outbox (available_at, request_id);
```

Ledger giữ ID logic độc lập để đối soát sau khi xóa hội thoại. Không lưu nội dung. Sổ chống trùng giữ dấu xóa đến hết cửa sổ retry. Không dọn dấu khi request vẫn active. Nếu sổ đã hết hạn nhưng request còn, tiếp tục kiểm tra index actor/client_message_id trên request. Thời hạn lưu định danh và chi phí cần chốt cùng chính sách xóa tài khoản.

### 7.5. Kiểm tra tính nhất quán

```sql
SELECT r.id, r.status, e.finished_at, e.lease_until
FROM chat_ai_requests r
JOIN chat_executions e ON e.request_id = r.id
WHERE (r.status IN ('pending','streaming')) <> (e.finished_at IS NULL)
   OR (r.status = 'streaming' AND e.provider_started_at IS NULL)
   OR (r.status = 'pending' AND e.provider_started_at IS NOT NULL);

SELECT e.request_id
FROM chat_executions e
LEFT JOIN chat_messages m ON m.request_id = e.request_id
GROUP BY e.request_id
HAVING count(*) FILTER (WHERE m.role = 'user') <> 1
    OR count(*) FILTER (WHERE m.role = 'assistant') <> 1;
```

Hai truy vấn kỳ vọng rỗng cho phiên bản mỗi lượt có đúng hai message. Khi hỗ trợ tool hoặc nhiều nhánh trả lời phải cập nhật ràng buộc này.

## 8. Nhận lượt một cách nguyên tử

### 8.1. Thứ tự xử lý

```mermaid
flowchart TD
    A["Xác thực actor và chuẩn hóa câu hỏi"] --> B{"Đã có khóa gửi?"}
    B -->|Có| C["Kiểm tra quyền và trả lại kết quả"]
    B -->|Chưa| D["Kiểm tra model, quota và sức chứa"]
    D --> E["Giữ hạn mức có requestId dự kiến"]
    E --> F["Khóa owner và hội thoại"]
    F --> G{"Còn quyền và không bận?"}
    G -->|Không| H["Rollback và hoàn đúng khoản giữ"]
    G -->|Có| I["Ghi lượt, tin, job, ledger và khóa gửi"]
    I --> J["Commit trước khi trả 202"]
```

1. Xác thực theo Unified Chat. Nếu có Bearer lỗi, không hạ xuống Guest. Kiểm tra owner với hội thoại đã tồn tại. Tạo fingerprint từ body chuẩn hóa gồm conversationId đầu vào kể cả null, content, target, model yêu cầu và mode. Không đưa token hay model tự chọn sau routing vào fingerprint.
2. Tìm khóa gửi theo actor. Nếu đã nhận, trả lại kết quả trước khi kiểm tra chỗ trống, hạn mức mới hoặc cờ đã tắt. Lỗi dữ liệu cũ thiếu fingerprint cần xử lý tương thích riêng, không tự chạy lại.
3. Áp dụng giới hạn tải và chính sách. Sinh requestId dự kiến cho lần giữ quota. Hai pod cùng xử lý một khóa có thể tạm giữ hai khoản khác nhau. Chỉ khoản thắng được gắn với ledger. Kiểm tra lại khóa khi nhận lỗi quota trong lúc tranh chấp.
4. Bắt đầu transaction. User tạo hội thoại mới lấy cùng chat_user_guards của Guest Claim để kiểm tra sức chứa. Guest khóa hàng guests trước, kiểm tra active và TTL. Khóa hội thoại cũ bằng ID và owner trước khi kiểm tra active. Tạo hội thoại mới trong transaction nếu cần.
5. Kiểm tra trùng lần hai, tăng last_sequence_no thêm hai, ghi request pending, câu User completed, assistant pending với chuỗi rỗng, execution revision 1, ledger reserved và submission. Đảm bảo thông tin actor và conversation giữa các bảng khớp nhau.
6. Commit rồi trả 202. Có thể báo worker thức dậy sau commit. Polling DB vẫn tìm được công việc nếu tín hiệu thất lạc. Không có lệnh gọi provider hoặc Redis đang chờ bên trong transaction.

### 8.2. Hai pod nhận cùng khóa và cùng tạo hội thoại

```mermaid
sequenceDiagram
    participant A as API A
    participant DB as PostgreSQL
    participant B as API B
    A->>DB: Ghi lượt R1 và khóa K
    B->>DB: Thử ghi R2 với K
    A->>DB: Commit R1
    DB-->>B: Trùng khóa hoặc thấy R1 sau khóa
    B->>DB: Rollback mọi dữ liệu tạm của R2
    B->>DB: Đọc R1 bằng actor và K
    B->>B: Hoàn khoản giữ riêng của R2
    DB-->>B: Cùng requestId R1
```

Nếu transaction thất bại với unique violation, rollback trước khi truy vấn lại. Phân biệt trùng khóa gửi với xung đột index một lượt hoạt động. Nếu mất kết nối trong COMMIT, không hoàn quota ngay. Đọc primary bằng khóa K và requestId, để tác vụ đối soát xử lý khi chưa kết luận được. Không dùng response timeout làm bằng chứng transaction đã rollback.

## 9. Worker nhận việc, gia hạn và ngăn ghi muộn

### 9.1. Lấy việc theo số slot còn trống

```mermaid
flowchart TD
    A["Worker còn slot"] --> B["Chọn việc đến hạn, bỏ qua dòng bị khóa"]
    B --> C{"Có việc?"}
    C -->|Không| D["Chờ tín hiệu hoặc polling có jitter"]
    D --> A
    C -->|Có| E["Tăng lease_epoch và commit lease"]
    E --> F["Kiểm tra trạng thái, quyền và deadline"]
    F --> G["Dựng context với scope riêng"]
    G --> H["Ghi mốc gọi provider dưới khóa"]
    H --> I["Mở luồng AI ngoài transaction"]
```

Đề xuất mỗi replica có giới hạn song song. Lấy tối đa số slot còn trống, không nhận một batch lớn rồi để lease hết trong bộ nhớ. Mỗi process có workerId riêng cho lần khởi động. Dùng thời gian DB cho lease. Không cần leader toàn cụm.

```sql
WITH picked AS (
    SELECT e.request_id
    FROM chat_executions e
    JOIN chat_ai_requests r ON r.id = e.request_id
    WHERE e.finished_at IS NULL
      AND e.provider_started_at IS NULL
      AND e.lease_until IS NULL
      AND e.available_at <= statement_timestamp()
      AND e.queue_deadline > statement_timestamp()
      AND e.attempts < @max_attempts
      AND r.status = 'pending'
      AND r.stop_requested_at IS NULL
    ORDER BY e.available_at, e.request_id
    LIMIT @free_slots
    FOR UPDATE OF e SKIP LOCKED
)
UPDATE chat_executions e
SET lease_owner = @worker_id,
    lease_epoch = e.lease_epoch + 1,
    lease_until = LEAST(clock_timestamp() + @lease_duration, e.queue_deadline),
    attempts = e.attempts + 1,
    revision = e.revision + 1
FROM picked
WHERE e.request_id = picked.request_id
RETURNING e.request_id, e.lease_epoch, e.lease_until, e.revision;
```

Transaction lấy việc chỉ khóa execution rồi kết thúc. Chưa được gọi AI tại bước này. Nếu stop vừa commit hoặc quyền thay đổi sau lúc SELECT, worker phải kiểm tra lại trước mốc thực thi. Thứ tự theo available_at giúp việc đến hạn sớm được xét trước, không bảo đảm FIFO tuyệt đối khi có SKIP LOCKED.

### 9.2. Gia hạn độc lập với tốc độ provider

```sql
UPDATE chat_executions e
SET lease_until = LEAST(
    clock_timestamp() + @lease_duration,
    COALESCE(e.run_deadline, e.queue_deadline)
)
WHERE e.request_id = @request_id
  AND e.lease_owner = @worker_id
  AND e.lease_epoch = @epoch
  AND e.lease_until > clock_timestamp()
  AND e.finished_at IS NULL
  AND COALESCE(e.run_deadline, e.queue_deadline) > clock_timestamp()
RETURNING e.lease_until;
```

Chạy heartbeat trên scope và kết nối ngắn riêng. Đọc stop_requested_at và trạng thái trong cùng chu kỳ. Không bật nhiều tác vụ trên cùng DbContext. Không tăng revision khi chỉ gia hạn. Nếu UPDATE trả 0 dòng, hủy upstream cục bộ, dừng phát và bỏ các ghi chưa chốt. Khi DB không truy cập được, dừng trước hạn cuối đã xác nhận với khoảng an toàn, không tự coi lease vẫn hợp lệ.

Ví dụ lease 45 giây, heartbeat 10 giây và quét recovery 5 giây. Worker lỗi ngay sau gia hạn có thể mất khoảng 50 giây mới được phát hiện trong điều kiện bình thường. Đây là số minh họa, chưa tính nghẽn DB hoặc thời gian chờ khóa.

### 9.3. Tại sao cần lease_epoch?

```mermaid
sequenceDiagram
    participant A as Worker A
    participant DB as PostgreSQL
    participant B as Worker B
    A->>DB: Nhận R1 với epoch 7
    A->>A: Bị treo trước khi gọi AI
    DB->>DB: Lease hết hạn, recovery trả về hàng đợi
    B->>DB: Nhận R1 với epoch 8
    A->>DB: Xin ghi mốc gọi AI với epoch 7
    DB-->>A: Không còn quyền ghi
    B->>DB: Ghi mốc gọi AI với epoch 8
    DB-->>B: Commit thành công
```

Không dùng riêng tên pod vì tên có thể được dùng lại. Mọi ghi từ worker phải kiểm tra requestId, owner của lease, epoch, hạn và trạng thái chưa kết thúc. Worker thất bại ở bước này không được chuyển sang gọi provider hoặc ghi lại bằng một kết nối không có điều kiện.

### 9.4. Thứ tự khóa và tránh deadlock

| Nghiệp vụ | Quy ước |
|---|---|
| Nhận lượt Guest | Guest → hội thoại → request → execution |
| Nhận lượt Personal mới | Guard User → hội thoại → request → execution |
| Stop, bắt đầu thực thi, finalizer, recovery | Guest nếu thao tác cần kiểm tra phiên → hội thoại → request → execution → message → ledger |
| Checkpoint | Request → execution → message, không lấy ngược khóa hội thoại |
| Nhận job hoặc heartbeat | Chỉ execution trong transaction ngắn, tuyệt đối không giữ rồi chờ request |
| Guest Claim | Guest → guard User → hội thoại theo ID, kiểm tra pending và streaming như tài liệu claim |

Recovery chọn danh sách ứng viên trước, không giữ khóa execution khi đi lấy hội thoại. Trong transaction từng lượt, khóa lại theo đúng thứ tự và đọc điều kiện sau khi khóa. Nếu hai worker phục hồi cùng chọn một ID thì chỉ một bên được cập nhật.

## 10. Dựng ngữ cảnh và gọi provider

### 10.1. Dữ liệu nào được cố định?

| Khi nhận câu hỏi | Khi bắt đầu gọi AI |
|---|---|
| Actor, owner đã xác minh, scope, model và target đã giải quyết | Kiểm tra lại quyền hiện hành và trạng thái Guest hoặc tài khoản |
| Prompt version, max output, giới hạn ngữ cảnh, price version | Nạp đúng phiên bản. Nếu đã bị cấm hoặc không còn, trả lỗi rõ ràng |
| User message ID và sequence | Đọc chính xác câu đã lưu, không lấy câu mới nhất theo thời gian |
| Kỳ quota và số dự trù | Kiểm tra reservation còn hợp lệ, từ chối nếu chưa thể xác minh |

Không lưu access token trong job. Worker dùng quyền dịch vụ giới hạn để đọc dữ liệu cần thiết theo actor và scope. Với User, JWT hết hạn sau khi nhận không tự hủy computation đã được ủy quyền. Quyền xem và stop ở request HTTP mới vẫn cần JWT hợp lệ. Khóa tài khoản hoặc thu hồi quyền chạy theo chính sách server là sự kiện riêng cần kiểm tra trước dispatch và khi thực thi nếu sản phẩm yêu cầu.

### 10.2. Context nhiều lượt

```mermaid
flowchart TD
    A["Đọc câu hiện tại theo requestId"] --> B["Giới hạn lịch sử trước user sequence"]
    B --> C["Ghép cặp theo request đã completed"]
    C --> D["Chọn các cặp gần nhất vừa token budget"]
    D --> E["Sắp xếp lại theo thời gian tăng dần"]
    E --> F["Ghép system prompt và câu hiện tại một lần"]
    F --> G{"Đủ chỗ cho output và định dạng?"}
    G -->|Có| H["Gọi model đã được chọn"]
    G -->|Không| I["Bỏ cặp cũ hoặc báo quá giới hạn"]
```

Ví dụ cửa sổ 8.192 token, dành 2.048 cho output, 600 cho hướng dẫn, 256 cho định dạng và 800 cho câu hiện tại. Lịch sử còn 4.488 token. Nếu ba cặp gần nhất cần 1.600, 2.000 và 1.200 thì lấy hai cặp mới nhất rồi sắp xếp đúng thứ tự. Không chọn riêng assistant thiếu câu hỏi. Không đưa bản nháp interrupted vào ngữ cảnh mặc định của chế độ nền. Giữ hành vi cũ cho Guest inline tới khi kiểm thử thay đổi.

```sql
SELECT m.request_id, m.role, m.content, m.token_count, m.sequence_no
FROM chat_messages m
JOIN chat_ai_requests r
  ON r.id = m.request_id AND r.conversation_id = m.conversation_id
JOIN chat_conversations c ON c.id = m.conversation_id
WHERE c.id = @conversation_id
  AND c.user_id = @uid AND c.guest_id IS NULL
  AND m.sequence_no < @current_user_sequence
  AND r.id <> @request_id
  AND r.status = 'completed' AND m.status = 'completed'
ORDER BY m.sequence_no DESC
LIMIT @page_size;
```

Duyệt lùi có phân trang theo sequence, giữ cặp dở ở biên trang để ghép với trang kế. Mẫu trên cho Personal. Guest dùng predicate riêng theo Guest đang active và chưa hết hạn. Lịch sử được claim đọc theo owner hiện hành, không lọc tất cả tin theo actor lịch sử.

### 10.3. Mốc có thể đã gọi AI

1. Worker lấy đủ context, kiểm tra deadline, policy, quyền owner và quota. Chưa chạm provider.
2. Trong transaction ngắn, khóa theo mục 9.4. Đọc lại pending, stop, lease và epoch. Nếu đã dừng, chốt cancelled. Nếu hợp lệ, đặt provider_started_at theo giờ DB, run_deadline, request và assistant thành streaming, tăng revision. Giới hạn run_deadline theo TTL Guest nếu có.
3. Chỉ sau khi commit mốc thành công mới bắt đầu gọi AI. Nếu chưa biết commit thành công hay chưa, không gọi mù. Kiểm tra lại quyền hoặc để recovery xử lý.
4. Mở GetStreamingResponseAsync ngoài transaction. Dùng cancellation token kết hợp stop nghiệp vụ, deadline, mất lease và dừng cưỡng bức của worker. Không gắn token HTTP của người xem. Tắt retry ngầm trên đường sinh AI nếu provider không bảo đảm chống thực thi trùng.
5. Nếu provider có mã lượt, lưu tham chiếu an toàn để tra cứu khi cần. Không mặc định mọi provider hỗ trợ truy vấn trạng thái, nối tiếp hay idempotency.

Ví dụ điều kiện ghi mốc trong cùng transaction đã khóa hội thoại và xác minh lại owner. @run_deadline được tính từ giờ DB, timeout của model và hạn Guest nếu có. Kiểm tra lần cuối thời gian còn đủ cho thực thi. Tại bước chuyển từ chờ sang chạy, đặt lại lease theo run_deadline để không bị ngắt bởi queue_deadline cũ.

```sql
SELECT id FROM chat_ai_requests
WHERE id = @rid AND status = 'pending' AND stop_requested_at IS NULL
FOR UPDATE;

UPDATE chat_executions
SET provider_started_at = clock_timestamp(),
    run_deadline = @run_deadline,
    lease_until = LEAST(clock_timestamp() + @lease_duration, @run_deadline),
    revision = revision + 1
WHERE request_id = @rid AND lease_owner = @worker
  AND lease_epoch = @epoch AND lease_until > clock_timestamp()
  AND queue_deadline > clock_timestamp()
  AND @run_deadline > clock_timestamp()
  AND provider_started_at IS NULL AND finished_at IS NULL
RETURNING revision;

UPDATE chat_ai_requests SET status = 'streaming'
WHERE id = @rid AND status = 'pending' AND stop_requested_at IS NULL
RETURNING id;

UPDATE chat_messages SET status = 'streaming', updated_at = clock_timestamp()
WHERE request_id = @rid AND role = 'assistant' AND status = 'pending'
RETURNING id;
```

Bắt buộc mỗi câu trả đúng một hàng. Rollback ngay nếu không khớp. Chỉ chính nhánh vừa chuyển trạng thái thành công được phép mở luồng provider. Nếu mất ACK ở transaction này và không có bằng chứng chắc chắn, để recovery chốt theo trạng thái thực tế. Không dùng riêng việc đọc thấy streaming làm quyền gọi AI.

provider_started_at là mốc **có thể** đã phát lệnh. Nếu worker chết ngay sau commit mốc nhưng trước khi phát HTTP, hệ thống có thể báo interrupted dù AI thực tế chưa chạy. Đây là đánh đổi có chủ đích để tránh tự động gọi trùng trong khoảng không thể quan sát.

## 11. Checkpoint, trạng thái cuối và độ bền nội dung

### 11.1. Chọn đơn vị đồng bộ

```mermaid
flowchart TD
    A["Provider trả nhiều đoạn nhỏ"] --> B["Buffer giới hạn trong worker"]
    B --> C{"Đủ thời gian, kích thước hoặc kết thúc?"}
    C -->|Chưa| B
    C -->|Đủ| D["Ghi toàn văn và tăng revision"]
    D --> E{"Commit thành công?"}
    E -->|Có| F["Gửi tín hiệu revision"]
    E -->|Không| G["Thử lại ghi có giới hạn nếu còn lease"]
    F --> H["API đọc snapshot theo quyền"]
```

Phiên bản đầu chọn snapshot toàn văn để khôi phục đơn giản. Worker gom token và lưu khi đạt ngưỡng thời gian hoặc kích thước, điều kiện nào đến trước. Ví dụ lần đầu ghi sớm khi có nội dung, sau đó khoảng 500 ms hoặc 2 KiB thay đổi. Điều chỉnh sau đo tải. Không ghi khi buffer không đổi. Giới hạn kích thước đầu ra và chỉ có một writer tuần tự cho mỗi lượt. Không tạo danh sách tác vụ ghi vô hạn.

| Trường | Ý nghĩa |
|---|---|
| sequence_no | Thứ tự tin trong hội thoại. Không đổi khi assistant đang dài thêm |
| revision | Phiên bản công khai tăng theo request mỗi lần phase, nội dung hoặc trạng thái thay đổi |
| lease_epoch | Thế hệ quyền ghi nội bộ. Không phải cursor cho UI |
| checkpoint_at | Thời gian nội dung được lưu bền vững gần nhất |
| first_output_at | Mốc đoạn đầu được ghi bền vững. Đo riêng thời gian provider phát token đầu |

### 11.2. Transaction checkpoint

```sql
BEGIN;

SELECT id FROM chat_ai_requests
WHERE id = @rid AND status = 'streaming' AND stop_requested_at IS NULL
FOR UPDATE;

UPDATE chat_executions
SET revision = revision + 1,
    checkpoint_at = clock_timestamp(),
    first_output_at = COALESCE(first_output_at, clock_timestamp())
WHERE request_id = @rid AND lease_owner = @worker
  AND lease_epoch = @epoch AND lease_until > clock_timestamp()
  AND run_deadline > clock_timestamp()
  AND revision = @expected_revision AND finished_at IS NULL
RETURNING revision, checkpoint_at;

UPDATE chat_messages
SET content = @snapshot, updated_at = @checkpoint_at
WHERE id = @assistant_id AND request_id = @rid
  AND role = 'assistant' AND status = 'streaming'
RETURNING id;

COMMIT;
```

Repository phải kiểm tra từng câu trả đúng một hàng trước khi đi tiếp và bind @checkpoint_at từ RETURNING. Nếu bất kỳ bước nào trả 0 hàng thì rollback. Không chạy cả khối vô điều kiện. Mất ACK khi ghi checkpoint cần đọc lại revision và nội dung, tránh ghi đè phiên bản mới hơn. Tín hiệu Redis chỉ gửi sau commit. Nếu worker chết trước checkpoint kế tiếp, có thể mất token chỉ tồn tại trong RAM.

### 11.3. Chốt kết quả

```mermaid
sequenceDiagram
    participant W as Worker
    participant DB as PostgreSQL
    participant R as Redis
    participant A as API đọc
    W->>DB: Khóa hội thoại, request và execution
    W->>DB: Kiểm tra lease, epoch và ý định dừng
    W->>DB: Ghi message cuối, request, usage và ledger
    W->>DB: Đóng execution, tăng revision và ghi outbox
    DB-->>W: Commit thành công
    W->>R: Báo revision cuối
    A->>DB: Đọc trạng thái và nội dung đã commit
    DB-->>A: Snapshot terminal
```

Trong cùng transaction, ghi toàn bộ phần còn lại, token count, completed_at, updated_at của hội thoại và quyết định quota. Đặt finished_at, xóa lease_owner và lease_until. Nếu có stop đã commit trước, finalizer ghi cancelled thay vì completed. Ghi usage khi có số đo hoặc ước tính hợp lệ. Không ghi số 0 giả cho provider chưa xác định phí. Nếu kết quả không rõ, ledger vào uncertain.

Khi DB gặp lỗi sau khi AI đã kết thúc, thử lại **thao tác lưu** với cùng requestId và epoch trong giới hạn lease. Không chạy lại AI. Nếu vẫn thất bại, không phát completed, không giải phóng quota như chưa từng gọi. Recovery đọc bản đã commit, nếu không có kết quả cuối thì chuyển interrupted và đối soát.

## 12. SSE theo revision và đồng bộ khi nối lại

### 12.1. Giao thức mới

```http
GET /api/chat/requests/2d63bf2a-c0cd-4917-ac9e-8b75f287927b/events HTTP/1.1
Authorization: Bearer <access-token>
Accept: text/event-stream
Last-Event-ID: 3
```

Trả 200 text/event-stream với no-store. Dùng fetch đọc stream để gắn Bearer, cookie và Last-Event-ID khi cần. Không đặt token trong URL. Cursor là revision thập phân của đúng request. Nếu không có cursor, gửi snapshot hiện tại. Cursor sai định dạng trả 400. Cursor lớn hơn revision DB trả 409 CHAT_CURSOR_AHEAD và yêu cầu đọc lại GET trạng thái từ primary.

```text
id: 4
event: snapshot
data: {"requestId":"2d63bf2a-c0cd-4917-ac9e-8b75f287927b","revision":4,"status":"streaming","content":"Trước tiên, hãy chuẩn bị manifest cho Deployment."}

: heartbeat

id: 6
event: completed
data: {"requestId":"2d63bf2a-c0cd-4917-ac9e-8b75f287927b","revision":6,"status":"completed","content":"Trước tiên, hãy chuẩn bị manifest cho Deployment. Tiếp theo, tạo Service để định tuyến lưu lượng."}

```

Snapshot 6 có thể đến ngay sau 4. Reader thay toàn văn, không cần tải offset 5. Đây là đồng bộ trạng thái mới nhất, không phải kho lưu từng token. Giữ nguyên started, delta, completed, error của POST inline. Không đưa snapshot vào hàm cũ vốn nối delta.

| Event nền | Hành vi |
|---|---|
| snapshot | Thay nội dung và trạng thái khi revision mới hơn |
| completed | Trả toàn văn cuối kèm status completed, cancelled hoặc interrupted. Đóng luồng |
| error | Nếu request failed, gửi status failed, mã lỗi an toàn, revision và phần lưu được. Nếu chỉ lỗi kết nối, không tự gán failed cho request |
| Dòng comment heartbeat | Giữ kết nối, không đổi revision hay trạng thái |

### 12.2. Tránh mất cập nhật giữa lúc đọc và đăng ký

```mermaid
sequenceDiagram
    participant UI as Angular
    participant API as API mới
    participant R as Redis
    participant DB as PostgreSQL
    UI->>API: GET events từ revision 4
    API->>DB: Xác minh owner và trạng thái
    API->>R: Đăng ký tín hiệu cho request
    API->>DB: Đọc lại snapshot sau đăng ký
    DB-->>API: Revision 6
    API-->>UI: Thay toàn văn bằng snapshot 6
    loop Khi còn active
        R-->>API: Tín hiệu có thay đổi hoặc hết chu kỳ chờ
        API->>DB: Đọc lại theo quyền và revision
        API-->>UI: Chỉ gửi bản mới
    end
```

Đăng ký trước lần đọc đồng bộ thứ hai để đóng khoảng trống. Khi Pub/Sub bị mất hoặc worker chết ngay sau commit, API định kỳ kiểm tra DB kể cả không có tín hiệu. Trước mỗi lần trả dữ liệu, kiểm tra owner và hạn thông tin xác thực. Nếu terminal ngay khi mở, trả snapshot cuối và đóng kể cả cursor đã bằng revision cuối. UI bỏ qua bản trùng nhưng vẫn kết thúc reader.

Một kết nối chậm chỉ giữ một thông báo mới nhất đang chờ, không chặn worker hay reader khác. Gộp tín hiệu trùng theo request trong cùng pod. Nếu writer HTTP không flush được trong timeout, đóng kết nối để client mở lại từ revision đã áp dụng. Redis chỉ mang requestId và revision, không có prompt hoặc nội dung.

## 13. Refresh, mất mạng và đọc ở máy thứ hai

```mermaid
flowchart TD
    A["Mở lại hội thoại"] --> B["Xác minh session và owner"]
    B --> C["Đọc trang tin cuối và metadata"]
    C --> D{"Còn activeRequestId?"}
    D -->|Không| E["Hiển thị kết quả đã lưu"]
    D -->|Có| F["GET snapshot mới nhất"]
    F --> G{"Đã terminal?"}
    G -->|Có| E
    G -->|Chưa| H["Mở SSE từ revision vừa đọc"]
    H --> I{"Mất kết nối trước terminal?"}
    I -->|Có| J["Backoff, kiểm tra epoch và GET lại"]
    J --> F
    I -->|Không| E
```

- Giữ một reader cho mỗi request đang xem trên một tab. Khi tab ẩn lâu, có thể đóng reader và đọc lại lúc hiển thị. Việc đó không gọi stop.
- Ví dụ reconnect sau 1, 2, 4, 8 giây có jitter, giới hạn số lần liên tiếp. Khi SSE không ổn định, chuyển sang GET có khoảng nghỉ. Dừng khi terminal, mất quyền hoặc người dùng rời hội thoại.
- HTTP 401 yêu cầu đăng nhập lại. Chỉ nối tiếp nếu cùng actor được xác minh. Không tự gắn cookie Guest thay token thất bại. 404 xóa bản hiển thị không còn quyền.
- Không đọc riêng afterSequence=12 khi tin 12 đang được cập nhật. Lấy snapshot theo requestId hoặc tải lại cả trang cuối. Nếu responses về đảo thứ tự, dùng revision của cùng request và auth epoch.
- Khi mất mạng trước 202 và vẫn giữ khóa cùng body, retry POST đúng ý định. Nếu tab đã mất khóa hoặc nội dung gốc sau reload, tải lại lịch sử trước, hiển thị trạng thái chưa xác định và để người dùng xác nhận trước khi tạo lượt mới.

## 14. Stop Generation giữa nhiều pod

### 14.1. Hành vi theo thời điểm

| Thời điểm nhận stop | Kết quả |
|---|---|
| pending, chưa có worker | API chốt cancelled ngay dưới khóa, giải phóng quota qua outbox |
| pending, worker đang dựng prompt | Chốt cancelled, tăng revision, xóa lease. Worker không qua được bước ghi mốc gọi AI |
| streaming, worker còn lease | Ghi stop_requested_at bền vững, tăng revision một lần, trả 202 stopping |
| streaming, mất lease | Ghi ý định, đánh thức recovery. Không mặc định provider đã ngừng |
| Đã terminal | 200 trạng thái đã ghi. Không thay đổi kết quả hoặc quota |
| Sai owner | 404 như ID không tồn tại. Không gửi tín hiệu |
| Redis lỗi sau khi ghi DB | Vẫn nhận stop. Heartbeat của worker phát hiện cờ DB |
| DB không xác nhận ghi | Trả lỗi hoặc báo chưa xác minh được, UI đọc lại trạng thái |

Ví dụ phản hồi khi đã tiếp nhận nhưng chưa chốt.

```json
{
  "requestId": "2d63bf2a-c0cd-4917-ac9e-8b75f287927b",
  "status": "streaming",
  "phase": "stopping",
  "stopRequested": true,
  "revision": 5
}
```

### 14.2. Cuộc đua giữa Stop và Completed

```mermaid
sequenceDiagram
    participant B as Máy B
    participant API as API nhận Stop
    participant DB as PostgreSQL
    participant W as Worker đang chạy
    B->>API: POST stop
    API->>DB: Kiểm tra quyền và khóa lượt
    alt Stop commit trước
        API->>DB: Ghi stop_requested_at
        API-->>B: 202 stopping
        W->>DB: Thấy yêu cầu dừng
        W->>W: Hủy upstream
        W->>DB: Commit cancelled và phần đã sinh
    else Finalizer commit trước
        DB-->>API: Đã completed
        API-->>B: 200 completed
    end
```

Không hủy chỉ vì số subscriber về 0. Không chờ token tiếp theo mới kiểm tra stop. Dùng Redis làm tín hiệu nhanh và đọc cờ DB trong vòng kiểm tra độc lập. Stop lặp khi đã stopping không đặt lại thời điểm dừng. Nếu provider không xác nhận hủy, trạng thái cancelled mô tả quyết định của Flex dừng nhận dữ liệu. Phần phí chưa biết phải đối soát.

## 15. Phục hồi, giới hạn thử lại và chống chạy trùng

### 15.1. Quyết định của recovery worker

```mermaid
flowchart TD
    A["Tìm việc chưa kết thúc và quá hạn"] --> B["Khóa lại, đọc trạng thái và thời gian DB"]
    B --> C{"Đã chốt hoặc lease đã được gia hạn hợp lệ?"}
    C -->|Có| D["Bỏ qua"]
    C -->|Không| E{"Đã có yêu cầu dừng?"}
    E -->|Có| F["Chốt cancelled và đối soát chi phí"]
    E -->|Không| G{"Đã ghi mốc gọi AI?"}
    G -->|Có| H["Giữ checkpoint, chốt interrupted hoặc timeout"]
    G -->|Chưa| I{"Còn thời gian và số lần thử?"}
    I -->|Có| J["Xóa lease và hẹn nhận lại"]
    I -->|Không| K["Chốt failed và giải phóng khoản giữ"]
```

Quét cả việc pending chưa có người giữ quá queue_deadline, lease hết hạn, những lượt đã hết attempts và deadline thực thi đã tới. Không bỏ sót job không bao giờ được lấy. Với lượt quá deadline nhưng lease chưa được dọn, không gia hạn qua deadline. Với request còn quyền, recovery không ghi thay worker đang sống.

```sql
SELECT e.request_id, r.conversation_id
FROM chat_executions e
JOIN chat_ai_requests r ON r.id = e.request_id
WHERE e.finished_at IS NULL
  AND r.status IN ('pending','streaming')
  AND (
       e.lease_until <= statement_timestamp()
    OR (e.provider_started_at IS NULL AND e.queue_deadline <= statement_timestamp())
    OR (e.provider_started_at IS NOT NULL AND e.run_deadline <= statement_timestamp())
    OR (e.lease_until IS NULL AND e.attempts >= @max_attempts)
    OR (e.lease_until IS NULL AND r.stop_requested_at IS NOT NULL)
  )
ORDER BY COALESCE(e.lease_until, e.queue_deadline), e.request_id
LIMIT @scan_size;
```

Đây là danh sách ứng viên, không cấp quyền ghi. Sau khi khóa và kiểm tra lại, với pending có thể thử lại, xóa lease_owner và lease_until, tăng revision, đặt available_at theo backoff. Chỉ cho nhận lại nếu lần tiếp theo còn trước queue_deadline. Epoch tăng khi cấp lease tiếp theo. Không reset attempts khi đổi pod.

### 15.2. Ma trận sự cố

| Sự cố | Điều biết chắc | Cách xử lý |
|---|---|---|
| API chết trước khi giữ quota | Chưa nhận lượt | Retry cùng khóa |
| API chết sau khi giữ Redis và trước commit | Có thể có khoản giữ mồ côi | Tra DB theo request dự kiến và khóa gửi, dọn có điều kiện |
| Commit nhận lượt xong, API chưa trả 202 | Đã có công việc | Worker vẫn chạy, retry trả lại R1 |
| Tín hiệu đánh thức bị mất | Job vẫn ở DB | Polling nhận lại |
| Worker chết trước khi ghi mốc provider | Chưa được phép gọi AI | Nhận lại khi lease hết nếu còn ngân sách thử |
| Worker chết ngay sau mốc provider | Có thể đã gọi, có thể chưa | Mặc định interrupted và đối soát, không tự phát lệnh mới |
| Provider trả lỗi xác định trước nội dung | Có lỗi thực thi | Chốt failed với mã an toàn, xác minh chi phí |
| Provider trả một phần rồi rớt mạng | Không có kết quả cuối xác nhận | Giữ checkpoint, đánh dấu interrupted nếu không xác định được kết quả |
| Quá timeout thực thi đã biết | Vượt giới hạn | Hủy upstream, chốt failed với AI_TIMEOUT, đối soát phí |
| DB lỗi khi đang sinh | Có thể không lưu được phần mới | Dừng khi không thể bảo đảm lease hoặc vượt giới hạn buffer |
| Mất ACK ở commit cuối | Có thể đã completed | Đọc lại DB, không chạy lại AI và không ghi đè terminal |
| Worker chết sau commit trước khi publish | Kết quả và outbox vẫn có | Reader tải DB, dispatcher tiếp tục quyết toán |
| Hai worker recovery xử lý cùng request | Chỉ một bên có thể chốt | Khóa lại, trạng thái cuối và unique ledger phân xử |
| Redis mất toàn bộ dữ liệu | Mất tín hiệu và bộ đếm | Dùng DB cho đọc, đóng nhận mới khi không chắc quota, phục hồi sổ |

### 15.3. Chính sách thử lại

Ví dụ tối đa ba lần nhận việc trước dispatch, backoff 1 rồi 3 giây có jitter. Chỉ thử lại lỗi tạm thời như truy vấn cấu hình bị timeout. Sai quyền, body, model bị cấm hoặc hết hạn là lỗi dứt điểm. Không tính reconnect của SSE vào attempts.

Sau mốc gọi AI, không tự chuyển sang provider dự phòng vì HTTP timeout. Nếu sau này adapter provider hỗ trợ tra cứu theo mã thực thi và chống trùng có hợp đồng rõ ràng, bổ sung chiến lược riêng kèm test. Giai đoạn này bảo đảm chỉ một kết quả thắng trong DB, không cam kết nhà cung cấp bên ngoài thực thi chính xác một lần.

## 16. Quota và chi phí trong thời gian chờ

### 16.1. Vòng đời khoản giữ

```mermaid
stateDiagram-v2
    [*] --> reserved: Ghi ledger khi nhận lượt
    reserved --> release_due: Xác nhận chưa gọi provider
    reserved --> charge_due: Có usage hợp lệ
    reserved --> uncertain: Chưa biết chi phí
    uncertain --> charge_due: Đã đối soát chi phí
    uncertain --> release_due: Xác minh không phát sinh phí
    charge_due --> settled: Quyết toán thành công
    release_due --> released: Hoàn khoản giữ
    settled --> [*]
    released --> [*]
```

Giới hạn số lượt nhận, số tác vụ hoạt động, tốc độ gửi và ngân sách là các điều kiện riêng. Không giữ lock Redis có TTL ngắn chỉ đủ cho thời gian sinh rồi mặc định nó còn hiệu lực sau thời gian xếp hàng. Hạn reservation phải bao phủ chờ, thực thi và khoảng khôi phục. Ledger có vai trò đối soát khi Redis hết TTL.

### 16.2. Khoảng trống giữa Redis và PostgreSQL

Hai hệ thống không cùng transaction. Nếu Redis có reservation trước commit và API chết, cần đường phát hiện mồ côi. Đề xuất mỗi reservation có requestId riêng, actor, kỳ, số dự trù, hạn hoàn tất tiếp nhận và metadata đủ để đối chiếu. Duy trì chỉ mục các reservation đến hạn thay vì quét mọi key.

1. Mỗi API lấy khóa giao dịch PostgreSQL theo requestId dự kiến khi bắt đầu ghi lượt. Trước INSERT phải kiểm tra chưa qua hạn tiếp nhận đã cấp. Áp dụng timeout DB ngắn hơn cửa sổ tiếp nhận.
2. Khi quá hạn tiếp nhận, reconciler lấy cùng khóa, kiểm tra primary. Nếu đã có ledger thì xử lý theo ledger. Nếu không có, không còn transaction ghi cũ và lượt mới không được bắt đầu với hạn đã qua, có thể hoàn khoản giữ mồ côi.
3. Dùng khóa giao dịch nhất quán, ví dụ advisory transaction lock theo ánh xạ xác định từ UUID. Mọi đường ghi và đối soát phải cùng cách ánh xạ. Không gọi Redis giữa lúc giữ khóa DB. Hoàn Redis theo ID chính xác sau khi rời transaction.
4. Nếu mất Redis, dừng nhận mới, chờ các admission đang bay kết thúc hoặc hết hạn, rồi dựng lại từng kỳ từ ledger. Tránh để request đang phục hồi cập nhật hai lần. Kiểm tra số dư và reservation trước khi mở lại.

Không áp dụng cơ chế này lên Lua Guest cũ khi chưa bổ sung idempotency cho Reserve và Settle. Đối với ngân sách cứng phải chặn tuyệt đối khi Redis failover, cần đưa quyết định giữ ngân sách vào transaction bền vững hoặc bảo đảm đóng nhận mới cho tới lúc đối soát. Bộ đếm cache đơn thuần chưa đáp ứng điều kiện đó.

### 16.3. Quyết toán sau commit

```mermaid
sequenceDiagram
    participant W as Worker
    participant DB as PostgreSQL
    participant S as Dispatcher
    participant R as Redis
    W->>DB: Chốt lượt, usage, ledger và outbox
    S->>DB: Lấy việc bằng lease
    S->>R: Settle theo requestId và kỳ gốc
    alt Đã áp dụng hoặc xử lý trước đó
        R-->>S: Số dư đã chốt
        S->>DB: Đánh dấu ledger và xóa việc theo lease
    else Không xác minh được
        S->>DB: Đặt lịch thử lại hoặc đánh dấu uncertain
    end
```

Dispatcher chọn việc đến hạn theo lô bằng FOR UPDATE SKIP LOCKED, cấp lease_id và lease_until, commit trước khi gọi Redis. Chỉ UPDATE hoặc DELETE bằng đúng lease_id. Thao tác Redis phải kiểm tra trạng thái reservation và áp dụng thay đổi một lần trong cùng thao tác nguyên tử. Nếu dispatcher chết sau Redis và trước khi xác nhận DB, lần gọi sau trả kết quả cũ. Không suy luận một key biến mất là đã hoàn tiền.

Với uncertain, giải phóng slot thực thi khi đã chốt terminal nhưng giữ phần ngân sách chưa rõ để đối soát. Không phát lệnh mới cho provider nhằm đi tìm số tiền. Theo dõi backlog và xử lý các khoản vượt thời gian cho phép.

### 16.4. Ví dụ tính chi phí

Giá giả định 1 USD mỗi triệu token vào và 4 USD mỗi triệu token ra. Dự trù 3.000 token vào và tối đa 2.000 token ra, giữ 11.000 micro-USD. Nếu sinh 750 token ra, tổng thực tế 6.000 micro-USD, giải phóng 5.000 micro-USD. Giá thực theo price_version đã lưu và usage đáng tin cậy của provider. Nếu ước tính, ghi rõ nguồn đo trong schema kế toán khi triển khai.

- Đã xếp hàng rồi hủy trước dispatch thì hoàn dự trù và lượt theo policy. Không hoàn bộ đếm chống spam.
- Đã gọi provider rồi người dùng dừng thì ghi phần đã tính phí, không mặc định hoàn toàn bộ.
- Qua nửa đêm vẫn chốt theo billing_period của lượt ban đầu. Retry POST cùng ý định và mọi GET không trừ thêm.
- Xóa hội thoại sau completion không xóa ledger hoặc outbox chưa xử lý. Chính sách lưu kế toán phải tách khỏi nội dung chat.

## 17. Tương tác với User, Guest, Claim và cleanup

### 17.1. Ma trận danh tính

| Sự kiện | Worker | API và UI |
|---|---|---|
| User đóng tab hoặc logout thông thường | Tiếp tục lượt Personal đã nhận trong giới hạn | Xóa dữ liệu hiển thị và đóng reader. Khi quay lại cần xác minh tài khoản |
| JWT hết hạn khi SSE đang mở | Không gắn lifetime job vào JWT cũ | Đóng reader ở hạn token. Yêu cầu xác thực lại trước khi đọc |
| Account bị khóa hoặc mất quyền target | Không dispatch mới. Với job đã chạy, yêu cầu stop theo tín hiệu chính sách | Từ chối đọc và thao tác khi chính sách đã có hiệu lực |
| Guest đóng tab, cookie chưa hết hạn | Chỉ tiếp tục nếu cờ Guest nền bật | Cùng trình duyệt có thể đọc lại bằng cookie hợp lệ |
| Guest bị revoke hoặc quá hạn | Chặn dispatch, hủy lượt đang chạy, chốt phần đã sinh theo policy | Không cấp quyền xem từ cache cũ |
| Guest đăng nhập khi AI còn chạy | Không tự thay actor của request | Claim trả busy. Chờ terminal, sau đó preview mới |
| Xóa hội thoại đang chạy | Không xóa job ngầm | 409 CONVERSATION_BUSY, cho dừng rồi xóa sau khi chốt |

Kiểm tra JWT cục bộ không tự phát hiện mọi sự kiện khóa tài khoản. Nếu Auth chưa có nguồn trạng thái đáng tin cậy để worker xác minh quyền bị thu hồi, phải chốt độ trễ được chấp nhận hoặc bổ sung tích hợp trước khi mở cho phạm vi yêu cầu thu hồi tức thời.

### 17.2. Claim khi job còn nằm trong hàng đợi

```mermaid
sequenceDiagram
    participant G as Guest
    participant DB as PostgreSQL
    participant U as User
    participant W as Worker
    G->>DB: Ghi request pending dưới khóa Guest
    U->>DB: Kiểm tra claim dưới cùng khóa
    DB-->>U: Có pending, trả busy
    W->>DB: Xác minh Guest và nhận quyền thực thi
    W->>DB: Chốt completed và usage theo Guest
    U->>DB: Preview mới và xác nhận lại
    DB-->>U: Chuyển owner, giữ actor ban đầu
```

Nếu claim thắng trước khi submit Guest khóa nguồn, submit phải rollback và hoàn khoản giữ. Khi request đã terminal nhưng outbox còn chờ, claim có thể tiếp tục vì ledger lưu actor ban đầu. Không đổi actor_id, không chuyển quota cũ, không tự gửi lại câu cuối dưới User. Cho phép User đọc nội dung terminal đã nhận theo owner hiện tại. Guest cũ không thể dùng đường GET events, replay hoặc status để tiếp tục xem.

### 17.3. Cleanup

Trước khi mở Guest chạy nền, đặt queue_deadline và run_deadline không vượt hạn nguồn. Nếu TTL còn quá ít để có trải nghiệm hợp lệ, từ chối trước commit. Cleanup khóa Guest rồi hội thoại, kiểm tra lại pending và streaming ở DB. Nếu còn tác vụ, yêu cầu hủy hoặc recovery và bỏ qua lượt dọn này. Chỉ xóa sau khi terminal. Không xóa dây chuyền execution đang chạy hoặc làm mất ledger trước khi đối soát.

## 18. Angular, UX và đồng bộ nhiều tab

### 18.1. Máy trạng thái phía client

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Submitting: Nhấn gửi
    Submitting --> Resolving: Mất phản hồi trước 202
    Resolving --> Submitting: Thử lại cùng khóa
    Submitting --> Watching: Nhận requestId
    Watching --> Detached: Rời hội thoại
    Detached --> Syncing: Quay lại
    Watching --> Syncing: SSE đứt
    Watching --> Stopping: Bấm dừng
    Stopping --> Syncing: Kiểm tra kết quả
    Syncing --> Watching: Còn active
    Syncing --> Done: Đã kết thúc
    Watching --> Done: Nhận terminal
    Done --> Idle: Sẵn sàng gửi tiếp
```

Khi đổi tài khoản ở mọi trạng thái, tăng auth epoch, xóa store cũ và abort tất cả reader. Không làm mới reader của A bằng danh tính B. Không hiển thị “Đã hủy” khi chỉ gặp lỗi kết nối.

| Trạng thái | Gợi ý hiển thị | Thao tác |
|---|---|---|
| Submitting | Đang gửi câu hỏi | Tạm khóa nút gửi |
| Resolving | Chưa xác nhận được câu hỏi đã gửi | Kiểm tra cùng khóa, xem lịch sử |
| Queued | Đã nhận, đang chờ xử lý | Dừng hoặc chuyển sang hội thoại khác |
| Generating | Đang trả lời | Dừng và xem phần đã lưu |
| Reconnecting | Đang kết nối lại để xem câu trả lời | Không gửi lại nội dung |
| Stopping | Đã yêu cầu dừng | Chờ xác nhận cuối |
| Interrupted | Quá trình trả lời bị gián đoạn | Giữ phần đã lưu, cho tạo lượt mới có xác nhận |
| Failed | Hiển thị lý do an toàn | Hướng dẫn sửa hoặc tạo yêu cầu mới theo loại lỗi |

Không hiển thị số thứ tự hàng đợi hoặc ETA nếu chưa có dữ liệu đo đáng tin cậy. Khi một hội thoại đang chạy, có thể mở hội thoại khác trong hạn mức. Sidebar dùng activeRequestId để đánh dấu hội thoại đang có phản hồi.

### 18.2. Phân tách frontend

| Thành phần đề xuất | Trách nhiệm |
|---|---|
| ChatSessionStore | Actor, quyền, epoch, lựa chọn mode cho lượt mới |
| ChatSubmissionService | ClientMessageId, body gốc, nhận 202 và tra cứu khi chưa chắc kết quả |
| ChatExecutionReader | GET snapshot, SSE fetch, Last-Event-ID, AbortController và polling dự phòng |
| ChatExecutionStore | Map theo actor, conversationId và requestId với revision gần nhất |
| ChatFacade | Điều phối gửi, chọn hội thoại, stop, logout và kết nối lại |
| GuestChatApiService | Giữ giao thức inline cho phiên bản cũ trong giai đoạn chuyển đổi |

Ví dụ reducer rút gọn. Chuẩn hóa cả snapshot và event terminal về cùng cấu trúc trước khi gọi.

```typescript
type Status = 'pending' | 'streaming' | 'completed' |
  'cancelled' | 'interrupted' | 'failed'

interface View {
  epoch: number
  requestId: string
  revision: number
  status: Status
  content: string
}

function applySnapshot(current: View, next: View): View {
  if (current.epoch !== next.epoch) return current
  if (current.requestId !== next.requestId) return current
  if (next.revision <= current.revision) return current
  if (current.status !== 'pending' && current.status !== 'streaming') {
    return current
  }
  return { ...current, ...next }
}
```

Khởi tạo revision 0 khi vừa có ID nhưng chưa nhận toàn văn. Epoch lấy từ phiên tại thời điểm mở reader. Không cho payload mạng tự khai epoch. Callback cuối của reader cũ không được xóa reader mới. Dùng decoder UTF-8 theo stream, hỗ trợ CRLF, comment, nhiều frame trong một chunk và một frame bị chia nhỏ. Frame hỏng phải dẫn đến đọc lại snapshot.

### 18.3. Quy ước retry, dừng và tạo lại

- “Xem lại” gọi GET. “Kết nối lại” mở reader. Cả hai giữ requestId.
- “Thử gửi lại” do lỗi mạng trước xác nhận giữ cùng clientMessageId và body, kể cả conversationId null.
- “Tạo lượt mới” sau terminal tạo khóa mới, thông báo có thể dùng thêm hạn mức. Không âm thầm sửa hoặc xóa câu trả lời trước.
- “Dừng” gọi endpoint stop trước. Nếu UI rời trang trước khi nhận ACK, khi quay lại phải đọc trạng thái. AbortController chỉ hủy đường truyền của tab.

## 19. Tổ chức mã nguồn và ranh giới worker .NET

### 19.1. Thành phần đích

```mermaid
flowchart TD
    A["ChatRequestsController"] --> B["ChatSubmissionService"]
    A --> C["ChatExecutionQueryService"]
    A --> D["ChatStopService"]
    B --> E["Execution repository"]
    C --> E
    D --> E
    F["ChatExecutionWorker"] --> G["ChatExecutionService"]
    G --> E
    G --> H["Context builder và AI client"]
    I["Recovery worker"] --> E
    J["Settlement worker"] --> K["Ledger và quota adapter"]
```

| Project hoặc layer | Đầu việc |
|---|---|
| Flex.Agent.Domain | Quy tắc trạng thái, owner, deadline, điều kiện chuyển terminal |
| Flex.Agent.Application | Submit, điều phối execution, build context, stop, query và các abstraction |
| Flex.Agent.Infrastructures | PostgreSQL repository, transaction, Redis signals, quota adapter, provider và telemetry |
| Flex.Agent.Api | HTTP policy, mapping DTO, SSE reader, không gọi AI cho mode nền |
| Flex.Agent.Worker đề xuất | Host cho execution, recovery, settlement. Cùng solution, có thể chạy Deployment riêng |
| Flex.Agent.Tests | Unit test trạng thái, integration với PostgreSQL/Redis, fake provider và E2E nhiều pod |

### 19.2. Hợp đồng C# minh họa

```csharp
public sealed record ExecutionLease(
    Guid RequestId,
    string WorkerId,
    long Epoch,
    DateTimeOffset LeaseUntil);

public interface IChatExecutionStore
{
    Task<IReadOnlyList<ExecutionLease>> AcquireAsync(
        string workerId, int freeSlots, CancellationToken ct);

    Task<LeaseCheck> RenewAndCheckAsync(
        ExecutionLease lease, CancellationToken ct);

    Task<DispatchResult> BeginProviderCallAsync(
        ExecutionLease lease, CancellationToken ct);

    Task<CheckpointResult> SaveCheckpointAsync(
        ExecutionLease lease, long expectedRevision,
        string content, CancellationToken ct);

    Task<FinalizeResult> FinalizeAsync(
        ExecutionLease lease, ExecutionOutcome outcome, CancellationToken ct);
}
```

Các kiểu kết quả phải biểu đạt rõ lease mất hiệu lực, stop đã ghi, commit chưa xác minh và lỗi có thể thử lại. Không trả một bool chung cho cả các tình huống này.

### 19.3. Từ GuestChatStreamService đến engine dùng chung

| Điểm hiện có | Trích xuất | Điều giữ lại |
|---|---|---|
| PrepareAsync | Validate, resolve target, kiểm tra quyền, quota và tạo lượt | Quy tắc nhập, chuẩn hóa title và replay theo owner |
| ExecuteStreamAsync | Vòng đọc AI trong execution service, đầu ra qua sink theo mode | AI client và cách tính token, không nhân đôi logic gọi AI |
| GuestContextBuilder | Context builder nhận actor, policy và sequence | Giới hạn model, adapter tương thích Guest |
| InProcessGuestGenerationRegistry | Local cancellation registry và tín hiệu Redis | Hủy nhanh cùng process, thêm kiểm tra cờ DB |
| GuestChatRepository | Repository theo owner và execution repository | Entity FLX060, giữ unique index hiện có |
| RedisGuestQuotaService | Reservation và settlement theo request | Hạn mức và rate có kiểm soát, bổ sung bảo đảm thử lại |
| GuestDataCleanupWorker | Phối hợp với request pending, streaming và Guest Claim | Dọn dữ liệu đúng TTL, không xóa User đã nhận |

Mỗi lượt tạo scope DI riêng. Mỗi heartbeat hoặc checkpoint có DbContext ngắn và không dùng đồng thời một instance. Worker chống quá tải bằng số slot hữu hạn. Theo dõi tất cả Task đang chạy để drain có kiểm soát. Tách token dừng nhận việc mới, token dừng provider và token giới hạn thời gian chốt DB. Không dùng CancellationToken.None vô hạn cho các lệnh ghi cuối.

## 20. Hạ tầng, Kubernetes và tải dự kiến

### 20.1. Topology triển khai đề xuất

```mermaid
flowchart TD
    U["Angular trên nhiều thiết bị"] --> G["Ingress và YARP"]
    G --> A["Agent API replicas"]
    A --> P[("PostgreSQL primary")]
    A --> R[("Redis")]
    W["Chat Worker replicas"] --> P
    W --> R
    W --> M["AI Provider"]
    S["Recovery và settlement"] --> P
    S --> R
```

Đây là topology đích, không phải tuyên bố về số replica hoặc cấu hình đang chạy. API tăng theo số kết nối, latency và bộ nhớ. Worker tăng theo số slot đang dùng, tuổi job cũ nhất và khả năng của provider. Có thể chạy recovery và settlement như hosted services trong worker, nhưng không giảm toàn bộ nhóm về 0 khi còn việc cần xử lý.

- **API** cần timeout phù hợp SSE, không buffer tới cuối, không cache, kiểm thử truyền header, heartbeat và client disconnect qua toàn tuyến.
- **Worker** cần giới hạn I/O đồng thời. Tổng slot các replica phải nằm trong hạn mức provider dùng chung. Tăng pod mà không tăng ngân sách có thể chỉ làm tăng 429.
- **PostgreSQL** dùng primary cho nhận việc, ownership, trạng thái quyết định và khôi phục sau reconnect. Không giữ connection suốt thời gian AI sinh.
- **Redis** có thể mất tín hiệu. API phải phục hồi qua DB. Phải thử nghiệm riêng cách nhóm key Lua theo hạ tầng Redis thực tế trước khi bật.
- **Health check** tách process còn sống khỏi khả năng nhận việc. Provider tạm lỗi không nên tạo vòng lặp restart đồng loạt. Đưa worker vào trạng thái ngừng nhận khi cần.

### 20.2. Khi pod nhận tín hiệu dừng

```mermaid
flowchart TD
    A["Worker nhận SIGTERM"] --> B["Ngừng lấy job mới"]
    B --> C{"Đã ghi mốc gọi AI?"}
    C -->|Chưa| D["Trả việc dưới epoch hợp lệ"]
    C -->|Rồi| E["Tiếp tục gia hạn trong thời gian drain"]
    E --> F{"Hoàn tất trước hạn?"}
    F -->|Có| G["Commit kết quả bình thường"]
    F -->|Không| H["Hủy upstream và chốt phần đã lưu"]
    H --> I{"Chốt DB thành công?"}
    I -->|Không| J["Recovery xử lý sau khi lease hết"]
    I -->|Có| K["Kết thúc worker"]
```

Readiness của Kubernetes không tự dừng vòng polling DB. Host phải đóng admission nội bộ của worker. Cấu hình terminationGracePeriodSeconds đủ cho drain và finalizer. Không trả việc đang gọi AI về pending để pod mới chạy lại. API rollout có thể ngắt SSE, client tự mở lại bằng revision.

### 20.3. Tính tải trước khi chốt cấu hình

Ví dụ giả định 10 lượt/giây, thời gian chạy trung bình 24 giây, 60% lượt có người xem, mỗi lượt đang xem có một thiết bị. Trung bình job ghi hai checkpoint/giây, kích thước snapshot trung bình 8 KiB, heartbeat worker mỗi 10 giây.

| Đại lượng | Cách tính | Kết quả minh họa |
|---|---|---:|
| Tác vụ đồng thời khi không nghẽn | 10 × 24 | 240 |
| Kết nối SSE hoạt động | 240 × 0,6 | 144 |
| Ghi checkpoint/giây | 240 × 2 | 480 |
| Ghi heartbeat/giây | 240 / 10 | 24 |
| Nội dung snapshot ghi mỗi giây | 480 × 8 KiB | 3,75 MiB/s |
| Dữ liệu SSE mỗi giây trước overhead | 144 × 2 × 8 KiB | 2,25 MiB/s |
| Replica tối thiểu theo 20 slot/pod ở 100% | 240 / 20 | 12 |
| Replica mục tiêu nếu dùng 75% slot | 240 / 15 | 16 |

Chưa tính WAL, index, MVCC, số lần đọc, thao tác chuyển trạng thái, heartbeat SSE và chi phí provider. Nếu provider chỉ cho 120 lượt song song với thời gian trung bình 24 giây thì công suất xấp xỉ 5 lượt/giây. Với đầu vào 10 lượt/giây, backlog tăng khoảng 300 lượt/phút nếu không chặn. Tăng worker không giải quyết giới hạn này.

Snapshot toàn văn có chi phí tăng nhanh theo độ dài câu trả lời. Đo byte ghi thực, WAL, autovacuum và băng thông SSE. Nếu vượt ngưỡng, thử tăng khoảng checkpoint cho phản hồi dài hoặc chuyển sang chunk có số thứ tự cộng snapshot định kỳ. Chỉ thay giao thức sau khi có bài đo và kế hoạch fallback.

## 21. Quan sát, an toàn và xử lý sự cố

### 21.1. Metrics

| Metric đề xuất | Mục đích |
|---|---|
| chat_submit_duration_seconds | Thời gian từ lúc nhận POST tới commit |
| chat_queue_wait_seconds | Từ lúc commit nhận lượt tới khi worker bắt đầu chuẩn bị |
| chat_oldest_pending_seconds | Tuổi job chưa thực thi lâu nhất |
| chat_worker_slots_in_use | Mức đầy theo nhóm provider |
| chat_provider_first_token_seconds | Từ khi gọi provider tới token đầu trong worker |
| chat_time_to_first_snapshot_seconds | Từ khi nhận lượt tới checkpoint nội dung đầu tiên |
| chat_checkpoint_duration_seconds | Latency ghi và lỗi checkpoint |
| chat_lease_lost_total | Lease mất theo nguyên nhân hữu hạn |
| chat_execution_terminal_total | Tỷ lệ completed, cancelled, failed, interrupted |
| chat_stop_latency_seconds | Từ commit stop tới terminal |
| chat_sse_reconnect_total | Tần suất nối lại và fallback polling |
| chat_settlement_pending_count | Việc quyết toán tồn đọng và số dư chưa rõ |

Theo dõi p50, p95 và p99 theo mode, nhóm model và môi trường. Không gắn requestId, uid, guestId, prompt hoặc conversationId vào metric label. Dùng trace ID cho liên kết log API và worker. Không đặt token hoặc nội dung chat vào hàng đợi, log hay Redis Pub/Sub. Chỉ các bảng message được phép chứa nội dung theo chính sách của ứng dụng.

### 21.2. Ngưỡng tiếp nhận công việc

Đề xuất chặn nhận khi một trong các giới hạn đã chốt bị vượt gồm số lượt active của actor, số job chờ của nhóm provider, tuổi job cũ nhất hoặc thời gian không có worker khỏe. Số đo cache có thể dùng để từ chối sớm. Nếu cần giới hạn cứng nhiều pod, kiểm tra và giữ slot nguyên tử tại một nguồn chung, không dựa vào việc từng API tự đọc COUNT rồi cùng INSERT. Giải phóng slot trong cùng đường chốt hoặc qua cơ chế đối soát lặp an toàn. Dành riêng năng lực cho GET trạng thái và stop khi đường gửi bị quá tải.

### 21.3. Truy vấn vận hành chỉ đọc

```sql
SELECT r.status, count(*) AS jobs,
       min(r.created_at) AS oldest_received,
       count(*) FILTER (WHERE e.lease_until <= now()) AS expired_leases,
       count(*) FILTER (WHERE r.stop_requested_at IS NOT NULL) AS stopping
FROM chat_executions e
JOIN chat_ai_requests r ON r.id = e.request_id
WHERE e.finished_at IS NULL
GROUP BY r.status;

SELECT state, count(*) AS entries,
       sum(reserved_micro_usd) AS reserved_micro_usd,
       min(updated_at) AS oldest_update
FROM chat_execution_ledger
WHERE state IN ('reserved','charge_due','release_due','uncertain')
GROUP BY state;
```

Dùng kết hợp truy vấn ở mục 7.5 để phát hiện request active bị thiếu message hoặc trạng thái execution không đồng bộ. Không thay đổi status thủ công nếu chưa biết provider đã được gọi hay chưa.

### 21.4. Runbook

| Tín hiệu | Kiểm tra trước | Phản ứng |
|---|---|---|
| Pending tăng nhanh | Worker heartbeat, slot, rate limit provider | Hạ nhận mới, giữ API xem và stop, chỉ tăng replica khi provider còn khả năng |
| Nhiều lease hết cùng lúc | Latency DB, pool, pause của pod, lịch rollout | Dừng tăng tải, kiểm tra recovery và giới hạn số lần nhận lại |
| Provider nhanh nhưng UI chậm | Mốc token đầu, checkpoint, DB, ingress buffering | Khoanh vùng theo từng mốc, kiểm tra tín hiệu và polling |
| Stop kéo dài | Cờ DB, heartbeat, registry và khả năng hủy upstream | Không trả cancelled giả. Cảnh báo khi quá deadline |
| Lệch quota | Ledger, outbox, lease dispatcher, Redis và kỳ tính | Dừng nhận mới ở nhóm bị ảnh hưởng, đối soát trước khi mở |
| Sai quyền giữa account | Actor, predicate owner, session epoch và cache | Cô lập ngay đường đọc hoặc ghi bị ảnh hưởng, giữ bằng chứng và xử lý sự cố |

Kiểm tra quyền ở cả GET trạng thái, GET events, mỗi lần lấy snapshot mới và POST stop. Với kết nối mở lâu phải kiểm tra lại thời hạn định kỳ kể cả lúc không có token mới. Dừng gửi dữ liệu ngay khi mất quyền. Không tái sử dụng session của pod API để worker truy cập tùy ý dữ liệu người khác.

## 22. Lộ trình triển khai và rollback

### 22.1. Phân công theo repo

| Repo | Thay đổi dự kiến | Điều kiện kiểm chứng |
|---|---|---|
| flex-workstation | Hợp đồng kiến trúc và tiêu chí nghiệm thu | Chủ sản phẩm chốt hành vi chạy nền, chi phí và thời hạn |
| flex-database | Migration additive, queue, index, ledger và outbox | Tương thích writer cũ, thử trên bản sao FLX060 |
| flex-auth-service | Định danh uid và tín hiệu thu hồi theo chính sách đã chốt | Token thật qua gateway, không dùng username làm UUID |
| flex-agent-service | API, worker, policy, persistence, recovery, settlement và collection API | Test integration nhiều kết nối, so sánh với inline |
| flex-api-gateway | Xác minh forwarding, timeout và SSE | Không buffer, không retry POST ngoài ý muốn |
| flex-microfrontend | Mode theo session, submit, reader, stop, store và reconnect | Hai thiết bị, hai tài khoản, mạng mất trước và sau 202 |
| flex-k8s | Deployment worker, giới hạn, quyền, drain và giám sát | Diễn tập nâng phiên bản và mất pod |
| flex-environment | Nếu cần, thêm cách chạy worker với PostgreSQL, Redis và provider giả ở dev | Không phụ thuộc AI thật để kiểm thử sự cố |

### 22.2. Các giai đoạn

```mermaid
flowchart TD
    A["Chốt baseline và quyền sở hữu"] --> B["Schema và writer tương thích"]
    B --> C["Worker, lease và provider giả"]
    C --> D["Checkpoint, recovery và quota"]
    D --> E["API và Angular chạy thử nội bộ"]
    E --> F{"Đạt điều kiện kiểm thử?"}
    F -->|Có| G["Canary User theo uid"]
    F -->|Không| H["Tắt nhận mới, giữ đọc và xử lý việc cũ"]
    G --> I["Mở rộng Personal"]
    I --> J["Xét bật Guest sau kiểm thử TTL và claim"]
```

| Phase | Hạng mục bàn giao | Điều kiện chuyển tiếp |
|---|---|---|
| P0 · Baseline | Chụp DTO và SSE cũ, thống kê độ trễ, quota, hành vi abort và stop | Regression Guest và User có thể chạy lại |
| P1 · Dữ liệu | Migration, guard, index và phân biệt mode. Nâng cấp mọi writer, cleanup và recovery cũ | Không có tiến trình inline chốt nhầm lượt nền |
| P2 · Tiếp nhận | POST chống trùng, GET trạng thái, job nguyên tử, quota reservation | Ngắt sau commit vẫn tìm thấy đúng một lượt |
| P3 · Worker | Acquire, heartbeat, context, dispatch, provider giả, giới hạn song song | Hai worker không cùng có quyền ghi, mất lease ngăn dữ liệu muộn |
| P4 · Kết quả | Checkpoint, terminal, stop, recovery, ledger và outbox | Test lỗi từng mốc commit và đối soát quota đạt |
| P5 · Trải nghiệm | SSE, reconnect, đồng bộ nhiều thiết bị, thông báo UI | Refresh và mất mạng không phát sinh yêu cầu AI mới |
| P6 · Nội bộ và canary | Triển khai worker riêng, bật nhóm User ổn định và diễn tập rollback | Không vi phạm I1–I8, đủ công suất, không có backlog quá hạn không giải thích được |
| P7 · Guest tùy chọn | Giới hạn theo TTL, claim, revoke, cleanup và giới hạn lạm dụng | Test tích hợp với Guest Claim đạt trước khi bật riêng |

Không chạy song song hai provider thật để so sánh cùng một câu hỏi. Trong giai đoạn đánh giá, dùng provider giả hoặc chỉ đối chiếu quyết định policy và context bằng dữ liệu kiểm thử.

### 22.3. Feature flag và thông số thử nghiệm

```json
{
  "Chat": {
    "Features": {
      "UnifiedEngineEnabled": true,
      "AuthenticatedChatEnabled": true,
      "BackgroundUserEnabled": false,
      "BackgroundGuestEnabled": false
    },
    "Execution": {
      "AcceptNewJobs": false,
      "WorkerEnabled": true,
      "RecoveryEnabled": true,
      "SettlementEnabled": true,
      "MaxConcurrencyPerWorker": 20,
      "MaxAcquireAttempts": 3,
      "QueueTimeoutSeconds": 90,
      "RunTimeoutSeconds": 180,
      "LeaseSeconds": 45,
      "HeartbeatSeconds": 10,
      "RecoveryScanSeconds": 5,
      "CheckpointIntervalMs": 500,
      "CheckpointBytes": 2048,
      "SseHeartbeatSeconds": 15,
      "SnapshotPollSeconds": 3
    }
  }
}
```

Các option execution là tên đề xuất. Validate giá trị dương, heartbeat nhỏ hơn lease với khoảng an toàn, timeout SSE trên proxy dài hơn khoảng heartbeat và ngân sách reservation đủ cho cả queue, run và recovery. Không lấy các số này làm SLO production khi chưa có dữ liệu đo.

### 22.4. Rollback có công việc đang chạy

1. Đặt AcceptNewJobs=false và tắt khả năng chạy nền với ý định mới trên UI. Duy trì nhận diện khóa cũ và trả trạng thái đã commit.
2. Giữ GET status, SSE, stop, worker, recovery và dispatcher cho công việc hiện tại. Nếu nguyên nhân là lỗi ghi hoặc tính phí, dừng dispatch mới trước, xác minh các lượt đang chạy và xử lý theo mốc provider.
3. Để lượt đã nhận kết thúc hoặc chốt rõ ràng theo trạng thái. Không đưa job đã dispatch sang POST inline. Khi cùng hội thoại còn active, giữ 409 cho cả hai mode.
4. Đối soát request active, execution quá hạn, ledger uncertain, outbox và các dòng bất nhất. Chỉ rút worker sau khi không còn công việc thuộc trách nhiệm của nó.
5. Giữ schema cộng thêm và đường đọc lịch sử. Không hạ về phiên bản cleanup, recovery hoặc writer không hiểu mode nền. Chỉ cho chuyển sang inline với ý định mới và hành vi đã thông báo cho người dùng.

## 23. Kế hoạch kiểm thử nghiệm thu

### 23.1. Môi trường và cách đo

Chạy hai instance API, hai worker độc lập, PostgreSQL và Redis thật trong môi trường tích hợp. Dùng provider giả hỗ trợ ghi nhận số lần gọi, trả chậm, không trả token, trả từng đoạn, chờ hủy, lỗi giữa luồng và giữ phản hồi tới khi test cho phép. Dùng hai tài khoản U1, U2, hai Guest G1, G2 và hai trình duyệt.

Đặt điểm chờ có kiểm soát tại các mốc trước commit nhận lượt, sau cấp lease, trước và sau ghi provider_started_at, sau checkpoint, trước finalizer và giữa Redis settle với ACK DB. Kiểm tra bằng các kết nối độc lập. Mỗi ca cần đối chiếu HTTP, revision, DB, số lần gọi provider và số dư. Không dùng sleep để suy đoán transaction nào thắng.

### 23.2. Nhận lượt và quyền sở hữu

| ID | Tình huống | Kết quả bắt buộc |
|---|---|---|
| EX01 | POST hợp lệ với conversationId null | 202 sau commit, một hội thoại, một request, hai tin, một job và ledger |
| EX02 | Câu tiếp theo trong hội thoại U1 | Sequence tăng hai, không lặp câu hiện tại trong prompt |
| EX03 | Hai API nhận cùng actor, khóa và body | Một lượt bền vững, không có hội thoại rỗng do transaction thua |
| EX04 | Cùng khóa khác body | 409 conflict, không gọi AI thêm |
| EX05 | Hai actor dùng cùng UUID khóa | Hai ý định độc lập, không replay chéo |
| EX06 | Hai khóa khác nhau cùng hội thoại | Một request active, lượt còn lại bị từ chối khi chồng thời gian |
| EX07 | Mất kết nối ngay trước hoặc sau COMMIT đầu | Thử lại cùng khóa tìm được tối đa một request |
| EX08 | Lỗi INSERT execution hoặc ledger | Rollback cả request, message và hội thoại mới, xử lý khoản giữ |
| EX09 | JWT sai kèm cookie Guest đúng | 401, không tạo lượt Guest |
| EX10 | U2 đọc, theo dõi hoặc stop request của U1 | 404, không phát nội dung, không đổi trạng thái |
| EX11 | Xóa hội thoại đang pending hoặc streaming | 409 và không mất job |
| EX12 | Retry câu đầu sau khi đã xóa trong cửa sổ giữ dấu | 410, không tái tạo hội thoại |

### 23.3. Worker và khả năng phục hồi

| ID | Tình huống | Kết quả bắt buộc |
|---|---|---|
| EX13 | Hai worker lấy cùng tập job | Mỗi job chỉ có một lease hiện hành |
| EX14 | Pod chết khi pending trước dispatch | Worker khác nhận lại sau hạn, tăng epoch, gọi AI một lần |
| EX15 | Worker cũ thức dậy sau khi mất lease | Không qua được bước dispatch hoặc checkpoint |
| EX16 | Chết ngay sau commit provider_started_at | Không tự gọi lại, giữ trạng thái gián đoạn và chi phí cần kiểm tra |
| EX17 | Worker chết giữa hai checkpoint | Giữ đúng bản đã commit gần nhất |
| EX18 | Provider im lặng không trả token | Heartbeat và stop vẫn hoạt động, timeout hữu hạn |
| EX19 | Khoảng chờ vượt queue_deadline | Failed trước dispatch, hoàn khoản giữ, không gọi AI |
| EX20 | Hết số lần thử trước dispatch | Không treo pending, không retry vô hạn |
| EX21 | Mất DB trong lúc heartbeat | Worker dừng khi không còn bảo đảm lease, không ghi muộn |
| EX22 | Ghi checkpoint cũ sau revision mới | UPDATE bị từ chối, không lùi nội dung |
| EX23 | Finalizer lỗi trước commit | Không phát completed, chỉ thử lại lưu nếu còn quyền |
| EX24 | Mất ACK sau commit terminal | Không nhân đôi usage, không ghi đè trạng thái cuối |
| EX25 | Hai recovery worker cùng chọn một job quá hạn | Một lần chốt hoặc một lần trả hàng đợi |
| EX26 | Đổi phiên bản prompt khi request còn pending | Dùng phiên bản đã chốt hoặc báo lỗi rõ ràng nếu bị thu hồi |

### 23.4. Streaming, Angular và Stop

| ID | Tình huống | Kết quả bắt buộc |
|---|---|---|
| EX27 | Đóng mọi tab ngay sau 202 | Worker tiếp tục dù không còn subscriber |
| EX28 | Mở lại ở máy B khi đang sinh | Nhận toàn văn gần nhất, không lặp chữ hoặc gọi AI mới |
| EX29 | Kết thúc giữa GET status và GET events | Kênh mới nhận terminal ngay |
| EX30 | Mất Pub/Sub sau checkpoint | Polling đồng bộ được revision mới nhất |
| EX31 | Snapshot đến trùng, nhảy phiên bản hoặc đảo thứ tự | UI giữ phiên bản cao nhất của đúng request |
| EX32 | UTF-8 bị chia giữa chunk, nhiều frame cùng chunk | Nội dung tiếng Việt đúng, không thiếu sự kiện |
| EX33 | Cursor lớn hơn DB | 409 và đọc lại trạng thái từ primary |
| EX34 | Reader chậm hoặc mất mạng | Không chặn worker và reader khác, bộ nhớ có giới hạn |
| EX35 | Stop khi chưa dispatch | Cancelled, không có lệnh provider |
| EX36 | Stop từ pod khác khi Redis lỗi | Worker thấy cờ DB và hủy, client nhận kết quả cuối |
| EX37 | Stop và completed tranh khóa | Một trạng thái cuối theo thứ tự commit, một usage |
| EX38 | Stop lặp sau terminal | Không đổi trạng thái, không phát sinh chi phí |
| EX39 | JWT hết hạn giữa SSE | Ngắt đường xem, job User tuân policy đã nhận |
| EX40 | Logout A rồi login B trước khi callback cũ về | B không thấy dữ liệu, token hoặc lỗi của A |

### 23.5. Quota, Guest và vận hành

| ID | Tình huống | Kết quả bắt buộc |
|---|---|---|
| EX41 | API chết sau reserve Redis chưa ghi DB | Đối soát mồ côi đúng reservation, không hoàn nhầm lượt thắng |
| EX42 | Dispatcher chết giữa Redis settle và ghi ACK | Lặp lại trả kết quả cũ, không trừ hai lần |
| EX43 | Job chạy qua nửa đêm | Đúng kỳ, giá và chi phí gốc |
| EX44 | Redis mất dữ liệu trước khi nhận lượt | Tạm chặn nhận mới, phục hồi số dư từ ledger trước khi mở |
| EX45 | Xóa hội thoại sau terminal khi outbox đang chờ | Vẫn chốt được chi phí, không khôi phục nội dung |
| EX46 | Claim khi request Guest pending | 409 busy, không chuyển owner |
| EX47 | Claim thành công trước khi Guest gửi | Không ghi thêm lượt Guest, hoàn reservation liên quan |
| EX48 | Guest hết hạn giữa stream | Ngừng cấp quyền, hủy theo policy, cleanup chỉ sau terminal |
| EX49 | User nhận hội thoại khi outbox Guest chưa xong | User đọc được lịch sử, phí vẫn theo Guest ban đầu |
| EX50 | Inline và background chạy trong cùng release | Không lấy nhầm job, không hai lượt active trên cùng hội thoại |
| EX51 | Rolling restart API và worker riêng biệt | API mất kết nối xem có thể nối lại, worker drain đúng mốc dispatch |
| EX52 | Tắt cờ giữa lúc còn pending và streaming | Lượt cũ vẫn đọc và chốt được, không tự đổi mode |
| EX53 | Provider bị giới hạn dưới tốc độ gửi | Backpressure hoạt động, độ dài hàng đợi có giới hạn theo policy |
| EX54 | Kiểm tra log, trace, SSE và thông báo Redis | Không rò prompt, credential hoặc nội dung sang actor khác |

### 23.6. Điều kiện nghiệm thu

- Chạy lại regression các tài liệu trước, đặc biệt owner, cleanup và claim. Tất cả ca cách ly tài khoản, chống trùng, mất lease và quyết toán phải đạt với backend thực.
- Chứng minh bằng bộ đếm provider rằng reconnect, nhiều reader, retry sau commit và khôi phục sau dispatch không tự sinh lần gọi thứ hai.
- Không có kết quả completed khi nội dung cuối chưa commit. Không có request treo quá deadline và cửa sổ recovery mà chưa có cảnh báo.
- Đo p95 thời gian nhận lượt, chờ queue, snapshot đầu và stop. Chốt ngưỡng từ số đo, bao gồm rollback và Redis mất dữ liệu trước khi tăng tỷ lệ User.

## 24. Các quyết định cần chốt trước production

| Chủ đề | Mặc định đề xuất | Khi cần đánh giá lại |
|---|---|---|
| Chạy nền | User Personal trước, Guest bật riêng | TTL, quota, claim và cleanup Guest đạt test |
| Hàng đợi | PostgreSQL với lease và SKIP LOCKED | DB không đáp ứng thời gian chờ hoặc cần phân phối nhiều cụm |
| Theo dõi | SSE snapshot có revision và polling dự phòng | Tần suất checkpoint gây áp lực WAL hoặc mạng |
| Thử lại sau dispatch | Không tự gọi lại khi kết quả chưa rõ | Provider có cơ chế chống trùng và tra cứu đã kiểm chứng |
| Quyền và tài khoản | Worker dùng định danh ổn định, kiểm tra policy hiện hành | Cần thu hồi tức thời khi tài khoản bị khóa |
| Chi phí | Ledger bền vững, xử lý uncertain và đối soát | Áp dụng trần chi phí cứng cần mô hình giữ ngân sách được kiểm chứng |
| Lưu dữ liệu | Job gắn với request, sổ retry và ledger có vòng đời riêng | Chốt thời hạn giữ với yêu cầu xóa tài khoản và backup |
| Triển khai | API và worker tách vòng đời, cùng quy tắc nghiệp vụ | Tách service độc lập khi cần phân quyền hoặc mở rộng khác biệt |

**Điểm hoàn thành về trải nghiệm** · Người dùng gửi một lần, có thể đóng trình duyệt sau khi được xác nhận, mở lại đúng tài khoản để xem phần đã lưu, dừng từ thiết bị khác và phân biệt rõ câu trả lời hoàn tất với câu bị gián đoạn. Mỗi trạng thái hiển thị phải giải thích được bằng dữ liệu bền vững của chính lượt đó.

Tham khảo [bản đồ hệ thống](../system-map.md) khi tách kế hoạch triển khai giữa các repo. Các ca EX01–EX54 ở trên là kế hoạch kiểm thử, chưa phải kết quả chạy trên hạ tầng Flex.
