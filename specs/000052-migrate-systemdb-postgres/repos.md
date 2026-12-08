# Phạm vi repo

| Phạm vi | Repo | Mục đích |
|---|---|---|
| Edit | flex-database | Tạo Liquibase migration và seed cần thiết cho database `flex_identity`. |
| Edit | flex-k8s | Bổ sung provisioning idempotent database/role `flex_identity` vào PostgreSQL bootstrap và tài liệu vận hành. |
| Edit | flex-environment | Khai báo key credential của `flex_identity` trong danh sách secret OpenBao hiện có. |
| Read | flex-auth-service | Đối chiếu schema, luồng login và cơ chế bootstrap admin; không đổi code service trong feature này. |
| Skip | flex-api-gateway, flex-microfrontend, flex-agent-service, flex-exchange-service | Không thay API, UI hoặc các service khác. |
