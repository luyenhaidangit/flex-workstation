# Hợp đồng API: MVP Chat AI ẩn danh (Giai đoạn 1)

**Feature**: `specs/000060-anonymous-chat-mvp`  
**Base URL qua Gateway**: `/api` (route công khai `AuthorizationPolicy: anonymous` trên `flex-api-gateway`, chuyển tiếp tới `flex-agent-service`)  
**Xác thực phiên**: HttpOnly Cookie `__Host-guest_session` (HTTPS) hoặc `guest_session` (local HTTP dev khi tắt `UseHostPrefixCookie`).  
**Bảo vệ CSRF**: Các request `POST`, `PATCH`, `DELETE` PHẢI có header `Origin` (hoặc `Referer`) khớp allowlist frontend.  
**Chống lưu đệm dùng chung (`SEC-004`)**: Mọi endpoint `GET` (`/api/session`, `/api/conversations*`, `/api/quota`) PHẢI trả header `Cache-Control: no-store, private` và `Pragma: no-cache`.  
**Kill switch (`GuestChat:Enabled`)**: Khi `GuestChat:Enabled = false`, `GET /api/session` trả `"canChat": false` và mọi thao tác tạo phiên/gửi tin nhắn (`POST /api/guest/session`, `POST /api/chat/stream`) trả `503 Service Unavailable` (`GUEST_CHAT_DISABLED`).

---

## 1. Danh sách Endpoint

| Method | Path | Mục đích | Yêu cầu phiên khách |
|---|---|---|---|
| `GET` | `/api/session` | Kiểm tra trạng thái phiên hiện tại và hạn mức | Không (trả `anonymous` nếu chưa có/hết hạn) |
| `POST` | `/api/guest/session` | Khởi tạo phiên khách 24 giờ và cấp HttpOnly Cookie | Không (kiểm tra rate limit tạo phiên theo IP) |
| `DELETE` | `/api/guest/session` | Thu hồi phiên khách hiện tại và xóa Cookie | Có (idempotent nếu chưa có) |
| `GET` | `/api/conversations` | Lấy danh sách hội thoại còn hạn của phiên hiện tại | Có |
| `POST` | `/api/conversations` | Tạo cuộc hội thoại mới (tối đa 5 hội thoại/phiên) | Có |
| `GET` | `/api/conversations/{id}` | Lấy thông tin chi tiết một hội thoại thuộc phiên | Có + Ownership + Chưa hết hạn |
| `GET` | `/api/conversations/{id}/messages` | Lấy toàn bộ tin nhắn theo thứ tự `sequenceNo` tăng dần | Có + Ownership + Chưa hết hạn |
| `PATCH` | `/api/conversations/{id}` | Đổi tên cuộc hội thoại | Có + Ownership + Chưa hết hạn |
| `DELETE` | `/api/conversations/{id}` | Xóa cuộc hội thoại | Có + Ownership + Chưa hết hạn |
| `POST` | `/api/chat/stream` | Gửi câu hỏi và nhận phản hồi AI qua SSE | Có (tự tạo hội thoại nếu `conversationId` null) |
| `POST` | `/api/chat/requests/{id}/stop` | Dừng phản hồi AI đang chạy thuộc phiên hiện tại | Có + Ownership |
| `GET` | `/api/quota` | Lấy thông tin hạn mức ngày và cảnh báo còn lại | Có |

> **Nguyên tắc bảo mật**: Trình duyệt KHÔNG truyền `guestId`, `userId`, `role`, `systemPrompt` hay tên model để quyết định quyền sử dụng.

---

## 2. Chi tiết Request & Response

### 2.1. `GET /api/session`

- **Response `200 OK` — Chưa có phiên hoặc phiên đã hết hạn**:
```json
{
  "type": "anonymous",
  "isAuthenticated": false,
  "canChat": true,
  "sessionExpired": false
}
```
*(Nếu trình duyệt gửi cookie cũ nhưng phiên đã quá 24 giờ hoặc bị thu hồi, trả `"sessionExpired": true` và kèm header xóa cookie để UI hiển thị thông báo phiên đã hết hạn theo AC-012. Quy tắc tính `canChat`: chỉ bằng `true` khi `GuestChat:Enabled = true`, ngân sách khách ngày chưa cạn, và — nếu đang ở trạng thái `guest` — `quota.remaining > 0`; ngược lại `canChat = false`.)*

- **Response `200 OK` — Phiên khách còn hiệu lực**:
```json
{
  "type": "guest",
  "isAuthenticated": false,
  "canChat": true,
  "sessionExpired": false,
  "expiresAt": "2026-12-30T14:00:00Z",
  "quota": {
    "dailyLimit": 10,
    "used": 3,
    "remaining": 7,
    "showLowQuotaWarning": false
  },
  "limits": {
    "maxConversations": 5,
    "maxInputTokens": 2000
  }
}
```

### 2.2. `POST /api/guest/session`

- **Response `201 Created`**:
  - Header: `Set-Cookie: __Host-guest_session=<token>; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`
  - Body: cùng cấu trúc trạng thái `guest` của `GET /api/session`.
- **Lỗi**:
  - `429 Too Many Requests` (`GUEST_SESSION_RATE_LIMITED`): vượt giới hạn 20 phiên mới/giờ theo IP.
  - `503 Service Unavailable` (`GUEST_CHAT_DISABLED` hoặc `QUOTA_SERVICE_UNAVAILABLE`): chế độ khách đang tắt hoặc Redis không khả dụng.

### 2.2a. `DELETE /api/guest/session`

- **Response `204 No Content`**: Thu hồi phiên khách trong Redis (nếu còn tồn tại), đánh dấu `guests.status = 'revoked'` trong PostgreSQL và trả header `Set-Cookie` hết hạn (`Max-Age=0`) để xóa cookie. Idempotent nếu trình duyệt chưa có phiên.

### 2.2b. `POST /api/conversations` & `GET /api/conversations/{id}`

- **`POST /api/conversations`**:
  - Request (tùy chọn): `{ "title": "Tiêu đề tùy chọn" }` (nếu bỏ trống dùng mặc định `"Cuộc trò chuyện mới"`).
  - Response `201 Created`: trả đối tượng hội thoại `{ id, title, createdAt, updatedAt, expiresAt }`.
  - Lỗi: `401` (`GUEST_SESSION_REQUIRED`/`GUEST_SESSION_EXPIRED`), `403` (`CSRF_ORIGIN_INVALID`), `409` (`GUEST_CONVERSATION_LIMIT_REACHED` khi đã đủ 5 hội thoại).
- **`GET /api/conversations/{id}`**:
  - Response `200 OK`: trả `{ id, title, createdAt, updatedAt, expiresAt }` kèm header `Cache-Control: no-store, private`.
  - Lỗi: `401` (không có/hết hạn phiên), `404` (`CONVERSATION_NOT_FOUND`).

### 2.3. `GET /api/conversations` & `GET /api/conversations/{id}/messages`

- **`GET /api/conversations` (`200 OK`)**:
```json
{
  "items": [
    {
      "id": "019fd52a-8ca1-712e-9a62-d4c280c324e1",
      "title": "Giải thích kiến trúc Kubernetes",
      "createdAt": "2026-12-29T14:01:00Z",
      "updatedAt": "2026-12-29T14:05:12Z",
      "expiresAt": "2026-12-30T14:00:00Z"
    }
  ],
  "maxConversations": 5
}
```
- **`GET /api/conversations/{id}/messages` (`200 OK`)**:
```json
{
  "conversationId": "019fd52a-8ca1-712e-9a62-d4c280c324e1",
  "items": [
    {
      "id": "019fd52a-9100-712e-9a62-d4c280c324e2",
      "requestId": "019fd52a-9000-712e-9a62-d4c280c324e3",
      "role": "user",
      "content": "Tôi đang dùng PostgreSQL 16.",
      "sequenceNo": 1,
      "status": "completed",
      "createdAt": "2026-12-29T14:01:00Z"
    },
    {
      "id": "019fd52a-9200-712e-9a62-d4c280c324e4",
      "requestId": "019fd52a-9000-712e-9a62-d4c280c324e3",
      "role": "assistant",
      "content": "Bạn cần hỗ trợ vấn đề gì với PostgreSQL 16?",
      "sequenceNo": 2,
      "status": "completed",
      "createdAt": "2026-12-29T14:01:02Z"
    }
  ]
}
```
- **Lỗi quyền truy cập / hết hạn**:
  - `401 Unauthorized` (`GUEST_SESSION_REQUIRED` hoặc `GUEST_SESSION_EXPIRED`): không có phiên hoặc phiên đã hết hạn 24 giờ.
  - `404 Not Found` (`CONVERSATION_NOT_FOUND`): hội thoại không tồn tại, đã bị xóa hoặc thuộc phiên khách khác (không tiết lộ sự tồn tại của hội thoại người khác — AC-009, AC-010).

### 2.4. `PATCH /api/conversations/{id}` & `DELETE /api/conversations/{id}`

- **`PATCH` Request**: `{ "title": "Tối ưu truy vấn PostgreSQL" }` (không rỗng, tối đa 255 ký tự).
- **`PATCH` Response**: `200 OK` trả đối tượng hội thoại sau khi cập nhật.
- **`DELETE` Response**: `204 No Content`.

### 2.5. `POST /api/chat/stream`

- **Request Headers**:
  - `Content-Type: application/json`
  - `Idempotency-Key: <uuid>` (bắt buộc — chống gửi trùng khi nhấn lặp)
- **Request Body**:
```json
{
  "conversationId": "019fd52a-8ca1-712e-9a62-d4c280c324e1",
  "content": "Làm sao kiểm tra các câu query chậm?"
}
```
*(Nếu `conversationId` là `null`, backend tự tạo cuộc hội thoại mới sau khi kiểm tra giới hạn tối đa 5 hội thoại và tự sinh `title` mặc định bằng cách chuẩn hóa khoảng trắng/xuống dòng của câu hỏi đầu và cắt tối đa 80 ký tự. Nếu `Idempotency-Key` trùng một request **đã hoàn tất** (`completed`/`cancelled`/`interrupted`) thuộc cùng phiên khách, backend KHÔNG gọi lại AI Provider mà phát lại trực tiếp luồng SSE gồm `started` + 1 `delta` chứa nội dung đã lưu + `completed`.)*

- **Response Streaming (`200 OK`, `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-store`, `X-Accel-Buffering: no`)**:
```text
event: started
data: {"conversationId":"019fd52a-...","requestId":"019fd52b-...","userMessageId":"019fd52b-...","assistantMessageId":"019fd52b-...","title":"Làm sao kiểm tra các câu query chậm?"}

event: delta
data: {"content":"Bạn có thể dùng "}

event: delta
data: {"content":"pg_stat_statements..."}

event: completed
data: {"requestId":"019fd52b-...","messageId":"019fd52b-...","status":"completed","remainingQuota":6,"showLowQuotaWarning":false}
```
*(Khi bị dừng bởi người dùng: `event: completed` với `"status": "cancelled"`. Khi lỗi AI giữa chừng: `event: error` với `{"code":"AI_SERVICE_UNAVAILABLE","message":"..."}`.)*

- **Response lỗi trước khi stream (JSON `ErrorResponseDto` chuẩn `flex-agent-service`)**:
  - `400 Bad Request`: `CHAT_CONTENT_EMPTY` (rỗng/khoảng trắng), `CHAT_INPUT_TOO_LONG` (> 2.000 token), `IDEMPOTENCY_KEY_REQUIRED`.
  - `401 Unauthorized`: `GUEST_SESSION_REQUIRED`, `GUEST_SESSION_EXPIRED`.
  - `403 Forbidden`: `CSRF_ORIGIN_INVALID`.
  - `404 Not Found`: `CONVERSATION_NOT_FOUND` (không thuộc phiên hoặc đã hết hạn).
  - `409 Conflict`: `GUEST_CONCURRENT_REQUEST_ACTIVE` (đang có 1 phản hồi AI chưa xong), `GUEST_CONVERSATION_LIMIT_REACHED` (đã đạt 5 hội thoại), `CHAT_REQUEST_IN_PROGRESS` (trùng `Idempotency-Key` đang chạy).
  - `429 Too Many Requests`: `GUEST_DAILY_QUOTA_EXCEEDED` (hết 10 lượt/ngày), `GUEST_RATE_LIMIT_EXCEEDED` (vượt 5 lượt/phút), `IP_RATE_LIMIT_EXCEEDED` (vượt 30 lượt/phút).
  - `503 Service Unavailable`: `GUEST_CHAT_DISABLED` (kill switch `GuestChat:Enabled=false`), `GUEST_DAILY_BUDGET_EXCEEDED` (hết ngân sách khách 100 USD/ngày), `QUOTA_SERVICE_UNAVAILABLE` (Redis không khả dụng — fail-closed), `AI_SERVICE_UNAVAILABLE`.

### 2.6. `POST /api/chat/requests/{id}/stop`

- **Response `200 OK`**:
```json
{
  "requestId": "019fd52b-...",
  "status": "cancelled"
}
```
- **Lỗi**: `401` (không có phiên), `404` (request không thuộc phiên hiện tại).

### 2.7. `GET /api/quota`

- **Response `200 OK`** (kèm `Cache-Control: no-store, private`):
```json
{
  "dailyLimit": 10,
  "used": 8,
  "remaining": 2,
  "showLowQuotaWarning": true,
  "budgetAvailable": true,
  "canChat": true
}
```
- **Lỗi**: `401` (`GUEST_SESSION_REQUIRED` / `GUEST_SESSION_EXPIRED`), `503` (`QUOTA_SERVICE_UNAVAILABLE`).
