---
description: "Danh sách task triển khai bộ dịch vụ nền tảng cơ bản (giao diện web, cổng API, xác thực)"
---

# Tasks: Triển khai bộ dịch vụ nền tảng cơ bản (giao diện web, cổng API, xác thực)

**Đầu vào**: Artifacts thiết kế từ `/specs/000046-core-services-bootstrap/` (`spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/auth-gateway.md`, `quickstart.md`)  
**Chế độ Spec**: Full  
**Test Gate**: Bắt buộc sinh task kiểm thử tự động (viết fail trước khi code) hoặc task manual/command validation cụ thể (kèm lý do không áp dụng automated test) cho mọi rủi ro cần xác minh trong `plan.md`.

<!-- Quy tắc chi tiết xem tại .agents/skills/speckit-tasks/references/task-generation-rules.md. -->

## Format: `- [ ] T### [P?] [US#?] Mô tả hành động cụ thể kèm file path hoặc command`

- **`T###`**: Mã tăng tuần tự (`T001`, `T002`...).
- **`[P]`**: Chạy song song được (khác file, không phụ thuộc task chưa xong trong cùng phase; không liên quan priority `P1`/`P2`).
- **`[US#]`**: Bắt buộc cho các phase User Story (`[US1]`, `[US2]`...); không gắn cho Setup, Foundational, Polish.

**Quy ước repo và quyền**: Mọi đường dẫn bắt đầu bằng tên repo con (`flex-k8s/...`) tính từ root workstation. Mỗi repo con có branch và PR riêng. Task đánh dấu *(runtime)* thay đổi cụm k3s, Docker Hub hoặc database và chỉ được chạy khi người dùng xác nhận đích và cho phép; nếu chưa được phép thì dừng ở task đó và báo, không bỏ qua.

---

## Phase 1: Setup (Shared Infrastructure)

**Mục đích**: Chuẩn bị branch riêng cho từng repo con trước khi sửa.

- [x] T001 Xác nhận với người dùng tên branch và quyền ghi cho sáu repo con (`flex-k8s`, `flex-auth-service`, `flex-api-gateway`, `flex-microfrontend`, `flex-database`, `flex-environment`), tạo branch tương ứng; kiểm tra bằng `git -C <repo> branch --show-current` cho từng repo và `git -C <repo> status --short` sạch trước khi bắt đầu. *(Ghi nhận khi implement: người dùng quyết định làm trực tiếp trên `main` ở cả 6 repo, không tạo branch mới; chưa commit.)*

---

## Phase 2: Foundational (Blocking Prerequisites)

**Mục đích**: Migration xóa tài khoản mặc định, khai báo bí mật và phần manifest auth dùng chung cho cả US1 và US2.

- [x] T002 [P] Tạo `flex-database/aspnetidentity/changelog/releases/1.2.0/01-remove-default-accounts.sql`: xóa các bản ghi phụ thuộc rồi xóa `users` có `normalized_user_name` là `ADMIN` hoặc `ADMIN2` (theo khóa nghiệp vụ, không dùng ID cố định); danh sách bảng phụ thuộc và thứ tự xóa lấy từ khóa ngoại trong `flex-database/aspnetidentity/changelog/releases/1.0.0/01-init-schema.sql`; không đụng `roles`, `permissions`, `role_claims`.
- [x] T003 [P] Tạo `flex-database/aspnetidentity/changelog/releases/1.2.0/changelog.xml` với một changeSet `03-remove-default-accounts` gọi `01-remove-default-accounts.sql`, không khai báo rollback (forward-only), kèm `<comment>` nêu tác động: mọi môi trường dùng chuỗi `aspnetidentity` sẽ mất hai tài khoản này và cách tạo lại bằng bootstrap admin của `flex-auth-service`.
- [x] T004 Thêm `<include file="releases/1.2.0/changelog.xml" relativeToChangelogFile="true"/>` vào `flex-database/aspnetidentity/changelog/db.changelog-master.xml` ngay sau include của release 1.1.0 (phụ thuộc T003).
- [x] T005 Chạy `liquibase validate` rồi `liquibase update-sql` trong `flex-database/aspnetidentity` (dùng cấu hình mẫu, không nhập mật khẩu thật vào lệnh), xác nhận SQL sinh ra hợp lệ cho PostgreSQL 16 và không có thao tác nào ngoài changeset mới khi database đã ở release 1.1.0 (phụ thuộc T002, T004).
- [x] T006 [P] Thêm hai dòng `jwt secret_key` và `auth bootstrap_admin_password` vào `flex-environment/mounts/openbao/secrets.list` theo đúng quy ước file (mỗi dòng một khóa, không comment cuối dòng); kiểm tra bằng `git diff` chỉ có hai dòng thêm.
- [x] T007 [P] Tạo `flex-k8s/manifests/flex-auth-service/configmap.yaml` (tên `flex-auth-service-config`, label `app: flex-auth-service`) gồm `ASPNETCORE_ENVIRONMENT: "Production"`, mức log, `Logging__Sinks__Logstash: "false"`, `JwtSettings__Issuer: "luyenhaidangit"`, `JwtSettings__Audience: "flex"`, và (không đặt khóa `RabbitMQ__*` vì `appsettings.json` đã có mặc định đủ để auth khởi động khi chưa có broker, TQ-004) `BootstrapAdmin__UserName`, `BootstrapAdmin__Email`; không chứa bí mật.
- [x] T008 [P] Tạo `flex-k8s/manifests/flex-auth-service/service.yaml` (ClusterIP, cổng 8080 tới `targetPort` 8080, selector `app: flex-auth-service`) kèm chú thích lý do dùng cổng 8080 là khớp đích trong `flex-api-gateway/src/Flex.ApiGateway/yarp.json` (DEC-008).
- [x] T009 [P] Tạo `flex-k8s/manifests/flex-auth-service/networkpolicy.yaml` (`flex-auth-service-allow-gateway`) chỉ cho pod `app: flex-api-gateway` vào cổng TCP 8080 của pod `app: flex-auth-service`, theo mẫu `flex-k8s/manifests/flex-api-gateway/networkpolicy.yaml` (DEC-009).
- [x] T010 Đối chiếu thủ công tên bảng và cột trong `flex-database/aspnetidentity/changelog/releases/1.0.0/01-init-schema.sql` với các file `flex-auth-service/src/Flex.Infrastructures/Persistence/Configurations/*.cs` (mô tả: không dùng automated test vì đây là so sánh một lần giữa hai nguồn), ghi kết quả khớp hoặc lệch vào mục TQ-001 của `specs/000046-core-services-bootstrap/research.md`; nếu lệch thì dừng và báo người dùng trước khi tiếp tục.

- [ ] T055 [OPS] *(runtime)* Xác minh điều kiện tiên quyết PostgreSQL trong k3s (spec 000044): `kubectl get pods -l app=postgres` ở trạng thái Ready, `kubectl get pvc postgres-data` đã Bound, và database cùng role `aspnetidentity` đã tồn tại bằng truy vấn `\l` qua `kubectl exec` (không in mật khẩu); nếu chưa, dừng và báo người dùng áp dụng `flex-k8s/manifests/postgres/` và `flex-k8s/scripts/postgres-bootstrap.sh` theo spec 000044 trước khi làm tiếp; ghi kết quả vào mục TQ-001 của `specs/000046-core-services-bootstrap/research.md`.

**Checkpoint**: Foundation hoàn tất — bắt đầu triển khai từng User Story.

---

## Phase 3: User Story 1 - Đăng nhập từ giao diện web (Priority: P1) MVP

**Goal**: Người dùng mở giao diện web trong k3s, đăng nhập bằng tài khoản quản trị đầu tiên, vào khu vực chính, đăng xuất, và bị đưa về trang đăng nhập khi chưa đăng nhập.  
**Independent Test**: Sau khi triển khai theo T033 đến T035, mở địa chỉ cổng vào trên trình duyệt, đăng nhập bằng tài khoản quản trị đầu tiên và vào được khu vực chính; đăng nhập sai nhận thông báo chung; đăng xuất rồi mở trang cần quyền thì về trang đăng nhập (T036).

### Tests / Validation cho User Story 1

- [x] T011 [US1] Kiểm tra `flex-auth-service/tests/` và `flex-auth-service/Flex.Auth.sln`; nếu chưa có project test thì tạo `flex-auth-service/tests/Flex.Auth.UnitTests/Flex.Auth.UnitTests.csproj` (xUnit, tham chiếu `src/Flex.Auth/Flex.Auth.csproj`) và thêm vào `flex-auth-service/Flex.Auth.sln`; kiểm tra bằng `dotnet build Flex.Auth.sln`.
- [x] T012 [US1] Viết `flex-auth-service/tests/Flex.Auth.UnitTests/BootstrapAdminServiceTests.cs` với bốn ca và xác nhận fail trước khi cài đặt: (1) không có `BootstrapAdmin:Password` thì không tạo gì và không lỗi; (2) đã có người dùng thuộc vai trò Admin thì không tạo thêm và không ghi đè mật khẩu; (3) chưa có Admin thì tạo đúng một người dùng với mật khẩu đã băm và vai trò Admin; (4) mật khẩu không xuất hiện trong bất kỳ thông điệp log nào (phụ thuộc T011).

### Implementation cho User Story 1

- [x] T013 [P] [US1] Tạo `flex-auth-service/src/Flex.Auth/Models/Users/BootstrapAdminOptions.cs` với ba thuộc tính `UserName`, `Email`, `Password` bind từ section `BootstrapAdmin` (cạnh `CreateUserCommand.cs`).
- [x] T014 [US1] Trong `flex-auth-service/src/Flex.Auth/Repositories/Interfaces/IUserRepository.cs` và `flex-auth-service/src/Flex.Auth/Repositories/UserRepository.cs`, kiểm tra các phương thức hiện có và chỉ thêm những phương thức còn thiếu: kiểm tra có người dùng nào thuộc vai trò theo tên, và gán vai trò cho người dùng; dùng `AsNoTracking()` cho truy vấn chỉ đọc; không thêm logic nghiệp vụ vào repository.
- [x] T015 [US1] Tạo `flex-auth-service/src/Flex.Auth/Services/BootstrapAdminService.cs` với phương thức `EnsureAdminAsync(CancellationToken)`: bỏ qua khi thiếu mật khẩu (log mức Information, không in giá trị); bỏ qua khi đã có người dùng Admin; ngược lại băm mật khẩu bằng `IPasswordHasher<User>`, tạo người dùng, gán vai trò `Admin` (vai trò là dữ liệu tham chiếu của Liquibase, nếu chưa tồn tại thì log Error rõ ràng và không tự tạo); không log mật khẩu hay mã băm (phụ thuộc T012, T013, T014).
- [x] T016 [US1] Trong `flex-auth-service/src/Flex.Auth/Extensions/ServiceExtensions.cs`, phương thức `AddApplicationServices`/`AddConfigurationSettings` hiện có, bind `BootstrapAdminOptions` từ section `BootstrapAdmin` và đăng ký `BootstrapAdminService` dạng scoped (phụ thuộc T015).
- [x] T017 [US1] Trong `flex-auth-service/src/Flex.Auth/Program.cs`, sau `app.UseInfrastructure()` và trước `app.Run()`, tạo scope, gọi `EnsureAdminAsync`; mọi lỗi được log ở mức Error rồi tiếp tục khởi động (dịch vụ vẫn phục vụ đăng nhập, thiếu admin hiện ở log và ở bước kiểm tra T036) (phụ thuộc T016).
- [x] T018 [US1] Xóa `flex-auth-service/src/Flex.Infrastructures/Persistence/Seeds/IdentitySeed.cs` (mã chết chứa thông tin đăng nhập viết cứng, được thay bởi T015); trước khi xóa chạy tìm kiếm `IdentitySeed` trong `flex-auth-service/src` để xác nhận không còn tham chiếu (phụ thuộc T015).
- [x] T019 [US1] Chạy `dotnet build Flex.Auth.sln` và `dotnet test Flex.Auth.sln` trong `flex-auth-service`, xác nhận bốn ca của T012 pass và build sạch cảnh báo mới (phụ thuộc T017, T018).
- [x] T020 [US1] Thêm vào bảng cấu hình trong `flex-auth-service/CLAUDE.md` một dòng section `BootstrapAdmin` (`UserName`, `Email`, `Password`, hành vi bỏ qua khi thiếu mật khẩu) theo quy tắc "Documentation Maintenance" của file; không sửa các đoạn Oracle không liên quan (phụ thuộc T019).
- [x] T021 [US1] Thêm mục Added vào `flex-auth-service/CHANGELOG.md` cho bootstrap admin từ cấu hình và mục Removed cho `IdentitySeed` chứa thông tin đăng nhập viết cứng (phụ thuộc T019).
- [x] T022 [P] [US1] Tạo `flex-microfrontend/.dockerignore` loại `node_modules`, `dist`, `.angular`, `.git` và file môi trường cục bộ.
- [x] T023 [P] [US1] Tạo `flex-microfrontend/nginx.conf` cho nginx-unprivileged: nghe cổng 8080, thư mục gốc chứa bản build, `try_files $uri $uri/ /index.html` làm SPA fallback, `location = /healthz` trả 200, không cache `index.html`, cache dài cho file có hash.
- [x] T024 [US1] Tạo `flex-microfrontend/Dockerfile` hai giai đoạn: giai đoạn build dùng Node 20 (khớp README) chạy `npm ci` và `npx ng build --configuration production` (đầu ra `dist/skote`); giai đoạn chạy dùng `nginxinc/nginx-unprivileged:1.27-alpine` đã ghim tag, sao chép `dist/skote` và `nginx.conf` (phụ thuộc T022, T023).
- [ ] T025 [US1] Xác minh image FE: chạy `docker build -t flex-microfrontend:local flex-microfrontend`, `docker run` rồi kiểm tra `curl -i localhost:<cổng>/healthz` trả 200, đường dẫn con như `/account/login` trả `index.html`, và đối chiếu `flex-microfrontend/src/environments/environment.prod.ts` (`apiBaseUrl` rỗng) cùng `flex-microfrontend/src/app/app.module.ts` (không bật interceptor giả backend) để chắc chắn bản production gọi `/api/auth/login` thật (phụ thuộc T024).
- [x] T026 [P] [US1] Tạo `flex-k8s/manifests/flex-microfrontend/service.yaml` (ClusterIP cổng 80 tới `targetPort` 8080, selector `app: flex-microfrontend`).
- [x] T027 [P] [US1] Tạo `flex-k8s/manifests/flex-microfrontend/networkpolicy.yaml` chỉ cho pod `app: nginx` vào cổng TCP 8080 của pod `app: flex-microfrontend`, theo mẫu `flex-k8s/manifests/flex-api-gateway/networkpolicy.yaml`.
- [x] T028 [US1] Tạo `flex-k8s/manifests/flex-microfrontend/deployment.yaml` theo mẫu `flex-k8s/manifests/flex-api-gateway/deployment.yaml`: image `luyenhaidangit/flex-microfrontend:1.0.0-dev` ghim tag, `replicas: 1`, `revisionHistoryLimit: 2`, `securityContext` không root, `readinessProbe` và `livenessProbe` tới `/healthz` cổng 8080, `resources.requests` nhỏ và limit bộ nhớ (phụ thuộc T025).
- [ ] T029 [US1] [OPS] *(runtime)* Đẩy image `luyenhaidangit/flex-microfrontend:1.0.0-dev` lên Docker Hub bằng `docker push` sau khi người dùng xác nhận tên tag và cho phép dùng thông tin đăng nhập Docker Hub; kiểm tra bằng `docker manifest inspect luyenhaidangit/flex-microfrontend:1.0.0-dev` (phụ thuộc T025).
- [x] T030 [US1] Sửa `flex-k8s/manifests/nginx/configmap.yaml`, khối `location /`: thay trang "Đang xây dựng" bằng `proxy_pass` tới `flex-microfrontend.default.svc.cluster.local.` dùng biến và `resolver` sẵn có (cùng kiểu `/argocd`, dấu chấm cuối), giữ nguyên `/healthz`, `/api/` và `/argocd`; thêm chú thích lý do dùng biến (FE chưa chạy chỉ gây 502 cho `/`, nginx không CrashLoop).
- [ ] T031 [US1] [OPS] *(runtime)* Sau khi nhánh `flex-auth-service` của T019 được người dùng duyệt đẩy lên, chạy job Jenkins của `flex-auth-service` (`TARGET_ENV=dev`) và ghi lại tag `1.0.<BUILD_NUMBER>-dev` của image đã push; kiểm tra bằng `docker manifest inspect luyenhaidangit/flex-auth-service:<tag>` (phụ thuộc T019).
- [ ] T032 [US1] Tạo `flex-k8s/manifests/flex-auth-service/deployment.yaml` theo mẫu `flex-k8s/manifests/flex-api-gateway/deployment.yaml`: image với tag từ T031, `replicas: 1`, `revisionHistoryLimit: 2`, nhãn pod `app: flex-auth-service` và `postgres-access: "true"`, `envFrom` ConfigMap `flex-auth-service-config` và Secret `flex-auth-service-secret`, `securityContext` không root, `startupProbe`, `readinessProbe`, `livenessProbe` tới `/health` cổng 8080, `resources.requests` và limit bộ nhớ (phụ thuộc T007, T008, T009, T031).
- [ ] T033 [US1] [OPS] *(runtime)* Áp Liquibase lên database `aspnetidentity` trong k3s theo `specs/000046-core-services-bootstrap/quickstart.md` kịch bản 1: `kubectl port-forward svc/postgres 5432:5432` rồi `liquibase update` trong `flex-database/aspnetidentity` với thông tin đăng nhập lấy từ biến môi trường; kiểm tra bằng `liquibase history` có changeset `03-remove-default-accounts` và bảng `users` rỗng (phụ thuộc T005, T010, T055).
- [ ] T034 [US1] [OPS] *(runtime)* Chạy job Jenkins `infra/openbao-sync` để thêm hai khóa mới của T006, nhờ người dùng điền giá trị thật ở giao diện OpenBao, rồi tạo Secret `flex-auth-service-secret` (`ConnectionStrings__DefaultConnection` ghép từ máy chủ `postgres`, database và role `aspnetidentity` cùng mật khẩu `postgres aspnetidentity_db_password` đã có trong OpenBao, `JwtSettings__SecretKey`, `BootstrapAdmin__Password`) và `flex-api-gateway-secret` (`JwtSettings__SecretKey` cùng giá trị) bằng `bash set-secret.sh` trong `flex-k8s` với giá trị lấy từ biến môi trường; kiểm tra tên khóa bằng `kubectl get secret <tên> -o jsonpath='{.data}'` chỉ in tên khóa, không in giá trị (phụ thuộc T006).
- [ ] T035 [US1] [OPS] *(runtime)* Triển khai theo thứ tự trong `flex-k8s`: `bash restart.sh flex-auth-service`, `bash restart.sh flex-api-gateway`, `bash restart.sh flex-microfrontend`, rồi `bash restart.sh nginx`; kiểm tra bằng `kubectl rollout status deployment/<tên>` cho từng Deployment và `kubectl get pods` cả bốn ứng dụng ở trạng thái Ready (phụ thuộc T028, T029, T030, T032, T033, T034).
- [ ] T036 [US1] [OPS] Chạy `specs/000046-core-services-bootstrap/quickstart.md` kịch bản 3 cho luồng đăng nhập: trang `/` trả giao diện thật (FR-001), đăng nhập đúng nhận token có thời hạn trong vòng 3 giây, đo bằng `curl -w '%{time_total}'` (FR-002, AC-001, SC-005), đăng nhập sai nhận thông báo chung không tiết lộ sai tên hay mật khẩu (FR-004, AC-003), mở trang cần quyền khi chưa đăng nhập thì về trang đăng nhập (FR-003, AC-002), đăng xuất thì kết thúc phiên ở giao diện (FR-005, AC-010) và ghi nhận hạn chế phiên cũ còn hiệu lực tới khi hết hạn; sau đó kiểm tra `select count(*) from users` bằng đúng 1 người dùng Admin, `login_history` có cả lần đăng nhập đúng và sai, `outbox_messages` ở trạng thái chờ xử lý và auth vẫn Ready khi chưa có RabbitMQ; gửi kèm `X-Correlation-Id` tự đặt khi gọi đăng nhập và xác nhận cùng giá trị xuất hiện trong log của gateway và auth (NFR-001) (phụ thuộc T035).

**Definition of Done (US1)**: Task của US1 hoàn tất, Independent Test pass, không còn tài khoản mặc định trong kho mã hay database, mật khẩu không xuất hiện trong log, không làm gãy luồng hiện có của auth.

---

## Phase 4: User Story 2 - Mọi yêu cầu đi qua một cổng API (Priority: P1)

**Goal**: Giao diện web chỉ gọi một điểm vào API; cổng chuyển tiếp đúng tới auth và chặn yêu cầu cần đăng nhập mà không có phiên hợp lệ.  
**Independent Test**: Gọi cổng API với phiên hợp lệ, không phiên, phiên sai/hết hạn, và khi auth ngừng, theo quickstart kịch bản 3 và 4.

### Tests / Validation cho User Story 2

- [ ] T037 [US2] [OPS] Chạy quickstart kịch bản 3: `curl` `/api/auth/me` và `/api/auth/logout` không token, token sai và token hết hạn đều nhận 401 từ cổng (AC-005; token hết hạn tạo bằng cách ký thử JWT với cùng khóa dùng chung lấy từ biến môi trường, issuer `luyenhaidangit`, audience `flex` và `exp` đã qua); xác nhận yêu cầu bị từ chối KHÔNG được chuyển tiếp bằng cách đối chiếu log của `flex-auth-service` không có request tương ứng (`kubectl logs deployment/flex-auth-service`); gọi `/api/auth/login` công khai vẫn thành công (AC-004) (phụ thuộc T044).
- [ ] T038 [US2] [OPS] Chạy quickstart kịch bản 4 bước 1: `kubectl scale deployment/flex-auth-service --replicas=0`, gọi `/api/auth/login` và xác nhận cổng trả 503 hoặc 504 trong vài giây không treo (AC-006), rồi `--replicas=1` và đăng nhập lại thành công (phụ thuộc T044).

### Implementation cho User Story 2

- [x] T039 [US2] Trong `flex-api-gateway/src/Flex.ApiGateway/yarp.json`, tách route `auth-api` thành `auth-login` (`Path` đúng `/api/auth/login`, `AuthorizationPolicy: "anonymous"`) và `auth-api` (`/api/auth/{**catch-all}`, `AuthorizationPolicy: "default"`), cùng `ClusterId: auth-service`; giữ nguyên các route `agent-*` và cluster; ghi chú trong CHANGELOG lý do (DEC-007).
- [x] T040 [US2] Chạy `dotnet build Flex.ApiGateway.sln` trong `flex-api-gateway` và tìm kiếm `api/users` trong `flex-api-gateway/src/Flex.ApiGateway/yarp.json` để xác nhận không có route nào tới `UsersController` của auth (phụ thuộc T039).
- [x] T041 [US2] Thêm mục Changed vào `flex-api-gateway/CHANGELOG.md` cho việc tách route đăng nhập công khai khỏi phần còn lại của `/api/auth/**` yêu cầu xác thực (phụ thuộc T039).
- [ ] T042 [US2] [OPS] *(runtime)* Sau khi nhánh `flex-api-gateway` được người dùng duyệt đẩy lên, chạy job Jenkins của `flex-api-gateway` (`TARGET_ENV=dev`) và ghi lại tag `1.0.<BUILD_NUMBER>-dev`; kiểm tra bằng `docker manifest inspect luyenhaidangit/flex-api-gateway:<tag>` (phụ thuộc T040).
- [ ] T043 [US2] Cập nhật `image:` trong `flex-k8s/manifests/flex-api-gateway/deployment.yaml` sang tag của T042 (phụ thuộc T042).
- [ ] T044 [US2] [OPS] *(runtime)* Chạy `bash restart.sh flex-api-gateway` trong `flex-k8s`, chờ `kubectl rollout status deployment/flex-api-gateway` thành công và `GET /health/ready` của gateway trả 200 (phụ thuộc T043, T035).

**Definition of Done (US2)**: Task của US2 hoàn tất, Independent Test pass, các route `agent-*` không đổi, không có đường tới `/api/users`.

---

## Phase 5: User Story 3 - Khởi động và kiểm tra cả bộ dịch vụ (Priority: P2)

**Goal**: Người vận hành dựng, kiểm tra tình trạng và hồi phục cả bộ ba dịch vụ bằng quy trình thống nhất, lặp lại được.  
**Independent Test**: Triển khai và kiểm tra tình trạng chỉ theo tài liệu, chạy lại quy trình không tạo trùng hay mất dữ liệu, và xác định được dịch vụ lỗi mà không đọc log thủ công.

### Tests / Validation cho User Story 3

- [ ] T045 [US3] [OPS] Chạy lại `bash restart.sh` trong `flex-k8s` cho `flex-auth-service`, `flex-api-gateway`, `flex-microfrontend`, `nginx` lần thứ hai và xác nhận mọi rollout thành công, số lượng người dùng trong `aspnetidentity` không đổi (đúng 1 admin) và đăng nhập vẫn thành công (AC-009, FR-009) (phụ thuộc T044, T046).
- [ ] T046 [US3] [OPS] Chạy quickstart kịch bản 4 bước 2 và 3: dừng cả bộ rồi bật lại theo mục dừng/bật trong README (FR-009), sau đó `kubectl rollout restart` cả ba dịch vụ rồi xác nhận cả bộ Ready và đăng nhập được không cần can thiệp thêm (SC-004); giả lập lỗi bằng `kubectl scale deployment/flex-auth-service --replicas=0` và xác định dịch vụ không khỏe chỉ bằng `kubectl get pods` và `kubectl describe` theo hướng dẫn trong README (AC-008, FR-010) (phụ thuộc T047).

### Implementation cho User Story 3

- [x] T047 [US3] Cập nhật `flex-k8s/README.md`: thêm mục triển khai bộ nền tảng gồm thứ tự (Liquibase, Secret, auth, gateway, FE, nginx), danh sách tên khóa Secret của `flex-auth-service-secret` và `flex-api-gateway-secret` (không ghi giá trị), cách build và đẩy image FE, cách xem tình trạng tổng hợp bằng `bash scripts/cluster-info.sh` và `kubectl get pods`, cách dừng cả bộ (`kubectl scale deployment/<tên> --replicas=0` theo thứ tự nginx, flex-microfrontend, flex-api-gateway, flex-auth-service) và bật lại (`--replicas=1` theo thứ tự ngược lại), và cách tạo lại admin đầu tiên; cập nhật mục Cấu trúc thêm hai thư mục manifest mới và sửa dòng trạng thái đầu file (FR-009, FR-010, FR-011).
- [x] T048 [P] [US3] Sửa mục "Docker Compose Layout" trong `flex-environment/README.md`: dòng `docker-compose.app.yml` ghi đúng là tầng ứng dụng chưa dùng, dự án app triển khai trong k8s (`flex-k8s`); dòng 90 nói Jenkins trigger deploy qua `docker-compose.app.yml` được sửa tương ứng.
- [x] T049 [US3] Sửa đoạn về `docker-compose.app.yml` ở mục 2 của `flex-environment/SETUP_SERVER.md` (hiện nói build gateway và auth từ compose) cho khớp phạm vi mới: dịch vụ app triển khai trong k8s.
- [ ] T050 [US3] [OPS] Theo `flex-k8s/README.md` đã cập nhật, một người chưa từng làm (hoặc chạy theo từng bước đúng tài liệu, không dùng hiểu biết ngầm) dựng cả bộ trên cụm sạch và đăng nhập thành công; ghi thời gian thực hiện, mục tiêu SC-001 là không quá 30 phút, và mọi bước phải làm ngoài tài liệu vào phần ghi chú của `specs/000046-core-services-bootstrap/quickstart.md` (AC-007, SC-001) (phụ thuộc T047).

**Definition of Done (US3)**: Task của US3 hoàn tất, Independent Test pass, tài liệu đủ để vận hành không cần hỏi thêm.

---

## Final Phase: Polish & Cross-Cutting Concerns

- [ ] T051 [OPS] Chạy quickstart kịch bản 5: `kubectl logs` ba dịch vụ không chứa tên đăng nhập kèm mật khẩu, token, chuỗi kết nối; chạy hook `.claude/hooks/secret-guard.js` hoặc pre-commit `.githooks/pre-commit` trên diff của sáu repo con để xác nhận không có bí mật mới trong kho (FR-012, SEC-002, SEC-003).
- [ ] T052 Chạy `kubectl apply --dry-run=client -R -f manifests/` trong `flex-k8s` và `docker build --check` cho `flex-microfrontend/Dockerfile`, sửa lỗi cú pháp nếu có; xác nhận không có tag `latest` trong các manifest mới bằng tìm kiếm `:latest` trong `flex-k8s/manifests`.
- [ ] T053 Cập nhật `docs/architecture/system-map.md` ở workstation: bảng Projects dòng `flex-environment` và `flex-k8s` (đã sửa ở bước context, đối chiếu lại), bảng Data Architecture dòng PostgreSQL của `flex-auth-service` (nêu `specs/000046-core-services-bootstrap` và trạng thái triển khai thực tế) và dòng PostgreSQL trong k3s (database `aspnetidentity` đã áp schema); chỉ ghi trạng thái đã quan sát được ở T033 và T036 (phụ thuộc T036).
- [ ] T054 Rà lại `specs/000046-core-services-bootstrap/spec.md` §1, §14, §16 và §17 so với kết quả thực tế (manifest gateway đã có sẵn trước feature; RabbitMQ chưa triển khai; các câu về Oracle đã sửa khi analyze, chỉ đối chiếu lại) và chỉ sửa đúng các câu lệch; chạy `node scripts/speckit-cli.js validate --feature "specs/000046-core-services-bootstrap" --stage specify` để xác nhận PASS (phụ thuộc T036).

---

## Validation Commands

- **Build**: `dotnet build Flex.Auth.sln` (trong `flex-auth-service`); `dotnet build Flex.ApiGateway.sln` (trong `flex-api-gateway`); `docker build -t flex-microfrontend:local flex-microfrontend`
- **Tests**: `dotnet test Flex.Auth.sln` (trong `flex-auth-service`); `liquibase validate` và `liquibase update-sql` (trong `flex-database/aspnetidentity`); `kubectl apply --dry-run=client -R -f manifests/` (trong `flex-k8s`)
- **Quickstart / Smoke check**: `specs/000046-core-services-bootstrap/quickstart.md` kịch bản 1 đến 5 (cần cụm k3s và quyền chạy lệnh)

---

## Traceability Matrix

| Nguồn (`MVP` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR`) | Covered by Task IDs |
|---|---|
| MVP-001 | T022, T023, T024, T025, T026, T028, T030, T036 |
| MVP-002 | T008, T039, T040, T043, T044 |
| MVP-003 | T007, T032, T034, T035, T036 |
| MVP-004 | T045, T046, T047, T050 |
| MVP-005 | T002, T003, T004, T005, T013, T014, T015, T016, T017, T018, T033, T034, T036 |
| US-001 | T011, T012, T015, T024, T025, T030, T036 |
| US-002 | T037, T038, T039, T044 |
| US-003 | T045, T046, T047, T050 |
| AC-001 | T036 |
| AC-002 | T025, T036 |
| AC-003 | T036 |
| AC-004 | T037 |
| AC-005 | T037 |
| AC-006 | T038 |
| AC-007 | T047, T050 |
| AC-008 | T046 |
| AC-009 | T045 |
| AC-010 | T036 |
| FR-001 | T023, T024, T026, T028, T030, T036 |
| FR-002 | T036 |
| FR-003 | T025, T036 |
| FR-004 | T036 |
| FR-005 | T036 |
| FR-006 | T008, T030, T039, T044 |
| FR-007 | T008, T037, T044 |
| FR-008 | T037, T039 |
| FR-009 | T035, T045, T046, T047 |
| FR-010 | T032, T028, T046, T047 |
| FR-011 | T047, T048, T049, T050 |
| FR-012 | T006, T007, T018, T034, T051 |
| BR-001 | T015, T036 |
| BR-002 | T036, T037 |
| BR-003 | T039, T037 |
| BR-004 | T002, T003, T015, T018, T033, T034 |
| SEC-001 | T009, T027, T037 |
| SEC-002 | T012, T015, T051 |
| SEC-003 | T006, T034, T051 |
| NFR-001 | T036, T037 |
| Spec §11 (audit) | T036 |
| SC-001 | T050 |
| SC-002 | T036, T037 |
| SC-003 | T037 |
| SC-004 | T046 |
| SC-005 | T036 |
| Plan: rollout và rollback | T033, T035, T044, T047, T055 |
| Plan: tài liệu `system-map.md` | T053 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: `Setup` → `Foundational` → `US1 (P1)` → `US2 (P1)` → `US3 (P2)` → `Polish`. US2 phụ thuộc cụm đã chạy ở T035 (do cùng triển khai lên cụm), nhưng phần mã gateway (T039 đến T041) có thể làm song song với US1.
- **Cơ hội chạy song song (`[P]`)**: Foundational: T002, T003, T006, T007, T008, T009 (khác file; T010 chạy sau T002 vì cùng đọc file schema 1.0.0). US1: T013 với cụm FE (T022, T023) và manifest FE (T026, T027) vì khác repo hoặc khác file. US3: không có (T048 và T049 cùng nhắc `docker-compose.app.yml` nên chạy tuần tự).
- **File dùng chung**: `flex-k8s/manifests/nginx/configmap.yaml` chỉ sửa ở T030; `flex-k8s/README.md` chỉ sửa ở T047; `flex-k8s/manifests/flex-api-gateway/deployment.yaml` chỉ sửa ở T043; không có hai task `[P]` nào chạm cùng file.
- **Task runtime** (T029, T031, T033, T055, T034, T035, T042, T044) cần người dùng xác nhận đích, quyền và thời điểm; không chạy tự động.

---

## Checklist chất lượng trước khi implement

- [x] Không còn placeholder (`[FeatureName]`, `[Entity]`, `TXXX`) hay story giả định ngoài `spec.md`.
- [x] Mọi task có ID tuần tự từ `T001`, có file path cụ thể (kèm tên class/method nếu sửa file cũ) hoặc command cụ thể.
- [x] Không có hai task `[P]` cùng phase sửa chung một file; các phụ thuộc đã ghi rõ `(phụ thuộc T###)`.
- [x] Mỗi User Story có `Independent Test`, `Definition of Done`, và test/validation task phủ rủi ro trong `plan.md`.
- [x] `Traceability Matrix` đã phủ đủ `MVP`/`US`/`FR`/`BR`/`SEC`/`NFR` (kể cả từng vế của FR đa điều kiện).
