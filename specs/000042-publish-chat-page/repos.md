# Phạm vi repo

| Nhóm | Repo | Lý do |
|---|---|---|
| Edit | `flex-microfrontend` | Chứa mã và tài nguyên của trang web demo. |
| Skip | `flex-auth-service`, `flex-api-gateway`, `flex-agent-service`, `flex-exchange-service` | Demo dùng dữ liệu mẫu trong trình duyệt, không cần API hay đăng nhập. |
| Skip | `flex-database`, `flex-database-state` | Demo không lưu hội thoại lâu dài. |
| Skip | `flex-environment`, `flex-k8s`, `flex-jenkins` | Kiểm chứng bản demo tại máy phát triển. Triển khai hạ tầng nằm ngoài phạm vi hiện tại. |

`flex-workstation` lưu artifact Speckit của feature `000042`. Dòng `Edit` là phạm vi mã ở bước triển khai.
