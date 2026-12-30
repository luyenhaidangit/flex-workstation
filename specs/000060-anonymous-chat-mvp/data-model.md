# Mô hình dữ liệu: MVP Chat AI ẩn danh (Giai đoạn 1)

**Feature**: `specs/000060-anonymous-chat-mvp`  
**Database đích**: PostgreSQL `flex_core` (schema `public`, migration tại `flex-database/databases/flex_core/changelog/releases/1.0.0.3/`)  
**Cache & Trạng thái ngắn hạn**: Redis (`flex-agent-service`)

---

## 1. Sơ đồ quan hệ thực thể (PostgreSQL `flex_core`)

```mermaid
erDiagram
    GUESTS ||--o{ CHAT_CONVERSATIONS : owns
    CHAT_CONVERSATIONS ||--o{ CHAT_MESSAGES : contains
    CHAT_CONVERSATIONS ||--o{ CHAT_AI_REQUESTS : generates
    CHAT_AI_REQUESTS ||--o{ CHAT_MESSAGES : produces
    CHAT_AI_REQUESTS ||--o| CHAT_AI_USAGE : records
```

> Ghi chú tương thích: 5 bảng mới độc lập hoàn toàn với bảng `conversation` và `message` (số ít, đa tenant nội bộ) của release `1.0.0.2`.

---

## 2. Chi tiết bảng PostgreSQL (`flex_core`)

### 2.1. `guests`

Lưu hồ sơ phiên khách ẩn danh.

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | `PK` (`pk_guests`) | `GuestId` (sinh UUIDv7 ở ứng dụng) |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'active'`, `ck_guests_status` (`active`, `revoked`, `expired`, `claimed`) | Trạng thái vòng đời phiên khách |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Thời điểm tạo phiên |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | Thời điểm hết hạn tuyệt đối (`created_at + 24h`) |
| `claimed_by_user_id` | `UUID` | `NULL` | Dự phòng cho Giai đoạn 2 (claim lịch sử khi đăng nhập) |

**Index**:
- `ix_guests_expires_at` trên `(expires_at)` với `WHERE status = 'active'`.

### 2.2. `chat_conversations`

Lưu cuộc hội thoại (sẵn sàng cho cả `guest_id` ở Giai đoạn 1 và `user_id` ở Giai đoạn 2).

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | `PK` (`pk_chat_conversations`) | `ConversationId` (UUIDv7) |
| `user_id` | `UUID` | `NULL` | Chủ sở hữu đã đăng nhập (Giai đoạn 2) |
| `guest_id` | `UUID` | `NULL`, `FK` → `guests(id)` `ON DELETE CASCADE` (`fk_chat_conversations_guest`) | Chủ sở hữu khách ẩn danh |
| `title` | `VARCHAR(255)` | `NULL` | Tiêu đề hội thoại (tự sinh từ câu hỏi đầu hoặc đổi tên) |
| `summary` | `TEXT` | `NULL` | Dự phòng tóm tắt ngữ cảnh dài |
| `last_sequence_no` | `BIGINT` | `NOT NULL DEFAULT 0` | Số thứ tự tin nhắn gần nhất để cấp phát tuần tự an toàn |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Thời điểm cập nhật gần nhất |
| `expires_at` | `TIMESTAMPTZ` | `NULL` | Thời điểm hết hạn (bằng `guests.expires_at` với hội thoại khách) |

**Ràng buộc**:
- `ck_chat_conversations_owner`: `(user_id IS NOT NULL AND guest_id IS NULL) OR (user_id IS NULL AND guest_id IS NOT NULL)` (BR-003).

**Index**:
- `ix_chat_conversations_guest_updated` trên `(guest_id, updated_at DESC)` `WHERE guest_id IS NOT NULL`.
- `ix_chat_conversations_user_updated` trên `(user_id, updated_at DESC)` `WHERE user_id IS NOT NULL`.
- `ix_chat_conversations_expires_at` trên `(expires_at)` `WHERE guest_id IS NOT NULL AND expires_at IS NOT NULL`.

### 2.3. `chat_ai_requests`

Theo dõi từng lượt yêu cầu gửi AI và đảm bảo idempotency chống gọi trùng (BR-006).

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | `PK` (`pk_chat_ai_requests`) | `RequestId` (UUIDv7) |
| `conversation_id` | `UUID` | `NOT NULL`, `FK` → `chat_conversations(id)` `ON DELETE CASCADE` (`fk_chat_ai_requests_conversation`) | Hội thoại chứa yêu cầu |
| `actor_type` | `VARCHAR(20)` | `NOT NULL`, `ck_chat_ai_requests_actor_type` (`guest`, `user`) | Loại định danh người gửi |
| `actor_id` | `UUID` | `NOT NULL` | `GuestId` hoặc `UserId` |
| `client_message_id` | `UUID` | `NOT NULL` | Khóa idempotency từ trình duyệt (`Idempotency-Key`) |
| `model` | `VARCHAR(100)` | `NOT NULL` | Tên model thực tế do backend chọn |
| `status` | `VARCHAR(20)` | `NOT NULL`, `ck_chat_ai_requests_status` (`pending`, `streaming`, `completed`, `cancelled`, `interrupted`, `failed`) | Trạng thái xử lý yêu cầu |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Thời điểm tiếp nhận |
| `completed_at` | `TIMESTAMPTZ` | `NULL` | Thời điểm kết thúc |

**Ràng buộc & Index**:
- `ux_chat_ai_requests_actor_client_message` (UNIQUE INDEX) trên `(actor_type, actor_id, client_message_id)`.
- `ix_chat_ai_requests_conversation_created` trên `(conversation_id, created_at DESC)`.

### 2.4. `chat_messages`

Lưu từng tin nhắn của khách và của trợ lý AI theo đúng thứ tự.

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | `PK` (`pk_chat_messages`) | `MessageId` (UUIDv7) |
| `conversation_id` | `UUID` | `NOT NULL`, `FK` → `chat_conversations(id)` `ON DELETE CASCADE` (`fk_chat_messages_conversation`) | Hội thoại chứa tin nhắn |
| `request_id` | `UUID` | `NOT NULL`, `FK` → `chat_ai_requests(id)` `ON DELETE CASCADE` (`fk_chat_messages_request`) | Yêu cầu AI sinh ra cặp tin nhắn |
| `role` | `VARCHAR(20)` | `NOT NULL`, `ck_chat_messages_role` (`user`, `assistant`) | Vai trò người gửi |
| `content` | `TEXT` | `NOT NULL DEFAULT ''` | Nội dung văn bản tin nhắn |
| `sequence_no` | `BIGINT` | `NOT NULL` | Thứ tự tin nhắn trong hội thoại |
| `token_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Số token ước tính/thực tế phục vụ Sliding Window |
| `status` | `VARCHAR(20)` | `NOT NULL`, `ck_chat_messages_status` (`pending`, `streaming`, `completed`, `cancelled`, `interrupted`, `failed`) | Trạng thái tin nhắn |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Thời điểm cập nhật (checkpoint / hoàn tất) |

**Ràng buộc & Index**:
- `ux_chat_messages_conversation_sequence` (UNIQUE INDEX) trên `(conversation_id, sequence_no)`.
- `ix_chat_messages_request_id` trên `(request_id)`.

### 2.5. `chat_ai_usage`

Ghi nhận mức tiêu thụ token, chi phí ước tính và độ trễ phục vụ đối soát (không lưu nội dung chat).

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | `UUID` | `PK` (`pk_chat_ai_usage`) | Khóa chính (UUIDv7) |
| `request_id` | `UUID` | `NULL`, `FK` → `chat_ai_requests(id)` `ON DELETE SET NULL` (`fk_chat_ai_usage_request`) | Liên kết yêu cầu AI; giữ lại bản ghi đối soát chi phí (không chứa nội dung chat) sau khi dọn dẹp hội thoại hết hạn 24h (`spec.md §11`) |
| `provider` | `VARCHAR(50)` | `NOT NULL` | Nhà cung cấp AI (vd: `ollama`) |
| `input_tokens` | `INTEGER` | `NOT NULL DEFAULT 0` | Tổng token đầu vào (gồm context) |
| `output_tokens` | `INTEGER` | `NOT NULL DEFAULT 0` | Tổng token đầu ra |
| `estimated_cost_usd` | `NUMERIC(12, 6)` | `NOT NULL DEFAULT 0` | Chi phí ước tính (USD) |
| `latency_ms` | `INTEGER` | `NOT NULL DEFAULT 0` | Tổng thời gian xử lý (ms) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Thời điểm ghi nhận |

**Index**:
- `ux_chat_ai_usage_request_id` (UNIQUE PARTIAL INDEX) trên `(request_id) WHERE request_id IS NOT NULL`.
- `ix_chat_ai_usage_created_at` trên `(created_at DESC)`.

---

## 3. Cấu trúc khóa Redis

| Redis Key | Kiểu | TTL | Mục đích & Quy tắc |
|---|---|---|---|
| `guest:session:{sha256Token}` | String (JSON) | `expiresAt - UtcNow` (tối đa 24h) | Lưu `{ guestId, createdAt, expiresAt, status }`; không trượt TTL khi chat |
| `quota:guest:{guestId}:{yyyyMMdd}` | Integer | Đến cuối ngày UTC + 1h | Đếm số lượt chat ngày của phiên (giới hạn 10) |
| `rate:guest:{guestId}:{yyyyMMddHHmm}` | Integer | 120 giây | Đếm số lượt/phút của phiên (giới hạn 5) |
| `rate:ip:{ipHash}:{yyyyMMddHHmm}` | Integer | 120 giây | Đếm số lượt/phút theo IP băm (giới hạn 30) |
| `rate:ip:guest-create:{ipHash}:{yyyyMMddHH}` | Integer | 3.700 giây | Đếm số phiên khách tạo mới/giờ theo IP (giới hạn 20) |
| `chat:lock:{guestId}` | String (`requestId`) | 120 giây | Khóa tối đa 1 request AI đồng thời mỗi phiên; giải phóng ngay khi kết thúc |
| `chat:cancel:{requestId}` | String (`"1"`) | 120 giây | Tín hiệu dừng Stop Generation liên pod |
| `budget:guest:{yyyyMMdd}` | Integer (micro-USD) | Đến cuối ngày UTC + 1h | Tổng chi phí khách toàn hệ thống theo ngày (mặc định 100.000.000 micro-USD = 100 USD) |
| `chat:cleanup:lock` | String (`instanceId`) | 540 giây | Khóa phân tán chống chạy trùng `GuestDataCleanupWorker` giữa nhiều pod |

---

## 4. Quy tắc kiểm tra hợp lệ & Chuyển trạng thái

1. **Quyền sở hữu & Hết hạn**: Mọi truy vấn vào `chat_conversations` đều bắt buộc lọc `guest_id = @CurrentGuestId AND user_id IS NULL AND expires_at > NOW()`.
2. **Giới hạn 5 hội thoại**: Trước khi tạo hội thoại mới, đếm `COUNT(*)` trên `chat_conversations WHERE guest_id = @CurrentGuestId AND expires_at > NOW()`. Nếu `>= 5`, từ chối với mã `GUEST_CONVERSATION_LIMIT_REACHED`.
3. **Chuyển trạng thái `chat_messages` / `chat_ai_requests`**:
   - `pending` → `streaming` → `completed` | `cancelled` | `interrupted` | `failed`
   - `pending` → `failed` (khi AI provider lỗi ngay từ đầu)
4. **Dọn dẹp định kỳ**: Xóa theo batch 1.000 dòng với `FOR UPDATE SKIP LOCKED` trên `chat_conversations` (`guest_id IS NOT NULL AND expires_at <= NOW()`), cascade xóa `chat_messages` và `chat_ai_requests` đồng thời giữ lại `chat_ai_usage` (`request_id` chuyển thành `NULL` để đối soát chi phí dài hạn), sau đó xóa `guests` (`expires_at <= NOW()`) không còn bản ghi con.
