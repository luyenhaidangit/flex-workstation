# Nghiên cứu kỹ thuật: Database đăng nhập `flex_identity`

**Branch**: `000052-migrate-systemdb-postgres` | **Chế độ Spec**: Full

## Kết quả nghiên cứu

### R-001 — Tên database đích

- **Quyết định**: PostgreSQL database `flex_identity`.
- **Căn cứ**: Stakeholder xác nhận tên trong hội thoại. `postgres` là database mặc định của server, không phải database ứng dụng.
- **Lựa chọn khác**: Giữ tên `aspnetidentity` như cấu hình hiện tại. Không chọn vì database đích đã được stakeholder đổi tên; database cũ được giữ lại trong giai đoạn này.

### R-002 — Repo sở hữu migration

- **Quyết định**: `flex-database/databases/flex_identity/`.
- **Căn cứ**: `system-map.md` §4 mô tả `flex-database` là repo migration/schema dùng chung; §5 phân biệt datastore identity riêng của `flex-auth-service`. `specs/000009-auth-postgres-migration/plan.md` và `research.md` đặt Liquibase schema auth trong `flex-database`; đây là precedent trực tiếp. README repo hiện hành quy định `databases/<database>/changelog/`, YAML master và SQL changeset.
- **Lựa chọn khác**: EF Core migrations trong auth service hoặc sửa `old_data/aspnetidentity`. Loại vì phá vỡ precedent hoặc thay đổi archive.

### R-003 — Hợp đồng schema với auth service

- **Quyết định**: Dùng `IdentityDbContext`, entity và `IEntityTypeConfiguration` hiện tại để đối chiếu tên bảng/cột/kiểu cho các đối tượng đang tiêu thụ; bảng/cột lowercase `snake_case`, khóa `BIGINT`, Boolean native.
- **Căn cứ**: `User` dùng `EntityBase<long>`; login tra cứu `NormalizedUserName` và xác minh `PasswordHash` bằng `IPasswordHasher<User>`. EF configuration map bảng lowercase. `IdentityDbContext` khai báo users, roles, user_roles, role_claims, permissions, login_histories, inbox/outbox.
- **Lựa chọn khác**: Sao chép nguyên Oracle DDL/uppercase hoặc script SQL legacy không đối chiếu. Không chọn vì source releases có định nghĩa chồng lặp và DDL lỗi.
- **Giới hạn**: Auth service hiện vẫn được repository guidance mô tả đang dùng Oracle; schema readiness không có nghĩa service đã kết nối PostgreSQL.

### R-004 — Provision database/credential trên K8s

- **Quyết định**: Bổ sung `postgres flex_identity_db_password` vào `flex-environment/mounts/openbao/secrets.list`, `flex_identity flex_identity FLEX_IDENTITY_DB_PASSWORD` vào `flex-k8s/scripts/postgres-bootstrap.sh` và hướng dẫn cấu hình Secret/OpenBao trong README.
- **Căn cứ**: Script hiện quản lý danh sách DB/role `flex_exchange_hnx`, `aspnetidentity`, `agentdb`, kiểm tra đủ key secret trước khi ghi và chạy lại an toàn. README mô tả PostgreSQL 16 k3s, chưa triển khai lên cluster; `flex_identity` chưa có trong bootstrap. `flex-environment/mounts/openbao/secrets.list` khai báo các key secret hiện có theo từng nhóm.
- **Lựa chọn khác**: Tạo DB thủ công hoặc dùng role database cũ. Không chọn để giữ provisioning lặp lại và tách quyền database.
- **Precondition**: Key `FLEX_IDENTITY_DB_PASSWORD` cần có trong secret store và Kubernetes Secret trước khi chạy bootstrap; secret value không đưa vào repo. Không chạy bootstrap lên cluster thật trong plan.

### R-005 — Seed cần cho bootstrap login

- **Quyết định**: Seed role `Admin` và permission/reference data theo business key; không seed user admin hoặc password hash.
- **Căn cứ**: `BootstrapAdminService` chỉ tạo user đầu tiên khi có `BootstrapAdmin:Password` từ secret và role `Admin` đã tồn tại; password hash được service tạo bằng `IPasswordHasher<User>`. Legacy seeder có user demo và seeder permission dùng `TRUNCATE`, không phù hợp đưa nguyên trạng vào production chain.
- **Lựa chọn khác**: Copy tài khoản/hash `admin` hoặc chạy nguyên seeder legacy. Loại vì credential mặc định và nguy cơ reset dữ liệu.
- **Tính lặp lại**: Seed theo unique business key (`normalized_name`, `code`), không hardcode identity ID và không xóa record ngoài vùng seed-owned.

### R-006 — Ranh giới login và trạng thái bảo mật

- **Quyết định**: Feature tạo database/schema; không tuyên bố hoàn tất login E2E. Chuyển provider/connection và xác minh policy lockout/MFA/active thuộc feature auth service riêng.
- **Căn cứ**: Spec §15 loại trừ chuyển kết nối ứng dụng. Entity `User` hiện không có `MfaSecret`/`IsActive`, dù spec hiện tại yêu cầu bảo toàn MFA/active state.
- **Xử lý**: Các cột được spec yêu cầu và có trong schema nguồn được giữ ở database đích, nhưng ghi rõ nếu consumer chưa map thì service hiện không sử dụng các cột đó. Không suy ra hành vi login từ việc cột tồn tại.

### R-007 — Ngoài login MVP

- **Quyết định**: Không đưa systemdb, branch/config management, user/role approval requests, branch cache, securities info, inbox/outbox và external login/token vào schema identity MVP trừ khi implementation chứng minh cần cho login hiện tại.
- **Căn cứ**: Feature ưu tiên đăng nhập; spec §15 loại systemdb và triển khai ứng dụng; inbox/outbox không phục vụ tra cứu username/password.
- **Rủi ro**: `IdentityDbContext` có khai báo inbox/outbox. Không tạo bảng cho flow ngoài scope; consumer không được chạy các flow đó trước khi schema được mở rộng.

## Kết luận

Không còn câu hỏi kỹ thuật chặn việc sinh tasks cho schema và bootstrap database. Phạm vi: `flex-database` tạo schema, `flex-k8s` provision database/role, `flex-auth-service` chỉ là consumer đối chiếu. Login E2E và provider cutover là scope riêng.
