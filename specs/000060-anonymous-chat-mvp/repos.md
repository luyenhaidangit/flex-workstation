# Phạm vi repo: 000060-anonymous-chat-mvp

| Repo | Phân loại | Lý do |
| --- | --- | --- |
| `flex-agent-service` | Edit | Backend .NET 9 triển khai Guest Session (HttpOnly Cookie + Redis), Conversation/Message (PostgreSQL `flex_core`), Context Builder, SSE Streaming, Stop Generation, Rate Limit/Quota/Budget (Redis Lua), Cleanup Job và Metrics |
| `flex-database` | Edit | Migration Liquibase SQL-first trên `databases/flex_core/` tạo bảng lưu trữ phiên khách, hội thoại, tin nhắn, yêu cầu AI và usage |
| `flex-api-gateway` | Edit | Cấu hình route công khai (`AuthorizationPolicy: anonymous`) cho các endpoint Chat AI ẩn danh, chuyển tiếp cookie/Origin/Idempotency-Key và dùng `RequestTimeout: 00:02:00` của cluster `agent-service` (tắt `proxy_buffering` SSE thực hiện ở `flex-k8s/manifests/nginx/configmap.yaml`) |
| `flex-microfrontend` | Edit | Xây dựng màn hình Chat AI ẩn danh công khai (Angular): chat nhiều lượt, SSE streaming, nút dừng phản hồi, khôi phục hội thoại khi reload, quản lý tối đa 5 hội thoại, cảnh báo/chặn hết lượt và xử lý hết hạn phiên 24 giờ |
| `flex-k8s` | Edit | Cấp quyền DB cho role `flex_agent_app` trên bảng mới (`manifests/flex-agent-db/`), cấu hình Ingress/Gateway cho SSE và CronJob/Redis cấu hình cho môi trường k3s |
| `flex-environment` | Read | Xác minh cấu hình Redis, PostgreSQL và biến môi trường local/dev (`docker-compose*.yml`) |
| `flex-auth-service` | Read | Kiểm tra quy ước cookie/CORS/session hiện hữu để tránh xung đột với phiên đăng nhập |
| `flex-exchange-service` | Skip | Lõi khớp lệnh chứng khoán, không liên quan Chat AI |
| `flex-jenkins` | Skip | Tái sử dụng pipeline CI/CD hiện có, không đổi cấu trúc pipeline |
| `flex-database-state` | Skip | Kho trạng thái tự động của pipeline CI/CD database |

## Giả định

- Backend MVP Chat AI ẩn danh được đặt trong `flex-agent-service` (Modular Monolith .NET 9 đã triển khai trên k3s dev) thay vì dựng thêm microservice mới ở Giai đoạn 1.
- Database đích là PostgreSQL `flex_core` với migration quản lý tập trung tại `flex-database/databases/flex_core/` theo `core/architecture/system-map.md`.
