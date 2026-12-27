# Hợp đồng bí mật

## Khóa ở OpenBao

| Khóa | Trạng thái | Độ dài tối thiểu |
|---|---|---|
| `auth-service` / `jwt_secret_key` | Đã khai báo | 32 |
| `auth-service` / `bootstrap_admin_password` | Đã khai báo | 12 |
| `auth-service` / `db_password` | Mới | 12 |
| `notification` / `smtp_username`, `smtp_password`, `recipient` | Mới | 10 |
| `github_actions` / `dockerhub_username`, `dockerhub_token`, `deploy_dispatch_token` | Mới, chỉ lưu bản gốc để chép tay sang GitHub | Không kiểm |

Mật khẩu database nhận mọi ký tự trừ xuống dòng.

## Secret trong cụm do ESO sở hữu

| Secret | Khóa | Nguồn |
|---|---|---|
| `flex-auth-service-secret` | `ConnectionStrings__DefaultConnection`, `JwtSettings__SecretKey`, `BootstrapAdmin__Password` | `auth-service` |
| `flex-api-gateway-secret` | `JwtSettings__SecretKey` | `auth-service` |
| `flex-auth-db-secret` | `password` | `auth-service` / `db_password` |
| `argocd-notifications-secret` (namespace `argocd`) | `smtp-username`, `smtp-password`, `recipient` | `notification` |

`postgres-secret` vẫn do job `common/k8s-secret-sync` ghi. Không Secret nào có hai nơi cùng ghi.

## Quyền

- `argocd-notifications-secret` chỉ được ESO ghi khi bật email cảnh báo (mặc định tắt); khi tắt, ba khóa `notification` để `CHANGE_ME` cũng không gây lỗi.
- Reader `external-secrets` chỉ đọc `auth-service` và `notification`.
- `ClusterSecretStore` `openbao` chỉ cho namespace `default` và `argocd` dùng.
- Secret `openbao-reader` (namespace `external-secrets`) do `openbao-sync` ghi; không in token ra log.
- Làm mới mỗi 2 phút.

## Đổi khóa nào, khởi động lại ứng dụng nào

| Khóa đổi | Khởi động lại | Lưu ý |
|---|---|---|
| `jwt_secret_key` | Auth và Gateway, cùng một lần | Mọi phiên đăng nhập hết hiệu lực |
| `db_password` | Auth, ngay khi Secret đã đồng bộ | CronJob đổi mật khẩu trong database trong 2 phút; chậm khởi động lại thì kết nối mới lỗi |
| `bootstrap_admin_password` | Không cần | Chỉ có tác dụng khi chưa có admin |
| `notification` / `smtp_*` | Không cần | Argo CD notifications tự đọc lại; xác nhận khi chạy thật |
| `notification` / `recipient` | Không cần | Chạy lại `argocd/install-argocd.sh` để gắn người nhận mới |
