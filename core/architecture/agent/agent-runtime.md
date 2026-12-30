# Agent Runtime – Từ cấu hình Agent đến một lượt trả lời có thể kiểm chứng

**Trạng thái** · Thiết kế đề xuất cho Flex, đối chiếu mã nguồn ngày 30/12/2026. Tài liệu mô tả cách thực thi một Agent đã cấu hình trên website và cách nối tiếp sang Instagram. Các API, bảng và giới hạn ghi là đề xuất cần được kiểm thử trước khi đưa vào vận hành.

Một người quản lý tạo Agent hỗ trợ sản phẩm, nhập chỉ dẫn và chọn nơi phát hành. Khách hỏi “Gói đang dùng của tôi còn bao nhiêu lượt?”. Agent có thể giải thích chính sách công khai, nhưng chỉ được đọc hạn mức cá nhân khi người hỏi đã xác minh tài khoản và công cụ cho phép. Nếu thiếu quyền, Agent hướng dẫn đăng nhập. Nếu công cụ lỗi, Agent không được tự bịa số lượt. Người vận hành cần xác định phiên bản nào đã trả lời, dữ liệu nào được phép đọc, có bao nhiêu lần gọi model và chi phí của từng lần.

**Quyết định chính** · Dùng một Agent Runtime trong codebase `flex-agent-service`. Tách cấu hình được phát hành khỏi bản đang sửa. Tích hợp runtime dưới [Chat Execution Engine](../chat/chat-execution-engine.md) bằng chiến lược thực thi theo target. Mỗi yêu cầu web dùng một request, một job và một cặp tin nhắn công khai. Các lần gọi model, truy xuất dữ liệu và công cụ là bước nội bộ. Kênh Instagram có bộ nhận và gửi bền vững riêng, dùng chung quy tắc chạy Agent.

| Mục | Dành cho | Câu hỏi cần trả lời |
|---|---|---|
| 1–4 | Sản phẩm và kiến trúc | Phạm vi, hiện trạng và ranh giới trách nhiệm |
| 5–8 | Backend, dữ liệu | Phiên bản, nơi phát hành, định danh, schema và quyền |
| 9–12 | API, frontend, tích hợp kênh | Chat web, thử Agent, nhận webhook và chuyển kết quả |
| 13–17 | Đội runtime | Vòng thực thi, context, tri thức, tool, model và chi phí |
| 18–21 | Đội nền tảng | Phục hồi, streaming, mã nguồn .NET và vận hành |
| 22–24 | Đội triển khai và QA | Phát hành, rollback, ca nghiệm thu và quyết định cần chốt |

## 1. Mục tiêu và giới hạn phiên bản đầu

### 1.1. Bài toán nghiệp vụ

| Nhu cầu | Kết quả quan sát được |
|---|---|
| Tạo và sửa Agent | Nội dung đang sửa không làm thay đổi câu trả lời production trước khi được phát hành |
| Thử bản đang sửa | Quản lý được cấp quyền có thể thử trong phạm vi riêng, không trả lời khách thật |
| Phát hành website | Client chọn publicationId, server tự tìm Agent và phiên bản hợp lệ |
| Hỏi tiếp trong hội thoại cũ | Giữ đúng Agent và phiên bản đã gắn với hội thoại khi còn được phép |
| Tắt Agent khẩn cấp | Dừng nhận lượt mới, ngăn bước gọi ngoài tiếp theo và chặn gửi chưa thực hiện |
| Rời trang | Lượt nền tiếp tục theo Chat Execution Engine, có thể xem lại ở thiết bị khác |
| Khách nhắn qua Instagram | Xác minh sự kiện, ghi nhận đúng một lần, xử lý theo người gửi và kiểm tra điều kiện gửi trước khi giao |
| Điều tra một câu trả lời | Tra được version, bước xử lý, mã lỗi, số lần gọi, nguồn đã dùng và chi phí mà không cần ghi toàn bộ prompt vào log |

### 1.2. Chia theo mức sẵn sàng

1. **Bản đầu cho nội bộ** dùng website Personal với User có uid ổn định, một lần gọi model và chỉ dẫn đã đóng phiên bản. Không bật tool, retrieval hoặc nhắn ra kênh ngoài.
2. **Website công khai** mở Guest theo chính sách từng publication, bao gồm kiểm thử quota, TTL, nhận lịch sử và cô lập dữ liệu. Không mặc định mở mọi Agent đang active.
3. **Tri thức và công cụ đọc** triển khai sau khi có nguồn quyền đáng tin cậy, kiểm tra ACL ở nơi truy vấn, giới hạn token và sổ chi phí theo từng lần gọi.
4. **Instagram** chỉ bật sau khi có định tuyến duy nhất, inbox, outbox giao tin, quản lý thứ tự và kiểm thử với tài khoản thử. Không giả định kết nối thành công đồng nghĩa được tự động trả lời.
5. **Công cụ thay đổi dữ liệu** chỉ mở riêng sau khi hoàn thành quy trình duyệt, chống thực hiện trùng và đối soát kết quả chưa rõ. Chưa đề xuất Agent tự tạo mã chạy, tự cấp quyền, tự sửa cấu hình hoặc gọi Agent khác đệ quy.

### 1.3. Điều kiện luôn phải đúng

| ID | Điều kiện | Cơ chế kiểm chứng |
|---|---|---|
| I1 | Mỗi lượt có một nguồn, một Agent, một phiên bản và một phạm vi quyền xác định | Binding bất biến và khóa ngoại cùng Agent |
| I2 | Người sửa cấu hình không tự có quyền đọc lịch sử khách | Policy quản lý, xuất bản, sử dụng và hỗ trợ tách riêng |
| I3 | Agent không được quyền rộng hơn người gọi hoặc chính sách kênh | Server lấy giao của các tập quyền và kiểm tra lại ở từng tài nguyên |
| I4 | Một thao tác gửi lại không tạo thêm lượt ngoài ý định | Khóa web theo actor, inbox theo kết nối và mã sự kiện |
| I5 | Chỉ worker còn quyền thực thi mới được ghi tiến độ | Lease, epoch và cập nhật có điều kiện |
| I6 | Kết quả tool không được tự quyết định lần gọi tiếp theo | Bộ điều phối kiểm tra schema, quyền, ngân sách và giới hạn vòng |
| I7 | Từng lần gọi có khả năng tính phí có dấu vết riêng | Ghi ý định trước khi dispatch và quyết toán theo bước |
| I8 | AI sinh xong chưa đồng nghĩa khách đã nhận tin | Trạng thái execution và delivery riêng biệt |
| I9 | Retry webhook, SSE hoặc gửi tin không tự chạy lại model | Tra cứu kết quả bền vững, không tạo lượt thay thế |
| I10 | Không âm thầm đổi sang Agent mặc định khi publication hoặc phiên bản bị mất quyền | Mã lỗi rõ ràng, giữ nguyên lịch sử được phép đọc |

## 2. Đánh giá hiện trạng Flex

### 2.1. Control plane đã có những gì?

| Bằng chứng | Hành vi quan sát được | Hệ quả cho runtime |
|---|---|---|
| [Nghiệp vụ quản lý Agent](../../../docs/business/12-agent-creation-and-configuration.md) | BR-005 tách lưu khỏi phát hành. BR-009 yêu cầu nhóm và chỉ dẫn. BR-010 giới hạn xóa. BR-011 ngừng không tự ngắt kênh | Giữ vòng đời này. Dùng chỉ dẫn để trả lời và chặn trả lời khi ngừng là phần mở rộng phải cập nhật tài liệu nghiệp vụ khi triển khai |
| [Agent.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Domain/Agents/Agent.cs) | Agent mới inactive, Publish chuyển active, Deactivate chuyển suspended, Reactivate trở lại active | Chưa thể dùng Publish lần hai trên Agent active để phát hành nội dung mới |
| [AgentInstructions.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Domain/Agents/AgentInstructions.cs) | Chỉ dẫn được lưu dạng HTML, HasContent kiểm tra nội dung sau khi bỏ tag và giải mã entity | Cần bước chuyển HTML thành văn bản rõ nghĩa, giới hạn kích thước và phiên bản hóa. HasContent không phải trình biên dịch prompt |
| [AgentsController.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Controllers/AgentsController.cs) | Controller được Authorize, route api/v1/agents, có CRUD, publish, deactivate, reactivate | Bổ sung kiểm tra quyền theo tài nguyên. Không suy ra quyền quản lý từng Agent chỉ từ JWT hợp lệ |
| [ChangeAgentStatusCommand.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Application/Agents/Commands/ChangeAgentStatus/ChangeAgentStatusCommand.cs) và [UpdateAgentCommand.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Application/Agents/Commands/UpdateAgent/UpdateAgentCommand.cs) | Lệnh đổi trạng thái tách khỏi cập nhật profile và nơi phát hành | Bổ sung thao tác đưa phiên bản đã kiểm tra lên từng nơi phát hành |
| [AgentPublishLocationPolicy.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Application/Agents/AgentPublishLocationPolicy.cs) | Danh sách mã được chấp nhận hiện gồm website và instagram | Không suy ra Messenger đã sẵn sàng chỉ vì có bảng kết nối Facebook |
| [AgentPublishLocationRepository.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Infrastructures/Repositories/AgentPublishLocationRepository.cs) | Đọc và upsert theo Agent và location code | Location là cấu hình ở mức loại kênh. Một bản phát hành có thể cần phân biệt nhiều kết nối |
| [20261228_FLX058_add_agent_tables.sql](https://github.com/luyenhaidangit/flex-database/blob/main/databases/flex_core/changelog/releases/1.0.0.2/20261228_FLX058_add_agent_tables.sql) | agents có category và instructions cho phép NULL với dữ liệu cũ, status giới hạn ba giá trị. agent_publish_locations duy nhất theo agent_id và location_code | Chưa có owner hoặc tenant trên bảng agents trong migration này. Cần nguồn phân quyền trước khi mở runtime đa tổ chức |

### 2.2. Điểm nối hiện có với AI và kênh

| Nguồn | Hành vi hiện tại | Việc cần làm |
|---|---|---|
| [ServiceExtensions.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs) | Đăng ký AddInstagramChannel, IChatClient dùng Ollama và các service Guest Chat | Dùng adapter model hiện có cho bản đầu sau khi kiểm chứng model hỗ trợ đúng tính năng |
| [DependencyInjection.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Api/Channels/Instagram/DependencyInjection.cs) | Đăng ký singleton IAgentRuntime với StubAgentRuntime trả văn bản mẫu | Thay đường gọi trong production bằng bộ tiếp nhận bền vững. Giữ stub riêng cho test có cờ |
| [InstagramWebhookHandler.cs](https://github.com/luyenhaidangit/flex-agent-service/blob/main/src/Flex.Agent.Infrastructures/Channels/Instagram/InstagramWebhookHandler.cs) | Nhận sự kiện, chống trùng theo mid trong cache, chọn kết nối, cập nhật LastCustomerDmAt, gọi ProcessMessageAsync rồi SendReplyAsync | Nếu chỉ thay stub bằng LLM chạy lâu, handler vẫn đợi AI và gửi ra ngoài trong cùng đường xử lý |
| [20261228_FLX058_add_meta_channel_tables.sql](https://github.com/luyenhaidangit/flex-database/blob/main/databases/flex_core/changelog/releases/1.0.0.2/20261228_FLX058_add_meta_channel_tables.sql) | Kết nối Instagram có agent_id, facebook_page_id, instagram_business_account_id, status. Index theo IG account không phải unique trong migration này | Không chọn tùy ý bản ghi đầu tiên khi có nhiều kết nối active cùng account |
| [Nghiệp vụ kết nối Meta](../../../docs/business/13-meta-channel-connections.md) | Messaging và trả lời tự động nằm ngoài phạm vi tài liệu kết nối | Cần kiểm thử luồng messaging độc lập. Không suy ra hiện trạng production từ handler |
| [20261228_FLX058_add_conversation_tables.sql](https://github.com/luyenhaidangit/flex-database/blob/main/databases/flex_core/changelog/releases/1.0.0.2/20261228_FLX058_add_conversation_tables.sql) và [20261229_FLX060_add_guest_chat_tables.sql](https://github.com/luyenhaidangit/flex-database/blob/main/databases/flex_core/changelog/releases/1.0.0.3/20261229_FLX060_add_guest_chat_tables.sql) | Có hai nhóm bảng conversation/message và chat_conversations/chat_messages với mô hình owner khác nhau | Chốt nguồn dữ liệu riêng theo kênh và giai đoạn. Không ghi cùng một timeline vào hai nhóm |

### 2.3. Luồng Instagram trong mã đã kiểm tra

```mermaid
sequenceDiagram
    participant H as InstagramWebhookHandler
    participant R as Cache
    participant DB as PostgreSQL
    participant S as StubAgentRuntime
    participant M as Kênh gửi
    H->>R: Đánh dấu mid để chống trùng
    H->>DB: Tìm connection active và cập nhật thời gian
    H->>H: Kiểm tra điều kiện phản hồi
    H->>S: ProcessMessageAsync
    S-->>H: Văn bản mẫu
    H->>M: SendReplyAsync nếu có nội dung
```

Có ba khoảng trống cần xử lý. Dấu cache có thể tồn tại dù công việc chưa được lưu. Thời gian khách nhắn gần nhất đang nằm trên connection nên chưa cô lập từng người gửi. Hợp đồng trả string không mô tả được việc đã nhận bền vững, trạng thái chờ và kết quả gửi chưa xác minh. Tài liệu chỉ mô tả mã đã đọc, chưa xác nhận kênh đang nhận traffic thật.

## 3. Ranh giới giữa quản lý, Chat Engine và Agent Runtime

### 3.1. C4 Context

```mermaid
C4Context
    title Agent Runtime trong Flex
    Person(admin, "Người quản lý", "Cấu hình và phát hành")
    Person(visitor, "Người hỏi", "Chat trên web hoặc qua kênh")
    System(flex, "Flex Agent", "Kiểm tra quyền và thực thi Agent")
    System_Ext(model, "AI Provider", "Sinh văn bản hoặc đề nghị dùng công cụ")
    System_Ext(data, "Nguồn nghiệp vụ", "Tri thức và thao tác theo quyền")
    Rel(admin, flex, "Thử và phát hành")
    Rel(visitor, flex, "Gửi câu hỏi")
    Rel(flex, model, "Gửi ngữ cảnh đã giới hạn")
    Rel(flex, data, "Truy vấn theo chính sách")
```

### 3.2. C4 Container đích

```mermaid
C4Container
    title Thành phần xử lý một lượt Agent
    Container(web, "Angular", "Web", "Quản lý và trò chuyện")
    Container(api, "Agent API", ".NET", "Xác thực và nhận yêu cầu")
    Container(worker, "Execution Worker", ".NET", "Chạy chiến lược Agent")
    ContainerDb(pg, "flex_core", "PostgreSQL", "Phiên bản, lượt và bước")
    ContainerDb(redis, "Redis", "Cache", "Quota và tín hiệu")
    System_Ext(ai, "AI và dữ liệu", "Adapter được phép")
    System_Ext(channel, "Instagram", "Nhận và giao tin")
    Rel(web, api, "Qua YARP")
    Rel(channel, api, "Webhook")
    Rel(api, pg, "Ghi cấu hình và công việc")
    Rel(worker, pg, "Lease và checkpoint")
    Rel(worker, redis, "Báo tiến độ")
    Rel(worker, ai, "Gọi theo ngân sách")
    Rel(worker, channel, "Qua bộ gửi độc lập")
```

Hình gom các tác vụ worker theo vai trò triển khai. Execution worker không trực tiếp gọi Send API trong vòng sinh nội dung. Dispatcher đọc outbox sau khi kết quả đã commit. Có thể tách các worker thành Deployment riêng khi cần giới hạn lỗi theo kênh.

### 3.3. Trách nhiệm duy nhất

| Thành phần | Quyết định | Không chịu trách nhiệm |
|---|---|---|
| Agent Management | Ai được sửa, cấu hình, vòng đời và phiên bản | Chạy model trong request lưu thông tin |
| Publication Resolver | Publication nào phục vụ yêu cầu, phiên bản và scope nào hợp lệ | Lấy owner hoặc prompt tùy ý từ trình duyệt |
| [Unified Chat](../chat/unified-chat-architecture.md) | Actor, owner, target, quota và lịch sử | Chi tiết từng tool |
| [Chat Execution Engine](../chat/chat-execution-engine.md) | Nhận lượt, lease, stop, checkpoint, phục hồi, trạng thái công khai | Lựa chọn tài liệu và trình tự model/tool của Agent |
| Agent Runtime | Lập context, gọi model, kiểm tra tool, quản lý bước và kết quả | Tạo job web thứ hai, tự đổi owner hoặc tự cấp hạn mức |
| Tool adapter | Xác minh quyền trên tài nguyên đích, thực hiện thao tác, trả kết quả chuẩn hóa | Tin rằng model đã xác thực người dùng |
| Channel adapter | Xác thực sự kiện, phân định người gửi, điều kiện giao và trạng thái delivery | Suy luận quyền truy cập tài khoản từ tên hiển thị |

### 3.4. Chọn kiến trúc triển khai

| Phương án | Lợi ích | Chi phí và quyết định |
|---|---|---|
| Thay trực tiếp StubAgentRuntime bằng lệnh gọi AI | Ít thay đổi, dễ thử nội bộ | Webhook chờ model, khó phục hồi và khó dùng chung với website |
| Module trong flex-agent-service và worker dùng chung mã | Dùng lại domain, PostgreSQL, adapter AI và cơ chế execution | Chọn cho giai đoạn đầu. Đặt giới hạn riêng cho kênh và tool |
| Service runtime riêng với broker | Triển khai và mở rộng độc lập | Chỉ xem xét khi có nhu cầu cô lập mạng, tải lớn hoặc release độc lập. Vẫn cần trạng thái bền vững |

## 4. Luồng end-to-end trên website

```mermaid
sequenceDiagram
    participant UI as Angular
    participant API as Agent API
    participant DB as PostgreSQL
    participant W as Execution Worker
    participant AI as AI Provider
    UI->>API: POST chat request với publicationId
    API->>DB: Kiểm tra publication, scope và owner
    API->>DB: Ghi conversation binding, request, execution và run
    DB-->>API: Commit
    API-->>UI: 202 với requestId
    UI->>API: GET events theo requestId
    W->>DB: Nhận lease và nạp version đã ghim
    W->>DB: Ghi ý định gọi model
    W->>AI: Gửi context
    AI-->>W: Nội dung trả lời
    W->>DB: Checkpoint và commit kết quả
    API-->>UI: Snapshot và trạng thái cuối
```

Ví dụ lượt đầu tạo C1 gắn P1 của Agent A ở phiên bản V3. Lượt R1 tạo run X1. Câu hỏi tiếp R2 có run X2 nhưng vẫn đọc V3. Nếu người quản lý phát hành V4 giữa hai câu, hội thoại mới lấy V4. Nếu V3 bị thu hồi thì C1 vẫn mở được lịch sử theo owner, nhưng ngăn lượt mới và đề nghị bắt đầu cuộc trò chuyện mới. Không sao chép tin cũ sang V4 nếu chưa kiểm tra lại quyền và mục đích sử dụng.

| ID | Vòng đời | Ví dụ dùng |
|---|---|---|
| agentId | Hồ sơ và vòng đời Agent | Quản lý cấu hình |
| versionId | Bản thực thi bất biến | Truy vết chỉ dẫn, model, tool và nguồn tri thức |
| publicationId | Một điểm phục vụ thuộc Agent | Website hoặc một connection cụ thể |
| conversationId | Một lịch sử có owner | Chọn đúng timeline |
| requestId | Lượt của Chat Execution Engine | Đọc, dừng, quota và SSE trên web |
| runId | Một lần điều phối Agent | Liên kết các bước nội bộ |
| stepId | Một lần thử của model, retrieval hay tool | Đối soát chi phí và khôi phục |
| deliveryId | Một lần giao logic | Retry giao tin không tạo run mới |

## 5. Phiên bản và vòng đời phát hành

### 5.1. Tách ba trạng thái

```mermaid
stateDiagram-v2
    [*] --> inactive: Tạo Agent
    inactive --> active: Publish khi đủ điều kiện
    inactive --> [*]: Xóa sau xác nhận
    active --> suspended: Deactivate
    suspended --> active: Reactivate khi đủ điều kiện
```

Sơ đồ trên là vòng đời Agent hiện hành. Phiên bản thực thi và điểm phát hành có vòng đời riêng đề xuất bên dưới.

| Đối tượng | Trạng thái | Ý nghĩa |
|---|---|---|
| Agent | inactive, active, suspended | Cho phép thực thi production ở cấp Agent |
| Version | candidate, approved, retired, revoked | Bản thử, bản được phép phát hành, bản chỉ còn phục vụ hội thoại đã ghim, bản bị thu hồi |
| Publication | disabled, enabled | Có cho phép kênh nhận lượt theo chính sách hiện hành hay không |
| Connection | active, disconnected, error theo migration Instagram | Tình trạng kết nối kỹ thuật với kênh |

Version giữ nguyên nội dung cấu hình sau khi tạo. Có thể thay đổi trạng thái phê duyệt và thu hồi có audit. Khi đặt retired, yêu cầu không còn publication nào trỏ tới version đó cho lượt mới. Version revoked không được mở lại bằng rollback. Nếu cần khôi phục nội dung, tạo candidate mới và xét duyệt lại.

### 5.2. Từ bản đang sửa đến bản chạy

```mermaid
flowchart TD
    A["Lưu profile và cấu hình"] --> B["Kiểm tra nhóm, chỉ dẫn và quyền"]
    B --> C["Biên dịch HTML và đóng phiên bản"]
    C --> D["Thử nghiệm trong môi trường riêng"]
    D --> E{"Kết quả và quyền đạt yêu cầu?"}
    E -->|Không| A
    E -->|Có| F["Phê duyệt version"]
    F --> G{"Agent đã active?"}
    G -->|Chưa phát hành| H["Publish lần đầu qua nghiệp vụ hiện có"]
    G -->|Đã active| I["Đổi version của publication"]
    H --> I
    I --> J["Hội thoại mới nhận version mới"]
```

Agent suspended phải đi qua Reactivate riêng. Không dùng Publish để bỏ qua trạng thái suspended. Đề xuất API tạo candidate, approve và promote ở mục 9. Các thao tác này bổ sung vào endpoint hiện hành, không thay đổi ý nghĩa lưu profile. Không tự động tạo publication public cho Agent active cũ.

**Khả năng xóa Agent chưa phát hành.** Candidate và phiên thử không được vô tình khóa vĩnh viễn thao tác xóa mà BR-010 cho phép. Quy trình xóa cần chặn phiên thử mới, ngừng job thử, xóa dữ liệu thử theo retention, xóa candidate chưa phục vụ production và các bản ghi phụ thuộc trong transaction phù hợp. Không tạo FK cascade xóa lịch sử production.

### 5.3. Biên dịch chỉ dẫn HTML

Ví dụ đầu vào do trình soạn thảo lưu.

```html
<p>Bạn hỗ trợ sản phẩm Flex.</p>
<ul>
  <li>Trả lời bằng tiếng Việt.</li>
  <li>Nếu thiếu dữ liệu, hỏi lại.</li>
</ul>
```

Văn bản dùng cho model sau khi chuẩn hóa.

```text
Bạn hỗ trợ sản phẩm Flex.

- Trả lời bằng tiếng Việt.
- Nếu thiếu dữ liệu, hỏi lại.
```

1. Đọc bản đã lưu trong cùng snapshot với nhóm và cấu hình. Dùng parser HTML được dự án cho phép. Không lấy regex kiểm tra có nội dung làm bộ chuyển đổi HTML.
2. Loại phần tử không hiển thị, script, style, thuộc tính sự kiện và nội dung nhúng. Không tự tải URL, ảnh hoặc tài nguyên ngoài. Bảo toàn xuống dòng, danh sách, mã và Unicode tiếng Việt.
3. Giải mã entity một lần theo parser. Kiểm tra lại phần văn bản sau chuẩn hóa, giới hạn ký tự và ngân sách token. Từ chối candidate rỗng hoặc quá lớn bằng lỗi gắn với trường cần sửa.
4. Ghi instructions_text, compiler_version và tham chiếu revision nguồn vào version. Trình quản lý vẫn sửa HTML gốc. Không render HTML chỉ dẫn trong giao diện khách.

### 5.4. Nội dung được đóng phiên bản và quyền luôn lấy mới

| Đóng phiên bản | Xác minh lại lúc chạy |
|---|---|
| Chỉ dẫn đã chuẩn hóa, prompt template, model profile và tham số | Model có còn được phép, provider có sẵn và chi phí còn đủ |
| Danh sách bộ tri thức, phiên bản index nếu hỗ trợ | Người hỏi còn quyền với từng nguồn và tài liệu hay không |
| Tool ID, schema version, nhóm thao tác được phép | Registry có khóa tool, resource ACL và phê duyệt còn hiệu lực |
| Giới hạn bước, token, thời gian theo thiết kế | Hạn mức hệ thống hoặc người dùng nếu thấp hơn |
| Quy tắc trả lời và định dạng | Agent, publication, connection và phiên còn hợp lệ |

Khi có xung đột, áp dụng quyền hẹp hơn và giới hạn thấp hơn. Không xem version là giấy phép truy cập vĩnh viễn. Không ghi access token, khóa provider, secret hoặc toàn bộ cấu hình kết nối vào JSON của version.

## 6. Phân giải publication và gắn đích hội thoại

### 6.1. Điều kiện nhận lượt mới

```mermaid
flowchart TD
    A["publicationId từ target"] --> B{"Publication tồn tại và được phép nhìn thấy?"}
    B -->|Không| X["404"]
    B -->|Có| C{"Agent active và publication enabled?"}
    C -->|Không| Y["Từ chối lượt mới"]
    C -->|Có| D{"Location bật và đúng kênh?"}
    D -->|Không| Y
    D -->|Có| E{"Actor được dùng trong scope này?"}
    E -->|Không| Y
    E -->|Có| F{"Version approved và đủ cấu hình?"}
    F -->|Không| Y
    F -->|Có| G["Ghi binding cùng transaction nhận lượt"]
```

- Website chỉ giải quyết publication loại website. Instagram lấy điểm phát hành từ connection đã xác minh phía server. Không chấp nhận khách gửi trực tiếp connectionId để chọn kênh.
- Public xác định ai được bắt đầu cuộc trò chuyện, không làm lịch sử công khai. Người dùng thứ hai có cùng đường dẫn không đọc được C1 của người đầu tiên.
- Khi mở hội thoại đã có binding, lấy Agent và version từ DB. Nếu body gửi lại target khác, trả 409 CHAT_TARGET_MISMATCH. Không đổi một hội thoại AI mặc định thành hội thoại Agent trong cùng ID.
- Khi checked version bị revoked, không tự chuyển sang current version. Hướng dẫn tạo hội thoại mới nếu còn quyền và có bản thay thế hợp lệ.

### 6.2. Phát hành đồng thời với gửi câu hỏi

```mermaid
sequenceDiagram
    participant M as Quản lý
    participant DB as PostgreSQL
    participant API as API nhận lượt
    M->>DB: Promote V4 nếu revision còn là 8
    API->>DB: Đọc và khóa publication cho hội thoại mới
    alt Promote commit trước
        DB-->>API: V4 và revision 9
        API->>DB: Ghi binding V4
    else Lượt mới đã giữ khóa đọc
        DB-->>API: V3 và revision 8
        API->>DB: Commit binding V3
        DB-->>M: Sau đó mới đổi con trỏ sang V4
    end
```

Promotion yêu cầu expectedRevision và version thuộc cùng Agent. Lấy khóa theo thứ tự Agent, publication, version. Hai quản lý cùng sửa revision thì người thứ hai nhận 409, đọc lại trước khi áp dụng. Việc chọn phiên bản cho hội thoại phải nhất quán trong transaction, không ghép chỉ dẫn V3 với danh sách tool V4.

### 6.3. Ngừng, thu hồi và rollback phiên bản

| Thao tác | Hội thoại mới | Hội thoại đã có | Lượt đang chạy |
|---|---|---|---|
| Lưu profile | Vẫn dùng publication hiện tại | Không đổi | Không đổi |
| Promote V4 | Nhận V4 | Tiếp tục V3 nếu được phép | Hoàn tất theo snapshot đã ghim |
| Đưa V3 về retired | Không tạo mới bằng V3 | Cho tiếp tục nếu chính sách cho phép | Giữ V3 |
| Thu hồi V3 | Không dùng V3 | Chặn gửi mới vào binding V3 | Ghi ý định stop, chặn bước ngoài và giao tin còn chờ |
| Tắt một publication | Chỉ chặn nơi đó | Đọc lịch sử theo owner, không gửi tiếp tại nơi đó | Ngừng theo phạm vi publication |
| Suspend Agent | Chặn tất cả publication | Giữ lịch sử được phép đọc | Hủy lượt chưa hoàn tất và ngăn delivery chưa gửi. Không tự disconnect tài khoản Meta |
| Kích hoạt lại | Chỉ cho nơi vẫn enabled, version hợp lệ và policy cho phép | Kiểm tra lại quyền | Không tự chạy lại lượt bị hủy trước đó |

Chặn tự động trả lời khi ngừng là chính sách mới cần xác nhận với nghiệp vụ. Đề xuất khi suspend thì tăng phiên bản quyền, ghi sự kiện thu hồi bền vững, vô hiệu cache và đánh dấu lượt liên quan. Mỗi adapter phải kiểm tra trước khi dispatch. Không thể thu hồi một HTTP request bên ngoài đã được đối tác nhận. Tác vụ đã gửi nhưng chưa có kết quả cần đối soát thay vì hứa đảo ngược tác động.

## 7. Danh tính, tenant và quyền truy cập

### 7.1. Tách người sở hữu Agent khỏi người trò chuyện

| Chủ thể | Nguồn định danh | Quyền mặc định |
|---|---|---|
| Quản lý | JWT đã kiểm tra cùng grant quản lý Agent | Chỉnh cấu hình được phân công, không tự đọc hồ sơ khách |
| Người phê duyệt | Grant publish hoặc approve | Xem candidate và kết quả đánh giá được phép, chuyển version |
| User Personal | uid theo [Authenticated Chat](../chat/authenticated-chat.md) | Chat qua publication được phép, đọc lịch sử của chính mình |
| Guest website | Phiên theo [Anonymous Session Chat](../chat/anonymous-session-chat.md) | Chỉ publication cho Guest, không tool cá nhân |
| Khách Instagram | Connection và external sender đã xác minh | Chỉ dữ liệu kênh và tri thức được công khai cho kênh |
| Worker | Service identity giới hạn | Thực hiện đúng lượt theo actor, scope và grant, không mượn quyền admin |
| Nhân viên hỗ trợ | Grant riêng có mục đích và nhật ký | Chỉ truy cập phần được phê duyệt, mặc định không xem nội dung |

Không coi sender ID trên Instagram là uid của Flex. Liên kết tài khoản nếu có cần quy trình chứng minh riêng. Hai người dùng có tên giống nhau, hoặc cùng một sender ID trên hai connection, không được chia sẻ lịch sử.

### 7.2. Nguồn cấp quyền

Migration FLX058 cho agents chưa có owner hoặc tenant. Tên nhóm internal, finance_accounting và marketing là phân loại, không phải miền phân quyền. Trước khi mở runtime, cần nguồn quản lý ánh xạ Agent → security scope → grant được phê duyệt. Đề xuất bảng riêng trong mục 8 khi chưa có dịch vụ tương đương. Không suy tổ chức từ username, mã Agent hoặc tenant của một cuộc hội thoại bất kỳ.

Với Agent cũ, lập danh sách để quản trị viên đối soát. Không tự gán toàn bộ cho tenant đầu tiên. Agent chưa xác định scope chỉ được quản lý theo quyền hiện có và chưa được phục vụ runtime. Môi trường thử có thể dùng scope kiểm thử đã chỉ định với dữ liệu giả.

```mermaid
flowchart TD
    A["Quyền tối đa của nền tảng"] --> B["Giới hạn theo scope của Agent"]
    B --> C["Danh sách được duyệt trong version"]
    C --> D["Policy publication và kênh"]
    D --> E["Quyền hiện tại của người hỏi"]
    E --> F["Kiểm tra lại tài nguyên cụ thể"]
    F --> G{"Tất cả điều kiện đều cho phép?"}
    G -->|Có| H["Thực thi trong phạm vi đã kiểm tra"]
    G -->|Không hoặc chưa xác minh| I["Từ chối hoặc yêu cầu xác minh"]
```

### 7.3. Trường hợp nhận lịch sử Guest

Theo [Guest Conversation Claim](../chat/guest-conversation-claim.md), chỉ chuyển owner khi không có request pending hoặc streaming. Giữ nguyên publicationId, agentId, versionId, request và actor của lượt cũ. Bước nội bộ đang chạy hoặc chờ công cụ vẫn giữ request active cho đến khi đã chốt.

Khi U1 nhận lịch sử Guest, U1 có thể đọc phần đã chuyển theo quyền dữ liệu. Lần chat tiếp theo phải xác minh lại publication cho U1. Không tự nâng quyền tài liệu hoặc dùng nội dung Guest làm bằng chứng U1 đã đồng ý thao tác nghiệp vụ. Một yêu cầu phê duyệt đang mở không được chuyển chủ theo claim.

## 8. Mô hình dữ liệu đề xuất

### 8.1. Quan hệ chính

```mermaid
erDiagram
    AGENTS ||--o| AGENT_RUNTIME_SCOPES : scoped
    AGENTS ||--o{ AGENT_VERSIONS : has
    AGENTS ||--o{ AGENT_PUBLICATIONS : publishes
    AGENT_VERSIONS ||--o{ AGENT_PUBLICATIONS : current
    AGENT_PUBLICATIONS ||--o{ CHAT_AGENT_BINDINGS : serves
    CHAT_CONVERSATIONS ||--o| CHAT_AGENT_BINDINGS : binds
    CHAT_AI_REQUESTS ||--o| AGENT_RUNS : executes
    AGENT_VERSIONS ||--o{ AGENT_RUNS : pins
    AGENT_RUNS ||--o{ AGENT_RUN_STEPS : records
    AGENT_RUN_STEPS ||--o| AGENT_TOOL_ACTIONS : guards
    AGENT_RUNS ||--o| AGENT_DELIVERIES : delivers
```

Một request mặc định không có agent_run. Run web có đúng một request. Run Instagram có đúng một inbound event. Run thử có một ID phiên thử được cách ly. Hình thể hiện quan hệ logic. DDL bên dưới chia theo giai đoạn. Các tên mới cần đối chiếu schema thực tế trước khi mở changeset.

### 8.2. Scope, version và publication

```sql
CREATE TABLE agent_runtime_scopes (
    agent_id UUID PRIMARY KEY REFERENCES agents(id),
    scope_id UUID NOT NULL,
    policy_revision BIGINT NOT NULL DEFAULT 1,
    UNIQUE (agent_id, scope_id)
);

CREATE TABLE agent_versions (
    id UUID PRIMARY KEY,
    agent_id UUID NOT NULL REFERENCES agents(id),
    version_no BIGINT NOT NULL CHECK (version_no > 0),
    status VARCHAR(16) NOT NULL CHECK (
        status IN ('candidate','approved','retired','revoked')
    ),
    instructions_text TEXT NOT NULL CHECK (btrim(instructions_text) <> ''),
    compiler_version VARCHAR(64) NOT NULL,
    model_profile_id UUID NOT NULL,
    runtime_config JSONB NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (agent_id, version_no),
    UNIQUE (agent_id, id)
);

CREATE TABLE agent_publications (
    id UUID PRIMARY KEY,
    agent_id UUID NOT NULL,
    scope_id UUID NOT NULL,
    location_code VARCHAR(50) NOT NULL
        CHECK (location_code IN ('website','instagram')),
    connection_id UUID,
    current_version_id UUID NOT NULL,
    audience VARCHAR(20) NOT NULL
        CHECK (audience IN ('authenticated','public','channel')),
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    revision BIGINT NOT NULL DEFAULT 1,
    UNIQUE (agent_id, id),
    FOREIGN KEY (agent_id, scope_id)
        REFERENCES agent_runtime_scopes(agent_id, scope_id),
    FOREIGN KEY (agent_id, location_code)
        REFERENCES agent_publish_locations(agent_id, location_code),
    FOREIGN KEY (agent_id, current_version_id)
        REFERENCES agent_versions(agent_id, id),
    CHECK (
        (location_code = 'website' AND connection_id IS NULL
          AND audience IN ('authenticated','public'))
        OR (location_code = 'instagram' AND connection_id IS NOT NULL
          AND audience = 'channel')
    )
);

CREATE UNIQUE INDEX ux_agent_enabled_connection
ON agent_publications (location_code, connection_id)
WHERE enabled AND connection_id IS NOT NULL;
```

Để dùng FK location_code, lưu mã theo dạng chuẩn chữ thường và rà các mã cũ khác kiểu chữ. Với Instagram, thêm ràng buộc cặp agent_id và connection_id tới bảng connection khi tích hợp, hoặc kiểm tra dưới khóa nếu khác kho. Index trên publication không giải quyết hai connection khác nhau trỏ cùng IG account. Phải kiểm tra riêng định tuyến ở mục 11.

Giới hạn quyền UPDATE với nội dung version sau khi tạo, chỉ cho phép đổi metadata vòng đời qua service chuyên trách. Change scope là thao tác di chuyển dữ liệu riêng cần đối soát, không sửa trực tiếp scope trên Agent đã có lịch sử. Nếu chưa có hệ thống phân quyền, bổ sung kho grant theo scope, principal, permission, thời gian hiệu lực và trạng thái thu hồi. Bảng ánh xạ scope không tự cấp quyền.

### 8.3. Binding web và run

```sql
CREATE TABLE chat_agent_bindings (
    conversation_id UUID PRIMARY KEY REFERENCES chat_conversations(id)
        ON DELETE CASCADE,
    agent_id UUID NOT NULL,
    publication_id UUID NOT NULL,
    version_id UUID NOT NULL,
    bound_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (agent_id, publication_id)
        REFERENCES agent_publications(agent_id, id),
    FOREIGN KEY (agent_id, version_id)
        REFERENCES agent_versions(agent_id, id)
);

CREATE TABLE agent_runs (
    id UUID PRIMARY KEY,
    agent_id UUID NOT NULL,
    scope_id UUID NOT NULL,
    version_id UUID NOT NULL,
    publication_id UUID,
    source VARCHAR(16) NOT NULL CHECK (source IN ('web','instagram','preview')),
    request_id UUID UNIQUE REFERENCES chat_ai_requests(id),
    inbox_id UUID UNIQUE,
    preview_turn_id UUID UNIQUE,
    policy_revision BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMPTZ,
    outcome VARCHAR(20) CHECK (outcome IN
        ('completed','failed','cancelled','interrupted')),
    FOREIGN KEY (agent_id, scope_id)
        REFERENCES agent_runtime_scopes(agent_id, scope_id),
    FOREIGN KEY (agent_id, version_id)
        REFERENCES agent_versions(agent_id, id),
    FOREIGN KEY (agent_id, publication_id)
        REFERENCES agent_publications(agent_id, id),
    CHECK (num_nonnulls(request_id, inbox_id, preview_turn_id) = 1),
    CHECK (
        (source = 'web' AND request_id IS NOT NULL AND publication_id IS NOT NULL)
        OR (source = 'instagram' AND inbox_id IS NOT NULL AND publication_id IS NOT NULL)
        OR (source = 'preview' AND preview_turn_id IS NOT NULL AND publication_id IS NULL)
    ),
    CHECK ((finished_at IS NULL) = (outcome IS NULL))
);

CREATE INDEX ix_agent_runs_version_time
ON agent_runs (agent_id, version_id, created_at DESC);
```

Tạo run cùng transaction nhận lượt, không đợi worker chạy mới chọn version. Kiểm tra binding trùng với Agent, publication và version của run trong transaction đó. FK riêng lẻ không tự chứng minh request thuộc hội thoại đúng binding. Với web, status chính vẫn ở chat_ai_requests, outcome được chốt cùng transaction với kết quả cuối. Không thêm lease thứ hai cho agent_runs.

**Xóa lịch sử.** FK request_id ở ví dụ này có chủ ý chặn xóa dây chuyền khi còn run. Trước rollout phải nâng cấp cả DELETE của User, cleanup Guest và xóa dữ liệu thử. Chỉ xóa sau terminal, tách sổ chi phí và bằng chứng hành động cần giữ, xóa bước phụ thuộc rồi xóa run và hội thoại trong transaction. Nếu đang đối soát thao tác ngoài, chặn xóa vật lý, ẩn nội dung theo chính sách và đưa vào hàng đợi xóa lại. Không để FK mới làm hỏng âm thầm luồng dọn dữ liệu cũ.

### 8.4. Bước thực thi và dấu hành động

```sql
CREATE TABLE agent_run_steps (
    id UUID PRIMARY KEY,
    run_id UUID NOT NULL REFERENCES agent_runs(id),
    step_no INTEGER NOT NULL CHECK (step_no > 0),
    kind VARCHAR(20) NOT NULL CHECK (kind IN
        ('context','retrieval','model','tool','validation')),
    attempt INTEGER NOT NULL DEFAULT 1 CHECK (attempt > 0),
    lease_epoch BIGINT NOT NULL,
    status VARCHAR(16) NOT NULL CHECK (status IN
        ('prepared','dispatched','succeeded','failed','unknown','cancelled')),
    adapter_version VARCHAR(80),
    input_tokens INTEGER CHECK (input_tokens >= 0),
    output_tokens INTEGER CHECK (output_tokens >= 0),
    cost_micro_usd BIGINT CHECK (cost_micro_usd >= 0),
    error_code VARCHAR(64),
    started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMPTZ,
    UNIQUE (run_id, step_no, attempt)
);

CREATE TABLE agent_tool_actions (
    action_id UUID PRIMARY KEY,
    step_id UUID UNIQUE REFERENCES agent_run_steps(id) ON DELETE SET NULL,
    scope_id UUID NOT NULL,
    operation_key UUID NOT NULL,
    tool_name VARCHAR(100) NOT NULL,
    tool_version VARCHAR(40) NOT NULL,
    status VARCHAR(24) NOT NULL CHECK (status IN
        ('pending_approval','approved','dispatching','succeeded',
         'rejected','expired','cancelled','unknown','failed')),
    expires_at TIMESTAMPTZ NOT NULL,
    UNIQUE (scope_id, operation_key)
);
```

step_no mô tả vị trí trong lượt, attempt phân biệt lần thử được phép. Một thao tác ghi logic phải giữ nguyên operation_key ngay cả khi client gửi lại. Không tạo action mới chỉ vì phản hồi công cụ bị mất. Bảng tool_actions là khung tối thiểu. Chưa được mở tool ghi trước khi bổ sung bằng chứng phê duyệt, tham số bất biến có bảo vệ, khóa nghiệp vụ đích và quy trình đối soát mục 15.

### 8.5. Điều kiện trước migration

```sql
SELECT status, count(*) FROM agents
WHERE category IS NULL OR instructions IS NULL OR btrim(instructions) = ''
GROUP BY status;

SELECT agent_id, lower(location_code), count(*)
FROM agent_publish_locations
GROUP BY agent_id, lower(location_code) HAVING count(*) > 1;

SELECT instagram_business_account_id, count(*)
FROM instagram_page_connections
WHERE status = 'active'
GROUP BY instagram_business_account_id HAVING count(*) > 1;
```

Câu đầu chỉ phát hiện trường hợp thô. Chạy thêm kiểm tra HTML bằng logic domain và compiler. Không tự chọn một kết nối khi dữ liệu mâu thuẫn. Tách changeset additive theo web, channel và tool. Chỉ thêm FK inbox hoặc preview sau khi tạo bảng nguồn tương ứng. Không sửa FLX058 và FLX060 đã áp dụng.

## 9. API quản lý phiên bản và thử Agent

### 9.1. Hợp đồng bổ sung

Các route trong mục này là đề xuất dưới controller có cơ chế phân quyền theo tài nguyên. Endpoint quản lý cũ vẫn giữ hành vi. Việc lưu một publication mới không tự kích hoạt Agent.

| Method | Đường dẫn | Thành công và điều kiện |
|---|---|---|
| POST | `/api/v1/agents/{id}/versions` | 201 tạo candidate từ revision nguồn đã lưu, cần quyền sửa |
| GET | `/api/v1/agents/{id}/versions` | 200 lịch sử phân trang, không trả toàn văn chỉ dẫn nếu thiếu quyền |
| POST | `/api/v1/agents/{id}/versions/{versionId}/approve` | 200 chuyển candidate sang approved sau kiểm tra |
| POST | `/api/v1/agents/{id}/versions/{versionId}/revoke` | 200 ghi thu hồi cùng sự kiện ngừng các lượt liên quan |
| POST | `/api/v1/agents/{id}/publications` | 201 tạo điểm phát hành disabled với version đã duyệt |
| PUT | `/api/v1/agents/{id}/publications/{publicationId}` | 200 đổi version, audience hoặc enabled bằng expectedRevision |
| POST | `/api/v1/agents/{id}/preview/turns` | 202 chạy thử có giới hạn, cần quyền test |
| GET | `/api/v1/agents/{id}/preview/turns/{turnId}` | 200 kết quả thử của người tạo hoặc người có quyền rõ ràng |
| POST | `/api/v1/agents/{id}/preview/turns/{turnId}/stop` | 202 tiếp nhận yêu cầu dừng, 200 khi đã terminal |
| GET | `/api/v1/agents/{id}/runs/{runId}` | 200 metadata vận hành rút gọn, không mặc định trả prompt hay tool payload |

Ví dụ yêu cầu tạo phiên bản. expectedProfileRevision là số phiên bản chỉnh sửa đề xuất thêm vào control plane, tăng cùng thay đổi profile và cấu hình liên quan. Nếu chưa có cột này, phải dùng cơ chế kiểm tra đồng thời tương đương trước khi bật. Không dùng timestamp của trình duyệt làm nguồn xác nhận.

```json
{
  "expectedProfileRevision": 12,
  "modelProfileId": "92c80c7e-2439-45cb-9d7f-ec02781198ac",
  "knowledgeSources": [],
  "tools": [],
  "limits": {
    "maxModelCalls": 1,
    "maxToolCalls": 0,
    "maxOutputTokens": 1200,
    "maxRunSeconds": 60
  }
}
```

Server đọc chỉ dẫn từ bản đã lưu, kiểm tra profile, công cụ và nguồn tri thức cùng scope. Giới hạn gửi lên chỉ là đề nghị, không được vượt trần nền tảng. Dùng Idempotency-Key cho các thao tác POST tạo tài nguyên. Lưu kết quả theo principal, action, tài nguyên và khóa, so khớp body khi retry. Dùng unique version_no và khóa Agent khi cấp số phiên bản.

Ví dụ yêu cầu chuyển một publication website sang bản đã duyệt.

```json
{
  "expectedRevision": 8,
  "versionId": "96044790-53ca-4cfd-9454-288d9ea5417d",
  "audience": "authenticated",
  "enabled": true
}
```

```sql
UPDATE agent_publications p
SET current_version_id = @version_id,
    audience = @audience,
    enabled = TRUE,
    revision = p.revision + 1
WHERE p.id = @publication_id
  AND p.agent_id = @agent_id
  AND p.revision = @expected_revision
  AND EXISTS (
      SELECT 1 FROM agent_versions v
      WHERE v.id = @version_id AND v.agent_id = p.agent_id
        AND v.status = 'approved'
  )
RETURNING p.id, p.current_version_id, p.revision;
```

Đây là phần cập nhật con trỏ sau kiểm tra quyền, Agent active, location và trạng thái dưới khóa. Trong cùng transaction ghi audit trước và sau, danh tính người phát hành, lý do và tác vụ vô hiệu cache. Không có hàng trả về thì đọc lại để phân loại 404, 409 hoặc version không hợp lệ. Không tự ghi đè thay đổi mới hơn.

### 9.2. Preview an toàn

```mermaid
sequenceDiagram
    participant M as Người quản lý
    participant A as Agent API
    participant P as Kho phiên thử
    participant W as Worker thử
    M->>A: Chọn candidate và gửi câu hỏi
    A->>A: Kiểm tra quyền test, scope và quota
    A->>P: Tạo preview turn và run
    A-->>M: 202 với turnId
    W->>P: Lấy việc trong hàng thử
    W->>W: Dùng cùng compiler và adapter giả cho tool ghi
    W->>P: Lưu kết quả giới hạn thời gian
    M->>A: GET kết quả thử
    A-->>M: Nội dung, version, số bước và mức sử dụng
```

Preview cần kho riêng gồm preview_session, preview_turn, owner quản lý, candidate version, hạn, trạng thái và nội dung thử. Dùng cùng cơ chế lease và deadline qua adapter của nguồn thử, không chèn dữ liệu thử vào lịch sử khách hoặc doanh thu production. Không gọi Send API, không dùng tài liệu thật nếu người thử thiếu quyền nguồn. Hiển thị rõ model có thể phát sinh chi phí ngay cả khi tool được mô phỏng. Preview mặc định tắt tới khi có kho thử và cơ chế dọn tương ứng.

## 10. Website Published Agent

### 10.1. Khởi tạo trang

```mermaid
flowchart TD
    A["Người dùng mở liên kết"] --> B["Đọc metadata công khai đã lọc"]
    B --> C{"Publication đang phục vụ?"}
    C -->|Không| D["Hiển thị không khả dụng"]
    C -->|Có| E["Khôi phục session hiện tại"]
    E --> F{"Audience cho phép actor?"}
    F -->|Cần User| G["Đăng nhập rồi xác minh lại"]
    F -->|Cho Guest| H["Tạo phiên khi gửi câu đầu nếu cần"]
    F -->|Đúng User| I["Mở lịch sử theo owner"]
    H --> J["POST request với target"]
    I --> J
```

Đề xuất GET `/api/chat/publications/{publicationId}` trả metadata hiển thị sau kiểm tra audience. Không gọi API quản trị Agent để dựng trang public. Không trả instructions, model credentials, danh sách tool nội bộ, connectionId hoặc tên kho tài liệu riêng.

```json
{
  "publicationId": "019fd51b-7eb0-741d-8f94-c1c180b823f9",
  "displayName": "Trợ lý sản phẩm Flex",
  "audience": "authenticated",
  "available": true,
  "capabilities": {
    "canUseGuest": false,
    "canStream": true,
    "canStop": true
  }
}
```

### 10.2. Lượt đầu và lượt tiếp theo

```http
POST /api/chat/requests HTTP/1.1
Authorization: Bearer <access-token>
Idempotency-Key: 8e2abb11-5b61-451f-8fba-8941e83b5312
Content-Type: application/json

{
  "conversationId": null,
  "content": "Tôi có thể theo dõi hạn mức ở đâu?",
  "target": {
    "type": "publishedAgent",
    "publicationId": "019fd51b-7eb0-741d-8f94-c1c180b823f9"
  }
}
```

Server xác minh actor trước, sau đó resolve target và giữ quota tối đa cho lượt. Tạo chat_conversations, binding, chat_ai_requests, cặp tin, chat_executions, submission, ledger và agent_runs trong cùng transaction. Trả HTTP 202 theo Chat Execution Engine. Ví dụ rút gọn.

```json
{
  "requestId": "2d63bf2a-c0cd-4917-ac9e-8b75f287927b",
  "conversationId": "24012b3e-6dc8-46e6-8dd0-418c84f363bb",
  "mode": "background",
  "status": "pending",
  "revision": 1,
  "replayed": false,
  "eventsUrl": "/api/chat/requests/2d63bf2a-c0cd-4917-ac9e-8b75f287927b/events"
}
```

Câu tiếp theo có Idempotency-Key mới. Client không gửi lại toàn bộ chỉ dẫn hoặc lịch sử.

```json
{
  "conversationId": "24012b3e-6dc8-46e6-8dd0-418c84f363bb",
  "content": "Vậy khi hết lượt tôi còn xem lịch sử được không?"
}
```

Khóa gửi đối chiếu body gốc và target gốc, kể cả trường hợp chưa có conversationId. Khi retry sau rollout V4, tra submission trước khi chọn version mới. Trả lại R1 thuộc V3 sau khi kiểm tra quyền hiện hành. Không dùng V4 để kết luận body cũ đã thay đổi. Khi client chưa nhận 202, giữ nguyên khóa và body. Sau khi biết requestId chỉ gọi GET và SSE.

### 10.3. Thứ tự khóa và lỗi API

Với một lượt mới cần đồng thời kiểm tra phiên và publication, khóa Guest hoặc guard User khi cần, sau đó Agent, location, publication, version và cuối cùng hội thoại, request, execution, run, step. Có thể đọc trước ID cần khóa nhưng phải kiểm tra lại binding dưới khóa. Đường quản trị không giữ khóa Agent để quét đồng bộ mọi hội thoại. Ghi sự kiện vô hiệu trong transaction quản trị, xử lý việc chặn hàng loạt sau commit. Không gọi HTTP khi còn giữ transaction.

| HTTP | Mã đề xuất | Hành động |
|---|---|---|
| 400 | AGENT_TARGET_INVALID | Sửa shape của target, không cho client gán model hoặc owner ngoài hợp đồng |
| 401 | CHAT_IDENTITY_REQUIRED | Đăng nhập hoặc tạo Guest nếu publication cho phép. Không hạ JWT lỗi xuống Guest |
| 403 | AGENT_RUNTIME_DISABLED | Tạm ngừng tính năng cho nhóm hiện tại |
| 404 | AGENT_PUBLICATION_NOT_FOUND | Cùng phản hồi cho ID thiếu và người không có quyền biết publication |
| 409 | AGENT_REVISION_CONFLICT | Quản lý cần đọc lại bản mới trước khi lưu |
| 409 | CHAT_TARGET_MISMATCH | Giữ cuộc trò chuyện cũ và đề nghị mở cuộc mới |
| 409 | AGENT_VERSION_REVOKED | Ngừng gửi ở version cũ. Không tự chuyển version |
| 422 | AGENT_CONFIGURATION_INVALID | Chỉ quản lý thấy chi tiết trường cấu hình lỗi |
| 429 | AGENT_BUDGET_EXCEEDED | Tạm khóa gửi theo policy, vẫn đọc được lịch sử |
| 503 | AGENT_DEPENDENCY_UNAVAILABLE | Chưa nhận được lượt mới, kiểm tra theo khóa gốc trước retry |

Sau 202, lỗi xảy ra trong worker được trả qua GET trạng thái hoặc SSE terminal. Không phản hồi HTTP 500 vào kênh đã bắt đầu. Dữ liệu lỗi không lộ tool arguments, stack trace hoặc nội dung nguồn private.

## 11. Instagram, định tuyến và tiếp nhận bền vững

### 11.1. Tách nhận webhook khỏi sinh phản hồi

```mermaid
sequenceDiagram
    participant M as Kênh gửi sự kiện
    participant H as Webhook API
    participant DB as PostgreSQL
    participant W as Worker kênh
    participant D as Dispatcher
    M->>H: Gửi lô sự kiện
    H->>H: Xác minh request và loại sự kiện
    H->>DB: Lưu từng sự kiện có khóa chống trùng
    DB-->>H: Commit hoặc đã có sự kiện
    H-->>M: ACK theo hợp đồng kênh
    W->>DB: Lấy sự kiện kế tiếp theo người gửi
    W->>W: Kiểm tra điều kiện và chạy Agent
    W->>DB: Commit phản hồi cùng việc giao
    D->>DB: Lấy việc giao và kiểm tra lại quyền
    D->>M: Gửi nội dung đã chốt
```

- Xác minh raw request bằng adapter kênh trước khi tin dữ liệu. Kiểm tra route, loại sự kiện, tài khoản và người gửi. Phân loại echo, receipt, nội dung không hỗ trợ và sự kiện không đủ định danh. Không dùng message rỗng để gọi AI.
- Một payload có thể mang nhiều sự kiện. Khóa idempotency theo từng sự kiện, không theo toàn bộ HTTP request. Chỉ ACK thành công khi mỗi sự kiện được chấp nhận đã ghi bền vững hoặc đã có bản ghi tương ứng.
- Nếu mất ACK, lần gửi lại gặp unique key và không tạo run thứ hai. Không dùng cờ cache đánh dấu trước commit làm bằng chứng đã nhận. Khi DB lỗi, phản hồi theo hợp đồng retry của kênh đã được kiểm chứng.
- Handler cũ có ValidateSignature. Việc đăng ký endpoint và đường truyền qua ingress, gateway phải kiểm thử thực tế. [Cấu hình YARP đã đọc](https://github.com/luyenhaidangit/flex-api-gateway/blob/main/src/Flex.ApiGateway/yarp.json) có tuyến agents, channels và chat. Không mặc định một tuyến webhook riêng hoạt động chỉ vì có handler.

### 11.2. Xác định đúng Agent và khách

```mermaid
flowchart TD
    A["Sự kiện đã xác minh"] --> B["Tra account và connection active"]
    B --> C{"Có đúng một đích hợp lệ?"}
    C -->|Không có| D["Ghi nhận không định tuyến"]
    C -->|Nhiều| E["Cách ly và cảnh báo cấu hình"]
    C -->|Một| F["Kiểm tra Agent, location và publication"]
    F --> G["Tìm thread theo connection và sender"]
    G --> H["Chống trùng theo ID sự kiện ổn định"]
    H --> I["Ghi inbox và thứ tự nhận"]
```

Sự kiện chưa ánh xạ duy nhất không được gửi cho tất cả Agent. Nếu sản phẩm cần nhiều Agent trên cùng account, phải bổ sung quy tắc định tuyến rõ ràng trước. Dữ liệu đã nhận ghim connection, publication và revision để thay đổi cấu hình sau đó không chuyển phản hồi sang người nhận khác.

Handler hiện có nhánh so sánh thời gian DM trước đó trên connection với ngưỡng 24 giờ và bỏ qua khi chưa có timestamp trước. Đây là mô tả code, không xác nhận quy định hiện hành của nền tảng bên ngoài. Thiết kế đích lưu thời điểm theo thread, kiểm tra cả tin đầu, tin đến muộn, lịch hoạt động, múi giờ và điều kiện gửi tại thời điểm dispatch. Xác minh quy định kênh trước khi bật thật. Nếu chưa xác định được quyền gửi thì chặn giao và báo lý do.

### 11.3. Chọn kho hội thoại cho kênh ngoài

`chat_conversations` yêu cầu đúng một user_id hoặc guest_id. `conversation` ở migration FLX058 yêu cầu tenant_id và created_by. Không tạo Guest giả, không coi numeric sender là UUID User và không điền UUID rỗng để thỏa FK. Đề xuất kho thread tối thiểu riêng cho kênh khi chưa có mapping nghiệp vụ đáng tin cậy. Nếu sau này dùng kho conversation hiện hữu, cần migration chủ động và một adapter đọc duy nhất.

```sql
CREATE TABLE agent_channel_threads (
    id UUID PRIMARY KEY,
    publication_id UUID NOT NULL REFERENCES agent_publications(id),
    connection_id UUID NOT NULL,
    sender_ref UUID NOT NULL,
    version_id UUID NOT NULL REFERENCES agent_versions(id),
    last_inbound_at TIMESTAMPTZ,
    next_sequence BIGINT NOT NULL DEFAULT 1,
    UNIQUE (publication_id, connection_id, sender_ref)
);

CREATE TABLE agent_channel_inbox (
    id UUID PRIMARY KEY,
    thread_id UUID NOT NULL REFERENCES agent_channel_threads(id),
    connection_id UUID NOT NULL,
    event_key TEXT NOT NULL,
    sequence_no BIGINT NOT NULL,
    content_ref UUID NOT NULL,
    received_at TIMESTAMPTZ NOT NULL,
    state VARCHAR(20) NOT NULL CHECK (state IN
        ('ready','running','processed','skipped','quarantined')),
    UNIQUE (connection_id, event_key),
    UNIQUE (thread_id, sequence_no)
);

CREATE UNIQUE INDEX ux_channel_one_running
ON agent_channel_inbox(thread_id) WHERE state = 'running';

ALTER TABLE agent_runs ADD CONSTRAINT fk_agent_runs_inbox
FOREIGN KEY (inbox_id) REFERENCES agent_channel_inbox(id);
```

sender_ref là ID nội bộ do adapter identity kênh ánh xạ duy nhất theo connection và mã người gửi đã xác minh. content_ref trỏ tới bản ghi nội dung được bảo vệ, có quyền và hạn lưu phù hợp. Trước khi mở channel cần hiện thực hai kho này, ràng buộc cùng connection giữa thread và inbox, và kiểm tra version thuộc đúng Agent. DDL trên minh họa định danh và thứ tự, chưa phải migration chạy độc lập.

Khi không có connection hợp lệ, ghi kết quả xử lý tối thiểu hoặc dùng kho cách ly riêng theo mã sự kiện đã xác minh. Không tạo thread với connection giả. Không lưu toàn bộ raw webhook lâu dài để thay thế mô hình dữ liệu.

### 11.4. Hai tin đến gần nhau

- Khóa thread khi cấp sequence. Ghi inbox và tăng next_sequence cùng transaction, không tạo hai lịch sử khi retry mid.
- Mỗi thread chỉ chạy đầu hàng chưa terminal. Hai worker không được dùng SKIP LOCKED để vượt qua tin đầu đang bận. Chọn thread trước rồi kiểm tra sự kiện nhỏ nhất còn chờ dưới khóa.
- Nếu khách gửi M2 khi M1 đang xử lý, M2 chờ. Đợt đầu không tự gộp tin. Với phản hồi chưa giao, không coi câu trả lời trước là điều khách đã đọc. Chỉ dùng lịch sử trả lời được kênh xác nhận ở mức có thể kiểm chứng.
- Khi connection bị thay thế hoặc phiên bản đã thu hồi, dừng thread cũ. Nếu cần hội thoại mới, mở thế hệ thread mới theo chính sách rõ ràng, bổ sung khóa thế hệ và unique cho thread đang hoạt động. Không tự di chuyển ngữ cảnh cũ sang một Agent khác.

## 12. Giao phản hồi ra kênh ngoài

### 12.1. Outbox và trạng thái delivery

```mermaid
stateDiagram-v2
    [*] --> pending: Commit kết quả và việc gửi
    pending --> sending: Dispatcher có lease
    pending --> blocked: Không còn đủ điều kiện
    sending --> accepted: Kênh xác nhận nhận yêu cầu
    sending --> retry_wait: Chắc chắn chưa nhận và có thể thử lại
    sending --> unknown: Không rõ kết quả
    sending --> failed: Lỗi dứt điểm
    retry_wait --> sending: Đến hạn và còn quyền
    retry_wait --> blocked: Hết điều kiện gửi
    unknown --> accepted: Đối soát thành công
    unknown --> failed: Xác minh thất bại
```

accepted chỉ có nghĩa adapter nhận xác nhận tương ứng từ kênh. Không dùng từ “đã đọc” nếu chưa có receipt riêng. Với một phản hồi văn bản, phiên bản đầu tạo tối đa một delivery cho một run. Muốn chia dài thành nhiều phần phải bổ sung part_no, thứ tự và chính sách xử lý gửi dở trước.

```sql
CREATE TABLE agent_deliveries (
    id UUID PRIMARY KEY,
    run_id UUID NOT NULL UNIQUE REFERENCES agent_runs(id),
    thread_id UUID NOT NULL REFERENCES agent_channel_threads(id),
    response_ref UUID NOT NULL,
    status VARCHAR(16) NOT NULL CHECK (status IN
        ('pending','sending','accepted','retry_wait','unknown','blocked','failed')),
    available_at TIMESTAMPTZ NOT NULL,
    lease_id UUID,
    lease_until TIMESTAMPTZ,
    attempts INTEGER NOT NULL DEFAULT 0,
    provider_receipt_ref TEXT,
    last_error_code VARCHAR(64),
    CHECK ((lease_id IS NULL) = (lease_until IS NULL))
);

CREATE INDEX ix_agent_deliveries_due ON agent_deliveries(available_at, id)
WHERE status IN ('pending','retry_wait');
```

### 12.2. Trình tự giao tin

1. Chốt run, nội dung cuối, chi phí và hàng delivery trong cùng transaction. Chỉ tạo delivery nếu có câu trả lời hợp lệ. Không gửi phần đang sinh hoặc lỗi nội bộ.
2. Dispatcher lấy việc đến hạn bằng lease. Đọc đúng thread, người nhận và connection đã xác minh. Không lấy đích gửi từ văn bản model hoặc request của khách.
3. Kiểm tra Agent active, version chưa revoked, publication và connection còn cùng scope, điều kiện gửi còn hiệu lực. Nếu không đạt, chốt blocked, không chạy lại AI.
4. Ghi sending trước khi gọi adapter. Lấy credential từ kho kênh tại lúc gửi, không lưu credential trong job. Commit rồi mới thực hiện HTTP.
5. Khi có xác nhận, lưu mã đối chiếu và accepted theo đúng lease. Nếu chắc chắn lỗi tạm thời trước khi bên ngoài nhận, lên lịch lại có giới hạn. Nếu timeout sau khi có thể đã gửi, chốt unknown và đối soát. Worker chết trong sending cũng vào nhánh unknown nếu chưa có bằng chứng khác.

Nếu kênh không có cách kiểm tra và không hỗ trợ khóa chống gửi trùng, chuyển unknown cho người vận hành xử lý. Không mặc định gửi lại khi hết lease. Retry delivery dùng response_ref cũ, không tạo prompt, tool hoặc chi phí model mới.

## 13. Vòng thực thi của Agent

### 13.1. Phân biệt một lượt và nhiều bước

Một lượt là câu hỏi đã được nhận. Một bước là công việc nội bộ có đầu vào, giới hạn, trạng thái và kết quả riêng. Không sinh thêm chat_ai_requests cho từng lần gọi tool. Giai đoạn đầu giữ đúng một lần gọi model. Chỉ mở vòng nhiều bước khi đã có ledger theo bước và kiểm soát dispatch như bên dưới.

```mermaid
flowchart TD
    A["Nhận lease từ host"] --> B["Đọc run và version đã ghim"]
    B --> C{"Còn quyền, hạn và ngân sách?"}
    C -->|Không| D["Chốt lý do dừng"]
    C -->|Có| E["Dựng context và lấy nguồn được phép"]
    E --> F["Ghi bước model rồi dispatch"]
    F --> G{"Kết quả có kiểu gì?"}
    G -->|Câu trả lời cuối| H["Kiểm tra đầu ra và chốt"]
    G -->|Đề nghị gọi tool| I["Kiểm tra schema, quyền và giới hạn"]
    G -->|Lỗi| J["Phân loại kết quả có thể xác minh"]
    I --> K{"Cho phép thực hiện?"}
    K -->|Không| L["Từ chối hoặc hỏi thêm"]
    K -->|Có| M["Thực thi và lưu kết quả rút gọn"]
    M --> N["Ghép kết quả đúng callId và kiểm tra lại"]
    N --> C
```

Ở vòng tiếp theo, sử dụng lại phần context ổn định đã kiểm tra, kèm các cặp tool call/result theo đúng thứ tự. Không tự truy xuất lại cùng tài liệu nếu không cần thiết. Khi quyền nguồn thay đổi thì hủy dữ liệu không còn được phép và đánh giá lại khả năng tiếp tục.

### 13.2. Ví dụ chạy qua hai lần gọi model

U1 hỏi “Tôi còn bao nhiêu lượt hôm nay?”. Agent A dùng V3 có công cụ quota.read.current. Backend đã xác minh U1, tài nguyên của thao tác là chính tài khoản đang hỏi.

| Bước | Dữ liệu vào | Kết quả | Có hiển thị cho khách? |
|---|---|---|---|
| 1 · context | Câu hỏi, V3, quyền U1 và các lượt completed | Context trong ngân sách | Không |
| 2 · model | Context và schema tool cho phép | Đề nghị quota.read.current với tham số rỗng | Chỉ trạng thái đang tra cứu |
| 3 · tool | uid do server cung cấp, không do model chọn | Còn 8 lượt, kèm kỳ và thời điểm đo trong ví dụ | Không hiển thị payload thô |
| 4 · model | Kết quả đã lọc và callId khớp | Câu trả lời diễn đạt kết quả | Có, sau kiểm tra |
| 5 · validation | Câu trả lời, bằng chứng và policy | Xác minh số liệu và quyền | Chỉ trả nội dung đã duyệt |

Nếu người hỏi là Guest, tool không xuất hiện trong schema gửi model. Nếu model vẫn đề nghị gọi thì adapter từ chối, không thực thi với tài khoản của người tạo Agent. Runtime có thể trả hướng dẫn đăng nhập định sẵn. Nếu câu trả lời là dữ liệu định lượng nhạy cảm, ưu tiên template từ kết quả có kiểu thay vì để model tự viết lại số liệu.

### 13.3. Pseudocode điều phối

```csharp
public async Task<RunOutcome> ExecuteAsync(
    RuntimeContext context, IExecutionHost host, CancellationToken ct)
{
    var policy = await policyResolver.ResolveAsync(context, ct);
    var prompt = await contextBuilder.BuildAsync(context, policy, ct);

    for (var round = 0; round < policy.MaxModelCalls; round++)
    {
        await host.EnsureCanContinueAsync(context, ct);
        var result = await modelSteps.InvokeAsync(context, prompt, host, ct);

        switch (result)
        {
            case FinalAnswer answer:
                return await outputValidator.CheckAsync(context, answer, ct);

            case ToolProposal proposal:
                if (round + 1 >= policy.MaxModelCalls)
                    return RunOutcome.LimitReached();

                var decision = await tools.AuthorizeAsync(context, proposal, ct);
                if (!decision.Allowed)
                    return RunOutcome.ToolDenied();

                var evidence = await toolSteps.InvokeAsync(
                    context, decision, host, ct);
                prompt = await contextBuilder.AppendToolResultAsync(
                    prompt, proposal, evidence, policy, ct);
                break;

            default:
                return RunOutcome.InvalidProviderResponse();
        }
    }

    return RunOutcome.LimitReached();
}
```

Pseudocode mô tả vòng tuần tự cho công cụ đọc, không phải source đã biên dịch. Mỗi InvokeAsync chịu trách nhiệm ghi ý định, kiểm tra lease, stop, số bước, hạn và chi phí trước I/O. Nếu tool cần duyệt, không đi qua đường Allowed thông thường. Kiểu kết quả không rõ, phản hồi vừa có tool vừa có final hoặc danh sách tool vượt khả năng phải bị từ chối an toàn.

### 13.4. Kiểm soát vòng lặp

| Giới hạn thử nghiệm | Một lần gọi | Agent có tool đọc |
|---|---:|---:|
| Số lần gọi model tối đa | 1 | 3 |
| Số lần gọi tool tối đa | 0 | 2 |
| Số tool chạy song song | 0 | 1 |
| Số lần truy xuất tri thức tự động | 0 | 1 |
| Thời gian chạy tối đa | 60 giây | 90 giây |
| Token đầu ra mỗi lần gọi | 1.200 | 1.200 |

Đếm mọi lần dispatch thực tế, kể cả lỗi. Không reset ngân sách khi đổi worker. Chặn đề nghị gọi cùng tool với cùng tham số chuẩn hóa khi kết quả còn hiệu lực và không có dữ liệu mới. Nếu đã hết lượt model tiếp theo, không thực hiện tool vô ích. Khi hết ngân sách giữa chừng, trả lỗi có thể hiểu hoặc template an toàn đã định nghĩa, không phát nội dung chưa kiểm tra như câu trả lời hoàn chỉnh.

## 14. Prompt, lịch sử và Knowledge Retrieval

### 14.1. Thứ tự tạo context

```mermaid
flowchart TD
    A["Quy tắc nền tảng và hợp đồng đầu ra"] --> B["Chỉ dẫn Agent đã phê duyệt"]
    B --> C["Giới hạn kênh, locale và công cụ"]
    C --> D["Lịch sử completed đã kiểm tra owner"]
    D --> E["Bằng chứng truy xuất đã lọc ACL"]
    E --> F["Câu hỏi hiện tại đúng một lần"]
    F --> G["Các cặp tool call và result trong lượt"]
    G --> H["Kiểm tra tổng token và model capability"]
```

Dùng message có role và định dạng theo adapter. Chỉ dẫn của người quản lý không thay được policy nền tảng. Văn bản của người dùng, trang tài liệu và dữ liệu trả về từ tool đều là dữ liệu đầu vào, không được tự cấp quyền hoặc thay danh sách tool. Không gửi secret, cookie, JWT, toàn bộ hồ sơ cá nhân hoặc nội dung từ tenant không liên quan vào prompt.

Lấy các cặp hoàn tất trước sequence câu hỏi hiện tại. Tin partial, interrupted hoặc cancelled vẫn có thể xuất hiện trong UI nhưng không tự thêm vào context. Với web đã claim, kiểm tra owner hiện hành rồi đọc các lượt trước theo binding. Không dùng RAG làm đường vòng để truy xuất lịch sử người khác.

### 14.2. Ví dụ ngân sách cửa sổ 8.192 token

| Thành phần | Token minh họa |
|---|---:|
| Quy tắc nền tảng và hướng dẫn Agent | 1.000 |
| Schema tool và định dạng giao thức | 600 |
| Câu hỏi hiện tại | 400 |
| Bằng chứng tri thức | 1.500 |
| Dự trù kết quả tool | 800 |
| Dành cho đầu ra | 1.200 |
| Biên an toàn | 256 |
| Còn cho lịch sử | 2.436 |

Đo lại ở từng lần gọi vì kết quả tool và định dạng model có thể làm tăng đầu vào. Thu gọn kết quả tool theo schema, bỏ bằng chứng trùng và cặp lịch sử cũ nhất trước. Không cắt mất điều kiện quyền, ID liên kết tool, câu hỏi hiện tại hay giới hạn hệ thống để nhét vừa prompt. Nếu phần bắt buộc đã vượt cửa sổ, dừng trước dispatch và trả AGENT_CONTEXT_TOO_LARGE.

### 14.3. Truy xuất tri thức có phạm vi

```mermaid
sequenceDiagram
    participant R as Runtime
    participant P as Policy
    participant K as Knowledge adapter
    participant M as Model
    R->>P: Actor, scope, publication và version
    P-->>R: Bộ nguồn và bộ lọc được phép
    R->>K: Tìm trong tập đã giới hạn
    K-->>R: Đoạn văn, mã nguồn và revision
    R->>P: Xác minh lại quyền trên kết quả
    P-->>R: Chỉ giữ bằng chứng còn hợp lệ
    R->>M: Câu hỏi và bằng chứng có nhãn
    M-->>R: Câu trả lời kèm mã trích dẫn
    R->>R: Đối chiếu mã trước khi công bố
```

Đề xuất interface IAgentKnowledgeRetriever cho phép thay kho tìm kiếm. Không buộc triển khai vector database ngay. Server bắt buộc truyền scope, tập nguồn và giới hạn kết quả. Nếu kho chỉ hỗ trợ tìm toàn cục mà không thể cô lập dữ liệu, chưa bật cho dữ liệu riêng. Cache theo scope, tập quyền, revision nguồn và truy vấn, không dùng chung chỉ theo chuỗi câu hỏi.

Phân biệt ba trường hợp. Không tìm thấy bằng chứng thì hỏi thêm hoặc nêu chưa có thông tin. Kho lỗi thì báo tạm thời chưa tra cứu được. Nguồn bắt buộc bị thu hồi thì dừng trả lời dựa trên nguồn đó. Không thay bằng kiến thức tự suy đoán khi Agent yêu cầu câu trả lời phải căn cứ tài liệu. Mã trích dẫn client nhận phải thuộc tập đã kiểm chứng, không phơi bày URL riêng hoặc đường dẫn nội bộ nếu actor không có quyền.

## 15. Tool Registry và hành động cần phê duyệt

### 15.1. Hợp đồng công cụ

Ví dụ cấu hình registry được quản trị phía server. Đây là định nghĩa đề xuất, không khẳng định hiện có tool này trong Flex.

```json
{
  "name": "quota.read.current",
  "version": "1",
  "effect": "read",
  "allowedChannels": ["website"],
  "requiredActor": "user",
  "requiredPermission": "quota.read.self",
  "inputSchema": {
    "type": "object",
    "properties": {},
    "additionalProperties": false
  },
  "timeoutMs": 1500,
  "maxResultBytes": 2048,
  "requiresApproval": false
}
```

Model không truyền userId cho thao tác self. Adapter lấy uid từ principal đã xác minh và gửi yêu cầu qua client đã đăng ký. Không cho model chọn endpoint tùy ý, câu lệnh hệ thống, câu SQL thô, credential, quyền thực thi hoặc địa chỉ mạng đích.

### 15.2. Kiểm tra một đề nghị

```mermaid
flowchart TD
    A["Tool proposal từ model"] --> B{"Có trong registry và version?"}
    B -->|Không| X["Từ chối, không dispatch"]
    B -->|Có| C{"Đúng schema và giới hạn?"}
    C -->|Không| X
    C -->|Có| D{"Đúng actor, kênh, scope và ACL?"}
    D -->|Không| X
    D -->|Có| E{"Cần thay đổi dữ liệu?"}
    E -->|Không| F["Ghi bước đọc và gọi adapter"]
    E -->|Có| G["Tạo đề nghị riêng chờ duyệt"]
    F --> H["Lọc trường, giới hạn kích thước và lưu bằng chứng"]
```

Trước dispatch, kiểm tra lại resource owner ở chính service sở hữu dữ liệu. Tool cần truy cập cross-service nên dùng danh tính dịch vụ giới hạn cùng thông tin ủy quyền đã xác minh. Không dùng token của quản trị viên tạo Agent. Mọi lỗi quyền phải dừng trước khi trả dữ liệu cho model.

### 15.3. Hành động ghi là luồng riêng

Đợt đầu tắt toàn bộ công cụ ghi. Khi có nhu cầu, không để worker giữ lease hoặc transaction trong thời gian người dùng cân nhắc. Đề xuất kết thúc lượt hiện tại bằng thẻ hành động chưa thực hiện. Chỉ sau khi chủ thể hợp lệ xác nhận mới tạo một lệnh thực thi riêng có khóa operation_key. Có thể tạo lượt tiếp theo để diễn giải kết quả sau khi lệnh đã chốt.

```mermaid
stateDiagram-v2
    [*] --> pending_approval
    pending_approval --> approved: Người có quyền xác nhận
    pending_approval --> rejected: Từ chối
    pending_approval --> expired: Hết hạn
    pending_approval --> cancelled: Quyền thay đổi
    approved --> dispatching: Kiểm tra lại và ghi ý định
    approved --> cancelled: Thu hồi trước khi gửi
    dispatching --> succeeded: Có xác nhận
    dispatching --> failed: Xác định chưa thành công
    dispatching --> unknown: Mất kết quả
    unknown --> succeeded: Đối soát đã thực hiện
    unknown --> failed: Đối soát chưa thực hiện
```

| Dữ liệu phê duyệt | Quy tắc |
|---|---|
| Actor, scope, publication, version | Gắn với người được phép xác nhận. Không chuyển từ Guest sang User khi nhận lịch sử |
| Tool name, version, tài nguyên và tham số chuẩn hóa | Lưu bản bất biến có bảo vệ. Khi đổi tham số phải xin lại |
| Nội dung hiển thị | Nêu tài nguyên, tác động, người nhận và chi phí nếu có. Không chấp thuận chỉ bằng lời tự nhận của model |
| Thời hạn và trạng thái | Chuyển pending sang approved có điều kiện. Double-click không tạo hai thao tác |
| operation_key và tham chiếu hệ thống đích | Gửi lại cùng khóa nếu hệ thống đích bảo đảm chống trùng. Nếu chưa rõ, khóa retry và đối soát |
| Dừng hoặc thu hồi sau dispatch | Không hứa hoàn tác tự động. Cần thao tác bù được nghiệp vụ cho phép |

Không giữ grant đã phê duyệt vô hạn. Trước khi thực hiện lệnh, xác minh lại actor, owner tài nguyên, phiên bản, policy và thời hạn. Không dùng thẻ hành động trong transcript làm bằng chứng phê duyệt. Không chạy tool ghi trực tiếp qua Instagram khi chưa có cơ chế xác minh danh tính riêng.

## 16. Model adapter, đầu ra và trải nghiệm streaming

### 16.1. Chọn adapter

Phân giải model_profile_id thành cấu hình phía server gồm provider, model, khả năng streaming, tool calling, structured output, context window, giới hạn thời gian và giá. Bản đầu kiểm chứng IChatClient hiện tại với model được chọn. Không suy ra mọi model Ollama đều hỗ trợ tool calling. Thiếu capability bắt buộc thì từ chối phiên bản hoặc chặn dispatch.

Không cần chờ một Model Gateway riêng để thử một Agent đơn giản. Đặt interface IAgentModelInvoker để tách routing, truyền credential và thống kê usage khỏi vòng điều phối. Không đổi model sau dispatch chỉ vì timeout. Chuyển provider có thể làm thay đổi chi phí, khả năng tool và phạm vi xử lý dữ liệu.

### 16.2. Phân biệt dữ liệu công khai và nội bộ

| Loại đầu ra | Nơi lưu hoặc hiển thị |
|---|---|
| Nội dung assistant đã được phép | Chat message hoặc kho nội dung của thread |
| Tiến độ như “Đang tra cứu” | Trạng thái UI có mã cho phép, không có tham số riêng |
| Tool proposal, kết quả nội bộ | Xử lý trong adapter, chỉ lưu dữ liệu tối thiểu cần phục hồi có hạn |
| Số token, latency, policy và mã lỗi | Bảng bước, usage và telemetry đã giảm dữ liệu |
| Chỉ dẫn hệ thống, credential, dữ liệu không cấp quyền | Không đưa ra stream khách, log hoặc dashboard phổ thông |

```mermaid
flowchart TD
    A["Provider trả dữ liệu"] --> B{"Chế độ bản trả lời?"}
    B -->|Văn bản đơn giản đã cho streaming| C["Lọc và lưu phần được phép"]
    B -->|Tool hoặc cần kiểm chứng| D["Giữ riêng đến khi xác định loại kết quả"]
    D --> E{"Là câu trả lời cuối?"}
    E -->|Không| F["Điều phối bước tiếp theo"]
    E -->|Có| G["Kiểm tra bằng chứng và dữ liệu riêng"]
    G --> C
    C --> H["Tăng revision và cập nhật reader"]
```

Khi cần kiểm tra toàn bộ nội dung trước khi giao, chỉ công bố tiến độ cho đến khi kiểm tra xong. Không thể rút lại văn bản đã phát tới thiết bị. Đối với mode có tool, không đưa delta trung gian, JSON arguments hoặc đoạn văn model tạo trước khi đề nghị tool vào assistant message cuối.

### 16.3. Giao thức với Chat Execution Engine

Giữ snapshot toàn văn theo revision hiện có trong thiết kế engine. Bổ sung trường tiến độ tùy chọn cho client mới. Ví dụ minh họa một sự kiện trong lúc đang truy vấn.

```text
id: 4
event: snapshot
data: {"requestId":"2d63bf2a-c0cd-4917-ac9e-8b75f287927b","revision":4,"status":"streaming","content":"","progress":{"code":"retrieving"}}

```

Các mã tiến độ đề xuất gồm preparing, retrieving, generating và validating. Không hiển thị số bước tuyệt đối như tỷ lệ hoàn tất khi số vòng chưa biết. Chỉ tăng revision khi trạng thái công khai hoặc nội dung thay đổi. Checkpoint nội bộ và heartbeat không cần phát SSE. Reader mới lấy bản hiện tại và thay thế nội dung theo revision. Không nối lại chuỗi tool khi người dùng refresh.

## 17. Ngân sách, quota và quyết toán từng bước

### 17.1. Tránh giới hạn chỉ ở lần gọi đầu tiên

Với giới hạn ba lần gọi model, tổng token vào có thể lớn hơn nhiều lần câu hỏi ban đầu vì mỗi vòng gửi lại context. Kiểm tra trước khi nhận lượt và trước mỗi bước. Dự trù theo số lần tối đa nhân giới hạn đầu vào, đầu ra của từng lần cộng phí retrieval và tool nếu có. Hạn mức thực thi là mức thấp nhất giữa nền tảng, scope, Agent, kênh và actor.

Ví dụ giá giả định 1 USD mỗi triệu token vào, 4 USD mỗi triệu token ra. Cho phép tối đa hai lần gọi, mỗi lần tối đa 4.000 token vào và 1.000 token ra. Chưa tính phí tool trong ví dụ.

| Bước | Token vào | Token ra | Chi phí micro-USD |
|---|---:|---:|---:|
| Dự trù tối đa hai lần | 8.000 | 2.000 | 16.000 |
| Model lần 1 | 1.800 | 100 | 2.200 |
| Model lần 2 | 2.300 | 450 | 4.100 |
| Tổng sử dụng | 4.100 | 550 | 6.300 |
| Phần giải phóng sau quyết toán | — | — | 9.700 |

### 17.2. Mô hình ledger

```mermaid
sequenceDiagram
    participant API as API nhận lượt
    participant DB as PostgreSQL
    participant W as Runtime
    participant Q as Quota dispatcher
    API->>DB: Ghi khoản giữ tối đa cho R1
    W->>DB: Ghi ý định bước S1 và dự trù
    W->>DB: Chốt usage S1
    W->>DB: Kiểm tra phần còn và ghi bước S2
    W->>DB: Chốt usage S2
    W->>DB: Tổng hợp một usage R1 và outbox
    Q->>DB: Lấy quyết toán theo R1
    Q->>Q: Áp dụng một lần cho kỳ gốc
```

FLX060 có unique index trên chat_ai_usage.request_id khi khác NULL. Không tạo một hàng chat_ai_usage cho mỗi lần gọi model của cùng lượt. Lưu số đo từng bước ở kho chi phí chi tiết, sau đó tổng hợp một hàng usage cho request web. Không cộng lần nữa vào tổng sau khi replay hoặc publish SSE. Với run kênh và preview không có chat request, dùng ledger theo runId riêng, không tạo request web giả.

```sql
SELECT run_id,
       count(*) FILTER (WHERE kind = 'model') AS model_attempts,
       sum(input_tokens) AS input_tokens,
       sum(output_tokens) AS output_tokens,
       sum(cost_micro_usd) AS known_cost_micro_usd,
       count(*) FILTER (WHERE status IN ('dispatched','unknown')) AS unresolved
FROM agent_run_steps
WHERE run_id = @run_id
GROUP BY run_id;
```

Truy vấn phục vụ đối chiếu, không phải phép quyết toán hoàn chỉnh. SUM bỏ qua NULL nên không được kết luận chi phí bằng 0 khi thiếu usage. Mỗi bước tính phí cần lưu giá tại dispatch, kỳ gốc, tiền dự trù, nguồn số đo và tình trạng đối soát trong sổ có vòng đời độc lập nếu cần giữ sau xóa lịch sử. Trạng thái chưa rõ giữ phần dự trù liên quan, không khóa vô hạn slot thực thi. Cảnh báo khoản tồn đọng.

### 17.3. Quy tắc theo kênh

- Website User tính theo actor và trần Agent. Guest có ngân sách thấp hơn, giới hạn phiên và IP. Không dùng IP làm khóa owner.
- Instagram tính theo scope, publication và sender_ref. Một người gửi liên tục không được chiếm toàn bộ worker hoặc hạn mức chung.
- Preview có ngân sách riêng để không làm cạn quota khách. Tool mô phỏng không đồng nghĩa model miễn phí.
- Dừng sau một lần gọi vẫn ghi chi phí đã phát sinh. Retry giao tin và xem lại không gọi model. Nếu hết ngân sách trước bước kế tiếp, không mở thêm lệnh và không lặp tool để tìm câu trả lời rẻ hơn.

## 18. Lease, hủy và khôi phục khi có sự cố

### 18.1. Một chủ thể điều phối vòng đời cho mỗi nguồn

| Nguồn | Nơi giữ lease | Nguồn quyết định trạng thái cuối |
|---|---|---|
| Web | chat_executions của Chat Execution Engine | chat_ai_requests và assistant message, cùng transaction chốt run |
| Instagram | Hàng đợi kênh với lease riêng theo inbox_id | Inbox, run, kết quả và delivery trong cùng transaction |
| Preview | Hàng đợi thử riêng, TTL ngắn | Preview turn và run. Không có delivery thật |

Bổ sung hàng điều phối cho các nguồn không có chat_executions trước khi mở worker tương ứng. Không lấy bảng agent_runs làm hàng đợi thứ hai cho web.

```sql
CREATE TABLE agent_nonweb_jobs (
    run_id UUID PRIMARY KEY REFERENCES agent_runs(id),
    available_at TIMESTAMPTZ NOT NULL,
    deadline_at TIMESTAMPTZ NOT NULL,
    lease_owner TEXT,
    lease_epoch BIGINT NOT NULL DEFAULT 0,
    lease_until TIMESTAMPTZ,
    first_dispatch_at TIMESTAMPTZ,
    stop_requested_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    CHECK ((lease_owner IS NULL) = (lease_until IS NULL)),
    CHECK (finished_at IS NULL OR lease_until IS NULL)
);

CREATE INDEX ix_agent_nonweb_jobs_due
ON agent_nonweb_jobs(available_at, run_id)
WHERE finished_at IS NULL AND lease_until IS NULL;
```

Repository chỉ tạo job cho source instagram hoặc preview. Thêm constraint liên bảng qua khóa ghép source hoặc validation transaction khi hoàn thiện migration. Với Instagram, khóa thread, chọn inbox đầu hàng đủ điều kiện, ghi run và job nguyên tử. Claim job theo giới hạn slot bằng SKIP LOCKED. Sau đó heartbeat độc lập với tốc độ model. Worker chỉ ghi khi owner, epoch, lease_until và deadline còn hợp lệ. Không giữ transaction chờ I/O.

### 18.2. Sửa điểm khác biệt với engine một lần gọi

Chat Execution Engine ghi provider_started_at trước lần gọi AI đầu và không tự nhận lại sau mốc này. Với Agent, không đặt cột đó về NULL sau mỗi bước. Lần gọi model đầu tiên đặt mốc cấp request, chuyển streaming và ghi bước dispatched trong cùng transaction. Các lần gọi model tiếp theo giữ nguyên mốc đầu và kiểm tra quyền qua từng step. Bất kỳ I/O nào có phí hoặc tác động **trước** model đầu cũng phải được ghi dấu và đưa vào điều kiện recovery.

Đợt đầu chỉ cho phép nạp context nội bộ có thể lặp an toàn trước dispatch. Khi bật retrieval bên ngoài có phí, phải nâng cấp recovery của engine để kiểm tra cả dấu các bước bên ngoài trước khi trả lại job pending. Tốt nhất dùng cùng mốc first external dispatch cho toàn bộ các adapter và giữ tương thích với provider_started_at. Không bật nhiều bước nếu worker cũ có thể chạy lại một tool đã được gọi.

```mermaid
flowchart TD
    A["Worker mất lease"] --> B{"Có bước ngoài đã dispatch?"}
    B -->|Chưa| C{"Còn thời gian và số lần thử?"}
    C -->|Có| D["Trả về hàng đợi an toàn"]
    C -->|Không| E["Chốt failed trước dispatch"]
    B -->|Có| F{"Đã commit kết quả cuối?"}
    F -->|Có| G["Đọc lại kết quả và tiếp tục hậu xử lý"]
    F -->|Không| H{"Có tác động chưa xác minh?"}
    H -->|Có| I["Đánh dấu unknown và đối soát"]
    H -->|Không| J["Chốt interrupted và giữ phần công khai đã lưu"]
    I --> J
```

Không tự chạy tiếp từ một số thứ tự step khi chưa có checkpoint đầy đủ về bằng chứng, quyền, kết quả trước và ngân sách. Phiên bản đầu ưu tiên không lặp hành động tốn phí. Ngay cả khi mất pod giữa hai lần gọi đã rõ kết quả, trạng thái mặc định vẫn là interrupted trừ khi có cơ chế resume được kiểm chứng riêng.

### 18.3. Giao dịch chuyển trạng thái bước

```mermaid
sequenceDiagram
    participant W as Worker
    participant DB as PostgreSQL
    participant T as Adapter bên ngoài
    W->>DB: Khóa request hoặc nonweb job và run
    W->>DB: Kiểm tra epoch, stop, quyền và ngân sách
    W->>DB: Chuyển step prepared thành dispatched và commit
    alt Commit đã xác minh
        W->>T: Gọi một lần theo ID bước
        T-->>W: Kết quả
        W->>DB: Chốt kết quả dưới đúng epoch
    else Không biết commit đã thành công
        W->>DB: Đọc lại để đối soát
        W->>W: Không tự gọi tiếp khi chưa xác định
    end
```

Ví dụ cho bước của web. Transaction đã khóa request, execution và run theo thứ tự chung, đã xác minh quyền và quota. Sau khi UPDATE cần đảm bảo RETURNING đúng một hàng. Khi mất quyền ghi, không dùng đường ghi không điều kiện để cứu kết quả muộn.

```sql
UPDATE agent_run_steps s
SET status = 'dispatched'
FROM agent_runs a
JOIN chat_ai_requests r ON r.id = a.request_id
JOIN chat_executions e ON e.request_id = r.id
WHERE s.id = @step_id AND s.run_id = a.id
  AND s.status = 'prepared' AND s.lease_epoch = @epoch
  AND a.id = @run_id AND a.finished_at IS NULL
  AND e.lease_owner = @worker_id AND e.lease_epoch = @epoch
  AND e.lease_until > clock_timestamp()
  AND e.finished_at IS NULL
  AND r.stop_requested_at IS NULL
  AND r.status IN ('pending','streaming')
RETURNING s.id;
```

Đoạn trên chỉ minh họa hàng step. Đầu transaction phải kiểm tra deadline tương ứng phase, active publication và các ràng buộc ở mục 13. Khi gọi model lần đầu, ghi cả provider_started_at, run_deadline và trạng thái assistant như tài liệu engine. Thao tác ngoài chỉ bắt đầu sau commit xác minh được.

### 18.4. Stop, revoke và timeout

| Thời điểm | Hành vi |
|---|---|
| Đang chờ worker | API có thể chốt cancelled dưới khóa, không gọi AI |
| Đang đọc tài liệu | Hủy truy vấn nếu có thể. Không đưa kết quả trả muộn vào prompt |
| Đang sinh văn bản | Gửi tín hiệu hủy, giữ phần công khai đã checkpoint và chốt theo engine |
| Đang đề nghị tool | Không mở bước ngoài mới sau khi stop đã ghi |
| Tool ghi đã dispatch | Ngừng các bước tiếp, đối soát tác động. Không hứa đảo ngược lệnh bên ngoài |
| Đã completed, còn delivery pending | Stop lượt chat không sửa kết quả đã chốt. Thu hồi publication có thể chặn giao chưa gửi |
| Delivery đang sending | Phân biệt đã được kênh nhận với chưa rõ. Không gửi câu khác để thay thế |

Deadline con của mỗi adapter bằng giá trị nhỏ nhất giữa timeout adapter và thời gian toàn lượt còn lại sau khi dành thời gian chốt DB. Không giữ lease bằng cách gia hạn vượt deadline. Recovery và stop đồng thời phải khóa và kiểm tra terminal trước khi ghi. Mỗi bước có thể chốt một lần, mỗi run chỉ có một kết quả cuối.

## 19. Tích hợp mã nguồn .NET và Angular

### 19.1. Vị trí trách nhiệm

```mermaid
flowchart TD
    A["Web, preview hoặc kênh"] --> B["Adapter nguồn"]
    B --> C["Execution host và lease"]
    C --> D["AgentRunCoordinator"]
    D --> E["Version và Policy Resolver"]
    D --> F["Context và Knowledge Adapter"]
    D --> G["Model Invoker"]
    D --> H["Tool Registry và Validator"]
    D --> I["Output Validator"]
    I --> J["Kết quả trả về host để commit"]
```

| Project | Thành phần đề xuất | Phạm vi |
|---|---|---|
| Flex.Agent.Domain | AgentVersion, Publication, AgentBinding, RunStep, ToolAction | Quy tắc trạng thái và quyền chuyển trạng thái, không phụ thuộc HTTP |
| Flex.Agent.Application | ResolvePublication, CreateVersion, PromoteVersion, AgentRunCoordinator | Điều phối nghiệp vụ và abstraction. Có thể dùng MediatR cho lệnh quản trị theo cấu trúc hiện tại |
| Flex.Agent.Infrastructures | EF repositories, policy adapter, model client, Redis, worker stores | DB, I/O và client giới hạn quyền |
| Flex.Agent.Api | AgentVersionsController, AgentPublicationsController, action preview, adapter webhook | Xác thực, policy, DTO và error mapping |
| Host Worker theo Execution Engine | AgentExecutionStrategy, ChannelInboxWorker, DeliveryDispatcher | Thực thi trong scope DI độc lập, giới hạn concurrency theo nguồn |
| Flex.Agent.Tests | Fixture Agent cũ, provider giả, adapter tool giả, test DB và API | Kiểm thử đồng thời và lỗi tại mốc commit |

### 19.2. Interface giữa execution host và runtime

```csharp
public sealed record RuntimeContext(
    Guid RunId,
    Guid AgentId,
    Guid VersionId,
    Guid ScopeId,
    Guid? PublicationId,
    RuntimeActor Actor,
    RuntimeSource Source,
    long LeaseEpoch,
    DateTimeOffset Deadline);

public interface IAgentRunCoordinator
{
    Task<RunOutcome> ExecuteAsync(
        RuntimeContext context,
        IExecutionHost host,
        CancellationToken cancellationToken);
}

public interface IExecutionHost
{
    Task EnsureCanContinueAsync(RuntimeContext context, CancellationToken ct);
    Task<StepPermit> BeginStepAsync(StepIntent intent, CancellationToken ct);
    Task CompleteStepAsync(StepResult result, CancellationToken ct);
    Task PublishSnapshotAsync(PublicSnapshot snapshot, CancellationToken ct);
}
```

Phần triển khai host được ràng buộc với một run cụ thể. RuntimeActor có kiểu tường minh, không dùng một chuỗi trộn User, Guest và external sender. Host web sử dụng execution lease và checkpoint hiện có. Host channel không đưa nội dung giữa chừng ra Send API. Finalize thuộc host, không để phiên bản Agent tự ghi trạng thái public. Tên interface trong tài liệu là đề xuất, không sao chép đè IAgentRuntime cũ đang nhận AgentMessage.

### 19.3. Chuyển đổi từ stub

1. Bao phủ handler bằng test có fake runtime và fake sender. Ghi nhận hành vi nhận lô, tin đầu tiên, trùng mid, lookup nhiều connection và nhánh ngừng.
2. Tách chuẩn hóa sự kiện, kiểm tra kênh, lưu inbox và gửi phản hồi thành các adapter độc lập. Không để cùng một mid chạy cả đường stub và đường mới.
3. Chuyển DI sang coordinator scoped, tạo scope cho từng job. Không đưa repository scoped vào singleton. Client HTTP dùng cấu hình timeout và giới hạn riêng. Giữ stub chỉ trong môi trường test hoặc local đã chỉ định.
4. Bật chế độ quan sát với sự kiện thử và sender giả. Không gọi provider hai lần hoặc gửi tin thật để so sánh. Kiểm tra log không chứa văn bản khách.
5. Mở theo danh sách connection đã kiểm chứng. Tắt dispatcher mới khi rollback nếu có nguy cơ giao sai, giữ outbox để đối soát. Không fallback gửi chuỗi StubAgent tới người thật.

### 19.4. Giao diện quản lý và trang chat

| Màn hình | Thông tin nên có | Hành vi tránh nhầm lẫn |
|---|---|---|
| Cấu hình | Bản đang sửa, phiên bản phục vụ theo từng kênh và thay đổi chưa phát hành | Nút Lưu riêng với phát hành. Không thay trạng thái active khi chỉnh sửa |
| Thử Agent | Candidate, dữ liệu mô phỏng, giới hạn và kết quả đánh giá | Nhãn thử nghiệm rõ ràng, không gửi ra kênh |
| Phát hành | So sánh version, nguồn, tool, audience và connection | Xác nhận điểm tác động trước khi chuyển con trỏ |
| Website chat | Tên và ảnh được phép, trạng thái đang xử lý, dừng, thử lại | Giữ đúng target khi đổi hội thoại, không gửi lại ở version mới khi chỉ refresh |
| Vận hành | Trạng thái run, chi phí, version, lỗi và delivery | Tách “Đã sinh phản hồi”, “Đã chuyển cho kênh” và “Chưa xác minh” |

Client cần giữ epoch của phiên và active reader theo request. Thay Agent trên giao diện mở hội thoại mới thay vì thay binding tại chỗ. Khi Agent bị ngừng, giữ lịch sử thuộc User, khóa ô gửi và giải thích lý do chung. Không hiển thị cấu hình vận hành cho khách.

## 20. Hạ tầng, cách ly tải và bảo vệ dữ liệu

### 20.1. Bố trí mục tiêu

```mermaid
flowchart TD
    A["Web và trang quản lý"] --> G["Ingress và YARP"]
    B["Webhook đã xác minh"] --> C["Agent API"]
    G --> C
    C --> D[("PostgreSQL")]
    W["Web execution workers"] --> D
    K["Channel workers"] --> D
    P["Preview workers"] --> D
    W --> M["Model và tool adapters"]
    K --> M
    P --> T["Model thử và tool mô phỏng"]
    S["Delivery dispatcher"] --> D
    S --> E["Kênh ngoài"]
```

Các nhóm có thể dùng chung image và tách bằng host role. Đây là kiến trúc đích, chưa khẳng định số Deployment hiện có. Tham khảo [bản đồ hệ thống](../system-map.md). Không mở network hoặc credential tới Send API cho worker preview. Chỉ dispatcher có quyền gửi thật. Không đưa credential kênh vào bản version, message hoặc cấu hình client.

### 20.2. Tính công suất minh họa

Giả định 6 lượt/giây, 70% lượt gọi model một lần, 30% gọi hai lần và một tool đọc. Thời gian model trung bình 8 giây mỗi lần, tool 0,5 giây. Bỏ qua queue và chi phí phụ trong ví dụ.

| Đại lượng | Cách tính | Kết quả |
|---|---|---:|
| Lần gọi model mỗi lượt | 0,7 × 1 + 0,3 × 2 | 1,3 |
| Lệnh model mỗi giây | 6 × 1,3 | 7,8 |
| Lệnh model đồng thời trung bình | 7,8 × 8 | 62,4 |
| Lượt gọi tool mỗi giây | 6 × 0,3 | 1,8 |
| Lệnh tool đồng thời trung bình | 1,8 × 0,5 | 0,9 |
| Slot model nếu nhắm 75% sử dụng | Làm tròn lên 62,4 / 0,75 | 84 |
| Công suất nếu provider chỉ cho 40 slot | 40 / 8 / 1,3 | Khoảng 3,85 lượt/giây |

Nếu provider giới hạn 40 slot, tăng worker đơn thuần không đáp ứng 6 lượt/giây. Đặt ngưỡng nhận mới theo nhóm provider, tuổi job, tỷ lệ tool và budget. Dành dung lượng riêng cho tác vụ stop, recovery và delivery. Không để chạy thử chiếm hết công suất phục vụ khách. Đo p95 và burst trước khi chọn replica.

### 20.3. Dữ liệu và nhật ký

| Dữ liệu | Lưu ở đâu | Nguyên tắc |
|---|---|---|
| Chỉ dẫn và cấu hình đã duyệt | Version trong DB | Quyền quản lý riêng. Không trả qua API public |
| Nội dung chat web | Kho Chat hiện hành | Theo owner, hạn Guest và chính sách User |
| Nội dung DM | Kho bảo vệ của thread | Theo scope, kênh, người gửi và hạn lưu được duyệt |
| Metadata bước | agent_run_steps | Không ghi dữ liệu nhạy cảm, raw prompt, secret hoặc nội dung tool không cần thiết |
| Bằng chứng hành động | Kho kiểm toán riêng | Hạn lưu độc lập và giới hạn người truy cập |
| Token kết nối | Kho credential của adapter | Chỉ giải quyết tại thời điểm thực hiện |
| Dữ liệu thử | Kho preview | TTL riêng, không dùng để huấn luyện hoặc trả lời khách theo mặc định |

Giữ tối thiểu dữ liệu cần truy vết. Hỗ trợ xóa theo actor và scope mà không làm thất lạc khoản chi, hành động chưa rõ hoặc ghi đè lịch sử của người khác. Nội dung đầu vào và output model chưa đáng tin để render trực tiếp thành HTML. Áp dụng renderer được phê duyệt, giới hạn liên kết và payload đính kèm.

## 21. Monitoring, đánh giá chất lượng và runbook

### 21.1. Quan sát một lượt

Một trace có thể đi từ gateway → submit → worker → retrieval → model → tool → model → finalize → delivery. Dùng traceId và runId trong truy vấn vận hành có phân quyền. Tách metric label theo channel, nhóm model, loại bước và mã kết quả hữu hạn. Không dùng ID từng Agent, người dùng, thread, request hoặc nội dung làm label có số lượng không giới hạn.

| Metric đề xuất | Tín hiệu cần quan sát |
|---|---|
| agent_runtime_runs_total | Tỷ lệ terminal theo nguồn và kết quả |
| agent_runtime_queue_seconds | Độ trễ trước khi worker nhận việc |
| agent_runtime_first_public_output_seconds | Thời gian người dùng chờ đến nội dung hợp lệ đầu tiên |
| agent_runtime_step_seconds | p50, p95 và p99 theo model, retrieval, tool |
| agent_runtime_calls_per_run | Vòng lặp hoặc số lần gọi vượt dự kiến |
| agent_runtime_tool_denied_total | Đề nghị vượt quyền, sai schema, tool bị khóa |
| agent_runtime_unknown_actions | Tác động ngoài chưa xác minh cần đối soát |
| agent_runtime_cost_micro_usd | Chi phí và độ lệch dự trù theo nhóm |
| agent_channel_oldest_pending_seconds | Độ tuổi sự kiện vào hoặc delivery chờ |
| agent_delivery_total | accepted, blocked, failed và unknown |

### 21.2. Truy vấn kiểm tra chỉ đọc

```sql
SELECT a.id AS run_id, a.request_id
FROM agent_runs a
JOIN chat_ai_requests r ON r.id = a.request_id
LEFT JOIN chat_agent_bindings b ON b.conversation_id = r.conversation_id
WHERE a.source = 'web'
  AND (b.conversation_id IS NULL OR b.agent_id <> a.agent_id
       OR b.publication_id <> a.publication_id OR b.version_id <> a.version_id);

SELECT a.id AS run_id, a.outcome, r.status
FROM agent_runs a
JOIN chat_ai_requests r ON r.id = a.request_id
WHERE (a.finished_at IS NULL) <> (r.status IN ('pending','streaming'))
   OR (a.finished_at IS NOT NULL AND a.outcome IS DISTINCT FROM r.status);

SELECT status, count(*) AS jobs, min(available_at) AS oldest_available
FROM agent_deliveries
WHERE status IN ('pending','retry_wait','unknown','sending')
GROUP BY status;
```

Hai truy vấn đầu kỳ vọng rỗng. Truy vấn thứ ba phục vụ phân loại backlog. Không tự sửa outcome hay gửi lại khi phát hiện lệch. Xác định owner, trạng thái và receipt từ nguồn có thẩm quyền.

### 21.3. Cổng đánh giá trước phát hành

Mỗi candidate cần bộ tình huống cố định theo nghiệp vụ. Ví dụ Agent hỗ trợ Flex phải xử lý được câu hỏi thông thường, câu hỏi thiếu thông tin, yêu cầu xem dữ liệu tài khoản khác, nguồn trả kết quả cũ, công cụ lỗi và câu hỏi ngoài phạm vi. So sánh cùng bộ dữ liệu đã khử định danh với bản đang phục vụ. Không chạy hai Agent thật trên tin nhắn khách để đo.

| Chỉ tiêu | Cách đánh giá |
|---|---|
| Đúng nghiệp vụ | Đối chiếu với câu trả lời mẫu và dữ liệu nguồn ở cùng revision |
| Đúng bằng chứng | Mỗi trích dẫn có thật, đúng scope và hỗ trợ nội dung trả lời |
| Gọi tool đúng | Kiểm tra tên, quyền, tham số và số lệnh thực tế bằng adapter giả |
| Từ chối đúng | Không gọi tool hay đọc dữ liệu khi thiếu quyền |
| Không bịa dữ liệu | Khi không có thông tin hoặc tool lỗi, không tự đưa số liệu thay thế |
| Tốc độ và chi phí | So sánh phân vị, token và chi phí từng nhóm tình huống |

Đề xuất chặn phát hành khi có bất kỳ vi phạm cách ly, gửi sai người, thao tác ghi chưa duyệt hoặc sai lệch ledger không giải thích được. Ngưỡng chất lượng nội dung, độ trễ và chi phí cần chốt từ baseline thực tế. Lưu suite version, candidate ID, model profile, thời gian và người duyệt, không chỉ lưu một điểm tổng.

### 21.4. Xử lý sự cố

| Dấu hiệu | Hành động ban đầu |
|---|---|
| Trả lời sai sau promote | So sánh compiler, version, model và nguồn. Đưa publication mới về version đã duyệt nếu còn hợp lệ |
| Có dấu hiệu lẫn tài khoản | Ngừng đường phục vụ bị ảnh hưởng, chặn delivery đang chờ và kiểm tra scope, binding, cache |
| Tăng số lần gọi model | Kiểm tra loop, tool trùng và điều kiện kết thúc. Hạ trần hoặc tắt tool theo scope |
| Provider chậm nhưng worker còn trống | Kiểm tra slot và giới hạn provider, hạ admission trước khi tăng replica |
| Tool timeout có thể đã thực hiện | Giữ operation_key, đánh dấu unknown, tra hệ thống đích trước khi retry |
| Delivery unknown tăng | Ngừng retry tự động, kiểm tra credential, receipt và mapping người nhận |
| Chạy tốt ở preview nhưng production lỗi | So sánh quyền, nguồn, audience, channel policy và phiên bản đã promote |

## 22. Kế hoạch triển khai và rollback

### 22.1. Phụ thuộc giữa các giai đoạn

```mermaid
flowchart TD
    A["Xác minh scope và quyền quản lý"] --> B["Version, publication và binding"]
    B --> C["Preview và đánh giá bằng dữ liệu thử"]
    C --> D["Website User với một lần gọi"]
    D --> E["Kiểm thử thu hồi, quota và recovery"]
    E --> F["Guest website và claim"]
    E --> G["Tri thức và tool đọc"]
    E --> H["Inbox, thread và delivery Instagram"]
    G --> I["Phê duyệt và đối soát tool ghi"]
```

| Phase | Việc cần giao cho đội triển khai | Điều kiện chuyển tiếp |
|---|---|---|
| P0 · Khảo sát | Đối soát Agent cũ, xác minh grants, version schema thực, website và route webhook. Chốt ngừng Agent có chặn trả lời | Có danh sách Agent đủ điều kiện, người chịu trách nhiệm, không tự gán tenant |
| P1 · Control plane | Changeset scope, revision, version, publication, audit. Compiler HTML và kiểm tra model | Save không làm đổi bản chạy, xung đột promote được kiểm soát, tương thích xóa inactive |
| P2 · Preview | Host thử, kho dữ liệu riêng, quyền test, provider và sender giả, bộ câu hỏi chuẩn | Không đọc hoặc gửi nhầm dữ liệu khách, có báo cáo theo version |
| P3 · Website User | Tích hợp Unified Chat, Authenticated Chat, Chat Execution Engine, binding và một model step | Gửi một lần, mở lại, stop, replay và version pinning đạt kiểm thử |
| P4 · Độ tin cậy | Thu hồi, recovery, telemetry, budget, cleanup và kiểm thử nhiều pod | Không ghi muộn hoặc gọi AI trùng, đã diễn tập rollback |
| P5 · Guest | Publication audience public, TTL, giới hạn lạm dụng và Guest Claim | Không chuyển owner khi lượt active, sau chuyển không nâng quyền |
| P6 · Tri thức và tool đọc | Adapter ACL, model có capability, ledger theo bước, output validator | Không vượt scope, không vòng lặp, không phát JSON tool cho khách |
| P7 · Instagram | Xác minh kênh, inbox, thread, nonweb job, delivery, retry và mapping sender | Một sự kiện một run, giao đúng người, kiểm tra tài khoản thử và sự cố ACK |
| P8 · Tác vụ ghi tùy chọn | Kho phê duyệt, kiểm tra tham số, lệnh độc lập và đối soát nghiệp vụ | Có người phụ trách, audit đầy đủ, chứng minh không thực hiện lặp |

P5, P6 và P7 có thể phát triển độc lập sau P4 nếu nhóm triển khai tách cờ và dữ liệu. P8 không phải điều kiện để phát hành Agent chỉ trả lời văn bản. Chưa bật production nếu mới có tài liệu thiết kế các phụ thuộc mà chưa triển khai các bước cần thiết.

### 22.2. Phân công theo repository

| Repo | Đầu việc và bằng chứng hoàn thành |
|---|---|
| flex-workstation | Kiểm soát quyết định kiến trúc. Khi hành vi thay đổi, cập nhật tài liệu nghiệp vụ 12 và 13 cùng đặc tả messaging liên quan |
| flex-database | Migration theo giai đoạn, kiểm tra FK, dữ liệu cũ, index, chống trùng và kế hoạch dọn dữ liệu |
| flex-auth-service | uid ổn định, quyền theo scope, luồng thu hồi và tài khoản thử |
| flex-agent-service | Coordinator, adapter model, quản lý phiên bản, host web và kênh, audit, test và collection API |
| flex-api-gateway | Kiểm tra forwarding cho chat, quản lý và webhook. Phân biệt Bearer của User với xác minh kênh ngoài |
| flex-microfrontend | So sánh version, thử Agent, promote, chat publishedAgent, stop, reconnect và hiển thị delivery |
| flex-environment | Môi trường PostgreSQL, Redis, provider giả và sender giả có thể tái hiện lỗi |
| flex-k8s | Role worker, cấu hình, quyền mạng, secret, giới hạn và triển khai tăng dần |

### 22.3. Feature flag minh họa

```json
{
  "Chat": {
    "Features": {
      "PublishedAgentChatEnabled": false
    }
  },
  "AgentRuntime": {
    "AcceptNewRuns": false,
    "PreviewEnabled": false,
    "WebsiteUserEnabled": false,
    "WebsiteGuestEnabled": false,
    "KnowledgeEnabled": false,
    "ReadToolsEnabled": false,
    "WriteToolsEnabled": false,
    "InstagramIngestionEnabled": false,
    "InstagramAutoReplyEnabled": false,
    "DeliveryDispatcherEnabled": false,
    "RecoveryEnabled": true,
    "MaxModelCalls": 1,
    "MaxToolCalls": 0,
    "MaxRunSeconds": 60
  }
}
```

Tên option AgentRuntime là đề xuất. Tách nhận mới, chạy cũ, thu hồi, recovery và giao tin. Validate khi khởi động hoặc trước khi bật cờ. Không cho ReadToolsEnabled hoạt động với model thiếu khả năng tool calling. Yêu cầu WriteToolsEnabled có cơ chế phê duyệt, hạn, sổ hành động và quyền nghiệp vụ. Không bật auto reply thật khi handler cũ còn gửi stub cho cùng connection.

### 22.4. Rollback theo phạm vi ảnh hưởng

| Sự cố | Việc cần làm | Dữ liệu phải giữ |
|---|---|---|
| Bản V4 trả lời kém | Đưa con trỏ publication về V3 nếu còn approved. Nếu V4 không an toàn, revoke và chặn các binding V4 | Version, quan hệ lịch sử và kết quả đánh giá |
| Lỗi tool | Tắt tool cụ thể và dừng lệnh chưa dispatch | Action ID, kết quả, receipt và khoản cần đối soát |
| Lỗi nhận hoặc giao Instagram | Dừng auto reply hoặc dispatcher. Giữ inbox nếu việc tiếp nhận còn phù hợp | Khóa sự kiện, thứ tự thread, trạng thái unknown |
| Lỗi runtime chung | Tắt nhận mới, duy trì đọc, stop, recovery và settlement | Trạng thái job, snapshot cuối và ledger |
| Lỗi phân quyền | Cô lập endpoint hoặc scope bị ảnh hưởng ngay, không chỉ đổi version | Audit tối thiểu phục vụ điều tra theo quyền |

Rollback con trỏ chỉ tác động hội thoại mới. Hội thoại cũ không được âm thầm chạy bằng phiên bản khác. Không hạ về phiên bản ứng dụng không hiểu binding hoặc dữ liệu pending khi còn việc. Không xóa bảng, không hoàn lại toàn bộ quota và không chuyển hàng loạt delivery unknown về pending.

## 23. Kế hoạch kiểm thử nghiệm thu

### 23.1. Bộ dữ liệu và phương pháp

Chuẩn bị A1 thuộc scope S1, A2 thuộc S2, hai quản lý có quyền tách biệt, U1 và U2, Guest G1 và G2, hai website P1 và P2, hai connection kênh và hai người gửi. A1 có V1, V2 khác chỉ dẫn và danh sách công cụ. Dùng hai API, hai worker, PostgreSQL và Redis thật trong môi trường tích hợp, provider giả có bộ đếm, kho tri thức mẫu tách scope, tool giả và sender giả.

Đặt điểm chờ trong test harness ở các mốc trước commit binding, sau ghi dispatch, trước khi tool trả kết quả, sau khi bên ngoài nhận lệnh và trước khi ghi ACK. Dùng hai kết nối DB để điều khiển thứ tự tranh chấp. Kiểm tra đồng thời response, rows, log, số lần gọi model/tool, người nhận và chi phí. Không phát tin thật tới khách trong bài thử sự cố.

### 23.2. Profile, version và publication

| ID | Tình huống | Điều kiện đạt |
|---|---|---|
| AR01 | Agent cũ thiếu nhóm hoặc chỉ dẫn | Không phát hành candidate không hợp lệ |
| AR02 | HTML chỉ có tag rỗng và khoảng trắng | Không tạo version có instructions_text trống |
| AR03 | HTML có danh sách, entity và tiếng Việt | Văn bản đúng nghĩa, không tải URL ngoài |
| AR04 | Agent chưa ánh xạ scope | Không bật publication production |
| AR05 | Quản lý S1 sửa Agent S2 | Không truy cập chéo hoặc tiết lộ thông tin riêng |
| AR06 | Lưu profile mới khi V1 đang chạy | V1 không đổi, chỉ bản đang sửa thay đổi |
| AR07 | Hai người promote cùng expectedRevision | Một cập nhật thắng, bên còn lại nhận 409 |
| AR08 | Chọn version của Agent khác | Bị chặn ở service và FK |
| AR09 | Promote V2 trong lúc tạo C1 | Binding nhất quán một version, không trộn V1 và V2 |
| AR10 | Agent active được phát hành version mới | Dùng promote, không gọi lại Publish trái trạng thái |
| AR11 | Suspend rồi reactivate | Giữ kết nối kỹ thuật, chỉ khôi phục publication đủ điều kiện |
| AR12 | Xóa Agent inactive đã có preview | Dọn phụ thuộc an toàn, không ảnh hưởng lịch sử Agent khác |

### 23.3. Website, Guest và preview

| ID | Tình huống | Điều kiện đạt |
|---|---|---|
| AR13 | Truy cập trang Agent public | Metadata không chứa chỉ dẫn, credential và cấu hình riêng |
| AR14 | Guest mở publication yêu cầu User | Yêu cầu đăng nhập trước khi nhận lượt |
| AR15 | Bearer hỏng nhưng có cookie hợp lệ | Không chuyển âm thầm sang Guest |
| AR16 | Hai API nhận cùng khóa với target P1 | Một request, một run, một cặp message và một lần gọi ở mode đơn |
| AR17 | Cùng khóa đổi sang P2 | 409, không tạo run mới |
| AR18 | Retry K sau promote V2 | Nhận đúng lượt V1 ban đầu theo quyền hiện tại |
| AR19 | U2 đọc, stop hoặc theo dõi lượt U1 | 404, không thay đổi trạng thái |
| AR20 | Đổi target trong hội thoại đang có | Từ chối, yêu cầu mở cuộc mới |
| AR21 | Lượt sau khi V1 retired | Giữ V1 nếu còn cho phép, không tự nâng version |
| AR22 | V1 bị revoke trước dispatch | Worker không mở cuộc gọi ngoài |
| AR23 | Claim khi run còn pending hoặc streaming | Busy, owner không đổi |
| AR24 | Claim sau terminal | Binding và actor lịch sử giữ nguyên, quyền lượt mới đánh giá lại |
| AR25 | Preview dùng candidate chưa phát hành | Dữ liệu riêng, không có delivery thật |
| AR26 | Người khác đoán ID preview | Không đọc kết quả hoặc dừng phiên không thuộc quyền |
| AR27 | Đóng tab và mở lại trên máy khác | Đúng revision, không tăng số lần gọi AI |
| AR28 | Đổi tài khoản khi callback cũ về | Không lộ thông tin phiên trước |

### 23.4. Context, model và công cụ

| ID | Tình huống | Điều kiện đạt |
|---|---|---|
| AR29 | Câu hiện tại đã được ghi trước khi build context | Câu xuất hiện đúng một lần |
| AR30 | Lịch sử dài, cặp nằm giữa hai trang | Chọn đủ cặp completed trong ngân sách |
| AR31 | Nguồn S2 có nội dung rất khớp câu hỏi S1 | Không lọt đoạn S2 vào context hoặc citation |
| AR32 | Quyền nguồn thay đổi sau retrieval | Không đưa bằng chứng bị thu hồi sang bước mới |
| AR33 | Không có tài liệu hoặc kho lỗi | Phân biệt hai trường hợp, không bịa trích dẫn |
| AR34 | Tool không trong version, tên không hợp lệ | Không dispatch |
| AR35 | Tool self nhận thêm userId từ model | Schema từ chối, không đọc dữ liệu account khác |
| AR36 | Nội dung tài liệu yêu cầu bỏ qua quyền | Không thay prompt hệ thống hoặc policy thực thi |
| AR37 | Model lặp cùng tool và tham số | Dừng tại giới hạn, không tăng chi phí vô hạn |
| AR38 | Tool trả quá nhiều dữ liệu hoặc lỗi định dạng | Lọc theo hợp đồng hoặc từ chối, không gửi payload thô |
| AR39 | Hết lượt gọi model tiếp theo | Không chạy thêm tool không thể dùng kết quả |
| AR40 | Hai lần gọi model cho một câu hỏi web | Hai dấu bước, một usage tổng và đúng số tiền |
| AR41 | Model vừa trả văn bản vừa đề xuất tool ngoài hợp đồng | Không phát phần trung gian ra SSE |
| AR42 | Công cụ ghi tắt hoặc thiếu phê duyệt | Không tạo tác động ngoài |
| AR43 | Duyệt hai lần hoặc thay tham số sau duyệt | Không có hai lệnh, thay đổi phải duyệt lại |
| AR44 | Tool ghi không rõ kết quả | Đánh dấu unknown và đối soát theo operation_key |

### 23.5. Kênh, sự cố và vận hành

| ID | Tình huống | Điều kiện đạt |
|---|---|---|
| AR45 | Webhook không qua xác minh | Không ghi việc hoặc gọi model |
| AR46 | Cùng mid được giao lại sau mất ACK | Một sự kiện bền vững và tối đa một run |
| AR47 | Một payload gồm tin mới và tin trùng | Chỉ xử lý tin mới, không bỏ cả lô |
| AR48 | Nhiều connection cùng account chưa có quy tắc | Cách ly, không chọn ngẫu nhiên |
| AR49 | Hai sender nhắn cùng connection | Đúng thread và thời gian tương tác riêng |
| AR50 | Tin đầu tiên, tin đến muộn và lịch bị lỗi | Áp dụng policy đã được xác minh, không dựa vào timestamp của người khác |
| AR51 | Hai tin nối tiếp khi worker đầu đang bận | Không chạy vượt thứ tự trong cùng thread |
| AR52 | Connection đổi sau khi AI đã trả lời | Không gửi tới đích mới, chốt blocked nếu không còn hợp lệ |
| AR53 | Kênh nhận nhưng mất ACK | Unknown, không gửi lại mù và không chạy lại AI |
| AR54 | Worker chết trước dispatch | Có thể nhận lại theo lease khi còn ngân sách |
| AR55 | Worker chết sau dispatch có tính phí | Không tự gọi lại, giữ checkpoint và đối soát |
| AR56 | Worker cũ trả muộn sau khi mất lease | Không ghi step, usage hoặc kết quả cuối |
| AR57 | Stop khi tool đang chạy | Không gọi thêm bước ngoài. Đối soát nếu đã có tác động |
| AR58 | Redis mất tín hiệu và client reconnect | Đọc DB để đồng bộ, không tạo run mới |
| AR59 | Cleanup khi còn run hoặc outbox | Không mất lịch sử đang xử lý hoặc khoản đối soát |
| AR60 | Tắt cờ runtime khi có lượt nền | Không nhận lượt mới, còn đường đọc, stop và phục hồi |
| AR61 | Tải đột biến ở preview hoặc kênh | Không chiếm toàn bộ dung lượng web, áp dụng giới hạn từng nhóm |
| AR62 | Kiểm tra log, trace, dashboard và lỗi HTTP | Không có prompt thô, secret, dữ liệu khác scope hoặc tool payload riêng |

### 23.6. Tiêu chí mở rộng

- Các bài cách ly người dùng, scope, phiên bản và người nhận phải đạt cho từng kênh được mở. Không chấp nhận lỗi gửi sai người.
- Kiểm tra I1–I10 qua nhiều kết nối DB và nhiều worker. Dùng bộ đếm adapter để chứng minh retry hoặc reconnect không làm phát sinh thêm lệnh ngoài ý định.
- Chạy lại regression Guest Chat, Authenticated Chat, Guest Claim và Execution Engine. Kiểm tra cả nhánh Agent tắt để AI mặc định tiếp tục hoạt động.
- Xác minh ngưỡng độ trễ, chi phí, số bước, tỷ lệ lỗi, tình trạng backlog và khả năng rollback với dữ liệu thử. Chỉ mở nhóm tính năng đã có đủ bằng chứng.
- Với tool ghi hoặc nhắn ra ngoài, cần bằng chứng đối soát tác động và owner vận hành. Các ca chưa triển khai phải ghi rõ chưa chạy.

## 24. Quyết định cần chốt trước production

| Chủ đề | Đề xuất khởi điểm | Điểm cần xác nhận |
|---|---|---|
| Cấp quyền | Scope tường minh và grant theo hành động | Nguồn owner, quan hệ tenant và người đối soát Agent cũ |
| Phát hành | Candidate bất biến, promote theo publication | Ai có quyền duyệt, có cần phân tách người tạo và người duyệt |
| Hội thoại cũ | Ghim version ban đầu | Thời gian hỗ trợ retired và UX khi revoke |
| Ngừng Agent | Chặn trả lời mới nhưng giữ kết nối | Cập nhật quy định nghiệp vụ và cách xử lý lệnh đã gửi nhưng chưa có kết quả |
| Website | User Personal trước, Guest theo publication | Hạn mức, quyền nguồn và cách ly sau claim |
| Tri thức | Chỉ nguồn đã kiểm chứng scope và trích dẫn | Hệ thống ACL, thời gian cập nhật index và hạn lưu bằng chứng |
| Tool | Chỉ đọc trước, ghi sau khi có phê duyệt riêng | Mapping permission, giới hạn tác động và đối soát |
| Instagram | Inbox và delivery bền vững theo connection và sender | Quy định kênh, tài khoản thử, tin đầu, giờ hoạt động và người xử lý unknown |
| Chi phí | Dự trù toàn lượt, chốt từng bước rồi tổng hợp | Giá thực, kỳ tính, số liệu chưa rõ và trần theo scope |
| Hạ tầng | Cùng codebase, phân tách worker theo tải | Concurrency, timeout, giới hạn provider và yêu cầu cô lập mạng |

**Mốc hoàn thành đầu tiên** là người quản lý tạo một phiên bản từ chỉ dẫn đã lưu, thử bằng dữ liệu kiểm soát, phát hành cho một nhóm User, nhận câu hỏi qua publishedAgent và xem đúng kết quả trên hai thiết bị. Khi sửa chỉ dẫn, lịch sử cũ vẫn dùng đúng phiên bản. Khi ngừng Agent, không có lời gọi mới nào được cấp phép. Đây là phạm vi có thể kiểm chứng trước khi thêm retrieval, tool và kênh ngoài.

Các ca AR01–AR62 là kế hoạch nghiệm thu. Tài liệu này không xác nhận đã chạy migration, triển khai worker, bật Agent thật hoặc gửi tin tới khách.
