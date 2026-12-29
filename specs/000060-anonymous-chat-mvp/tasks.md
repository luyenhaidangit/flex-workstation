# Tasks: MVP Chat AI ẩn danh (Giai đoạn 1)

**Đầu vào**: Artifacts thiết kế từ `/specs/000060-anonymous-chat-mvp/` (`spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/guest-chat-api.md`, `quickstart.md`)  
**Chế độ Spec**: Full  
**Test Gate**: Mỗi User Story đều có task kiểm thử tự động (unit/integration/security/concurrency test) phủ toàn bộ rủi ro đã xác định trong `plan.md`, kèm kiểm chứng E2E trên local qua `quickstart.md`.

## Format: `- [ ] T### [P?] [US#?] [OPS?] Mô tả hành động cụ thể kèm file path hoặc command`

- **`T###`**: Mã tăng tuần tự (`T001`, `T002`...).
- **`[P]`**: Chạy song song được (khác file, không phụ thuộc task chưa xong trong cùng phase).
- **`[OPS]`**: Cần server thật, credential, push/deploy, sự cho phép hoặc thao tác tay của người dùng; đặt ở phase `Vận hành`. Chạy xong ghi `[Bằng chứng: kết quả, ngày]` cùng dòng.
- **`[US#]`**: Bắt buộc cho các phase User Story (`[US1]`..`[US5]`); không gắn cho Setup, Foundational, Polish, Vận hành.

---

## Phase 1: Setup (Shared Infrastructure)

**Mục đích**: Chuẩn bị cấu hình tùy chỉnh cho chế độ khách (hạn mức, thời hạn 24 giờ, ngân sách ngày, bật/tắt `GuestChat:Enabled`) trong `flex-agent-service`.

- [ ] T001 [P] Tạo các lớp options `GuestChatOptions`, `GuestSessionOptions`, `GuestCleanupOptions` kèm giá trị mặc định khởi điểm (`24h`, `10` lượt/ngày, `5` lượt/phút, `1` đồng thời, `5` hội thoại, `2000` input / `1000` output / `8000` context token, `90s` timeout, `30` IP lượt/phút, `20` IP phiên/giờ, `100 USD/ngày`, `Enabled=true`) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Options/`
- [ ] T002 [P] Khai báo section cấu hình mẫu `GuestChat`, `GuestSession`, `GuestCleanup` (không chứa secret thật) trong `flex-agent-service/src/Flex.Agent.Api/appsettings.Example.json` và `flex-agent-service/src/Flex.Agent.Api/appsettings.Development.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Mục đích**: Tạo schema PostgreSQL `flex_core` (release `1.0.0.3`), tầng Domain/Abstractions/Persistence/Redis Session dùng chung, cấu hình route ẩn danh trên `flex-api-gateway` và client API nền trên `flex-microfrontend`. PHẢI hoàn tất trước khi triển khai các User Story.

- [ ] T003 Tạo migration Liquibase SQL-first release `1.0.0.3` cho 5 bảng `guests`, `chat_conversations`, `chat_messages`, `chat_ai_requests`, `chat_ai_usage` (kèm `ck_chat_conversations_owner`, `ux_chat_messages_conversation_sequence`, `ux_chat_ai_requests_actor_client_message`, partial index `expires_at`) tại `flex-database/databases/flex_core/changelog/releases/1.0.0.3/20261229_FLX060_add_guest_chat_tables.sql`, `flex-database/databases/flex_core/changelog/releases/1.0.0.3/db.changelog-1.0.0.3.yaml` và include vào `flex-database/databases/flex_core/changelog/db.changelog-master.yaml`
- [ ] T004 Chạy kiểm tra cấu trúc và lint migration bằng `node flex-database/scripts/validate-structure.js` và `node flex-database/scripts/lint-migration.js` để xác minh không vi phạm quy ước và không chạm bảng cũ `conversation`/`message` (phụ thuộc T003)
- [ ] T005 [P] Tạo các entity Domain (`Guest`, `ChatConversation`, `ChatMessage`, `ChatAiRequest`, `ChatAiUsage`), enum trạng thái (`GuestStatus`, `ChatMessageStatus`, `ChatAiRequestStatus`) và hằng số chính sách `GuestChatLimits` tại `flex-agent-service/src/Flex.Agent.Domain/GuestChat/`
- [ ] T006 [P] Tạo các port interface (`IGuestSessionStore`, `IGuestQuotaService`, `IGuestChatRepository`, `IGuestTokenCounter`, `IGuestGenerationRegistry`) và model chia sẻ (`GuestSessionInfo`, `GuestQuotaStatus`, `GuestStreamEvent`) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Abstractions/` và `flex-agent-service/src/Flex.Agent.Application/GuestChat/Models/`
- [ ] T007 Tạo 5 EF Core `IEntityTypeConfiguration` cho 5 bảng mới tại `flex-agent-service/src/Flex.Agent.Infrastructures/Persistence/Configurations/GuestChat/` và bổ sung 5 `DbSet` tương ứng vào `flex-agent-service/src/Flex.Agent.Infrastructures/Persistence/AppDbContext.cs` (phụ thuộc T005)
- [ ] T008 [P] Triển khai `RedisGuestSessionStore` (sinh token 256-bit, chỉ lưu SHA-256 hash tại `guest:session:{hash}` với TTL tuyệt đối `expiresAt - UtcNow`, xác thực và thu hồi phiên) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/RedisGuestSessionStore.cs` (phụ thuộc T006)
- [ ] T009 [P] Triển khai `GuestChatRepository` (truy vấn hội thoại luôn lọc `guest_id = @GuestId AND user_id IS NULL AND expires_at > NOW()`, đếm giới hạn 5 hội thoại, lưu tin nhắn tuần tự, kiểm tra idempotency `chat_ai_requests`, ghi `chat_ai_usage`) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/GuestChatRepository.cs` (phụ thuộc T006, T007)
- [ ] T010 [P] Triển khai `GuestSessionService`, filter giải mã HttpOnly Cookie (`__Host-guest_session` / `guest_session`, `SameSite=Lax`, `Secure` theo cấu hình) và `GuestOriginValidationMiddleware` (kiểm tra `Origin`/`Referer` chống CSRF cho `POST`/`PATCH`/`DELETE`) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestSessionService.cs` và `flex-agent-service/src/Flex.Agent.Api/Middleware/GuestOriginValidationMiddleware.cs` (phụ thuộc T001, T006, T008)
- [ ] T011 [P] Triển khai `GuestChatMetrics` (`System.Diagnostics.Metrics` cho lưu lượng, `active_streams`, TTFT, độ trễ, từ chối quota, chi phí ngày) và `GuestChatMapper` tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/GuestChatMetrics.cs` và `flex-agent-service/src/Flex.Agent.Api/Mappers/GuestChatMapper.cs` (phụ thuộc T005, T006)
- [ ] T012 [P] Thêm các route `AuthorizationPolicy: "anonymous"` (`/api/session`, `/api/guest/session`, `/api/conversations`, `/api/conversations/{**catch-all}`, `/api/chat/{**catch-all}`, `/api/quota`) trỏ về cluster `agent-service` trong `flex-api-gateway/src/Flex.ApiGateway/yarp.json` và `flex-api-gateway/src/Flex.ApiGateway/yarp.Development.json`
- [ ] T013 [P] Tạo `guest-chat.models.ts` và `GuestChatApiService` (gọi REST qua `HttpClient` với `withCredentials: true` + `Header.SkipToastError` cho lỗi có UX inline riêng, và gọi `POST /api/chat/stream` bằng `fetch(..., { credentials: 'include', signal })` đọc SSE `ReadableStream`) tại `flex-microfrontend/src/app/features/public-chat/guest-chat.models.ts` và `flex-microfrontend/src/app/features/public-chat/guest-chat-api.service.ts`

**Checkpoint**: Foundation hoàn tất — có thể triển khai các User Story theo thứ tự ưu tiên.

---

## Phase 3: User Story 1 - Trò chuyện AI nhiều lượt ngay không cần đăng nhập (Priority: P1) MVP

**Goal**: Khách chưa đăng nhập mở `/public/chat` không tạo phiên sớm; gửi câu hỏi đầu tiên tự cấp phiên khách 24 giờ, tạo hội thoại, nhận phản hồi AI dần từng phần, nhớ ngữ cảnh nhiều lượt (Sliding Window 8.000 token), dừng phản hồi giữa chừng và tạo mới tối đa 5 hội thoại.  
**Independent Test**: Mở trình duyệt sạch vào `/public/chat`, xác nhận `GET /api/session` trả `anonymous` không tạo cookie; gửi 3 câu hỏi nối tiếp cùng ngữ cảnh; bấm dừng giữa chừng một phản hồi đang chạy; tạo mới đến hội thoại thứ 6 thấy bị chặn và hướng dẫn xóa bớt.

### Tests / Validation cho User Story 1
- [ ] T014 [P] [US1] Viết unit test kiểm tra `GuestContextBuilder` và `SimpleGuestTokenCounter` (Sliding Window 8.000 token tự rút gọn lịch sử cũ giữ system prompt + câu hỏi mới, từ chối câu hỏi rỗng/khoảng trắng/>2.000 token) tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestContextBuilderTests.cs`
- [ ] T015 [P] [US1] Viết integration test cho `POST /api/chat/stream` và `POST /api/chat/requests/{id}/stop` (mock `IChatClient`: khởi tạo lười, tạo hội thoại tự động, chặn tạo hội thoại thứ 6, streaming `started`/`delta`/`completed`, bấm dừng lưu `cancelled`, chống gọi AI trùng theo `Idempotency-Key`) tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestChatStreamTests.cs`

### Implementation cho User Story 1
- [ ] T016 [P] [US1] Triển khai `SimpleGuestTokenCounter`, `GuestContextBuilder` (Sliding Window 8.000 token, `MaxOutputTokens = 1000`) và `InProcessGuestGenerationRegistry` (hủy cục bộ + đồng bộ tín hiệu Redis `chat:cancel:{requestId}`) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/SimpleGuestTokenCounter.cs`, `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/InProcessGuestGenerationRegistry.cs` và `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestContextBuilder.cs`
- [ ] T017 [US1] Triển khai `GuestChatStreamService` (validate rỗng/≤2.000 token, lưu User Message + Assistant `streaming` đóng transaction trước khi gọi AI, stream `IChatClient.GetStreamingResponseAsync`, timeout 90s, checkpoint DB mỗi 4s, heartbeat SSE 15s, xử lý Stop Generation `cancelled`, lỗi `failed` và ghi `chat_ai_usage` + metrics) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs` (phụ thuộc T016)
- [ ] T018 [US1] Tạo `GuestSessionController` (`GET /api/session`, `POST/DELETE /api/guest/session`), `GuestChatController` (`POST /api/chat/stream`, `POST /api/chat/requests/{id}/stop`) cùng DTO tại `flex-agent-service/src/Flex.Agent.Api/Controllers/GuestChat/` và `flex-agent-service/src/Flex.Agent.Api/DTOs/GuestChat/`, đồng thời đăng ký DI và `GuestOriginValidationMiddleware` trong `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs` và `ApplicationExtensions.cs` (phụ thuộc T010, T011, T017)
- [ ] T019 [US1] Nâng cấp `PublicChatPageComponent` thay `public-chat-demo.data.ts` bằng luồng API thật (màn hình trống kèm lưu ý 24 giờ, lazy `POST /api/guest/session`, chat nhiều lượt SSE dần từng phần, nút dừng phản hồi, tạo hội thoại mới kèm cảnh báo khi đạt giới hạn 5 hội thoại, làm sạch nội dung AI chống XSS) tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts`, `public-chat-page.component.html` và `public-chat-page.component.scss` (phụ thuộc T013)
- [ ] T020 [US1] Viết unit test Angular kiểm tra `GuestChatApiService` (SSE parser, `withCredentials`, `Idempotency-Key`) và luồng gửi/dừng/tạo mới của `PublicChatPageComponent` tại `flex-microfrontend/src/app/features/public-chat/guest-chat-api.service.spec.ts` và `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.spec.ts` (phụ thuộc T019)

**Definition of Done (US1)**: Toàn bộ test T014, T015, T020 pass; khách chưa đăng nhập chat nhiều lượt mượt qua SSE, dừng được phản hồi và bị chặn đúng ở hội thoại thứ 6.

---

## Phase 4: User Story 2 - Khôi phục hội thoại khi tải lại trang hoặc mở lại trình duyệt (Priority: P1)

**Goal**: Khách tải lại trang, mở tab mới hoặc đóng rồi mở lại trình duyệt trong thời hạn 24 giờ vẫn giữ nguyên phiên khách và toàn bộ lịch sử tin nhắn; tải lại trang giữa lúc AI đang trả lời lưu lại phần đã nhận ở trạng thái `interrupted` và không treo khóa phiên.  
**Independent Test**: Sau khi chat nhiều lượt, nhấn F5, mở tab thứ 2 và đóng/mở lại trình duyệt xác nhận đủ hội thoại & ngữ cảnh; nhấn F5 đúng lúc AI đang stream xác nhận thấy phần nội dung đã nhận ở trạng thái bị gián đoạn và gửi tiếp được câu hỏi mới.

### Tests / Validation cho User Story 2
- [ ] T021 [P] [US2] Bổ sung integration test cho khôi phục danh sách hội thoại + tin nhắn đúng `sequenceNo` và kịch bản hủy `HttpContext.RequestAborted` giữa lúc streaming lưu trạng thái `interrupted` + giải phóng khóa phiên tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestChatStreamTests.cs`

### Implementation cho User Story 2
- [ ] T022 [US2] Hoàn thiện nhánh xử lý mất kết nối (`HttpContext.RequestAborted`) trong `GuestChatStreamService` (hủy gọi AI upstream, lưu phần nội dung đã nhận trạng thái `interrupted` bằng `CancellationToken.None`, đối soát usage và luôn giải phóng khóa đồng thời trong `finally`) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs` (phụ thuộc T017)
- [ ] T023 [US2] Bổ sung luồng khởi tạo và khôi phục lịch sử khi tải trang trên `PublicChatPageComponent` (gọi `GET /api/session` → `GET /api/conversations` → `GET /api/conversations/{id}/messages`, hiển thị nhãn rõ cho tin nhắn `interrupted`/`cancelled` và giữ khả năng gửi tiếp) tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` và `public-chat-page.component.html` (phụ thuộc T019)

**Definition of Done (US2)**: Test T021 pass; tải lại trang hoặc đóng/mở trình duyệt khôi phục nguyên trạng hội thoại, ngắt kết nối giữa lúc streaming không làm kẹt lượt sau.

---

## Phase 5: User Story 3 - Bảo vệ quyền truy cập hội thoại giữa các phiên khách (Priority: P1)

**Goal**: Chặn tuyệt đối truy cập chéo giữa các phiên khách (dù biết `conversationId`), chặn truy cập sau khi xóa cookie và cho phép chủ sở hữu đổi tên/xóa hội thoại của chính mình.  
**Independent Test**: Lấy `conversationId` của phiên A gọi `GET`/`PATCH`/`DELETE`/`POST stream` từ phiên B và từ phiên không cookie (kỳ vọng `404`/`401`, không lộ nội dung); đổi tên và xóa hội thoại từ phiên A xác nhận có hiệu lực sau F5.

### Tests / Validation cho User Story 3
- [ ] T024 [P] [US3] Viết security/permission integration test kiểm tra cross-session access (`404` thống nhất không lộ tồn tại), mất/xóa cookie (`401`), chủ sở hữu đổi tên/xóa hội thoại (xóa xong gọi lại trả `404`), Origin CSRF lạ (`403`) và regression `[Authorize]` của `/api/v1/agents` + `/api/v1/ai/chat` tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestConversationAuthorizationTests.cs`

### Implementation cho User Story 3
- [ ] T025 [US3] Triển khai `GuestConversationService` (liệt kê, tạo mới kiểm tra ≤ 5 hội thoại, xem chi tiết, đọc tin nhắn, đổi tên, xóa — mọi thao tác chỉ dùng `GuestId` từ phiên đã xác thực trên server, lọc `expires_at > NOW()`, trả `404` thống nhất khi không khớp quyền) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestConversationService.cs`
- [ ] T026 [US3] Tạo `GuestConversationsController` (`GET/POST /api/conversations`, `GET/PATCH/DELETE /api/conversations/{id}`, `GET /api/conversations/{id}/messages`) tại `flex-agent-service/src/Flex.Agent.Api/Controllers/GuestChat/GuestConversationsController.cs` (phụ thuộc T025)
- [ ] T027 [US3] Bổ sung chức năng đổi tên và xóa hội thoại trên thanh lịch sử, kèm xử lý khi API trả `401`/`404` (dọn trạng thái hội thoại không hợp lệ trên UI) tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` và `public-chat-page.component.html` (phụ thuộc T023)

**Definition of Done (US3)**: Test T024 pass; 0% rò rỉ dữ liệu giữa các phiên khách và các endpoint nội bộ có `[Authorize]` vẫn giữ nguyên bảo vệ.

---

## Phase 6: User Story 4 - Xử lý hết hạn phiên 24 giờ và tự động dọn dẹp dữ liệu (Priority: P1)

**Goal**: Áp dụng thời hạn tuyệt đối 24 giờ (không trượt khi chat tiếp), chặn truy cập ngay khi quá hạn, cho phép bắt đầu phiên mới độc lập và chạy dọn dẹp định kỳ mỗi 10 phút.  
**Independent Test**: Mô phỏng phiên quá 24 giờ (kể cả vừa chat sát mốc hết hạn), xác nhận bị chặn ngay (`401`/`sessionExpired: true`), gửi câu hỏi mới tạo phiên sạch độc lập; chạy `GuestDataCleanupWorker` xác nhận dữ liệu quá hạn bị xóa sạch mà không đụng phiên còn hạn.

### Tests / Validation cho User Story 4
- [ ] T028 [P] [US4] Viết unit và integration test cho thời hạn tuyệt đối 24 giờ (không gia hạn TTL khi gửi tin nhắn mới, chặn ngay khi quá hạn, tạo phiên mới độc lập) và `GuestDataCleanupWorker` (xóa batch quá hạn trên `chat_conversations` + `guests` không ảnh hưởng phiên còn hạn) tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestSessionServiceTests.cs` và `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestDataCleanupTests.cs`

### Implementation cho User Story 4
- [ ] T029 [US4] Triển khai `GuestDataCleanupWorker` (`BackgroundService` chạy định kỳ mỗi 10 phút, lấy khóa phân tán Redis `chat:cleanup:lock` TTL 9 phút, xóa theo batch 1.000 bản ghi bằng `FOR UPDATE SKIP LOCKED` trên `chat_conversations` rồi `guests` quá hạn, ghi log `guest_chat.cleanup.completed`) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/GuestDataCleanupWorker.cs` và đăng ký hosted service trong `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs`
- [ ] T030 [US4] Cập nhật `GuestSessionController.GetSession` phát hiện cookie cũ đã quá hạn/thu hồi để trả `sessionExpired: true` kèm header xóa cookie tại `flex-agent-service/src/Flex.Agent.Api/Controllers/GuestChat/GuestSessionController.cs` (phụ thuộc T018)
- [ ] T031 [US4] Bổ sung thông báo phiên khách 24 giờ đã hết hạn và luồng cho khách gửi câu hỏi mới khởi tạo phiên mới sạch lịch sử tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` và `public-chat-page.component.html` (phụ thuộc T027)

**Definition of Done (US4)**: Test T028 pass; phiên quá 24 giờ bị chặn tức thì và dữ liệu hết hạn được dọn dẹp an toàn theo chu kỳ.

---

## Phase 7: User Story 5 - Kiểm soát hết lượt, giới hạn tần suất và ngân sách khách (Priority: P1)

**Goal**: Bảo vệ chi phí và chống lạm dụng bằng Redis Lua nguyên tử (10 lượt/ngày, 5 lượt/phút, 1 yêu cầu đồng thời, 30 IP lượt/phút, 20 IP phiên/giờ, 100 USD/ngày, fail-closed `503`), cảnh báo khi còn 2 lượt và giữ nguyên hội thoại để đọc/sao chép khi hết lượt hoặc hết ngân sách.  
**Independent Test**: Gửi đến lượt 8/10 thấy cảnh báo còn 2 lượt; bắn đồng thời nhiều request ở lượt 9/10 xác nhận chỉ 1 request pass; ở lượt 10/10 bị chặn gửi mới nhưng vẫn đọc và sao chép được toàn bộ hội thoại; mô phỏng hết ngân sách ngày hoặc tắt Redis xác nhận trả `503` an toàn.

### Tests / Validation cho User Story 5
- [ ] T032 [P] [US5] Viết integration và concurrency test cho `RedisGuestQuotaService` (cảnh báo còn 2 lượt, chặn lượt 11, bắn song song ≥5 request ở lượt cuối chỉ đúng 1 request pass, tốc độ 5 lượt/phút, IP 30 lượt/phút & 20 phiên/giờ, ngân sách 100 USD/ngày, không trừ lượt khi reject trước AI, fail-closed `503` khi Redis lỗi) tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestQuotaConcurrencyTests.cs`

### Implementation cho User Story 5
- [ ] T033 [US5] Triển khai `RedisGuestQuotaService` với Lua script nguyên tử `ReserveGuestQuota` và `SettleGuestQuota` (kiểm tra & cộng `budget:guest:{date}`, `rate:ip:{ipHash}:{min}`, `rate:guest:{id}:{min}`, `quota:guest:{id}:{date}`, khóa đồng thời `chat:lock:{id}`, kiểm tra tạo phiên IP `rate:ip:guest-create:{ipHash}:{hour}`, fail-closed trả `503` khi Redis lỗi kèm log `guest_chat.quota.*` / `guest_chat.budget.*`) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/RedisGuestQuotaService.cs`
- [ ] T034 [US5] Tạo `GuestQuotaController` (`GET /api/quota`) tại `flex-agent-service/src/Flex.Agent.Api/Controllers/GuestChat/GuestQuotaController.cs` và tích hợp `IGuestQuotaService` vào `GuestChatStreamService` (giữ quota trước khi gọi AI, không trừ khi reject validation, đối soát + giải phóng khóa trong `finally`) và `GuestSessionService` (giới hạn 20 phiên/giờ theo IP) (phụ thuộc T017, T033)
- [ ] T035 [US5] Bổ sung UX cảnh báo nhẹ khi còn 2 lượt miễn phí, thông báo hết lượt 10/10 và hết ngân sách toàn hệ thống (khóa nút gửi mới nhưng **giữ nguyên hội thoại cho đọc và sao chép**), cùng thông báo rõ khi vượt tốc độ/độ dài/đang xử lý đồng thời tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` và `public-chat-page.component.html` (phụ thuộc T031)

**Definition of Done (US5)**: Test T032 pass; không có race condition vượt 10 lượt/ngày, fail-closed hoạt động đúng và khách hết lượt vẫn đọc/sao chép nguyên vẹn lịch sử hội thoại.

---

## Final Phase: Polish & Cross-Cutting Concerns

- [ ] T036 [P] Cập nhật manifest Kubernetes: thêm 5 bảng mới (`public.guests`, `public.chat_conversations`, `public.chat_messages`, `public.chat_ai_requests`, `public.chat_ai_usage`) vào câu `GRANT` của `flex-k8s/manifests/flex-agent-db/configmap.yaml`, thêm `location = /api/chat/stream` (`proxy_buffering off;`, `proxy_cache off;`, `proxy_read_timeout 120s;`) vào `flex-k8s/manifests/nginx/configmap.yaml`, và bổ sung cấu hình `GuestChat__*` vào `flex-k8s/manifests/flex-agent-service/configmap.yaml`
- [ ] T037 Rà soát toàn bộ câu log và metric trong module `GuestChat` bảo đảm không ghi cookie/session token, nội dung prompt/response, API key hay IP thô (SEC-004), đồng thời chạy toàn bộ bộ test và build: `dotnet test flex-agent-service/Flex.Agent.sln`, `dotnet build flex-api-gateway/Flex.ApiGateway.sln`, `npm --prefix flex-microfrontend run build` (phụ thuộc T018, T020, T022, T026, T029, T034, T035)
- [ ] T038 Thực hiện kiểm chứng đầu-cuối 5 kịch bản trong `specs/000060-anonymous-chat-mvp/quickstart.md` trên môi trường local (`flex-environment`: PostgreSQL, Redis, Ollama) để xác nhận trọn vẹn `SC-001`..`SC-005` (phụ thuộc T012, T037)

---

## Phase Vận hành

- [ ] T039 [OPS] Chạy pipeline database `flex-database` áp release `1.0.0.3` lên PostgreSQL `flex_core` môi trường dev và kích hoạt Job `flex-agent-db-access` trên k3s (`kubectl create job --from=cronjob/flex-agent-db-access flex-agent-db-access-flx060`). Bằng chứng mong đợi: Liquibase báo áp thành công `20261229-FLX060-add-guest-chat-tables` và log Job báo `COMMIT` không lỗi
- [ ] T040 [OPS] Cấu hình endpoint Redis và AI Provider thật cho môi trường k3s dev (cập nhật `flex-k8s/manifests/flex-agent-service/configmap.yaml` và/hoặc OpenBao secret thay cho `127.0.0.1` hiện tại). Bằng chứng mong đợi: pod `flex-agent-service` Ready và log không báo lỗi kết nối Redis/AI Provider
- [ ] T041 [OPS] Phát hành `flex-agent-service`, `flex-api-gateway`, `nginx` ConfigMap và `flex-microfrontend` lên dev k3s (sau T039, T040), chạy smoke check `curl -i https://flex.luyenhaidangit.pro/api/session` (kỳ vọng HTTP 200 `type: "anonymous"`) và xác minh 1 luồng chat SSE nhiều lượt + reload tại `https://flex.luyenhaidangit.pro/public/chat`. Bằng chứng mong đợi: HTTP 200 và kết quả kiểm chứng SSE + reload

---

## Yêu cầu hoãn

- Không có — toàn bộ yêu cầu Giai đoạn 1 trong `spec.md` đã được phủ đủ; các hạng mục Giai đoạn 2–3 nằm trong `§15 Ngoài phạm vi`.

---

## Validation Commands

- **Build**: `dotnet build flex-agent-service/Flex.Agent.sln`; `dotnet build flex-api-gateway/Flex.ApiGateway.sln`; `npm --prefix flex-microfrontend run build`
- **Tests**: `dotnet test flex-agent-service/Flex.Agent.sln`; `node flex-database/scripts/validate-structure.js`; `node flex-database/scripts/lint-migration.js`
- **Quickstart / Smoke check**: Thực hiện 5 kịch bản E2E trong `specs/000060-anonymous-chat-mvp/quickstart.md` trên `flex-environment` local và `curl -i https://flex.luyenhaidangit.pro/api/session` sau khi triển khai dev k3s.

---

## Traceability Matrix

| Nguồn (`MVP` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR` / `SC`) | Covered by Task IDs |
|---|---|
| MVP-001 | T001, T008, T010, T018, T019 |
| MVP-002 | T016, T017, T018, T019, T036 |
| MVP-003 | T003, T007, T009, T023, T025, T026, T027 |
| MVP-004 | T009, T010, T024, T025, T028, T029, T030, T031 |
| MVP-005 | T001, T032, T033, T034, T035 |
| MVP-006 | T011, T017, T037 |
| US1 / AC-001 | T010, T015, T018, T019 |
| US1 / AC-002 | T015, T017, T018, T019 |
| US1 / AC-003 | T014, T016, T017, T019 |
| US1 / AC-004 | T015, T016, T017, T018, T019 |
| US1 / AC-005 | T009, T015, T017, T019, T025 |
| US2 / AC-006 | T008, T009, T021, T023 |
| US2 / AC-007 | T008, T010, T021, T023 |
| US2 / AC-008 | T021, T022, T023 |
| US3 / AC-009 | T009, T024, T025, T026 |
| US3 / AC-010 | T008, T010, T024, T027 |
| US3 / AC-011 | T024, T025, T026, T027 |
| US4 / AC-012 | T008, T009, T028, T030, T031 |
| US4 / AC-013 | T028, T030, T031 |
| US4 / AC-014 | T028, T029 |
| US5 / AC-015 | T032, T033, T034, T035 |
| US5 / AC-016 | T032, T033, T034, T035 |
| US5 / AC-017 | T032, T033, T034 |
| US5 / AC-018 | T014, T017, T032, T033, T034, T035 |
| US5 / AC-019 | T032, T033, T034, T035 |
| FR-001 | T010, T015, T018, T019 |
| FR-002 | T009, T015, T017 |
| FR-003 | T012, T013, T015, T017, T018, T019, T036 |
| FR-004 | T014, T016, T017 |
| FR-005 | T015, T016, T017, T018, T019 |
| FR-006 | T009, T015, T019, T025, T026 |
| FR-007 | T014, T016, T017 |
| FR-008 | T008, T009, T021, T023 |
| FR-009 | T008, T010, T021, T023 |
| FR-010 | T021, T022, T023 |
| FR-011 | T009, T024, T025, T026 |
| FR-012 | T010, T018, T024, T025 |
| FR-013 | T024, T025, T026, T027 |
| FR-014 | T008, T010, T028 |
| FR-015 | T009, T028, T030, T031 |
| FR-016 | T028, T029 |
| FR-017 | T032, T033, T034, T035 |
| FR-018 | T032, T033, T034, T035 |
| FR-019 | T032, T033, T034 |
| FR-020 | T032, T033, T034 |
| FR-021 | T032, T033, T034, T035 |
| FR-022 | T017, T022, T032, T033, T034 |
| BR-001 | T010, T015, T018, T019 |
| BR-002 | T008, T010, T028 |
| BR-003 | T003, T009, T024, T025 |
| BR-004 | T032, T034, T035 |
| BR-005 | T016, T017, T018 |
| BR-006 | T003, T009, T015, T017 |
| BR-007 | T032, T033, T034 |
| SEC-001 | T009, T010, T024, T025 |
| SEC-002 | T008, T010, T024 |
| SEC-003 | T018, T019, T037 |
| SEC-004 | T011, T037 |
| NFR-001 | T001, T017 |
| NFR-002 | T012, T013, T017, T019, T036 |
| NFR-003 | T003, T008, T021 |
| NFR-004 | T009, T028, T029 |
| NFR-005 | T011, T017, T037 |
| SC-001 | T015, T020, T038 |
| SC-002 | T021, T038 |
| SC-003 | T024, T028, T038 |
| SC-004 | T032, T038 |
| SC-005 | T015, T021, T038 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: `Phase 1 (Setup)` → `Phase 2 (Foundational)` → `Phase 3 (US1 MVP)` → `Phase 4 (US2)` → `Phase 5 (US3)` → `Phase 6 (US4)` → `Phase 7 (US5)` → `Final Phase (Polish)` → `Phase Vận hành ([OPS])`.
- **Phụ thuộc file dùng chung**:
  - `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` được mở rộng tuần tự qua `T019 → T023 → T027 → T031 → T035`.
  - `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs` được xây dựng tuần tự qua `T017 → T022 → T034`.
  - `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs` được cập nhật tại `T018` và `T029`.
- **Cơ hội chạy song song (`[P]`)**:
  - Trong Phase 2: cụm `T005`, `T006`, `T012`, `T013` (và sau T006/T007 là cụm `T008`, `T009`, `T010`, `T011`) có thể chạy song song trên các repo/file độc lập.
  - Trong các phase US: các task viết test (`T014`, `T015`, `T021`, `T024`, `T028`, `T032`) và các service backend tách file (`T016`, `T025`, `T029`, `T033`) chạy song song được với nhau trước khi nối vào Controller/UI.
  - Đề xuất bàn giao tăng dần nếu muốn chia nhỏ đợt thực hiện (do tổng 41 task vượt nhẹ ngưỡng 40): **Đợt 1 (Core MVP)** gồm Phase 1–4 (`US1` + `US2`, 23 task), **Đợt 2 (Security, Expiry & Quota)** gồm Phase 5–7 + Polish + Vận hành (`US3` + `US4` + `US5`, 18 task).

<!-- plan-hash: 35122c2bff5d -->
