# Phạm vi repo

| Nhóm | Repo | Lý do |
|---|---|---|
| Edit | `flex-agent-service` | Thực thể, use case, API Agent và bộ test gọn |
| Edit | `flex-microfrontend` | Danh sách, trang chi tiết, thao tác trạng thái |
| Edit | `flex-database` | Release mới của `flex_core` chứa các bảng mà agent service dùng |
| Read | `flex-api-gateway` | Đã xác minh route `/api/v1/agents/{**catch-all}` có sẵn; không cần sửa |
| Read | `flex-k8s` | Đối chiếu cách cấp role trên `flex_core`; agent service chưa có manifest triển khai |
| Read | `flex-environment` | Đối chiếu giới hạn body của Nginx (50 MB) |
| Read | `flex-jenkins`, `flex-database-state` | Đối chiếu pipeline và mốc triển khai của `flex_core` |
| Skip | `flex-auth-service`, `flex-exchange-service` | Không liên quan danh mục Agent |

Ngoài repo con, feature cập nhật `flex.postman_collection.json` và `core/architecture/system-map.md` của workstation.
