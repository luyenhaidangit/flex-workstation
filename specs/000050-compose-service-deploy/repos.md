# Phạm vi repo: Triển khai từng dịch vụ Docker Compose (000050)

Nguồn: `scope` trong [workstation.json](../../workstation.json) và source local của `flex-environment` tại `da1a54e`.

| Repo | Nhóm | Lý do | Khu vực chạm khi triển khai |
|---|---|---|---|
| `flex-environment` | Edit | Sở hữu project Compose, Jenkins Job DSL và launcher trên host | `mounts/jenkins/jobs/`, `jenkins/`, `setup/05-init-host-ops.sh`, `restart.sh`, `docker-compose.app.yml`, `docker-compose.tools.yml`, `SETUP_SERVER.md` |
| `flex-k8s` | Skip | Workload Kubernetes nằm ngoài phạm vi | Không áp dụng |
| `flex-database` | Skip | Phạm vi triển khai không có migration hoặc thay đổi schema | Không áp dụng |
| `flex-auth-service` | Skip | Không thay đổi ứng dụng xác thực | Không áp dụng |
| `flex-api-gateway` | Skip | Không thay đổi gateway | Không áp dụng |
| `flex-microfrontend` | Skip | Không thay đổi frontend | Không áp dụng |
| `flex-agent-service` | Skip | Không thay đổi dịch vụ AI Agent | Không áp dụng |
| `flex-exchange-service` | Skip | Không thay đổi dịch vụ khớp lệnh | Không áp dụng |

## Giả định

- `Edit` ghi phạm vi thực hiện sau khi qua các bước Speckit. Giai đoạn hiện tại chỉ đọc repo con.
- Checkout production được cài qua `setup/05-init-host-ops.sh`. Đường dẫn cụ thể lấy từ cài đặt đó.
- Workstation lưu artifact Speckit. Các thay đổi triển khai thuộc Git repo độc lập `flex-environment`.
