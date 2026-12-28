# Research: Đưa dịch vụ quản lý AI Agent lên môi trường dev

## Hiện trạng đã đọc (2026-12-28)

- `flex-agent-service` chưa có Dockerfile, workflow, endpoint `/health` hay endpoint phiên bản. Test không cần database ngoài (EF InMemory).
- `appsettings.json` đang commit có giá trị ở `ConnectionStrings`, `Meta:AppSecret`, `Meta:WebhookVerifyToken`, `TokenEncryption:Key`, `JwtSettings:SecretKey`; `appsettings.Example.json` cũng có mật khẩu Redis. Khóa JWT này khác khóa mẫu trong repo của Auth và Gateway.
- `GET /api/channels/instagram/connections` không có `[Authorize]`. Gateway chuyển tiếp các route Agent mà không đặt policy, nên việc chặn hiện hoàn toàn dựa vào dịch vụ Agent.
- Cụm k3s chưa có Redis, Ollama và Logstash. Dịch vụ bắt buộc `ConnectionStrings:Redis` khác rỗng lúc khởi động nhưng chỉ kết nối khi dùng tới kênh.
- `yarp.json` của Gateway trỏ cluster `agent-service` tới `host.docker.internal:7002`; `yarp.Development.json` ghi đè địa chỉ local riêng.
- Nginx trong k3s không đặt `client_max_body_size` ở `/api/` nên dùng mặc định 1 MB. Ảnh 2 MB gửi dạng base64 thành khoảng 2,8 MB.
- Auth tạo người dùng với mật khẩu ngẫu nhiên và không có cách đặt mật khẩu biết trước, trừ admin đầu tiên.
- Server: 3915 MB RAM, còn khoảng 1,1 GB. Pod Auth đo được 98 Mi, Gateway 54 Mi.

## R1 — Luồng phát hành

- **Quyết định**: dùng nguyên luồng `000057` (`app-build.yml`, `deploy.yml`, Argo CD `flex-apps`), thêm `flex-agent-service` làm ứng dụng thứ tư.
- **Lý do**: có sẵn chống bản cũ ghi đè, quay về bản cũ và chọn tag cũ; FR-009 yêu cầu dùng chung.
- **Loại**: pipeline riêng hoặc Jenkins (thêm một cách phát hành, build trên server thiếu RAM).

## R2 — Chặn giá trị nhạy cảm trước khi công bố

- **Quyết định**: thêm `flex-k8s/scripts/release/check-image.sh`. `app-build.yml` build image vào máy chạy, kiểm tra, rồi mới `docker push` đúng image đó. Bật bằng input `check_image`, mặc định `false`; chỉ `flex-agent-service` bật.
- **Kiểm gì**: mọi file JSON cấu hình của ứng dụng, biến môi trường khai trong image, và sự có mặt của `.env`, `*.pem`, `*.key`, `*.pfx` trong `/app`. Khóa có tên chứa password, secret, token, key hoặc connection string có mật khẩu mà khác rỗng và khác `CHANGE_ME` là vi phạm. Chỉ in đường dẫn file và tên khóa.
- **Lý do**: giá trị cần chặn là chuỗi tự đặt trong JSON, công cụ quét theo mẫu (Trivy, gitleaks) dễ bỏ sót. Kiểm theo tên khóa bắt được và báo đúng tên mục như AC-006.
- **Vì sao mặc định tắt**: image của Auth và Gateway đang chứa giá trị trong `appsettings.json`; bật ngay sẽ chặn phát hành của hai ứng dụng này. Dọn chúng là việc riêng, ngoài phạm vi spec.
- **Loại**: chỉ quét mã nguồn (không chứng minh được nội dung image); quét sau khi push (đã công khai).

## R3 — Xác nhận sau triển khai bằng phiên đăng nhập thật

- **Quyết định**: Auth tạo và đồng bộ tài khoản `release-check` khi khởi động, theo mẫu `BootstrapAdminService`, mật khẩu từ OpenBao. `verify.sh` với `flex-agent-service` đăng nhập bằng tài khoản này rồi gọi `GET /api/v1/agents`; HTTP 200 mới là đạt.
- **Lý do**: một lần gọi chứng minh cả ba điều của FR-010: đúng đường đi qua web, database đọc được, khóa ký khớp với Auth. Đây cũng là cách duy nhất phát hiện khóa lệch (spec §6).
- **Bảo vệ**: tài khoản không có vai trò nào; mật khẩu nằm ở OpenBao và GitHub secret `RELEASE_CHECK_PASSWORD` của `flex-k8s`; Auth nhận qua Secret riêng, khai báo `optional`, nên thiếu mật khẩu không ảnh hưởng Auth. Thiếu GitHub secret thì `deploy.yml` dừng trước khi ghi tag của Agent.
- **Rủi ro còn lại**: mọi tài khoản đã đăng nhập đều quản lý được Agent (đúng spec §10), nên người có mật khẩu này sửa được Agent trên dev.
- **Loại**: chỉ gọi `/health` (không phát hiện khóa lệch hay lỗi quyền database); dùng tài khoản admin (quyền quá rộng); đưa khóa JWT cho GitHub (lộ khóa là giả được mọi phiên); công bố dấu vân tay của khóa (không chứng minh phiên hợp lệ).

## R4 — Bắt buộc đăng nhập

- **Quyết định**: đặt `FallbackPolicy` yêu cầu đăng nhập ở dịch vụ Agent. Ghi `[AllowAnonymous]` tường minh cho `/health`, phiên bản, trang gốc, callback Facebook và webhook Instagram. Có test duyệt toàn bộ endpoint, so với danh sách được phép ẩn danh.
- **Lý do**: đóng lỗ hiện có và chặn lặp lại khi thêm endpoint mới, đủ chứng minh SC-004.
- **Loại**: chỉ thêm một `[Authorize]` (lần sau vẫn có thể quên); chặn ở Gateway (callback của kênh cần ẩn danh, và dịch vụ vẫn hở khi bị gọi thẳng).

## R5 — Kênh, trò chuyện và Redis khi chưa mở

- **Quyết định**: không triển khai Redis hay Ollama. ConfigMap đặt Redis là `127.0.0.1:6379,abortConnect=false,connectTimeout=1000`, các bí mật Meta để trống.
- **Kết quả**: dịch vụ khởi động bình thường. Bấm kết nối kênh thì bước tạo phiên lỗi, API trả 500, giao diện hiện "Không thể bắt đầu kết nối Meta". Trò chuyện trả 500 (đo ngày 2026-12-28): `AIController` bắt `ChatModelUnavailableException` để trả 503 nhưng chưa nơi nào ném lỗi này. Chấp nhận 500 theo quyết định của người dùng, vì trò chuyện ngoài phạm vi và FR-003 vẫn đạt.
- **Lý do**: không sửa mã, không thêm thành phần thường trú (ràng buộc spec §14). Dùng `127.0.0.1` để bị từ chối ngay; tên miền không tồn tại có thể bị phân giải ra IP ngoài (sự cố L1 của skill DevOps).
- **Loại**: thêm cờ bật/tắt kênh (thêm mã cho trạng thái tạm); cài Redis (tốn RAM, ngoài phạm vi).

## R6 — Tài khoản database

- **Quyết định**: role `flex_agent_app` trên `flex_core`, CronJob riêng `manifests/flex-agent-db/` theo mẫu `flex-auth-db`. Mỗi lượt thu hồi hết quyền trên bảng rồi cấp lại đúng 8 bảng Agent trong cùng transaction.
- **Lý do**: SEC-003 cấm đọc bảng tài khoản người dùng, nên không dùng được cách cấp toàn bộ bảng và `DEFAULT PRIVILEGES` như role của Auth. 8 bảng dùng khóa UUID, không cần quyền sequence.
- **Đánh đổi**: migration thêm bảng Agent mới phải bổ sung danh sách trong manifest; ghi vào README của `flex-k8s`.
- **Loại**: dùng chung role của Auth (vi phạm SEC-003); tạo role trong migration Liquibase (mật khẩu và quyền vận hành không thuộc migration, trái tiền lệ `000057`).

## R7 — Bí mật

- **Quyết định**: secret OpenBao mới `agent-service` với `db_password`, `token_encryption_key`; khóa JWT đọc thẳng `auth-service/jwt_secret_key`. Chặn giá trị ngắn bằng `index`: 12, 64 và 32 ký tự.
- **Lý do**: một nguồn duy nhất cho khóa ký (FR-005, BR-003). ESO không có hàm `fail`, `index` đã được kiểm chứng ở `000057` R3.
- `Meta:AppSecret` không khai ở OpenBao vì kênh chưa mở; chỉ cần thay giá trị ở Meta (FR-007).

## R8 — Thứ tự lần đầu

- **Vấn đề**: BR-001 đòi dịch vụ chạy trước Gateway, còn bước xác nhận của `deploy.yml` đi qua Gateway. Nếu để lần phát hành đầu tự triển khai thì chắc chắn báo thất bại và trả tag về giá trị giữ chỗ.
- **Quyết định**: chia `flex-k8s` thành hai lần push. Lần một có kiểm tra image nhưng chưa đăng ký Agent. Sau đó push `flex-agent-service` để có image. Lần hai đăng ký Agent với tag thật, áp lại Application của Argo CD và chờ Pod sẵn sàng. Rồi mới push Gateway và chạy `Deploy dev` với đúng tag đó để xác nhận qua web.
- **Hệ quả**: lượt phát hành đầu của Agent báo đỏ ở bước cuối "Gọi triển khai lên dev", vì `deploy.yml` chưa biết ứng dụng này. Image đã lên Docker Hub; đây là kết quả dự kiến, chỉ xảy ra một lần.
- **Loại**: push Gateway trước (trái BR-001); thêm input tạm để bỏ bước triển khai (mã chỉ dùng một lần).

## R9 — Tài nguyên

- **Quyết định**: request 128 Mi, limit 320 Mi, một replica, giữ chiến lược cập nhật mặc định.
- **Lý do**: cùng nền .NET 9 với Auth (đo 98 Mi). Khi thay bản, hai Pod cùng chạy cần tối đa 640 Mi, còn trong mức 1,1 GB. `maxUnavailable` 25% của một replica làm tròn xuống 0 nên Pod cũ chỉ dừng khi Pod mới sẵn sàng.
- **Điều kiện chạy**: `free -m` còn ít nhất 700 MB ngay trước khi triển khai; thấp hơn thì dừng.

## R10 — Ghi log

- **Quyết định**: `serilog.json` chỉ giữ Console; chuyển sink HTTP và File sang `serilog.Development.json`, đặt sink theo tên khóa để cấu hình không trộn theo chỉ số mảng.
- **Lý do**: Pod không có Logstash ở `127.0.0.1:5000` và người dùng không phải root không ghi được `/app/logs`. Log đọc qua `kubectl logs` hoặc Argo CD như các dịch vụ khác.

## Nguồn

`specs/000057-automate-app-cicd/research.md` (R3, R6, R7), `core/architecture/system-map.md` §5, mã và manifest của các repo ở `repos.md`, `flex-devops-engineering/references/lessons-learned.md` (L1). Không thêm thư viện mới.
