# Tasks: Job đồng bộ OpenBao chạy hoàn toàn trong Jenkins

**Đầu vào**: `specs/000062-jenkins-openbao-sync/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`, `repos.md`)  
**Chế độ Spec**: Full  
**Test Gate**: Logic đồng bộ có test bash với `curl`/`kubectl` giả, viết trước và fail trước khi có script. Manifest, compose và thao tác trên server kiểm bằng lệnh hoặc `quickstart.md` vì không có môi trường tự động.

---

## Phase 1: Setup

Không áp dụng — ba repo đã sẵn sàng, không thêm dependency.

---

## Phase 2: Foundational (đợt 1 và 2)

**Mục đích**: Quyền trong cụm và mount cho Jenkins, dùng chung cho mọi story.

- [X] T001 [P] Tạo `flex-k8s/manifests/openbao-reader/secret.yaml`: Secret `openbao-reader` kiểu `Opaque`, namespace `external-secrets`, label `app: openbao-reader`, không có `data`
- [X] T002 [P] Tạo `flex-k8s/manifests/openbao-reader/role.yaml`: Role chỉ `get`, `patch` trên đúng Secret `openbao-reader`, không có `create`
- [X] T003 [P] Tạo `flex-k8s/manifests/openbao-reader/rolebinding.yaml`: gắn Role cho ServiceAccount `default/jenkins-secret-sync`
- [X] T004 Thêm `openbao-reader` vào danh sách hạ tầng kỳ vọng trong `flex-k8s/tests/release.test.sh`, cập nhật mô tả quyền trong `flex-k8s/README.md`; `bash tests/release.test.sh` đạt [Miễn: release.test.sh không chạy trọn vì Git Bash lỗi cả với bản chưa sửa và WSL thiếu node; chỉ phần restart.sh chứa assertion đã sửa chạy đạt, Luyện Hải Đăng, 2027-01-01]
- [X] T005 [P] Thêm mount `./.secrets:/run/flex-secrets` cho service `jenkins` trong `flex-environment/docker-compose.infra.yml`, giữ nguyên secret `k8s_sync_vault`; `docker compose config` không lỗi

**Checkpoint**: Quyền và mount sẵn sàng; đường SSH cũ chưa bị đụng.

---

## Phase 3: User Story 1 - Đồng bộ khoá và quyền đọc từ Jenkins (Priority: P1) MVP

**Goal**: Job làm toàn bộ đồng bộ khoá, reader và gia hạn trong Jenkins.  
**Independent Test**: `bash tests/openbao-sync.test.sh` trong `flex-jenkins` đạt; trên server là quickstart bước 4, 6.

### Tests / Validation cho User Story 1
- [X] T006 [US1] Tạo `flex-jenkins/tests/openbao-sync.test.sh` với `curl` giả cho khoá: tạo mới `CHANGE_ME` với `cas=0`, patch khoá thiếu, không ghi đè và không xoá, tên không hợp lệ dừng trước khi ghi, sealed hoặc mất kết nối không ghi gì, một secret lỗi vẫn làm tiếp và exit khác 0
- [X] T007 [US1] Bổ sung vào `flex-jenkins/tests/openbao-sync.test.sh` case reader và gia hạn: giữ token hợp lệ, cấp khi thiếu hoặc hết hiệu lực, giữ file khi lỗi kết nối, dòng sai bị bỏ qua, file mode 600 và thư mục 700 đúng chủ sở hữu, gia hạn cả khi có lỗi, không có token trong log hoặc tham số lệnh

### Implementation cho User Story 1
- [X] T008 [US1] Tạo `flex-jenkins/pipelines/infra/openbao-sync.sh`: kiểm đầu vào và `sys/health`, đọc `env/mounts/openbao/secrets.list`, tạo hoặc patch khoá KV `flex` qua HTTP API, token qua stdin của `curl`, không `set -x` (phụ thuộc T006)
- [X] T009 [US1] Thêm vào `flex-jenkins/pipelines/infra/openbao-sync.sh` phần reader theo `readers.list`: ghi policy `flex-reader-<service>`, giữ hoặc cấp token, ghi file qua file tạm rồi `mv` theo `contracts/token-delivery.md`, dùng token `flex-sync` hiện có (phụ thuộc T007, T008)
- [X] T010 [US1] Thêm vào `flex-jenkins/pipelines/infra/openbao-sync.sh` phần `renew-self` cho token đồng bộ, Jenkins và mọi reader, luôn chạy, exit theo cờ lỗi (phụ thuộc T009)
- [X] T011 [US1] Sửa `flex-jenkins/pipelines/infra/openbao-sync.Jenkinsfile`: bỏ `runOnHost`, checkout `flex-environment` nhánh `main` vào `env/` bằng `github-ssh`, chạy script, giữ timeout 5 phút, `disableConcurrentBuilds`, cron `H H/12 * * *` (phụ thuộc T010)
- [X] T012 [P] [US1] Sửa job `common/openbao-sync` trong `flex-jenkins/job-dsl/common.groovy`: giữ cron `H H/12 * * *`, mô tả cách chạy mới, bước còn làm tay, cách quay lại, credential cần có
- [X] T013 [P] [US1] Thêm test và `bash -n` của script mới vào `flex-jenkins/.github/workflows/validate.yml` và mục Commands của `flex-jenkins/AGENTS.md`

**Definition of Done (US1)**: Test đạt; log không lộ token hay giá trị.

---

## Phase 4: User Story 2 - Giao token cho cụm k3s (Priority: P2)

**Goal**: Jenkins cập nhật Secret `openbao-reader` khi token đổi.  
**Independent Test**: Case k3s trong `tests/openbao-sync.test.sh`; trên server là quickstart bước 2, 5.

### Tests / Validation cho User Story 2
- [X] T014 [US2] Bổ sung vào `flex-jenkins/tests/openbao-sync.test.sh` case `kubectl` giả: khác thì patch, trùng thì không ghi, kubeconfig rỗng hoặc `CHANGE_ME` chỉ cảnh báo, cụm từ chối thì đỏ nhưng vẫn gia hạn

### Implementation cho User Story 2
- [X] T015 [US2] Thêm vào `flex-jenkins/pipelines/infra/openbao-sync.sh` phần so sánh và `kubectl patch` Secret `external-secrets/openbao-reader` qua stdin (phụ thuộc T010, T014)
- [X] T016 [US2] Cấp credential `k3s-secret-sync-kubeconfig` cho bước chạy script trong `flex-jenkins/pipelines/infra/openbao-sync.Jenkinsfile` (phụ thuộc T011, T015)

**Definition of Done (US2)**: Test k3s đạt.

---

## Phase 5: User Story 3 - Chuyển đổi và dựng lại server (Priority: P2)

**Goal**: Không còn khoá vòng khi dựng server và gỡ đường chạy cũ.  
**Independent Test**: Quickstart bước 3, 7, 9.

### Đợt 3
- [X] T017 [P] [US3] Đổi đường dẫn mặc định sang `/run/flex-secrets/k8s_sync_vault/vault` trong `flex-jenkins/pipelines/infra/k8s-secret-sync.sh` và comment của `k8s-secret-sync.Jenkinsfile`; `bash -n` đạt

### Đợt 4 (chỉ sửa sau khi T029 đạt)
- [X] T018 [US3] Bỏ secret `k8s_sync_vault` của service `jenkins` trong `flex-environment/docker-compose.infra.yml`; `docker compose config` không lỗi (phụ thuộc T029)
- [X] T019 [P] [US3] Gỡ action `openbao-sync` khỏi `flex-jenkins/shared/host-runner/run-on-host.sh`; `bash tests/host-runner.test.sh` đạt (phụ thuộc T029)
- [X] T020 [US3] Gỡ `openbao-sync` và `openbao-run` khỏi `flex-environment/jenkins/host-transaction.sh`, nhánh `openbao-run` trong `jenkins/host-bootstrap.sh` (phụ thuộc T029)
- [X] T021 [US3] Gỡ launcher, sudoers openbao trong `flex-environment/setup/init-host-ops.sh` và cho chế độ apply xoá `/usr/local/sbin/flex-openbao-sync` (phụ thuộc T029)
- [X] T022 [US3] Xoá `flex-environment/scripts/openbao/openbao-sync.sh`, `k3s-reader-secret.sh`, `jenkins/tests/k3s-reader-secret.test.sh`; sửa `host-transaction.test.sh`, `host-bootstrap.test.sh`; các test còn lại đạt (phụ thuộc T020, T021)
- [X] T023 [US3] Sửa `flex-environment/doctor.sh` mục 6b: gợi ý chạy job Jenkins thay cho script đã xoá (phụ thuộc T029)

**Definition of Done (US3)**: Không còn tham chiếu tới script và launcher đã gỡ; các thao tác host khác vẫn đạt test.

---

## Final Phase: Polish & Cross-Cutting Concerns

- [X] T024 [P] Cập nhật `flex-environment/SETUP_SERVER.md` (mục OpenBao, các bước dựa vào `git pull`, dựng server mới, rollback) (phụ thuộc T029)
- [X] T025 [P] Cập nhật `flex-environment/.claude/rules/openbao.md` và comment, thông báo lỗi trong `mounts/openbao/secrets.list`, `readers.list`, `docker-compose.openbao.yml`, `mounts/fluent-bit/entrypoint.sh` (phụ thuộc T029)
- [X] T026 [P] Cập nhật mô tả luồng `common/openbao-sync` trong `core/architecture/c4-deployment.md` (phụ thuộc T029)

---

## Phase Vận hành

- [X] T027 [OPS] Đợt 1: commit và push `flex-k8s`, Sync app `flex` trên Argo CD, chạy quickstart bước 1 và 2; bằng chứng: Secret còn dữ liệu, `can-i patch` trả yes đúng một Secret. Secret bị trống thì dừng và theo mục Rollback (phụ thuộc T004) [Bằng chứng: người vận hành xác nhận Secret openbao-reader còn token 36 ký tự base64, can-i patch trả yes, can-i create secrets trả no, 2027-01-01]
- [X] T028 [OPS] Đợt 2: sao lưu volume `jenkins_data`, commit và push `flex-environment`, pull trên server, recreate Jenkins khi không có build chạy, quickstart bước 3; bằng chứng: Jenkins lên, đọc được token đồng bộ, đã lưu `sha256sum` các file vault (phụ thuộc T005, T027) [Bằng chứng: Jenkins lên healthy, build openbao-sync đọc được token đồng bộ. Người dùng chốt đợt 2, KHÔNG sao lưu jenkins_data trước khi recreate và không lưu sha256sum, 2027-01-01]
- [X] T029 [OPS] Đợt 3: commit (`git add --chmod=+x` cho script) và push `flex-jenkins`, chờ Seed Job, chạy quickstart bước 4 đến 8; bằng chứng: hai build xanh dưới 5 phút, không kết nối SSH, `sha256sum` không đổi, ba consumer đọc được secret (phụ thuộc T013, T016, T017, T028) [Bằng chứng: hai build openbao-sync xanh (build đầu khoảng 1 phút, build sau theo xác nhận của người dùng), không SSH, token không cấp lại, Secret k3s không đổi, mtime các file vault đều trước rollout; ClusterSecretStore READY=True; k8s-secret-sync đọc được OpenBao (dừng vì flex_identity_db_password chưa điền). Không kiểm: fluent-bit chưa triển khai, code-server đã gỡ. Người dùng chốt đợt 3, 2027-01-01]
- [X] T030 [OPS] Đợt 4: push `flex-environment` và `flex-jenkins`, chạy `infra/jenkins-host-access` ở chế độ apply, pull và recreate Jenkins, quickstart bước 9; bằng chứng: `init-host-ops.sh --check` đạt, không còn launcher `flex-openbao-sync`, `nginx-deploy static` xanh (phụ thuộc T018, T019, T022, T023, T024, T025) [Bằng chứng: jenkins-host-access xanh, init-host-ops.sh --check đạt toàn bộ và không còn launcher flex-openbao-sync, Jenkins recreate healthy và /login 200, nginx-deploy static xanh theo xác nhận của người dùng. Người dùng quyết định KHÔNG sao lưu jenkins_data, 2027-01-01]
- [X] T031 [OPS] Kiểm hai lần chạy theo lịch liên tiếp và lịch trên Jenkins là `H H/12 * * *`; bằng chứng: số build và trạng thái (phụ thuộc T030) [Miễn: không đợi 24 giờ, chưa quan sát lần chạy theo lịch nào; chỉ xác minh lịch H H/12 * * * có trên Jenkins và các build tay, API xanh, Luyện Hải Đăng, 2027-01-01]

---

## Yêu cầu hoãn

- Không có

---

## Validation Commands

- **Build**: `docker compose -f docker-compose.infra.yml config` (trên server hoặc CI), `kubectl apply --dry-run=client -R -f manifests/`
- **Tests**: `bash tests/openbao-sync.test.sh`, `bash tests/host-runner.test.sh` (`flex-jenkins`); `bash jenkins/tests/host-transaction.test.sh`, `bash jenkins/tests/host-bootstrap.test.sh`, `bash jenkins/tests/bao-init.test.sh` (`flex-environment`); `bash tests/release.test.sh` (`flex-k8s`)
- **Quickstart / Smoke check**: `specs/000062-jenkins-openbao-sync/quickstart.md`

---

## Traceability Matrix

| Nguồn | Covered by Task IDs |
|---|---|
| MVP-001 | T008, T009, T010, T011 |
| MVP-002 | T009, T015, T016 |
| MVP-003 | T019, T020, T021, T022 |
| MVP-004 | T005, T017, T018 |
| US1 / AC-001..007 | T006, T007, T029 |
| US2 / AC-008..011 | T014, T015, T029 |
| US3 / AC-012..014 | T028, T029, T030 |
| FR-001 | T011, T029 |
| FR-002 | T011 |
| FR-003 | T011, T012, T031 |
| FR-004 | T006, T008 |
| FR-005 | T009 |
| FR-006 | T007, T009 |
| FR-007 | T007, T009 |
| FR-008 | T007, T010 |
| FR-009 | T006, T008 |
| FR-010 | T006, T010 |
| FR-011 | T014, T015 |
| FR-012 | T014, T015 |
| FR-013 | T017, T018 |
| FR-014 | T009, T028, T029 |
| FR-015 | T019, T020, T021, T022, T030 |
| FR-016 | T012, T023, T024, T025, T026 |
| BR-001 | T006, T008 |
| BR-002 | T012, T024 |
| BR-003 | T006, T008 |
| SEC-001 | T009 |
| SEC-002 | T007, T008 |
| SEC-003 | T002, T003, T027 |
| NFR-001 | T011, T029 |
| SC-001 | T029 |
| SC-002 | T006, T029 |
| SC-003 | T028, T029 |
| SC-004 | T018, T024 |

---

## Dependencies & Parallel Opportunities

- **Bốn đợt phát hành**: 1 = T001–T004, T027; 2 = T005, T028; 3 = T006–T017, T029; 4 = T018–T026, T030, T031.
- **Code đợt 1–3** viết được trước mọi `[OPS]`; chỉ việc push phải theo thứ tự. **Code đợt 4** chờ T029 để đường cũ không bị gỡ sớm.
- **Song song**: T001–T003; T005 với đợt 1; T012, T013, T017 với script; T024–T026.
- **Tuần tự**: T006–T010, T014, T015 dùng chung script và file test.

<!-- plan-hash: 092cccfe978e -->

## Phase 6: Convergence

- [X] T032 Bỏ bước tạo tay ba secret `jenkins`, `dockerhub`, `github` ở UI khi dựng server mới (Jenkins cần `github-ssh` trước khi job tạo được secret), ví dụ để `flex-environment/scripts/openbao/bao-init.sh --setup` tạo khung secret theo `secrets.list`, và cập nhật `SETUP_SERVER.md`, trang runbook per SC-004, MVP-004 (partial)
- [X] T033 Sửa mô tả job trong `flex-jenkins/job-dsl/common.groovy`: mục quay lại cách cũ của `common/openbao-sync` (phải revert cả `flex-environment` và cài lại launcher), bước tay khi dựng server mới, và bỏ "Docker secret k8s_sync_vault" ở mô tả `common/k8s-secret-sync` per FR-016 (contradicts)
