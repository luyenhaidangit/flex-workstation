# Tasks: Chọn bản phát hành database bằng phiên bản bất biến

**Đầu vào**: `spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`  
**Chế độ Spec**: Full  
**Test Gate**: Test bash viết fail trước khi code; phần chỉ chạy được trên Jenkins thật kiểm ở phase Vận hành.

---

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T001 Thêm ca test cho `publish_release` vào `flex-jenkins/tests/database-state-git.test.sh`: phiên bản `<releaseVersion>-<7 ký tự commit>`; cùng `imageDigest`, `schemaHash`, `postgresImage` thì dùng lại, không ghi đè; khác nội dung thì `-r2`, `-r3`; phiên bản bị nơi khác ghi giữa chừng thì dừng
- [X] T002 Thêm hàm `publish_release` vào `flex-jenkins/pipelines/database/state-git.sh`: ghi `releases/<version>/release.json` (thêm `artifactVersion`, `createdAt`) và `schema.sql`, cập nhật `ci/last-ci.json` trong một commit; `bash tests/database-state-git.test.sh` thoát 0 (phụ thuộc T001)

**Checkpoint**: State repo lưu được bản phát hành bất biến.

---

## Phase 3: User Story 1 - Chọn đúng bản phát hành (Priority: P1) MVP

**Goal**: Chọn một phiên bản trong danh sách và triển khai đúng nội dung đã kiểm thử.  
**Independent Test**: `bash tests/database-deploy.test.sh` cho ca chọn phiên bản; trên Jenkins theo `quickstart.md` mục 1 và 4.

### Tests
- [X] T003 [US1] Đổi `flex-jenkins/tests/database-deploy.test.sh` sang chọn bằng phiên bản; thêm ca phiên bản sai dạng, không tồn tại, `commit` không khớp `shortSha`, sai `schemaHash`, sai digest đều bị từ chối trước khi gọi `psql`

### Implementation
- [X] T004 [US1] Sửa `flex-jenkins/pipelines/database/prepare-release.sh`: lấy `releases/<version>/` từ state repo, kiểm tra theo `data-model.md` (dạng phiên bản, commit, schema, digest) (phụ thuộc T002, T003)
- [X] T005 [US1] Sửa `flex-jenkins/pipelines/database/deploy.sh`: dùng `ARTIFACT_VERSION` thay `RELEASE_BUILD` trong kiểm tra gói, `report`, `pending.json` và mọi thông báo `CI_BUILD`; giữ `ciBuild` làm metadata; vẫn đọc được mốc cũ thiếu `artifactVersion` (phụ thuộc T004)
- [X] T006 [US1] Sửa `flex-jenkins/pipelines/database/ci.sh`: gọi `publish_release`; điều kiện thoát sớm yêu cầu `last-ci.json` có `artifactVersion`; chỉ ghi `release/artifact-version.txt` khi phát hành bản mới; mọi lần đạt (kể cả thoát sớm) ghi 20 bản mới nhất vào `$JENKINS_HOME/flex-database/artifacts.txt`; bỏ thông báo `CI_BUILD` (phụ thuộc T002)
- [X] T007 [US1] Sửa `flex-jenkins/pipelines/database/deploy.Jenkinsfile`: bỏ khối `parameters` và `copyArtifacts`; phiên bản = `PINNED_VERSION` nếu có, ngược lại `ARTIFACT_VERSION`; cấp `db-state-git-ssh` cho stage lấy bản; ghi phiên bản vào `displayName`, thông báo phê duyệt và `jenkins-build.json` (phụ thuộc T004)
- [X] T008 [US1] Sửa `flex-jenkins/job-dsl/database.groovy`: thay `CI_BUILD` bằng `ARTIFACT_VERSION` (Active Choices đọc `artifacts.txt`, dòng đầu `:selected`, fallback sandbox trả mục báo lỗi), thêm `PINNED_VERSION`, cập nhật mô tả hai job
- [X] T009 [P] [US1] Thêm `uno-choice:2.8.12` vào `flex-environment/mounts/jenkins/plugins/plugins.txt`

**Definition of Done (US1)**: Test deploy xanh; không còn `CI_BUILD` làm khóa chọn.

---

## Phase 4: User Story 3 - Một lượt chạy có cổng phê duyệt (Priority: P1)

**Goal**: Xem trước, phê duyệt, áp dụng trên cùng một bản trong một lượt.  
**Independent Test**: `bash tests/database-deploy.test.sh` cho ca phê duyệt, promotion, gói sửa.

### Tests
- [X] T010 [US3] Thêm vào `flex-jenkins/tests/database-deploy.test.sh`: promotion theo `verified/<version>.json` (bản `-r2` chưa xác minh ở dev bị uat từ chối dù cùng digest); `RESUME` chỉ nhận gói có commit hậu duệ, số build không quyết định; lịch sử đổi sau xem trước thì từ chối (phụ thuộc T003, T005)

### Implementation
- [X] T011 [US3] Sửa `flex-jenkins/pipelines/database/deploy.sh`: khóa `verified/<version>.json`; thay so sánh số build ở `RESUME` bằng `git merge-base --is-ancestor` trên repo `flex-database` (phụ thuộc T010)
- [X] T012 [US3] Đặt `MODE` mặc định `UPDATE` (thứ tự `UPDATE`, `PREVIEW`, `RECONCILE`, `RESUME`) trong `flex-jenkins/job-dsl/database.groovy`; giữ stage `Phê duyệt` timeout 15 phút và điều kiện hiện có trong `deploy.Jenkinsfile` (phụ thuộc T008)

**Definition of Done (US3)**: Từ chối hoặc hết hạn không đổi database; test xanh.

---

## Phase 5: User Story 2 - Dev nhận bản mới tự động (Priority: P2)

**Goal**: Bản mới đạt kiểm thử trên `main` tự lên dev.  
**Independent Test**: Guard trong `validate.yml` chạy đạt; trên Jenkins theo `quickstart.md` mục 2 và 3.

- [X] T013 [US2] Đổi bước "Enforce CI does not trigger CD" trong `flex-jenkins/.github/workflows/validate.yml`: cho phép gọi deploy nhưng fail nếu `ci.Jenkinsfile` chứa `'uat'` hoặc `'prod'`
- [X] T014 [US2] Sửa `flex-jenkins/pipelines/database/ci.Jenkinsfile`: bỏ `copyArtifactPermission`; thêm stage "Triển khai dev" chạy khi có `release/artifact-version.txt` và commit database là đỉnh `origin/main`, gọi `/database/flex-database-deploy` (`wait: false`, `ENVIRONMENT=dev`, `MODE=UPDATE`, `PINNED_VERSION`, `BACKUP=false`); đặt `displayName` theo phiên bản (phụ thuộc T006, T013)
- [X] T015 [P] [US2] Nới quy định "NEVER để job CI tự động gọi job CD" trong `flex-jenkins/AGENTS.md`: chỉ cho deploy `dev`, uat và prod vẫn do người vận hành
- [X] T016 [P] [US2] Sửa câu "không tự động gọi deploy" trong `flex-database/AGENTS.md`: workflow chỉ gọi CI; CI tự triển khai dev

**Definition of Done (US2)**: CI chỉ có đường gọi deploy tới dev.

---

## Final Phase: Polish & Cross-Cutting Concerns

- [X] T017 [P] Cập nhật `flex-jenkins/docs/database-deployment.md`: chọn phiên bản, `PINNED_VERSION`, auto-deploy dev, bảng xử lý lỗi không còn `CI_BUILD`, duyệt script dropdown kèm cách nhận biết khi chưa duyệt
- [X] T018 [P] Cập nhật cấu trúc trong `flex-database-state/README.md` theo `data-model.md`
- [X] T019 Chạy trong `flex-jenkins`: `bash -n pipelines/database/*.sh`, `bash tests/database-state-git.test.sh`, `bash tests/database-deploy.test.sh`, `bash tests/host-runner.test.sh`; rà log test không có mật khẩu; `grep -rn CI_BUILD pipelines job-dsl docs` không còn kết quả [Miễn: host-runner.test.sh lỗi sẵn trước feature và không liên quan; các lệnh còn lại đã đạt, Luyện Hải Đăng, 2026-12-26]

---

## Phase Vận hành

- [X] T020 [OPS] Kiểm tra state repo không có `pending.json`; commit và push `flex-environment`, rồi `docker compose -f docker-compose.infra.yml up -d --build jenkins` khi không có job đang chạy; bằng chứng: Jenkins healthy, plugin `uno-choice` 2.8.12 đã nạp [Bằng chứng: flex-environment đã push, Jenkins healthy, uno-choice 2.8.12 đã nạp, image cũ giữ ở flex/jenkins-rollback:pre-000056, 2026-12-26]
- [X] T021 [OPS] Đối chiếu cú pháp `activeChoiceParam` tại Job DSL API viewer của Jenkins, sửa `job-dsl/database.groovy` nếu lệch; commit và push `flex-jenkins`; bằng chứng: workflow `validate` và Seed Job đạt, CI đạt và phát hành bản đầu tiên (phụ thuộc T020) [Bằng chứng: flex-jenkins 99a4a5a đã push, cú pháp khớp Job DSL đã cài, workflow validate đạt, Seed Job 114 đạt, CI 303 phát hành 1.0.0.1-e6e7aa1 và deploy dev 14 đạt, 2026-12-26]
- [X] T022 [OPS] Duyệt script ở Manage Jenkins → In-process Script Approval; sau lượt deploy dev đầu tiên chạy lại Seed Job; bằng chứng: form deploy đủ 5 tham số, dropdown chọn sẵn bản mới nhất (phụ thuộc T021) [Bằng chứng: hai script đã duyệt, Seed Job 115 chạy sau deploy 14, form đủ 5 tham số và chọn sẵn 1.0.0.1-e6e7aa1, 2026-12-26]
- [X] T023 [OPS] Chạy `quickstart.md` mục 2, 3, 4 và một lượt `RECONCILE` trên dev để thử duyệt và từ chối duyệt; bằng chứng: số build, phiên bản, `last-success.json` của dev có `artifactVersion` (phụ thuộc T022) [Bằng chứng: CI 304 và 305, lần 305 existing và không gọi deploy, deploy 16 từ chối phiên bản không tồn tại trước khi kết nối, deploy 17 hết hạn phê duyệt và không đổi mốc, deploy 18 RECONCILE được admin duyệt, mốc 1.0.0.1-b3c0655 có approvedBy, 2026-12-26]
- [X] T024 [OPS] Commit và push `flex-database-state`, `flex-database`, rồi artifact spec ở workstation; bằng chứng: `git status` sạch, `origin/main` khớp [Bằng chứng: flex-database-state, flex-database và spec ở workstation đã push lên origin/main, 2026-12-26]

---

## Yêu cầu hoãn

- Không có

---

## Validation Commands

- **Build**: `bash -n pipelines/database/*.sh` (trong `flex-jenkins`)
- **Tests**: `bash tests/database-state-git.test.sh && bash tests/database-deploy.test.sh`
- **Quickstart / Smoke check**: `quickstart.md` trên Jenkins thật

---

## Traceability Matrix

| Nguồn | Covered by Task IDs |
|---|---|
| MVP-001 | T001, T002, T004, T005 |
| MVP-002 | T006, T008, T009 |
| MVP-003 | T013, T014 |
| MVP-004 | T011, T012 |
| US-001 / AC-001 | T008, T022 |
| US-002 / AC-004, AC-005, AC-006 | T014, T023 |
| US-003 / AC-007, AC-008, AC-009 | T010, T012, T023 |
| FR-001 | T001, T002, T006 |
| FR-002 | T001, T002 |
| FR-003 | T003, T004 |
| FR-004 | T006, T007, T008 |
| FR-005 | T014 |
| FR-006 | T013, T014 |
| FR-007 | T007, T012 |
| FR-008 | T012, T023 |
| FR-009 | T012, T023 |
| BR-001 | T010, T011 |
| BR-002 | T010, T011 |
| BR-003 | T001, T002 |
| SEC-001 | T008, T019, T022 |
| NFR-001 | T003, T005 |
| SC-001 | T008, T022 |
| SC-002 | T014, T023 |
| SC-003 | T003, T004 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự**: Foundational → US1 → US3 → US2 → Polish → Vận hành. US2 đứng sau vì cần US1; US3 sửa chung file với US1 nên làm tuần tự.
- **Song song**: T009; T015 với T016; T017 với T018.

<!-- plan-hash: 34b82e10004d -->

---

## Phase 6: Convergence

- [X] T025 Bảo đảm bản đã phát hành nhưng chưa được gọi deploy `dev` không bị bỏ sót: CI hỏng sau khi `publish_release` rồi chạy lại sẽ thoát sớm và không trigger; commit chỉ sửa tài liệu làm commit đang build không còn là đỉnh `main` nên bỏ deploy, trong `flex-jenkins/pipelines/database/ci.sh` và `ci.Jenkinsfile`, kèm test, per FR-005 (partial)
- [X] T026 Ghi cách dùng `PINNED_VERSION` để đối soát hoặc promote bản cũ hơn 20 bản trong danh sách, trong `flex-jenkins/docs/database-deployment.md` và mô tả job ở `job-dsl/database.groovy` (đang yêu cầu để trống), per FR-004 (partial)
- [X] T027 Sửa `write_release_catalog` trong `flex-jenkins/pipelines/database/state-git.sh` để sắp xếp một lần trên mọi bản (`find -exec ... +` chia lô khi quá nhiều file) kèm test, per plan: DEC-003 (partial)
- [X] T028 Thêm ca test vào `flex-jenkins/tests/database-deploy.test.sh` cho mốc `last-success.json` và `pending.json` định dạng cũ thiếu `artifactVersion`, per NFR-001 (partial)

---

## Phase 7: Convergence

- [X] T029 Thống nhất quy tắc tự triển khai `dev` trong `spec.md` (AC-005), `plan.md` (luồng lỗi "Thoát sớm không trigger") và `quickstart.md` mục 3 với hành vi của T025: "bản mới" là bản chưa được xác minh ở `dev`, per AC-005 (contradicts)
- [X] T030 Ghi trong `contracts/pipeline-interface.md` rằng người vận hành được dùng `PINNED_VERSION` cho bản cũ ngoài danh sách, per contract: tham số deploy (contradicts)
- [X] T031 Đặt tên build theo phiên bản cả khi CI thoát sớm mà vẫn gọi deploy `dev` trong `flex-jenkins/pipelines/database/ci.Jenkinsfile`, per contract: `flex-database-ci` (partial)

---

## Phase 8: Convergence

- [X] T032 Ghi trong `contracts/pipeline-interface.md` rằng tên build CI chỉ kèm phiên bản khi lượt đó phát hành hoặc gọi deploy, per contract: `flex-database-ci` (partial)
