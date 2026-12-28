---
description: "Danh sách task đưa dịch vụ quản lý AI Agent lên môi trường dev"
---

# Tasks: Đưa dịch vụ quản lý AI Agent lên môi trường dev

**Đầu vào**: Artifacts thiết kế từ `/specs/000059-deploy-agent-service/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`, `repos.md`)  
**Chế độ Spec**: Full  
**Test Gate**: Mỗi rủi ro trong `plan.md` có test tự động viết trước khi code, hoặc bước kiểm chứng bằng lệnh hay thao tác trên dev kèm bằng chứng.

## Format: `- [ ] T### [P?] [US#?] [OPS?] Mô tả kèm file path hoặc command`

- **`[P]`**: chạy song song được trong cùng phase (khác file, không chờ nhau).
- **`[OPS]`**: chạm server, credential, push hoặc cần người dùng thao tác. Chạy xong ghi `[Bằng chứng: kết quả, ngày]` cùng dòng.
- **Chia commit ở `flex-k8s`**: phần chung (T012, T016, T020, T021, T028) vào commit thứ nhất; phần đăng ký Agent (mọi file còn lại) vào commit thứ hai, vì hai phần được push ở hai thời điểm (`research.md` R8).

---

## Phase 1: Setup (Shared Infrastructure)

**Mục đích**: Khai báo khóa và cách đóng gói.

- [X] T001 [P] Thêm vào `flex-environment/mounts/openbao/secrets.list` các dòng `agent-service db_password`, `agent-service token_encryption_key`, `auth-service release_check_password` và sửa chú thích `github_actions` (thêm repo `flex-agent-service`, nêu `release_check_password` chép sang `RELEASE_CHECK_PASSWORD` của `flex-k8s`); thêm `agent-service` vào dòng `external-secrets` của `flex-environment/mounts/openbao/readers.list`
- [X] T002 [P] Tạo `flex-agent-service/Dockerfile` (theo mẫu Auth: alpine 9.0, `USER $APP_UID`, cổng 8080, `APP_VERSION`) và `flex-agent-service/.dockerignore` (loại `bin`, `obj`, `logs`, `.git`, `.env`, `appsettings.Development.json`, `appsettings.Local.json`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Mục đích**: Endpoint, quyền database và manifest mà cả ba story cần.

- [X] T003 [P] Viết test `flex-agent-service/tests/Flex.Agent.Tests/Api/ServiceEndpointTests.cs`: khi chưa đăng nhập, `GET /health` trả 200 và `GET /api/v1/agents/version` trả `{"version": ...}` đúng giá trị `APP_VERSION`, thiếu biến thì `unknown`
- [X] T004 Thêm `MapGet("/health")` ẩn danh, không gọi database, vào `UseInfrastructure` của `flex-agent-service/src/Flex.Agent.Api/Extensions/ApplicationExtensions.cs` và action `GetVersion` `[AllowAnonymous]` vào `flex-agent-service/src/Flex.Agent.Api/Controllers/AgentsController.cs` (phụ thuộc T003)
- [X] T005 [P] Chỉ giữ sink Console trong `flex-agent-service/src/Flex.Agent.Api/serilog.json`; tạo `flex-agent-service/src/Flex.Agent.Api/serilog.Development.json` chứa sink Http và File, đặt sink theo tên khóa để hai file không trộn theo chỉ số
- [X] T006 [P] Viết test `flex-k8s/tests/agent-db-access.test.sh` theo mẫu `auth-db-access.test.sh`: đọc ghi được 8 bảng Agent, chạy lại không lỗi, đổi mật khẩu có hiệu lực, thiếu một bảng thì quyền cũ giữ nguyên; bị từ chối với `SELECT` trên `users`, hai bảng lịch sử Liquibase, `CREATE TABLE`, `ALTER TABLE`, `TRUNCATE`; mật khẩu không có trong log PostgreSQL
- [X] T007 Tạo `flex-k8s/manifests/flex-agent-db/configmap.yaml` (role `flex_agent_app`, `REVOKE` rồi `GRANT` DML trên đúng 8 bảng trong một transaction), `cronjob.yaml` (2 phút một lần, theo mẫu `flex-auth-db`) và `externalsecret.yaml` (`flex-agent-db-secret`, tối thiểu 12 ký tự) (phụ thuộc T006)
- [X] T008 [P] Tạo `flex-k8s/manifests/flex-agent-service/configmap.yaml` (`Production`, issuer, audience, Redis `127.0.0.1:6379,abortConnect=false,connectTimeout=1000`, `Ai__Ollama__BaseUrl` trỏ `127.0.0.1`), `service.yaml` (`ClusterIP` cổng 8080) và `networkpolicy.yaml` (chỉ nhận từ `flex-api-gateway`)
- [X] T009 [P] Tạo `flex-k8s/manifests/flex-agent-service/externalsecret.yaml`: chuỗi kết nối với role `flex_agent_app` (tối thiểu 12 ký tự), khóa JWT đọc từ `auth-service/jwt_secret_key` (tối thiểu 32), khóa mã hóa từ `agent-service/token_encryption_key` (tối thiểu 64)
- [X] T010 [P] Tạo `flex-k8s/manifests/flex-agent-service/deployment.yaml` theo mẫu Auth: 1 replica, nhãn `postgres-access`, init container chờ `flex_agent_app` đăng nhập được, request 128Mi, limit 320Mi, ba probe `/health`, annotation `flex.io/release-seq: "1"`, tag tạm `sha-000000000000`

**Checkpoint**: Dịch vụ có đủ mô tả để chạy trong cụm; bắt đầu từng story.

---

## Phase 3: User Story 1 - Quản lý Agent trên web dev (Priority: P1) MVP

**Goal**: Yêu cầu từ web dev tới được dịch vụ Agent, kể cả ảnh 2 MB, và phần quản lý chạy được khi kênh chưa mở.  
**Independent Test**: Chạy image với PostgreSQL tạm và không có Redis: tạo Agent có ảnh gần 2 MB, đọc lại, sửa, phát hành, ngừng, kích hoạt lại, xóa đều thành công; kết nối kênh trả lỗi.

### Implementation cho User Story 1

- [X] T011 [P] [US1] Đổi `Address` của cluster `agent-service` thành `http://flex-agent-service:8080/` trong `flex-api-gateway/src/Flex.ApiGateway/yarp.json`; giữ nguyên `yarp.Development.json`
- [X] T012 [P] [US1] Thêm `client_max_body_size 4m;` vào `location /api/` của `flex-k8s/manifests/nginx/configmap.yaml`, kiểm cú pháp bằng `nginx -t` trong container cùng phiên bản image của `manifests/nginx/deployment.yaml`
- [X] T013 [P] [US1] Thêm request "Phiên bản dịch vụ Agent" (`GET {{agentBaseUrl}}/api/v1/agents/version`, không cần token) vào nhóm "Flex Agent Service - Agents" của `flex.postman_collection.json`

### Tests / Validation cho User Story 1

- [X] T014 [US1] Chạy `quickstart.md` 7 bằng `docker build` và `docker run` trên image từ `flex-agent-service/Dockerfile` với cấu hình của T008, PostgreSQL tạm có schema `flex_core`, tài khoản tạo bằng SQL của T007, không có Redis: đủ thao tác ở Independent Test đạt, kết nối kênh trả lỗi và không báo thành công, trò chuyện trả 500 (research R5); dừng rồi bật lại PostgreSQL thì dịch vụ tự hoạt động lại. Dùng lệnh thay cho test tự động vì cần image và PostgreSQL thật (phụ thuộc T002, T004, T007) [Bằng chứng: chạy trên server dev, các thao tác Agent và khôi phục database đạt, kết nối kênh và trò chuyện trả 500, 2026-12-28]

**Definition of Done (US1)**: Independent Test đạt; bộ test Agent hiện có vẫn xanh.

---

## Phase 4: User Story 2 - Không lộ bí mật và dữ liệu (Priority: P1)

**Goal**: Image không chứa giá trị nhạy cảm và mọi dữ liệu Agent cần đăng nhập.  
**Independent Test**: `check-image.sh` trả 0 với image Agent và trả 1 với image có giá trị giả; test duyệt endpoint báo 401 cho mọi endpoint ngoài danh sách ẩn danh.

### Tests / Validation cho User Story 2

- [X] T015 [P] [US2] Viết test `flex-agent-service/tests/Flex.Agent.Tests/Api/EndpointAuthorizationTests.cs`: duyệt `EndpointDataSource`, tập endpoint ẩn danh đúng bằng danh sách trong `contracts/release-contract.md`; `GET /api/channels/instagram/connections` không token trả 401; token ký bằng khóa khác trả 401
- [X] T016 [P] [US2] Viết test `flex-k8s/tests/check-image.test.sh`: image sạch trả 0; giá trị giả sinh lúc chạy ở JSON lồng nhau, chuỗi kết nối có mật khẩu, biến môi trường và file `.pem` trong `/app` đều trả 1, in tên khóa hoặc file và không in giá trị; chuỗi rỗng và `CHANGE_ME` được chấp nhận; sai tham số trả 2

### Implementation cho User Story 2

- [X] T017 [US2] Đặt `FallbackPolicy` yêu cầu đăng nhập tại `AddAuthorization` trong `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs` (phụ thuộc T015)
- [X] T018 [P] [US2] Thêm `[AllowAnonymous]` cho action `Callback` của `flex-agent-service/src/Flex.Agent.Api/Controllers/FacebookController.cs`, `flex-agent-service/src/Flex.Agent.Api/Controllers/HomeController.cs` và `flex-agent-service/src/Flex.Agent.Api/Channels/Instagram/InstagramWebhookController.cs`
- [X] T019 [US2] Để trống mọi khóa nhạy cảm nêu ở `contracts/secret-contract.md` trong `flex-agent-service/src/Flex.Agent.Api/appsettings.json` và `appsettings.Example.json`; cấp giá trị test sinh lúc chạy qua `ApiFactory` trong `flex-agent-service/tests/Flex.Agent.Tests/Agents/AgentAuthorizationTests.cs`. Kiểm `appsettings.Development.json` trên máy có đủ tên khóa, không in giá trị, và báo người dùng khóa còn thiếu
- [X] T020 [US2] Tạo `flex-k8s/scripts/release/check-image.sh` theo mã thoát và quy tắc ở `contracts/release-contract.md`, gắn quyền thực thi bằng `git add --chmod=+x` (phụ thuộc T016)
- [X] T021 [US2] Sửa job `image` của `flex-k8s/.github/workflows/app-build.yml`: thêm input `check_image` mặc định `false`; build với `load: true`, lấy script từ `flex-k8s` ở `main` sau khi build, kiểm tra khi `check_image` bật, rồi mới `docker push` đúng image đó khi `publish`; `publish: false` không đăng nhập Docker Hub (phụ thuộc T020)
- [X] T022 [US2] Kiểm `flex-k8s/.github/workflows/app-build.yml` theo từng tổ hợp `publish` và `check_image`: bước push luôn đứng sau bước kiểm tra, vi phạm làm job dừng trước khi push, tag đã có trên Docker Hub thì bỏ qua build như cũ. Đọc và đối chiếu bằng tay vì workflow chỉ chạy được trên GitHub; lượt chạy thật là T039 và T040
- [X] T023 [US2] Chạy `bash flex-k8s/scripts/release/check-image.sh` với image Agent build ở máy (`quickstart.md` 6), kết quả mã thoát 0 (phụ thuộc T014, T019, T020)

**Definition of Done (US2)**: Independent Test đạt; không còn giá trị nhạy cảm trong phiên bản hiện hành của `flex-agent-service`.

---

## Phase 5: User Story 3 - Phát hành dịch vụ Agent tự động và an toàn (Priority: P1)

**Goal**: Agent là ứng dụng thứ tư của luồng phát hành, được xác nhận bằng phiên đăng nhập thật và tự quay về bản cũ.  
**Independent Test**: `bash flex-k8s/tests/release.test.sh` đạt với bốn ứng dụng, gồm trường hợp Agent trả 401 thì trả lại tag cũ.

### Tests / Validation cho User Story 3

- [X] T024 [P] [US3] Viết test `flex-auth-service/tests/Flex.Auth.UnitTests/ReleaseCheckAccountServiceTests.cs`: không cấu hình mật khẩu thì bỏ qua; chưa có tài khoản thì tạo không vai trò; mật khẩu khớp thì không ghi; mật khẩu khác thì cập nhật; log không chứa mật khẩu hay hash
- [X] T025 [P] [US3] Mở rộng `flex-k8s/tests/release.test.sh`: vòng lặp gồm `flex-agent-service`; máy chủ giả thêm `/api/v1/agents/version`, đăng nhập `release-check` và `/api/v1/agents`; phủ đạt, 401, 500, đăng nhập kiểm tra bị từ chối, thiếu `RELEASE_CHECK_PASSWORD`, chưa có bản tốt, quay về bản cũ; đầu ra không chứa mật khẩu hay token; `restart.sh` từ chối `flex-agent-service` và `flex-agent-db`

### Implementation cho User Story 3

- [X] T026 [US3] Thêm `UpdatePasswordHashAsync` vào `flex-auth-service/src/Flex.Auth/Repositories/Interfaces/IUserRepository.cs` và lớp `UserRepository`; bổ sung phương thức này cho `FakeUserRepository` trong `flex-auth-service/tests/Flex.Auth.UnitTests/BootstrapAdminServiceTests.cs`
- [X] T027 [US3] Tạo `flex-auth-service/src/Flex.Auth/Models/Users/ReleaseCheckOptions.cs` và `flex-auth-service/src/Flex.Auth/Services/ReleaseCheckAccountService.cs` theo bảng trạng thái ở `data-model.md` (phụ thuộc T024, T026)
- [X] T028 [P] [US3] Tạo `flex-k8s/manifests/flex-auth-service/release-check-externalsecret.yaml` (`flex-auth-release-check-secret`, tối thiểu 12 ký tự) và thêm `secretRef` `optional: true` vào `envFrom` của `flex-k8s/manifests/flex-auth-service/deployment.yaml`
- [X] T029 [US3] Đăng ký `ReleaseCheckAccountService` trong `flex-auth-service/src/Flex.Auth/Extensions/ServiceExtensions.cs` và gọi sau bước tạo admin trong `flex-auth-service/src/Flex.Auth/Program.cs`, với khối bắt lỗi riêng để Auth vẫn khởi động (phụ thuộc T027)
- [X] T030 [US3] Thêm `flex-agent-service` vào `flex-k8s/scripts/release/set-image.sh` và `flex-k8s/scripts/release/verify.sh`; trong `verify.sh` thêm bước đăng nhập `release-check` rồi `GET /api/v1/agents` cần 200, sai 6 lần liên tiếp thoát mã 11, không in token hay mật khẩu (phụ thuộc T025)
- [X] T031 [P] [US3] Thêm `flex-agent-service` vào lựa chọn của `flex-k8s/.github/workflows/deploy.yml`; dừng ở "Kiểm tra đầu vào" khi ứng dụng này thiếu `RELEASE_CHECK_PASSWORD`; chỉ truyền secret cho bước kiểm tra bản mới và bước trả lại tag cũ
- [X] T032 [P] [US3] Thêm `flex-agent-service/*` và `flex-agent-db/*` vào cả `exclude` và `include` trong `flex-k8s/argocd/application.yaml`
- [X] T033 [P] [US3] Tạo `flex-agent-service/.github/workflows/pr.yml` (`publish: false`, `check_image: true`, không truyền secret) và `flex-agent-service/.github/workflows/release.yml` (`push` vào `main`, bỏ qua `**.md` và `docs/**`, `publish: true`, `check_image: true`, ba secret)

**Definition of Done (US3)**: Independent Test đạt; test của Auth xanh; ba ứng dụng cũ kiểm tra như trước.

---

## Final Phase: Polish & Cross-Cutting Concerns

- [X] T034 [P] Cập nhật `flex-k8s/README.md` và `flex-k8s/AGENTS.md`: bốn ứng dụng, đường xem phiên bản Agent, quyền `flex_agent_app` và việc thêm bảng mới vào danh sách, bảng "Đổi bí mật" (đổi khóa JWT thì khởi động lại Auth, Gateway và Agent cùng lúc rồi chạy lại *Deploy dev* với tag đang chạy), cách bỏ dịch vụ Agent
- [X] T035 [P] Cập nhật `core/architecture/system-map.md` §5 (dòng `flex_core`, `agentdb`) và `core/architecture/c4-containers.md` (Agent dùng `flex_core`) theo thiết kế; ghi trạng thái triển khai đúng thực tế lúc sửa
- [X] T036 Chạy toàn bộ `Validation Commands` bên dưới và rà diff của năm repo: không có mật khẩu, token hay khóa thật; dòng log mới không ghi dữ liệu ở danh mục cấm trong `plan.md`

---

## Phase Vận hành

Làm theo đúng thứ tự; bước trước chưa đạt thì dừng (BR-001). Mỗi lần push cần người dùng cho phép.

- [X] T037 [OPS] Push `flex-environment`, chờ job Jenkins `common/openbao-sync`. Bằng chứng: job xanh, OpenBao có ba khóa mới [Bằng chứng: push 6e23414, job build 11 SUCCESS, tạo db_password, token_encryption_key, release_check_password (CHANGE_ME), 2026-12-28]
- [X] T038 [OPS] Người dùng nhập `db_password`, `release_check_password` ở OpenBao (để `token_encryption_key` còn `CHANGE_ME` tới T041); thêm `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `DEPLOY_DISPATCH_TOKEN` vào repo GitHub `flex-agent-service` và `RELEASE_CHECK_PASSWORD` vào `flex-k8s`; đặt lại App Secret ở Meta; đổi mật khẩu Redis và database cũ, hoặc xác nhận máy chủ đó đã bỏ. Bằng chứng: `gh secret list` có đủ tên, người dùng xác nhận từng giá trị cũ đã thay [Bằng chứng: người vận hành xác nhận đã điền OpenBao, đặt lại App Secret Meta, đổi mật khẩu máy chủ cũ; kiểm được tên 4 secret ở GitHub, không đọc giá trị, 2026-12-28]
- [X] T039 [OPS] Push commit thứ nhất của `flex-k8s`, trên server chạy `bash restart.sh nginx`; sau đó push `flex-auth-service`. Bằng chứng: web và đăng nhập hoạt động, *Deploy dev* của Auth thành công, log Auth báo đã tạo `release-check` [Bằng chứng: flex-k8s 5522044, nginx rollout đạt, web 200, Deploy dev Auth sha-09441ea4eab2 thành công, log "ReleaseCheck: created account release-check", 2026-12-28]
- [X] T040 [OPS] Push `flex-agent-service`. Bằng chứng: bước kiểm tra image đạt trước bước push, image `sha-<12>` có trên Docker Hub; bước gọi triển khai báo đỏ là dự kiến (R8) [Bằng chứng: e84c45d, image sha-e84c45d37403 qua kiểm tra và đã công bố, gọi triển khai lỗi HTTP 422 app chưa được phép (dự kiến), 2026-12-28]
- [X] T041 [OPS] Kiểm `free -m` còn ít nhất 700 MB; ghi tag của T040 vào `flex-k8s/manifests/flex-agent-service/deployment.yaml`, push commit thứ hai, chạy `kubectl apply --dry-run=server -R -f manifests/` rồi `kubectl apply -n argocd -f argocd/application.yaml`. Ghi nhận ExternalSecret đỏ và Pod chưa chạy khi `token_encryption_key` còn `CHANGE_ME`, rồi người dùng nhập giá trị thật. Bằng chứng: `quickstart.md` 9 và 10, CronJob hoàn tất, Pod Agent `Ready`, đăng nhập web vẫn được [Bằng chứng: RAM khả dụng 1153 MB, application.yaml đã áp, ExternalSecret SecretSynced, Pod Agent 1/1 Running, 2026-12-28] [Miễn: quickstart 10 không quan sát được vì giá trị thật đã điền trước lần đồng bộ đầu, Luyện Hải Đăng, 2026-12-28]
- [X] T042 [OPS] Push `flex-api-gateway`, rồi chạy *Deploy dev* cho Agent với tag của T041, `source=manual`. Bằng chứng: cả hai lượt thành công, `quickstart.md` 11 và 12 đạt [Bằng chứng: Gateway 5bedaff triển khai thành công; Deploy dev Agent manual run 52259120300 đạt, đọc được danh sách Agent; 2 đường không token trả 401, 2026-12-28]
- [X] T043 [OPS] Push ba commit có sẵn của `flex-microfrontend`, chỉ sau khi T042 đạt. Bằng chứng: *Deploy dev* của giao diện thành công, `quickstart.md` 13 và 14 đạt trên web dev [Bằng chứng: flex-microfrontend 78321e8, Deploy dev thành công; người vận hành xác nhận đạt trên web dev, ảnh chụp danh sách có 1 Agent kèm ảnh đại diện, trạng thái Đã phát hành, 2026-12-28]
- [X] T044 [OPS] Phát hành một thay đổi nhỏ của `flex-agent-service` qua PR, rồi chọn lại tag cũ (`quickstart.md` 15, 17). Bằng chứng: PR không tạo image, bản mới lên trong 15 phút không cần vào server, tag cũ chạy lại không build [Bằng chứng: PR flex-agent-service #1 không push image; merge 09:01:51Z, sha-351303eff17b lên dev trước 09:06:06Z không vào server; Deploy dev manual run 52262663282 chạy lại sha-e84c45d37403, không build, 2026-12-28]
- [X] T045 [OPS] Phát hành một bản Agent cố ý không khởi động được, gọi web liên tục, sau đó hoàn tác commit (`quickstart.md` 16). Bằng chứng: trở về bản cũ trong 5 phút, có email, thao tác Agent không gián đoạn quá 1 phút [Bằng chứng: sha-66ab8588f58d không khởi động, Deploy dev run 52266073543 trả về sha-e84c45d37403 sau 3 phút 44 giây; 5/220 lần gọi web lỗi, đợt dài nhất 32 giây; revert 4c32953 đã chạy trên dev; người dùng xác nhận nhận email, 2026-12-28]
- [X] T046 [OPS] Theo dõi 24 giờ sau T043 (`quickstart.md` 18). Bằng chứng: không có `OOMKilled`, RAM còn lại, đăng nhập vẫn được; cập nhật trạng thái đã triển khai trong `core/architecture/system-map.md` [Miễn: bỏ theo dõi 24 giờ theo quyết định của người dùng, chưa kiểm OOMKilled, RAM và đăng nhập sau 24 giờ, Luyện Hải Đăng, 2026-12-28]

---

## Yêu cầu hoãn

- Không có

---

## Validation Commands

- **Build**: `docker build -t flex-agent-service:local flex-agent-service`; `dotnet build flex-api-gateway/Flex.ApiGateway.sln`
- **Tests**: `dotnet test flex-agent-service/Flex.Agent.sln`; `dotnet test flex-auth-service/Flex.Auth.sln`; `bash flex-k8s/tests/release.test.sh`; cần Docker: `bash flex-k8s/tests/check-image.test.sh`, `bash flex-k8s/tests/agent-db-access.test.sh`, `bash flex-k8s/tests/auth-db-access.test.sh`; `bash -n` cho mọi script mới hoặc sửa; `node --test tests/*.test.js`
- **Quickstart / Smoke check**: `bash flex-k8s/scripts/release/check-image.sh flex-agent-service:local`; sau khi triển khai: `curl -s https://flex.luyenhaidangit.pro/api/v1/agents/version` và các kịch bản trong `quickstart.md`. Kiểm manifest bằng `kubectl` cần API server nên nằm ở T041

---

## Traceability Matrix

| Nguồn | Covered by Task IDs |
|---|---|
| MVP-001 | T002, T025, T030, T031, T032, T033, T044, T045 |
| MVP-002 | T004, T008, T010, T011, T012, T042, T043 |
| MVP-003 | T001, T006, T007, T009, T037, T038, T041 |
| MVP-004 | T016, T019, T020, T021, T023, T038 |
| MVP-005 | T015, T017, T018, T042 |
| MVP-006 | T043 |
| US-001 / FR-001 / AC-001 / AC-002 / BR-004 | T008, T010, T011, T014, T043 |
| FR-002 / AC-003 | T012, T014, T039, T043 |
| FR-003 / AC-004 | T008, T014, T043 |
| FR-004 / BR-001 / AC-011 | T025, T041, T042, T043 |
| US-002 / FR-005 / AC-008 | T001, T009, T038, T041 |
| FR-006 / AC-005 / AC-006 | T016, T020, T021, T022, T023, T040 |
| FR-007 | T019, T038 |
| FR-008 / SEC-001 / AC-007 | T015, T017, T018, T042 |
| US-003 / FR-009 / AC-009 | T025, T030, T031, T032, T033, T044 |
| FR-010 | T003, T004, T024, T026, T027, T028, T029, T030, T039, T042 |
| FR-011 / AC-010 | T025, T030, T045 |
| FR-012 / AC-012 | T021, T033, T044 |
| FR-013 / AC-013 | T025, T031, T044 |
| BR-002 / SEC-003 | T006, T007 |
| BR-003 | T009, T034 |
| SEC-002 | T005, T019, T020, T024, T025, T036 |
| SEC-004 | T008 |
| NFR-001 | T044, T045 |
| NFR-002 | T010, T041, T046 |
| NFR-003 | T010, T045 |
| SC-001 | T043 |
| SC-002 | T044 |
| SC-003 | T023, T040 |
| SC-004 | T015 |
| SC-005 | T046 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: `Setup` → `Foundational` → `US1` → `US2` → `US3` → `Polish` → `Vận hành`. US3 không phụ thuộc mã của US1; US2 dùng lại image của T014 ở T023.
- **Cơ hội chạy song song (`[P]`)**: T001 và T002; trong Foundational: T003, T005, T006, T008, T009, T010; US1: T011, T012, T013; US2: T015, T016, T018; US3: T024, T025, T028, T031, T032, T033.
- **File nhiều task cùng chạm**: `ServiceExtensions.cs` của Agent chỉ T017 sửa, của Auth chỉ T029 sửa. `deployment.yaml` của Agent do T010 tạo, T041 chỉ thay tag.

<!-- plan-hash: 39b56b78cc76 -->

## Phase 6: Convergence

- [X] T047 [US3] In `trace.id` ở log Console của Agent: thêm thuộc tính vào `outputTemplate` trong `flex-agent-service/src/Flex.Agent.Api/serilog.json`, chạy thử và thấy dòng log của một request có `trace.id`, không in thêm thuộc tính nhạy cảm per plan: Observability & Debug (partial) [Bằng chứng: chạy trên máy, dòng log của request có trace.id, 91/91 test đạt, 2026-12-28]

## Phase 7: Convergence

- [X] T048 [US3] Sửa dòng PostgreSQL `flex_core` trong `core/architecture/system-map.md` §5, còn ghi dịch vụ Agent "chưa triển khai", cho đúng trạng thái đã triển khai trên dev per T046, plan: Dữ liệu & Migration (partial)
