# Kế hoạch triển khai: Triển khai bộ dịch vụ nền tảng cơ bản (giao diện web, cổng API, xác thực)

**Branch**: `000046-core-services-bootstrap` | **Ngày**: 2026-11-29 | **Chế độ Spec**: Full | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `/specs/000046-core-services-bootstrap/spec.md` và phạm vi repo tại `repos.md`

<!-- Chế độ Full: sinh đầy đủ các file Phase 0/1 (`research.md`, `data-model.md`, `contracts/`, `quickstart.md`). -->

## Tóm tắt

- **Yêu cầu chính từ spec**: Đưa giao diện web, cổng API và dịch vụ xác thực chạy cùng nhau trong k3s trên server Ubuntu mới để đăng nhập, đăng xuất và truy cập khu vực cần đăng nhập đi qua một điểm vào API duy nhất (MVP-001 đến MVP-005, US-001 đến US-003, FR-001 đến FR-012).
- **Hướng tiếp cận kỹ thuật**: Mã của ba dịch vụ đã có và auth đã chạy trên PostgreSQL, nên phần lớn công việc là triển khai: thêm manifest auth và FE vào `flex-k8s`, đổi route `/` của nginx k8s sang FE, tách route đăng nhập công khai ở gateway, thêm cơ chế tạo admin đầu tiên từ Secret, và xóa tài khoản mặc định khỏi chuỗi migration `aspnetidentity`. Bí mật đi từ OpenBao qua `set-secret.sh`.
- **Kết quả research**: Xem `research.md`: TQ-001 đến TQ-008 đã chốt; các phát hiện ngoài phạm vi được ghi nhận, không sửa.

## Phạm vi kỹ thuật

- **Trong phạm vi**: Sáu repo theo `repos.md`: `flex-k8s`, `flex-auth-service`, `flex-api-gateway`, `flex-microfrontend`, `flex-database`, `flex-environment`; cập nhật `docs/architecture/system-map.md` ở workstation sau khi triển khai.
- **Ngoài phạm vi kỹ thuật**: RabbitMQ trong cụm, CI/CD tự động cho FE, bảo vệ các route `agent-*`, sửa `UsersController` và `[Authorize]` của `logout`, xóa Oracle khỏi tài liệu của auth, SSO/MFA/thu hồi phiên (theo `spec.md` §15).

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: .NET 9 / ASP.NET Core (auth, gateway dùng YARP); Angular 16.1.4 (FE); YAML thuần cho k8s; Liquibase SQL cho PostgreSQL.
- **Service / Repo liên quan**: Theo `repos.md` (Edit: `flex-k8s`, `flex-auth-service`, `flex-api-gateway`, `flex-microfrontend`, `flex-database`, `flex-environment`; Skip: `flex-agent-service`, `flex-exchange-service`).
- **Convention skill áp dụng**: `flex-k8s`, `flex-microfrontend` (Dockerfile) và `flex-environment` → `flex-devops-engineering`; `flex-auth-service`, `flex-api-gateway` → `flex-dotnet-engineering`, `flex-codebase-architect`; `flex-database` → `flex-database-engineering`.
- **Lưu trữ & Phụ thuộc chính**: PostgreSQL 16 trong k3s (database `aspnetidentity`, spec 000044); OpenBao cho bí mật; nginx Docker của `flex-environment` làm cổng vào TLS. RabbitMQ chưa có (TQ-004).
- **Kiểm thử & Đơn vị deploy**: xUnit cho phần mới của auth; `liquibase validate/update-sql`; `kubectl apply --dry-run=client -R -f manifests/`; kịch bản quickstart đầu-cuối. Mỗi dịch vụ là một Deployment trong namespace `default`.
- **Mục tiêu hiệu năng & Ràng buộc**: Theo SC-001 đến SC-005 và NFR-001; dùng chuẩn mặc định, không đặt ngưỡng riêng. Replica 1 mỗi dịch vụ (học/test), request tối thiểu và chỉ đặt limit bộ nhớ theo mẫu manifest hiện có.

## Kiểm tra constitution

*GATE: Đánh giá trước Phase 0 và xác nhận lại sau Phase 1 design.*

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Mọi MVP, US, FR, BR, SEC, NFR có dòng trong bảng Traceability bên dưới |
| Test & Security Gate | Pass | Pass | Unit test cho bootstrap admin; kịch bản quickstart cho 401, 503, đăng nhập sai và không lộ bí mật; bí mật chỉ qua OpenBao và Secret |
| Compatibility & DB Placement (VI) | Pass | Pass | Database đích `aspnetidentity`, repo migration `flex-database`; dẫn chứng `system-map.md` (PostgreSQL riêng của auth) và `specs/000044-postgres-database-deployment` |
| Observability & Complexity Gate | Pass | Pass | Log ra stdout, Logstash tắt, không log mật khẩu hay token; không thêm abstraction mới ngoài một dịch vụ bootstrap nhỏ |
| Specialist Skill Gate | Pass | Pass | Đã route và đọc `flex-devops-engineering`, `flex-dotnet-engineering`, `flex-database-engineering`, `flex-codebase-architect` trước khi chốt quyết định |

## Câu hỏi kỹ thuật & Quyết định thiết kế

Chi tiết lý do và phương án loại ở `research.md`.

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Nơi triển khai và cách đóng gói | Ba Deployment trong namespace `default` của k3s, manifest ở `flex-k8s`, mỗi app một thư mục, Service ClusterIP | Đúng quy ước repo và spec §14; cùng namespace với nginx, gateway, postgres | Docker Compose trong môi trường chung (trái phạm vi) |
| DEC-002 | Hệ lưu trữ auth | `aspnetidentity` trong PostgreSQL k3s, schema bằng Liquibase của `flex-database` | Tiền lệ `system-map.md` và 000044; mã auth đã dùng PostgreSQL | EF migration; giữ Oracle |
| DEC-003 | Tài khoản mặc định đã seed | Changeset mới `1.2.0` xóa `admin`, `admin2` ở mọi môi trường | Người dùng đã duyệt; đúng BR-004 | Context riêng cho k3s; sửa BR-004 |
| DEC-004 | Admin đầu tiên | Bootstrap khi khởi động từ cấu hình, idempotent, mật khẩu từ Secret; xóa `IdentitySeed` chết | Không đưa mật khẩu vào kho mã (FR-012) | Chèn SQL với băm sinh ngoài; endpoint tạo admin công khai |
| DEC-005 | RabbitMQ | Không triển khai; auth khởi động được khi không có broker; outbox chờ trong database | Giữ phạm vi nhỏ; audit vẫn lưu | Triển khai RabbitMQ; sửa mã tắt publisher |
| DEC-006 | Phục vụ FE | Deployment `flex-microfrontend` (nginx-unprivileged) và nginx k8s `location /` dùng `proxy_pass` biến kèm `resolver` | Nginx không CrashLoop khi FE chưa chạy | Nhúng file tĩnh vào nginx k8s; `proxy_pass` trực tiếp |
| DEC-007 | Bắt buộc đăng nhập ở cổng | Hai route: `auth-login` (`anonymous`) và `auth-api` (`default`) | Đáp ứng FR-008 mà không đổi route `agent-*` | Chỉ dựa `[Authorize]` của auth; `FallbackPolicy` toàn cục |
| DEC-008 | Địa chỉ nội bộ của auth | Service `flex-auth-service` cổng 8080 | Khớp đích sẵn có trong `yarp.json`, không đổi mã gateway | Cổng 80 kèm ghi đè địa chỉ bằng biến môi trường |
| DEC-009 | Chặn truy cập chéo | NetworkPolicy: auth chỉ nhận từ pod `app=flex-api-gateway` cổng 8080; FE chỉ nhận từ `app=nginx`; pod auth gắn nhãn `postgres-access: "true"` | Cùng mẫu NetworkPolicy gateway và postgres hiện có; SEC-001 | Không giới hạn truy cập nội bộ |
| DEC-010 | Bí mật | Khóa ký dùng chung và mật khẩu admin thêm vào `secrets.list`; đồng bộ bằng job `infra/openbao-sync`; đưa vào cụm bằng `set-secret.sh` | Tái dùng quy trình sẵn có; không bí mật trong Git | ConfigMap hoặc manifest chứa bí mật |

## Thiết kế tổng quan

- **Luồng xử lý chính**: Trình duyệt → nginx Docker (TLS, `flex-environment`) → NodePort 30080 → nginx k8s. `/` → Service FE; `/api/` → Service gateway → YARP → Service auth → PostgreSQL `aspnetidentity`. Đăng nhập: gateway cho qua `login`, auth kiểm tra mật khẩu, ghi lịch sử và outbox, trả token; các yêu cầu sau mang token, gateway kiểm tra chữ ký, issuer, audience và hạn trước khi chuyển tiếp.
- **Component / Module tham gia & Boundary**: `flex-k8s` giữ toàn bộ manifest và script vận hành; mỗi repo dịch vụ chỉ chứa mã và Dockerfile của nó; `flex-database` giữ migration; `flex-environment` chỉ giữ khai báo bí mật và nginx Docker. Bootstrap admin nằm trong auth, băm mật khẩu bằng `IPasswordHasher<User>` hiện có và tạo người dùng qua `IUserRepository` (`IUserService.CreateAsync` tự sinh mật khẩu ngẫu nhiên nên không dùng được), không thêm mediator.
- **Luồng lỗi & Idempotency / Concurrency**: Auth ngừng thì gateway trả 503 hoặc 504 (timeout 4 giây). Bootstrap admin kiểm tra tồn tại trước khi tạo và dựa vào ràng buộc duy nhất của database khi nhiều pod khởi động cùng lúc (replica 1 nên rủi ro thấp). `restart.sh` apply lặp lại là an toàn. Changeset xóa tài khoản dùng khóa nghiệp vụ nên chạy lại không ảnh hưởng.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID (`MVP`/`US`/`FR`/`BR`/`SEC`/`NFR`) | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| MVP-001 / US-001 / FR-001, FR-003 | P1 | Image FE phục vụ bản build tĩnh có SPA fallback; nginx k8s chuyển `/` tới FE; route guard sẵn có đưa về trang đăng nhập | `flex-microfrontend/Dockerfile`, `nginx.conf`; `flex-k8s/manifests/flex-microfrontend/`, `manifests/nginx/configmap.yaml` | `GET /` | Không áp dụng | Quickstart kịch bản 3 (trình duyệt) |
| US-001 / FR-002, FR-004, FR-005 | P1 | Dùng `login`, `logout` sẵn có của auth; xác minh thông báo lỗi chung | `flex-auth-service/src/Flex.Auth/Controllers/AuthController.cs` (chỉ kiểm chứng) | `contracts/auth-gateway.md` | `users`, `login_history` | Quickstart kịch bản 3 |
| MVP-002 / US-002 / FR-006, FR-007 | P1 | Một điểm vào `/api/` qua nginx k8s và gateway; route `auth-api` chuyển nguyên kết quả | `flex-api-gateway/src/Flex.ApiGateway/yarp.json`; Service auth cổng 8080 | `contracts/auth-gateway.md` | Không áp dụng | Quickstart kịch bản 3 (AC-004) |
| US-002 / FR-008 | P1 | Tách `auth-login` công khai khỏi `auth-api` dùng policy `default` | `flex-api-gateway/src/Flex.ApiGateway/yarp.json` | `contracts/auth-gateway.md` | Không áp dụng | Quickstart kịch bản 3 (AC-005), kịch bản 4 (AC-006) |
| MVP-003 / BR-001, BR-002 | P1 | Auth kiểm tra thông tin đăng nhập và cấp token có hạn (chưa kiểm tra trạng thái hoạt động hay khóa tài khoản: hạn chế đã chấp nhận, spec §15); gateway xác minh bằng khóa ký dùng chung và cùng issuer, audience | `flex-k8s/manifests/flex-auth-service/`, `manifests/flex-api-gateway/` | Không đổi | `users` | Quickstart kịch bản 3 |
| MVP-004 / US-003 / FR-009, FR-010, FR-011, NFR-001 | P2 | Manifest có probe và `restart.sh` theo thứ tự; correlation id có sẵn trong hai dịch vụ; tài liệu trong README `flex-k8s` | `flex-k8s/README.md`, `manifests/*/deployment.yaml` | `/health`, `/health/live`, `/health/ready`, `/healthz` | Không áp dụng | Quickstart kịch bản 2 và 4 |
| MVP-005 / BR-003, BR-004 | P1 | Bootstrap admin từ cấu hình; changeset xóa `admin`, `admin2`; route công khai chỉ gồm login và health | `flex-auth-service/src/Flex.Infrastructures/Persistence/Seeds/`, `flex-database/aspnetidentity/changelog/releases/1.2.0/` | Không đổi | `users`, `roles`, `user_roles` | Unit test bootstrap; quickstart kịch bản 1 và 3 |
| FR-012 / SEC-002 / SEC-003 | P1 | Bí mật qua OpenBao và Secret k8s; cấu hình thường qua ConfigMap; xóa mật khẩu viết cứng khỏi mã | `flex-environment/mounts/openbao/secrets.list`; `set-secret.sh`; `flex-auth-service` | Không áp dụng | Không áp dụng | Quickstart kịch bản 5; pre-commit secret guard |
| SEC-001 | P1 | NetworkPolicy giới hạn nguồn vào auth và FE; route cần đăng nhập bị chặn ở cổng | `flex-k8s/manifests/*/networkpolicy.yaml` | Không đổi | Không áp dụng | Quickstart kịch bản 3 và 4 |
| Spec §11 (audit) | P1 | Dùng `login_history` và `outbox_messages` sẵn có; xác minh ghi cả đăng nhập sai | `flex-auth-service` (chỉ kiểm chứng) | Không đổi | `login_history`, `outbox_messages` | Truy vấn sau kịch bản 3 |
| SC-001 đến SC-005 | P1/P2 | Nghiệm thu bằng quickstart | `quickstart.md` | Không áp dụng | Không áp dụng | Quickstart toàn bộ |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Một changeset xóa hai tài khoản mặc định; không tạo bảng | Môi trường khác dùng chuỗi `aspnetidentity` mất hai tài khoản này; forward-only | `liquibase validate`, `update-sql`, rồi truy vấn `users` sau khi áp dụng |
| API / Contract | Tách route đăng nhập công khai khỏi phần còn lại của `/api/auth/` | Không phá vỡ: login vẫn công khai | Quickstart kịch bản 3 |
| Permission / Security | Gateway bắt buộc token cho `/api/auth/` ngoài login; NetworkPolicy; không có tài khoản mặc định | Hiểu sai hành vi YARP có thể để lộ route; `UsersController` không có `[Authorize]` nhưng không được định tuyến | Gọi thật với và không có token; kiểm tra không có route tới `/api/users` |
| Logging / Audit | Log ra stdout, Logstash tắt trong ConfigMap; audit qua `login_history` | Lộ mật khẩu hoặc token trong log; outbox tăng dần khi chưa có broker | Quickstart kịch bản 5; theo dõi kích thước `outbox_messages` |
| UI / UX | Thay trang "Đang xây dựng" bằng giao diện thật; luồng đăng nhập sẵn có | Cache bản build cũ; SPA fallback sai làm 404 khi tải lại trang con | Trình duyệt: tải lại trang con sau đăng nhập |
| Job / Worker / Integration | Outbox processor không gửi được vì chưa có broker | Log lỗi mỗi 5 giây; không ảnh hưởng readiness nếu đúng mô tả research | Quan sát log và readiness của auth |

## API/Contract Detail

**Có thay đổi contract không**: Có — chỉ thay đổi chính sách xác thực của route, không đổi endpoint hay payload. Chi tiết: `contracts/auth-gateway.md`.

| Contract | Loại | Thay đổi | Backward compatible | Consumer bị ảnh hưởng |
|----------|------|----------|---------------------|-----------------------|
| `POST /api/auth/login` qua gateway | API | Tách route `anonymous` riêng | Có | `flex-microfrontend` |
| `/api/auth/{**catch-all}` qua gateway | API | Yêu cầu người dùng đã xác thực tại cổng | Có (auth đã yêu cầu cho `me`; `logout` trước đó chưa chặn ở auth) | `flex-microfrontend` |

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Chưa đăng nhập | Trang đăng nhập | Phiên (đăng nhập) | Không | Không | Không | Chỉ `login`, trang tĩnh và health |
| Người dùng đã đăng nhập | `me` | Không | Không | Phiên (đăng xuất) | Không | Cần token hợp lệ, chưa hết hạn |
| Quản trị (Admin) | Như người dùng đã đăng nhập | Không | Không | Không | Không | Không có API quản trị nào được mở qua cổng trong feature này |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Có — chỉ dữ liệu, không đổi schema: xóa hai bản ghi seed.
- **Database đích & Repo chứa migration**: Database `aspnetidentity` trong PostgreSQL k3s; migration nằm ở repo `flex-database`, thư mục `aspnetidentity/changelog`. Dẫn chứng: `docs/architecture/system-map.md` mục Data Architecture (PostgreSQL riêng của `flex-auth-service`, không thuộc `flexdb`; thư mục `flex-database/aspnetidentity` theo quy ước versioned của repo) và `specs/000044-postgres-database-deployment` (database `aspnetidentity` trong k3s). Không mâu thuẫn tiền lệ nên không cần TQ thêm.
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: Thêm `releases/1.2.0/changelog.xml` và file SQL kèm theo, include trong `db.changelog-master.xml` sau `1.1.0`. Xóa `users` có `normalized_user_name` là `ADMIN`, `ADMIN2` cùng bản ghi phụ thuộc (`user_roles`, `user_claims`, `login_history` nếu có ràng buộc khóa ngoại); role, permission và claim của role giữ nguyên. Thứ tự xóa và danh sách bảng phụ thuộc lấy từ SQL release 1.0.0 khi implement. Xem `data-model.md`.
- **Rủi ro & Cách xác minh dữ liệu**: Sau `update`, `select count(*) from users` bằng 0 cho đến khi bootstrap chạy; sau bootstrap có đúng một người dùng thuộc Admin; `liquibase history` ghi nhận changeset.

## Chiến lược kiểm thử

- **Unit test**: Dịch vụ bootstrap admin của auth: không có mật khẩu thì bỏ qua; đã có Admin thì không tạo; chưa có thì tạo đúng một; mật khẩu không xuất hiện trong log. Nếu repo chưa có project test thì tạo project xUnit tối thiểu chỉ cho phần này.
- **Integration / Contract test**: Không áp dụng riêng ở mức mã — hành vi route và đăng nhập kiểm bằng quickstart trên cụm thật, vì kết quả phụ thuộc cấu hình YARP, nginx và NetworkPolicy.
- **Permission / Security test**: Không token, token sai, token hết hạn tới `me` và `logout` (401 từ gateway); đăng nhập sai (thông báo chung); không có đường tới `/api/users`.
- **E2E / Manual / Quickstart validation**: `quickstart.md` kịch bản 1 đến 5.
- **Regression test**: `dotnet build` và `dotnet test` của auth và gateway; trình duyệt tải lại trang con của FE; các route `agent-*` của gateway không đổi.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT
- **Tài liệu hiện hữu đã cập nhật**: Không áp dụng
- **Cập nhật còn lại sau implementation**: `docs/architecture/system-map.md` (dòng `flex-k8s`, `flex-environment`, dòng PostgreSQL k3s và dòng datastore của auth) và `flex-k8s/README.md`; không thuộc tài liệu nghiệp vụ.

## Cấu trúc project

### Artifacts của feature
`specs/000046-core-services-bootstrap/`: `spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/auth-gateway.md`, `quickstart.md`, `tasks.md` *(sinh bởi `/speckit-tasks`)*.

### Source code

```text
flex-k8s/
├── manifests/
│   ├── flex-auth-service/        # mới: configmap, deployment, networkpolicy, service
│   ├── flex-microfrontend/       # mới: deployment, networkpolicy, service
│   └── nginx/configmap.yaml      # sửa: location / chuyển tới FE
└── README.md                     # sửa: thứ tự triển khai và Secret của auth, FE

flex-auth-service/
├── src/Flex.Infrastructures/Persistence/Seeds/   # thay IdentitySeed chết bằng bootstrap admin từ cấu hình
├── src/Flex.Auth/Extensions/                      # gọi bootstrap khi khởi động
└── tests/                                         # project test cho phần bootstrap (nếu chưa có)

flex-api-gateway/
├── src/Flex.ApiGateway/yarp.json                  # tách route auth-login và auth-api
└── CHANGELOG.md

flex-microfrontend/
├── Dockerfile                    # mới: build Angular rồi chạy bằng nginx-unprivileged
├── nginx.conf                    # mới: SPA fallback, /healthz
└── .dockerignore                 # mới: loại node_modules, dist, .angular

flex-database/
└── aspnetidentity/changelog/
    ├── db.changelog-master.xml   # sửa: include release 1.2.0
    └── releases/1.2.0/           # mới: changelog.xml và SQL xóa tài khoản mặc định

flex-environment/
├── mounts/openbao/secrets.list   # sửa: thêm khóa jwt và auth
├── README.md                     # sửa: bỏ mô tả lỗi thời của docker-compose.app.yml
└── SETUP_SERVER.md               # sửa: như trên
```

**Quyết định cấu trúc**: Manifest theo mẫu sẵn có của `flex-k8s` (mỗi app một thư mục, mỗi resource một file theo kind, tên app trùng tên Deployment để `restart.sh` hoạt động). Mã chỉ sửa ở repo sở hữu nó; workstation chỉ chứa tài liệu (Nguyên tắc I).

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**: Theo thứ tự: (1) áp Liquibase `aspnetidentity`; (2) tạo Secret; (3) auth; (4) gateway; (5) FE; (6) nginx k8s `location /`. Bootstrap admin chỉ chạy khi có `BootstrapAdmin__Password`; bỏ khóa này là tắt. Image pin tag cụ thể; chưa có feature flag khác.
- **Rollback code/config**: `kubectl rollout undo deployment/tên` cho từng dịch vụ; khôi phục ConfigMap nginx về bản trước rồi `bash restart.sh nginx`; xóa manifest FE/auth chỉ khi đã khôi phục route.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: Changeset xóa tài khoản là forward-only, không có rollback; phục hồi bằng bootstrap tạo lại admin. Không xóa PVC `postgres-data`. Kích hoạt rollback ứng dụng khi readiness không đạt trong thời gian khởi động hoặc đăng nhập đầu-cuối thất bại sau triển khai.

## Observability & Debug

- **Log / Metric / Trace cần có**: Log stdout định dạng ECS đã có ở auth và gateway, `service.name` theo từng dịch vụ, `X-Correlation-Id` xuyên suốt; health probe cho cả bốn ứng dụng; audit đăng nhập qua `login_history`.
- **Dữ liệu KHÔNG ĐƯỢC log**: Mật khẩu (kể cả mật khẩu admin đầu tiên), token JWT, khóa ký, chuỗi kết nối, giá trị Secret.
- **Cách kiểm tra sau release**: `kubectl rollout status` và `kubectl get pods`; `curl` các endpoint health; chạy quickstart kịch bản 3 và 5; theo dõi log lỗi của outbox processor.

## Theo dõi độ phức tạp

> Chỉ điền khi có ngoại lệ vi phạm Constitution cần biện minh; mặc định ghi `Không có vi phạm.`

Không có vi phạm.

| ID / Nguyên tắc | Vì sao cần | Phương án đơn giản hơn bị loại vì | Người phê duyệt & Hạn xử lý |
|-----------------|------------|-----------------------------------|-----------------------------|
| Không áp dụng | — | — | — |

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` (nếu chạm repo con) đã rõ, khớp MVP của `spec.md`.
- [x] Mọi câu hỏi kỹ thuật chặn thiết kế/task đã được chốt (trong `research.md` hoặc bảng quyết định ở trên).
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã map sang module/path, contract, data và kiểm thử.
- [x] Database đích và repo chứa migration đã đối chiếu `docs/architecture/system-map.md` (hoặc ghi `Không áp dụng`).
- [x] Chiến lược kiểm thử, rollout/rollback và observability (kèm danh mục cấm log secret) đã rõ.
- [x] Khối cấu trúc source code đã thay hoàn toàn bằng path thật (không còn cây thư mục mẫu).
- [x] Bảng Kiểm tra constitution không còn blocker chưa được phê duyệt.
