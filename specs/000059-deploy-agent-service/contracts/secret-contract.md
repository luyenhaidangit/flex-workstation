# Hợp đồng bí mật

## Khóa ở OpenBao

| Khóa | Trạng thái | Điều kiện | Khởi động lại khi đổi |
|---|---|---|---|
| `agent-service` / `db_password` | Mới | Tối thiểu 12 ký tự | Agent, ngay khi hai Secret đã đồng bộ |
| `agent-service` / `token_encryption_key` | Mới | 64 ký tự hex (`openssl rand -hex 32`) | Agent; token kênh đã lưu phải kết nối lại |
| `auth-service` / `jwt_secret_key` | Đã có | Tối thiểu 32 ký tự | **Auth, Gateway và Agent cùng một lần** |
| `auth-service` / `release_check_password` | Mới | Tối thiểu 12 ký tự | Auth; chép lại sang GitHub |

Reader `external-secrets` đọc thêm secret `agent-service`.

## Secret trong cụm (External Secrets Operator sở hữu)

| Secret | Khóa | Dùng bởi |
|---|---|---|
| `flex-agent-service-secret` | `ConnectionStrings__Default`, `JwtSettings__SecretKey`, `TokenEncryption__Key` | Pod Agent; thiếu thì Pod không khởi động |
| `flex-agent-db-secret` | `password` | CronJob cấp quyền, init container của Agent |
| `flex-auth-release-check-secret` | `ReleaseCheck__Password` | Pod Auth, khai báo `optional` |

## Secret ở GitHub (chép tay một lần, GitHub không đọc được OpenBao)

| Repo | Secret |
|---|---|
| `flex-agent-service` | `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `DEPLOY_DISPATCH_TOKEN` |
| `flex-k8s` | `RELEASE_CHECK_PASSWORD` |

Thiếu secret nào thì workflow dừng và báo lỗi, không triển khai.

## Giá trị cũ từng nằm trong `flex-agent-service`

| Khóa | Xử lý |
|---|---|
| `Meta:AppSecret`, `Meta:WebhookVerifyToken` | Người giữ tài khoản Meta đặt lại App Secret; mã xác minh webhook đặt mới khi mở kênh |
| `ConnectionStrings:Redis`, `ConnectionStrings:Default` | Đổi mật khẩu ở máy chủ tương ứng nếu còn hoạt động, hoặc xác nhận máy chủ đã bỏ |
| `TokenEncryption:Key`, `JwtSettings:SecretKey` | Bỏ; dev dùng giá trị mới từ OpenBao |
