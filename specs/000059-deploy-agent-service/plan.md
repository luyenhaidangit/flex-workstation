# Kế hoạch triển khai: Đưa dịch vụ quản lý AI Agent lên môi trường dev

**Branch**: `000059-deploy-agent-service` | **Ngày**: 2026-12-28 | **Chế độ Spec**: Full | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `/specs/000059-deploy-agent-service/spec.md` và phạm vi repo tại [repos.md](./repos.md)

## Tóm tắt

- **Yêu cầu chính từ spec**: người quản lý dùng được trọn chức năng Agent trên web dev; dịch vụ phát hành tự động như ba ứng dụng hiện có; không lộ bí mật; chưa mở kênh và trò chuyện.
- **Hướng tiếp cận kỹ thuật**: thêm `flex-agent-service` làm ứng dụng thứ tư của luồng `000057`, bí mật qua External Secrets, role database riêng chỉ thấy 8 bảng Agent, kiểm tra nội dung image trước khi công bố, xác nhận sau triển khai bằng một phiên đăng nhập thật.
- **Kết quả research**: [research.md](./research.md), 10 quyết định, không còn câu hỏi mở. Không thêm thư viện hay thành phần thường trú ngoài chính dịch vụ Agent.

## Phạm vi kỹ thuật

- **Trong phạm vi**: `flex-agent-service` (đóng gói, workflow, endpoint sức khỏe và phiên bản, đăng nhập mặc định, dọn cấu hình, log); `flex-k8s` (manifest, quyền database, luồng phát hành, Nginx); `flex-api-gateway` (một địa chỉ); `flex-auth-service` (tài khoản `release-check`); `flex-environment` (khai báo khóa OpenBao); tài liệu kiến trúc và Postman của workstation.
- **Ngoài phạm vi kỹ thuật**: Redis, Ollama, đường `/hubs` và `/api/webhooks`; dọn giá trị trong `appsettings.json` của Auth và Gateway; thu hẹp quyền của role `flex_auth_app`; sửa mã `flex-microfrontend`; migration mới.

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: .NET 9 / ASP.NET Core, YARP, bash, GitHub Actions, YAML Kubernetes
- **Service / Repo liên quan**: Edit và Read theo [repos.md](./repos.md)
- **Convention skill áp dụng**: `flex-agent-service`, `flex-auth-service`, `flex-api-gateway` → `flex-dotnet-engineering`, `flex-codebase-architect`; `flex-k8s`, `flex-environment` và workflow → `flex-devops-engineering`; quyền database → `flex-database-engineering`; endpoint và tên role → `flex-naming-convention`
- **Lưu trữ & Phụ thuộc chính**: PostgreSQL `flex_core` trong k3s, OpenBao, External Secrets Operator, Argo CD, Docker Hub
- **Kiểm thử & Đơn vị deploy**: xUnit, test bash của `flex-k8s` (hai bộ cần Docker); một Deployment 1 replica trong k3s
- **Mục tiêu hiệu năng & Ràng buộc**: phát hành trong 15 phút, quay về trong 5 phút (NFR-001); giới hạn 320 Mi mỗi Pod và chỉ triển khai khi server còn ít nhất 700 MB (NFR-002)

## Kiểm tra constitution

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Bảng traceability phủ mọi MVP, FR, BR, SEC, NFR |
| Test & Security Gate | Pass | Pass | Test duyệt endpoint, test quyền role, test chặn image; bí mật ở [secret-contract](./contracts/secret-contract.md) |
| Compatibility & DB Placement (VI) | Pass | Pass | Không có migration; database đích `flex_core`, xem mục Dữ liệu & Migration |
| Observability & Complexity Gate | Pass | Pass | Log ra Console, endpoint phiên bản; không thêm cờ tính năng hay thành phần thường trú khác |
| Specialist Skill Gate | Pass | Pass | Đã áp dụng `flex-devops-engineering`, `flex-dotnet-engineering`, `flex-database-engineering`, `flex-codebase-architect` |

## Câu hỏi kỹ thuật & Quyết định thiết kế

Lý do đầy đủ và phương án đã loại nằm ở `research.md`.

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Luồng phát hành (R1) | Dùng chung luồng `000057` | Có sẵn quay về bản cũ và chống ghi đè | Pipeline riêng, Jenkins |
| DEC-002 | Chặn giá trị nhạy cảm (R2) | `check-image.sh` chạy trên image đã build, trước `docker push`; bật riêng cho Agent | Kiểm đúng thứ sẽ công khai, báo được tên khóa | Chỉ quét mã nguồn; quét theo mẫu |
| DEC-003 | Xác nhận phiên hợp lệ (R3) | Tài khoản `release-check` không vai trò, đăng nhập thật rồi đọc danh sách Agent | Một lần gọi kiểm được đường đi, database và khóa ký | `/health`, tài khoản admin, đưa khóa JWT cho GitHub |
| DEC-004 | Bắt buộc đăng nhập (R4) | `FallbackPolicy` và danh sách ẩn danh tường minh | Endpoint mới quên khai báo vẫn bị chặn | Thêm một `[Authorize]` |
| DEC-005 | Chưa có Redis, Ollama (R5) | Cấu hình trỏ `127.0.0.1`, thao tác kênh báo lỗi | Không sửa mã, không tốn RAM | Cờ bật/tắt, cài Redis |
| DEC-006 | Quyền database (R6) | Role `flex_agent_app`, danh sách 8 bảng | SEC-003 | Role chung với Auth |
| DEC-007 | Thứ tự lần đầu (R8) | Hai lần push `flex-k8s`, lấy image trước rồi mới đăng ký | Giữ đúng BR-001 dù bước xác nhận đi qua Gateway | Push Gateway trước |

## Thiết kế tổng quan

- **Luồng xử lý chính**:
  1. Merge vào `main` của `flex-agent-service` → test → build image vào máy chạy → `check-image.sh` → push `sha-<12>` → gọi `deploy.yml`.
  2. `deploy.yml` ghi tag → Argo CD đồng bộ → init container chờ `flex_agent_app` đăng nhập được → Pod mới sẵn sàng → `verify.sh` xác nhận qua web, không đạt thì trả tag cũ.
  3. Người dùng: Nginx ngoài → Nginx k3s (`/api/`, tối đa 4 MB) → Gateway → `flex-agent-service:8080` → PostgreSQL.
- **Component / Module tham gia & Boundary**: dịch vụ Agent tự kiểm tra đăng nhập, Gateway chỉ chuyển tiếp. CronJob `flex-agent-db-access` là nơi duy nhất cấp quyền database. External Secrets là nơi duy nhất ghi Secret.
- **Luồng lỗi & Idempotency / Concurrency**: thiếu bí mật thì ExternalSecret đỏ, Pod không chạy với giá trị sai. SQL cấp quyền và bước tạo `release-check` chạy lại an toàn. Mỗi ứng dụng một nhóm `concurrency`, `release-seq` bỏ qua bản cũ. `/health` không phụ thuộc database nên mất kết nối tạm thời không làm Pod bị khởi động lại.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID (`MVP`/`US`/`FR`/`BR`/`SEC`/`NFR`) | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| MVP-002 / US-001 / FR-001 / BR-004 | P1 | Manifest dịch vụ, đổi đích Gateway; không đổi logic Agent | `flex-k8s/manifests/flex-agent-service/`, `flex-api-gateway/src/Flex.ApiGateway/yarp.json` | `/api/v1/agents` giữ nguyên | Bảng Agent | quickstart 13; bộ test `000058` giữ xanh |
| FR-002 | P1 | `client_max_body_size 4m` ở `/api/` | `flex-k8s/manifests/nginx/configmap.yaml` | Không áp dụng | `agent_avatars` | quickstart 13 |
| FR-003 | P1 | Redis và Ollama trỏ `127.0.0.1` | `flex-k8s/manifests/flex-agent-service/configmap.yaml` | API kênh trả lỗi | Không áp dụng | quickstart 7, 14 |
| MVP-006 / FR-004 / BR-001 | P1 | Push giao diện là bước cuối, sau khi `verify.sh` đạt | Mục Rollout | Không áp dụng | Không áp dụng | quickstart 11 trước 13 |
| MVP-003 / US-002 / FR-005 / BR-003 | P1 | ExternalSecret, khóa JWT dùng chung nguồn; README ghi khởi động lại ba dịch vụ cùng lúc | `flex-k8s/manifests/flex-agent-service/externalsecret.yaml`, `flex-environment/mounts/openbao/` | [secret-contract](./contracts/secret-contract.md) | Không áp dụng | quickstart 9, 10 |
| MVP-004 / FR-006 / SEC-002 | P1 | Kiểm tra image trước khi push | `flex-k8s/scripts/release/check-image.sh`, `.github/workflows/app-build.yml` | [release-contract](./contracts/release-contract.md) | Không áp dụng | `tests/check-image.test.sh` |
| FR-007 | P1 | Để trống khóa nhạy cảm trong cấu hình; thay giá trị ở nơi cấp | `flex-agent-service/src/Flex.Agent.Api/appsettings.json`, `appsettings.Example.json` | secret-contract | Không áp dụng | quickstart 6; xác nhận của người vận hành |
| MVP-005 / FR-008 / SEC-001 | P1 | `FallbackPolicy`, `[AllowAnonymous]` tường minh | `flex-agent-service/src/Flex.Agent.Api/Extensions/ServiceExtensions.cs`, controller liên quan | 401 ở danh sách kênh Instagram | Không áp dụng | Test duyệt mọi endpoint; quickstart 12 |
| MVP-001 / US-003 / FR-009 | P1 | Workflow gọi luồng chung, ứng dụng thứ tư | `flex-agent-service/.github/workflows/`, `flex-k8s/scripts/release/`, `deploy.yml` | release-contract | Không áp dụng | `tests/release.test.sh`; quickstart 15 |
| FR-010 | P1 | Đăng nhập `release-check` rồi đọc danh sách Agent | `flex-k8s/scripts/release/verify.sh`, `flex-auth-service/src/Flex.Auth/Services/ReleaseCheckAccountService.cs` | `GET /api/v1/agents/version` | `users` | Test Auth, `tests/release.test.sh`; quickstart 11 |
| FR-011 | P1 | `rollback.sh` hiện có, mở cho Agent | `flex-k8s/scripts/release/` | release-contract | Không áp dụng | `tests/release.test.sh`; quickstart 16 |
| FR-012 | P2 | `pr.yml` với `publish: false`, không truyền secret | `flex-agent-service/.github/workflows/pr.yml` | release-contract | Không áp dụng | quickstart 15 |
| FR-013 | P2 | Thêm Agent vào lựa chọn của `deploy.yml` | `flex-k8s/.github/workflows/deploy.yml` | release-contract | Không áp dụng | quickstart 17 |
| BR-002 / SEC-003 | P1 | Role chỉ có DML trên 8 bảng | `flex-k8s/manifests/flex-agent-db/` | Không áp dụng | [data-model](./data-model.md) | `tests/agent-db-access.test.sh` |
| SEC-004 | P1 | Service `ClusterIP`, NetworkPolicy chỉ nhận từ Gateway | `flex-k8s/manifests/flex-agent-service/{service,networkpolicy}.yaml` | Không áp dụng | Không áp dụng | Kiểm tra manifest; không mở NodePort |
| NFR-001 / NFR-003 | P1 | Thời hạn của `verify.sh` và cập nhật lần lượt như `000057` | `verify.sh`, `deployment.yaml` | Không áp dụng | Không áp dụng | quickstart 15, 16 |
| NFR-002 | P1 | Limit 320 Mi, kiểm `free -m` trước khi triển khai | `flex-k8s/manifests/flex-agent-service/deployment.yaml` | Không áp dụng | Không áp dụng | quickstart 18 |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Thêm role, không đổi bảng | Bảng Agent mới sau này phải thêm vào danh sách quyền | `tests/agent-db-access.test.sh` |
| API / Contract | Thêm endpoint phiên bản; danh sách kênh Instagram cần đăng nhập | Giao diện đã gửi token ở mọi lời gọi; không có consumer ẩn danh | Test endpoint |
| Permission / Security | Mặc định bắt buộc đăng nhập; thêm tài khoản `release-check` | Ai có mật khẩu này quản lý được Agent trên dev | Test danh sách ẩn danh; mật khẩu chỉ ở OpenBao và GitHub |
| Logging / Audit | Log ra Console; lịch sử triển khai ở commit của `flex-k8s` | Log kiểu HTTP và File chỉ còn khi chạy local | Xem log Pod |
| UI / UX | Giao diện `000058` lên dev ở bước cuối | Kết nối thời gian thực không có; giao diện coi là mất kết nối, không chặn thao tác | quickstart 13, 14 |
| Job / Worker / Integration | CronJob mới 2 phút một lần; luồng build chung đổi từ push trực tiếp sang build, kiểm tra, push | Ảnh hưởng cả ba ứng dụng đang chạy | Lượt phát hành Auth ở Rollout bước 3 là phép thử đầu tiên |
| Nginx k3s | Đổi cấu hình và khởi động lại | Lỗi cấu hình làm web dừng | `nginx -t` trong container trước khi push; Pod cũ giữ tới khi Pod mới sẵn sàng |

## API/Contract Detail

**Có thay đổi contract không**: Có, thêm mới là chính.

| Contract | Loại | Thay đổi | Backward compatible | Consumer bị ảnh hưởng |
|----------|------|----------|---------------------|-----------------------|
| `GET /api/v1/agents/version` | API | Mới, ẩn danh | Có | `verify.sh` |
| `GET /health` | API nội bộ | Mới | Có | Probe của Kubernetes |
| `GET /api/channels/instagram/connections` | API | Trả 401 khi chưa đăng nhập | Không với người gọi ẩn danh (chủ đích, FR-008) | Không có |
| `app-build.yml` | Workflow dùng chung | Input `check_image`, mặc định `false` | Có | Ba repo ứng dụng, không phải sửa |
| `deploy.yml`, `verify.sh` | Workflow, script | Thêm ứng dụng và bước xác nhận của Agent | Có | Repo ứng dụng |

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Người đã đăng nhập web dev | Có | Có | Có | Có | Có | Theo spec §10; gồm cả `release-check` |
| Người chưa đăng nhập | Không | Không | Không | Không | Không | Chỉ gọi được danh sách endpoint ẩn danh ở release-contract |
| Role `flex_agent_app` | Bảng Agent | Bảng Agent | Bảng Agent | Bảng Agent | Không | Không thấy bảng khác, không đổi cấu trúc |
| PR chưa duyệt | Không | Không | Không | Không | Không | Không nhận secret |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Không có migration. Chỉ thêm role và quyền; Auth thêm một dòng người dùng `release-check`.
- **Database đích & Repo chứa migration**: PostgreSQL `flex_core`; migration thuộc `flex-database` (`databases/flex_core/`), release `1.0.0.2` đã có trên dev theo bằng chứng T054 của `specs/000058-agent-management/tasks.md`. Dẫn chứng: `core/architecture/system-map.md` §5, dòng PostgreSQL `flex_core`, nêu dịch vụ Agent cần role riêng khi lên k3s; tiền lệ role là `specs/000057-automate-app-cicd`. Dòng này còn ghi "chưa triển khai lên dev", đã cũ và được sửa trong feature này.
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: [data-model.md](./data-model.md). Không có dữ liệu Agent cũ (T055 của `000058`).
- **Rủi ro & Cách xác minh dữ liệu**: cấp thiếu bảng làm chức năng lỗi; test quyền chạy trên PostgreSQL tạm, và `verify.sh` đọc dữ liệu thật sau triển khai.

## Chiến lược kiểm thử

- **Unit test**: `ReleaseCheckAccountService` với bốn trạng thái và không ghi mật khẩu vào log; endpoint phiên bản và `/health` của Agent.
- **Integration / Contract test**: `tests/release.test.sh` thêm Agent (đạt, 401, sai phiên bản, thiếu mật khẩu kiểm tra, chưa có bản tốt); chạy image thật với PostgreSQL tạm, không có Redis.
- **Permission / Security test**: test duyệt mọi endpoint và so danh sách ẩn danh; `tests/agent-db-access.test.sh`; `tests/check-image.test.sh` với giá trị giả sinh lúc chạy.
- **E2E / Manual / Quickstart validation**: [quickstart.md](./quickstart.md).
- **Regression test**: bộ test hiện có của Agent, Auth, Gateway; ba ứng dụng cũ trong `tests/release.test.sh`.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT
- **Tài liệu cần cập nhật khi đóng feature**: Không có tài liệu nghiệp vụ. Tài liệu vận hành cập nhật cùng mã: `flex-k8s/README.md` và `AGENTS.md`, `core/architecture/system-map.md`, `core/architecture/c4-containers.md`, chú thích trong `flex-environment/mounts/openbao/secrets.list`.

## Cấu trúc project

### Artifacts của feature
`specs/000059-deploy-agent-service/`: `spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`, `tasks.md` *(sinh bởi `/speckit-tasks`)*.

### Source code

```text
flex-agent-service/
├── Dockerfile, .dockerignore                      # mới
├── .github/workflows/{pr,release}.yml             # mới
├── src/Flex.Agent.Api/
│   ├── appsettings.json, appsettings.Example.json # để trống khóa nhạy cảm
│   ├── serilog.json, serilog.Development.json     # Console; phần local tách riêng
│   ├── Extensions/{ServiceExtensions,ApplicationExtensions}.cs
│   ├── Controllers/{Agents,Facebook,Home}Controller.cs
│   └── Channels/Instagram/InstagramWebhookController.cs
└── tests/Flex.Agent.Tests/                        # quyền endpoint, phiên bản, cấu hình test
flex-auth-service/
├── src/Flex.Auth/Services/ReleaseCheckAccountService.cs, Models/Users/ReleaseCheckOptions.cs  # mới
├── src/Flex.Auth/{Program.cs,Extensions/ServiceExtensions.cs,Repositories/}
└── tests/Flex.Auth.UnitTests/ReleaseCheckAccountServiceTests.cs                              # mới
flex-api-gateway/
└── src/Flex.ApiGateway/yarp.json                  # đích http://flex-agent-service:8080/
flex-k8s/
├── manifests/flex-agent-service/                  # mới: configmap, deployment, externalsecret, networkpolicy, service
├── manifests/flex-agent-db/                       # mới: configmap, cronjob, externalsecret
├── manifests/flex-auth-service/{deployment,release-check-externalsecret}.yaml
├── manifests/nginx/configmap.yaml
├── argocd/application.yaml                        # include và exclude
├── .github/workflows/{app-build,deploy}.yml
├── scripts/release/{check-image,set-image,verify}.sh
├── tests/{release,check-image,agent-db-access}.test.sh
└── README.md, AGENTS.md
flex-environment/
└── mounts/openbao/{secrets,readers}.list
flex-workstation/
├── flex.postman_collection.json
└── core/architecture/{system-map,c4-containers}.md
```

**Quyết định cấu trúc**: theo đúng mẫu của Auth ở từng repo (thư mục manifest theo tên ứng dụng, thư mục `-db` riêng cho quyền, service khởi tạo tài khoản cạnh `BootstrapAdminService`). Không tạo khung dùng chung cho hai role database vì cách cấp quyền khác nhau.

## Rollout & Rollback

Mọi bước dưới đây chạm server hoặc nhánh chính, chỉ làm khi người dùng cho phép. Bước trước chưa đạt thì dừng (BR-001).

- **Kế hoạch rollout & Feature flag/config**:
  1. Push `flex-environment`, job `common/openbao-sync` tạo khóa. Người vận hành nhập giá trị theo [secret-contract](./contracts/secret-contract.md), thay các giá trị cũ ở nơi cấp, và thêm secret ở hai repo GitHub.
  2. Push `flex-k8s` lần một: `check-image.sh`, `app-build.yml`, Nginx, Secret `release-check` của Auth. Áp Nginx và khởi động lại; kiểm tra web và đăng nhập.
  3. Push `flex-auth-service`. Lượt này tự xác nhận đăng nhập, đồng thời thử luồng build đã sửa. Kiểm tra log có tạo `release-check`.
  4. Push `flex-agent-service`. Image được kiểm tra rồi công bố; bước gọi triển khai báo đỏ là dự kiến (R8).
  5. Kiểm `free -m` còn ít nhất 700 MB. Ghi tag vừa có vào manifest, push `flex-k8s` lần hai, áp lại `argocd/application.yaml`. Chờ ExternalSecret xanh, CronJob chạy xong, Pod Agent sẵn sàng.
  6. Push `flex-api-gateway`; lượt này tự xác nhận đăng nhập.
  7. Chạy *Deploy dev* cho Agent với tag ở bước 5, `source=manual`, để xác nhận qua web.
  8. Push `flex-microfrontend` (ba commit của `000058`), chạy quickstart 12–14, rồi theo dõi 24 giờ.
- **Rollback code/config**: bản lỗi của từng ứng dụng tự trả tag cũ; chọn tag cũ bằng *Deploy dev*. Bỏ hẳn dịch vụ: trả giao diện về tag cũ, đưa thư mục Agent khỏi `include`, rồi `kubectl scale deployment/flex-agent-service --replicas=0`. Nginx: revert commit, áp lại và khởi động lại.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: không có migration. Kích hoạt khi đăng nhập lỗi, có `OOMKilled`, hoặc RAM còn dưới 300 MB kéo dài; khi đó scale Agent về 0 trước rồi mới tìm nguyên nhân.

## Observability & Debug

- **Log / Metric / Trace cần có**: log Console của Pod kèm `trace.id`; log khởi động và lỗi của `release-check`; tóm tắt mỗi lượt *Deploy dev*; trạng thái ExternalSecret và CronJob.
- **Dữ liệu KHÔNG ĐƯỢC log**: mật khẩu, token đăng nhập, khóa JWT, khóa mã hóa token kênh, chuỗi kết nối, chỉ dẫn của Agent.
- **Cách kiểm tra sau release**: `https://flex.luyenhaidangit.pro/api/v1/agents/version`; `kubectl get pods,externalsecret,cronjob`; `kubectl logs deploy/flex-agent-service --tail=50`; `free -m`.

## Theo dõi độ phức tạp

Không có vi phạm.

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` (nếu chạm repo con) đã rõ, khớp MVP của `spec.md`.
- [x] Mọi câu hỏi kỹ thuật chặn thiết kế/task đã được chốt (trong `research.md` hoặc bảng quyết định ở trên).
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã map sang module/path, contract, data và kiểm thử.
- [x] Database đích và repo chứa migration đã đối chiếu `core/architecture/system-map.md` (hoặc ghi `Không áp dụng`).
- [x] Chiến lược kiểm thử, rollout/rollback và observability (kèm danh mục cấm log secret) đã rõ.
- [x] Khối cấu trúc source code đã thay hoàn toàn bằng path thật.
- [x] Bảng Kiểm tra constitution không còn blocker chưa được phê duyệt.

<!-- spec-business-hash: afac77548b7d -->
