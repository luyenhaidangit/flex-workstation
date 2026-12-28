# Mô hình dữ liệu và cấu hình

Không thêm hay đổi bảng. Bảng Agent do `flex-database` quản lý (release `1.0.0.2`, đã có trên dev).

## Role `flex_agent_app` trên `flex_core`

| Đối tượng | Quyền |
|---|---|
| `agents`, `agent_avatars`, `agent_publish_locations`, `conversation`, `message`, `meta_account_connections`, `instagram_page_connections`, `facebook_page_connections` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| Mọi bảng khác trong `public`, gồm `users` và hai bảng lịch sử của Liquibase | Không có |
| Schema `public` | `USAGE`, không có `CREATE` |

Thuộc tính: `LOGIN`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOREPLICATION`, `NOBYPASSRLS`. Chạy lại SQL không lỗi; thiếu một bảng trong danh sách thì cả lượt thất bại và quyền cũ giữ nguyên.

## Tài khoản `release-check` trong Auth

| Thuộc tính | Giá trị |
|---|---|
| Tên đăng nhập | `release-check` |
| Vai trò | Không có |
| Mật khẩu | `auth-service/release_check_password` ở OpenBao |

Khi Auth khởi động:

| Trạng thái | Hành động |
|---|---|
| Không cấu hình mật khẩu | Bỏ qua |
| Chưa có tài khoản | Tạo, không gán vai trò |
| Có, mật khẩu khớp | Không làm gì |
| Có, mật khẩu khác | Cập nhật mật khẩu |

Lỗi ở bước này chỉ ghi log, Auth vẫn phục vụ đăng nhập.
