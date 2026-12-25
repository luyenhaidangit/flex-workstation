# Phạm vi repo

| Phạm vi | Repo | Mục đích |
|---|---|---|
| Edit | flex-database | Chuẩn quy ước, kiểm tra quy ước và thao tác mất dữ liệu, lệnh tạo khung, kiểm thử PostgreSQL nhanh hơn, workflow kiểm tra PR. |
| Edit | flex-jenkins | Chọn đích theo môi trường, phê duyệt, sao lưu, thứ tự môi trường, mốc phát hành, bỏ job `flex-database-pr`, tài liệu vận hành. |
| Edit | flex-environment | Đổi tên biến đích TEST/STAGING thành UAT, bỏ biến không còn dùng trong Compose. |
| Edit | flex-database-state | Sửa README theo cấu trúc trạng thái mới (dữ liệu JSON do pipeline ghi). |
| Read | flex-k8s | Đối chiếu phiên bản PostgreSQL và cách cấp phát `flex_core`. |
| Skip | flex-auth-service, flex-api-gateway, flex-microfrontend, flex-agent-service, flex-exchange-service | Không đổi service hay UI. |

Workstation cũng được sửa (ngoài repo con): `docs/architecture/liquibase-sql-first.md`, `core/architecture/system-map.md`, `BACKLOG.md`, skill `flex-database-engineering` (cần người dùng xác nhận trước khi sửa).

- Giả định: `flex_core` là database duy nhất do luồng này quản lý; chưa có uat/prod thật.
