# Mô hình dữ liệu: Triển khai bộ dịch vụ nền tảng cơ bản (000046)

Feature này không tạo bảng mới. Database đích là `aspnetidentity` (PostgreSQL trong k3s, xem `plan.md` mục Dữ liệu & Migration); schema do chuỗi Liquibase của `flex-database` sở hữu.

## Thực thể nghiệp vụ và nơi lưu

| Thực thể (spec §9) | Lưu ở đâu | Thay đổi trong feature |
| --- | --- | --- |
| Người dùng | Bảng `users` (cùng `roles`, `user_roles`, `user_claims`) trong `aspnetidentity` | Xóa hai bản ghi seed `admin`, `admin2` bằng changeset mới; thêm đúng một admin đầu tiên khi bootstrap |
| Phiên làm việc | Không lưu: token JWT ký bằng khóa dùng chung, có thời hạn; gateway và auth tự kiểm tra | Không đổi |
| Dịch vụ | Không lưu: trạng thái quan sát qua `/health`, `/health/live`, `/health/ready` và `kubectl` | Không đổi |
| Tuyến chuyển tiếp | Cấu hình YARP (`yarp.json`) của gateway | Tách route đăng nhập công khai khỏi phần còn lại |

## Bản ghi liên quan đến audit (spec §11)

| Bản ghi | Nội dung | Ghi chú |
| --- | --- | --- |
| `login_history` | Tên đăng nhập, kết quả, thời điểm, nguồn truy cập | Đã có; không lưu mật khẩu |
| `outbox_messages` | Sự kiện đăng nhập chờ phát hành | Ở trạng thái chờ xử lý cho tới khi có broker (TQ-004) |

## Cấu hình khởi tạo admin (không phải bảng)

| Khóa cấu hình | Ý nghĩa | Nguồn |
| --- | --- | --- |
| `BootstrapAdmin:UserName` | Tên đăng nhập của admin đầu tiên | ConfigMap |
| `BootstrapAdmin:Email` | Email của admin đầu tiên | ConfigMap |
| `BootstrapAdmin:Password` | Mật khẩu ban đầu; vắng mặt thì bỏ qua việc bootstrap | Secret k8s (từ OpenBao) |

Quy tắc: chỉ tạo khi chưa có người dùng thuộc vai trò Admin; chạy lại không tạo trùng và không ghi đè mật khẩu; mật khẩu không được ghi log.

## Chuyển đổi trạng thái

Không có bảng trạng thái mới; luồng Chưa đăng nhập / Đã đăng nhập theo `spec.md` §8 được thể hiện bằng việc có hay không có token hợp lệ ở phía client và hạn của token.
