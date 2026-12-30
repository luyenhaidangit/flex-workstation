# Kế hoạch triển khai: MVP Chat AI ẩn danh (Giai đoạn 1)

**Branch**: `000060-anonymous-chat-mvp` | **Ngày**: 2026-12-29 | **Chế độ Spec**: Full | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `/specs/000060-anonymous-chat-mvp/spec.md` và phạm vi repo tại [repos.md](./repos.md)

---

## Tóm tắt

- **Yêu cầu chính từ spec**: Cho phép khách chưa đăng nhập trò chuyện AI nhiều lượt ngay trên trang `/public/chat` (`US-001`), khôi phục nguyên vẹn hội thoại khi tải lại trang hoặc mở lại trình duyệt trong 24 giờ (`US-002`), bảo vệ chặt quyền truy cập hội thoại giữa các phiên (`US-003`), chặn truy cập ngay khi hết hạn 24 giờ kèm dọn dẹp tự động (`US-004`), và kiểm soát hết lượt, đồng thời, tần suất, độ dài cùng ngân sách khách toàn hệ thống mà vẫn giữ quyền đọc/sao chép (`US-005`).
- **Hướng tiếp cận kỹ thuật**: Đặt toàn bộ backend trong module `GuestChat` mới của `flex-agent-service` (.NET 9 Modular Monolith); dùng HttpOnly Cookie + Redis SHA-256 cho Guest Session (TTL tuyệt đối 24 giờ), Redis Lua script nguyên tử cho Quota/Rate Limit/Concurrent Lock/Budget (fail-closed), PostgreSQL `flex_core` (5 bảng mới `guests`, `chat_conversations`, `chat_messages`, `chat_ai_requests`, `chat_ai_usage` qua Liquibase release `1.0.0.3` tại `flex-database`), `IChatClient.GetStreamingResponseAsync` qua HTTP POST + SSE với Stop Generation & checkpoint định kỳ, `GuestDataCleanupWorker` định kỳ mỗi 10 phút, mở route ẩn danh trên `flex-api-gateway` và nâng cấp trực tiếp màn hình `/public/chat` của `flex-microfrontend`.
- **Kết quả research**: Toàn bộ 9 quyết định kiến trúc (`DEC-001`..`DEC-009`) đã chốt có bằng chứng từ codebase thực tế tại [research.md](./research.md), không còn `NEEDS CLARIFICATION`.

## Phạm vi kỹ thuật

- **Trong phạm vi**:
  - `flex-database`: Release `1.0.0.3` trên `databases/flex_core/` tạo 5 bảng mới + index + ràng buộc.
  - `flex-agent-service`: Module `GuestChat` (Domain, Application, Infrastructures, Api), Redis Lua quota/lock/budget, SSE streaming, Stop Generation, Sliding Window context, `GuestDataCleanupWorker`, metrics & structured logging.
  - `flex-api-gateway`: Thêm route `AuthorizationPolicy: anonymous` cho `/api/session`, `/api/guest/session`, `/api/conversations*`, `/api/chat/*`, `/api/quota` trỏ về `agent-service`.
  - `flex-microfrontend`: Nâng cấp `/public/chat` (`src/app/features/public-chat/`) kết nối API thật + SSE `fetch` streaming + UX đầy đủ cho 5 kịch bản P1.
  - `flex-k8s`: Cập nhật `GRANT` cho `flex_agent_app` trên 5 bảng mới (`manifests/flex-agent-db/configmap.yaml`), thêm `location = /api/chat/stream` tắt buffering trên `manifests/nginx/configmap.yaml`, và cấu hình biến môi trường GuestChat/Redis/AI trong `manifests/flex-agent-service/configmap.yaml`.
- **Ngoài phạm vi kỹ thuật**: Đăng nhập Google/Email và chuyển lịch sử khách (`POST /api/guest/claim` — Giai đoạn 2), CAPTCHA thích ứng, đa nhà cung cấp AI/Model Gateway, AI Worker tách rời + Redis Streams, RAG/upload file/voice chat (Giai đoạn 2–3).

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: .NET 9 / ASP.NET Core / EF Core 9 + Npgsql (`flex-agent-service`), .NET / YARP (`flex-api-gateway`), Angular 16 standalone component (`flex-microfrontend`), Liquibase SQL-first + PostgreSQL 16 (`flex-database`), Kubernetes YAML (`flex-k8s`).
- **Service / Repo liên quan**: Đối chiếu [repos.md](./repos.md) — `Edit`: `flex-agent-service`, `flex-database`, `flex-api-gateway`, `flex-microfrontend`, `flex-k8s`; `Read`: `flex-environment`, `flex-auth-service`.
- **Convention skill áp dụng**:
  - `flex-agent-service`, `flex-api-gateway` → `flex-dotnet-engineering`, `flex-codebase-architect`, `flex-naming-convention`
  - `flex-database` → `flex-database-engineering`
  - `flex-microfrontend` → `flex-frontend-engineering`, `flex-codebase-architect`
  - `flex-k8s`, `flex-environment` → `flex-devops-engineering`
- **Lưu trữ & Phụ thuộc chính**: PostgreSQL `flex_core` (lưu bền vững), Redis (`StackExchange.Redis` cho session, quota, rate limit, lock, cancel, budget), `Microsoft.Extensions.AI` (`IChatClient` + `OllamaSharp` đã cài sẵn).
- **Kiểm thử & Đơn vị deploy**: xUnit (`flex-agent-service/tests/Flex.Agent.Tests`), Liquibase/node validator (`flex-database/scripts/`), Angular build/test (`flex-microfrontend`), container deploys qua GitHub Actions + Argo CD trên k3s.
- **Mục tiêu hiệu năng & Ràng buộc**: Timeout AI tối đa 90s (`NFR-001`), SSE streaming không buffer (`NFR-002`), không dùng sticky session / RAM cục bộ cho phiên (`NFR-003`), chặn hết hạn ngay & cleanup mỗi 10 phút (`NFR-004`), xuất đủ metric vận hành cơ bản mà không log nội dung chat (`NFR-005`, `SEC-004`).

## Kiểm tra constitution

*GATE: Đánh giá trước Phase 0 và xác nhận lại sau Phase 1 design.*

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Phạm vi khớp đúng MVP Giai đoạn 1; toàn bộ `US-001..005`, `FR-001..022`, `BR-001..007`, `SEC-001..004`, `NFR-001..005` có mapping sang module, contract, data và test |
| Test & Security Gate | Pass | Pass | Có chiến lược unit/integration/security/E2E test rõ ràng; Ownership Check + HttpOnly Cookie + Origin CSRF + Markdown sanitization + fail-closed Redis |
| Compatibility & DB Placement (VI) | Pass | Pass | Đã đối chiếu `core/architecture/system-map.md` §5: DB đích là PostgreSQL `flex_core`, migration tại `flex-database/databases/flex_core/changelog/releases/1.0.0.3/`; tạo 5 bảng mới không chạm bảng `conversation`/`message` cũ |
| Observability & Complexity Gate | Pass | Pass | Dùng Modular Monolith trong `flex-agent-service` và `HostedService` cleanup có khóa Redis thay vì thêm microservice/worker mới; dotted event log chuẩn ECS, cấm log prompt/cookie |
| Specialist Skill Gate | Pass | Pass | Đã route qua `flex-using-agent-skills` và nạp đủ 6 skill: `flex-codebase-architect`, `flex-dotnet-engineering`, `flex-database-engineering`, `flex-frontend-engineering`, `flex-devops-engineering`, `flex-naming-convention` |

## Câu hỏi kỹ thuật & Quyết định thiết kế

Chi tiết đầy đủ (Rationale, Alternatives, Sources) xem tại [research.md](./research.md).

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Vị trí backend Chat AI ẩn danh | Module `GuestChat` trong `flex-agent-service` | Tái sử dụng sẵn `AppDbContext`, Redis, `IChatClient`, Serilog và CI/CD k3s | Dựng microservice mới; ghép vào `AIController` đa tenant |
| DEC-002 | DB đích & tránh trùng bảng cũ | PostgreSQL `flex_core` (`flex-database` release `1.0.0.3`), 5 bảng mới `guests`, `chat_*` | Khớp `system-map.md` §5; bảo toàn 100% bảng `conversation`/`message` nội bộ của `1.0.0.2` | Sửa bảng `conversation`/`message` cũ nới lỏng `tenant_id` |
| DEC-003 | Xác thực Guest & CSRF | HttpOnly Cookie `__Host-guest_session` + Redis SHA-256 (TTL tuyệt đối 24h) + Origin check | Chống XSS đọc token, hỗ trợ reload/mở lại trình duyệt, thu hồi tức thì | LocalStorage UUID; Anonymous JWT stateless |
| DEC-004 | Quota, Rate Limit, Lock & Budget | Redis Lua script nguyên tử (`Reserve` + `Settle`), fail-closed khi Redis lỗi | Chống race condition lượt cuối; 1 round-trip; đúng BR-007 | Đọc-cộng rời rạc; đếm rate limit bằng PostgreSQL |
| DEC-005 | Streaming, Stop & Disconnect | HTTP POST + SSE (`IChatClient.GetStreamingResponseAsync`), không giữ DB transaction, checkpoint 4s | Phù hợp Giai đoạn 1 (Phương án A), giữ partial content khi reload/stop | AI Worker + Redis Streams (Giai đoạn 3); SignalR |
| DEC-006 | Quản lý Context & Token | Sliding Window 8.000 token phía backend (`GuestContextBuilder` + `IGuestTokenCounter`) | Đủ cho MVP nhiều lượt, kiểm soát chi phí, không cần Vector DB | Gửi toàn bộ lịch sử; RAG/Summary nền |
| DEC-007 | Dọn dẹp dữ liệu hết hạn | Chặn ngay qua `expires_at > NOW()` + `GuestDataCleanupWorker` mỗi 10 phút có khóa Redis + `SKIP LOCKED` | Không phải dựng thêm image Worker riêng trên k3s dev 320Mi RAM | Tách container `AIChat.Worker` riêng ngay ở MVP |
| DEC-008 | Gateway & Nginx SSE | Route `anonymous` trên `flex-api-gateway` (`yarp.json`) + `location = /api/chat/stream` (`proxy_buffering off`) trên `flex-k8s` | Khớp topology `nginx → gateway → agent-service`, không ảnh hưởng route có auth | Bỏ qua gateway gọi thẳng agent-service |
| DEC-009 | Vị trí Frontend | Nâng cấp trực tiếp `/public/chat` (`flex-microfrontend/src/app/features/public-chat/`) | Đã có route công khai không qua `AuthGuard`, đúng nguyên tắc tái sử dụng | Tạo màn hình mới dưới `pages/chat` (bị chặn `AuthGuard`) |

## Thiết kế tổng quan

- **Luồng xử lý chính**:
  1. Khách mở `/public/chat` → FE gọi `GET /api/session` (`withCredentials: true`). Nếu `anonymous`, hiển thị màn hình chào kèm lưu ý 24 giờ (không tạo phiên). Nếu `guest`, tải tiếp `GET /api/conversations` và khôi phục hội thoại gần nhất (`GET /api/conversations/{id}/messages`).
  2. Khách gửi câu hỏi đầu tiên → nếu chưa có phiên, FE gọi `POST /api/guest/session` nhận HttpOnly Cookie, sau đó gọi `POST /api/chat/stream` kèm `Idempotency-Key`.
  3. Backend xác thực Cookie → Redis (`GuestSessionResolver`) → kiểm tra đầu vào (≤ 2.000 token, không rỗng) → kiểm tra quyền sở hữu hội thoại (`guest_id = @GuestId AND expires_at > NOW()`) hoặc kiểm tra giới hạn ≤ 5 hội thoại nếu tạo mới → kiểm tra idempotency (`chat_ai_requests`) → chạy Redis Lua `ReserveGuestQuota` (budget, IP rate, guest rate, daily quota, concurrent lock).
  4. Backend tạo `chat_conversations` (nếu mới), `chat_ai_requests`, `chat_messages` (`user` + `assistant` trạng thái `streaming`) trong 1 transaction ngắn rồi đóng DB connection → xây context Sliding Window (8.000 token) → stream từ `IChatClient` về SSE (`started` → `delta` → `completed`), checkpoint DB mỗi 4s → lưu kết quả cuối + `chat_ai_usage` (bằng `CancellationToken.None`) → chạy Redis Lua `SettleGuestQuota` & giải phóng khóa đồng thời.
- **Component / Module tham gia & Boundary**:
  - `Flex.Agent.Domain/GuestChat`: Entity (`Guest`, `ChatConversation`, `ChatMessage`, `ChatAiRequest`, `ChatAiUsage`), enum trạng thái (`GuestStatus`, `ChatMessageStatus`, `ChatAiRequestStatus`), policy constants (`GuestChatLimits`). Không phụ thuộc HTTP/EF/Redis.
  - `Flex.Agent.Application/GuestChat`: Ports (`IGuestSessionStore`, `IGuestQuotaService`, `IGuestChatRepository`, `IGuestTokenCounter`, `IGuestGenerationRegistry`), Use-case services (`GuestSessionService`, `GuestConversationService`, `GuestChatStreamService`, `GuestContextBuilder`).
  - `Flex.Agent.Infrastructures/GuestChat`: Triển khai Redis session & Lua quota, EF Core configurations trên `AppDbContext`, `GuestChatRepository`, `GuestDataCleanupWorker` (`BackgroundService`), OpenTelemetry/System.Diagnostics.Metrics `GuestChatMetrics`.
  - `Flex.Agent.Api/Controllers/GuestChat`: 4 controller mỏng (`GuestSessionController`, `GuestConversationsController`, `GuestChatController`, `GuestQuotaController`), filter xác thực phiên khách (`GuestSessionAuthenticationFilter`, kèm kiểm tra kill switch `GuestChat:Enabled` và gắn `Cache-Control: no-store, private` cho các endpoint `GET`) & middleware kiểm tra `Origin` CSRF (`GuestOriginValidationMiddleware`).
- **Luồng lỗi & Idempotency / Concurrency**:
  - Idempotency bằng `ux_chat_ai_requests_actor_client_message (actor_type, actor_id, client_message_id)`: nếu đang chạy trả `409 CHAT_REQUEST_IN_PROGRESS`; nếu đã hoàn tất phát lại kết quả đã lưu qua SSE (`started` + `delta` + `completed`) mà không gọi AI lần 2.
  - Kill switch `GuestChat:Enabled = false`: `GET /api/session` trả `canChat: false`, các endpoint tạo phiên/gửi chat trả `503 GUEST_CHAT_DISABLED`.
  - Đồng thời bằng khóa Redis `chat:lock:{guestId}` trong cùng Lua script giữ quota: đảm bảo còn 1 lượt cuối mà bắn nhiều request cùng lúc chỉ tối đa 1 request chạy.
  - Ngắt kết nối/reload hoặc Stop Generation: hủy `CancellationTokenSource`, lưu partial content với trạng thái `interrupted` hoặc `cancelled` bằng `CancellationToken.None`, đối soát chi phí và luôn giải phóng `chat:lock:{guestId}` trong `finally`.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID (`MVP`/`US`/`FR`/`BR`/`SEC`/`NFR`) | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| US-001 / FR-001, FR-002, FR-007 / BR-001, BR-005 | P1 | Lazy session init, tạo conversation tự động, validate input ≤ 2.000 token, output ≤ 1.000 token | `GuestSessionService`, `GuestChatStreamService`, `public-chat-page.component.ts` | `GET /api/session`, `POST /api/guest/session`, `POST /api/chat/stream` | `guests`, `chat_conversations`, `chat_messages`, `chat_ai_requests` | Unit + Integration + Quickstart KB1 |
| US-001 / FR-003, FR-004, FR-005, FR-006 | P1 | SSE streaming, Sliding Window 8.000 token, Stop Generation (`InProcessGenerationRegistry` + Redis cancel), giới hạn 5 hội thoại | `GuestContextBuilder`, `GuestChatStreamService`, `GuestConversationsController`, `GuestChatApiService` | `POST /api/chat/stream`, `POST /api/chat/requests/{id}/stop`, `POST /api/conversations` | `chat_messages`, `chat_ai_requests`, `chat:cancel:{id}` | Unit + Integration + Quickstart KB1 |
| US-002 / FR-008, FR-009, FR-010 / NFR-003 | P1 | HttpOnly Cookie 24h + Redis session + PostgreSQL history; ngắt kết nối lưu `interrupted` và giải phóng khóa | `GuestSessionStore`, `GuestChatRepository`, `PublicChatPageComponent` | `GET /api/session`, `GET /api/conversations`, `GET /api/conversations/{id}/messages` | `guest:session:{hash}`, `chat_conversations`, `chat_messages` | Integration + Quickstart KB2 |
| US-003 / FR-011, FR-012, FR-013 / BR-003 / SEC-001, SEC-002 | P1 | Xác thực phiên từ HttpOnly Cookie phía server, filter ownership + `expires_at > NOW()`, trả 404 thống nhất, đổi tên/xóa hội thoại | `GuestSessionAuthenticationFilter`, `GuestOriginValidationMiddleware`, `GuestConversationService` | `GET/PATCH/DELETE /api/conversations/{id}`, `GET /api/conversations/{id}/messages`, `POST /api/chat/stream` | `chat_conversations`, `guest:session:{hash}` | Security/Permission Integration + Quickstart KB3 |
| US-004 / FR-014, FR-015, FR-016 / BR-002 / NFR-004 | P1 | TTL tuyệt đối 24h không trượt, chặn ngay ở query + Redis, `GuestDataCleanupWorker` mỗi 10 phút (`FOR UPDATE SKIP LOCKED`) | `GuestSessionService`, `GuestDataCleanupWorker` | `GET /api/session` (`sessionExpired`), mọi endpoint trả `401` khi hết hạn | `guests.expires_at`, `chat_conversations.expires_at`, `chat:cleanup:lock` | Unit + Integration + Quickstart KB4 |
| US-005 / FR-017..022 / BR-004, BR-006, BR-007 | P1 | Redis Lua `Reserve`/`Settle` nguyên tử (10/ngày, 5/phút, 1 concurrent, 30 IP/phút, 20 phiên/giờ, 100 USD/ngày), fail-closed 503, UI cảnh báo còn 2 lượt & giữ đọc/sao chép khi hết lượt | `RedisGuestQuotaService`, `GuestChatStreamService`, `PublicChatPageComponent` | `POST /api/chat/stream`, `GET /api/quota` | `quota:guest:*`, `rate:*`, `chat:lock:*`, `budget:guest:*`, `chat_ai_usage` | Concurrency Integration + Unit + Quickstart KB5 |
| SEC-003, SEC-004 / NFR-001, NFR-002, NFR-005 | P1 | Timeout 90s, SSE không buffer trên Nginx/YARP, làm sạch HTML/Markdown FE, metrics & ECS log không chứa prompt/cookie | `GuestChatMetrics`, `nginx/configmap.yaml`, `yarp.json`, `public-chat-page.component.ts` | `POST /api/chat/stream` | `chat_ai_usage` | Security/XSS test + Metrics/Log check |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Thêm release `1.0.0.3` với 5 bảng mới vào `flex_core` và cấp quyền cho `flex_agent_app` | Tương thích ngược 100% (chỉ thêm bảng mới, không sửa bảng cũ) | `validate-structure.js`, `lint-migration.js`, `liquibase update-sql`, kiểm tra `access.sql` |
| API / Contract | Thêm 12 endpoint công khai mới trên `flex-agent-service` và mở route tương ứng trên `flex-api-gateway` | Không ảnh hưởng `/api/auth/*`, `/api/v1/agents/*`, `/api/v1/ai/*` | Integration test endpoint authorization + smoke test gateway |
| Permission / Security | Thêm đường đi `[AllowAnonymous]` cho endpoint khách; thêm Origin CSRF check & Ownership check | Rủi ro IDOR hoặc mở nhầm endpoint nội bộ nếu cấu hình sai route | Bộ test cross-session access (AC-009..AC-010) + test `[Authorize]` cũ vẫn xanh |
| Logging / Audit | Ghi event nghiệp vụ dạng `guest_chat.*` và bảng `chat_ai_usage` | Rủi ro lộ nội dung chat hoặc session token vào log nếu log cả request body/cookie | Rà soát mọi câu `ILogger`, kiểm tra output log test |
| UI / UX | Thay dữ liệu demo tĩnh tại `/public/chat` bằng luồng API + SSE thật | Không ảnh hưởng layout admin sau `AuthGuard` | Build Angular + kiểm thử thủ công 5 kịch bản trong `quickstart.md` |
| Job / Worker / Integration | Thêm `GuestDataCleanupWorker` chạy nền 10 phút/lần trong `flex-agent-service` | Rủi ro giữ lock bảng lâu nếu xóa hàng loạt lớn → giảm thiểu bằng batch 1.000 + `SKIP LOCKED` | Integration test cleanup trên PostgreSQL |

## API/Contract Detail

**Có thay đổi contract không**: Có — bổ sung nhóm API công khai mới cho MVP Chat AI ẩn danh (chi tiết đầy đủ tại [contracts/guest-chat-api.md](./contracts/guest-chat-api.md)).

| Contract | Loại | Thay đổi | Backward compatible | Consumer bị ảnh hưởng |
|----------|------|----------|---------------------|-----------------------|
| `GET /api/session`, `POST/DELETE /api/guest/session` | REST API | Thêm mới | Có (additive) | `flex-microfrontend` (`/public/chat`) |
| `GET/POST /api/conversations`, `GET/PATCH/DELETE /api/conversations/{id}`, `GET /api/conversations/{id}/messages` | REST API | Thêm mới | Có (additive) | `flex-microfrontend` (`/public/chat`) |
| `POST /api/chat/stream`, `POST /api/chat/requests/{id}/stop` | HTTP POST + SSE | Thêm mới | Có (additive) | `flex-microfrontend` (`/public/chat`), `flex-api-gateway`, `nginx` |
| `GET /api/quota` | REST API | Thêm mới | Có (additive) | `flex-microfrontend` (`/public/chat`) |

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Khách chưa có phiên (`anonymous`) | Chỉ `GET /api/session` | Chỉ `POST /api/guest/session` | Không | Không | Không | Chặn nếu vượt 20 phiên mới/giờ theo IP |
| Khách có phiên còn hạn (`guest`) | Hội thoại & tin nhắn của chính `GuestId`, `GET /api/quota` | Tối đa 5 hội thoại, gửi câu hỏi `POST /api/chat/stream` | Đổi tên hội thoại của chính `GuestId` | Xóa hội thoại của chính `GuestId`, xóa phiên của chính mình | Dừng phản hồi `POST /api/chat/requests/{id}/stop` của chính `GuestId` | Mọi thao tác hội thoại bắt buộc `guest_id = @CurrentGuestId AND user_id IS NULL AND expires_at > NOW()`; hết lượt/hết ngân sách chỉ chặn `POST /api/chat/stream`, vẫn cho xem/đổi tên/xóa |
| Khách phiên khác hoặc phiên đã hết hạn | Không | Không (phải tạo phiên mới) | Không | Không | Không | Trả `401` (hết hạn/chưa có phiên) hoặc `404` (hội thoại của phiên khác) |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Có.
- **Database đích & Repo chứa migration**: Database đích là **PostgreSQL `flex_core`**, repo chứa migration là **`flex-database`** tại `flex-database/databases/flex_core/changelog/releases/1.0.0.3/` (dẫn chứng: `core/architecture/system-map.md` §5 khẳng định `flex_core` là database dùng chung của hệ thống Flex do `flex-database` quản lý và `flex-agent-service` sử dụng bằng role `flex_agent_app`; tiền lệ gần nhất là release `1.0.0.2` trong spec `000058`).
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: Chi tiết 5 bảng (`guests`, `chat_conversations`, `chat_messages`, `chat_ai_requests`, `chat_ai_usage`), ràng buộc và index xem tại [data-model.md](./data-model.md). Không cần backfill dữ liệu cũ vì đây là tính năng mới hoàn toàn. Cập nhật `flex-k8s/manifests/flex-agent-db/configmap.yaml` để cấp `SELECT, INSERT, UPDATE, DELETE` trên 5 bảng mới cho `flex_agent_app`.
- **Rủi ro & Cách xác minh dữ liệu**: Kiểm tra cấu trúc và lint bằng `node flex-database/scripts/validate-structure.js` và `node flex-database/scripts/lint-migration.js`; kiểm tra SQL bằng `liquibase update-sql`; xác minh ràng buộc `ck_chat_conversations_owner`, `ux_chat_messages_conversation_sequence` và `ux_chat_ai_requests_actor_client_message` qua integration test.

## Chiến lược kiểm thử

- **Unit test**:
  - `GuestContextBuilder` (Sliding Window 8.000 token, cắt bớt lịch sử cũ, giữ system prompt và câu hỏi mới).
  - `GuestTokenCounter` (kiểm tra biên 2.000 token, chuỗi rỗng/khoảng trắng).
  - `GuestSessionService` (tạo token 256-bit, băm SHA-256, TTL tuyệt đối 24h không trượt).
  - `GuestChatStreamService` (chuyển trạng thái `completed`/`cancelled`/`interrupted`/`failed`, không trừ lượt khi reject trước AI, giải phóng khóa trong `finally`).
- **Integration / Contract test**:
  - Redis Lua script `ReserveGuestQuota` & `SettleGuestQuota` (đặc biệt test race condition gửi song song nhiều request ở lượt cuối 9/10 — AC-017, và fail-closed 503 khi Redis lỗi — BR-007).
  - PostgreSQL `GuestChatRepository` & `GuestDataCleanupWorker` (giới hạn 5 hội thoại, idempotency `ux_chat_ai_requests_actor_client_message`, xóa theo batch không đụng phiên còn hạn — AC-014).
  - HTTP SSE endpoint tests cho `POST /api/chat/stream` và `POST /api/chat/requests/{id}/stop` (mock `IChatClient`).
- **Permission / Security test**:
  - Cross-session access: phiên B đọc/đổi tên/xóa/chat vào `conversationId` của phiên A → `404` (AC-009).
  - Xóa cookie / hết hạn 24h / `DELETE /api/guest/session` → `401` (AC-010, AC-012); xác nhận header `Cache-Control: no-store, private` trên các `GET` endpoint (`SEC-004`), bỏ qua field giả mạo `guestId`/`model`/`systemPrompt` (`FR-012`, `BR-005`), kill switch `GuestChat:Enabled=false` trả `503` và XSS sanitization trên FE (`SEC-003`).
  - Origin CSRF validation: request `POST`/`PATCH`/`DELETE` với `Origin` lạ → `403`.
  - Xác nhận các endpoint `[Authorize]` cũ (`/api/v1/agents`, `/api/v1/ai/chat`) không bị ảnh hưởng (`EndpointAuthorizationTests`).
- **E2E / Manual / Quickstart validation**: Thực hiện đầy đủ 5 kịch bản đầu-cuối trong [quickstart.md](./quickstart.md) tương ứng `US-001`..`US-005`, kèm chạy unit test Angular (`npm --prefix flex-microfrontend test -- --watch=false --browsers=ChromeHeadless`) và cập nhật luồng gọi API mới vào `flex.postman_collection.json` (theo quy ước `AGENTS.md`).
- **Regression test**: Chạy toàn bộ `dotnet test flex-agent-service/Flex.Agent.sln` để bảo đảm tính năng Agent Catalog, Meta Channels và AI Chat nội bộ hiện hữu vẫn xanh.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: `CẦN CẬP NHẬT`
- **Tài liệu cần cập nhật khi đóng feature**: Sau khi triển khai hoàn tất và trước `/speckit-converge`, chạy `/speckit-docbiz` để tạo tài liệu nghiệp vụ mới cho Chat AI ẩn danh trong `docs/business/` (ví dụ `docs/business/17-anonymous-ai-chat.md`) và cập nhật bảng mục lục tại `docs/business/business-docs-index.md`.

## Cấu trúc project

### Artifacts của feature
`specs/000060-anonymous-chat-mvp/`: `spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/guest-chat-api.md`, `quickstart.md`, `checklists/requirements.md`, và `tasks.md` *(sinh bởi `/speckit-tasks`)*.

### Source code

```text
flex-database/
└── databases/flex_core/changelog/
    ├── db.changelog-master.yaml                                    # include release 1.0.0.3
    └── releases/1.0.0.3/
        ├── db.changelog-1.0.0.3.yaml
        └── 20261229_FLX060_add_guest_chat_tables.sql               # 5 bảng guests, chat_* + indexes + constraints

flex-agent-service/
├── src/
│   ├── Flex.Agent.Domain/GuestChat/
│   │   ├── Guest.cs
│   │   ├── ChatConversation.cs
│   │   ├── ChatMessage.cs
│   │   ├── ChatAiRequest.cs
│   │   ├── ChatAiUsage.cs
│   │   ├── GuestChatEnums.cs
│   │   └── GuestChatLimits.cs
│   ├── Flex.Agent.Application/GuestChat/
│   │   ├── Abstractions/                                           # IGuestSessionStore, IGuestQuotaService, IGuestChatRepository, IGuestTokenCounter, IGuestGenerationRegistry
│   │   ├── Models/                                                 # GuestSessionInfo, GuestQuotaStatus, GuestStreamEvent, ...
│   │   ├── Options/                                                # GuestChatOptions, GuestSessionOptions, GuestCleanupOptions
│   │   └── Services/                                               # GuestSessionService, GuestConversationService, GuestContextBuilder, GuestChatStreamService
│   ├── Flex.Agent.Infrastructures/
│   │   ├── Persistence/
│   │   │   ├── AppDbContext.cs                                     # thêm 5 DbSet mới
│   │   │   └── Configurations/GuestChat/                           # 5 IEntityTypeConfiguration
│   │   └── GuestChat/
│   │       ├── RedisGuestSessionStore.cs
│   │       ├── RedisGuestQuotaService.cs                           # Lua Reserve/Settle + fail-closed
│   │       ├── GuestChatRepository.cs
│   │       ├── SimpleGuestTokenCounter.cs
│   │       ├── InProcessGuestGenerationRegistry.cs
│   │       ├── GuestDataCleanupWorker.cs                           # BackgroundService 10 phút/lần
│   │       └── GuestChatMetrics.cs
│   └── Flex.Agent.Api/
│       ├── Controllers/GuestChat/
│       │   ├── GuestSessionController.cs
│       │   ├── GuestConversationsController.cs
│       │   ├── GuestChatController.cs
│       │   └── GuestQuotaController.cs
│       ├── DTOs/GuestChat/
│       ├── Filters/GuestSessionAuthenticationFilter.cs             # xác thực cookie phiên khách, kill switch và Cache-Control: no-store, private
│       ├── Mappers/GuestChatMapper.cs
│       ├── Middleware/GuestOriginValidationMiddleware.cs
│       └── Extensions/
│           ├── ServiceExtensions.cs                                # đăng ký DI + options + hosted service + meter Flex.Agent.GuestChat
│           └── ApplicationExtensions.cs                            # gắn GuestOriginValidationMiddleware vào pipeline
└── tests/Flex.Agent.Tests/GuestChat/
    ├── GuestContextBuilderTests.cs
    ├── GuestSessionServiceTests.cs
    ├── GuestQuotaConcurrencyTests.cs
    ├── GuestConversationAuthorizationTests.cs
    ├── GuestChatStreamTests.cs
    └── GuestDataCleanupTests.cs

flex-api-gateway/
└── src/Flex.ApiGateway/
    ├── yarp.json                                                   # thêm routes anonymous cho /api/session, /api/guest/session, /api/conversations*, /api/chat/*, /api/quota
    └── yarp.Development.json

flex-microfrontend/
└── src/app/features/public-chat/
    ├── guest-chat.models.ts
    ├── guest-chat-api.service.ts                                   # HttpClient (withCredentials) + fetch SSE ReadableStream
    ├── guest-chat-api.service.spec.ts
    ├── public-chat-page.component.ts                               # thay demo data bằng luồng thật
    ├── public-chat-page.component.html                             # banner 24h, cảnh báo 2 lượt, hết lượt vẫn đọc/copy, nút Stop, đổi tên/xóa
    ├── public-chat-page.component.scss
    └── public-chat-page.component.spec.ts

flex-k8s/
└── manifests/
    ├── flex-agent-db/configmap.yaml                                # GRANT 5 bảng mới cho flex_agent_app
    ├── flex-agent-service/configmap.yaml                           # cấu hình GuestChat options (và ghi nhận phụ thuộc Redis/AI endpoint)
    └── nginx/configmap.yaml                                        # thêm location = /api/chat/stream (proxy_buffering off, proxy_read_timeout 120s)
```

**Quyết định cấu trúc**: Mỗi repo giữ nguyên kiến trúc phân lớp sẵn có (`Domain → Application → Infrastructures → Api` tại `flex-agent-service`; standalone feature tại `flex-microfrontend/src/app/features/public-chat/`; release tuần tự tại `flex-database/databases/flex_core/changelog/releases/`). Không tạo thêm project `.csproj` hay microservice mới.

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**:
  1. Áp migration `flex-database` release `1.0.0.3` lên `flex_core` qua pipeline database.
  2. Chạy lại Job/CronJob `flex-agent-db-access` trên k3s để cấp quyền `flex_agent_app` trên 5 bảng mới.
  3. Bảo đảm Redis và AI Provider endpoint khả dụng cho `flex-agent-service` (local dùng `flex-environment`; trên k3s dev cần tác vụ `[OPS]` cấu hình Redis + AI Provider thật thay cho `127.0.0.1` hiện tại trong `flex-agent-service/configmap.yaml`).
  4. Triển khai `flex-agent-service`, `flex-api-gateway`, `nginx` configmap và `flex-microfrontend`.
  5. Bật/tắt chế độ khách nhanh qua cấu hình `GuestChat:Enabled` (mặc định `true`).
- **Rollback code/config**: Revert deployment bằng `kubectl rollout undo deployment/<name>` hoặc revert commit trên nhánh phát hành; có thể tắt ngay tính năng bằng đặt `GuestChat:Enabled=false` mà không ảnh hưởng các dịch vụ khác.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: Migration `1.0.0.3` chỉ thêm 5 bảng mới nên forward-compatible hoàn toàn với phiên bản code cũ — không chạy `DROP TABLE` tự động khi rollback code; chỉ xử lý forward-fix nếu cần chỉnh schema.

## Observability & Debug

- **Log / Metric / Trace cần có**:
  - Structured log (Serilog ECS) dùng raw dotted business-event keys: `guest_chat.session.created`, `guest_chat.session.expired`, `guest_chat.request.started`, `guest_chat.request.completed`, `guest_chat.request.cancelled`, `guest_chat.request.interrupted`, `guest_chat.request.failed`, `guest_chat.quota.rejected`, `guest_chat.budget.exceeded`, `guest_chat.cleanup.completed`. Kèm trường tương quan `TraceId`, `GuestId`, `ConversationId`, `RequestId`, `Status`, `LatencyMs`.
  - Metrics (`System.Diagnostics.Metrics`, meter `Flex.Agent.GuestChat`, đăng ký trong `ServiceExtensions.cs` cùng pipeline telemetry của `flex-agent-service`): `guest_chat_requests_total` (tag `status`), `guest_chat_active_streams`, `guest_chat_ttft_ms`, `guest_chat_response_duration_ms`, `guest_chat_quota_rejections_total` (tag `reason`), `guest_chat_daily_cost_usd`.
- **Dữ liệu KHÔNG ĐƯỢC log**: Session token gốc (cookie value), nội dung câu hỏi/câu trả lời của khách (prompt/response content), API key nhà cung cấp AI, connection string DB/Redis, địa chỉ IP thô chưa băm.
- **Cách kiểm tra sau release**: Chạy `GET /api/session` qua gateway (kỳ vọng `200` `type: "anonymous"`), gửi 1 luồng chat SSE qua `/public/chat`, kiểm tra reload giữ hội thoại, kiểm tra log không chứa cookie/prompt và metric ghi nhận đủ sự kiện.

## Theo dõi độ phức tạp

Không có vi phạm.

| ID / Nguyên tắc | Vì sao cần | Phương án đơn giản hơn bị loại vì | Người phê duyệt & Hạn xử lý |
|-----------------|------------|-----------------------------------|-----------------------------|
| Không áp dụng | — | — | — |

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` (nếu chạm repo con) đã rõ, khớp MVP của `spec.md`.
- [x] Mọi câu hỏi kỹ thuật chặn thiết kế/task đã được chốt (trong `research.md` và bảng quyết định ở trên).
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã map sang module/path, contract, data và kiểm thử.
- [x] Database đích và repo chứa migration đã đối chiếu `core/architecture/system-map.md` (PostgreSQL `flex_core`, repo `flex-database`).
- [x] Chiến lược kiểm thử, rollout/rollback và observability (kèm danh mục cấm log secret) đã rõ.
- [x] Khối cấu trúc source code đã thay hoàn toàn bằng path thật của 5 repo trong phạm vi.
- [x] Bảng Kiểm tra constitution không còn blocker chưa được phê duyệt.

<!-- spec-business-hash: 13ada0152ee1 -->
