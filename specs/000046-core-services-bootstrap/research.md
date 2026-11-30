# Nghiên cứu Phase 0: Triển khai bộ dịch vụ nền tảng cơ bản (000046)

Ngày: 2026-11-29. Mọi kết luận lấy từ mã và cấu hình thực tế của các repo trong `repos.md`; giá trị bí mật không được ghi lại.

## Hiện trạng đã xác minh

| Hạng mục | Hiện trạng | Nguồn |
| --- | --- | --- |
| Auth: datastore | Mã đã dùng PostgreSQL (`UseNpgsql`), ánh xạ tên bảng/cột chữ thường, không còn package Oracle. `CLAUDE.md` của repo và spec `000009` (Bản nháp) còn nói Oracle: tài liệu lỗi thời | `flex-auth-service/src/Flex.Infrastructures/EntityFrameworkCore/EntityFrameworkCoreExtensions.cs`, `Persistence/Configurations/UserConfiguration.cs` |
| Auth: endpoint | `POST /api/auth/login` và `/logout` (logout hiện chưa có `[Authorize]`), `GET /api/auth/me` (`[Authorize]`), `GET /health` công khai; `UsersController` không có `[Authorize]` | `Controllers/AuthController.cs`, `UsersController.cs`, `Extensions/ApplicationExtensions.cs` |
| Auth: RabbitMQ | `AddRabbitMQ` bắt buộc khai báo host/user/password/exchange khi khởi động; `RabbitMQStartupVerification` chỉ cảnh báo và vẫn chạy khi broker không với tới được; `OutboxProcessorBackgroundService` thử gửi mỗi 5 giây và ghi lỗi nếu thất bại | `Messaging/RabbitMQ/RabbitMQExtensions.cs`, `RabbitMQStartupVerification.cs`, `Outbox/OutboxProcessorBackgroundService.cs` |
| Auth: tài khoản đầu tiên | `IdentitySeed.InitAsync` không được gọi ở đâu, chứa email và mật khẩu viết cứng trong mã nguồn | `Persistence/Seeds/IdentitySeed.cs` |
| Gateway | YARP: `/api/auth/**` tới cluster `auth-service` (đích `http://flex-auth-service:8080/`, health `/health`, timeout 4 giây). Route không khai báo `AuthorizationPolicy`. JWT kiểm tra issuer, audience, hạn và khóa ký. `/health/live`, `/health/ready` có sẵn | `src/Flex.ApiGateway/yarp.json`, `Controllers/HealthController.cs`, `Flex.Infrastructures/Authentication/AuthenticationExtensions.cs` |
| Issuer/Audience | Auth và gateway cùng `luyenhaidangit` / `flex` | `appsettings.json` của auth, `manifests/flex-api-gateway/configmap.yaml` |
| FE | Angular 16.1.4, build ra `dist/skote`; gọi `POST /api/auth/login` và `/logout` bằng đường dẫn tương đối; `environment.prod.ts` có `apiBaseUrl: ''` (cùng origin). Chưa có Dockerfile hay Jenkinsfile | `flex-microfrontend/angular.json`, `src/app/core/auth/auth.service.ts`, `src/environments/environment.prod.ts` |
| k8s | Đã có manifest `nginx`, `postgres`, `flex-api-gateway` (chưa apply). Nginx k8s: `/api/` tới gateway, `/argocd`, còn `/` trả trang "Đang xây dựng". Chưa có manifest auth và FE | `flex-k8s/manifests/` |
| Database | Database `aspnetidentity` trong PostgreSQL k3s đã có manifest (000044, chưa triển khai), hiện trống. Chuỗi Liquibase PostgreSQL ở `flex-database/aspnetidentity/changelog` (release 1.0.0 tạo schema và seed role/permission/`admin`; 1.1.0 seed `admin2`) | `flex-database/aspnetidentity/changelog/releases/`, `docs/architecture/system-map.md` |
| OpenBao | `secrets.list` chưa có khóa cho JWT hay tài khoản quản trị đầu tiên; mật khẩu role `aspnetidentity` đã có (`postgres aspnetidentity_db_password`) | `flex-environment/mounts/openbao/secrets.list` |

## Quyết định nghiên cứu

### TQ-001 — Hệ lưu trữ và schema của auth

- **Quyết định**: Dùng database `aspnetidentity` trong PostgreSQL k3s; schema áp bằng Liquibase hiện có của `flex-database`, không dùng EF migration trong auth.
- **Lý do**: Đã có tiền lệ `system-map.md` (PostgreSQL của auth là database riêng) và spec 000044. Mã auth đã chạy trên PostgreSQL nên không cần thêm công việc bỏ Oracle trong feature này.
- **Phương án loại**: Tạo schema bằng EF migration (trùng nguồn sự thật với `flex-database`, trái Constitution VI); giữ Oracle (trái ADR-002).
- **Việc phải kiểm chứng**: `liquibase validate` và `update-sql` trên chuỗi `aspnetidentity` cho thấy SQL release 1.0.0 hợp lệ trên PostgreSQL 16 và khớp tên bảng/cột mà EF của auth dùng.
- **Kết quả kiểm chứng (2026-11-29)**: `liquibase validate` và `update-sql` (offline, PostgreSQL) chạy thành công trên chuỗi gồm release 1.2.0 mới; 11 bảng và mọi cột trong `HasColumnName`/`ToTable` của `Flex.Infrastructures/Persistence/Configurations` đều có trong `01-init-schema.sql`, không lệch. Schema không có khóa ngoại nên changeset 1.2.0 xóa bản ghi phụ thuộc theo `USER_ID` (`USER_ROLES`, `USER_CLAIMS`, `USER_LOGINS`, `USER_TOKENS`) và giữ `LOGIN_HISTORIES` làm bản ghi audit. Bảng lịch sử đăng nhập tên thật là `login_histories`. Điều kiện PostgreSQL trong k3s đã chạy (T055) chưa xác minh vì chưa được phép chạy lệnh trên cụm.

### TQ-002 — Tài khoản mặc định đã seed trong kho mã

- **Vấn đề**: Release 1.0.0 và 1.1.0 seed `admin` và `admin2` kèm mật khẩu băm, trái BR-004.
- **Quyết định** (người dùng đã duyệt): thêm changeset forward-only mới xóa hai tài khoản này theo `normalized_user_name` (kèm bản ghi phụ thuộc), chạy ở mọi môi trường dùng chuỗi `aspnetidentity`. Không sửa changeset đã có.
- **Phương án loại**: Gắn context riêng cho k3s (chuỗi migration phân nhánh theo môi trường); giữ tài khoản seed và nới BR-004.
- **Hệ quả**: Mọi môi trường khác đang dùng hai tài khoản này sẽ mất chúng khi chạy lại Liquibase; phải được nêu trong ghi chú release.

### TQ-003 — Tài khoản quản trị đầu tiên

- **Quyết định**: Auth tạo admin đầu tiên khi khởi động từ cấu hình `BootstrapAdmin` (tên đăng nhập, email, mật khẩu), chỉ khi có mật khẩu và chưa có tài khoản Admin; idempotent. Mật khẩu từ OpenBao qua Secret k8s. Tái dùng `IUserService`/`IPasswordHasher` hiện có thay vì `IdentitySeed` (chưa xác minh `UserManager`/`RoleManager` có được đăng ký); xóa `IdentitySeed` chết cùng thay đổi vì chính thay đổi này thay thế nó.
- **Lý do**: Không thể băm mật khẩu kiểu ASP.NET Identity bằng SQL; cách này không để mật khẩu trong kho mã (FR-012, BR-004).
- **Phương án loại**: Sinh băm ngoài rồi chèn SQL (thủ công, dễ để lộ băm trong kho); mở endpoint tạo admin công khai (lỗ hổng).

### TQ-004 — RabbitMQ khi chưa triển khai

- **Quyết định**: Không triển khai RabbitMQ trong feature này. Auth cấu hình giá trị giữ chỗ cho các khóa `RabbitMQ__*` bắt buộc; broker không với tới được thì auth vẫn khởi động (đã có trong mã) và bản ghi outbox ở trạng thái chờ xử lý trong database.
- **Lý do**: Giữ phạm vi nhỏ; sự kiện đăng nhập vẫn lưu trong database (đáp ứng audit §11). Đánh đổi: log lỗi mỗi 5 giây và bảng outbox tăng dần tới khi có broker.
- **Phương án loại**: Triển khai RabbitMQ trong cụm (thêm dịch vụ có trạng thái, ngoài phạm vi); tắt publisher bằng thay đổi mã (không cần nếu kiểm chứng cho thấy không ảnh hưởng readiness).
- **Điều kiện xem lại**: Có consumer thật cho sự kiện đăng nhập, hoặc bảng outbox vượt ngưỡng vận hành.

### TQ-005 — Phục vụ giao diện web

- **Quyết định**: Deployment riêng `flex-microfrontend` (image nginx-unprivileged chứa bản build tĩnh, SPA fallback về `index.html`), Service ClusterIP; nginx k8s chuyển `location /` tới đó bằng `proxy_pass` dùng biến và `resolver` (cùng kiểu `/argocd`) để FE chưa chạy chỉ gây 502 cho `/`, không làm nginx CrashLoop.
- **Phương án loại**: Nhúng file tĩnh vào nginx k8s (đổi image/ConfigMap mỗi lần build FE); `proxy_pass` trực tiếp như `/api/` (nginx CrashLoop nếu thiếu Service lúc khởi động).

### TQ-006 — Bắt buộc đăng nhập ở cổng API

- **Quyết định**: Tách route `/api/auth/login` với `AuthorizationPolicy: anonymous` khỏi route còn lại của `/api/auth/**` dùng `default` (cần người dùng đã xác thực). Các route `agent-*` giữ nguyên, không đổi trong feature này.
- **Việc phải kiểm chứng**: hành vi YARP khi route không khai báo policy và khi khai báo `default`/`anonymous` trên phiên bản YARP đang dùng; kiểm bằng gọi thật (quickstart).
- **Phương án loại**: Chỉ dựa vào `[Authorize]` của auth (không chặn ở cổng, trái FR-008); đặt `FallbackPolicy` toàn cục (đổi hành vi các route `agent-*`).

### TQ-007 — Địa chỉ nội bộ của auth

- **Quyết định**: Service `flex-auth-service` mở cổng 8080 (khác Service gateway dùng 80) để khớp đích đã có trong `yarp.json` (`http://flex-auth-service:8080/`), không phải sửa mã hay cấu hình gateway ngoài route.
- **Phương án loại**: Service cổng 80 kèm ghi đè địa chỉ đích bằng biến môi trường (phụ thuộc thứ tự nạp cấu hình chưa xác minh).

### TQ-008 — Khóa ký JWT và bí mật

- **Quyết định**: Một khóa ký dùng chung cho auth và gateway, lưu OpenBao secret `jwt` khóa `secret_key`; mật khẩu admin đầu tiên ở secret `auth` khóa `bootstrap_admin_password`. Khai báo thêm vào `mounts/openbao/secrets.list`, đồng bộ bằng job `infra/openbao-sync`, đưa vào cụm bằng `set-secret.sh` (đã có ràng buộc khóa ký tối thiểu 32 ký tự). Chuỗi kết nối PostgreSQL dựng từ `aspnetidentity_db_password` sẵn có.
- **Phương án loại**: Đặt khóa trong ConfigMap hoặc manifest (lộ bí mật).

## Phát hiện ngoài phạm vi (ghi nhận, không sửa)

- `UsersController` (kể cả `POST /api/users/create`) không có `[Authorize]`; không bị lộ ra ngoài vì gateway chỉ định tuyến `/api/auth/**`. Cần sửa ở feature riêng trước khi mở thêm route.
- `POST /api/auth/logout` chưa có `[Authorize]` trong auth; gateway sẽ chặn khi route yêu cầu đăng nhập.
- `IdentitySeed.cs` chứa thông tin đăng nhập viết cứng trong lịch sử Git của `flex-auth-service`; cần xoay mật khẩu nếu từng dùng thật.
- `CLAUDE.md` của `flex-auth-service` và spec `000009` còn mô tả Oracle; `flex-environment/README.md` mục Docker Compose Layout còn ghi `docker-compose.app.yml` chứa Flex AI Gateway.
