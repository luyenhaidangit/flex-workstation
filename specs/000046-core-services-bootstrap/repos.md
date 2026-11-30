# Phạm vi repo: Triển khai bộ dịch vụ nền tảng cơ bản (000046)

Nguồn: `flex-repo-scope` (đối chiếu `scope` trong `workstation.json` và nội dung thực tế các repo đã clone, đọc ngày 2026-11-29). Chế độ local: chỉ đọc, chưa chỉnh sửa repo con nào.

| Repo | Nhóm | Lý do | Khu vực chạm |
| --- | --- | --- | --- |
| `flex-k8s` | Edit | Nơi triển khai ba dịch vụ trong k3s: thêm manifest auth và FE, đổi route `/` của nginx trong k8s | `manifests/flex-auth-service/`, `manifests/flex-microfrontend/`, `manifests/nginx/configmap.yaml`, `README.md` |
| `flex-auth-service` | Edit | Tạo tài khoản quản trị đầu tiên từ cấu hình (thay mã seed chết có mật khẩu viết cứng); kiểm chứng chạy được khi chưa có RabbitMQ | `src/Flex.Infrastructures/Persistence/Seeds/`, `src/Flex.Auth/Extensions/`, project test mới cho phần bootstrap |
| `flex-api-gateway` | Edit | Tách route `/api/auth/login` (công khai) khỏi phần còn lại của `/api/auth/**` (bắt buộc đăng nhập) | `src/Flex.ApiGateway/yarp.json`, `CHANGELOG.md` |
| `flex-microfrontend` | Edit | Chưa có Dockerfile; cần đóng gói bản build production thành image chạy trong k8s | `Dockerfile`, `nginx.conf`, `.dockerignore` |
| `flex-database` | Edit | Thêm changeset forward-only xóa tài khoản `admin`/`admin2` đã seed trong chuỗi `aspnetidentity` (đã được người dùng duyệt) | `aspnetidentity/changelog/releases/1.2.0/`, `aspnetidentity/changelog/db.changelog-master.xml` |
| `flex-environment` | Edit | Khai báo khóa bí mật mới trong OpenBao theo quy trình sẵn có; sửa mô tả lỗi thời về `docker-compose.app.yml` | `mounts/openbao/secrets.list`, `README.md`, `SETUP_SERVER.md` |
| `flex-agent-service` | Skip | Không thuộc luồng đăng nhập; route `agent-*` của gateway giữ nguyên | Không sửa |
| `flex-exchange-service` | Skip | Không liên quan | Không sửa |

## Giả định

- Môi trường đích là cụm k3s trên server Ubuntu mới (đã xác nhận ở `/speckit-clarify`, phiên 2026-11-29); mọi manifest nằm trong `flex-k8s`, không thêm service vào `docker-compose.app.yml`.
- Workstation chỉ chứa spec/plan và `docs/architecture/system-map.md`; không chứa manifest, mã hay script vận hành (Nguyên tắc I).
- `flex-database` được sửa theo quyết định của người dùng: changeset mới xóa tài khoản mặc định ở mọi môi trường dùng chuỗi `aspnetidentity`.
- Quyền ghi vào repo con và tên branch riêng cho từng repo sẽ được xác nhận ở `/speckit-implement`.
