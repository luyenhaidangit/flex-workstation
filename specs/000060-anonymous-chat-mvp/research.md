# Nghiên cứu & Quyết định kỹ thuật: MVP Chat AI ẩn danh (Giai đoạn 1)

**Feature**: `specs/000060-anonymous-chat-mvp`  
**Ngày**: 2026-12-29  
**Nguồn tham khảo chính**: `core/architecture/chat/anonymous-session-chat.md`, `core/architecture/system-map.md`, `flex-database/docs/conventions.md`, mã nguồn hiện tại của `flex-agent-service`, `flex-api-gateway`, `flex-microfrontend`, `flex-k8s`.

---

## DEC-001 — Đặt backend Chat AI ẩn danh trong `flex-agent-service`

- **Vấn đề**: Đặt API Chat AI ẩn danh ở service nào trong kiến trúc Flex hiện tại?
- **Lựa chọn**: Triển khai dưới dạng module độc lập `GuestChat` bên trong `flex-agent-service` (.NET 9 Modular Monolith hiện hữu).
- **Lý do**:
  - `flex-agent-service` đã sẵn kết nối PostgreSQL `flex_core` (EF Core + Npgsql), `StackExchange.Redis`, `Microsoft.Extensions.AI` (`IChatClient` hỗ trợ `GetStreamingResponseAsync`), Serilog ECS và pipeline CI/CD deploy lên k3s.
  - Phù hợp định hướng Modular Monolith ở mục 2 & 23 của `anonymous-session-chat.md` và tránh chi phí dựng, vận hành, CI/CD thêm một microservice mới ở Giai đoạn 1.
  - Tách module `GuestChat` riêng khỏi `AIController`/`ConversationsController` (đang bắt buộc JWT + `tenant_id` cho người dùng nội bộ) giúp không làm vỡ luồng Agent nội bộ.
- **Phương án đã loại**:
  - Tạo repo microservice `flex-chat-service` mới: tăng độ phức tạp triển khai, nhân đôi cấu hình DB/Redis/CI/CD vượt nhu cầu MVP.
  - Ghép thẳng vào `AIController` hiện có: trộn lẫn ngữ cảnh đa tenant có đăng nhập với phiên khách ẩn danh, tăng rủi ro lộ quyền.
- **Nguồn**: `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs`, `core/architecture/chat/anonymous-session-chat.md` §2, §23.

---

## DEC-002 — Database đích `flex_core` và bộ bảng mới tránh xung đột bảng cũ

- **Vấn đề**: Lưu trữ `Guest`, `Conversation`, `Message`, `AI Request`, `AI Usage` ở database nào, repo nào quản lý migration và đặt tên bảng ra sao (Constitution VI)?
- **Lựa chọn**:
  - Database đích: **PostgreSQL `flex_core`**.
  - Repo migration: **`flex-database`**, tại `databases/flex_core/changelog/releases/1.0.0.3/` (kế tiếp release `1.0.0.2` đã triển khai).
  - Tên bảng mới theo quy ước số nhiều `snake_case` của `flex-database/docs/conventions.md`: `guests`, `chat_conversations`, `chat_messages`, `chat_ai_requests`, `chat_ai_usage`.
- **Lý do**:
  - `core/architecture/system-map.md` §5 xác nhận `flex_core` là database dùng chung duy nhất do pipeline CI/CD database quản lý và `flex-agent-service` kết nối bằng role `flex_agent_app`.
  - Release `1.0.0.2` đã có bảng `conversation` và `message` (số ít) với ràng buộc `tenant_id NOT NULL` và `created_by NOT NULL` phục vụ Agent nội bộ. Tạo bộ bảng `chat_*` và `guests` riêng bảo đảm tương thích ngược 100%, giữ thiết kế chủ sở hữu `user_id`/`guest_id` sạch sẽ để sẵn sàng cho luồng claim lịch sử ở Giai đoạn 2.
  - Cần bổ sung 5 bảng mới vào câu `GRANT` của role `flex_agent_app` trong `flex-k8s/manifests/flex-agent-db/configmap.yaml`.
- **Phương án đã loại**:
  - Tái sử dụng bảng `conversation`/`message` hiện có và nới lỏng `tenant_id`/`created_by` thành `NULL`: rủi ro phá vỡ query và invariant đa tenant của Agent nội bộ.
  - Đặt migration trong `flex-agent-service`: vi phạm quy ước tập trung migration `flex_core` tại `flex-database`.
- **Nguồn**: `core/architecture/system-map.md` §5, `flex-database/databases/flex_core/changelog/releases/1.0.0.2/20261228_FLX058_add_conversation_tables.sql`, `flex-k8s/manifests/flex-agent-db/configmap.yaml`.

---

## DEC-003 — Định danh Guest Session bằng HttpOnly Cookie + Redis SHA-256 + kiểm tra Origin

- **Vấn đề**: Xác thực phiên khách an toàn, hỗ trợ reload/mở lại trình duyệt trong 24 giờ tuyệt đối, chống đọc từ JS và chống CSRF.
- **Lựa chọn**:
  - Sinh token ngẫu nhiên 256-bit bằng `RandomNumberGenerator.GetBytes(32)` mã hóa Base64Url; cấp qua cookie `__Host-guest_session` (`Path=/`, `HttpOnly`, `Secure`, `SameSite=Lax`, `Max-Age=86400`). Cấu hình `GuestSessionOptions:UseHostPrefixCookie` mặc định `true` cho HTTPS (cho phép đặt `false` ở local HTTP dev với tên `guest_session`).
  - Redis chỉ lưu giá trị băm `SHA-256` của token tại key `guest:session:{tokenHash}` với TTL tuyệt đối = `expiresAt - UtcNow` (không trượt TTL khi chat tiếp).
  - Bổ sung middleware kiểm tra `Origin` (hoặc `Referer` khi thiếu `Origin`) trên các request thay đổi dữ liệu (`POST`, `PATCH`, `DELETE`) của endpoint khách theo danh sách origin được phép.
  - Mọi endpoint khách gắn `[AllowAnonymous]` tường minh (vì `flex-agent-service` có `FallbackPolicy` yêu cầu đăng nhập) và tự xác thực `GuestSession` qua filter/resolver chuyên biệt.
- **Lý do**: Khớp khuyến nghị OWASP và mục 3 & 15 của tài liệu kiến trúc; không lộ token trong JS/localStorage; bảo vệ CSRF không cần thêm vòng gọi lấy CSRF token rườm rà ở Giai đoạn 1.
- **Phương án đã loại**:
  - Lưu UUID trong `localStorage`: dễ giả mạo và dễ bị đọc qua XSS.
  - Anonymous JWT stateless: khó thu hồi phiên khi hết hạn/xóa phiên hoặc khi chuyển lịch sử ở Giai đoạn 2.
- **Nguồn**: `core/architecture/chat/anonymous-session-chat.md` §3, §15; `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs`.

---

## DEC-004 — Giữ hạn mức, tần suất, khóa đồng thời và ngân sách nguyên tử bằng Redis Lua

- **Vấn đề**: Chống race condition khi khách còn 1 lượt cuối nhưng gửi nhiều request đồng thời, đồng thời chặn fail-closed khi Redis mất kết nối (FR-019, FR-020, FR-021, BR-007).
- **Lựa chọn**:
  - Sử dụng `IConnectionMultiplexer` (đã có `StackExchange.Redis` trong `flex-agent-service`) thực thi một Lua script nguyên tử `ReserveGuestQuota` trước khi gọi AI:
    - Kiểm tra `budget:guest:{yyyyMMdd}` + `estimatedCostMicroUsd <= dailyBudgetMicroUsd`.
    - Kiểm tra `rate:ip:{ipHash}:{yyyyMMddHHmm} < ipPerMinuteLimit` (30).
    - Kiểm tra `rate:guest:{guestId}:{yyyyMMddHHmm} < guestPerMinuteLimit` (5).
    - Kiểm tra `quota:guest:{guestId}:{yyyyMMdd} < guestDailyLimit` (10).
    - Đặt khóa đồng thời `chat:lock:{guestId}` với `NX EX 120` (1 request đồng thời).
    - Nếu mọi điều kiện đạt: tăng bộ đếm lượt ngày, lượt phút và cộng trước `estimatedCostMicroUsd`.
  - Khi hoàn tất/dừng/gián đoạn/thất bại: chạy Lua script `SettleGuestQuota` để điều chỉnh chênh lệch giữa `estimatedCostMicroUsd` và `actualCostMicroUsd`, đồng thời xóa `chat:lock:{guestId}` nếu giá trị khớp `requestId`. Nếu thất bại trước khi gọi AI, hoàn lại lượt đã giữ.
  - Khi Redis lỗi kết nối: bắt lỗi rõ ràng, log ở mức Warning/Error theo dotted event key và trả `503 Service Unavailable` (fail-closed theo BR-007).
- **Lý do**: Xử lý nguyên tử trong 1 round-trip Redis, loại bỏ hoàn toàn cửa sổ race condition; đơn vị micro-USD (số nguyên `long`) tránh sai số dấu phẩy động trong Lua.
- **Phương án đã loại**:
  - Đọc-kiểm tra-cộng rời rạc bằng nhiều lệnh Redis: bị vượt hạn mức khi gửi đồng thời.
  - Chỉ đếm trên PostgreSQL: tạo tải ghi/khóa cao cho rate limit theo phút và lock đồng thời.
- **Nguồn**: `core/architecture/chat/anonymous-session-chat.md` §9, §12.

---

## DEC-005 — Streaming SSE qua HTTP POST + Fetch API, Stop Generation và xử lý ngắt kết nối

- **Vấn đề**: Hiển thị phản hồi AI dần từng phần, cho phép bấm Stop Generation và xử lý an toàn khi khách reload trang giữa lúc AI đang trả lời (FR-003, FR-005, FR-010).
- **Lựa chọn**:
  - Endpoint `POST /api/chat/stream` trả `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-store`, `X-Accel-Buffering: no`.
  - Lưu `User Message` và tạo `Assistant Message` trạng thái `streaming` trong DB trước, đóng transaction rồi mới gọi `IChatClient.GetStreamingResponseAsync(...)` (không giữ DB connection/transaction trong suốt quá trình streaming).
  - Buffer nội dung trong bộ nhớ, gửi `event: delta` qua SSE, checkpoint nội dung vào PostgreSQL định kỳ mỗi 4 giây cho phản hồi dài.
  - Liên kết `CancellationTokenSource` từ: (1) timeout 90 giây, (2) `HttpContext.RequestAborted` (ngắt kết nối/reload), và (3) tín hiệu dừng chủ động từ `POST /api/chat/requests/{id}/stop` (hủy ngay cục bộ qua `InProcessGenerationRegistry` kết hợp cờ Redis `chat:cancel:{requestId}` để sẵn sàng cho nhiều pod).
  - Khi kết thúc: cập nhật trạng thái cuối (`completed`, `cancelled`, `interrupted`, `failed`) và lưu `chat_ai_usage` bằng `CancellationToken.None` để bảo đảm dữ liệu không bị bỏ dở khi client đã đóng kết nối.
  - Gửi SSE comment heartbeat `: ping\n\n` mỗi 15 giây nếu AI chưa trả delta mới để tránh proxy ngắt kết nối nhàn rỗi.
- **Lý do**: Đơn giản, phù hợp Giai đoạn 1 (Phương án A trong mục 14.1), không cần hạ tầng AI Worker/Redis Streams ngay từ MVP, vẫn bảo đảm không mất phần nội dung đã nhận.
- **Phương án đã loại**:
  - Tách AI Worker + Redis Streams: dành cho Giai đoạn 3 theo mục 22.
  - WebSocket/SignalR cho guest chat: tăng độ phức tạp quản lý kết nối ẩn danh và không cần giao tiếp hai chiều liên tục.
- **Nguồn**: `core/architecture/chat/anonymous-session-chat.md` §11, §14.1, §17.3.

---

## DEC-006 — Quản lý Context bằng Sliding Window theo token phía Backend

- **Vấn đề**: Giúp AI nhớ ngữ cảnh nhiều lượt trong giới hạn 8.000 token mà không lỗi khi hội thoại kéo dài (FR-004, FR-007).
- **Lựa chọn**:
  - Tạo `IGuestTokenCounter` (triển khai mặc định ước lượng an toàn theo ký tự/từ có biên an toàn cho tiếng Việt & tiếng Anh, tách interface để dễ gắn tokenizer chuẩn của từng provider sau này).
  - Tạo `GuestContextBuilder`: phân bổ ngân sách 8.000 token (System Prompt tối đa 500, lịch sử gần nhất tối đa 4.500, câu hỏi hiện tại tối đa 2.000, dự phòng output 1.000). Chỉ lấy các tin nhắn trạng thái `completed` (và phần nội dung không rỗng của `cancelled`/`interrupted` nếu cần), duyệt ngược từ mới nhất về cũ nhất cho đến khi chạm ngân sách lịch sử.
  - Kiểm tra đầu vào ≤ 2.000 token trước khi giữ quota; truyền `MaxOutputTokens = 1000` vào `ChatOptions` của `IChatClient`.
- **Lý do**: Đủ cho MVP Giai đoạn 1 mà không cần thêm tác vụ tóm tắt nền hay Vector DB.
- **Phương án đã loại**:
  - Gửi toàn bộ lịch sử: nhanh chóng vượt context window và đội chi phí token.
  - Tóm tắt tự động nền hoặc RAG: thuộc Giai đoạn 2–3.
- **Nguồn**: `core/architecture/chat/anonymous-session-chat.md` §6.

---

## DEC-007 — Dọn dẹp dữ liệu hết hạn bằng Hosted Service định kỳ có khóa phân tán

- **Vấn đề**: Đảm bảo dữ liệu phiên/hội thoại quá 24 giờ bị chặn truy cập ngay và được xóa định kỳ mỗi 10 phút khỏi PostgreSQL (FR-015, FR-016, NFR-004).
- **Lựa chọn**:
  - Tầng truy cập: mọi truy vấn đọc/sửa/xóa/chat đều kèm điều kiện `expires_at > NOW()` (chặn ngay tức thì, không chờ job chạy).
  - Tầng lưu trữ: triển khai `GuestDataCleanupWorker` (`BackgroundService` trong `flex-agent-service`, bật/tắt qua cấu hình `GuestCleanupOptions`) chạy mỗi 10 phút, lấy khóa phân tán Redis `chat:cleanup:lock` (TTL 9 phút) rồi xóa theo batch 1.000 bản ghi bằng SQL `DELETE FROM chat_conversations WHERE id IN (SELECT id FROM chat_conversations WHERE guest_id IS NOT NULL AND expires_at <= NOW() ORDER BY expires_at LIMIT 1000 FOR UPDATE SKIP LOCKED)` (cascade sang `chat_messages`, `chat_ai_requests`, `chat_ai_usage`), sau đó xóa các bản ghi `guests` hết hạn không còn hội thoại.
- **Lý do**: Không cần đóng gói thêm container/image Worker riêng ở Giai đoạn 1 trên k3s 1 replica, vẫn an toàn khi chạy nhiều replica nhờ `chat:cleanup:lock` + `FOR UPDATE SKIP LOCKED`. Có thể dễ dàng chuyển sang Kubernetes CronJob khi lưu lượng tăng.
- **Phương án đã loại**:
  - Tạo project/image `AIChat.Worker` riêng ngay ở Giai đoạn 1: tăng chi phí bảo trì CI/CD và RAM trên server dev đang hạn chế tài nguyên (`replicas: 1`, `memory: 320Mi`).
- **Nguồn**: `core/architecture/chat/anonymous-session-chat.md` §16; `flex-k8s/manifests/flex-agent-service/deployment.yaml`.

---

## DEC-008 — Mở route ẩn danh trên `flex-api-gateway` và cấu hình SSE trên `flex-k8s` Nginx

- **Vấn đề**: Cho phép trình duyệt gọi các API Chat AI ẩn danh mà không cần JWT, truyền được HttpOnly Cookie và streaming SSE không bị buffer.
- **Lựa chọn**:
  - `flex-api-gateway/src/Flex.ApiGateway/yarp.json`: thêm các route với `"AuthorizationPolicy": "anonymous"` trỏ về cluster `agent-service` (đã có `RequestTimeout: 00:02:00`):
    - `/api/session`
    - `/api/guest/session`
    - `/api/conversations/{**catch-all}` và `/api/conversations`
    - `/api/chat/{**catch-all}`
    - `/api/quota`
  - `flex-k8s/manifests/nginx/configmap.yaml`: thêm `location = /api/chat/stream` phía trước `location /api/` với `proxy_buffering off;`, `proxy_cache off;`, `proxy_read_timeout 120s;`, giữ nguyên `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`.
  - Ghi nhận phụ thuộc hạ tầng k3s: hiện tại `flex-k8s/manifests/flex-agent-service/configmap.yaml` trỏ Redis và Ollama về `127.0.0.1`. Cần cấu hình endpoint Redis + AI Provider thật (hoặc triển khai Redis trong k3s) làm hạng mục `[OPS]` trước khi kiểm chứng E2E trên môi trường dev k3s; local dev chạy đầy đủ qua `flex-environment`.
- **Lý do**: Phù hợp topology hiện hữu (`nginx` → `flex-api-gateway` → `flex-agent-service`); tránh ảnh hưởng các route có auth hiện tại (`/api/auth/*`, `/api/v1/agents/*`, `/api/v1/ai/*`).
- **Nguồn**: `flex-api-gateway/src/Flex.ApiGateway/yarp.json`, `flex-k8s/manifests/nginx/configmap.yaml`, `flex-k8s/manifests/flex-agent-service/configmap.yaml`.

---

## DEC-009 — Nâng cấp trực tiếp `/public/chat` trong `flex-microfrontend`

- **Vấn đề**: Đặt giao diện Chat AI ẩn danh ở đâu trong `flex-microfrontend` để không bị chặn bởi `AuthGuard` và tái sử dụng layout có sẵn?
- **Lựa chọn**:
  - Nâng cấp trực tiếp standalone component hiện có `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.{ts,html,scss}` (đang gắn ở route `/public/chat` qua `src/app/public/public.routes.ts`, hoàn toàn không qua `AuthGuard` hay `AppInitializerService`).
  - Loại bỏ phụ thuộc vào `public-chat-demo.data.ts` cho luồng thật; thêm `GuestChatApiService` (gọi REST bằng `HttpClient` kèm `withCredentials: true` và `Header.SkipToastError` cho các lỗi có UX inline riêng; gọi SSE bằng `fetch(..., { credentials: 'include', signal })` đọc `ReadableStream`).
  - Dùng cơ chế render văn bản/Markdown an toàn (escape HTML / Angular `DomSanitizer`) để đáp ứng SEC-003, tuyệt đối không gắn `[innerHTML]` thô từ phản hồi AI.
- **Lý do**: Tuân thủ nguyên tắc "Locate, don't invent" của `flex-codebase-architect` — màn hình `/public/chat` đã được thiết kế sẵn đúng mục đích này.
- **Phương án đã loại**: Tạo route/module mới dưới `pages/chat`: nằm sau `AuthGuard` và layout admin Skote, sai mục đích truy cập ẩn danh.
- **Nguồn**: `flex-microfrontend/src/app/app-routing.module.ts`, `flex-microfrontend/src/app/public/public.routes.ts`, `flex-microfrontend/src/app/features/public-chat/public-chat-page.component.ts`.
