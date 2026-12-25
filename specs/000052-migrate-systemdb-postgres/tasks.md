# Tasks: Database đăng nhập `flex_identity`

**Đầu vào**: Artifacts thiết kế trong `specs/000052-migrate-systemdb-postgres/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `repos.md`)  
**Chế độ Spec**: Full  
**Test Gate**: Database migration được kiểm bằng Liquibase và PostgreSQL 16 tạm; provisioning được kiểm cú pháp trước và chạy lặp trên môi trường test được định danh. Không áp dụng migration hoặc bootstrap lên cluster thật trong feature này.

## Format

`- [ ] T### [P?] [US#?] Mô tả hành động cụ thể kèm file path hoặc command`

## Phase 1: Setup

**Mục đích**: Chuẩn bị cấu hình Liquibase riêng cho database mới, không chứa credential.

- [x] T001 Tạo `flex-database/databases/flex_identity/liquibase.properties.example` với PostgreSQL driver, master changelog và biến môi trường cho URL/user/password; không ghi giá trị secret.

## Phase 2: Foundational

**Mục đích**: Provision database/role và secret key trước khi chạy Liquibase.

- [x] T002 [P] Khai báo `postgres flex_identity_db_password` trong `flex-environment/mounts/openbao/secrets.list` theo quy tắc OpenBao; chỉ khai báo tên key, không tạo hoặc ghi secret value.
- [x] T003 [P] Thêm database `flex_identity`, role owner riêng `flex_identity` và key `FLEX_IDENTITY_DB_PASSWORD` vào danh sách của `flex-k8s/scripts/postgres-bootstrap.sh`; giữ nguyên các database/role hiện có.
- [x] T004 [P] Cập nhật mục PostgreSQL trong `flex-k8s/README.md` để ghi database/role/key mới, quy trình OpenBao → Kubernetes Secret và điều kiện bootstrap; không ghi credential.
- [x] T005 Chạy `bash -n flex-k8s/scripts/postgres-bootstrap.sh`, rà các file secret/bootstrap/README và job đồng bộ Secret để xác nhận database/key khớp và không lộ secret; chưa có PostgreSQL test target/Secret, đã ghi nhận kiểm tra runtime đang chờ điều kiện.

**Precondition vận hành**: Sau khi task T002 được đưa lên `main`, người vận hành chạy job `infra/openbao-sync` và điền value thật qua UI OpenBao; đồng bộ Kubernetes Secret bằng luồng đã có. Không lưu value trong repository.

**Checkpoint**: Có kết quả kiểm tra provisioning trên target test đã định danh, hoặc ghi nhận rõ điều kiện runtime còn thiếu; không chạy vào cluster thật trong feature này.

## Phase 3: User Story 1 — Dựng nền dữ liệu đăng nhập (Priority: P1, MVP)

**Goal**: Có schema PostgreSQL cho người dùng, role, claims/quyền và lịch sử login với cấu trúc tương thích mapping consumer hiện tại.

**Independent Test**: Trên PostgreSQL 16 test DB rỗng `flex_identity`, `liquibase validate`, review `update-sql`, áp master và đối chiếu bảng/cột/index/constraints/seed với `data-model.md`; xác nhận không có credential mặc định.

### Implementation cho User Story 1

- [x] T006 [P] [US1] Tạo `flex-database/databases/flex_identity/changelog/db.changelog-master.yaml` làm entrypoint và include release changelog tường minh.
- [x] T007 [P] [US1] Tạo `flex-database/databases/flex_identity/changelog/releases/v1.0/db.changelog-v1.0.yaml` để include schema changeset trước seed changeset theo thứ tự phụ thuộc.
- [x] T008 [US1] Tạo `flex-database/databases/flex_identity/changelog/releases/v1.0/001-create-identity-tables.sql` với `users`, `roles`, `user_roles`, `user_claims`, `role_claims`, `permissions`, `login_histories`, PK/unique/index/FK nội bộ theo `data-model.md`; giữ các trường password/security/MFA/lockout/active và không tạo bảng thuộc systemdb, messaging hay approval workflow.
- [x] T009 [US1] Tạo `flex-database/databases/flex_identity/changelog/releases/v1.0/002-seed-identity-reference-data.sql` để seed role `Admin` và permission/role claims theo business key ổn định; không seed user, password hash, MFA secret, không hardcode identity ID và không dùng `TRUNCATE`.
- [ ] T010 [US1] [OPS] Chạy `liquibase validate` và `update-sql` theo `specs/000052-migrate-systemdb-postgres/quickstart.md`, sau đó fresh install trên PostgreSQL 16 test DB; xác nhận schema, seed, encoding tiếng Việt và Liquibase history.

**Definition of Done (US1)**: Schema được dựng trên DB test trống; unique identity và quan hệ nội bộ được kiểm tra; cờ bảo mật được lưu đúng kiểu; role Admin/reference permissions có đúng một bộ; không có credential mẫu.

## Phase 4: User Story 2 — Triển khai lại và giữ lịch sử xác thực (Priority: P1)

**Goal**: Chạy lại chuỗi Liquibase không reset hoặc nhân đôi hồ sơ, liên kết, claims hay login history.

**Independent Test**: Trên DB test đã áp schema, thêm fixture tổng hợp không chứa dữ liệu thật; chạy lại `liquibase update`; đối chiếu trước/sau các giá trị user, role assignment, claims và login history.

### Tests / Validation cho User Story 2

- [x] T011 [US2] Cập nhật `specs/000052-migrate-systemdb-postgres/quickstart.md` thêm fixture SQL tổng hợp cho user/role/claim/login history và các truy vấn snapshot trước/sau; dùng giá trị giả, không dùng password hash hay thông tin người dùng thật.
- [ ] T012 [US2] [OPS] Chạy `liquibase update` lần hai và các truy vấn so sánh trong `specs/000052-migrate-systemdb-postgres/quickstart.md` trên DB test; xác nhận không mất, đổi hoặc nhân đôi fixture và không còn changeset pending qua `liquibase status --verbose`.

**Definition of Done (US2)**: Dữ liệu fixture giữ nguyên sau lần update lặp; seed không trùng; Liquibase tracking xác nhận toàn bộ changeset đã chạy.

## Final Phase: Polish & Cross-Cutting Concerns

- [x] T013 [P] Cập nhật `docs/architecture/system-map.md` ghi database `flex_identity` và trạng thái provisioning/schema sau thay đổi; phân biệt cấu hình đã viết với database thực sự đã triển khai.
- [x] T014 [P] Rà soát migration và bootstrap trong `flex-database/databases/flex_identity/` và `flex-k8s/scripts/postgres-bootstrap.sh` để xác nhận không có secret, SQL phá hủy rộng, quyền superuser cho role ứng dụng hoặc thay đổi service ngoài scope; chạy `git diff --check` trong từng repo đã sửa (`flex-database`, `flex-k8s`, `flex-environment`, `flex-workstation`).

---

## Validation Commands

- **Build**: Không áp dụng — không sửa mã ứng dụng.
- **Tests**: `bash -n flex-k8s/scripts/postgres-bootstrap.sh`; `liquibase validate`; fresh install và rerun trên PostgreSQL 16 test DB theo quickstart.
- **Quickstart / Smoke check**: `specs/000052-migrate-systemdb-postgres/quickstart.md`. Login E2E không áp dụng trong feature này vì auth service chưa cutover.

## Kết quả triển khai

- Đã chạy `bash -n` thành công cho `flex-k8s/scripts/postgres-bootstrap.sh` và `flex-environment/jenkins/k8s-secret-sync.sh`; `git diff --check` đạt trên các repo đã sửa.
- Liquibase 5.0.2 `validate` và `update-sql` đạt khi dùng H2 tạm để kiểm tra cấu trúc changelog; đây không thay thế kiểm tra PostgreSQL.
- Chưa chạy được trên PostgreSQL 16: Docker Engine đang dừng, không có PostgreSQL local service và không có PostgreSQL JDBC driver cục bộ. Không có target test/secret được định danh; do đó chưa chạy bootstrap hoặc migration runtime. Hoàn tất T010/T012 cần môi trường PostgreSQL 16 test và driver tương ứng.

## Traceability Matrix

| Nguồn (`MVP` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR`) | Covered by Task IDs |
|---|---|
| MT-001 / MVP-001 / US-001 / AC-001 / FR-001 | T001, T006, T007, T008, T010 |
| AC-002 / FR-002 / BR-003 / BR-004 / SEC-002 | T008, T010 |
| MVP-002 / BR-001 / BR-002 | T009, T010 |
| US-002 / AC-003 / FR-003 / NFR-002 | T011, T012 |
| SEC-001 | T001, T002, T003, T004, T005, T014 |
| NFR-001 | T010 |
| §14 database `flex_identity` / role provisioning | T002, T003, T004, T005 |
| §16 source schema/release mismatch risk | T008, T010 |
| §16 seed environment/credential risk | T002, T004, T009, T014 |
| §11 audit/login history | T008, T011, T012 |
| Rollout / rollback / observability | T003, T004, T005, T010, T012, T013, T014 |

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: `Setup` → `Foundational` → `US1` → `US2` → `Polish`.
- T002, T003 và T004 có thể chạy song song vì sửa các file/repo khác nhau; T005 phụ thuộc cả ba.
- T006 và T007 có thể chạy song song vì là hai changelog khác nhau với đường dẫn include đã thống nhất; T008 phụ thuộc T006/T007; T009 phụ thuộc T008.
- T010 phụ thuộc T001–T009; T011 có thể soạn độc lập với việc chạy T010; T012 phụ thuộc T010/T011.
- T013 và T014 có thể chạy song song sau khi các thay đổi repository hoàn tất; chúng kiểm tra các file khác nhau.
- `flex-auth-service` chỉ được đọc trong feature này; provider/connection cutover và login E2E thuộc feature riêng.

## Checklist chất lượng trước khi implement

- [x] Không còn placeholder hay story ngoài `spec.md`.
- [x] Mọi task có ID tuần tự, path hoặc command cụ thể.
- [x] `[P]` chỉ dùng cho task khác file/repo và không có dependency chưa hoàn tất.
- [x] Mỗi User Story có independent test, Definition of Done và validation phủ rủi ro trong plan.
- [x] Traceability bao phủ MVP/US/AC/FR/BR/SEC/NFR, migration, seed, security, rollout và observability.
