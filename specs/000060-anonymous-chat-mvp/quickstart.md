# Quickstart & Kịch bản kiểm chứng E2E: MVP Chat AI ẩn danh (Giai đoạn 1)

**Feature**: `specs/000060-anonymous-chat-mvp`  
**Tài liệu liên quan**: [spec.md](./spec.md), [data-model.md](./data-model.md), [contracts/guest-chat-api.md](./contracts/guest-chat-api.md)

---

## 1. Điều kiện tiên quyết (Local Dev)

1. Hạ tầng local từ `flex-environment` đang chạy: PostgreSQL (`flex_core`), Redis (`redisdb`) và AI Provider (`ollama` với model mặc định đã kéo sẵn).
2. Migration release `1.0.0.3` trong `flex-database/databases/flex_core/` đã được kiểm tra và áp lên `flex_core` local:
   ```bash
   # Kiểm tra cấu trúc và lint migration trong flex-database
   node flex-database/scripts/validate-structure.js
   node flex-database/scripts/lint-migration.js
   ```
3. Các dịch vụ đang chạy:
   - `flex-agent-service` (trỏ tới PostgreSQL `flex_core`, Redis và Ollama local)
   - `flex-api-gateway` (route ẩn danh `/api/session`, `/api/guest/session`, `/api/conversations*`, `/api/chat/*`, `/api/quota`)
   - `flex-microfrontend` (truy cập `http://localhost:4200/public/chat`)

---

## 2. Lệnh kiểm thử tự động theo repo

```bash
# 1. Backend .NET unit & integration tests (flex-agent-service)
dotnet test flex-agent-service/Flex.Agent.sln

# 2. Database migration validation (flex-database)
node flex-database/scripts/validate-structure.js
node flex-database/scripts/lint-migration.js

# 3. API Gateway build & tests (flex-api-gateway)
dotnet build flex-api-gateway/Flex.ApiGateway.sln

# 4. Frontend build & unit tests (flex-microfrontend)
npm --prefix flex-microfrontend run build
npm --prefix flex-microfrontend test -- --watch=false --browsers=ChromeHeadless
```

---

## 3. Kịch bản kiểm chứng đầu-cuối (map trực tiếp US-001..US-005)

### Kịch bản 1 — Chat nhiều lượt & Stop Generation (US-001, AC-001..AC-005)
1. Mở trình duyệt sạch (chưa đăng nhập) vào `/public/chat`.
   - **Kỳ vọng**: Thấy ô nhập câu hỏi và thông báo lưu tối đa 24 giờ; kiểm tra Network thấy `GET /api/session` trả `type: "anonymous"`, không có cookie phiên khách mới được tạo.
2. Gửi câu hỏi 1: *"Tôi đang dùng PostgreSQL 16."*
   - **Kỳ vọng**: Gọi `POST /api/guest/session` (nhận HttpOnly Cookie) rồi `POST /api/chat/stream`; câu trả lời hiển thị dần từng phần.
3. Gửi câu hỏi 2 nối tiếp: *"Làm sao kiểm tra các câu query chậm?"*
   - **Kỳ vọng**: AI trả lời có nhắc đúng ngữ cảnh PostgreSQL 16.
4. Gửi một câu hỏi yêu cầu viết dài rồi bấm **Dừng phản hồi** giữa chừng.
   - **Kỳ vọng**: Gọi `POST /api/chat/requests/{id}/stop`, phản hồi ngừng sinh tiếp, giữ lại phần nội dung đã hiển thị kèm nhãn đã dừng, có thể gửi tiếp câu hỏi mới.
5. Tạo liên tiếp cuộc hội thoại mới đến hội thoại thứ 5, sau đó thử tạo hội thoại thứ 6.
   - **Kỳ vọng**: Hội thoại thứ 6 bị chặn (`GUEST_CONVERSATION_LIMIT_REACHED`) và hiển thị hướng dẫn xóa bớt hội thoại cũ.

### Kịch bản 2 — Khôi phục hội thoại khi tải lại trang (US-002, AC-006..AC-008)
1. Sau Kịch bản 1, nhấn **F5 (tải lại trang)**.
   - **Kỳ vọng**: Danh sách hội thoại và toàn bộ lịch sử tin nhắn hiện lại nguyên vẹn; gửi tiếp câu hỏi thứ 3 vẫn nhớ ngữ cảnh.
2. Mở thêm tab thứ 2 vào `/public/chat`, sau đó đóng toàn bộ trình duyệt rồi mở lại.
   - **Kỳ vọng**: Vẫn giữ đúng phiên khách và lịch sử hội thoại.
3. Gửi một câu hỏi dài và nhấn **F5** ngay lúc AI đang hiển thị dần từng phần.
   - **Kỳ vọng**: Sau khi trang tải xong, câu hỏi và phần trả lời đã nhận trước lúc ngắt vẫn hiển thị kèm dấu hiệu bị gián đoạn; gửi câu hỏi tiếp theo hoạt động bình thường (không bị kẹt khóa đồng thời).

### Kịch bản 3 — Quyền truy cập hội thoại giữa các phiên (US-003, AC-009..AC-011)
1. Sao chép `conversationId` từ phiên khách A.
2. Mở cửa sổ ẩn danh (phiên khách B) hoặc dùng `curl` không có cookie của A, gọi `GET /api/conversations/{id}/messages`, `PATCH`, `DELETE` và `POST /api/chat/stream` với `conversationId` của A.
   - **Kỳ vọng**: Tất cả trả `401` (nếu chưa có phiên) hoặc `404 CONVERSATION_NOT_FOUND` (nếu là phiên B); không trả bất kỳ tin nhắn nào của A.
3. Quay lại phiên A, đổi tên hội thoại rồi tải lại trang → tên mới được giữ nguyên. Xóa hội thoại rồi tải lại trang → không còn trong danh sách và gọi lại ID cũ trả `404`.
4. Xóa Cookie trình duyệt của A rồi tải lại `/public/chat` → quay về trạng thái khách mới, không truy cập lại được hội thoại cũ.

### Kịch bản 4 — Hết hạn phiên 24 giờ & Dọn dẹp dữ liệu (US-004, AC-012..AC-014)
1. Trong môi trường test (cấu hình TTL phiên ngắn ví dụ 2 phút hoặc cập nhật `expires_at` quá khứ trong DB + xóa key Redis tương ứng):
   - Tải lại trang hoặc gửi tin nhắn vào hội thoại cũ → trả `401 GUEST_SESSION_EXPIRED` / `sessionExpired: true`, giao diện báo phiên đã hết hạn.
   - Gửi câu hỏi mới → khởi tạo phiên khách mới độc lập, không hiện lịch sử phiên cũ.
2. Chạy chu kỳ `GuestDataCleanupWorker` → kiểm tra DB `flex_core` xác nhận bản ghi hết hạn trong `chat_conversations`, `chat_messages`, `chat_ai_requests`, `chat_ai_usage`, `guests` đã được xóa sạch trong khi phiên còn hạn vẫn nguyên vẹn.

### Kịch bản 5 — Hết lượt, gửi đồng thời, vượt tốc độ và hết ngân sách (US-005, AC-015..AC-019)
1. Gửi đến lượt thứ 8/10 → giao diện hiển thị cảnh báo nhẹ còn 2 lượt miễn phí trong ngày.
2. Khi còn 1 lượt cuối (9/10), bắn đồng thời 2 request `POST /api/chat/stream` (2 `Idempotency-Key` khác nhau) bằng 2 tab hoặc script song song:
   - **Kỳ vọng**: Đúng 1 request được xử lý (remaining = 0), request còn lại trả `409` hoặc `429`, không vượt 10 lượt.
3. Ở trạng thái 10/10 lượt, gửi câu hỏi mới → trả `429 GUEST_DAILY_QUOTA_EXCEEDED`, giao diện báo hết lượt nhưng **giữ nguyên toàn bộ hội thoại để đọc và sao chép**.
4. Trên phiên mới, gửi nội dung rỗng hoặc > 2.000 token → trả `400`, kiểm tra `GET /api/quota` thấy số lượt đã dùng không tăng.
5. Hạ cấu hình trần ngân sách khách ngày xuống mức đã dùng hết → gửi câu hỏi mới trả `503 GUEST_DAILY_BUDGET_EXCEEDED`, hội thoại đang mở vẫn đọc và sao chép được.
