# Authenticated Chat – Chat cá nhân sau đăng nhập

**Trạng thái** · Thiết kế đề xuất cho Phase 4–5 của [Unified Chat Architecture](./unified-chat-architecture.md). Đối chiếu mã nguồn ngày 30/12/2026.

Người dùng đăng nhập ở máy A, đặt câu hỏi rồi mở máy B bằng cùng tài khoản để đọc tiếp. Khi A đăng xuất và người khác đăng nhập, cả danh sách, nội dung đang sinh và bản nháp của A phải biến mất khỏi giao diện. PostgreSQL lưu lịch sử theo tài khoản. Cookie Guest, tab trình duyệt và từng lần đăng nhập có vòng đời riêng.

Phạm vi đầu tiên gồm `Personal`, AI mặc định, lịch sử, quota, gửi và dừng phản hồi qua HTTP. Guest tiếp tục dùng [phiên ẩn danh](./anonymous-session-chat.md). Nhận lịch sử Guest cần sự đồng ý riêng. Workspace, chia sẻ, chạy nền và đồng bộ từng token giữa thiết bị nằm ngoài phạm vi này.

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

## 4. Hợp đồng API và quyền sở hữu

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

## 5. Gửi tin, dừng và gửi lại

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
| Cùng khóa, đã failed | Trả lỗi đã lưu hoặc trạng thái failed. Người dùng chọn tạo lượt mới với khóa mới. |
| Khóa khác, hội thoại đang chạy | `409 CONVERSATION_BUSY`. Tải lại trạng thái thay vì tự động gửi. |
| Model bị cấm hoặc hết hạn mức | 403 hoặc 429 trước SSE. Hiển thị lý do và thời điểm thử lại nếu có. |
| Mất mạng trước khi nhận started | Gửi lại cùng khóa và body nếu vẫn cùng tài khoản. Trường hợp câu đầu phải giữ `conversationId: null`. |
| Lỗi sau started | Phát `error` nếu kết nối còn mở. Không đổi HTTP status giữa stream. Đọc lại trạng thái và bản lưu cuối. |

JWT được kiểm tra khi mở stream và trên mỗi HTTP request tiếp theo. Đề xuất cho stream đã được chấp nhận kết thúc trong giới hạn thời gian của server nếu token hết hạn giữa chừng. Lệnh stop hoặc đọc mới vẫn cần token hợp lệ. Không gửi lại POST chỉ vì SSE kết thúc mà thiếu `completed`.

## 6. Đồng bộ lịch sử giữa các thiết bị

PostgreSQL là nguồn dữ liệu chuẩn. Thiết bị đang gửi nhận delta trực tiếp. Thiết bị khác đọc checkpoint và trạng thái đã lưu. Phiên bản đầu không cần mở thêm kết nối SignalR.

| Thời điểm | Cách đồng bộ đề xuất |
|---|---|
| Vào trang hoặc quay lại tab | Gọi session, nạp lại trang đầu theo `updated_at DESC, id DESC`. Con trỏ trang sau chứa cả hai giá trị. Cập nhật theo ID và bỏ hiệu lực các trang cũ khi thứ tự thay đổi. |
| Mở hội thoại | Lấy trang tin mới nhất, hiển thị theo `sequence_no ASC`. Cuộn lên dùng `beforeSequence`, nhận tin mới dùng `afterSequence`. Không gửi cả hai cùng lúc. |
| Có phản hồi đang sinh | Trả thêm `activeRequestId` trong metadata hội thoại. Thiết bị theo dõi đọc trạng thái mỗi 2–5 giây khi tab hiển thị, tải lại tin assistant hiện tại khi checkpoint thay đổi. Dừng polling khi kết thúc hoặc rời trang. |
| Tải lại trang khi đang sinh | Hủy kết nối cũ. Backend cố gắng hủy upstream, lưu phần đã sinh và đánh dấu interrupted nếu bị ngắt. Nếu pod chết, worker xử lý request quá hạn sau khi xác minh mất lease. |
| Hoàn tất, xóa hoặc mất quyền | Nạp lại trang cuối và danh sách. Khi nhận 404, xóa dữ liệu hội thoại khỏi store và quay về danh sách. |

**Ví dụ dễ bỏ sót** · Máy B đã đọc tin assistant số 12 với nội dung dở dang. Máy A nhận thêm 300 ký tự rồi hoàn tất. Truy vấn `afterSequence=12` không trả tin nào vì bản ghi số 12 chỉ được cập nhật. B phải đọc lại trang cuối hoặc dùng `afterSequence=11`, thay thế bản ghi theo ID và bỏ bản cũ hơn. Khi quay lại tab, luôn làm mới trang cuối kể cả khi `activeRequestId` đã trở về null. Không nối lại toàn bộ checkpoint vào chuỗi delta.

### Nhận lịch sử Guest

Sau đăng nhập, chỉ hiển thị lời mời khi chính sách cho phép và server xác minh còn phiên Guest có dữ liệu. Nếu từ chối, giữ hai lịch sử tách biệt. Khi chấp nhận, `POST /api/guest/claim` phải xác minh cả JWT, cookie và origin, từ chối khi Guest đang sinh nội dung, chuyển owner và bỏ hạn Guest trong một transaction. Vô hiệu phiên Guest cũ rồi tải lại danh sách User. Cần bổ sung route YARP cho claim trước khi bật riêng `GuestClaimEnabled`.

## 7. Triển khai và kiểm chứng

1. **Dữ liệu và Auth** — Tạo changeset bổ sung trong `flex-database`, kiểm tra backfill và cập nhật `flex-auth-service`. Kiểm thử token thật qua Agent API, bao gồm mapping claim sau middleware và tương thích với `/api/auth/me`.
2. **Agent và Gateway** — Chạy regression Guest trên engine dùng chung. Kiểm tra YARP chuyển tiếp Authorization, cookie và SSE. Triển khai resolver, repository theo owner, API trạng thái và quota với `Chat.Features.AuthenticatedChatEnabled=false`. Khi cờ tắt, từ chối chat có Bearer bằng lỗi tính năng tạm ngừng, không chuyển sang Guest.
3. **Angular** — Triển khai nhánh User cho cả HttpClient và fetch, dọn cache khi đổi phiên. Bật thử cho nhóm nội bộ ở server trước khi mở UI tương ứng. Giữ Guest Claim, Workspace và chọn model tắt độc lập.
4. **Theo dõi và rollback** — Theo dõi tỷ lệ 401 theo mã lỗi, 409, thời gian tới delta đầu, request treo và reservation chưa quyết toán. Không ghi nội dung, JWT hoặc cookie vào log. Dùng request ID cho trace, không dùng UUID người dùng làm nhãn metric. Khi có lỗi phân quyền, dừng nhận lượt User mới, hủy stream bị ảnh hưởng, tắt cờ User và giữ nguyên dữ liệu để đối soát. Không xóa UUID đã cấp.

### Kiểm thử bắt buộc trước khi mở rộng

| Ca kiểm thử | Kết quả cần quan sát |
|---|---|
| Hai thiết bị đăng nhập cùng tài khoản, sau đó đổi tên và đăng nhập lại | Cùng UUID, cùng lịch sử và cùng hạn mức. Tài khoản khác dùng tên cũ không thấy lịch sử đó. |
| JWT hết hạn, thiếu uid hoặc có nhiều uid cùng cookie Guest hợp lệ | 401, không tạo hội thoại Guest, không giữ quota, không gọi AI. |
| B dùng ID của A để đọc, sửa, xóa, gửi tiếp, xem request hoặc stop | 404 cho từng thao tác. Stream của A vẫn chạy. |
| Hai pod nhận đồng thời cùng khóa với hội thoại mới | Một hội thoại, một request, hai tin nhắn, tối đa một lần gọi AI và một bản ghi usage. |
| Hai tab gửi hai khóa khác nhau vào cùng hội thoại | Chỉ một lượt chạy, lượt còn lại nhận 409 nếu chồng thời gian. |
| Mất kết nối sau checkpoint, mở lại trên máy B | Tin dở dang được cập nhật đúng ID, không trùng nội dung và không tự tạo lượt mới. |
| Đăng xuất A rồi đăng nhập B trước khi delta hoặc REST của A về | Không hiển thị tiêu đề, nháp, quota hay delta của A trong phiên B. |
| Tắt cờ User trong lúc có phiên Guest và User | Guest vẫn chat được. User không bị ghi dữ liệu sang Guest. Lịch sử User còn nguyên khi bật lại. |

Chỉ mở rộng rollout sau khi đối soát thành công định danh, kiểm thử cách ly tài khoản qua Gateway và xác nhận không phát sinh lượt AI trùng trong các ca retry.
