# Kế hoạch triển khai: Database đăng nhập `flex_identity`

**Branch**: `000052-migrate-systemdb-postgres` | **Ngày**: 2026-12-07 | **Chế độ Spec**: Full | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `spec.md`, `repos.md`, repository `flex-database`, consumer `flex-auth-service` và PostgreSQL bootstrap trong `flex-k8s`.

## Tóm tắt

- **Yêu cầu chính**: Dựng PostgreSQL database `flex_identity` với schema user, role, gán role, claims/quyền và login history; giữ các trường trạng thái bảo mật cần cho đăng nhập.
- **Hướng tiếp cận**: Liquibase SQL-first trong `flex-database/databases/flex_identity/`; provisioning database và role riêng qua `flex-k8s/scripts/postgres-bootstrap.sh`.
- **Giới hạn quan trọng**: Feature chuẩn bị database/schema. Không đổi connection/provider của `flex-auth-service` hoặc triển khai service; login end-to-end cần feature cutover riêng.
- **Research**: `research.md` ghi căn cứ ownership, model hiện tại, seed an toàn và provisioning k3s.

## Phạm vi kỹ thuật

- **Trong phạm vi**:
  - `flex-database`: YAML master/release và Liquibase formatted SQL cho schema identity; seed dữ liệu tham chiếu cần cho bootstrap admin; file cấu hình mẫu an toàn.
  - `flex-k8s`: thêm database `flex_identity`, role sở hữu riêng và key mật khẩu vào PostgreSQL bootstrap; cập nhật README/Secret contract.
  - `flex-environment`: khai báo key `postgres flex_identity_db_password` trong danh sách OpenBao hiện có; secret value được điền ngoài repository theo quy trình vận hành.
  - Speckit artifacts trong `flex-workstation`: research, data model, quickstart và plan.
- **Ngoài phạm vi**: Sửa `flex-auth-service`, di chuyển dữ liệu Oracle đang chạy, đổi API/UI, mở cổng PostgreSQL công khai, triển khai thật hoặc xóa database `aspnetidentity` hiện hữu.

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: PostgreSQL 16, Liquibase YAML điều phối và formatted SQL.
- **Repo & ownership**: `flex-database` sở hữu lịch sử schema; `flex-k8s` sở hữu bootstrap database/role của cluster; `flex-environment` khai báo secret key OpenBao; `flex-auth-service` là consumer chỉ đọc để đối chiếu.
- **Database đích**: `flex_identity`, database riêng trên PostgreSQL hiện có. Database và role phải được tạo trước khi Liquibase chạy.
- **Schema contract**: Khớp mapping hiện tại của `IdentityDbContext`/EF Core: bảng lowercase `snake_case`, khóa `BIGINT` tương thích `long`, Boolean native, thời gian có timezone khi cần.
- **Seed**: Role `Admin` và quyền tham chiếu được seed theo business key ổn định. Không seed user admin, hash mật khẩu mặc định hoặc secret.
- **Kiểm tra**: `liquibase validate`, `liquibase update-sql`, fresh install PostgreSQL 16 tạm và kiểm tra bootstrap chạy lặp an toàn. Không chạy `liquibase update` trên cluster thật trong feature này.
- **Ràng buộc triển khai**: Key Secret mới `FLEX_IDENTITY_DB_PASSWORD` phải có trước khi chạy bootstrap; secret value không nằm trong Git.

## Kiểm tra constitution

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|---|---|---|---|
| I. Điều phối workspace | Pass | Pass | Migration ở `flex-database`, bootstrap DB ở `flex-k8s`; không đặt code sản phẩm trong workstation. |
| II. Spec trước code | Pass | Pass | Spec hiện hành chọn database xác thực `flex_identity`. |
| III. Tooling không phụ thuộc agent | Pass | Pass | Liquibase CLI và PostgreSQL bootstrap hiện có. |
| IV. Bootstrap có thể tái lập | Pass | Pass | Dùng cùng changelog và bootstrap idempotent giữa các môi trường. |
| V. Thay đổi phẫu thuật & đơn giản | Pass | Pass | Chỉ thêm database identity; giữ nguyên database `aspnetidentity` và service đang dùng. |
| VI. Vị trí cross-repo/database | Pass | Pass | Datastore identity riêng; migration ở `flex-database` theo tiền lệ `000009`; provisioning ở `flex-k8s`. |
| Security & Compatibility | Pass | Pass | Không seed credential; role DB riêng; không cutover app hay xóa DB cũ. |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|---|---|---|---|---|
| DEC-001 | Tên và ownership database | `flex_identity`; migration tại `flex-database/databases/flex_identity/` | Tên do stakeholder xác nhận; `system-map.md` §5 tách datastore identity của auth service; spec/plan `000009` là precedent Liquibase trực tiếp. | Dùng `systemdb`, `agentdb`, hoặc đặt migration trong service. |
| DEC-002 | Provision trên k3s | Khai báo key OpenBao trong `flex-environment/mounts/openbao/secrets.list`; thêm `flex_identity`, role DB cùng tên và key `FLEX_IDENTITY_DB_PASSWORD` vào bootstrap | Secret mapping hiện nằm trong `flex-environment`; bootstrap quản lý danh sách DB/role và dùng Secret; role riêng giảm quyền chéo. Giữ database `aspnetidentity` trong giai đoạn này. | Tạo DB thủ công hoặc dùng role của database cũ. |
| DEC-003 | Changelog | YAML master/release include tường minh; DDL bằng formatted SQL | Khớp layout mới `databases/<database>/changelog` và conventions của `flex-database/README.md`. | Sửa `old_data/` hoặc dùng EF Core migrations. |
| DEC-004 | Schema nguồn | Dùng mapping service hiện tại làm contract cho entity đang tiêu thụ; đối chiếu legacy SQL/spec để giữ trường bảo mật được yêu cầu | Các release Oracle có định nghĩa chồng lặp/sai; mapping consumer là căn cứ runtime tốt nhất. | Chuyển nguyên trạng toàn bộ Oracle DDL hoặc SQL legacy không đối chiếu. |
| DEC-005 | Tên và kiểu khóa | lowercase `snake_case`; `BIGINT GENERATED BY DEFAULT AS IDENTITY` | Mapping hiện tại dùng tên lowercase và `long`. | Quoted uppercase hoặc UUID không khớp consumer. |
| DEC-006 | Seed admin | Seed role `Admin`/permission reference theo business key; không seed user hay password hash | `BootstrapAdminService` cần role `Admin`, còn user và password hash được tạo từ Secret bằng service. | Copy tài khoản `admin` hoặc seed hash từ legacy. |
| DEC-007 | Trạng thái bảo mật | Giữ cột được spec yêu cầu; đánh dấu những cột MFA/active chưa được model service map | Có cột trong DB không đồng nghĩa login hiện tại kiểm tra chúng; đổi behavior thuộc phạm vi service riêng. | Tuyên bố hỗ trợ lockout/MFA/active chỉ từ schema. |
| DEC-008 | Phạm vi service | Không sửa `flex-auth-service` trong feature này | Spec §15 loại chuyển connection ứng dụng; migration provider/service có precedent riêng `000009`. | Gộp cutover app vào feature schema. |

## Thiết kế tổng quan

- **Luồng**: `flex-k8s` bootstrap tạo DB/role `flex_identity` → Liquibase kết nối bằng role riêng và áp master → PostgreSQL lưu lịch sử changeset → service có thể được cutover ở feature sau.
- **Schema cốt lõi**: `users`, `roles`, `user_roles`, `user_claims`, `role_claims`, `permissions`, `login_histories`.
- **Ngoài schema MVP**: systemdb, branch/config management, approval requests, branch cache, securities info, inbox/outbox và external login/token tables trừ khi implementation xác nhận login hiện tại cần chúng.
- **Ràng buộc**: PK/unique theo mapping và quan hệ nội bộ user-role/claims; không tạo FK xuyên database. Login history không phụ thuộc vòng đời xóa user.
- **Lỗi / retry**: Liquibase fail rõ khi schema không tương thích; không dùng `IF NOT EXISTS` để che drift. Bootstrap DB/role chạy lại không xóa dữ liệu hoặc resource khác.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | Data / Entity | Kiểm tra |
|---|---|---|---|---|---|
| MVP-001 / US-001 / FR-001 | P1 | Tạo master và release schema | `flex-database/databases/flex_identity/changelog/` | users, roles, user_roles, claims, permissions, login_histories | Fresh install; đối chiếu bảng/cột với mapping consumer và spec |
| FR-002 / BR-003..004 / SEC-002 | P1 | Giữ password/security/MFA/lockout/active state đúng kiểu; không log giá trị nhạy cảm | changeset user schema | `users` | Kiểm tra metadata cột và fixture giả |
| MVP-002 / BR-001..002 | P1 | Seed role/permission tham chiếu ổn định, không tạo user mặc định | release reference seed | roles, permissions, role_claims | Chạy lặp; không trùng hoặc ghi đè ngoài vùng seed-owned |
| FR-003 / US-002 / NFR-002 | P1 | Changeset bất biến, seed theo business key, Liquibase tracking | toàn master/release | toàn schema và seed | Validate, update-sql, fresh install và update lần hai |
| SEC-001 | P1 | Kết nối qua env vars/Secret | `liquibase.properties.example`, K8s bootstrap docs | connection settings | Review diff; không có secret value |
| MT-001 / §14 | P1 | Provision DB/role chạy lặp an toàn | `flex-k8s/scripts/postgres-bootstrap.sh` | database và role | Kiểm tra config/script trong môi trường test được cấp |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích / Rủi ro | Cách kiểm tra |
|---|---|---|---|
| Database / Migration | Tạo database/schema identity mới; không backfill Oracle | Giữ `aspnetidentity`; app chưa trỏ sang DB mới | Validate, update-sql, fresh PostgreSQL 16 |
| API / Contract | Không đổi API | Login E2E chưa được chuyển vì service ngoài scope | Ghi điều kiện cần feature cutover riêng |
| Security | Role/permission tham chiếu; credential database riêng | Seed tài khoản mặc định là rủi ro, bị loại | Review seed, secret reference và logs |
| Audit | Liquibase tracking; schema login history | Không log password/hash/MFA/secret | Review SQL và output |
| K8s | Bootstrap thêm DB/role và key secret | Script cần đủ key trước khi ghi; chưa apply cluster | Review mapping/README; không tuyên bố đã deploy |
| UI / Integration | Không thay đổi | Ngoài scope | Không áp dụng |

## API/Contract Detail

Không đổi API/event/public contract. Schema contract nội bộ nằm trong `data-model.md`; service mapping là căn cứ tương thích nhưng không thay đổi ở feature này.

## Permission Matrix

Không thay đổi quyền endpoint. Role PostgreSQL `flex_identity` chỉ là tài khoản kết nối DB; role ứng dụng `Admin` là reference data, không có quyền PostgreSQL superuser.

## Dữ liệu & Migration

- **Có thay đổi schema không**: Có, tạo schema mới trong DB `flex_identity`.
- **Database và repo migration**: PostgreSQL 16, database riêng `flex_identity`; Liquibase tại `flex-database/databases/flex_identity/`. Căn cứ: `system-map.md` §4–5 xác nhận `flex-database` sở hữu migration dùng chung và datastore identity riêng; `specs/000009-auth-postgres-migration/plan.md`/`research.md` đặt schema auth trong `flex-database`; layout hiện tại dùng `databases/<database>/changelog`.
- **Repo provisioning**: Thêm key `postgres flex_identity_db_password` vào `flex-environment/mounts/openbao/secrets.list`; OpenBao sync bổ sung key nhưng không tạo secret value thật. `flex-k8s/scripts/postgres-bootstrap.sh` thêm DB `flex_identity`, role cùng tên và key `FLEX_IDENTITY_DB_PASSWORD`; giữ entry `aspnetidentity`. Secret value phải được điền qua UI OpenBao và đồng bộ sang Kubernetes trước khi chạy bootstrap.
- **Backfill**: Không có; target mới từ DB trống. Không chạy script Oracle `CREATE USER`, không migrate dữ liệu người dùng.
- **Compatibility**: Tên bảng/cột theo consumer hiện tại; kiểm tra các cột bảo mật được spec yêu cầu nhưng chưa được consumer map. Schema không đổi connection app và không tự thi hành lockout/MFA/active policy.
- **Rollback**: Ưu tiên forward-fix; không có rollback destructive. Không xóa DB/role/PVC hoặc `aspnetidentity` trong feature này.

## Chiến lược kiểm thử

- **Liquibase tĩnh**: `liquibase validate`; sinh và review `update-sql` cho target test.
- **Fresh install**: Áp master lên PostgreSQL 16 rỗng; kiểm tra bảng, PK/unique/quan hệ, reference seed và `DATABASECHANGELOG`.
- **Rerun**: Chạy `status`/`update` lần hai trên DB test; không thêm seed trùng hoặc ghi đè dữ liệu ngoài vùng seed-owned.
- **K8s bootstrap**: Trên môi trường test được định danh, xác nhận bootstrap tạo DB/role `flex_identity`, giới hạn quyền CONNECT và chạy lại không xóa/reset dữ liệu. Khi chưa có secret/target, chỉ review tĩnh.
- **Security**: Không có tài khoản/hash/secret trong changeset; credential lấy từ secret; log không lộ dữ liệu nhạy cảm.
- **E2E login**: Ngoài phạm vi vì service chưa được chuyển connection/provider sang `flex_identity`.

## Tác động tài liệu nghiệp vụ

- **Documentation Impact Gate (`spec.md` §20)**: CÓ CẬP NHẬT.
- **Tài liệu đã cập nhật**: `docs/business/16-user-login-and-roles.md` (phạm vi, luồng, vai trò, thực thể, quy tắc) và `docs/business/business-docs-index.md`.
- **Sau implementation**: Cập nhật `docs/architecture/system-map.md` và README PostgreSQL k3s để phản ánh DB `flex_identity` sau khi thay đổi repository được thực hiện.

## Cấu trúc project

### Artifacts của feature

```text
specs/000052-migrate-systemdb-postgres/
├── spec.md
├── repos.md
├── plan.md
├── research.md
├── data-model.md
└── quickstart.md
```

Không tạo `contracts/` vì không đổi public API/event; schema contract nằm trong `data-model.md`.

### Source code dự kiến trong phạm vi

```text
flex-database/
└── databases/flex_identity/
    ├── liquibase.properties.example
    └── changelog/
        ├── db.changelog-master.yaml
        └── releases/v1.0/
            ├── db.changelog-v1.0.yaml
            ├── 001-create-identity-tables.sql
            └── 002-seed-identity-reference-data.sql

flex-k8s/
├── scripts/postgres-bootstrap.sh
└── README.md

flex-environment/
└── mounts/openbao/secrets.list
```

Không sửa `old_data/`, không tạo EF Core migrations và không sửa source `flex-auth-service`.

## Rollout & Rollback

1. Khai báo key trong `flex-environment/mounts/openbao/secrets.list`; sau khi cấu hình được đưa lên `main`, chạy `infra/openbao-sync` và điền giá trị thật qua UI OpenBao, không commit giá trị.
2. Đồng bộ key thành `FLEX_IDENTITY_DB_PASSWORD` trong Kubernetes Secret `postgres-secret` qua luồng secret sync hiện có.
3. Chạy PostgreSQL bootstrap để tạo role/database `flex_identity`; xác nhận DB/role tồn tại.
4. Chạy `liquibase validate`, review `update-sql`, xác nhận target là `flex_identity`; chỉ chạy `update` sau phê duyệt triển khai và target rõ ràng.
5. Kiểm tra Liquibase history, schema, seed và quyền kết nối.
6. Không cutover `flex-auth-service`; chuyển provider/connection và login smoke test thuộc feature riêng.

Rollback app không áp dụng. Với DB mới thử nghiệm, ưu tiên forward-fix; không xóa DB, role, PVC hoặc database `aspnetidentity` theo plan này.

## Observability & Debug

- PostgreSQL bootstrap log tên bước/database/role và kết quả; không in secret.
- Liquibase output ghi changeset ID, không ghi user data hoặc credential.
- Kiểm tra sau rollout: `liquibase status --verbose`, `DATABASECHANGELOG`, object trong `flex_identity`, quyền CONNECT và kết quả bootstrap.
- Login API smoke test chỉ sau khi app cutover ở feature tương lai; trạng thái schema không phải bằng chứng login E2E.

## Theo dõi độ phức tạp

Không có vi phạm. Tái sử dụng bootstrap PostgreSQL và layout master/release hiện có; không thêm công cụ/framework.

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` khớp feature identity; phân biệt migration, provisioning và consumer.
- [x] Database/repo migration được đối chiếu `system-map.md`, `000009-auth-postgres-migration`, README và code consumer.
- [x] Câu hỏi kỹ thuật được xử lý trong `research.md`; boundary ngoài scope được ghi rõ.
- [x] Entity, field, key, quan hệ, seed và nguồn sự thật được ghi trong `data-model.md`.
- [x] Traceability từ yêu cầu P1 tới artifact và cách kiểm tra.
- [x] Security, compatibility, rollout/rollback và observability được mô tả.
- [x] Cây source là path cụ thể, không còn sample tree.
- [x] Không tạo API contracts vì không có public API/event thay đổi.
- [x] Constitution checks không còn blocker cho việc sinh tasks.
