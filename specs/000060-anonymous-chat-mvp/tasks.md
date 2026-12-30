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

**Mục đích**: Chuẩn bị cấu hình tùy chỉnh cho chế độ khách (hạn mức, thời hạn 24 giờ, ngân sách ngày, kill switch `GuestChat:Enabled`) trong `flex-agent-service`.

- [X] T001 Tạo các lớp options `GuestChatOptions` (kèm `Enabled=true`), `GuestSessionOptions` (`24h`, `UseHostPrefixCookie`), `GuestCleanupOptions` (`10 phút`, batch `1000`) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Options/` và khai báo cấu hình mẫu (không secret) trong `flex-agent-service/src/Flex.Agent.Api/appsettings.Example.json` và `flex-agent-service/src/Flex.Agent.Api/appsettings.Development.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Mục đích**: Tạo schema PostgreSQL `flex_core` (release `1.0.0.3`), tầng Domain/Abstractions/Persistence/Redis Session & Quota/Conversation Service dùng chung cho mọi User Story, route ẩn danh trên `flex-api-gateway` và client API nền trên `flex-microfrontend`. PHẢI hoàn tất trước khi triển khai các User Story.

- [X] T002 Tạo migration Liquibase SQL-first release `1.0.0.3` (header `--changeset flex-team:20261229-FLX060-add-guest-chat-tables`) cho 5 bảng `guests`, `chat_conversations`, `chat_messages`, `chat_ai_requests`, `chat_ai_usage` (kèm `ck_chat_conversations_owner`, `ux_chat_messages_conversation_sequence`, `ux_chat_ai_requests_actor_client_message`, `chat_ai_usage.request_id NULL ON DELETE SET NULL` + unique partial index và partial index `expires_at`) tại `flex-database/databases/flex_core/changelog/releases/1.0.0.3/20261229_FLX060_add_guest_chat_tables.sql`, `flex-database/databases/flex_core/changelog/releases/1.0.0.3/db.changelog-1.0.0.3.yaml` và include vào `flex-database/databases/flex_core/changelog/db.changelog-master.yaml`
- [X] T003 Chạy kiểm tra cấu trúc và lint migration bằng `node flex-database/scripts/validate-structure.js` và `node flex-database/scripts/lint-migration.js` để xác minh không vi phạm quy ước và không chạm bảng cũ `conversation`/`message` (phụ thuộc T002)
- [X] T004 [P] Tạo các entity Domain (`Guest`, `ChatConversation`, `ChatMessage`, `ChatAiRequest`, `ChatAiUsage`), enum trạng thái (`GuestStatus`, `ChatMessageStatus`, `ChatAiRequestStatus`) và hằng số chính sách `GuestChatLimits` tại `flex-agent-service/src/Flex.Agent.Domain/GuestChat/`
- [X] T005 [P] Tạo các port interface (`IGuestSessionStore`, `IGuestQuotaService`, `IGuestChatRepository`, `IGuestTokenCounter`, `IGuestGenerationRegistry`) và model chia sẻ (`GuestSessionInfo`, `GuestQuotaStatus`, `GuestStreamEvent`) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Abstractions/` và `flex-agent-service/src/Flex.Agent.Application/GuestChat/Models/`
- [X] T006 Tạo 5 EF Core `IEntityTypeConfiguration` cho 5 bảng mới tại `flex-agent-service/src/Flex.Agent.Infrastructures/Persistence/Configurations/GuestChat/` và bổ sung 5 `DbSet` tương ứng vào `flex-agent-service/src/Flex.Agent.Infrastructures/Persistence/AppDbContext.cs` (phụ thuộc T004)
- [X] T007 [P] Triển khai `RedisGuestSessionStore` (sinh token 256-bit, chỉ lưu SHA-256 hash tại `guest:session:{hash}` với TTL tuyệt đối `expiresAt - UtcNow`, xác thực và thu hồi phiên) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/RedisGuestSessionStore.cs` (phụ thuộc T005)
- [X] T008 [P] Triển khai `RedisGuestQuotaService` với Lua script nguyên tử `ReserveGuestQuota` và `SettleGuestQuota` (kiểm tra & cộng `budget:guest:{date}`, `rate:ip:{ipHash}:{min}`, `rate:guest:{id}:{min}`, `quota:guest:{id}:{date}`, khóa đồng thời `chat:lock:{id}`, giới hạn tạo phiên IP `rate:ip:guest-create:{ipHash}:{hour}`, fail-closed trả `503` khi Redis lỗi kèm log `guest_chat.quota.*` / `guest_chat.budget.*`) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/RedisGuestQuotaService.cs` (phụ thuộc T001, T005)
- [X] T009 [P] Triển khai `GuestChatRepository` (truy vấn hội thoại luôn lọc `guest_id = @GuestId AND user_id IS NULL AND expires_at > NOW()`, đếm giới hạn 5 hội thoại, lưu tin nhắn tuần tự, kiểm tra idempotency `chat_ai_requests`, ghi `chat_ai_usage`) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/GuestChatRepository.cs` (phụ thuộc T005, T006)
- [X] T010 [P] Triển khai `GuestSessionService` (ghi log `guest_chat.session.created`/`expired`, thu hồi phiên `DELETE /api/guest/session`), `GuestSessionAuthenticationFilter` (giải mã HttpOnly Cookie, kiểm tra kill switch `GuestChat:Enabled` trả `503 GUEST_CHAT_DISABLED`, gắn `Cache-Control: no-store, private` cho các endpoint `GET`) và `GuestOriginValidationMiddleware` (chống CSRF theo `Origin`/`Referer`) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestSessionService.cs`, `flex-agent-service/src/Flex.Agent.Api/Filters/GuestSessionAuthenticationFilter.cs` và `flex-agent-service/src/Flex.Agent.Api/Middleware/GuestOriginValidationMiddleware.cs` (phụ thuộc T001, T005, T007, T008)
- [X] T011 [P] Triển khai `GuestConversationService` (liệt kê, tạo mới kiểm tra ≤ 5 hội thoại, xem chi tiết, đọc tin nhắn theo `sequenceNo`, đổi tên, xóa — luôn dùng `GuestId` từ phiên đã xác thực và `expires_at > NOW()`, trả `404` thống nhất khi không khớp quyền) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestConversationService.cs` (phụ thuộc T005, T009)
- [X] T012 [P] Triển khai `GuestChatMetrics` (`System.Diagnostics.Metrics`, meter `Flex.Agent.GuestChat` cho lưu lượng, `active_streams`, TTFT, độ trễ, từ chối quota, chi phí ngày) và `GuestChatMapper` tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/GuestChatMetrics.cs` và `flex-agent-service/src/Flex.Agent.Api/Mappers/GuestChatMapper.cs` (phụ thuộc T004, T005)
- [X] T013 [P] Thêm các route `AuthorizationPolicy: "anonymous"` (`/api/session`, `/api/guest/session`, `/api/conversations`, `/api/conversations/{**catch-all}`, `/api/chat/{**catch-all}`, `/api/quota`) trỏ về cluster `agent-service` trong `flex-api-gateway/src/Flex.ApiGateway/yarp.json` và `flex-api-gateway/src/Flex.ApiGateway/yarp.Development.json`
- [X] T014 [P] Tạo `guest-chat.models.ts` và `GuestChatApiService` (gọi REST qua `HttpClient` với `withCredentials: true` + `Header.SkipToastError` cho lỗi inline, và gọi `POST /api/chat/stream` bằng `fetch(..., { credentials: 'include', signal })` đọc SSE `ReadableStream`) tại `flex-microfrontend/src/app/features/public-chat/guest-chat.models.ts` và `flex-microfrontend/src/app/features/public-chat/guest-chat-api.service.ts`

**Checkpoint**: Foundation hoàn tất — toàn bộ dịch vụ lõi (Session, Quota, Conversation, Gateway, FE API client) đã sẵn sàng cho từng User Story.

---

## Phase 3: User Story 1 - Trò chuyện AI nhiều lượt ngay không cần đăng nhập (Priority: P1) MVP

**Goal**: Khách chưa đăng nhập mở `/public/chat` không tạo phiên sớm; gửi câu hỏi đầu tiên tự cấp phiên khách 24 giờ, tạo hội thoại (tự sinh `title` ≤ 80 ký tự), nhận phản hồi AI dần từng phần, nhớ ngữ cảnh nhiều lượt (Sliding Window 8.000 token, `MaxOutputTokens=1000`), dừng phản hồi giữa chừng và tạo mới tối đa 5 hội thoại.  
**Independent Test**: Mở trình duyệt sạch vào `/public/chat`, xác nhận `GET /api/session` trả `anonymous` không tạo cookie; gửi 3 câu hỏi nối tiếp cùng ngữ cảnh; bấm dừng giữa chừng một phản hồi đang chạy; tạo mới đến hội thoại thứ 6 thấy bị chặn và hướng dẫn xóa bớt.

### Tests / Validation cho User Story 1
- [X] T015 [P] [US1] Viết unit test kiểm tra `GuestContextBuilder` và `SimpleGuestTokenCounter` (Sliding Window 8.000 token tự rút gọn lịch sử cũ giữ system prompt + câu hỏi mới, từ chối câu hỏi rỗng/khoảng trắng/>2.000 token, xác minh truyền `MaxOutputTokens = 1000`) tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestContextBuilderTests.cs`
- [X] T016 [P] [US1] Viết integration test cho `POST /api/chat/stream` và `POST /api/chat/requests/{id}/stop` (mock `IChatClient`: khởi tạo lười, tạo hội thoại tự động với `title` ≤ 80 ký tự, chặn tạo hội thoại thứ 6, streaming `started`/`delta`/`completed`, bấm dừng lưu `cancelled`, phát lại SSE khi gửi lặp `Idempotency-Key` đã hoàn tất mà không gọi AI lần 2) tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestChatStreamTests.cs`

### Implementation cho User Story 1
- [X] T017 [P] [US1] Triển khai `SimpleGuestTokenCounter`, `GuestContextBuilder` (Sliding Window 8.000 token, `MaxOutputTokens = 1000`) và `InProcessGuestGenerationRegistry` (hủy cục bộ + đồng bộ tín hiệu Redis `chat:cancel:{requestId}`) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/SimpleGuestTokenCounter.cs`, `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/InProcessGuestGenerationRegistry.cs` và `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestContextBuilder.cs`
- [X] T018 [US1] Triển khai `GuestChatStreamService` (validate rỗng/≤2.000 token, tự sinh `title` chuẩn hóa ≤ 80 ký tự, phát lại SSE khi trùng `Idempotency-Key` đã hoàn tất, lưu User Message + Assistant `streaming` đóng transaction trước khi gọi AI, stream `IChatClient.GetStreamingResponseAsync`, timeout 90s, checkpoint DB mỗi 4s, heartbeat SSE 15s, xử lý Stop Generation `cancelled`, lỗi `failed`, ghi `chat_ai_usage`, log `guest_chat.request.*` và metrics) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs` (phụ thuộc T008, T009, T012, T017)
- [X] T019 [US1] Tạo `GuestSessionController` (`GET /api/session`, `POST/DELETE /api/guest/session`), `GuestConversationsController` (`GET/POST /api/conversations`, `GET/PATCH/DELETE /api/conversations/{id}`, `GET /api/conversations/{id}/messages`), `GuestChatController` (`POST /api/chat/stream`, `POST /api/chat/requests/{id}/stop`) cùng DTO tại `flex-agent-service/src/Flex.Agent.Api/Controllers/GuestChat/` và `flex-agent-service/src/Flex.Agent.Api/DTOs/GuestChat/`, đồng thời đăng ký toàn bộ DI (bao gồm `GuestConversationService`, `RedisGuestQuotaService`, meter `Flex.Agent.GuestChat`, `GuestSessionAuthenticationFilter`) và `GuestOriginValidationMiddleware` trong `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs` và `ApplicationExtensions.cs` (phụ thuộc T010, T011, T012, T018)
- [X] T020 [US1] Nâng cấp `PublicChatPageComponent` thay `public-chat-demo.data.ts` bằng luồng API thật (màn hình trống kèm lưu ý 24 giờ, lazy `POST /api/guest/session`, chat nhiều lượt SSE dần từng phần, nút dừng phản hồi, tạo hội thoại mới kèm cảnh báo khi đạt giới hạn 5 hội thoại, làm sạch nội dung AI chống XSS) tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts`, `public-chat-page.component.html` và `public-chat-page.component.scss` (phụ thuộc T014)
- [X] T021 [US1] Viết unit test Angular kiểm tra `GuestChatApiService` (SSE parser, `withCredentials`, `Idempotency-Key`), luồng gửi/dừng/tạo mới và kiểm tra chống XSS (`SEC-003`) trên `PublicChatPageComponent` tại `flex-microfrontend/src/app/features/public-chat/guest-chat-api.service.spec.ts` và `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.spec.ts` (phụ thuộc T020)

**Definition of Done (US1)**: Toàn bộ test T015, T016, T021 pass; khách chưa đăng nhập chat nhiều lượt mượt qua SSE, dừng được phản hồi và bị chặn đúng ở hội thoại thứ 6.

---

## Phase 4: User Story 2 - Khôi phục hội thoại khi tải lại trang hoặc mở lại trình duyệt (Priority: P1)

**Goal**: Khách tải lại trang, mở tab mới hoặc đóng rồi mở lại trình duyệt trong thời hạn 24 giờ vẫn giữ nguyên phiên khách và toàn bộ lịch sử tin nhắn; tải lại trang giữa lúc AI đang trả lời lưu lại phần đã nhận ở trạng thái `interrupted` và giải phóng khóa phiên ngay.  
**Independent Test**: Sau khi chat nhiều lượt, nhấn F5, mở tab thứ 2 và đóng/mở lại trình duyệt xác nhận đủ hội thoại & ngữ cảnh; nhấn F5 đúng lúc AI đang stream xác nhận thấy phần nội dung đã nhận ở trạng thái bị gián đoạn và gửi tiếp được câu hỏi mới.

### Tests / Validation cho User Story 2
- [X] T022 [P] [US2] Bổ sung integration test cho khôi phục danh sách hội thoại + tin nhắn đúng `sequenceNo` qua `GET /api/conversations` và `GET /api/conversations/{id}/messages`, và kịch bản hủy `HttpContext.RequestAborted` giữa lúc streaming lưu trạng thái `interrupted` + giải phóng khóa đồng thời tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestChatStreamTests.cs` (phụ thuộc T019)

### Implementation cho User Story 2
- [X] T023 [US2] Hoàn thiện nhánh xử lý mất kết nối (`HttpContext.RequestAborted`) trong `GuestChatStreamService` (hủy gọi AI upstream, lưu phần nội dung đã nhận trạng thái `interrupted` bằng `CancellationToken.None`, đối soát usage và luôn giải phóng khóa `chat:lock:{guestId}` trong `finally`) tại `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs` (phụ thuộc T018)
- [X] T024 [US2] Bổ sung luồng khởi tạo và khôi phục lịch sử khi tải trang trên `PublicChatPageComponent` (gọi `GET /api/session` → `GET /api/conversations` → `GET /api/conversations/{id}/messages`, hiển thị nhãn rõ cho tin nhắn `interrupted`/`cancelled` và giữ khả năng gửi tiếp) tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` và `public-chat-page.component.html` (phụ thuộc T020)

**Definition of Done (US2)**: Test T022 pass; tải lại trang hoặc đóng/mở trình duyệt khôi phục nguyên trạng hội thoại, ngắt kết nối giữa lúc streaming không làm kẹt lượt sau.

---

## Phase 5: User Story 3 - Bảo vệ quyền truy cập hội thoại giữa các phiên khách (Priority: P1)

**Goal**: Xác minh chặn tuyệt đối truy cập chéo giữa các phiên khách (dù biết `conversationId`), chặn truy cập sau khi xóa cookie hoặc thu hồi phiên, chặn CSRF/cache dùng chung/giả mạo tham số và hoàn thiện UX đổi tên/xóa hội thoại.  
**Independent Test**: Lấy `conversationId` của phiên A gọi `GET`/`PATCH`/`DELETE`/`POST stream` từ phiên B và từ phiên không cookie (kỳ vọng `404`/`401`, không lộ nội dung); kiểm tra `Cache-Control: no-store, private`, Origin CSRF `403`, bỏ qua field giả mạo và đổi tên/xóa hội thoại từ phiên A có hiệu lực sau F5.

### Tests / Validation cho User Story 3
- [X] T025 [P] [US3] Viết security/permission integration test kiểm tra: cross-session access (`404` thống nhất không lộ tồn tại), mất/xóa cookie và `DELETE /api/guest/session` (`401`), chủ sở hữu đổi tên/xóa hội thoại (xóa xong gọi lại trả `404`), Origin CSRF lạ (`403`), header `Cache-Control: no-store, private` trên mọi `GET` endpoint (`SEC-004`), bỏ qua field giả mạo `guestId`/`model`/`systemPrompt` (`FR-012`/`BR-005`), kill switch `GuestChat:Enabled=false` (`503 GUEST_CHAT_DISABLED`) và regression `[Authorize]` của `/api/v1/agents` + `/api/v1/ai/chat` tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestConversationAuthorizationTests.cs` (phụ thuộc T019)

### Implementation cho User Story 3
- [X] T026 [US3] Bổ sung thao tác đổi tên và xóa hội thoại trên thanh lịch sử, kèm xử lý khi API trả `401`/`404` (dọn trạng thái hội thoại không hợp lệ trên UI) tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` và `public-chat-page.component.html` (phụ thuộc T024)

**Definition of Done (US3)**: Test T025 pass; 0% rò rỉ dữ liệu giữa các phiên khách, header chống cache + kill switch hoạt động đúng và các endpoint nội bộ có `[Authorize]` vẫn giữ nguyên bảo vệ.

---

## Phase 6: User Story 4 - Xử lý hết hạn phiên 24 giờ và tự động dọn dẹp dữ liệu (Priority: P1)

**Goal**: Áp dụng thời hạn tuyệt đối 24 giờ (không trượt khi chat tiếp), chặn truy cập ngay khi quá hạn, cho phép bắt đầu phiên mới độc lập và chạy dọn dẹp định kỳ mỗi 10 phút mà vẫn giữ bản ghi `chat_ai_usage` phục vụ đối soát chi phí.  
**Independent Test**: Mô phỏng phiên quá 24 giờ (kể cả vừa chat sát mốc hết hạn), xác nhận bị chặn ngay (`401`/`sessionExpired: true`), gửi câu hỏi mới tạo phiên sạch độc lập; chạy `GuestDataCleanupWorker` xác nhận dữ liệu quá hạn bị xóa sạch, phiên còn hạn nguyên vẹn và `chat_ai_usage` vẫn được giữ (`request_id = NULL`).

### Tests / Validation cho User Story 4
- [X] T027 [P] [US4] Viết unit và integration test cho thời hạn tuyệt đối 24 giờ (không gia hạn TTL khi gửi tin nhắn mới, chặn ngay khi quá hạn, tạo phiên mới độc lập) và `GuestDataCleanupWorker` (xóa batch quá hạn trên `chat_conversations` + `guests` không ảnh hưởng phiên còn hạn và giữ `chat_ai_usage` với `request_id = NULL`) tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestSessionServiceTests.cs` và `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestDataCleanupTests.cs`

### Implementation cho User Story 4
- [X] T028 [US4] Triển khai `GuestDataCleanupWorker` (`BackgroundService` chạy định kỳ mỗi 10 phút, lấy khóa phân tán Redis `chat:cleanup:lock` TTL 9 phút, xóa theo batch 1.000 bản ghi bằng `FOR UPDATE SKIP LOCKED` trên `chat_conversations` rồi `guests` quá hạn, giữ `chat_ai_usage` qua `ON DELETE SET NULL`, ghi log `guest_chat.cleanup.completed`) tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/GuestDataCleanupWorker.cs` và đăng ký hosted service trong `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs` (phụ thuộc T019)
- [X] T029 [US4] Cập nhật `GuestSessionController.GetSession` phát hiện cookie cũ đã quá hạn/thu hồi để trả `sessionExpired: true` kèm header xóa cookie tại `flex-agent-service/src/Flex.Agent.Api/Controllers/GuestChat/GuestSessionController.cs` (phụ thuộc T019)
- [X] T030 [US4] Bổ sung thông báo phiên khách 24 giờ đã hết hạn và luồng cho khách gửi câu hỏi mới khởi tạo phiên mới sạch lịch sử tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` và `public-chat-page.component.html` (phụ thuộc T026)

**Definition of Done (US4)**: Test T027 pass; phiên quá 24 giờ bị chặn tức thì và dữ liệu hết hạn được dọn dẹp an toàn theo chu kỳ.

---

## Phase 7: User Story 5 - Kiểm soát hết lượt, giới hạn tần suất và ngân sách khách (Priority: P1)

**Goal**: Xác minh kiểm soát chi phí và chống lạm dụng nguyên tử (10 lượt/ngày, 5 lượt/phút, 1 yêu cầu đồng thời, 30 IP lượt/phút, 20 IP phiên/giờ, 100 USD/ngày, fail-closed `503`), cung cấp `GET /api/quota`, tính đúng `canChat`, cảnh báo khi còn 2 lượt và giữ nguyên hội thoại để đọc/sao chép khi hết lượt hoặc hết ngân sách.  
**Independent Test**: Gửi đến lượt 8/10 thấy cảnh báo còn 2 lượt; bắn đồng thời ≥5 request ở lượt 9/10 xác nhận chỉ 1 request pass; ở lượt 10/10 bị chặn gửi mới nhưng vẫn đọc và sao chép được toàn bộ hội thoại; mô phỏng hết ngân sách ngày hoặc tắt Redis xác nhận trả `503` an toàn.

### Tests / Validation cho User Story 5
- [X] T031 [P] [US5] Viết integration và concurrency test cho `RedisGuestQuotaService` và `GET /api/quota` (cảnh báo còn 2 lượt, chặn lượt 11, bắn song song ≥5 request ở lượt cuối chỉ đúng 1 request pass, tốc độ 5 lượt/phút, IP 30 lượt/phút & 20 phiên/giờ, ngân sách 100 USD/ngày, `canChat=false` khi hết lượt/ngân sách, không trừ lượt khi reject trước AI, fail-closed `503` khi Redis lỗi) tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestQuotaConcurrencyTests.cs` (phụ thuộc T019)

### Implementation cho User Story 5
- [X] T032 [US5] Tạo `GuestQuotaController` (`GET /api/quota` kèm `Cache-Control: no-store, private`) tại `flex-agent-service/src/Flex.Agent.Api/Controllers/GuestChat/GuestQuotaController.cs` và hoàn thiện tính `canChat` trong `GuestSessionController.GetSession` (phụ thuộc T008, T019)
- [X] T033 [US5] Bổ sung UX cảnh báo nhẹ khi còn 2 lượt miễn phí, thông báo hết lượt 10/10 và hết ngân sách toàn hệ thống (khóa nút gửi mới nhưng **giữ nguyên hội thoại cho đọc và sao chép**), cùng thông báo rõ khi vượt tốc độ/độ dài/đang xử lý đồng thời tại `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` và `public-chat-page.component.html` (phụ thuộc T030)

**Definition of Done (US5)**: Test T031 pass; không có race condition vượt 10 lượt/ngày, fail-closed hoạt động đúng và khách hết lượt vẫn đọc/sao chép nguyên vẹn lịch sử hội thoại.

---

## Final Phase: Polish & Cross-Cutting Concerns

- [X] T034 [P] Cập nhật manifest Kubernetes và Postman collection: thêm 5 bảng mới (`public.guests`, `public.chat_conversations`, `public.chat_messages`, `public.chat_ai_requests`, `public.chat_ai_usage`) vào câu `GRANT` của `flex-k8s/manifests/flex-agent-db/configmap.yaml`, thêm `location = /api/chat/stream` (`proxy_buffering off;`, `proxy_cache off;`, `proxy_read_timeout 120s;`) vào `flex-k8s/manifests/nginx/configmap.yaml`, bổ sung cấu hình `GuestChat__*` vào `flex-k8s/manifests/flex-agent-service/configmap.yaml`, và cập nhật luồng gọi API mới vào `flex.postman_collection.json` (nếu có trong repo đích)
- [X] T035 Rà soát toàn bộ câu log và metric trong module `GuestChat` bảo đảm không ghi cookie/session token, nội dung prompt/response, API key hay IP thô (SEC-004), đồng thời chạy toàn bộ bộ build và test tự động: `dotnet test flex-agent-service/Flex.Agent.sln`, `dotnet build flex-api-gateway/Flex.ApiGateway.sln`, `npm --prefix flex-microfrontend run build` và `npm --prefix flex-microfrontend test -- --watch=false --browsers=ChromeHeadless` (phụ thuộc T019, T021, T023, T025, T028, T032, T033)

---

## Phase Vận hành

- [ ] T036 [OPS] Chạy kiểm chứng đầu-cuối 5 kịch bản trong `specs/000060-anonymous-chat-mvp/quickstart.md` trên môi trường tích hợp thật (`flex-environment` local hoặc dev k3s sau T039) gồm: chat nhiều lượt + Stop + giới hạn 5 hội thoại (`SC-001`, `SC-005`), reload/mở lại trình duyệt (`SC-002`), cross-session `404`/`401` + hết hạn 24h (`SC-003`), và hết lượt/gửi đồng thời vẫn giữ đọc & sao chép (`SC-004`). Bằng chứng mong đợi: kết quả pass cho cả 5 kịch bản kèm ảnh/log xác minh (phụ thuộc T013, T035)

- [X] T037 [OPS] Chạy pipeline database `flex-database` áp release `1.0.0.3` lên PostgreSQL `flex_core` môi trường dev và kích hoạt Job `flex-agent-db-access` trên k3s (`kubectl create job --from=cronjob/flex-agent-db-access flex-agent-db-access-flx060`). Bằng chứng mong đợi: Liquibase báo áp thành công `20261229-FLX060-add-guest-chat-tables` và log Job báo `COMMIT` không lỗi [Bằng chứng: flex-database-deploy dev pass 1.0.0.3 và pod flex-agent-db-access completed xanh trên Argo CD commit 4be3bca, 2026-12-29]
- [ ] T038 [OPS] Cấu hình endpoint Redis và AI Provider thật cho môi trường k3s dev (cập nhật `flex-k8s/manifests/flex-agent-service/configmap.yaml` và/hoặc OpenBao secret thay cho `127.0.0.1` hiện tại). Bằng chứng mong đợi: pod `flex-agent-service` Ready và log không báo lỗi kết nối Redis/AI Provider
- [ ] T039 [OPS] Phát hành `flex-agent-service`, `flex-api-gateway`, `nginx` ConfigMap và `flex-microfrontend` lên dev k3s (sau T037, T038), chạy smoke check `curl -i https://flex.luyenhaidangit.pro/api/session` (kỳ vọng HTTP 200 `type: "anonymous"`, `Cache-Control: no-store, private`) và xác minh 1 luồng chat SSE nhiều lượt + reload tại `https://flex.luyenhaidangit.pro/public/chat`. Bằng chứng mong đợi: HTTP 200 và kết quả kiểm chứng SSE + reload

---

## Yêu cầu hoãn

- Không có — toàn bộ yêu cầu Giai đoạn 1 trong `spec.md` đã được phủ đủ; các hạng mục Giai đoạn 2–3 nằm trong `§15 Ngoài phạm vi`.

---

## Validation Commands

- **Build**: `dotnet build flex-agent-service/Flex.Agent.sln`; `dotnet build flex-api-gateway/Flex.ApiGateway.sln`; `npm --prefix flex-microfrontend run build`
- **Tests**: `dotnet test flex-agent-service/Flex.Agent.sln`; `npm --prefix flex-microfrontend test -- --watch=false --browsers=ChromeHeadless`; `node flex-database/scripts/validate-structure.js`; `node flex-database/scripts/lint-migration.js`
- **Quickstart / Smoke check**: Thực hiện 5 kịch bản E2E trong `specs/000060-anonymous-chat-mvp/quickstart.md` trên `flex-environment` local và `curl -i https://flex.luyenhaidangit.pro/api/session` sau khi triển khai dev k3s.

---

## Traceability Matrix

| Nguồn (`MVP` / `MT` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR` / `SC`) | Covered by Task IDs |
|---|---|
| MT-001 | T010, T016, T018, T019, T020, T036 |
| MT-002 | T007, T009, T022, T024, T036 |
| MT-003 | T009, T010, T011, T025, T027, T028, T036 |
| MT-004 | T008, T031, T032, T033, T036 |
| MVP-001 | T001, T007, T010, T019, T020 |
| MVP-002 | T017, T018, T019, T020, T034 |
| MVP-003 | T002, T006, T009, T011, T019, T024, T026 |
| MVP-004 | T009, T010, T011, T025, T027, T028, T029, T030 |
| MVP-005 | T001, T008, T031, T032, T033 |
| MVP-006 | T012, T018, T019, T035 |
| US1 / AC-001 | T010, T016, T019, T020 |
| US1 / AC-002 | T016, T018, T019, T020 |
| US1 / AC-003 | T015, T017, T018, T020 |
| US1 / AC-004 | T016, T017, T018, T019, T020 |
| US1 / AC-005 | T009, T011, T016, T018, T020 |
| US2 / AC-006 | T007, T009, T011, T022, T024 |
| US2 / AC-007 | T007, T010, T022, T024 |
| US2 / AC-008 | T022, T023, T024 |
| US3 / AC-009 | T009, T011, T019, T025 |
| US3 / AC-010 | T007, T010, T025, T026 |
| US3 / AC-011 | T011, T019, T025, T026 |
| US4 / AC-012 | T007, T009, T027, T029, T030 |
| US4 / AC-013 | T027, T029, T030 |
| US4 / AC-014 | T027, T028 |
| US5 / AC-015 | T008, T031, T032, T033 |
| US5 / AC-016 | T008, T031, T032, T033 |
| US5 / AC-017 | T008, T031 |
| US5 / AC-018 | T008, T015, T018, T031, T033 |
| US5 / AC-019 | T008, T031, T032, T033 |
| FR-001 | T010, T016, T019, T020 |
| FR-002 | T009, T016, T018 |
| FR-003 | T013, T014, T016, T018, T019, T020, T034 |
| FR-004 | T015, T017, T018 |
| FR-005 | T016, T017, T018, T019, T020 |
| FR-006 | T009, T011, T016, T019, T020 |
| FR-007 | T015, T017, T018 |
| FR-008 | T007, T009, T011, T022, T024 |
| FR-009 | T007, T010, T022, T024 |
| FR-010 | T022, T023, T024 |
| FR-011 | T009, T011, T019, T025 |
| FR-012 | T010, T011, T019, T025 |
| FR-013 | T011, T019, T025, T026 |
| FR-014 | T007, T010, T027 |
| FR-015 | T009, T027, T029, T030 |
| FR-016 | T027, T028 |
| FR-017 | T008, T031, T032, T033 |
| FR-018 | T008, T031, T032, T033 |
| FR-019 | T008, T018, T023, T031 |
| FR-020 | T008, T010, T031 |
| FR-021 | T008, T031, T032, T033 |
| FR-022 | T008, T018, T023, T031 |
| BR-001 | T010, T016, T019, T020 |
| BR-002 | T007, T010, T027 |
| BR-003 | T002, T009, T011, T025 |
| BR-004 | T008, T031, T032, T033 |
| BR-005 | T017, T018, T019, T025 |
| BR-006 | T002, T009, T016, T018 |
| BR-007 | T008, T031 |
| SEC-001 | T009, T010, T011, T025 |
| SEC-002 | T007, T010, T025 |
| SEC-003 | T019, T020, T021, T035 |
| SEC-004 | T010, T012, T025, T035 |
| NFR-001 | T001, T018 |
| NFR-002 | T013, T014, T018, T020, T034 |
| NFR-003 | T002, T007, T022 |
| NFR-004 | T009, T027, T028 |
| NFR-005 | T012, T018, T019, T035 |
| SC-001 | T016, T021, T036 |
| SC-002 | T022, T036 |
| SC-003 | T025, T027, T036 |
| SC-004 | T031, T036 |
| SC-005 | T016, T022, T036 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: `Phase 1 (Setup)` → `Phase 2 (Foundational)` → `Phase 3 (US1 MVP)` → `Phase 4 (US2)` → `Phase 5 (US3)` → `Phase 6 (US4)` → `Phase 7 (US5)` → `Final Phase (Polish)` → `Phase Vận hành ([OPS])`.
- **Phụ thuộc file dùng chung**:
  - `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts` được mở rộng tuần tự qua `T020 → T024 → T026 → T030 → T033`.
  - `flex-agent-service/src/Flex.Agent.Application/GuestChat/Services/GuestChatStreamService.cs` được hoàn thiện tuần tự qua `T018 → T023`.
  - `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs` được cập nhật tại `T019` (DI cốt lõi + meter `Flex.Agent.GuestChat`) và `T028` (hosted service `GuestDataCleanupWorker`).
- **Cơ hội chạy song song (`[P]`)**:
  - Trong Phase 2: cụm `T004`, `T005`, `T013`, `T014` chạy song song ngay; sau `T005`/`T006` chạy song song cụm `T007`, `T008`, `T009`, `T010`, `T011`, `T012`.
  - Trong các phase Story: các task viết test (`T015`, `T016`, `T022`, `T025`, `T027`, `T031`) chạy song song được trên các file test độc lập.
  - **Đề xuất bàn giao tăng dần**: Đợt 1 (Core MVP — `Phase 1–4`, `US1` + `US2`, 24 task, hoàn toàn tự chủ không phụ thuộc ngược phase sau); Đợt 2 (Security, Expiry, Quota & Operations — `Phase 5–7` + Polish + `[OPS]`, 15 task).

---

## Phase 8: Convergence

- [X] T040 Bọc `try/catch (OperationCanceledException) when (HttpContext.RequestAborted.IsCancellationRequested)` quanh `Response.WriteAsync`/`FlushAsync` trong `flex-agent-service/src/Flex.Agent.Api/Controllers/GuestChat/GuestChatController.cs` để ngắt kết nối giữa lúc streaming kết thúc êm mà không đẩy ngoại lệ lên `UseExceptionHandler` per FR-010, AC-008, flex-dotnet-engineering (partial)
- [X] T041 Cập nhật điều kiện lưu `trackedConversation.Title` trong `GuestChatRepository.CreateTurnAsync` tại `flex-agent-service/src/Flex.Agent.Infrastructures/GuestChat/GuestChatRepository.cs` để ghi đè cả khi tiêu đề hiện tại bằng `GuestChatLimits.DefaultConversationTitle` per contracts/guest-chat-api.md §2.5 (partial) [Miễn: Task mức LOW không chặn MVP Giai đoạn 1, Luyện Hải Đăng, 2026-12-29]
- [X] T042 Bổ sung gửi SSE heartbeat comment `: ping\n\n` định kỳ theo `GuestChatOptions.HeartbeatIntervalSeconds` trong `flex-agent-service/src/Flex.Agent.Api/Controllers/GuestChat/GuestChatController.cs` (khi AI chưa trả delta mới) per T018, plan: DEC-005 (partial) [Miễn: Task mức LOW không chặn MVP Giai đoạn 1, Luyện Hải Đăng, 2026-12-29]
- [X] T043 Bổ sung integration test cho kịch bản hủy `HttpContext.RequestAborted` giữa lúc streaming xác nhận lưu trạng thái `interrupted` và giải phóng khóa đồng thời tại `flex-agent-service/tests/Flex.Agent.Tests/GuestChat/GuestChatStreamTests.cs` per US2/AC-008, T022 (partial) [Miễn: Task mức LOW không chặn MVP Giai đoạn 1, Luyện Hải Đăng, 2026-12-29]

<!-- plan-hash: 7b0c5864a60f -->
