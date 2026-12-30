# Guest Conversation Claim – Nhận lịch sử trò chuyện sau khi đăng nhập

**Trạng thái** · Thiết kế đề xuất, đối chiếu mã nguồn ngày 30/12/2026. Tài liệu chi tiết hóa Phase 6 của [Unified Chat Architecture](./unified-chat-architecture.md), nối [Anonymous Session Chat](./anonymous-session-chat.md) với [Authenticated Chat](./authenticated-chat.md).

Một người dùng hỏi AI ba câu trong phiên khách trên máy A. Sau khi đăng nhập, họ muốn lưu hai cuộc trò chuyện của phiên này vào tài khoản để đọc tiếp trên máy B. Hệ thống phải cho biết dữ liệu nào sẽ chuyển, tài khoản nào sẽ nhận, thời điểm nào quyền Guest chấm dứt và điều gì xảy ra nếu mất mạng ngay khi xác nhận.

**Quyết định cốt lõi** · Chỉ chuyển quyền sau khi người dùng xác nhận. Chuyển toàn bộ tập hội thoại còn hiệu lực đã xem trước trong một transaction PostgreSQL. Giữ ID và lịch sử thực thi. Thu hồi phiên cũ sau commit. Một phản hồi bị mất phải có thể xác minh mà không chuyển dữ liệu lần hai.

| Đọc theo nhiệm vụ | Phần |
|---|---|
| Chốt phạm vi, trách nhiệm và trải nghiệm | 1–5 |
| Tích hợp xác thực, gateway và API | 6–8 |
| Triển khai lưu trữ, khóa và khôi phục | 9–14 |
| Tích hợp Angular, lịch sử và quota | 15–17 |
| Phân công, vận hành, phát hành và nghiệm thu | 18–22 |

## 1. Phạm vi và tiêu chí thành công

### 1.1. Hành vi người dùng nhìn thấy

| Tình huống | Kết quả mong muốn |
|---|---|
| Đăng nhập thành công, không có lịch sử Guest | Mở danh sách cá nhân ngay, không tạo phiên khách mới |
| Guest còn hai hội thoại hợp lệ | Hiển thị số lượng, tài khoản đích, hạn xác nhận và lựa chọn bỏ qua |
| Người dùng đồng ý | Hai hội thoại xuất hiện trong danh sách cá nhân và mở được bằng ID cũ |
| Người dùng bỏ qua | Không đổi owner. Cho phép mở lại lời mời trong cùng phiên đăng nhập nếu phiên Guest còn hiệu lực |
| Đang sinh phản hồi | Giữ bản đã lưu, chờ kết thúc hoặc chủ động dừng theo quyền Guest trước khi chuyển |
| Tài khoản đích không đủ chỗ | Không nhận một phần. Hiển thị số chỗ cần giải phóng rồi cho xem trước lại |
| Chuyển thiết bị trước khi nhận | Máy B thiếu cookie nguồn nên không được nhận thay máy A |
| Chuyển thiết bị sau khi nhận | Máy B chỉ cần đăng nhập đúng tài khoản và tải lại danh sách Personal |

### 1.2. Ranh giới phiên bản đầu

- Hỗ trợ một phiên Guest trên trình duyệt hiện tại chuyển sang một tài khoản Personal đã xác minh. Một tài khoản có thể nhận nhiều phiên khác nhau ở những thời điểm khác nhau.
- Tập chuyển bao gồm mọi hội thoại Guest hợp lệ, kể cả hội thoại tạo thủ công chưa có tin. Loại trừ hội thoại hết hạn. Nếu tập thay đổi sau preview, phải xác nhận lại.
- Không trộn nội dung hai hội thoại trùng tiêu đề. Không nhập theo URL, email, mã Guest tự khai hay từ trình duyệt khác. Chưa chuyển vào Workspace, chưa chọn từng cuộc trò chuyện và chưa có chức năng hoàn tác về Guest.
- Không tự nhận khi đăng nhập, đăng ký, tải trang, refresh token hoặc mở deep link. Không chặn đăng nhập và chat cá nhân chỉ vì tính năng nhận lịch sử gặp sự cố.

### 1.3. Các điều kiện luôn phải đúng

| ID | Điều kiện | Cơ chế |
|---|---|---|
| I1 | Mỗi hội thoại có đúng một owner | CHECK hiện hành và một UPDATE đổi cả hai cột |
| I2 | Một Guest chỉ có thể được nhận thành công một lần | Khóa dòng Guest và UNIQUE trên biên nhận theo guest_id |
| I3 | Tài khoản nhận đúng tài khoản đã xem trước | So khớp uid đã xác thực, phiên nguồn và preview |
| I4 | Tập được chuyển đúng tập đã đồng ý | So khớp danh sách và phiên bản dưới khóa, kiểm tra số dòng trả về |
| I5 | Không có lượt AI đang chạy bị chuyển owner | Đường tạo lượt cùng khóa Guest, kiểm tra pending và streaming |
| I6 | Sau commit không cấp quyền mới cho Guest cũ | Kiểm tra trạng thái DB và owner, kể cả khi Redis còn key |
| I7 | Không nhân đôi tin, usage, lượt tính phí hoặc quota | Giữ nguyên request, message, usage và actor lịch sử |
| I8 | Kết quả xác minh được khi mất phản hồi | Biên nhận bền vững ghi cùng transaction và tra cứu theo User |

## 2. Hiện trạng trong Flex và khoảng trống

Bảng này tách hành vi đọc được từ mã nguồn khỏi thay đổi cần triển khai. Các endpoint claim, bảng biên nhận và worker bên dưới là thiết kế mới.

| Nguồn đối chiếu | Hành vi hiện tại | Việc cần làm |
|---|---|---|
| [AuthService.cs](https://github.com/luyenhaidangit/flex-auth-service/blob/main/src/Flex.Auth/Services/AuthService.cs) | Claim sub lấy từ UserName | Hoàn thành uid UUID ổn định theo Authenticated Chat trước khi mở claim |
| [GuestSessionService.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Application/GuestChat/Services/GuestSessionService.cs) | Tạo Guest trong DB, lưu phiên theo tokenHash ở Redis. ResolveSessionAsync kiểm tra phiên Redis. RevokeSessionAsync xóa Redis rồi gọi MarkGuestRevokedAsync | Kiểm tra trạng thái DB ở các đường quan trọng. Tách thu hồi cache khỏi chuyển trạng thái nghiệp vụ |
| [RedisGuestSessionStore.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Infrastructures/GuestChat/RedisGuestSessionStore.cs) | Key có prefix `guest:session:`, xóa theo tokenHash | Dùng lại DeleteAsync đúng key của phiên nguồn. Không xóa theo prefix |
| [GuestSessionController.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Controllers/GuestChat/GuestSessionController.cs) | GET session đọc cookie, POST tạo và DELETE thu hồi phiên | Session User trả gợi ý về lịch sử, không tự tạo Guest khi thiếu cookie |
| [GuestSessionAuthenticationFilter.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Filters/GuestSessionAuthenticationFilter.cs) | Cookie HttpOnly, Path=/, SameSite=Lax, Secure theo cấu hình và helper xóa cookie | Tái sử dụng tên và thuộc tính cookie. Không dùng filter chỉ nhận Guest làm điều kiện duy nhất |
| [GuestOriginValidationMiddleware.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Middleware/GuestOriginValidationMiddleware.cs) | Danh sách prefix có guest/session, conversations, chat. Nếu thiếu cả Origin và Referer, logic hiện tại có thể đi tiếp | Thêm kiểm tra riêng cho POST claim, xử lý nguồn thiếu rõ ràng |
| [GuestChatStreamService.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs) | Ghi request với actor Guest, lấy hạn hội thoại từ session và gọi CreateTurnAsync | Đưa kiểm tra lại trạng thái Guest vào transaction ghi lượt |
| [GuestChatRepository.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Infrastructures/GuestChat/GuestChatRepository.cs) | MarkGuestRevokedAsync gán revoked khi tìm thấy bản ghi. Cleanup chọn hội thoại hết hạn và Guest theo hai lệnh | Chỉ cho active chuyển sang revoked, thống nhất thứ tự khóa và điều kiện cleanup |
| [20261229_FLX060_add_guest_chat_tables.sql](https://github.com/luyenhaidangit/flex-database/blob/main/databases/flex_core/changelog/releases/1.0.0.3/20261229_FLX060_add_guest_chat_tables.sql) | Đã có claimed_by_user_id, trạng thái claimed, owner XOR, FK Guest có ON DELETE CASCADE | Tận dụng schema. Bổ sung biên nhận, tác vụ thu hồi và khóa sức chứa |
| [yarp.json](https://github.com/luyenhaidangit/flex-api-gateway/blob/main/src/Flex.ApiGateway/yarp.json) và [yarp.Development.json](https://github.com/luyenhaidangit/flex-api-gateway/blob/main/src/Flex.ApiGateway/yarp.Development.json) | Có route guest/session và chat, không thấy route chính xác cho claim trong hai tệp này | Khai báo các tuyến mới ở cả hai cấu hình |
| [guest-chat-api.service.ts](https://github.com/luyenhaidangit/flex-microfrontend/blob/main/src/app/features/public-chat/guest-chat-api.service.ts) | REST dùng HttpClient với cookie, stream dùng fetch | Thêm client riêng gọi claim sau khi khôi phục Bearer và giữ cookie nguồn |

**Lỗi tích hợp cần tránh.** Nếu gọi thẳng RevokeSessionAsync sau commit khi Redis vẫn có phiên, repository hiện có thể đổi claimed thành revoked. Khi đó thông tin người nhận và trạng thái phiên không còn nhất quán. Chỉ gọi thao tác xóa cache sau claim. Đường DELETE cũ cũng phải cập nhật theo điều kiện active để tránh ghi đè khi hai tab chạy đồng thời.

## 3. Kiến trúc tổng thể

### 3.1. C4 Context

```mermaid
C4Context
    title Nhận lịch sử từ trình duyệt đang giữ phiên khách
    Person(member, "Người dùng", "Xác nhận tài khoản và lịch sử")
    System(chat, "Flex Chat", "Kiểm tra quyền và đổi chủ hội thoại")
    System_Ext(auth, "Flex Auth", "Xác thực và cấp định danh tài khoản")
    System_Ext(device, "Trình duyệt thứ hai", "Đọc lịch sử cá nhân sau đồng bộ")
    Rel(member, chat, "Xem trước và đồng ý")
    Rel(member, auth, "Đăng nhập")
    Rel(auth, chat, "Cung cấp danh tính qua JWT")
    Rel(device, chat, "Đọc với tài khoản đã nhận")
```

Auth chịu trách nhiệm định danh tài khoản. Agent Service quyết định quyền với hội thoại. Không chuyển nội dung Guest qua Auth, không cần gọi provider AI và không cần một microservice riêng để đổi owner.

### 3.2. C4 Container

```mermaid
C4Container
    title Các thành phần tham gia chuyển quyền
    Container(ui, "Chat UI", "Angular", "Hỏi ý kiến và xác minh kết quả")
    Container(gw, "API Gateway", "YARP", "Định tuyến và chuyển tiếp")
    Container(api, "Agent Service", ".NET", "Xác thực kép và điều phối claim")
    ContainerDb(pg, "flex_core", "PostgreSQL", "Owner và biên nhận")
    ContainerDb(cache, "Redis", "Session store", "Phiên Guest và preview tạm")
    Container(worker, "Worker trong Agent", "BackgroundService", "Thử lại thu hồi phiên")
    Rel(ui, gw, "Bearer và cookie", "HTTPS")
    Rel(gw, api, "Chuyển tiếp")
    Rel(api, pg, "Khóa và commit")
    Rel(api, cache, "Đọc phiên và preview")
    Rel(worker, pg, "Nhận việc đã commit")
    Rel(worker, cache, "Xóa phiên cũ")
```

### 3.3. Ai quyết định điều gì?

| Dữ liệu | Nguồn quyết định | Khi nguồn không dùng được |
|---|---|---|
| Tài khoản nhận | Principal Bearer đã xác minh | 401 nếu token sai, dừng trước nhánh Guest |
| Cookie thuộc phiên nào | Session store Redis | Tạm ngừng nhận mới khi Redis lỗi. Không suy đoán từ IP |
| Phiên còn quyền và hội thoại thuộc ai | PostgreSQL primary | Không cấp quyền bằng cache cũ khi DB lỗi |
| Nội dung xác nhận | Snapshot preview ngắn hạn gắn với hai danh tính | Tạo preview mới và hỏi lại |
| Claim đã commit chưa | Biên nhận PostgreSQL theo uid và claimId | Hiển thị đang xác minh nếu chưa đọc được |
| Phiên Redis đã dọn chưa | Trạng thái tác vụ thu hồi | Thử lại độc lập. Không đảo ngược chuyển quyền đã commit |

## 4. Luồng nghiệp vụ đầu cuối

### 4.1. Đăng nhập và phát hiện lịch sử

```mermaid
sequenceDiagram
    actor U as Người dùng
    participant UI as Angular
    participant Auth as Auth Service
    participant API as Agent Service
    participant DB as PostgreSQL
    U->>UI: Đăng nhập từ trang chat
    UI->>Auth: Xác thực
    Auth-->>UI: Token có uid
    UI->>UI: Cô lập store Guest và giữ cookie HttpOnly
    UI->>API: GET /api/session với Bearer và cookie
    API->>DB: Kiểm tra Guest và sự tồn tại của lịch sử
    API-->>UI: User và hasClaimableGuestHistory
    UI->>API: Tải danh sách Personal
    opt Có lịch sử và cờ claim bật
        UI->>API: GET /api/guest/claim-preview
        API-->>UI: Số lượng và trạng thái đủ điều kiện
        UI-->>U: Hiện lời mời nhận lịch sử
    end
```

Gợi ý trong session chỉ phục vụ UI. Nếu không thể kiểm tra Redis, trả thông tin User bình thường và cho phép thử lại từ màn hình lịch sử. Không khẳng định dữ liệu đã mất. Session không thay thế kiểm tra tại POST.

### 4.2. Người dùng xác nhận

```mermaid
sequenceDiagram
    participant UI as Angular
    participant API as Agent Service
    participant R as Redis
    participant DB as PostgreSQL
    UI->>API: POST claim kèm xác nhận và khóa gửi
    API->>API: Kiểm tra Bearer, nguồn và cờ
    API->>R: Đọc phiên Guest và preview
    R-->>API: Định danh nguồn và tập đã xem
    API->>DB: Khóa, kiểm tra lại và chuyển owner
    alt Đủ tất cả điều kiện
        DB-->>API: Commit biên nhận và tác vụ thu hồi
        API->>R: Thử xóa phiên cũ và preview
        API-->>UI: 200, biên nhận và xóa cookie nguồn
        UI->>API: Tải lại session, danh sách và hội thoại đang mở
    else Có thay đổi hoặc không đủ quyền
        DB-->>API: Rollback
        API-->>UI: Mã lỗi và hành động tiếp theo
    end
```

Đăng nhập không phụ thuộc vào commit của claim. Khi người dùng đang xem một Guest conversation, UI giữ ID tham chiếu trong bộ nhớ phiên. Chỉ điều hướng lại khi API User xác minh quyền trên ID đó. Nếu không có quyền hoặc hội thoại không được nhận, mở danh sách cá nhân.

### 4.3. Bỏ qua và máy dùng chung

```mermaid
flowchart TD
    A["Lời mời sau đăng nhập"] --> B{"Người dùng chọn gì?"}
    B -->|Lưu| C["Xác nhận và POST"]
    B -->|Bỏ qua| D["Ẩn trong phiên đăng nhập hiện tại"]
    D --> E{"Mở lại trước khi hết hạn?"}
    E -->|Có| F["Lấy preview mới"]
    E -->|Không| G["Giữ hạn Guest ban đầu"]
    G --> H{"Đăng xuất hoặc đổi tài khoản?"}
    H -->|Có| I["Thu hồi phiên cũ và xóa dữ liệu hiển thị"]
    H -->|Không| J["Cleanup theo hạn Guest"]
```

Đề xuất thông báo khi bỏ qua trên máy dùng chung. “Lịch sử khách chưa được lưu. Khi bạn đăng xuất trên máy này, phiên khách sẽ đóng.” Nút bỏ qua không gọi claim, không xóa ngay dữ liệu và không gia hạn TTL. Khi tài khoản thay đổi, hủy preview, khóa hiển thị dữ liệu cũ và kết thúc phiên Guest liên quan trước khi cho tài khoản mới xem lời mời.

## 5. Mô hình trạng thái

### 5.1. Vòng đời Guest

```mermaid
stateDiagram-v2
    [*] --> active
    active --> claimed: Xác nhận và commit
    active --> revoked: Chủ động kết thúc phiên
    active --> expired: Đã qua hạn
    claimed --> [*]: Dọn bản ghi theo chính sách
    revoked --> [*]: Dọn khi an toàn
    expired --> [*]: Dọn khi an toàn
```

`expired` là trạng thái có trong constraint. Luồng hiện hành có thể phát hiện hết hạn bằng timestamp và xóa trực tiếp. Khi đọc phải xét cả thời gian lẫn status. Không dựa vào việc worker đã cập nhật chuỗi expired. Preview không đổi trạng thái Guest. Không ghi trạng thái trung gian claiming lên Guest vì có thể để lại phiên treo sau crash.

### 5.2. Vòng đời quyền sở hữu

| Thời điểm | guest_id | user_id | expires_at | Guest status | Chủ thể được đọc |
|---|---|---|---|---|---|
| Trước khi đăng nhập | G1 | NULL | T1 | active | G1 trước T1 |
| Sau preview | G1 | NULL | T1 | active | G1, qua đường Guest hợp lệ |
| Sau commit | NULL | U1 | NULL | claimed | U1 |
| Sau khi Redis đã dọn | NULL | U1 | NULL | claimed hoặc Guest đã dọn | U1 |

Ký hiệu G1, U1 và T1 dùng cho minh họa. Dữ liệu thật là UUID và timestamptz. Hai danh tính xuất hiện trong một request không cấp quyền cho User đọc lịch sử Guest qua API Personal trước khi nhận.

## 6. Xác thực kép và định tuyến

### 6.1. Hai bằng chứng cho hai quyền riêng biệt

```mermaid
flowchart TD
    A["Yêu cầu nhận mới"] --> B{"Bearer hợp lệ và đúng một uid?"}
    B -->|Không| C["401 yêu cầu đăng nhập"]
    B -->|Có| D{"Nguồn POST được phép?"}
    D -->|Không| E["403 từ chối"]
    D -->|Có| F{"Cookie còn phiên nguồn?"}
    F -->|Không| G["Không chuyển dữ liệu"]
    F -->|Có| H{"Preview khớp tài khoản và phiên?"}
    H -->|Không| I["Yêu cầu xem lại"]
    H -->|Có| J["Kiểm tra dưới khóa DB"]
```

Dùng xác thực Bearer tường minh cho các action claim. Chỉ đọc UUID ổn định từ principal sau khi xác thực. Resolver thông thường chọn User khi có Bearer, nên cần một adapter thứ hai đọc cookie Guest **chỉ cho thao tác nhận lịch sử**. Không chạy lại logic chọn actor để thay User bằng Guest.

| JWT | Cookie | Kết quả |
|---|---|---|
| Thiếu hoặc lỗi | Bất kỳ | 401, không tiết lộ cookie có tồn tại hay không |
| Hợp lệ, thiếu uid ổn định | Hợp lệ | 401 CHAT_USER_ID_REQUIRED, đăng nhập lại |
| Hợp lệ | Không có | Preview trả none. POST mới yêu cầu phiên Guest. GET biên nhận vẫn dùng được |
| Hợp lệ | Redis không truy cập được | Preview và nhận mới trả 503. Tra cứu kết quả đã commit độc lập |
| Hợp lệ | Còn Redis nhưng DB đã claimed hoặc revoked | Không thực hiện chuyển mới. Không tiết lộ tài khoản nào đã nhận |
| Hợp lệ | Phiên khác preview | Hủy ý định cũ, không tự đổi sang Guest mới |
| Hợp lệ | Hợp lệ, DB active | Tiếp tục kiểm tra tập dữ liệu, hạn, quota và consent |

**Giới hạn của bằng chứng.** Cookie chứng minh trình duyệt đang giữ phiên, không chứng minh người vừa đăng nhập là người đã nhập mọi câu hỏi trên máy dùng chung. Vì vậy preview mặc định chỉ hiện số lượng và hạn. Không gửi nội dung, tiêu đề, email hay dữ liệu tài khoản trước đó. Không tự hiện bản nháp Guest trong ô gửi của User.

### 6.2. Route YARP đề xuất

Thêm ba mục dưới Routes trong cả hai tệp cấu hình, giữ nguyên các route Guest cũ. Xác minh policy default trên từng môi trường chấp nhận đúng token của Auth. Agent vẫn tự xác thực khi request đến nội bộ.

```json
{
  "guest-claim-preview": {
    "ClusterId": "agent-service",
    "AuthorizationPolicy": "default",
    "Match": { "Path": "/api/guest/claim-preview", "Methods": ["GET"] }
  },
  "guest-claim-submit": {
    "ClusterId": "agent-service",
    "AuthorizationPolicy": "default",
    "Match": { "Path": "/api/guest/claim", "Methods": ["POST"] }
  },
  "guest-claim-receipt": {
    "ClusterId": "agent-service",
    "AuthorizationPolicy": "default",
    "Match": { "Path": "/api/guest/claims/{claimId:guid}", "Methods": ["GET"] }
  }
}
```

Đường dẫn thứ ba là phần mở rộng so với Unified Chat để xử lý mất ACK. Không mở catch-all cho toàn bộ guest. Giữ Authorization, Cookie, Origin, Idempotency-Key và Set-Cookie xuyên gateway. Tắt cache và retry tự động của proxy với POST này. Nếu có CORS, xử lý preflight theo cấu hình của gateway trước policy cho request thật.

### 6.3. Quy tắc phía trình duyệt và middleware

- Đề xuất chỉ nhận POST JSON từ giao diện Flex cùng origin hoặc origin nằm trong danh sách cấu hình theo môi trường. So khớp scheme, host, port. Với POST claim, từ chối Origin thiếu, null, trùng hoặc sai. Đây là yêu cầu chặt hơn middleware hiện tại. Kiểm thử qua reverse proxy trước khi bật.
- Không nhận JWT, token Guest hay preview trong query string. Không lấy uid, guestId, danh sách ID chuyển hoặc số lượng từ client. Không bật credentialed CORS cho nguồn tùy ý.
- Trả `Cache-Control: no-store, private` cho mọi kết quả kể cả lỗi. Cookie production dùng HTTPS và Secure. Xóa theo đúng EffectiveCookieName, Path và phạm vi domain đã đặt.
- Khi đổi tài khoản giữa preview và POST, server kiểm tra uid đã ràng buộc. UI cũng kiểm tra số phiên cục bộ. Chỉ dựa vào nút bị vô hiệu hóa sẽ không ngăn hai tab gửi cùng lúc.

## 7. API xem trước và ràng buộc xác nhận

### 7.1. Hợp đồng

```http
GET /api/guest/claim-preview HTTP/1.1
Authorization: Bearer <access-token>
Accept: application/json
```

Trình duyệt tự gửi cookie HttpOnly theo phạm vi cookie. Ví dụ trả về khi có hai hội thoại đủ điều kiện.

```json
{
  "state": "ready",
  "claimId": "43856490-fdc5-45c2-8a8a-d6bb5246abda",
  "conversationCount": 2,
  "availableSlots": 5,
  "guestExpiresAt": "2026-12-30T12:00:00Z",
  "confirmBefore": "2026-12-30T09:05:00Z",
  "consentVersion": "personal-all-v1"
}
```

| state | Điều kiện | UI |
|---|---|---|
| `none` | Không có phiên hợp lệ hoặc tập đủ điều kiện trống | Đóng lời mời. Không tạo claimId |
| `busy` | Có request pending hoặc streaming của Guest | Tạm khóa xác nhận, chờ và tải lại |
| `limit_exceeded` | Tập lớn hơn số chỗ trống | Hiển thị số lượng và số chỗ còn lại, cho quản lý hội thoại cá nhân |
| `ready` | Có tập hợp lệ, không bận, đủ chỗ | Hiển thị số lượng và tên tài khoản từ hồ sơ User hiện tại |

Các trạng thái trên trả HTTP 200 với trường state, conversationCount và các trường phù hợp. Chỉ ready có claimId sử dụng được. Không trả none khi DB hoặc Redis lỗi. Nếu feature tắt, UI ẩn lời mời và API nhận mới trả 403.

### 7.2. Snapshot phía server

```mermaid
flowchart TD
    A["Đọc trạng thái Guest và danh sách trong một snapshot"] --> B{"Có hội thoại hợp lệ?"}
    B -->|Không| C["none"]
    B -->|Có| D{"Có lượt đang chạy?"}
    D -->|Có| E["busy"]
    D -->|Không| F{"Đủ chỗ?"}
    F -->|Không| G["limit_exceeded"]
    F -->|Có| H["Lưu snapshot ngắn hạn ở Redis"]
    H --> I["Trả ready và claimId"]
```

Đọc nhất quán bằng một truy vấn tổng hợp hoặc transaction chỉ đọc REPEATABLE READ ngắn. Không giữ transaction trong lúc người dùng cân nhắc. Cấp claimId UUID ngẫu nhiên phía server. Ghi một cache tạm theo claimId với điều kiện chưa tồn tại và TTL hữu hạn. GET không thay đổi quyền, không giữ chỗ và không đánh dấu đã đồng ý.

| Thuộc tính nội bộ | Mục đích |
|---|---|
| claimId, uid, guestId | Gắn lời mời với đúng tài khoản và Guest |
| sessionKeyHash | Phân biệt cookie cũ và cookie thay thế. Chỉ lưu nội bộ trong thời gian cần thiết |
| issuedAt, confirmBefore, consentVersion | Ràng buộc thời gian và nội dung chấp thuận |
| items theo id tăng dần | Mỗi item gồm id, updated_at, last_sequence_no, expires_at |
| conversationCount | Đối chiếu số dòng sau UPDATE |

Đề xuất TTL của preview là giá trị nhỏ nhất trong 5 phút, thời gian còn lại của phiên Redis, thời gian còn lại của Guest trong DB và hạn gần nhất trong tập được nhận. Mốc 5 phút dùng để thử nghiệm. Nếu TTL không dương, không phát ready. So sánh timestamp nội bộ ở độ chính xác PostgreSQL, không chuyển vòng qua kiểu ngày của JavaScript.

**Ví dụ thay đổi nhưng số lượng giữ nguyên.** Preview chứa C1 và C2. Tab khác xóa C2 rồi tạo C3. Cả hai thời điểm đều có hai hội thoại. So sánh số lượng sẽ chuyển nhầm C3. So sánh tập ID và phiên bản sẽ trả 409 và yêu cầu xác nhận lại. Nếu sau này hỗ trợ sửa nội dung tin tại chỗ, mọi thao tác này phải tăng phiên bản hội thoại trong cùng transaction.

### 7.3. Lời xác nhận

> Bạn có 2 cuộc trò chuyện từ phiên khách trên trình duyệt này. Lưu cả hai vào tài khoản đang đăng nhập? Sau khi lưu, chỉ tài khoản này có thể mở chúng. Bạn không thể chuyển chúng trở lại phiên khách.

Hiển thị tên tài khoản đã xác minh cạnh nút “Lưu 2 cuộc trò chuyện”. Nút phụ “Bỏ qua”. Khi phiên bản lời xác nhận thay đổi, hủy preview cũ. Không tự gửi lại POST cho phiên bản nội dung mới.

## 8. API xác nhận, biên nhận và lỗi

### 8.1. Gửi một ý định nhận lịch sử

```http
POST /api/guest/claim HTTP/1.1
Authorization: Bearer <access-token>
Origin: https://app.example.test
Idempotency-Key: 43856490-fdc5-45c2-8a8a-d6bb5246abda
Content-Type: application/json

{"confirmed":true,"consentVersion":"personal-all-v1"}
```

Dùng claimId đã phát ở preview làm Idempotency-Key. Không tạo key mới khi retry cùng lần xác nhận. Ví dụ origin minh họa, phải dùng origin thực của ứng dụng. Từ chối body thiếu confirmed=true, có thuộc tính điều khiển owner hoặc phiên bản consent khác preview.

```json
{
  "claimId": "43856490-fdc5-45c2-8a8a-d6bb5246abda",
  "status": "claimed",
  "claimedCount": 2,
  "claimedAt": "2026-12-30T09:01:12.528Z",
  "replayed": false
}
```

HTTP 200 chỉ sau khi commit thành công hoặc tìm được biên nhận hợp lệ. Không chờ mọi lần retry Redis. Không trả raw cookie hoặc danh sách message. Khi trả kết quả sau commit gốc, server gửi lệnh xóa cookie của phiên đã nhận. Không gửi lệnh này khi chỉ đọc lại biên nhận để tránh xóa nhầm phiên mới.

### 8.2. Xác minh sau khi mất phản hồi

```http
GET /api/guest/claims/43856490-fdc5-45c2-8a8a-d6bb5246abda HTTP/1.1
Authorization: Bearer <access-token>
Accept: application/json
```

GET chỉ cần Bearer có đúng uid đích. Truy vấn theo cả claimId và uid trên primary. Trả 200 với claimId, status, claimedCount và claimedAt nếu đã commit. Trả cùng 404 cho không tồn tại, chưa commit, đã hết thời gian lưu biên nhận hoặc thuộc User khác. Không cung cấp API tìm biên nhận bằng Guest ID.

```mermaid
sequenceDiagram
    participant UI as Angular
    participant API as Agent API
    participant DB as PostgreSQL
    UI->>API: POST với khóa K
    API->>DB: Commit chuyển quyền và biên nhận K
    DB-->>API: Thành công
    API--xUI: Mất phản hồi
    UI->>API: GET biên nhận K với cùng tài khoản
    API->>DB: Tìm theo uid và K
    alt Đã có biên nhận
        API-->>UI: 200 claimed
        UI->>UI: Làm mới danh sách Personal
    else Chưa quan sát được
        API-->>UI: 404
        UI->>UI: Chờ ngắn và kiểm tra lại có giới hạn
    end
```

404 ngay sau timeout chưa chứng minh rollback vì transaction có thể đang chạy. Ví dụ kiểm tra sau 1, 2 và 4 giây kèm độ lệch ngẫu nhiên. Nếu vẫn chưa rõ, tải lại session và danh sách, hiển thị “Chưa xác minh được kết quả”. Chỉ thử lại POST cùng khóa khi còn đúng phiên, đúng tài khoản và preview còn hiệu lực. Khi đã mất cookie, dùng đường đọc kết quả. Không lấy Guest từ claimId để tái tạo quyền.

### 8.3. Quy tắc idempotency

| Trạng thái kiểm tra | Kết quả |
|---|---|
| Đúng uid, cùng khóa đã commit, cùng loại consent | Trả 200 replayed=true, không ghi lại và không cần cookie để đọc biên nhận |
| Cùng khóa đã commit nhưng phiên bản consent khác | 409 CLAIM_KEY_CONFLICT với đúng owner |
| Khóa thuộc User khác | Cùng phản hồi không khả dụng như khóa không hợp lệ, không tiết lộ owner |
| Hai khóa khác nhau cùng Guest, cùng User | Khóa thắng tạo biên nhận. Với khóa thứ hai, báo nguồn không còn khả dụng và tải lại Personal. Không suy đoán hai preview có cùng tập từ số lượng |
| Cùng Guest, hai tài khoản | Chỉ tài khoản thắng được quyền đọc. Tài khoản còn lại không nhận số lượng hoặc ID biên nhận thắng |

Tra cứu replay sau khi kiểm tra Bearer, origin và schema nhưng trước khi phụ thuộc phiên Redis đã bị thu hồi. Khi cờ nhận mới tắt, duy trì GET biên nhận cho kết quả cũ. Không dùng replay để thay đổi owner, gửi lại Set-Cookie hay khôi phục hội thoại đã bị User xóa.

### 8.4. Chuẩn hóa lỗi

```json
{
  "code": "GUEST_CLAIM_CHANGED",
  "message": "Lịch sử khách đã thay đổi. Vui lòng xem lại trước khi lưu.",
  "retryable": false,
  "nextAction": "refreshPreview"
}
```

| HTTP | Mã đề xuất | Cách xử lý |
|---|---|---|
| 400 | CLAIM_CONFIRMATION_REQUIRED, IDEMPOTENCY_KEY_REQUIRED | Kiểm tra thao tác xác nhận hoặc định dạng UUID |
| 401 | ACCESS_TOKEN_EXPIRED, CHAT_USER_ID_REQUIRED | Xác minh lại User. Không dùng Guest thay thế |
| 401 | GUEST_SESSION_EXPIRED | Chỉ đóng luồng nhận. Giữ phiên User và danh sách cá nhân |
| 403 | CSRF_ORIGIN_INVALID, GUEST_CLAIM_DISABLED | Dừng, không tự thử lại |
| 404 | CLAIM_RECEIPT_NOT_FOUND | Áp dụng quy trình xác minh kết quả, không đoán chủ sở hữu |
| 409 | GUEST_CLAIM_BUSY | Chờ lượt Guest kết thúc, tải preview mới |
| 409 | GUEST_CLAIM_CHANGED, CLAIM_KEY_CONFLICT | Bỏ preview cũ, không chuyển ngầm |
| 409 | CHAT_CONVERSATION_LIMIT | Giữ Guest, cho giải phóng chỗ và xem lại |
| 410 | CLAIM_PREVIEW_UNAVAILABLE | Preview hết hạn, không khớp hoặc không còn nguồn. Kiểm tra lại session |
| 429 | CLAIM_RATE_LIMITED | Tôn trọng Retry-After, không tạo preview liên tục |
| 503 | CLAIM_STORE_UNAVAILABLE, CLAIM_LOCK_TIMEOUT | Khi chắc chắn chưa commit, thử lại có giới hạn bằng khóa cũ |
| 503 | CLAIM_OUTCOME_UNKNOWN | Tra biên nhận trước mọi hành động ghi tiếp |

Không cho interceptor chung đăng xuất User chỉ vì mã GUEST_SESSION_EXPIRED. Phân biệt lỗi danh tính chính, lỗi nguồn Guest và lỗi kết nối. Thông báo ra ngoài không chứa stack trace, token, SQL hay ID người nhận khác.

## 9. Thiết kế dữ liệu PostgreSQL

### 9.1. Quan hệ

```mermaid
erDiagram
    GUESTS o|--o{ CHAT_CONVERSATIONS : owns_before
    USERS o|--o{ CHAT_CONVERSATIONS : owns_after
    CHAT_CONVERSATIONS ||--o{ CHAT_MESSAGES : retains
    CHAT_CONVERSATIONS ||--o{ CHAT_AI_REQUESTS : retains
    CHAT_AI_REQUESTS o|--o| CHAT_AI_USAGE : records
    GUESTS o|--o| CHAT_GUEST_CLAIMS : source
    USERS ||--o{ CHAT_GUEST_CLAIMS : receives
    CHAT_GUEST_CLAIMS ||--o| CHAT_CLAIM_REVOCATIONS : schedules
    USERS ||--o| CHAT_USER_GUARDS : serializes
```

Các quan hệ User là liên kết logic qua UUID Personal. Bản ghi Guest có thể được cleanup trước khi biên nhận tới hạn xóa nên không tạo FK cascade từ Guest tới biên nhận. Biên nhận lưu kết quả tại thời điểm chuyển, không phải danh sách quyền truy cập hiện hành.

### 9.2. Sử dụng bảng hiện tại

| Bảng | Thay đổi trong transaction | Giữ nguyên |
|---|---|---|
| guests | status thành claimed, claimed_by_user_id thành uid đích | id, created_at, expires_at ban đầu |
| chat_conversations | user_id thành uid đích, guest_id và expires_at thành NULL, updated_at thành thời điểm chuyển | id, title, summary, created_at, last_sequence_no |
| chat_messages | Không cập nhật | request_id, sequence_no, role, content, status, thời gian |
| chat_ai_requests | Không cập nhật | actor_type=guest, actor_id, model, client_message_id, trạng thái cuối |
| chat_ai_usage | Không cập nhật | Liên kết request, token và chi phí ban đầu |

Đổi updated_at khiến các hội thoại vừa nhận lên đầu danh sách. Khi cùng timestamp, sắp xếp ổn định theo id giảm dần như Authenticated Chat. Nếu sản phẩm cần giữ thứ tự hoạt động cũ, phải bổ sung thời điểm chuyển riêng và thay đổi quy tắc sắp xếp trước khi phát hành.

### 9.3. Changeset bổ sung đề xuất

Dùng changeset mới trong `flex-database`, theo release đang mở lúc triển khai. Không chỉnh FLX060 đã áp dụng. DDL minh họa giả định chưa có cơ chế tương đương trong lần refactor Unified Chat.

```sql
CREATE TABLE chat_guest_claims (
    claim_id UUID PRIMARY KEY,
    guest_id UUID NOT NULL UNIQUE,
    user_id UUID NOT NULL,
    claimed_count INTEGER NOT NULL CHECK (claimed_count > 0),
    consent_version VARCHAR(64) NOT NULL,
    claimed_at TIMESTAMPTZ NOT NULL,
    retain_until TIMESTAMPTZ NOT NULL,
    CHECK (retain_until > claimed_at)
);

CREATE INDEX ix_chat_guest_claims_retention
    ON chat_guest_claims (retain_until);

CREATE TABLE chat_claim_revocations (
    claim_id UUID PRIMARY KEY REFERENCES chat_guest_claims(claim_id)
        ON DELETE RESTRICT,
    session_key_hash VARCHAR(64) NOT NULL,
    session_expires_at TIMESTAMPTZ NOT NULL,
    available_at TIMESTAMPTZ NOT NULL,
    lease_until TIMESTAMPTZ,
    lease_id UUID,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    last_error_code VARCHAR(64),
    CHECK ((lease_id IS NULL) = (lease_until IS NULL))
);

CREATE INDEX ix_chat_claim_revocations_due
    ON chat_claim_revocations (available_at, claim_id);

CREATE TABLE chat_user_guards (
    user_id UUID PRIMARY KEY
);
```

- Biên nhận chỉ tồn tại cho transaction thành công. Không dùng trạng thái pending trong bảng này. Trạng thái chờ xác minh ở UI biểu thị điều client chưa biết.
- Bảng thu hồi là hàng đợi bền vững cùng DB, mỗi claim tối đa một việc. Lưu phần định vị key Redis đã băm theo session store hiện tại trong thời gian ngắn nhất. Không lưu token gốc. Giới hạn quyền đọc, không xuất giá trị này vào log. Xóa hàng khi hoàn tất.
- Guard là một dòng ổn định trên mỗi User để tuần tự hóa các thao tác làm tăng số hội thoại. Nếu Authenticated Chat đã có cơ chế tương đương, tái sử dụng cùng cơ chế. Hai khóa khác nhau cho create và claim sẽ làm mất bảo đảm giới hạn.
- Thời gian giữ biên nhận phải bao phủ cửa sổ retry, thời gian còn lại của phiên Guest và đối soát vận hành. Không xóa khi còn việc chưa hoàn thành. Chính sách lưu UUID liên kết Guest với tài khoản cần được phê duyệt trước production.

### 9.4. Kiểm tra dữ liệu trước khi mở tính năng

```sql
SELECT status, count(*) AS inconsistent_rows
FROM guests
WHERE (status = 'claimed' AND claimed_by_user_id IS NULL)
   OR (status <> 'claimed' AND claimed_by_user_id IS NOT NULL)
GROUP BY status;

SELECT count(*) AS invalid_guest_expiry
FROM chat_conversations
WHERE guest_id IS NOT NULL AND expires_at IS NULL;

SELECT count(*) AS orphaned_active_owner
FROM chat_conversations c
JOIN guests g ON g.id = c.guest_id
WHERE g.status = 'claimed' AND c.expires_at > clock_timestamp();
```

Dừng bật cờ nếu có dữ liệu không giải thích được. Không tự suy ra chủ sở hữu từ email, title, tên hoặc ID số. Không áp dụng UUID mới lên account đã có lịch sử User trước khi đối soát định danh.

## 10. Transaction chuyển quyền chi tiết

### 10.1. Thứ tự khóa dùng chung

```mermaid
flowchart TD
    A["Khóa Guest nguồn"] --> B["Khóa guard của User đích"]
    B --> C["Khóa hội thoại Guest theo id tăng dần"]
    C --> D["Đọc lại request và kiểm tra sức chứa"]
    D --> E{"Tập dữ liệu còn khớp?"}
    E -->|Không| F["Rollback toàn bộ"]
    E -->|Có| G["Đổi owner và trạng thái Guest"]
    G --> H["Ghi biên nhận và việc thu hồi"]
    H --> I["Commit"]
```

Đề xuất READ COMMITTED kèm khóa tường minh và các truy vấn kiểm tra **sau khi lấy khóa**. Đọc primary. Khóa dòng hiện có không ngăn INSERT hội thoại mới, vì vậy mọi writer Guest phải cùng khóa Guest cha. Tương tự, mọi writer làm tăng số hội thoại User phải cùng giữ guard. Không chờ Redis, HTTP hoặc người dùng trong lúc giữ khóa.

| Đường ghi | Khóa theo thứ tự |
|---|---|
| Claim | Guest → User guard → các hội thoại nguồn theo UUID tăng dần |
| Tạo hội thoại Guest hoặc lượt Guest đầu tiên | Guest → hội thoại nếu đã tồn tại → request |
| Đổi tên, xóa hoặc gửi tiếp với Guest | Guest → hội thoại → request nếu cần |
| Tạo hội thoại Personal, kể cả câu đầu với ID null | User guard → hội thoại → request |
| Gửi tiếp vào Personal | Hội thoại thuộc User → request |
| Thu hồi Guest | Guest → cập nhật có điều kiện |
| Cleanup | Guest → hội thoại trong Guest đó, bỏ qua hàng đang khóa |
| Finalizer AI | Nếu cần cả hai thì hội thoại → request. Không lấy ngược Guest hoặc guard sau đó |

### 10.2. Bước 1 — xác minh và khóa nguồn

Trước transaction, kiểm tra uid, consent, cookie Redis và snapshot, lưu lại kết quả trong bộ nhớ của request. Đặt timeout ngắn cho giai đoạn DB. Các tham số bắt đầu bằng @ do lớp truy cập dữ liệu bind, không nội suy chuỗi.

```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '5s';

SELECT id, status, claimed_by_user_id, expires_at
FROM guests
WHERE id = @guest_id
FOR UPDATE;
```

Nếu không có dòng, không tạo Guest thay thế. Khi status đã claimed, tra biên nhận theo cả uid và claimId để xử lý retry rồi kết thúc transaction. Nếu không khớp, trả 410 chung. Khi status khác active hoặc đã hết hạn, từ chối. Không tiếp tục chỉ vì Redis từng báo active.

### 10.3. Bước 2 — khóa sức chứa và tập nguồn

```sql
INSERT INTO chat_user_guards (user_id) VALUES (@uid)
ON CONFLICT (user_id) DO NOTHING;

SELECT user_id FROM chat_user_guards
WHERE user_id = @uid
FOR UPDATE;

SELECT id, updated_at, last_sequence_no, expires_at
FROM chat_conversations
WHERE guest_id = @guest_id AND user_id IS NULL
ORDER BY id
FOR UPDATE;

SELECT clock_timestamp() AS decision_at;
```

Tại thời điểm đã có đủ khóa, dùng decision_at từ đồng hồ DB thay vì thời điểm BEGIN. Phiên có thể hết hạn trong lúc chờ khóa. Kiểm tra hạn JWT, phiên nguồn, preview và từng hội thoại tại thời điểm này. Hạn JWT lấy từ kết quả xác thực Bearer, truyền riêng vào thao tác chuyển. Nếu JWT hoặc phiên nguồn đã hết hạn trả 401 tương ứng. Nếu chỉ preview hết hạn trả 410. Chỉ giữ các ID có expires_at lớn hơn decision_at. Nếu expires_at NULL ở hội thoại Guest, dừng và báo bất nhất dữ liệu. Chuẩn bị tập để so khớp sau bước kiểm tra busy. Không đưa các hàng đã hết hạn vào UPDATE.

Phiên bản đầu giả định số hội thoại một Guest có giới hạn nhỏ được kiểm soát khi tạo. Nếu phát hiện số hàng vượt ngưỡng an toàn đã cấu hình, không chuyển từng lô phá vỡ tính nguyên tử. Điều tra và xử lý riêng.

### 10.4. Bước 3 — từ chối khi đang bận hoặc vượt hạn mức

```sql
SELECT EXISTS (
    SELECT 1
    FROM chat_ai_requests r
    JOIN chat_conversations c ON c.id = r.conversation_id
    WHERE c.guest_id = @guest_id
      AND r.status IN ('pending', 'streaming')
) AS has_active_generation;

SELECT count(*) AS current_count
FROM chat_conversations
WHERE user_id = @uid AND guest_id IS NULL;
```

Kiểm tra tất cả hội thoại thuộc Guest, kể cả hội thoại vừa hết hạn nhưng có lượt chưa chốt. Nếu bận, rollback và trả GUEST_CLAIM_BUSY. Khi không bận, so khớp tập ID, updated_at, last_sequence_no và expires_at dưới khóa với snapshot. Nếu tập trống hoặc thay đổi, rollback và trả GUEST_CLAIM_CHANGED. Nếu current_count + số hội thoại sẽ chuyển lớn hơn maxConversations theo policy server, rollback. Khi bằng giới hạn thì cho phép. Hai tham số timeout ở trên là ví dụ thử nghiệm, cần đo trên dữ liệu thực.

### 10.5. Bước 4 — đổi owner và đóng Guest

```sql
UPDATE chat_conversations
SET user_id = @uid,
    guest_id = NULL,
    expires_at = NULL,
    updated_at = @decision_at
WHERE guest_id = @guest_id
  AND user_id IS NULL
  AND id = ANY(@eligible_ids)
  AND expires_at > @decision_at
RETURNING id;
```

@eligible_ids là mảng UUID do server tính dưới khóa. Yêu cầu số phần tử dương, không lặp. So sánh tập ID RETURNING với tập đã chốt, không phụ thuộc thứ tự trả về. Nếu sai dù chỉ một dòng, rollback cả transaction.

```sql
UPDATE guests
SET status = 'claimed', claimed_by_user_id = @uid
WHERE id = @guest_id
  AND status = 'active'
  AND claimed_by_user_id IS NULL
  AND expires_at > @decision_at
RETURNING id;
```

Phải trả đúng một hàng. Không chạy UPDATE chat_messages hoặc chat_ai_requests. Các cuộc đã hết hạn còn guest_id tiếp tục thuộc diện cleanup. Worker không được xóa Guest cha trước khi xử lý các hàng con vì FK có cascade.

### 10.6. Bước 5 — ghi biên nhận và công việc hậu xử lý

```sql
INSERT INTO chat_guest_claims
    (claim_id, guest_id, user_id, claimed_count, consent_version,
     claimed_at, retain_until)
VALUES
    (@claim_id, @guest_id, @uid, @moved_count, @consent_version,
     @decision_at, @retain_until);

INSERT INTO chat_claim_revocations
    (claim_id, session_key_hash, session_expires_at, available_at)
VALUES
    (@claim_id, @session_key_hash, @session_expires_at, @decision_at);

COMMIT;
```

Bất kỳ lỗi nào trước COMMIT đều dẫn đến rollback. Nếu unique conflict, rollback trước rồi đọc biên nhận bằng giao dịch mới theo uid. Chỉ trả thành công nếu đúng ý định đã commit. Không dùng ON CONFLICT DO NOTHING cho biên nhận rồi vẫn chuyển dữ liệu. Khi mất kết nối ngay lúc commit, dùng đường xác minh ở mục 8.2.

**Điểm quyết định** là transaction commit. Trước đó, mọi lỗi phải giữ nguyên owner. Sau đó, lỗi gửi response, lỗi Redis, đóng trình duyệt hoặc hủy HTTP không được chuyển dữ liệu trở lại Guest.

## 11. Phân tích tranh chấp và nhất quán

### 11.1. Gửi tin cùng lúc với claim

```mermaid
sequenceDiagram
    participant A as Tab Guest
    participant DB as PostgreSQL
    participant B as Tab User
    A->>DB: Khóa G1 để tạo lượt
    B->>DB: Xin khóa G1 và chờ
    A->>DB: Ghi R1 pending và commit
    DB-->>B: Cấp khóa G1
    B->>DB: Đọc request đang chạy
    DB-->>B: R1 pending
    B->>DB: Rollback
    B->>B: Hiển thị GUEST_CLAIM_BUSY
```

Nếu claim thắng trước, CreateTurnAsync phải khóa lại Guest, thấy claimed và dừng trước khi ghi. Hoàn reservation đã giữ theo request ID đúng một lần. Không tự gửi câu cũ dưới actor User. Nếu lượt hoàn tất trước khi claim kiểm tra, last_sequence_no đã thay đổi nên yêu cầu preview mới.

Quy ước ưu tiên lỗi khi nhiều điều kiện cùng sai là kiểm tra quyền trước, sau đó kiểm tra generation đang chạy, rồi so khớp snapshot và sức chứa. Nhờ vậy UI có thể hiển thị chờ khi vừa có tin mới vừa có lượt đang chạy.

### 11.2. Hai tài khoản tranh cùng một phiên

```mermaid
sequenceDiagram
    participant A as User A
    participant DB as PostgreSQL
    participant B as User B
    A->>DB: Khóa Guest
    B->>DB: Chờ cùng hàng Guest
    A->>DB: Chuyển tập hợp lệ về A và commit
    DB-->>B: Trạng thái đã claimed
    B->>DB: Kết thúc mà không thay đổi
    DB-->>A: Biên nhận của A
    B->>B: Đóng lời mời và tải lại phiên B
```

Một phiên Guest không trao quyền cho hai tài khoản. Nếu hai tab cùng uid dùng cùng claimId, trả cùng biên nhận sau khi giao dịch đầu hoàn tất. Nếu hai tài khoản dùng cùng claimId, UID trong snapshot chỉ cho phép một tài khoản đi tới bước khóa.

### 11.3. Hai Guest khác nhau cùng đổ vào một tài khoản

Ví dụ U1 có 98/100 hội thoại. G1 có hai và G2 có một. Hai preview riêng đều có thể hợp lệ tại thời điểm đọc.

| Thời điểm | Transaction G1 | Transaction G2 |
|---|---|---|
| T1 | Khóa Guest G1 và guard U1 | Khóa G2, chờ guard U1 |
| T2 | Đếm 98 và chuyển hai | Chưa được đếm quyết định |
| T3 | Commit, đủ 100 | Nhận guard, truy vấn lại thấy 100 |
| T4 | Kết thúc | Rollback với CHAT_CONVERSATION_LIMIT |

Nếu G2 thắng trước, G1 phải giữ nguyên cả hai hội thoại. Không tự chọn một hội thoại để lấp chỗ còn lại. Đường tạo mới Personal cũng cần guard, kể cả khi chat stream tự tạo hội thoại đầu.

### 11.4. Logout, thu hồi và cleanup

```mermaid
flowchart TD
    A["Claim, revoke và cleanup cùng gặp G1"] --> B{"Ai giữ khóa Guest trước?"}
    B -->|Claim| C["Đổi owner và ghi claimed"]
    B -->|Revoke| D["Đổi active thành revoked"]
    B -->|Cleanup| E["Kiểm tra lại thời hạn và lượt active"]
    C --> F["Revoke muộn không ghi đè"]
    D --> G["Claim muộn bị từ chối"]
    E --> H{"Đã hết hạn và không bận?"}
    H -->|Có| I["Dọn dữ liệu Guest đủ điều kiện"]
    H -->|Không| J["Bỏ qua đến lần sau"]
```

Đường thu hồi chủ động cần đổi thứ tự hiện tại. Giải quyết cookie để lấy Guest, chốt DB theo điều kiện, rồi xóa Redis. Nếu DB tạm lỗi, không báo đã thu hồi server thành công. Trình duyệt vẫn dọn UI và xử lý cookie theo chính sách logout.

```sql
UPDATE guests SET status = 'revoked'
WHERE id = @guest_id
  AND status = 'active'
  AND claimed_by_user_id IS NULL
RETURNING id;
```

Logout JWT và thu hồi Guest là hai hành vi khác nhau. Nếu request claim đã được chấp nhận và commit thắng, đăng xuất chỉ kết thúc phiên. Nếu cần thu hồi JWT tức thời trên mọi thiết bị, áp dụng cơ chế phiên server của Authenticated Chat trước khi cam kết.

### 11.5. Cleanup có điều kiện

Thay cách chọn hội thoại trước bằng xử lý theo Guest. Trong một transaction ngắn chọn Guest đến hạn hoặc có hội thoại đến hạn, dùng FOR UPDATE SKIP LOCKED theo ID. Bỏ qua Guest đang có lượt active để luồng recovery có thể chốt. Xóa từng nhóm hội thoại vẫn mang guest_id và đã hết hạn. Chỉ xóa Guest khi đã tới hạn và không còn hàng con.

```sql
DELETE FROM chat_conversations
WHERE guest_id = @locked_guest
  AND user_id IS NULL
  AND expires_at IS NOT NULL
  AND expires_at <= @cutoff
  AND NOT EXISTS (
      SELECT 1 FROM chat_ai_requests r
      WHERE r.conversation_id = chat_conversations.id
        AND r.status IN ('pending', 'streaming')
  );

DELETE FROM guests g
WHERE g.id = @locked_guest AND g.expires_at <= @cutoff
  AND NOT EXISTS (
      SELECT 1 FROM chat_conversations c WHERE c.guest_id = g.id
  );
```

Hai lệnh trên chạy sau bước khóa Guest. Dữ liệu đã chuyển có guest_id NULL nên không khớp. Test cả nhánh PostgreSQL thực và nhánh repository dùng cho kiểm thử. Không dùng kết quả in-memory để chứng minh hành vi khóa.

## 12. Redis, thu hồi phiên và phục hồi sau commit

### 12.1. Phân loại key

| Key | Nguồn | Khi claim thành công |
|---|---|---|
| `guest:session:{tokenHash}` | Session store hiện tại, dấu ngoặc biểu thị biến | Xóa đúng key của phiên nguồn |
| `chat:claim:preview:{claimId}` | Đề xuất | Xóa preview hiện tại. Preview khác tự hết TTL và luôn phải qua DB |
| `chat:claim:rate:user:{uid}` | Đề xuất | Hết hạn theo cửa sổ giới hạn, không reset bằng claim |
| `chat:claim:rate:guest:{guestId}` | Đề xuất | Giữ tới cuối cửa sổ |
| Khóa quota Guest và User | Theo Unified Chat | Không cộng, trừ hoặc chuyển số dư khi nhận lịch sử |

Không dùng Redis lock làm cam kết chuyển quyền. Khi Redis phục hồi từ bản sao cũ, session có thể xuất hiện lại. Guest đã claimed, revoked, hết hạn hoặc thiếu hàng DB phải bị từ chối dù cache trả active. Áp dụng kiểm tra cho GET session, list, detail, messages, quota, stop, replay và toàn bộ đường ghi Guest.

### 12.2. Tác vụ thu hồi bền vững

```mermaid
sequenceDiagram
    participant API as Agent API
    participant DB as PostgreSQL
    participant W as Worker
    participant R as Redis
    API->>DB: Commit owner và việc thu hồi
    API->>R: Thử xóa nhanh sau commit
    alt Xóa nhanh thành công
        API->>DB: Xóa việc chưa có worker giữ
    else Redis lỗi hoặc API chết
        W->>DB: Nhận việc bằng lease ngắn
        W->>R: Xóa đúng key phiên nguồn
        alt Đã xóa hoặc không còn key
            W->>DB: Hoàn tất bằng lease_id
        else Redis chưa sẵn sàng
            W->>DB: Đặt thời gian thử lại
        end
    end
```

Đường nhanh có thể bỏ qua nếu tải cao. Mỗi lần chạy worker dùng token lease mới. Chọn việc trong một transaction ngắn và commit trước khi gọi Redis.

```sql
WITH due AS (
    SELECT claim_id
    FROM chat_claim_revocations
    WHERE available_at <= clock_timestamp()
      AND (lease_until IS NULL OR lease_until <= clock_timestamp())
    ORDER BY available_at, claim_id
    LIMIT @batch_size
    FOR UPDATE SKIP LOCKED
)
UPDATE chat_claim_revocations AS v
SET lease_id = @lease_id,
    lease_until = clock_timestamp() + @lease_duration,
    attempts = attempts + 1
FROM due
WHERE v.claim_id = due.claim_id
RETURNING v.claim_id, v.session_key_hash, v.session_expires_at, v.attempts;
```

Khi hoàn tất, DELETE theo cả claim_id và lease_id. Khi lỗi, UPDATE cùng điều kiện để xóa lease và dời available_at với backoff có jitter. Không lưu nội dung exception chứa key. Worker chết sau khi xóa Redis nhưng trước khi ghi DB sẽ lặp DEL an toàn. Khi hết hạn tự nhiên, chỉ đánh dấu hoàn thành nếu chắc chắn phiên không thể được dùng lại theo TTL và điều kiện DB. Cảnh báo backlog kéo dài, không bỏ im lặng sau lần thử cuối.

### 12.3. Cookie giữa nhiều tab

Cookie cùng origin dùng chung giữa các tab. Set-Cookie xóa theo tên, không có cơ chế so sánh giá trị cũ tại trình duyệt. Response claim chậm có thể xóa cookie của phiên mới cùng tên. Chặn tạo Guest mới khi thao tác chuyển đang chờ trong cùng trình duyệt, phát sự kiện liên tab và đọc lại session trước khi mở Guest mới. Không gửi cookie xóa khi replay hoặc khi GET biên nhận. Nếu vẫn có race ngoài kiểm soát, quyền DB vẫn đúng nhưng người dùng có thể cần tạo lại phiên. Đây là giới hạn cần kiểm thử trên trình duyệt thực.

## 13. Ma trận lỗi theo mốc commit

| Điểm lỗi | Trạng thái có thể quan sát | Hành động an toàn |
|---|---|---|
| Redis lỗi trước preview | Chưa có ý định | Giữ User, cho thử lại khi phục hồi |
| Preview bị evict trước POST | Không có snapshot so sánh | 410, xem trước lại |
| Hết thời gian chờ khóa | Chưa ghi hoặc đã rollback | 503 có giới hạn retry, xác minh biên nhận nếu còn nghi ngờ |
| Lỗi sau khi UPDATE một phần | Transaction chưa commit | Rollback cả owner và Guest |
| Ghi biên nhận hoặc việc thu hồi lỗi | Không được commit phần còn lại | Rollback toàn bộ |
| Kết nối DB đứt trong COMMIT | Chưa biết kết quả | Đọc primary theo claimId và uid |
| API chết sau commit trước khi xóa Redis | User đã có quyền | Worker xử lý. Gọi lại GET để xác nhận |
| Redis đã xóa nhưng response bị mất | Không còn phiên Guest | Tra biên nhận bằng JWT, tải Personal |
| Client nhận 200 rồi tải danh sách lỗi | Quyền đã chuyển | Thông báo đã lưu, thử lại GET danh sách |
| User xóa một hội thoại sau claim | Số hội thoại hiện tại giảm | Biên nhận vẫn ghi số đã nhận, không tạo lại bản đã xóa |
| Pod cũ còn xử lý Guest trong rollout | Có thể không kiểm tra DB đầy đủ | Không bật claim trước khi mọi pod cũ đã ngừng nhận traffic |

### Cây quyết định khi chưa biết kết quả

```mermaid
flowchart TD
    A["Client mất ACK"] --> B{"Còn đúng tài khoản?"}
    B -->|Không| C["Xóa trạng thái hiển thị cũ"]
    B -->|Có| D["GET biên nhận theo khóa cũ"]
    D --> E{"Đã tìm thấy?"}
    E -->|Có| F["Tải lịch sử Personal"]
    E -->|Chưa| G{"Còn trong cửa sổ kiểm tra?"}
    G -->|Có| H["Chờ ngắn rồi kiểm tra lại"]
    H --> D
    G -->|Không| I["Đọc lại session và yêu cầu thao tác rõ ràng"]
```

## 14. So sánh các phương án và giới hạn bảo đảm

| Phương án | Lợi ích | Chi phí và quyết định |
|---|---|---|
| UPDATE owner trong cùng DB | ID giữ nguyên, kiểm tra nguyên tử, số dòng ghi theo số hội thoại | Chọn cho Guest hiện tại với lịch sử có giới hạn |
| Sao chép toàn bộ message và request | Có thể duy trì hai bản độc lập | Tăng dung lượng và nguy cơ nhân đôi chi phí hoặc bỏ sót xóa dữ liệu. Không chọn |
| Chuyển từng hội thoại theo lô | Giảm độ dài một transaction khi tập rất lớn | Có trạng thái chuyển dở và cần giao thức resume. Chỉ đánh giá khi phạm vi thay đổi |
| Xóa Redis trước khi ghi DB | Cắt phiên nhanh | DB rollback làm mất đường chứng minh Guest. Không chọn |
| Commit DB rồi xóa Redis không có worker | Ít thành phần | Crash để lại phiên cũ tới TTL. Chọn thêm tác vụ bền vững để vận hành kiểm chứng được |

Bảo đảm của thiết kế là tối đa một lần chuyển quyền thành công cho mỗi Guest trong DB. HTTP có thể được gửi nhiều lần và thao tác xóa Redis có thể chạy nhiều lần. Không có transaction phân tán giữa trình duyệt, PostgreSQL và Redis. Nếu sau này tách dữ liệu Guest và User sang hai database khác nhau, cần thiết kế lại quy trình chuyển giao và phục hồi trước khi tái sử dụng các giả định trên.

## 15. Tích hợp Angular và trải nghiệm nhiều tab

### 15.1. Máy trạng thái giao diện

```mermaid
stateDiagram-v2
    [*] --> Hidden
    Hidden --> Loading: Có gợi ý hoặc chủ động mở
    Loading --> Hidden: Không có dữ liệu
    Loading --> Ready: Có preview
    Loading --> Blocked: Bận hoặc hết chỗ
    Loading --> Error: Không đọc được
    Ready --> Dismissed: Bỏ qua
    Ready --> Submitting: Xác nhận
    Ready --> Loading: Hết hạn preview
    Blocked --> Loading: Kiểm tra lại
    Submitting --> Syncing: Đã commit
    Submitting --> Verifying: Mất phản hồi
    Submitting --> Error: Bị từ chối
    Verifying --> Syncing: Có biên nhận
    Verifying --> Error: Chưa xác minh được
    Syncing --> Done: Đã tải lịch sử
    Syncing --> SyncPending: Tải danh sách lỗi
    SyncPending --> Syncing: Chỉ thử lại đọc
    Dismissed --> Loading: Mở lại
    Error --> Loading: Xem lại
    Done --> Hidden: Kết thúc
```

Từ mọi trạng thái, đổi tài khoản hoặc logout tăng epoch, hủy subscription, xóa snapshot, đóng hộp thoại và bỏ callback cũ. Hủy HTTP ở client không bảo đảm transaction server đã rollback. Nếu cùng tài khoản đăng nhập lại, đọc lịch sử từ server.

### 15.2. Trách nhiệm phía frontend

| Thành phần đề xuất | Trách nhiệm |
|---|---|
| ChatSessionStore | Nguồn uid đã kiểm tra, auth epoch, cờ, khả năng mở lời mời |
| GuestClaimApiService | GET preview, POST xác nhận, GET biên nhận, phân biệt lỗi User với Guest |
| GuestClaimFacade | Chống double-click, điều phối xác nhận và xác minh, quản lý timeout |
| GuestClaimDialog | Hiển thị số cuộc trò chuyện, tên tài khoản, cảnh báo máy dùng chung, hai nút riêng |
| ConversationStore | Hủy các response Guest cũ, xóa cache Guest, nạp lại trang đầu và chi tiết bằng quyền User |
| ChatStreamClient | Theo dõi lượt đang chạy, không phát lại prompt sau khi nhận lịch sử |

Ví dụ gọi API trong Angular. Endpoint dùng cùng origin. Interceptor hiện hành hoặc adapter xác thực chung phải gắn Bearer cho ba route claim, kể cả khi public-chat có ngoại lệ bỏ qua auth. Chỉ bật sau khi đã kiểm chứng header qua gateway.

```typescript
interface ClaimPreview {
  state: 'ready'
  claimId: string
  conversationCount: number
  confirmBefore: string
  consentVersion: string
}

interface ClaimReceipt {
  claimId: string
  status: 'claimed'
  claimedCount: number
  claimedAt: string
  replayed?: boolean
}

function submitClaim(http: HttpClient, preview: ClaimPreview) {
  return http.post<ClaimReceipt>(
    '/api/guest/claim',
    { confirmed: true, consentVersion: preview.consentVersion },
    {
      withCredentials: true,
      headers: { 'Idempotency-Key': preview.claimId }
    }
  )
}
```

Chỉ gọi hàm trên trong sự kiện người dùng xác nhận preview ready còn hiệu lực. Tách tải preview khỏi submit. Dùng exhaustMap hoặc khóa nút cho cùng lần gửi. Không dùng switchMap để giả định request đầu đã dừng trên server. Không lưu raw token, nội dung hội thoại hoặc snapshot vào localStorage.

### 15.3. Đồng bộ sau commit

```mermaid
sequenceDiagram
    participant A as Tab xác nhận
    participant API as Agent API
    participant B as Tab cùng trình duyệt
    participant M as Thiết bị khác
    API-->>A: 200 claimed
    A->>A: Hủy callback Guest và xóa cache nguồn
    A-->>B: Thông báo phiên đã thay đổi
    B->>API: GET session theo trạng thái tab B
    A->>API: GET conversations và chi tiết đang mở
    API-->>A: Hội thoại thuộc User
    M->>API: Làm mới khi mở lại danh sách
    API-->>M: Danh sách theo uid của máy M
```

- Dùng BroadcastChannel hoặc cơ chế đồng bộ tab hiện có. Thông báo chỉ yêu cầu xác minh lại, không chứa token, title, message hoặc danh sách ID. Tab không có Bearer phải xóa trạng thái Guest cũ, không đọc lịch sử Personal của tab A.
- Tab khác cùng User tải lại trang đầu và vô hiệu cursor cũ. Tab khác User chỉ tải dữ liệu của chính nó. Thiết bị khác cập nhật khi mở lại hoặc refresh, không cần SignalR riêng.
- Khi đồng bộ lỗi sau 200, hiển thị “Đã lưu lịch sử. Chưa tải lại được danh sách.” Nút thử lại chỉ gọi API đọc. Nếu đã nhận hai hội thoại nhưng chỉ một nằm trong trang đầu, không kết luận mất dữ liệu dựa trên kích thước trang.
- Nếu mất mạng rồi reload trang, có thể giữ claimId và định danh tài khoản đã xác minh trong sessionStorage với TTL ngắn theo chính sách ứng dụng. Giá trị này chỉ hỗ trợ tra cứu, không cấp quyền. Xóa khi đổi tài khoản hoặc xác minh xong. Nếu không dùng lưu tạm, tải lại Personal là đường khôi phục tối thiểu.

### 15.4. UX cho trường hợp đang stream

Nếu tab sắp đăng nhập còn stream Guest, đề xuất cho người dùng lựa chọn chờ hoặc dừng trước khi rời chế độ Guest. Sau khi Bearer có hiệu lực, stop thông thường chạy dưới actor User và chưa có quyền với request Guest. Không tự gỡ Bearer để lách quyền. Nếu tab khác đang chạy, hiển thị “Đang có câu trả lời chưa hoàn tất. Hãy đợi rồi kiểm tra lại.” Khi request chuyển terminal, tạo preview mới.

Nếu điều hướng sang login làm ngắt kết nối, đợi finalizer hoặc recovery chốt interrupted rồi mới cho nhận. Phần đã ghi checkpoint có thể được chuyển. Không hứa phục hồi token AI chưa lưu.

## 16. Quyền truy cập, chat tiếp và quota sau chuyển

### 16.1. Ví dụ dữ liệu trước và sau

Giả sử U1 đã có C9. G1 có C1 và C2 hợp lệ, C3 hết hạn. C1 có hai lượt đã kết thúc, bốn tin nhắn và last_sequence_no bằng 4.

| Đối tượng | Trước | Sau |
|---|---|---|
| C1, C2 | Guest G1 | User U1, không còn hạn Guest |
| C3 | Guest G1 đã quá hạn hội thoại | Không xuất hiện trong Personal, chờ cleanup |
| C9 | User U1 | Không thay đổi |
| R1, R2 trong C1 | actor_type=guest, actor_id=G1 | Giữ nguyên |
| Tin 1–4 của C1 | Nội dung và thứ tự Guest | Không thay đổi |
| Lượt tiếp theo R3 | Chưa có | actor_type=user, actor_id=U1, cấp sequence 5 và 6 |
| Usage R1, R2 | Thuộc hoạt động Guest | Không cộng lại vào chi phí User |
| Usage R3 | Chưa có | Áp dụng policy User tại thời điểm gửi |

### 16.2. Truy vấn lịch sử và tạo ngữ cảnh

```sql
SELECT m.id, m.request_id, m.sequence_no, m.role, m.content, m.status
FROM chat_conversations c
JOIN chat_messages m ON m.conversation_id = c.id
WHERE c.id = @conversation_id
  AND c.user_id = @uid
  AND c.guest_id IS NULL
ORDER BY m.sequence_no;
```

Truy vấn minh họa điều kiện phân quyền. Endpoint thực phải giới hạn trang. Không thêm `r.actor_id = @uid` vào truy vấn đọc toàn bộ lịch sử, vì sẽ làm mất các lượt Guest hợp lệ. Context builder lấy cặp user và assistant đã completed theo owner hiện tại, loại lượt failed, cancelled, interrupted và lượt đang gửi. Giữ ngân sách token theo model User hiện tại.

```mermaid
flowchart TD
    A["User mở hội thoại vừa nhận"] --> B{"Owner hiện tại đúng uid?"}
    B -->|Không| C["404"]
    B -->|Có| D["Đọc timeline theo sequence"]
    D --> E["Chọn lượt completed cho ngữ cảnh"]
    E --> F["Áp dụng chính sách User"]
    F --> G["Ghi request mới với actor User"]
    G --> H["Gọi AI và quyết toán riêng"]
```

### 16.3. Ranh giới quyền theo thao tác

| Thao tác | Căn cứ sau claim |
|---|---|
| Đọc, đổi tên, xóa hội thoại | Owner hiện hành trong chat_conversations |
| Đọc tin cũ và trạng thái terminal | Join về hội thoại thuộc User hiện hành |
| Dừng lượt | Owner hiện hành, actor thực hiện và trạng thái active. Không có lượt Guest active được phép chuyển |
| Replay qua Idempotency-Key | Actor hiện tại, khóa gửi và quyền sở hữu hiện hành |
| Tính chi phí ban đầu | Actor lịch sử và usage của request gốc |
| Cấp quyền model, file, tool | Policy User hiện tại. Nhận hội thoại không cấp thêm quyền tài nguyên |

**Rủi ro gửi trùng qua hai actor.** Unique index của FLX060 chứa actor_type và actor_id. Cùng clientMessageId từ Guest gửi lại dưới User được xem là một khóa khác. Khi claim, hủy hàng đợi retry Guest, không tự gửi lại câu cuối. Chỉ tạo request User khi có thao tác gửi mới. Nếu cần chống trùng xuyên actor ở server, phải bổ sung hợp đồng nhận dạng ý định thay vì giả định index hiện tại đã bao phủ.

### 16.4. Quota và chống lạm dụng

Nhận hội thoại tiêu thụ chỗ lưu trữ, không tiêu thụ một lượt AI. Ví dụ U1 còn 8 lượt AI và 2 chỗ lưu, nhận 2 hội thoại thì vẫn còn 8 lượt AI và 0 chỗ tạo mới. Kiểm tra riêng chính sách gửi tiếp trên hội thoại có sẵn. Tài khoản hết lượt AI vẫn có thể nhận nếu còn đủ sức chứa và policy cho phép đọc.

Giới hạn preview, submit và GET biên nhận theo nhóm riêng. Đặt giới hạn tài khoản và nguồn Guest phía Agent, kết hợp IP tại gateway. Không dùng IP làm danh tính. Không cấp lại hạn mức Guest sau claim. Không xóa dữ liệu kế toán gốc khi xóa session Redis.

## 17. Bảo mật, quyền riêng tư và lưu dữ liệu

| Rủi ro | Kiểm soát | Kiểm thử |
|---|---|---|
| Nhận vào nhầm tài khoản trên máy dùng chung | Hiển thị tài khoản, consent rõ ràng, ràng buộc preview với uid và phiên | Đổi tài khoản sau preview |
| Client gửi ID nguồn của người khác | Không có trường gán owner trong body, giải quyết cookie phía server | Gửi thêm guestId hoặc userId, mọi owner giữ nguyên |
| Trang ngoài kích hoạt thao tác thay đổi dữ liệu | Bearer, cookie, kiểm tra Origin, CORS giới hạn | POST sai hoặc thiếu nguồn bị chặn trước DB |
| Cookie cũ còn giá trị ở Redis | Kiểm tra Guest và owner tại DB trên đường đọc lẫn ghi | Mô phỏng Redis phục hồi snapshot trước claim |
| Rò rỉ qua cache và telemetry | No-store, không log body, token, cookie, sessionKeyHash hoặc title | Đọc log, trace, error report và response cache trong môi trường thử |
| Nhận lại nội dung chứa HTML không tin cậy | Dùng cùng renderer an toàn của chat User, không tự thực thi liên kết hay lệnh | Mở lại nội dung cũ dưới quyền User |
| Mất dữ liệu vì cleanup | Điều kiện owner và thứ tự khóa thống nhất, không cascade từ biên nhận | Cleanup ngay sau commit |
| Khôi phục nhầm bản ghi đã xóa | Biên nhận chỉ chứa số lượng và thời gian | GET biên nhận sau xóa không phục hồi message |

### 17.1. Quy tắc lưu trữ

| Dữ liệu | Khi nào xóa |
|---|---|
| Snapshot preview | Thành công hoặc hết TTL, bỏ qua có thể để tự hết hạn |
| Cookie Guest | Sau chuyển thành công, kết thúc phiên hoặc hết hạn theo cấu hình |
| Key phiên Redis | Xóa sau commit bằng tác vụ lặp an toàn |
| Dòng Guest đã claimed | Sau hạn và khi không còn hội thoại Guest phụ thuộc |
| Dòng thu hồi | Ngay khi hoàn tất, không lưu hash vào báo cáo dài hạn |
| Biên nhận | Sau retain_until, không còn việc phụ thuộc, đáp ứng quy định xóa tài khoản |
| Hội thoại đã nhận | Theo chính sách User. Không tiếp tục dùng TTL Guest |

Không xóa guard trong lúc writer còn hoạt động. Trước khi dọn guard phải chặn ghi mới cho tài khoản đã xóa và chờ transaction hiện tại kết thúc.

Token hash và UUID liên kết cũng là dữ liệu cần giới hạn truy cập. Khi xóa tài khoản, xử lý cả claimed_by_user_id, biên nhận, guard và các tác vụ đang chạy theo chính sách xóa của hệ thống. Tránh để một tác vụ đối soát tái tạo dữ liệu cá nhân đã xóa. Việc giữ bản sao lưu, thời hạn giữ bằng chứng và nghĩa vụ xóa cần quyết định trước khi mở production.

### 17.2. Điều không thể bảo đảm chỉ bằng claim

Thiết bị đã tải nội dung Guest trước thời điểm chuyển có thể còn bản trong bộ nhớ hoặc đang offline. Server có thể chặn truy cập mới và yêu cầu tab đồng bộ lại, không thể thu hồi dữ liệu đã hiển thị ở mọi thiết bị. Với yêu cầu đọc đang bay, kiểm tra owner ngay trong truy vấn, loại kết quả cũ ở UI theo epoch và không cache riêng tư qua proxy.

## 18. Phân rã triển khai trong từng repository

### 18.1. Backend .NET

```mermaid
flowchart TD
    A["GuestClaimController"] --> B["Bearer policy và Guest proof"]
    B --> C["GuestClaimService"]
    C --> D["Preview store trong Redis"]
    C --> E["Claim repository trong PostgreSQL"]
    C --> F["Policy sức chứa"]
    E --> G["Biên nhận và hàng đợi thu hồi"]
    G --> H["GuestClaimRevocationWorker"]
    H --> I["RedisGuestSessionStore"]
```

| Layer | Thành phần đích | Trách nhiệm |
|---|---|---|
| Flex.Agent.Domain | Guest, Conversation, quy tắc chuyển chủ | Kiểm tra trạng thái, owner và tập chuyển hợp lệ. Không đọc HttpContext |
| Flex.Agent.Application | GuestClaimService | Điều phối preview, submit, receipt, kiểm tra chính sách và phân loại kết quả |
| Flex.Agent.Application | IGuestClaimRepository, IClaimPreviewStore | Hợp đồng lưu dữ liệu và transaction gọn |
| Flex.Agent.Infrastructures | PostgreSqlGuestClaimRepository | Một transaction cho guard, owner, Guest, receipt và outbox |
| Flex.Agent.Infrastructures | RedisClaimPreviewStore | TTL, binding, giới hạn số preview và dọn cache |
| Flex.Agent.Api | GuestClaimController, DTO, policy và middleware | Xác thực, nguồn request, header, cookie và HTTP mapping |
| Host Agent | GuestClaimRevocationWorker | Đăng ký DI, nhận việc theo lease, retry và telemetry |
| Flex.Agent.Tests | Unit, integration và contract tests | Test hai kết nối DB độc lập, Redis lỗi và rollback |

Ví dụ interface và dữ liệu đã xác minh cho tầng Application. Các type là gợi ý thiết kế, cần ánh xạ vào convention thực tế khi refactor.

```csharp
public sealed record VerifiedClaimSource(
    Guid GuestId,
    Guid UserId,
    string SessionKeyHash,
    DateTimeOffset SessionExpiresAt,
    DateTimeOffset AccessTokenExpiresAt);

public sealed record ClaimItem(
    Guid ConversationId,
    DateTimeOffset UpdatedAt,
    long LastSequenceNo,
    DateTimeOffset ExpiresAt);

public sealed record ClaimSnapshot(
    Guid ClaimId,
    Guid GuestId,
    Guid UserId,
    string ConsentVersion,
    DateTimeOffset ConfirmBefore,
    IReadOnlyList<ClaimItem> Items);

public interface IGuestClaimRepository
{
    Task<ClaimReceipt?> FindReceiptAsync(
        Guid userId, Guid claimId, CancellationToken ct);

    Task<ClaimResult> TransferAsync(
        VerifiedClaimSource source,
        ClaimSnapshot snapshot,
        int maxConversations,
        CancellationToken ct);
}
```

Preview store giữ sessionKeyHash riêng trong envelope nội bộ, đối chiếu trước khi tạo ClaimSnapshot dùng cho repository. Không serialize record chứa SessionKeyHash ra response hoặc log bằng destructuring. TransferAsync nhận đầu vào server đã xác minh và tự kiểm tra lại dưới khóa. Không tách thay đổi owner và ghi biên nhận thành các SaveChanges độc lập ngoài transaction.

### 18.2. Mapping thay đổi và phụ thuộc

| Repository | Đầu việc | Đầu ra kiểm chứng |
|---|---|---|
| flex-auth-service | Hoàn thành uid ổn định, giữ tương thích me và token cũ | Hai thiết bị cùng tài khoản trả cùng UUID qua Agent |
| flex-database | Tạo changeset additive, kiểm tra index, guard, biên nhận và việc thu hồi | Chạy trên bản sao schema FLX060 và kiểm tra tương thích phiên bản cũ |
| flex-agent-service | Sửa writer Guest, resolver, revoke, cleanup trước khi bật endpoint. Thêm repository, worker và test | Hai pod không chuyển trùng, cookie cũ mất quyền sau commit |
| flex-api-gateway | Route cho preview, submit, receipt và test qua proxy | Bearer, cookie, Origin, Set-Cookie, Idempotency-Key đi đúng tuyến |
| flex-microfrontend | Dialog, store, retry theo actor, inter-tab, i18n | E2E với hai tab và hai account |
| flex-k8s | Cờ, timeout, readiness, worker và metrics khi cần | Bật tắt từng phần và xác minh không còn pod cũ |
| flex-workstation | Hợp đồng kiến trúc và checklist | Các quyết định được đối chiếu trước khi tách task |

Cập nhật collection Postman theo quy ước của service khi triển khai API. Tránh commit cookie thật, token hay thông tin đăng nhập. Các thay đổi trên là kế hoạch cho các repo liên quan, phạm vi tài liệu này chỉ ở workstation.

## 19. Vận hành, hiệu năng và quan sát

### 19.1. Độ phức tạp và chỉ mục

Khối lượng ghi chính phụ thuộc số hội thoại được chuyển. Kiểm tra busy còn phụ thuộc số request lịch sử nếu thiếu index phù hợp. Dùng EXPLAIN trên tập dữ liệu gần thực tế, đặc biệt trường hợp ít hội thoại nhưng mỗi hội thoại có hàng nghìn lượt.

| Truy vấn | Điểm tựa hiện có hoặc đề xuất |
|---|---|
| Tìm hội thoại Guest | Index guest_id và updated_at của FLX060, lọc lại user_id và expires_at |
| Đếm chỗ Personal | Index user_id và updated_at hiện có |
| Tìm request active | Tái sử dụng partial index active theo conversation_id nếu đã triển khai theo Authenticated Chat |
| Tìm kết quả theo claimId | Primary key claim_id, luôn kiểm tra user_id |
| Chặn hai biên nhận cùng Guest | UNIQUE guest_id |
| Worker lấy việc | available_at và claim_id, dùng batch giới hạn |

Ví dụ giả định 100 lượt đăng nhập mỗi phút, 30% có lịch sử và một nửa số đó đồng ý. Nếu trung bình ba hội thoại mỗi lần nhận, tải trung bình là 30 preview, 15 transaction claim và 45 hàng hội thoại cập nhật mỗi phút. Cộng thêm ít nhất 15 biên nhận, 15 việc thu hồi và lượt đọc để đồng bộ. Đây là kịch bản tính tải, không phải số liệu vận hành Flex.

### 19.2. Metrics và cảnh báo

| Metric đề xuất | Nhãn hữu hạn | Dùng để trả lời |
|---|---|---|
| `chat_claim_preview_total` | state | Có bao nhiêu lời mời đủ điều kiện? |
| `chat_claim_submit_total` | result | Bao nhiêu lần thành công, replay, busy, stale hoặc lỗi? |
| `chat_claim_duration_seconds` | phase | Chậm ở Redis, chờ khóa hay commit? |
| `chat_claim_moved_conversations` | Histogram | Tập thực tế lớn tới mức nào? |
| `chat_claim_revocation_pending` | Môi trường | Có bao nhiêu phiên chờ dọn? |
| `chat_claim_oldest_pending_seconds` | Môi trường | Worker có bị kẹt hay Redis lỗi kéo dài? |
| `chat_claim_invariant_violation_total` | rule | Có vi phạm owner hoặc chênh số dòng không? |

Chỉ đếm thành công mới một lần theo transaction. Tách replay khỏi conversion. Tỷ lệ đồng ý nên tính theo số lời mời hiển thị duy nhất trong kỳ, không dùng số lần gọi GET vì client có thể refresh. Không dùng uid, guestId, claimId, token hash hoặc conversationId làm nhãn Prometheus. Dùng trace ID do server cấp để nối sự kiện kỹ thuật.

### 19.3. Truy vấn đối soát chỉ đọc

```sql
SELECT count(*) AS pending_jobs,
       min(c.claimed_at) AS oldest_claim_awaiting_cleanup
FROM chat_claim_revocations v
JOIN chat_guest_claims c ON c.claim_id = v.claim_id;

SELECT count(*) AS inconsistent_claimed_guests
FROM guests g
JOIN chat_guest_claims c ON c.guest_id = g.id
WHERE g.status <> 'claimed'
   OR g.claimed_by_user_id IS DISTINCT FROM c.user_id;

SELECT count(*) AS active_conversations_left_on_claimed_guest
FROM chat_conversations c
JOIN guests g ON g.id = c.guest_id
WHERE g.status = 'claimed'
  AND c.expires_at > clock_timestamp();
```

Hai truy vấn cuối kỳ vọng 0. Đối soát số dòng ngay trong transaction là bắt buộc. So sánh số hội thoại User hiện tại với claimed_count nhiều ngày sau sẽ sai khi người dùng tạo hoặc xóa hội thoại.

### 19.4. Xử lý sự cố

| Dấu hiệu | Việc cần làm trước |
|---|---|
| Nhiều 401 sau login | Tách mã thiếu uid, JWT hết hạn và Guest hết hạn. Kiểm tra forwarding và session adapter |
| 409 busy kéo dài | Đọc trạng thái request, lease và recovery. Không xóa request active để ép chuyển |
| 410 tăng | Kiểm tra TTL, eviction, cookie thay đổi và thời gian người dùng ở dialog |
| Chờ khóa tăng | Kiểm tra transaction dài, thứ tự khóa và writer chưa chuyển đổi |
| Backlog thu hồi tăng | Kiểm tra Redis, lease, worker và lỗi quyền. Giữ chặn Guest bằng DB |
| Bất kỳ dấu hiệu đọc sai chủ | Tắt claim mới, cô lập đường đọc bị ảnh hưởng, giữ bằng chứng đối soát và kiểm tra các pod cũ |

## 20. Kế hoạch triển khai và rollback

### 20.1. Thứ tự bắt buộc giữa các thay đổi

```mermaid
flowchart TD
    A["Authenticated Chat và uid ổn định"] --> B["Migration bổ sung"]
    B --> C["Mọi writer và cleanup dùng khóa chung"]
    C --> D["Kiểm tra DB cho mọi phiên Guest"]
    D --> E["Worker và API với cờ tắt"]
    E --> F["Gateway và Angular"]
    F --> G["Kiểm thử liên dịch vụ"]
    G --> H{"Đủ điều kiện mở rộng?"}
    H -->|Có| I["Mở theo nhóm tài khoản"]
    H -->|Không| J["Tắt nhận mới và giữ đối soát"]
```

| Giai đoạn | Nhiệm vụ | Điều kiện hoàn thành |
|---|---|---|
| P0 · Baseline | Chạy lại Guest và User Chat, chụp hợp đồng DTO, xác nhận claim uid và dữ liệu bất nhất | Đọc đúng lịch sử Personal, không dựa vào username hoặc ID số |
| P1 · Schema | Migration mới cho receipt, revocation và guard, kiểm tra migration trên dữ liệu mẫu | Bản cũ tiếp tục thực hiện Guest Chat, không backfill suy đoán |
| P2 · Writer | Cập nhật create, stream, rename, delete, stop, revoke, cleanup và read predicate | Tất cả pod dùng quy ước mới, kiểm thử cookie cũ sau commit mô phỏng đạt |
| P3 · Service | Preview, kiểm tra binding, transaction, receipt, tác vụ dọn và lỗi | Test nhiều kết nối PostgreSQL, Redis lỗi, pod chết và retry đạt |
| P4 · Gateway và UI | Route, origin, dialog, API client, epoch và đồng bộ tab | E2E qua gateway thật, giữ nguyên Guest và User khi tắt cờ |
| P5 · Canary | Bật nội bộ bằng nhóm uid ổn định, theo dõi lỗi và kiểm tra đối soát | Không có sai owner, không mất hội thoại, backlog nằm trong ngưỡng đã chốt |
| P6 · Mở rộng | Tăng tỷ lệ sau mỗi cửa sổ quan sát, diễn tập tắt cờ giữa phiên | Chốt runbook, chính sách lưu, tải và cảnh báo |

### 20.2. Cấu hình minh họa

```json
{
  "Chat": {
    "Features": {
      "UnifiedEngineEnabled": true,
      "AuthenticatedChatEnabled": true,
      "GuestClaimEnabled": false
    },
    "GuestClaim": {
      "PreviewTtlSeconds": 300,
      "LockTimeoutMs": 2000,
      "StatementTimeoutMs": 5000,
      "RevocationWorkerEnabled": true,
      "RevocationBatchSize": 50,
      "RevocationLeaseSeconds": 30
    }
  }
}
```

Tên cờ tính năng bám theo Unified Chat. Các option còn lại là đề xuất cần bind và validate khi startup. Tách worker và API đọc biên nhận khỏi cờ nhận mới. Chỉ cho bật GuestClaimEnabled khi các điều kiện User Chat, schema, mọi writer và đường thu hồi đã sẵn sàng.

### 20.3. Rollback sau khi đã có dữ liệu thật

1. Tắt GuestClaimEnabled phía server trước, ẩn UI, dừng preview và POST nhận mới. Không coi việc ẩn nút là đủ.
2. Cho transaction đang xử lý kết thúc hoặc rollback theo trạng thái DB. Giữ GET biên nhận, kiểm tra owner và worker dọn phiên.
3. Đối soát số vi phạm, backlog, quyền truy cập với User và hành vi Guest còn cache. Nếu lỗi phân quyền, cách ly thêm đường đọc có vấn đề.
4. Chỉ hạ phiên bản về bản đã có kiểm tra owner, guard và trạng thái Guest. Không quay về bản chỉ tin Redis. Không drop bảng hoặc khôi phục cookie cũ như một phần rollback ứng dụng.
5. Nếu phát hiện chuyển nhầm, phong tỏa dữ liệu liên quan và xử lý theo quy trình sự cố có xác minh chủ sở hữu. Không chạy UPDATE ngược hàng loạt. Sau claim có thể đã phát sinh lượt mới có dữ liệu riêng của User.

## 21. Kế hoạch kiểm thử nghiệm thu

### 21.1. Bộ dữ liệu và cách chứng minh

Dùng hai tài khoản thử U1 và U2, hai Guest G1 và G2, hai instance API cùng PostgreSQL và Redis thật trong môi trường tích hợp. Tạo G1 có C1, C2 hợp lệ và C3 hết hạn. C1 có request completed và interrupted. U1 có sẵn C9. Ghi lại ID, owner, hạn, số sequence, message, actor, usage và số lần gọi provider trước từng ca. Reset fixture giữa các ca.

Với kiểm thử đồng thời, đặt điểm chờ trong test harness ngay sau khóa Guest hoặc trước COMMIT, sử dụng kết nối DB độc lập. Kiểm soát thứ tự hoàn thành giao dịch thay vì dùng sleep để đoán. Kiểm thử lỗi Redis và ngắt kết nối trong môi trường riêng. Không thực hiện fault injection trên dữ liệu thật.

### 21.2. Phiên, xác nhận và bảo vệ dữ liệu

| ID | Thiết lập và thao tác | Kết quả cần đạt |
|---|---|---|
| GC01 | Đăng nhập không có cookie | Personal hoạt động, không tạo Guest, không mở dialog |
| GC02 | Chỉ có cookie hợp lệ, gọi preview hoặc POST | 401, không đọc metadata Guest cho tài khoản chưa xác minh |
| GC03 | JWT hết hạn hoặc thiếu uid, cookie đúng | Từ chối Bearer, không fallback |
| GC04 | C1, C2 hợp lệ, C3 hết hạn | Preview đếm 2, không lộ title hoặc tin |
| GC05 | Bỏ qua rồi mở lại khi còn hạn | Owner chưa đổi, preview mới hoạt động |
| GC06 | POST thiếu confirmed hoặc gửi false | 400, không tạo biên nhận |
| GC07 | POST gửi thêm userId, guestId hoặc danh sách ID | Từ chối payload ngoài hợp đồng, không thay đổi owner |
| GC08 | Origin sai, null hoặc thiếu | 403 qua cả gateway và Agent |
| GC09 | U1 preview, chuyển sang U2 rồi submit cùng key | Không chuyển, U2 không đọc biên nhận của U1 |
| GC10 | G1 preview, cookie đổi sang G2 | Preview cũ không chuyển được G1 hoặc G2 |
| GC11 | Preview quá hạn nhưng Guest còn hạn | 410 và lấy preview mới |
| GC12 | Client thay đổi consentVersion | Không thực thi phiên bản khác, buộc xác nhận lại |

### 21.3. Toàn vẹn dữ liệu và cạnh tranh

| ID | Thiết lập và thao tác | Kết quả cần đạt |
|---|---|---|
| GC13 | Nhận bình thường hai hội thoại | U1 có C1, C2, C9. Guest claimed, C3 không chuyển. Một biên nhận đếm 2 |
| GC14 | So sánh dữ liệu trước và sau | ID, số tin, thứ tự, request, actor, usage giữ nguyên. Không gọi AI |
| GC15 | U1 gửi tiếp vào C1 | Cấp số tiếp theo đúng, actor mới là U1, không lặp prompt |
| GC16 | Một request Guest đang pending hoặc streaming | 409 busy, không chuyển một phần |
| GC17 | C2 bị xóa và C4 được tạo sau preview | Cùng số lượng nhưng khác tập, 409 changed |
| GC18 | Đổi tên hoặc gửi thêm một lượt sau preview | Phiên bản thay đổi, cần preview mới |
| GC19 | Hết hạn trong lúc chờ khóa | Kiểm tra theo decision_at, không chuyển dữ liệu quá hạn |
| GC20 | Đủ chính xác số chỗ | Thành công, số lượng bằng giới hạn |
| GC21 | Thiếu một chỗ | 409 limit, không chuyển bất kỳ hội thoại nào |
| GC22 | G1 và G2 cùng nhận vào U1 sắp đầy | Guard tuần tự hóa, tổng số không vượt giới hạn |
| GC23 | Tạo Personal bằng stream ID null đồng thời claim | Hai writer cùng guard, không vượt sức chứa |
| GC24 | Hai pod nhận cùng key | Một transaction thành công, một kết quả replay cùng claimId |
| GC25 | Hai key khác nhau với cùng Guest | Một biên nhận, một tập owner, lần còn lại không chuyển thêm |
| GC26 | U1 và U2 tranh cùng G1 với preview riêng | Một người nhận duy nhất, bên còn lại không thấy dữ liệu |
| GC27 | Turn khóa trước rồi claim | Claim thấy lượt bận hoặc tập đã thay đổi |
| GC28 | Claim commit trước rồi turn Guest ghi | Từ chối ghi, hoàn reservation đúng một lần |
| GC29 | Revoke và claim chạy cả hai thứ tự | Chỉ một trạng thái cuối, không ghi đè claimed thành revoked |
| GC30 | Cleanup chạy đồng thời với claim | Không xóa C1, C2 đã chuyển. C3 được dọn đúng hạn |

### 21.4. Mất kết nối, phục hồi và UI

| ID | Thiết lập và thao tác | Kết quả cần đạt |
|---|---|---|
| GC31 | Redis lỗi trước xác minh | Không chuyển, User vẫn đọc được Personal nếu DB sẵn sàng |
| GC32 | Lỗi sau UPDATE owner, trước INSERT receipt | Rollback toàn bộ, không có biên nhận hoặc việc dọn mới |
| GC33 | INSERT tác vụ thu hồi thất bại | Cả receipt và owner rollback |
| GC34 | Đứt kết nối khi COMMIT | GET primary xác minh kết quả, không chuyển trùng |
| GC35 | API chết ngay sau commit | Cookie cũ không đọc hay ghi, worker dọn khi chạy lại |
| GC36 | Worker chết sau DEL trước khi xóa việc | Lease hết hạn, worker kế tiếp DEL lặp và hoàn tất |
| GC37 | Worker cũ trả muộn khi lease đã sang worker mới | Điều kiện lease_id ngăn cập nhật nhầm |
| GC38 | Khôi phục key Redis cũ sau commit | Mọi endpoint Guest bị chặn theo DB kể cả replay |
| GC39 | POST thành công, response mất và cookie đã xóa | GET biên nhận đúng User trả 200, User khác nhận 404 |
| GC40 | Nhận thành công rồi tải danh sách lỗi | UI chỉ thử lại GET, không POST mới |
| GC41 | Tab A lưu, tab Guest B còn mở | Tab B hủy callback cũ, xóa dữ liệu, xác minh lại session |
| GC42 | Đăng xuất A, đăng nhập B khi response A về | B không thấy lịch sử, tên hay thông báo thành công của A |
| GC43 | Xóa hội thoại rồi tra biên nhận | Không phục hồi nội dung, kết quả lịch sử giữ số ban đầu |
| GC44 | Tắt cờ khi còn việc dọn và biên nhận | Nhận mới bị chặn, GET và worker tiếp tục hoạt động |
| GC45 | So sánh quota và usage trước sau claim | Không thay quota AI hoặc cộng lại chi phí Guest |
| GC46 | Mở máy B cùng tài khoản sau claim | Lịch sử về đúng ID, không cần cookie từ máy A |
| GC47 | Request claim đi qua hai cấu hình YARP | Đủ header đầu vào, nhận đúng Set-Cookie, response không cache |
| GC48 | Kiểm tra log, metric và lỗi HTTP | Không có nội dung chat, cookie, token, hash hoặc định danh cá nhân trong nhãn |

### 21.5. Điều kiện cho phép mở rộng

- Các ca chuyển quyền, phân quyền chéo, rollback và tranh chấp phải đạt trên PostgreSQL thực. Chạy lại regression Guest và User Chat sau khi thay writer và filter.
- Không có vi phạm I1–I8 trong các phép thử đồng thời. Dữ liệu giữ nguyên khi lỗi trước commit. Lỗi sau commit có thể tra cứu và xử lý mà không khôi phục quyền Guest.
- Hoàn thành diễn tập nhiều pod, tắt cờ, phục hồi Redis và dọn backlog. Đặt ngưỡng p95, timeout, TTL và cảnh báo dựa trên kết quả đo.
- Có bằng chứng E2E cho trình duyệt trên máy dùng chung và đồng bộ thiết bị thứ hai. Xác nhận hướng xử lý cookie cạnh tranh và hành vi logout trước khi phát hành.

## 22. Quyết định cần chốt và tài liệu liên quan

| Quyết định | Phương án khởi điểm | Cần xác nhận |
|---|---|---|
| Tập chuyển | Tất cả hội thoại còn hiệu lực kể cả hội thoại trống | Có cần loại hội thoại trống hoặc cho chọn riêng trong phiên bản sau? |
| Khi người dùng bỏ qua | Ẩn lời mời trong phiên, đóng Guest khi logout hoặc đổi tài khoản | Nội dung cảnh báo và chính sách thiết bị dùng chung |
| Preview | Chỉ số lượng, TTL tối đa 5 phút | Thời gian thực tế theo hành vi người dùng |
| Retention | Bỏ TTL Guest, áp dụng chính sách Personal | Thời hạn biên nhận, backup, xóa tài khoản và liên kết định danh |
| Điều phối sức chứa | Guard dùng chung ở mọi đường tạo | Cơ chế sẵn có khi triển khai Authenticated Chat |
| Quy mô | Transaction nguyên tử cho mỗi Guest | Số hội thoại tối đa đo được và ngưỡng an toàn |
| Phục hồi | GET biên nhận theo uid, worker dọn Redis | Cửa sổ retry, cảnh báo và người phụ trách vận hành |

Đọc cùng các tài liệu sau để triển khai theo đúng thứ tự phụ thuộc.

1. [Anonymous Session Chat](./anonymous-session-chat.md) mô tả nguồn dữ liệu, cookie và thời hạn phiên.
2. [Unified Chat Architecture](./unified-chat-architecture.md) định nghĩa actor, scope, policy và engine dùng chung.
3. [Authenticated Chat](./authenticated-chat.md) định nghĩa uid, quyền Personal, đồng bộ lịch sử và vòng đời request.
4. [Bản đồ hệ thống](../system-map.md) đặt các repository và dịch vụ vào bối cảnh triển khai.

Tài liệu này đặc tả phương án và cách kiểm chứng. SQL, API, cấu hình và các ca GC01–GC48 chưa phải bằng chứng đã triển khai hay chạy thử trên môi trường Flex.
