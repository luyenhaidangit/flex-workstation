# Data model: Hoàn thiện quản lý AI Agent

Database đích: `flex_core`, release `1.0.0.2` trong repo `flex-database`.

## agents

| Cột | Kiểu | Bắt buộc | Ghi chú |
|---|---|---|---|
| `id` | UUID | Có | Khóa chính `pk_agents` |
| `name` | VARCHAR(100) | Có | Duy nhất, `ux_agents_name` |
| `description` | VARCHAR(500) | Không | Vai trò trên giao diện; giữ tên cũ để không đổi contract |
| `category` | VARCHAR(50) | Không | `internal`, `finance_accounting`, `marketing`; `NULL` là "Chưa phân nhóm" |
| `instructions` | TEXT | Không | HTML, tối đa 10.000 ký tự; `NULL` chỉ có ở dữ liệu cũ |
| `status` | VARCHAR(20) | Có | `inactive`, `active`, `suspended`; mặc định `inactive` |
| `avatar_updated_at` | TIMESTAMPTZ | Không | `NULL` là dùng ảnh mặc định |
| `created_at`, `updated_at` | TIMESTAMPTZ | Có | |

Ràng buộc: `ck_agents_status`, `ck_agents_category`, `ck_agents_instructions_length`. `category` và `instructions` cho phép `NULL` để nhận dữ liệu cũ (BR-003); API bắt buộc khi tạo và sửa.

## agent_avatars

| Cột | Kiểu | Bắt buộc | Ghi chú |
|---|---|---|---|
| `agent_id` | UUID | Có | Khóa chính, khóa ngoại tới `agents`, xóa theo Agent |
| `content_type` | VARCHAR(20) | Có | `image/png`, `image/jpeg`, `image/webp` |
| `content` | BYTEA | Có | `ck_agent_avatars_content_size`: tối đa 2.097.152 byte |

## Bảng giữ nguyên định nghĩa

Chuyển từ `old_data/agentdb/migrations`, chỉ đổi tên index theo quy ước `ix_`, `ux_`:

| Bảng | Nguồn |
|---|---|
| `agent_publish_locations` | V1.2 |
| `conversation`, `message` | V1.3 (giữ tên số ít vì EF đang ánh xạ như vậy) |
| `meta_account_connections`, `instagram_page_connections` | V1.5 |
| `facebook_page_connections` | V1.4 |

Unique index của trang Facebook tên `ux_facebook_page_connections_facebook_page_id`. `UnitOfWork` phải dùng đúng tên này và `ux_agents_name`.

## Quy tắc kiểm tra

| Trường | Quy tắc |
|---|---|
| Tên | Bỏ khoảng trắng hai đầu, 1–100 ký tự, không trùng |
| Vai trò | Tối đa 500 ký tự |
| Nhóm | Một trong ba mã |
| Chỉ dẫn | Có nội dung sau khi bỏ thẻ HTML, tối đa 10.000 ký tự |
| Ảnh | Tối đa 2 MB sau giải mã; định dạng xác định từ byte đầu file, không tin loại client khai báo |

## Chuyển trạng thái

| Từ | Thao tác | Đến | Điều kiện |
|---|---|---|---|
| — | Tạo | `inactive` | Dữ liệu hợp lệ |
| `inactive` | Phát hành | `active` | Đủ nhóm và chỉ dẫn |
| `active` | Ngừng hoạt động | `suspended` | — |
| `suspended` | Kích hoạt lại | `active` | Đủ nhóm và chỉ dẫn |
| `inactive` | Xóa | — | — |

Mọi tổ hợp khác bị từ chối và Agent không đổi.

## Dữ liệu cũ

Không có bước chuyển tự động. Nếu cần, người vận hành sao chép dữ liệu bảy bảng từ `agentdb` bằng `INSERT` có liệt kê cột, sau khi release `1.0.0.2` đã áp dụng và trước khi mở service. Agent cũ sẽ có `category` và `instructions` là `NULL`.
