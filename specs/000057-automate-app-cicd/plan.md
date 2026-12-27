# Kế hoạch triển khai: Tự động hóa CI/CD cho các ứng dụng Flex

**Branch**: `000057-automate-app-cicd` | **Ngày**: 2026-12-27 | **Chế độ Spec**: Full | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `/specs/000057-automate-app-cicd/spec.md` và phạm vi repo tại `repos.md`

## Tóm tắt

- **Yêu cầu chính từ spec**: Gateway, Auth và FE tự lên dev khi merge vào `main`; bí mật tự về từ OpenBao; bản lỗi tự quay về; Auth dùng tài khoản database quyền giới hạn.
- **Hướng tiếp cận kỹ thuật**: GitHub Actions test và build, `flex-k8s` giữ phiên bản mong muốn, Argo CD đồng bộ, ESO lấy bí mật, người vận hành khởi động lại ứng dụng trên Argo CD khi đổi bí mật, workflow triển khai kiểm tra và trả lại tag cũ khi lỗi.
- **Kết quả research**: xem [research.md](research.md).

## Phạm vi kỹ thuật

- **Trong phạm vi**: các repo `Edit` trong `repos.md`; môi trường `dev`.
- **Ngoài phạm vi kỹ thuật**: `uat`/`prod`, pipeline database, `postgres-secret`, nginx, job `flex-ai-gateway`, viết bù test.

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: .NET 9, Angular 16 (Node 20), Bash, YAML, SQL.
- **Service / Repo liên quan**: theo `repos.md`.
- **Convention skill áp dụng**: `flex-k8s`, `flex-environment`, `flex-jenkins` → `flex-devops-engineering`; quyền database → `flex-database-engineering`; Auth, Gateway → `flex-dotnet-engineering`, `flex-naming-convention`, `flex-codebase-architect`; FE → chỉ Dockerfile và workflow, theo `flex-devops-engineering`.
- **Lưu trữ & Phụ thuộc chính**: PostgreSQL `flex_core`, OpenBao 2.4.0, Argo CD 3.5.7, ESO 3.0.0, Docker Hub.
- **Kiểm thử & Đơn vị deploy**: xUnit, Karma, test Bash; image container.
- **Mục tiêu hiệu năng & Ràng buộc**: NFR-001..NFR-004. Thành phần thêm vào cụm ước tính khoảng 100 MB, cộng Auth và FE khoảng 150 MB, trên 1,3 GB còn trống; đo lại sau spike.

## Kiểm tra constitution

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Bảng traceability phủ toàn bộ FR, BR, SEC, NFR |
| Test & Security Gate | Pass | Pass | Test script, spike, kiểm tra quyền role; không cấp quyền cụm cho GitHub |
| Compatibility & DB Placement (VI) | Pass | Pass | `flex_core` theo `system-map.md` §5; chỉ tạo role và quyền, đặt ở `flex-k8s` theo tiền lệ `scripts/postgres-bootstrap.sh` |
| Observability & Complexity Gate | Pass | Pass | Một thành phần mới (ESO), lý do ở R2 |
| Specialist Skill Gate | Pass | Pass | Đã route; route lại khi implement |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Nơi build | GitHub Actions | Server không đủ RAM (R1) | Jenkins trên server |
| DEC-002 | Đồng bộ bí mật | ESO | Phổ biến, khai báo trong Git (R2) | `set-secret.sh`, Sealed Secrets |
| DEC-003 | Cài ESO | Argo CD Application trỏ Helm chart ghim phiên bản | Không cần cài Helm trên server, nâng bản qua Git | Chép manifest dựng sẵn vào repo |
| DEC-004 | Phạm vi tự đồng bộ | Application mới `flex-apps` cho ba ứng dụng, `prune` và `selfHeal` tắt; `flex` loại các thư mục này và vẫn đồng bộ tay | PostgreSQL và nginx không bị tự thay đổi | Bật tự đồng bộ cho `flex` |
| DEC-005 | Triển khai và quay về | `deploy.yml` trong `flex-k8s` | R6, R7 | Argo Rollouts, Image Updater |
| DEC-006 | Tag image | `sha-<commit12>` | Dùng lại được cho mọi môi trường, cùng quy ước `flex-database` | `1.0.<build>-dev` |
| DEC-007 | Tài khoản Auth | Role `flex_auth_app`, CronJob và init container | R8 | Dùng `flex_core_migrator` |
| DEC-008 | Chu kỳ Argo CD đọc Git | 15 giây (người dùng chọn ngày 2026-12-27; ban đầu 60 giây) | Đo thật: chu kỳ 60 giây làm Argo CD nhận commit sau 67–132 giây, không kịp NFR-003; 15 giây đủ mà không cần webhook | Webhook GitHub |
| DEC-009 | Áp dụng bí mật mới | Người vận hành bấm Restart trên Argo CD | R5 | Reloader tự khởi động lại |

DEC-002 và DEC-003 thêm thành phần mới và dùng Helm chart. Người dùng đã đồng ý ngày 2026-12-27.

## Thiết kế tổng quan

- **Luồng phát hành**:
  1. Merge vào `main`; `release.yml` của ứng dụng gọi `app-build.yml`.
  2. Test, build, push `sha-<commit12>`, gọi `deploy.yml`.
  3. `deploy.yml` kiểm tra đầu vào, ghi tag và `release-seq`, commit vào `main`.
  4. Argo CD đồng bộ; Kubernetes thay Pod khi Pod mới sẵn sàng.
  5. `deploy.yml` kiểm tra theo [release-contract](contracts/release-contract.md); lỗi thì commit lại tag cũ và báo thất bại.
- **Luồng bí mật**: OpenBao → ESO (2 phút) → Secret → người vận hành bấm Restart trên Argo CD. CronJob đồng bộ mật khẩu role database (2 phút).
- **Boundary**: repo ứng dụng tạo image; `flex-k8s` quyết định chạy image nào; `flex-environment` cấp quyền đọc OpenBao.
- **Luồng lỗi & Idempotency / Concurrency**: mỗi ứng dụng một lượt triển khai; `release-seq` chặn bản cũ; push vào `flex-k8s` bị xung đột thì lấy bản mới và thử lại tối đa 5 lần; tag đã có thì không build lại.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| US-001 / FR-001, FR-003 | P1 | ExternalSecret đọc chung `auth-service` | `flex-k8s/manifests/<app>/externalsecret.yaml`, `manifests/flex-secret-store/` | secret-contract | Bí mật | Quickstart 1 |
| US-001 / FR-002, BR-007, BR-008 | P1 | ESO cập nhật Secret; Restart bằng Argo CD; bảng khóa và ứng dụng | `externalsecret.yaml`, `flex-k8s/README.md` | secret-contract | Bí mật | Quickstart 3, 13 |
| US-001 / FR-004, FR-005 | P1 | `index` trong template; ESO không ghi khi lỗi | `externalsecret.yaml` | secret-contract | Bí mật | Spike, Quickstart 2, 11 |
| US-002 / FR-006, FR-007, FR-008 | P1 | `release.yml`, `app-build.yml` | `.github/workflows/` | release-contract | Bản phát hành | Quickstart 4, 5, 8 |
| US-002, US-005 / FR-009 | P1 | Tag bất biến | `app-build.yml` | release-contract | Bản phát hành | Quickstart 9 |
| US-002 / FR-010, FR-011 | P1 | Tag trong Git, `flex-apps` tự đồng bộ | `argocd/application.yaml` | release-contract | Phiên bản mong muốn | Quickstart 4, 12 |
| US-002 / FR-012, SEC-004 | P1 | CronJob và init container | `manifests/flex-auth-db/` | Không áp dụng | Quyền role | Quickstart 6, 10 |
| US-003 / FR-013, FR-014 | P1 | Script kiểm tra và trả tag | `scripts/release/` | release-contract | Lần triển khai | Unit test script, Quickstart 7 |
| US-003 / FR-015 | P1 | Email GitHub và Argo CD notifications | `argocd/install/kustomization.yaml` | Không áp dụng | Không áp dụng | Quickstart 7, 11 |
| US-002 / FR-016 | P1 | `concurrency` và `release-seq` | `deploy.yml`, `set-image.sh` | release-contract | `release-seq` | Unit test script |
| US-004 / FR-017, FR-018 | P2 | `pr.yml` không nhận secret | `.github/workflows/pr.yml` | release-contract | Không áp dụng | Quickstart 8 |
| US-005 / FR-019 | P2 | `deploy.yml` với `source=manual` | `deploy.yml` | release-contract | Lần triển khai | Quickstart 9 |
| BR-001..BR-006 | P1 | Chỉ `dev`; migration ngoài luồng; `selfHeal` tắt; ghi rõ trong tài liệu | `flex-k8s/README.md`, `AGENTS.md` | Không áp dụng | Không áp dụng | Review |
| SEC-001, SEC-002, SEC-003 | P1 | Kiểm tra đầu vào, token hẹp, reader hẹp, không in giá trị | `deploy.yml`, `readers.list` | Hai contract | Bí mật | Review log, thử tham số sai |
| NFR-001..NFR-004 | P1 | Build ngoài server, chu kỳ 15 giây và 2 phút, kiểm tra 3 phút | Các path trên | Không áp dụng | Không áp dụng | Đo khi chạy Quickstart |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Thêm role và quyền, không đổi bảng | Quên quyền cho bảng mới → dùng quyền mặc định | Quickstart 10 |
| API / Contract | Thêm ba endpoint phiên bản | Chỉ thêm mới; lộ mã commit, rủi ro thấp | Gọi endpoint |
| Permission / Security | ESO có quyền trên Secret; GitHub giữ token | Giới hạn namespace và repo | Xem RBAC sau khi render |
| Logging / Audit | Lịch sử Git và Actions | `flex-k8s` công khai nên log công khai; không có bí mật trong log | Rà log lượt đầu |
| UI / UX | Không áp dụng | Đổi khóa ký rồi khởi động lại làm mọi người phải đăng nhập lại | Quickstart 3 |
| Job / Worker / Integration | Gỡ hai job Jenkins | Chỉ gỡ sau khi luồng mới đạt | Seed Job chạy đạt |

## API/Contract Detail

**Có thay đổi contract không**: Có, chỉ thêm mới.

| Contract | Loại | Thay đổi | Backward compatible | Consumer bị ảnh hưởng |
|----------|------|----------|---------------------|-----------------------|
| `GET /api/version`, `GET /api/auth/version`, `GET /version.json` | API | Trả phiên bản đang chạy | Có | `deploy.yml` |

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Người vận hành | Có | Có | Có | Có | Có | Nhập bí mật, chạy `deploy.yml` |
| Workflow PR | Có | Không | Không | Không | Không | Không nhận secret |
| Workflow phát hành | Có | Image | Không | Không | Gọi `deploy.yml` | Token chỉ trên `flex-k8s` |
| `deploy.yml` | Có | Không | Manifest ba ứng dụng | Không | Có | `GITHUB_TOKEN` của `flex-k8s` |
| `flex_auth_app` | Dữ liệu | Dữ liệu | Dữ liệu | Dữ liệu | Không | Không đổi cấu trúc |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Không đổi schema; thêm role và quyền.
- **Database đích & Repo chứa migration**: `flex_core` (`core/architecture/system-map.md` §5). Không có migration mới. Role đặt ở `flex-k8s` theo tiền lệ `scripts/postgres-bootstrap.sh`.
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: xem [data-model.md](data-model.md).
- **Rủi ro & Cách xác minh dữ liệu**: thử quyền theo Quickstart 10. `flex_core` chưa có người dùng nên không cần chuyển dữ liệu.

## Chiến lược kiểm thử

- **Unit test**: `flex-k8s/tests/release.test.sh` cho `set-image.sh` và `verify.sh` (tag sai, app lạ, seq cũ, đạt, hết giờ, trả tag); test cho script ghi token reader với `kubectl` giả; xUnit cho endpoint phiên bản của Auth.
- **Integration / Contract test**: spike ESO với OpenBao trong namespace thử; SQL cấp quyền chạy hai lần trên PostgreSQL 16 tạm; `kubectl apply --dry-run=server` cho manifest.
- **Permission / Security test**: Quickstart 10; reader không đọc được `flex/postgres`; `pr.yml` không tham chiếu secret.
- **E2E / Manual / Quickstart validation**: [quickstart.md](quickstart.md).
- **Regression test**: `dotnet test` của Auth, build Gateway, Karma của FE. Spec FE hỏng từ trước thì báo người dùng quyết định, không tự bỏ qua.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT
- **Tài liệu cần cập nhật khi đóng feature**: Không áp dụng cho `docs/business`. Tài liệu vận hành: `flex-k8s/README.md`, `flex-k8s/AGENTS.md`, `flex-environment/SETUP_SERVER.md`, `core/architecture/system-map.md` §5 (Auth chuyển sang `flex_core`).

## Cấu trúc project

### Artifacts của feature
`specs/000057-automate-app-cicd/`: `spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`, `tasks.md` *(sinh bởi `/speckit-tasks`)*.

### Source code

```text
flex-k8s/
├── .github/workflows/app-build.yml          # mới, dùng chung
├── .github/workflows/deploy.yml             # mới
├── argocd/application.yaml                  # thêm flex-apps, loại thư mục khỏi flex
├── argocd/platform/external-secrets.yaml   # mới
├── argocd/install/kustomization.yaml        # chu kỳ 15 giây, công tắc email (replicas, mặc định 0)
├── argocd/install-argocd.sh                 # áp thêm platform
├── manifests/flex-secret-store/{clustersecretstore,externalsecret}.yaml   # mới
├── manifests/flex-auth-db/{configmap,cronjob,externalsecret}.yaml         # mới
├── manifests/flex-auth-service/{deployment,externalsecret}.yaml
├── manifests/flex-api-gateway/{deployment,externalsecret}.yaml
├── manifests/flex-microfrontend/deployment.yaml
├── scripts/release/{set-image,push-image,verify,rollback}.sh    # mới
├── tests/{release,auth-db-access}.test.sh   # mới
└── README.md, AGENTS.md
flex-environment/
├── mounts/openbao/{secrets,readers}.list
├── scripts/openbao/openbao-sync.sh          # gọi script dưới
├── scripts/openbao/k3s-reader-secret.sh     # mới
├── jenkins/tests/k3s-reader-secret.test.sh  # mới
└── SETUP_SERVER.md
flex-auth-service/
├── .github/workflows/{pr,release}.yml       # mới
├── Dockerfile
├── src/Flex.Auth/Controllers/AuthController.cs
├── tests/Flex.Auth.UnitTests/
└── Jenkinsfile                              # xóa ở bước cuối
flex-api-gateway/
├── .github/workflows/{pr,release}.yml       # mới
├── Dockerfile
├── src/Flex.ApiGateway/yarp.json
├── src/Flex.ApiGateway/Controllers/HomeController.cs
└── Jenkinsfile                              # xóa ở bước cuối
flex-microfrontend/
├── .github/workflows/{pr,release}.yml       # mới
└── Dockerfile
flex-jenkins/
└── job-dsl/misa.groovy                      # gỡ hai job ở bước cuối
```

**Quyết định cấu trúc**: workflow dùng chung đặt ở `flex-k8s` vì repo này công khai (repo riêng tư gọi được) và đã giữ cấu hình triển khai.

## Rollout & Rollback

- **Kế hoạch rollout**:
  1. Spike ESO trong namespace thử. Không đạt thì dừng, chuyển sang phương án dự phòng R2 và cập nhật plan.
  2. `flex-environment`: thêm khóa, reader và script; job `openbao-sync` chạy.
  3. **[OPS, một lần]** Điền `db_password` ở OpenBao (ba khóa `notification` chỉ cần khi bật email); tạo token Docker Hub và token GitHub, thêm vào ba repo ứng dụng.
  4. **[OPS, một lần]** Chạy `argocd/install-argocd.sh` để cài ESO và `flex-apps` (chưa bật tự đồng bộ).
  5. Lượt đầu: build image của cả ba ứng dụng, ghi ba tag vào `flex-k8s` trong một commit, bật tự đồng bộ cho `flex-apps`, rồi chạy `deploy.yml` cho từng ứng dụng để xác nhận.
  6. Chạy Quickstart, rồi gỡ job Jenkins và `Jenkinsfile`.
- **Rollback code/config**: trả commit trong `flex-k8s`; tắt `automated` của `flex-apps`. Secret trong cụm còn nguyên khi ESO dừng. Không xóa ExternalSecret khi chưa đổi sở hữu, vì Secret sẽ bị xóa theo.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: không có migration. Role lỗi thì sửa SQL và chạy lại CronJob. Dừng rollout nếu RAM trống của server dưới 500 MB.

Lượt đầu phải lên cùng nhau vì bước kiểm tra cần cả ba: endpoint phiên bản của Auth cần route mới ở Gateway, và đăng nhập cần Auth. Trước khi bật tự đồng bộ, Secret của Auth phải `Ready` và ba tag phải có trên Docker Hub.

## Observability & Debug

- **Log / Metric / Trace cần có**: mỗi lượt `deploy.yml` ghi app, tag cũ, tag mới, nguồn, số thứ tự, bước lỗi; trạng thái ExternalSecret; email khi `Degraded` hoặc đồng bộ lỗi nếu bật công tắc email (mặc định tắt).
- **Dữ liệu KHÔNG ĐƯỢC log**: mật khẩu, khóa ký, token OpenBao, GitHub, Docker Hub, connection string, nội dung Secret.
- **Cách kiểm tra sau release**: gọi endpoint phiên bản; `kubectl get externalsecret -A`; `kubectl top nodes`.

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

<!-- spec-business-hash: a31b10832929 -->
