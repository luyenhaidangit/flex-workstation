# Tasks: Tự động hóa CI/CD cho các ứng dụng Flex

**Đầu vào**: Artifacts thiết kế từ `/specs/000057-automate-app-cicd/` (`spec.md`, `plan.md`, `data-model.md`, `contracts/`, `research.md`, `quickstart.md`)  
**Chế độ Spec**: Full  
**Test Gate**: Script và SQL có test tự động viết trước. Manifest, workflow và Argo CD không có khung test tự động, nên kiểm bằng `kubectl` dry-run và các kịch bản `quickstart.md` ở phase Vận hành.

## Format: `- [ ] T### [P?] [US#?] [OPS?] Mô tả hành động cụ thể kèm file path hoặc command`

- **`[P]`**: chạy song song được. **`[OPS]`**: cần server thật, credential, push hoặc thao tác của người dùng. **`[US#]`**: thuộc user story.

---

## Phase 1: Foundational (Blocking Prerequisites)

**Mục đích**: Argo CD tách được ba ứng dụng khỏi hạ tầng và đọc Git đủ nhanh.

- [X] T001 Sửa `flex-k8s/argocd/application.yaml`: thêm Application `flex-apps` cho các thư mục `flex-auth-service`, `flex-auth-db`, `flex-api-gateway`, `flex-microfrontend`, `flex-secret-store`; Application `flex` loại các thư mục này; cả hai chưa bật `automated`
- [X] T002 [P] Sửa `flex-k8s/argocd/install/kustomization.yaml`: đặt `timeout.reconciliation` 60 giây trong `argocd-cm` (NFR-003)
- [X] T003 [P] Sửa `flex-k8s/argocd/install-argocd.sh`: áp `argocd/platform/`, chờ CRD của ESO sẵn sàng rồi mới áp `argocd/application.yaml`; chạy lại nhiều lần vẫn an toàn

**Checkpoint**: `kubectl kustomize flex-k8s/argocd/install` render được, YAML hợp lệ.

---

## Phase 2: User Story 1 - Nhập bí mật một nơi, chủ động áp dụng (Priority: P1) MVP

**Goal**: OpenBao là nơi duy nhất nhập bí mật; giá trị tự về cụm, người vận hành khởi động lại ứng dụng trên Argo CD.  
**Independent Test**: Đổi một bí mật thử ở OpenBao; Secret đổi trong 5 phút, Pod không tự khởi động lại; bấm Restart trên Argo CD thì ứng dụng dùng giá trị mới (`quickstart.md` 1, 2, 3, 11, 13).

### Tests / Validation cho User Story 1
- [X] T004 [P] [US1] Viết `flex-environment/jenkins/tests/k3s-reader-secret.test.sh` với `kubectl` giả: tạo mới, cập nhật khi token đổi, không đổi thì không ghi, thiếu `kubectl` thì cảnh báo và không làm hỏng job, token không xuất hiện ở stdout, stderr hoặc tham số lệnh

### Implementation cho User Story 1
- [X] T005 [US1] Tạo `flex-environment/scripts/openbao/k3s-reader-secret.sh`: ghi token reader vào Secret `openbao-reader` (namespace `external-secrets`, tạo nếu chưa có) qua stdin (phụ thuộc T004)
- [X] T006 [US1] Sửa `flex-environment/scripts/openbao/openbao-sync.sh`: gọi `k3s-reader-secret.sh` sau vòng lặp tạo reader; lỗi ở bước này đánh dấu job thất bại nhưng vẫn gia hạn token (phụ thuộc T005)
- [X] T007 [P] [US1] Khai báo `auth-service db_password` và `notification smtp_username`, `smtp_password`, `recipient` trong `flex-environment/mounts/openbao/secrets.list`; thêm reader `external-secrets` chỉ đọc `auth-service,notification` trong `flex-environment/mounts/openbao/readers.list`
- [X] T008 [P] [US1] Tạo `flex-k8s/argocd/platform/external-secrets.yaml` (chart `3.0.0`, `ndots: 1`), có `resources.requests` và quyền tối thiểu
- [X] T009 [P] [US1] Tạo `flex-k8s/manifests/flex-secret-store/clustersecretstore.yaml`: store `openbao` dùng Secret `openbao-reader`, chỉ cho namespace `default` và `argocd`
- [X] T010 [P] [US1] Tạo `flex-k8s/manifests/flex-auth-service/externalsecret.yaml` và `flex-k8s/manifests/flex-api-gateway/externalsecret.yaml` theo `contracts/secret-contract.md`: làm mới 2 phút, khóa ký chung một nguồn, dùng `index` chặn giá trị ngắn hơn 32 hoặc 12 ký tự
- [X] T012 [US1] Kiểm template của T010 bằng chương trình Go tạm trong container `golang:1.24-alpine`, đối chiếu ESO thật ở T039: chuỗi rỗng, `CHANGE_ME` và 31 ký tự bị từ chối, 32 ký tự được nhận, thông báo lỗi không chứa giá trị (phụ thuộc T010)

**Definition of Done (US1)**: Test T004 và kiểm tra T012 đạt; không giá trị bí mật nào trong repo hoặc log.

---

## Phase 3: User Story 2 - Đưa code vào nhánh chính là lên dev (Priority: P1)

**Goal**: Merge vào `main` là phiên bản mới tự lên dev.  
**Independent Test**: Merge một thay đổi nhỏ ở từng ứng dụng, endpoint phiên bản trả đúng commit mới (`quickstart.md` 4, 5, 6, 12).

### Tests / Validation cho User Story 2
- [X] T013 [P] [US2] Viết `flex-k8s/tests/release.test.sh` cho `set-image.sh`: ghi đúng image và `flex.io/release-seq`, từ chối app lạ và tag sai mẫu, bỏ qua khi `seq` nhỏ hơn số đang ghi, chạy lại cùng tag không tạo thay đổi, không đổi dòng nào khác
- [X] T014 [P] [US2] Viết `flex-k8s/tests/auth-db-access.test.sh` với PostgreSQL 16 tạm: chạy SQL hai lần, đổi mật khẩu, quyền trên bảng mới do `flex_core_migrator` tạo, từ chối `CREATE TABLE`, `DROP TABLE` và truy cập `databasechangelog`; tự xóa container
- [X] T015 [P] [US2] Thêm `flex-auth-service/tests/Flex.Auth.UnitTests/VersionEndpointTests.cs`: action trả giá trị `APP_VERSION`, cho phép ẩn danh, thiếu biến thì trả `unknown`

### Implementation cho User Story 2
- [X] T016 [US2] Tạo `flex-k8s/scripts/release/set-image.sh` và `flex-k8s/scripts/release/push-image.sh` (commit, push, thử lại khi xung đột) (phụ thuộc T013)
- [X] T017 [US2] Tạo `flex-k8s/.github/workflows/app-build.yml` theo `contracts/release-contract.md`: chạy test, lỗi thì dừng trước khi build; build với `APP_VERSION=sha-<commit12>`; `publish` thì push (tag đã có thì bỏ qua build) và gọi `deploy.yml`
- [X] T018 [US2] Tạo `flex-k8s/.github/workflows/deploy.yml`: kiểm tra `app`, `tag`, image tồn tại; mỗi ứng dụng một nhóm `concurrency`, không hủy lượt đang chạy; gọi `set-image.sh`; commit nêu app, tag cũ, tag mới, nguồn, người kích hoạt; push xung đột thì thử lại tối đa 5 lần (phụ thuộc T016)
- [X] T019 [P] [US2] Thêm action `GetVersion` (`GET /api/auth/version`) vào `flex-auth-service/src/Flex.Auth/Controllers/AuthController.cs` và `ARG`/`ENV APP_VERSION` vào `flex-auth-service/Dockerfile` (phụ thuộc T015)
- [X] T020 [P] [US2] Thêm `GET /api/version` vào `flex-api-gateway/src/Flex.ApiGateway/Controllers/HomeController.cs`, route ẩn danh `auth-version` vào `flex-api-gateway/src/Flex.ApiGateway/yarp.json`, `ARG`/`ENV APP_VERSION` vào `flex-api-gateway/Dockerfile`
- [X] T021 [P] [US2] Sửa `flex-microfrontend/Dockerfile`: sinh `version.json` từ `APP_VERSION` sau bước `ng build`
- [X] T022 [P] [US2] Tạo `flex-auth-service/.github/workflows/release.yml`, `flex-api-gateway/.github/workflows/release.yml`, `flex-microfrontend/.github/workflows/release.yml`: chạy khi push `main`, bỏ qua `**.md` và `docs/**`, truyền đúng ba secret đã khai báo
- [X] T023 [US2] Tạo `flex-k8s/manifests/flex-auth-db/configmap.yaml` chứa SQL tạo role `flex_auth_app`, đồng bộ mật khẩu và cấp quyền theo `data-model.md` (phụ thuộc T014)
- [X] T024 [US2] Tạo `flex-k8s/manifests/flex-auth-db/externalsecret.yaml` (`flex-auth-db-secret`) và `flex-k8s/manifests/flex-auth-db/cronjob.yaml`: 2 phút một lần, `concurrencyPolicy: Forbid`, giữ ít lịch sử, nhãn `postgres-access`, không in mật khẩu (phụ thuộc T023)
- [X] T025 [US2] Sửa `flex-k8s/manifests/flex-auth-service/deployment.yaml`: thêm init container chờ `flex_auth_app` đăng nhập được `flex_core` (phụ thuộc T024)

**Definition of Done (US2)**: T013, T014, T015 đạt; Auth chỉ dùng `flex_auth_app`, không nhận mật khẩu quản trị database.

---

## Phase 4: User Story 3 - Bản lỗi không làm hỏng môi trường (Priority: P1)

**Goal**: Bản mới lỗi thì dev vẫn chạy bản cũ và người phụ trách được báo.  
**Independent Test**: Phát hành bản cố ý không khởi động; web không gián đoạn, tag cũ trở lại, có email (`quickstart.md` 7).

### Tests / Validation cho User Story 3
- [X] T026 [US3] Bổ sung `flex-k8s/tests/release.test.sh` cho `verify.sh` với máy chủ HTTP giả: đạt sau 5 lần liên tiếp, sai phiên bản, đăng nhập trả 5xx, hết giờ, trước đó có hoặc không có bản tốt (phụ thuộc T013)

### Implementation cho User Story 3
- [X] T027 [US3] Tạo `flex-k8s/scripts/release/verify.sh`: trong 5 phút, kiểm endpoint phiên bản và `POST /api/auth/login` trả 400 `INVALID_CREDENTIALS`; mã thoát khác nhau cho từng bước lỗi (phụ thuộc T026)
- [X] T028 [US3] Sửa `flex-k8s/.github/workflows/deploy.yml`: ghi nhận bản tốt trước khi triển khai, gọi `verify.sh`, không đạt thì commit lại tag cũ và kết thúc lỗi, phân biệt "đã quay về bản cũ" với "chưa có bản tốt"; tóm tắt nêu app, tag, bước lỗi, liên kết (phụ thuộc T018, T027)
- [X] T029 [P] [US3] Sửa `flex-k8s/argocd/install/kustomization.yaml`: bật notifications controller (`ndots: 1`), email SMTP, trigger `on-health-degraded` và `on-sync-failed` cho `flex-apps`, nội dung không chứa giá trị bí mật
- [X] T030 [P] [US3] Tạo `flex-k8s/argocd/notifications/externalsecret.yaml` (chỉ áp khi bật email, mặc định tắt): ghi tài khoản SMTP và người nhận vào `argocd-notifications-secret` bằng `creationPolicy: Merge`; `flex-k8s/argocd/install-argocd.sh` đọc người nhận rồi gắn vào `flex-apps` vì Argo CD không thay biến ở phần người nhận

**Definition of Done (US3)**: Test T026 đạt; mọi nhánh lỗi đều kết thúc đỏ và khai báo khớp bản đang chạy.

---

## Phase 5: User Story 4 - Phát hiện lỗi trước khi vào nhánh chính (Priority: P2)

**Goal**: PR tự chạy test và thử build.  
**Independent Test**: Mở PR có test hỏng; PR báo đỏ, dev không đổi (`quickstart.md` 8).

- [X] T031 [P] [US4] Tạo `flex-auth-service/.github/workflows/pr.yml`, `flex-api-gateway/.github/workflows/pr.yml`, `flex-microfrontend/.github/workflows/pr.yml`: `pull_request`, `permissions: contents: read`, `publish: false`, không truyền secret
- [X] T032 [US4] Kiểm bằng `grep -n "secrets" flex-auth-service/.github/workflows/pr.yml flex-api-gateway/.github/workflows/pr.yml flex-microfrontend/.github/workflows/pr.yml` không có kết quả, và các bước push, gọi triển khai trong `flex-k8s/.github/workflows/app-build.yml` chỉ chạy khi `publish` (phụ thuộc T031)

**Definition of Done (US4)**: PR không có đường nào chạm bí mật hoặc phát hành.

---

## Phase 6: User Story 5 - Quay lại phiên bản cũ có chủ đích (Priority: P2)

**Goal**: Chọn một tag cũ và dev chạy đúng gói đó.  
**Independent Test**: Chạy `deploy.yml` với tag liền trước, `source=manual` (`quickstart.md` 9).

- [X] T033 [US5] Bổ sung `flex-k8s/tests/release.test.sh`: `source=manual` nhận tag cũ và giữ nguyên `flex.io/release-seq`; sau đó `ci` với số lớn hơn vẫn triển khai được (phụ thuộc T026)
- [X] T034 [US5] Hoàn thiện nhánh `manual` trong `flex-k8s/scripts/release/set-image.sh` (phụ thuộc T033)

**Definition of Done (US5)**: Quay lại không build lại image, lịch sử ghi người chọn.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T035 [P] Cập nhật `flex-k8s/README.md` và `flex-k8s/AGENTS.md`: luồng mới thay các bước tay, cách quay lại bản cũ, ngoại lệ Helm chart, `flex-apps` tự đồng bộ, sửa tay khẩn cấp phải đưa lại vào Git, migration lên trước và tương thích bản liền trước, chỉ `dev` tự triển khai, bảng "đổi khóa nào, khởi động lại ứng dụng nào" theo `contracts/secret-contract.md` và cách bấm Restart trên Argo CD, đổi khóa ký làm hết hiệu lực phiên, mật khẩu admin đầu chỉ có tác dụng một lần
- [X] T036 [P] Cập nhật mục OpenBao trong `flex-environment/SETUP_SERVER.md`: khóa mới, reader `external-secrets`, Secret `openbao-reader`
- [X] T037 [P] Cập nhật `core/architecture/system-map.md` §5: Auth dùng `flex_core` với role `flex_auth_app`; ứng dụng triển khai qua GitHub Actions và Argo CD
- [X] T038 Chạy toàn bộ mục Validation Commands; rà diff của sáu repo để chắc không có token, mật khẩu, connection string thật và không script nào in giá trị bí mật

---

## Phase Vận hành

T039 nên chạy trước khi viết T008, T009, T010: nếu ESO không đạt thì dừng, chuyển sang phương án dự phòng R2 và cập nhật plan.

- [X] T039 [OPS] Spike trên server: cài ESO `3.0.0` vào namespace thử, dùng token chỉ đọc, đọc một secret thử ở OpenBao. Bằng chứng: `Ready=True`; giá trị ngắn hoặc store sai địa chỉ thì `Ready=False` và Secret cũ giữ nguyên; lỗi không lộ giá trị; RAM của ESO qua `kubectl top pods`. Xong thì gỡ toàn bộ phần thử [Bằng chứng: đạt với OpenBao 2.4.0 tạm trong cụm; giá trị đúng Ready=True, giá trị ngắn hoặc store sai địa chỉ thì Ready=False và giữ Secret cũ; log không lộ giá trị; ESO khoảng 40Mi; đã gỡ sạch, 2026-12-27]
- [ ] T040 [OPS] Push `flex-environment`, chờ `common/openbao-sync` đạt, điền `db_password` ở OpenBao (ba khóa `notification` chỉ khi bật email). Bằng chứng: job xanh; `kubectl -n external-secrets get secret openbao-reader` tồn tại; reader bị từ chối khi đọc `flex/postgres`
- [ ] T041 [OPS] Tạo token Docker Hub và fine-grained token chỉ trên `flex-k8s` (thử quyền `Actions: Read and write`), thêm `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `DEPLOY_DISPATCH_TOKEN` vào ba repo ứng dụng; bật nhận email khi workflow lỗi. Bằng chứng: `gh secret list` hoặc màn hình cài đặt thấy đủ tên
- [ ] T042 [OPS] Push `flex-k8s`, chạy `bash argocd/install-argocd.sh` trên server. Bằng chứng: ESO `Running` (notifications chỉ khi bật email); `kubectl get externalsecret -A` đều `Ready=True`; RAM còn trống trên 500 MB
- [ ] T043 [OPS] Mở PR ở ba repo ứng dụng. Bằng chứng: PR chạy test và thử build; một PR cố ý hỏng test báo đỏ và không có image mới (`quickstart.md` 8). Spec FE hỏng từ trước thì báo người dùng quyết định
- [ ] T044 [OPS] Merge ba PR để có image, ghi ba tag vào `flex-k8s/manifests/<app>/deployment.yaml` trong một commit, bật `automated` (`prune` và `selfHeal` tắt) cho `flex-apps` trong `flex-k8s/argocd/application.yaml` rồi áp, chạy `deploy.yml` cho từng ứng dụng. Bằng chứng: ba lượt xanh, ba endpoint trả đúng tag
- [ ] T045 [OPS] Chạy `quickstart.md` 1, 2, 3, 4, 5, 6, 10, 11, 12, 13, đo thời gian phát hành và thời gian nhận bí mật. Bằng chứng: kết quả từng kịch bản, phát hành trong 15 phút (FE 20 phút), bí mật về cụm trong 5 phút, ứng dụng dùng giá trị mới trong 5 phút sau khi Restart
- [ ] T046 [OPS] Chạy `quickstart.md` 7 và 9. Bằng chứng: gọi web liên tục không lỗi, bản lỗi quay về trong 5 phút, nhận được email của GitHub, tag cũ chạy lại không build
- [ ] T047 [OPS] Gỡ hai job `flex-api-gateway`, `flex-auth-service` trong `flex-jenkins/job-dsl/misa.groovy`, xóa `flex-api-gateway/Jenkinsfile` và `flex-auth-service/Jenkinsfile`, rồi push (phụ thuộc T045, T046). Bằng chứng: Seed Job xanh, hai job không còn, `flex-ai-gateway` còn nguyên

---

## Yêu cầu hoãn

- Không có

---

## Validation Commands

- **Build**: `kubectl kustomize flex-k8s/argocd/install >/dev/null && kubectl apply --dry-run=client -R -f flex-k8s/manifests/` (cần CRD của ESO); build image do `pr.yml` chạy trên GitHub vì server không đủ RAM
- **Tests**: `bash flex-environment/jenkins/tests/k3s-reader-secret.test.sh`; `bash flex-k8s/tests/release.test.sh`; `bash flex-k8s/tests/auth-db-access.test.sh`; `dotnet test flex-auth-service/Flex.Auth.sln` (chạy trên GitHub Actions, máy này chưa cài `dotnet`); `bash -n` cho mọi script mới hoặc sửa
- **Quickstart / Smoke check**: `curl -s https://flex.luyenhaidangit.pro/version.json`, sau đó các kịch bản trong `quickstart.md`

---

## Traceability Matrix

| Nguồn (`MVP` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR`) | Covered by Task IDs |
|---|---|
| MVP-001 | T017, T018, T022 |
| MVP-002 | T017, T018, T022, T044 |
| MVP-003 | T007, T008, T009, T010 |
| MVP-004 | T026, T027, T028, T029 |
| MVP-005 | T014, T023, T024, T025 |
| MVP-006 | T031, T032, T043 |
| US-001 / AC-001 | T005, T006, T009, T010, T042, T045 |
| US-001 / AC-002 | T010, T035, T045 |
| US-001 / AC-003 | T010, T012, T039, T045 |
| US-001 / AC-004 | T029, T039, T045 |
| US-002 / AC-005 | T018, T022, T044, T045 |
| US-002 / AC-006 | T017, T043 |
| US-002 / AC-007 | T018, T019, T020, T021, T045 |
| US-002 / AC-008 | T022, T045 |
| US-002 / AC-009 | T024, T025, T045 |
| US-003 / AC-010 | T026, T027, T028, T046 |
| US-003 / AC-011 | T026, T028 |
| US-003 / AC-012 | T028, T029, T041, T046 |
| US-004 / AC-013 | T031, T043 |
| US-004 / AC-014 | T031, T032 |
| US-005 / AC-015 | T033, T034, T046 |
| FR-001 | T005, T006, T007, T008, T009, T010 |
| FR-002 | T008, T010, T035, T045 |
| FR-003 | T010 |
| FR-004 | T010, T012, T039 |
| FR-005 | T029, T039, T045 |
| FR-006 | T022, T045 |
| FR-007 | T017, T043 |
| FR-008 | T017, T019, T020, T021 |
| FR-009 | T017, T034, T046 |
| FR-010 | T001, T016, T018 |
| FR-011 | T001, T018, T044 |
| FR-012 | T014, T023, T024, T025 |
| FR-013 | T026, T027 |
| FR-014 | T028, T046 |
| FR-015 | T028, T029, T030, T041 |
| FR-016 | T013, T016, T018 |
| FR-017 | T031, T043 |
| FR-018 | T031, T032 |
| FR-019 | T033, T034, T046 |
| BR-001 | T018, T035 |
| BR-002 | T035 |
| BR-003 | T035 |
| BR-004 | T035 |
| BR-005 | T035 |
| BR-006 | T001, T035, T044 |
| BR-007 | T035, T045 |
| BR-008 | T035, T045 |
| SEC-001 | T013, T018 |
| SEC-002 | T004, T012, T038 |
| SEC-003 | T007, T008, T009, T040, T041 |
| SEC-004 | T014, T023, T045 |
| NFR-001 | T045 |
| NFR-002 | T010, T024, T045 |
| NFR-003 | T002, T027, T046 |
| NFR-004 | T017, T039, T042 |
| SC-001 | T045 |
| SC-002 | T045 |
| SC-003 | T046 |
| SC-004 | T045 |
| SC-005 | T045 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: Foundational → US1 → US2 → US3 → US4, US5 → Polish → Vận hành. Riêng T039 nên chạy sớm nhất.
- **File dùng chung, làm tuần tự**: `deploy.yml` (T018, T028); `release.test.sh` (T013, T026, T033); `set-image.sh` (T016, T034); `argocd/install/kustomization.yaml` (T002, T029).
- **Chạy song song được**: T002 và T003; T004, T007, T008, T009, T010; T013, T014, T015; T019, T020, T021, T022; T029 và T030; T035, T036, T037.

<!-- plan-hash: 8b243abb2959 -->

## Phase 8: Convergence

- [X] T048 CRITICAL: Thay mật khẩu dạng chữ trong `flex-auth-service/src/Flex.Auth/appsettings.json` và `flex-auth-service/src/Flex.Auth/appsettings.Development.json` bằng placeholder, ghi cách nạp giá trị khi chạy local, không in giá trị cũ; hỏi người dùng mật khẩu đó có dùng lại ở nơi khác không per Constitution III, SEC-002 (contradicts)
- [X] T049 Rút ngắn đường phát hiện lỗi và quay về trong `flex-k8s/scripts/release/verify.sh` và `flex-k8s/.github/workflows/deploy.yml` để tổng thời gian không quá 5 phút, thêm ca kiểm vào `flex-k8s/tests/release.test.sh`; nếu không đạt được vì bản tốt cũng cần hơn 3 phút thì dừng và hỏi người dùng về việc đổi NFR-003 per NFR-003 (contradicts)
- [X] T050 Thêm `queue: max` vào `concurrency` của `flex-k8s/.github/workflows/deploy.yml` để lượt đang chờ không bị hủy per FR-016 (partial)
- [X] T051 Sửa `flex-k8s/restart.sh` để không áp các thư mục do `flex-apps` quản lý từ clone local, cập nhật `flex-k8s/AGENTS.md` và `flex-k8s/README.md` theo đó per FR-010, BR-006 (partial)
- [X] T052 Cập nhật trạng thái "chưa triển khai" đã cũ trong `flex-k8s/README.md` và `core/architecture/system-map.md` §5 per plan: tài liệu vận hành (contradicts)
- [X] T053 Sửa bước trả lại tag trong `flex-k8s/.github/workflows/deploy.yml` để ưu tiên phiên bản đang chạy trước khi triển khai, và thử lại khi đọc phiên bản bằng `flex-k8s/scripts/release/verify.sh --current` per FR-014 (partial)
- [X] T054 Bổ sung vào mục đổi bí mật của `flex-k8s/README.md`: chờ cả `flex-auth-service-secret` và `flex-auth-db-secret` đồng bộ rồi mới Restart Auth per BR-008, NFR-002 (partial)
- [X] T055 Sửa tên job thành `common/openbao-sync` trong `flex-environment/SETUP_SERVER.md` và bỏ "Poll 5p" trong `flex-environment/mounts/nginx/html/runbook/cicd/index.html` per plan: tài liệu vận hành (contradicts)
- [X] T056 Đổi ví dụ trong `flex-k8s/set-secret.sh` sang Secret không do ESO quản lý per plan: secret-contract (contradicts)

## Phase 9: Convergence

- [X] T057 Đưa `src/app/core/interceptors/http.interceptor.spec.ts` vào `include` của target `test` trong `flex-microfrontend/angular.json` và chạy đạt cùng các spec hiện có per FR-007 (partial)
- [X] T058 Sửa `flex-k8s/restart.sh` để tên có dấu `/` ở cuối cũng bị từ chối, thêm ca kiểm vào `flex-k8s/tests/release.test.sh`, và sửa mục "Cấu trúc" của `flex-k8s/README.md` không còn hướng dẫn `kubectl apply` cho thư mục của `flex-apps` per FR-010, BR-006 (partial)
- [X] T059 Cập nhật hai dòng PostgreSQL đã cũ trong `core/architecture/system-map.md` §5 (PostgreSQL trong k3s đã chạy; database riêng của Auth đã thay bằng `flex_core`) per plan: tài liệu vận hành (contradicts)
- [X] T060 Đổi `infra/openbao-sync` và `infra/k8s-secret-sync` thành `common/...` ở mọi chỗ còn lại trong `flex-environment`, `flex-k8s` và `core/architecture/c4-deployment.md`, sửa mô tả lúc job tự chạy trong `flex-environment/mounts/openbao/readers.list` per plan: tài liệu vận hành (contradicts)
