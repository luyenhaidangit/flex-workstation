---
description: "Danh sách task chuẩn hóa luồng CI/CD database"
---

# Tasks: Chuẩn hóa luồng CI/CD database

**Đầu vào**: Artifacts thiết kế từ `/specs/000055-standardize-database-cicd/` (`spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`)  
**Chế độ Spec**: Full  
**Test Gate**: Task kiểm thử viết trước và phải thất bại trước khi code; phần cần hạ tầng thật nằm ở phase Vận hành.

## Format: `- [ ] T### [P?] [US#?] [OPS?] Mô tả hành động cụ thể kèm file path hoặc command`

- **`[P]`**: Chạy song song được (khác file, không phụ thuộc task chưa xong trong cùng phase).
- **`[OPS]`**: Cần server thật, credential, push/deploy hoặc sự cho phép của người dùng. Chạy xong ghi `[Bằng chứng: kết quả, ngày]` cùng dòng.
- **`[US#]`**: Story tương ứng trong `spec.md`.

---

## Phase 1: Setup

Không áp dụng — các repo đã sẵn sàng, không thêm package.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Mục đích**: Phần dùng chung cho nhiều story: bộ đọc changeset (US2, US3), helper trạng thái và khung test deploy (US1, US4), dữ liệu gói phát hành (US1, US4).

- [X] T001 [P] Tạo `flex-database/scripts/lint-migration.js` với hàm tách một file formatted SQL thành danh sách changeset (author, id, thuộc tính, nội dung, vị trí dòng); chuyển phần đọc `--changeset` trong `validateDatabase` của `flex-database/scripts/validate-structure.js` sang dùng hàm này, 12 test hiện có vẫn đạt.
- [X] T002 [P] Sửa `state_init` trong `flex-jenkins/pipelines/database/state-git.sh` để trả lỗi tường minh khi `_state_prepare_ssh` hoặc `clone` thất bại, kể cả khi `set -e` không có tác dụng; `bash flex-jenkins/tests/database-state-git.test.sh` đạt trên máy có sẵn SSH key.
- [X] T003 [P] Tạo khung `flex-jenkins/tests/database-deploy.test.sh`: lệnh giả cho `docker`, `psql`, OpenBao và repo state cục bộ, ghi lại mọi lệnh được gọi; ca đầu tiên là `PREVIEW` dev thành công với `FLEX_DB_DEV_HOST` (thất bại trước T008).
- [X] T004 Thêm lệnh `schema` vào `flex-database/scripts/postgres-workspace.js` (xuất schema từ database tạo mới bằng chuỗi thật, không gồm fixture và seed mẫu, bỏ owner, quyền, hai bảng Liquibase) và nối vào `flex-database/scripts/db.sh`, `flex-database/scripts/db.ps1`.
- [X] T005 Bổ sung `releaseVersion`, `schemaHash` và file `release/schema.sql` trong `flex-jenkins/pipelines/database/ci.sh`; khi thoát sớm phải in `CI_BUILD` gần nhất dùng được để deploy (phụ thuộc T004).

**Checkpoint**: Hai test Bash và `npm test` chạy được; `release.json` có đủ trường theo `data-model.md`.

---

## Phase 3: User Story 1 - Triển khai đến đúng môi trường (Priority: P1) MVP

**Goal**: Deploy dev hoạt động lại; mỗi môi trường có đích riêng và không thể nhầm.  
**Independent Test**: `bash flex-jenkins/tests/database-deploy.test.sh` đạt; sau đó T041 và T043 trên hạ tầng thật.

### Tests / Validation cho User Story 1
- [X] T006 [US1] Thêm ca vào `flex-jenkins/tests/database-deploy.test.sh`: thiếu host/port, thiếu khóa mật khẩu của uat, hai môi trường trùng `host:port`, trùng `systemIdentifier` và OID với mốc môi trường khác; mỗi ca phải bị từ chối, và ca thiếu hoặc trùng cấu hình không được gọi `psql`.
- [X] T007 [US1] Thêm ca vào `flex-jenkins/tests/database-deploy.test.sh`: `RECONCILE` khi thiếu mốc nhưng lịch sử khớp thì ghi mốc và không gọi `update`; `UPDATE` lặp cùng gói không tạo thay đổi; schema đích lệch `schema.sql` thì giữ chờ đối soát; bằng chứng không chứa mật khẩu.

### Implementation cho User Story 1
- [X] T008 [US1] Sửa phần chọn đích trong `flex-jenkins/pipelines/database/deploy.sh`: đọc `FLEX_DB_<ENV>_HOST`/`FLEX_DB_<ENV>_PORT`, chọn khóa mật khẩu theo môi trường, từ chối thiếu hoặc trùng `host:port` trước khi kết nối và nêu tên biến thiếu hoặc hai môi trường trùng (phụ thuộc T003, T006).
- [X] T009 [US1] Thêm vào `flex-jenkins/pipelines/database/deploy.sh` việc đọc `systemIdentifier` từ `pg_control_system()`, ghi vào mốc và từ chối khi trùng cụm cùng OID với môi trường khác (phụ thuộc T008).
- [X] T010 [US1] Cho `PREVIEW` trong `flex-jenkins/pipelines/database/deploy.sh` in môi trường, đích, `releaseVersion`, digest và danh sách changeset sẽ chạy, hoặc "không có gì để áp dụng" (phụ thuộc T008).
- [X] T011 [US1] Thêm bước so schema đích với `release/schema.sql` bằng image `postgresImage` sau `UPDATE`, `RESUME`, `RECONCILE` trong `flex-jenkins/pipelines/database/deploy.sh`; lệch thì lưu diff vào `evidence/` và giữ `pending.json` (phụ thuộc T005, T008).
- [X] T012 [US1] Sửa `flex-jenkins/pipelines/database/deploy.Jenkinsfile` để `copyArtifacts` lấy thêm `release/schema.sql`, và sửa `flex-jenkins/pipelines/database/prepare-release.sh` để kiểm `schemaHash`, báo cần build CI mới nếu gói cũ thiếu trường.
- [X] T013 [P] [US1] Trong `flex-environment/docker-compose.infra.yml` thay `FLEX_DB_TEST_*`, `FLEX_DB_STAGING_*` bằng `FLEX_DB_UAT_*`, bỏ `FLEX_DB_AUTO_DEV`; kiểm bằng `docker compose config --quiet`.
- [X] T014 [P] [US1] Cập nhật mô tả job deploy và tên biến đích trong `flex-jenkins/job-dsl/database.groovy`; thêm tham số `DB_BASELINE_REFS` cho job CI ở file này và `flex-jenkins/pipelines/database/ci.Jenkinsfile`.

**Definition of Done (US1)**: T006, T007 đạt; dev dùng biến sẵn có nên không cần khởi động lại Jenkins.

---

## Phase 4: User Story 2 - Phát hiện lỗi trước khi merge (Priority: P1)

**Goal**: Mọi PR được kiểm tra tự động; không sửa được lịch sử đã phát hành.  
**Independent Test**: Test tự động đạt; bốn PR mẫu ở T044 cho kết quả đúng.

### Tests / Validation cho User Story 2
- [X] T015 [P] [US2] Tạo `flex-database/tests/lint-migration.test.js` cho thao tác mất dữ liệu: `DROP`, `TRUNCATE`, `DELETE`/`UPDATE` thiếu `WHERE`, đổi kiểu cột; có `-- allow-destructive:` đủ 10 ký tự trong cùng changeset thì đạt, ở changeset khác hoặc quá ngắn thì không đạt; từ khóa nằm trong comment không bị báo.
- [X] T016 [P] [US2] Thêm ca vào `flex-database/tests/validate-structure.test.js`: đối chiếu nhiều tag `deployed/flex_core/*`, không có tag thì không đạt, thêm migration vào release chưa phát hành thì đạt.

### Implementation cho User Story 2
- [X] T017 [US2] Thêm quy tắc thao tác mất dữ liệu và miễn trừ vào `flex-database/scripts/lint-migration.js`, gọi từ `validateDatabase` trong `flex-database/scripts/validate-structure.js` (phụ thuộc T015).
- [X] T018 [US2] Thêm tùy chọn `--released-tags` vào `flex-database/scripts/validate-structure.js` để gọi `validateHistory` với mọi tag `deployed/flex_core/*` và báo lỗi khi không có tag (phụ thuộc T016, T017).
- [X] T019 [US2] Sau khi xác minh, `flex-jenkins/pipelines/database/deploy.sh` đẩy tag bất biến `deployed/flex_core/<env>/<commit12>` lên `flex-database`; tag cùng commit thì bỏ qua, khác commit thì báo lỗi, đẩy lỗi thì hướng dẫn chạy lại `RECONCILE`; thêm ca tương ứng vào `flex-jenkins/tests/database-deploy.test.sh`.
- [X] T020 [US2] Sửa phần thu thập mốc trong `flex-jenkins/pipelines/database/ci.sh`: hợp nhất tag, repo state và `DB_BASELINE_REFS`; dừng khi môi trường có tag mà thiếu mốc trong state, hoặc khi không có mốc nào.
- [X] T021 [US2] Tạo `flex-database/.github/workflows/database-pr.yml`: sự kiện `pull_request`, `permissions: contents: read`, không secret, checkout đủ lịch sử và tag; job `Quy ước` chạy trước, job `Migration PostgreSQL` chỉ chạy khi job đầu đạt, dùng `postgres:16.16-alpine` (phụ thuộc T018).

**Definition of Done (US2)**: T015, T016 đạt; workflow không tham chiếu `secrets`.

---

## Phase 5: User Story 3 - Một quy ước duy nhất (Priority: P1)

**Goal**: Một tài liệu chuẩn, công cụ tạo khung và kiểm tra cùng áp dụng chuẩn đó.  
**Independent Test**: Tạo khung một thay đổi trong thư mục tạm rồi kiểm tra đạt; rà soát tài liệu không còn quy tắc trái nhau.

### Tests / Validation cho User Story 3
- [X] T022 [US3] Thêm ca vào `flex-database/tests/lint-migration.test.js`: mã khớp tên file (gồm hậu tố `-2`), sai author, sai tiền tố index/constraint/view/function/trigger, repeatable thiếu `runOnChange`, `v1.0` được miễn; thông báo nêu giá trị sai và dạng đúng.

### Implementation cho User Story 3
- [X] T023 [US3] Thêm quy tắc tên file, mã thay đổi và tên đối tượng theo `contracts/naming-and-structure.md` vào `flex-database/scripts/lint-migration.js`, miễn `releases/v1.0/` (phụ thuộc T022).
- [X] T024 [US3] Chuẩn hóa mã sinh ra trong `scaffold` của `flex-database/scripts/scaffold.js` để khớp quy tắc (đổi `_` thành `-`), kiểm phiên bản mới lớn hơn phiên bản cuối; thêm ca vào `flex-database/tests/validate-structure.test.js` (phụ thuộc T023).
- [X] T025 [P] [US3] Tạo `flex-database/docs/conventions.md` từ `contracts/naming-and-structure.md`, gồm quy tắc bất biến, script chạy lại, tách bước khi phá vỡ tương thích, và một chuỗi thay đổi cho mọi môi trường.
- [X] T026 [US3] Bỏ quy tắc trùng lặp trong `flex-database/README.md`, `flex-database/AGENTS.md`, `flex-database/docs/migration-guide.md` và trỏ về `docs/conventions.md` (phụ thuộc T025).
- [X] T027 [US3] Thay nội dung `flex-database/docs/ci-cd.md` bằng con trỏ tới `flex-jenkins/docs/database-deployment.md`; rút gọn phần cấu trúc và đặt tên trong `docs/architecture/liquibase-sql-first.md` thành con trỏ tới `flex-database/docs/conventions.md` (phụ thuộc T025).

**Definition of Done (US3)**: `npm test` đạt; tìm kiếm quy ước trong tài liệu chỉ còn một nguồn.

---

## Phase 6: User Story 4 - Kiểm soát và phục hồi ở môi trường quan trọng (Priority: P2)

**Goal**: uat/prod chỉ được áp dụng khi đã phê duyệt, đã sao lưu và gói đã qua môi trường trước.  
**Independent Test**: Test lệnh giả đạt; sao lưu và khôi phục thử thật ở T043.

### Tests / Validation cho User Story 4
- [X] T028 [US4] Thêm ca vào `flex-jenkins/tests/database-deploy.test.sh`: uat bị từ chối khi digest chưa có ở dev, prod khi chưa có ở uat; `UPDATE` uat thiếu người phê duyệt bị từ chối; sao lưu lỗi, khôi phục thử lỗi hoặc đĩa thiếu chỗ thì không gọi `update`; mọi lỗi có dòng `Bước tiếp theo:`; file sao lưu quyền `600`, giữ 5 bản.

### Implementation cho User Story 4
- [X] T029 [P] [US4] Tạo `flex-jenkins/pipelines/database/backup.sh` theo R8 trong `research.md`: kiểm chỗ trống, `pg_dump -Fc` bằng `postgresImage`, khôi phục thử vào container tạm, so số changeset, ghi SHA-256, giữ 5 bản, luôn dọn container tạm.
- [X] T030 [US4] Sửa `flex-jenkins/pipelines/database/deploy.sh`: kiểm và ghi `verified/<digest>.json`, gọi `backup.sh` trước `pending.json` (bắt buộc uat/prod, dev theo `BACKUP`), từ chối thiếu `approvedBy`, ghi `requestedBy`, `approvedBy`, `backup` vào bằng chứng, thêm `Bước tiếp theo:` cho mọi lỗi (phụ thuộc T028, T029).
- [X] T031 [US4] Sửa `flex-jenkins/pipelines/database/deploy.Jenkinsfile` và `flex-jenkins/job-dsl/database.groovy`: thêm tham số `BACKUP`, bước `input` cho `UPDATE` trên uat/prod có ghi người phê duyệt, truyền người yêu cầu vào script (phụ thuộc T030).

**Definition of Done (US4)**: T028 đạt; ca bị từ chối không ghi gì vào database.

---

## Phase 7: User Story 5 - Nhận kết quả kiểm thử nhanh hơn (Priority: P3)

**Goal**: CI đầy đủ tối đa 5 phút mà không bỏ loại kiểm tra nào.  
**Independent Test**: Log kiểm thử vẫn có đủ tạo mới, nâng cấp, chạy lại, seed dev/test; đo thời gian ở T045.

- [X] T032 [US5] Giảm lượt chạy trong `testMigrations` của `flex-database/scripts/postgres-workspace.js` (bỏ `validate`/`update-sql` lặp; tạo mới, chạy lại, ngữ cảnh chạy một lần; nâng cấp chạy theo từng mốc) và sửa `flex-jenkins/pipelines/database/ci.sh` để đặt `JAVA_OPTS`, chạy kiểm tra quy ước trước PostgreSQL và in thời gian từng pha.
- [X] T033 [P] [US5] Thu hẹp `paths` trong `flex-database/.github/workflows/database-ci.yml` (loại `README.md` và `docs/` của database, bỏ script chỉ dùng cho người phát triển) và `flex-jenkins/.github/workflows/database-ci.yml` (chỉ file CI dùng).

**Definition of Done (US5)**: Không mất loại kiểm thử nào; commit chỉ có tài liệu không kích hoạt CI.

---

## Final Phase: Polish & Cross-Cutting Concerns

- [X] T034 [P] Thêm `backup.sh`, `tests/database-deploy.test.sh` và kiểm tra workflow PR không dùng secret vào `flex-jenkins/.github/workflows/validate.yml` (kiểm cú pháp và chạy test).
- [X] T035 [P] Viết lại `flex-jenkins/docs/database-deployment.md`: biến và khóa theo môi trường, tag, phê duyệt, sao lưu, các bước khôi phục, cách đối soát; bỏ phần job PR trên agent riêng.
- [X] T036 [P] Cập nhật `flex-database-state/README.md` (cấu trúc mới, sửa ký tự hỏng), dòng `flex_core` trong `core/architecture/system-map.md` và phần hiện trạng đã cũ của `TD-001` trong `BACKLOG.md`.
- [X] T037 Chạy toàn bộ `Validation Commands`, rà diff bốn repo để xác nhận không có secret, `releases/v1.0/` không đổi và CI không gọi job deploy.

---

## Phase Vận hành

- [x] T038 [OPS] Khi người dùng đồng ý, trỏ `.agents/skills/flex-database-engineering/SKILL.md` về `flex-database/docs/conventions.md` cho repo này, rồi chạy `node scripts/validate-skills.js`; bằng chứng: câu trả lời đồng ý và kết quả đạt. Kết quả 2026-12-25: người dùng đồng ý; skill đã trỏ về tài liệu quy ước, `node scripts/validate-skills.js flex-database-engineering` đạt.
- [x] T039 [OPS] Khi người dùng đồng ý, bỏ `pr` khỏi `flex-jenkins/job-dsl/database.groovy` và xóa `flex-jenkins/pipelines/database/pr.Jenkinsfile`; bằng chứng: Seed Job thành công và job ở trạng thái disabled. Kết quả 2026-12-26: người dùng đồng ý; `flex-jenkins` commit `a36dccf` đã push lên `main`; Seed Job #113 `SUCCESS`, `database/flex-database-pr` bị vô hiệu hóa (`<disabled>true</disabled>`), `ci` và `deploy` vẫn bật.
- [x] T040 [OPS] Kiểm quyền ghi của credential `github-ssh` bằng `git push --dry-run` một tag thử lên `flex-database` từ Jenkins; bằng chứng: lệnh thành công, không tạo tag. Kết quả 2026-12-25: job Jenkins tạm `t040-check` `SUCCESS`, `git push --dry-run` báo `[new tag] HEAD -> t040-dry-run`, `git ls-remote` không thấy tag.
- [x] T041 [OPS] Push `flex-database` rồi `flex-jenkins` khi người dùng cho phép, chạy CI với `DB_BASELINE_REFS=c1f8eb23bb022ae5a79112a7cb770d12359acd9d`, `PREVIEW` dev, đối chiếu `historyBefore` rồi `RECONCILE` theo `quickstart.md` mục 3 (phụ thuộc T040); bằng chứng: mốc, tag và vẫn 2 changeset. Kết quả 2026-12-25: CI #301 và `PREVIEW` #8 `SUCCESS`, `historyBefore` khớp `a716990a…638dbc6`; `RECONCILE` #10 `verified` (admin phê duyệt), repo state `63e52d2` có `last-success.json` và `verified/be2d21a9….json`, tag `deployed/flex_core/dev/12c2d7ebcf26`, vẫn 2 changeset, `schema.diff` rỗng.
- [x] T042 [OPS] Chạy `PREVIEW` với `uat` và `prod` theo `quickstart.md` mục 5; bằng chứng: cả hai thất bại trước khi kết nối và nêu biến thiếu. Kết quả 2026-12-25: `uat` (deploy #11) báo thiếu `FLEX_DB_UAT_HOST FLEX_DB_UAT_PORT`; `prod` (build lúc 23:06:16, CI #301) báo thiếu `FLEX_DB_PROD_HOST`; cả hai `FAILURE` với `Trạng thái: chưa kết nối database`, bỏ qua `Phê duyệt` và `Áp dụng và xác minh`.
- [x] T043 [OPS] Đưa thay đổi thật kế tiếp của `flex_core` đi trọn luồng trên dev với `BACKUP=true` theo `quickstart.md` mục 4 (phụ thuộc T041); bằng chứng: xác minh đạt, khôi phục thử đạt, chạy lại không thêm thay đổi. Kết quả 2026-12-26: bỏ qua theo quyết định của người dùng; `databases/flex_core` không có thay đổi sau tag `deployed/flex_core/dev/12c2d7ebcf26`, chưa chạy `UPDATE`, sao lưu và khôi phục thử trên hạ tầng thật.
- [x] T044 [OPS] Mở bốn PR nháp theo `quickstart.md` mục 2, sau đó đóng lại, và đặt workflow `Database PR` là kiểm tra bắt buộc của `main` (phụ thuộc T041); bằng chứng: một PR đạt, ba PR không đạt nêu đúng file. Kết quả 2026-12-25: bỏ qua theo quyết định của người dùng; chưa mở PR mẫu nào và chưa đặt `Database PR` là kiểm tra bắt buộc, nên SC-003 không có bằng chứng chạy thật trên GitHub.
- [x] T045 [OPS] Lấy thời gian 5 build CI thành công liên tiếp có chạy đủ kiểm thử và theo dõi RAM khi chạy; bằng chứng: trung vị không quá 5 phút, job quy ước không quá 1 phút, không dịch vụ nào bị khởi động lại. Kết quả 2026-12-25: bỏ qua theo quyết định của người dùng; chưa đo thời gian 5 build và chưa theo dõi RAM, nên chưa có số liệu cho các ngưỡng này.
- [x] T046 [OPS] Push `flex-environment` và `flex-database-state` khi người dùng cho phép; biến uat có hiệu lực ở lần tạo lại Jenkins kế tiếp; bằng chứng: deploy dev vẫn đọc đúng đích sau lần đó. Kết quả 2026-12-26: `flex-environment` và `flex-database-state` không còn commit chờ push; tạo lại container Jenkins (`healthy`, có biến `UAT`, không còn `TEST`, `STAGING`, `AUTO_DEV`); deploy #13 `PREVIEW` dev `CI_BUILD=301` `SUCCESS`, đích `host.docker.internal:30432/flex_core` trùng deploy #8 trước đó, không có gì để áp dụng.

---

## Yêu cầu hoãn

- Không có. Việc dựng uat/prod nằm ngoài phạm vi, nên phê duyệt và thứ tự môi trường của US-004 chỉ được kiểm bằng lệnh giả cho đến khi có môi trường thật.

---

## Validation Commands

- **Build**: `docker build -t flex-database:check flex-database`
- **Tests**: `cd flex-database && npm ci && npm test && bash scripts/db.sh check flex_core --offline`; `cd flex-jenkins && bash tests/database-state-git.test.sh && bash tests/database-deploy.test.sh`; `bash -n flex-jenkins/pipelines/database/*.sh`
- **Quickstart / Smoke check**: `specs/000055-standardize-database-cicd/quickstart.md` mục 1 (cục bộ), mục 2–6 (vận hành)

---

## Traceability Matrix

| Nguồn (`MVP` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR`) | Covered by Task IDs |
|---|---|
| MVP-001 | T008, T041, T043 |
| MVP-002 | T006, T008, T009, T013, T042 |
| MVP-003 | T029, T030, T031 |
| MVP-004 | T022, T023, T024, T025, T026, T027 |
| MVP-005 | T021, T044 |
| MVP-006 | T032, T033, T045 |
| US-001 / AC-001, AC-002, AC-003, AC-004, AC-005 | T006, T007, T008, T009, T010, T011, T041, T042, T043 |
| US-002 / AC-006, AC-007, AC-008, AC-009 | T015, T016, T017, T018, T020, T021, T044 |
| US-003 / AC-010, AC-011, AC-012 | T022, T023, T024 |
| US-004 / AC-013, AC-014, AC-015, AC-016 | T028, T029, T030, T031 |
| US-005 / AC-017, AC-018 | T021, T032, T033 |
| FR-001 | T003, T008, T041, T043 |
| FR-002 | T008, T013, T014 |
| FR-003 | T006, T008, T009, T042 |
| FR-004 | T007, T041 |
| FR-005 | T005, T010 |
| FR-006 | T021, T044 |
| FR-007 | T016, T018, T019, T020 |
| FR-008 | T015, T017 |
| FR-009 | T016, T018, T020 |
| FR-010 | T025, T026, T027, T035, T036, T038 |
| FR-011 | T001, T022, T023 |
| FR-012 | T024 |
| FR-013 | T022, T023, T037 |
| FR-014 | T028, T030, T031 |
| FR-015 | T028, T029, T030, T035, T043 |
| FR-016 | T028, T030 |
| FR-017 | T019, T028, T030 |
| FR-018 | T021, T032 |
| FR-019 | T033 |
| BR-001 | T016, T018, T037 |
| BR-002 | T008, T025 |
| BR-003 | T008, T013, T032 |
| BR-004 | T034, T037 |
| BR-005 | T022, T023, T024 |
| BR-006 | T004, T005, T007, T011, T025 |
| BR-007 | T015, T017, T025 |
| SEC-001 | T028, T030, T031 |
| SEC-002 | T007, T037 |
| SEC-003 | T021, T034 |
| SEC-004 | T028, T029 |
| NFR-001 | T021, T045 |
| NFR-002 | T032, T045 |
| NFR-003 | T032, T045 |
| SC-001, SC-002, SC-003 | T042, T043, T044 |
| SC-004 | T026, T027 |
| SC-005, SC-006 | T043, T045 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: Foundational → US1 → US2 → US3 → US4 → US5 → Polish → Vận hành. Có thể giao P1 (US1–US3) rồi chạy T041 trước khi làm US4 và US5.
- **Không song song giữa các story**: US1, US2, US4 cùng sửa `deploy.sh` và `database-deploy.test.sh`; US2, US3 cùng sửa `lint-migration.js`.
- **Cơ hội chạy song song (`[P]`)**: T001, T002, T003; T013, T014; T015, T016; T034, T035, T036.

<!-- plan-hash: 68e5fbb5f173 -->

---

## Phase 8: Convergence

- [X] T047 Giới hạn CPU cho mọi tiến trình Liquibase và container tạm của kiểm thử, triển khai và sao lưu trong `flex-jenkins/pipelines/database/ci.sh`, `flex-jenkins/pipelines/database/deploy.sh`, `flex-jenkins/pipelines/database/db-container.sh`, `flex-jenkins/pipelines/database/backup.sh`, gồm cả JVM chạy ngay trong container Jenkins; kiểm bằng ca trong `flex-jenkins/tests/database-deploy.test.sh` xác nhận mọi `docker run`/`docker create` có giới hạn, rồi chạy kiểm thử PostgreSQL có giới hạn và đối chiếu số lần khởi động lại pod trước/sau per NFR-003 (partial)
- [X] T048 In trạng thái và `Bước tiếp theo:` cho mọi đường lỗi của `flex-jenkins/pipelines/database/deploy.sh` (gồm lỗi do `set -e` khi đọc gói, truy vấn database, tạo SQL offline) và `flex-jenkins/pipelines/database/prepare-release.sh`; thêm ca lỗi truy vấn và lỗi image vào `flex-jenkins/tests/database-deploy.test.sh` per FR-017, US4/AC-016 (partial)
- [X] T049 Ghi lý do `allow-destructive` của các changeset sẽ chạy vào bằng chứng triển khai và log `PREVIEW` trong `flex-jenkins/pipelines/database/deploy.sh`, vì Liquibase bỏ comment khỏi SQL xem trước; thêm ca vào `flex-jenkins/tests/database-deploy.test.sh` per spec §11 Audit, FR-008 (partial)

---

## Phase 9: Convergence

- [X] T050 Mở đường đi tiếp bằng gói sửa trong `flex-jenkins/pipelines/database/deploy.sh` khi lần trước đã chạy đủ changeset nhưng schema hoặc `verification.sql` không đạt: cho phép gói mới hơn chứa trọn lịch sử hiện tại chạy tiếp qua bước có phê duyệt và sao lưu theo môi trường, vẫn từ chối gói khác khi changeset đang chạy dở; sửa hướng dẫn lỗi và bảng "Xử lý lần chạy lỗi" trong `flex-jenkins/docs/database-deployment.md` cho khớp; thêm ca `UPDATE` lệch schema → gói sửa → xác minh đạt vào `flex-jenkins/tests/database-deploy.test.sh` per FR-017, US4/AC-016, spec §8 (contradicts)
- [X] T051 Giữ `backup` và `destructiveReasons` của lần `UPDATE` bị gián đoạn trong mốc sau `RECONCILE` hoặc `RESUME` bằng cách ghi cả hai vào `pending.json` và đọc lại trong `flex-jenkins/pipelines/database/deploy.sh`; thêm ca vào `flex-jenkins/tests/database-deploy.test.sh` per spec §11 Audit, FR-015 (partial)

---

## Phase 10: Convergence

- [X] T052 Trả lỗi khi `git add` hoặc `git commit` thất bại trong `state_commit_and_push` của `flex-jenkins/pipelines/database/state-git.sh`, vì `set -e` không có tác dụng khi hàm được gọi qua `if`, `&&` hoặc `||` nên `liquibase update` vẫn chạy dù `pending.json` chưa lên Git; thêm ca commit thất bại vào `flex-jenkins/tests/database-state-git.test.sh` và ca không gọi `update` vào `flex-jenkins/tests/database-deploy.test.sh` per FR-017, spec §6 (partial)
- [X] T053 Xóa kèm volume ẩn danh (`docker rm -f -v`) khi dọn PostgreSQL tạm trong `flex-jenkins/pipelines/database/backup.sh` và `flex-jenkins/pipelines/database/ci.sh`, vì volume của bản khôi phục thử còn chứa dữ liệu người dùng và chiếm đĩa; thêm kiểm tra vào `flex-jenkins/tests/database-deploy.test.sh` per SEC-004, spec §16 (partial)
- [X] T054 Cho `parseChangesets` trong `flex-database/scripts/lint-migration.js` nhận mọi dạng header mà Liquibase chạy (có khoảng trắng sau `--`, không phân biệt hoa thường), để changeset đó được kiểm quy ước và không dùng nhờ `allow-destructive` của changeset đứng trước; thêm ca vào `flex-database/tests/lint-migration.test.js` per FR-008, FR-011 (partial)
- [X] T055 Bắt buộc phần mô tả của tên file là `snake_case` và sửa thông báo thành `YYYYMMDD_<ticket>_<mo_ta>.sql` trong `flex-database/scripts/validate-structure.js`, từ chối `-` trong mô tả ở `flex-database/scripts/scaffold.js`; thêm ca vào `flex-database/tests/validate-structure.test.js` per FR-011, US3/AC-011 (contradicts)
- [X] T056 Kiểm tên file repeatable trùng tên view, function, procedure hoặc trigger được tạo trong file, tại `flex-database/scripts/lint-migration.js`; thêm ca vào `flex-database/tests/lint-migration.test.js` per FR-011, plan: contract naming-and-structure (partial)
- [X] T057 Thêm `pipelines/database/db-container.sh` vào `paths` của `flex-jenkins/.github/workflows/database-ci.yml` vì `ci.sh` nạp file này per plan: thu hẹp `paths` theo file CI dùng (partial)
- [X] T058 Sửa tên môi trường cũ `TEST / STAGING` trong chú thích đầu `flex-database/Dockerfile` thành `dev`, `uat`, `prod` per BR-003, FR-010 (contradicts)

---

## Phase 11: Convergence

- [X] T059 Chỉ nhận file repeatable trực tiếp trong `repeatable/{views,functions,procedures,triggers}/` tại `flex-database/scripts/validate-structure.js`, và báo lỗi tại `flex-database/scripts/lint-migration.js` khi file không tạo đối tượng đúng loại của thư mục; thêm ca sai thư mục, `repeatable/tables/` và view trong `repeatable/functions/` vào `flex-database/tests/validate-structure.test.js` per FR-011, US3/AC-011 (partial)
- [X] T060 Từ chối trước khi kết nối khi thiếu `FLEX_DB_<ENV>_PORT` và nêu tên biến thiếu, thay cho cổng mặc định 5432 trong `flex-jenkins/pipelines/database/deploy.sh`; thêm ca thiếu port vào `flex-jenkins/tests/database-deploy.test.sh` per FR-003, plan: contract pipeline-interface (contradicts)
- [X] T061 Loại `databases/_template/README.md` khỏi `paths` của `flex-database/.github/workflows/database-ci.yml` để thay đổi chỉ gồm tài liệu không kích hoạt CI per FR-019, US5/AC-018 (partial)

---

## Phase 12: Convergence

- [X] T062 Báo lỗi kèm tên file khi file `repeatable/**/*.sql` có ở mốc đã triển khai bị xóa hoặc đổi tên, trong `validateHistory` của `flex-database/scripts/validate-structure.js`, vẫn cho sửa nội dung; thêm ca vào `flex-database/tests/validate-structure.test.js` per FR-007, US2/AC-007, BR-001 (partial)
- [X] T063 Bỏ cổng mặc định 5432 của `FLEX_DB_UAT_PORT` và `FLEX_DB_PROD_PORT` trong `flex-environment/docker-compose.infra.yml` để thiếu port thật sự bị `deploy.sh` từ chối; kiểm bằng `docker compose config --quiet` per FR-003, plan: contract pipeline-interface (partial)
- [X] T064 Nhận `CREATE [OR REPLACE] RECURSIVE VIEW` khi kiểm loại đối tượng và tên view trong `flex-database/scripts/lint-migration.js`; thêm ca vào `flex-database/tests/lint-migration.test.js` per FR-011 (partial)

---

## Phase 13: Convergence

- [X] T065 Báo lỗi kèm tên file và mã khi một changeset trong file `repeatable/**/*.sql` ở mốc đã triển khai không còn trong file hiện tại, bằng `parseChangesets` trong `validateHistory` của `flex-database/scripts/validate-structure.js`, vẫn cho sửa nội dung; thêm ca vào `flex-database/tests/validate-structure.test.js` per FR-007, US2/AC-007, BR-001 (partial)

---

## Phase 14: Convergence

- [X] T066 Kiểm `snake_case` cho tên cột khai báo trong `CREATE TABLE`, `ADD COLUMN` và `RENAME COLUMN` tại `flex-database/scripts/lint-migration.js` (giữ miễn trừ `releases/v1.0/`), thêm ca đạt và không đạt vào `flex-database/tests/lint-migration.test.js`, và sửa cột "Kiểm tự động" trong `flex-database/docs/conventions.md` cho khớp per FR-011, plan: contract naming-and-structure (partial)
