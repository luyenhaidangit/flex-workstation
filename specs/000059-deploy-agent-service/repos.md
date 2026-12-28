# Phạm vi repo

| Nhóm | Repo | Lý do |
|---|---|---|
| Edit | `flex-agent-service` | Đóng gói image, workflow phát hành, endpoint sức khỏe và phiên bản, bắt buộc đăng nhập mặc định, bỏ giá trị nhạy cảm khỏi cấu hình |
| Edit | `flex-k8s` | Manifest dịch vụ và quyền database, kiểm tra nội dung image, thêm ứng dụng thứ tư vào luồng phát hành, giới hạn dung lượng ở Nginx |
| Edit | `flex-api-gateway` | Đổi địa chỉ đích của cluster `agent-service` |
| Edit | `flex-auth-service` | Tài khoản kiểm tra sau triển khai, để bước xác nhận dùng phiên đăng nhập thật |
| Edit | `flex-environment` | Khai báo khóa OpenBao và quyền đọc của External Secrets |
| Read | `flex-microfrontend` | Không sửa mã; chỉ push ba commit đã có của `000058` ở bước cuối |
| Read | `flex-database` | Danh sách bảng Agent của release `1.0.0.2`; không thêm migration |
| Skip | `flex-jenkins`, `flex-database-state`, `flex-exchange-service` | Không liên quan; dịch vụ Agent phát hành qua GitHub Actions và Argo CD |

Ngoài repo con, feature cập nhật `flex.postman_collection.json`, `core/architecture/system-map.md` và `core/architecture/c4-containers.md` của workstation.
