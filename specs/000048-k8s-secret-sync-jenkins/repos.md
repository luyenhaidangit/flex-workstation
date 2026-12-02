# Phạm vi repo: Đồng bộ secret OpenBao vào k3s bằng Jenkins (000048)

Nguồn: `flex-repo-scope` (đối chiếu `scope` trong `workstation.json` và nội dung thực tế `flex-environment`, `flex-k8s` đọc ngày 2026-12-02). Chế độ local: chỉ đọc, chưa chỉnh sửa repo con nào.

| Repo | Nhóm | Lý do | Khu vực chạm |
| --- | --- | --- | --- |
| `flex-environment` | Edit | Nơi đặt Jenkins (image, compose, JCasC, job `infra`), danh sách secret OpenBao và tài liệu thiết lập server | `mounts/jenkins/Dockerfile`, `docker-compose.infra.yml`, `mounts/jenkins/jenkins.yaml`, `mounts/jenkins/jobs/infra.groovy`, `jenkins/k8s-secret-sync.Jenkinsfile`, `jenkins/k8s-secret-sync.sh`, `mounts/openbao/secrets.list`, `mounts/openbao/readers.list`, `SETUP_SERVER.md` |
| `flex-k8s` | Edit | Nơi đặt manifest của cụm k3s; cần quyền tối thiểu cho Jenkins ghi một Secret và cập nhật hướng dẫn tạo `postgres-secret` | `manifests/jenkins-secret-sync/` (ServiceAccount, Role, RoleBinding, token), `README.md` |
| `flex-database` | Skip | Không chạm database hay schema | Không áp dụng |
| `flex-auth-service` | Skip | Secret `jwt`/`auth` thuộc phạm vi bổ sung sau | Không áp dụng |
| `flex-agent-service` | Skip | Không liên quan | Không áp dụng |
| `flex-api-gateway` | Skip | Secret `jwt` thuộc phạm vi bổ sung sau | Không áp dụng |
| `flex-microfrontend` | Skip | Không liên quan | Không áp dụng |
| `flex-exchange-service` | Skip | Không liên quan | Không áp dụng |

## Giả định

- Người dùng đã chốt: xử lý trong Jenkins (không launcher trên host), chạy tay, mặc định chỉ kiểm tra, không tự restart Pod, v1 chỉ secret `postgres`.
- `docs/architecture/system-map.md` của workstation được đối chiếu ở giai đoạn `tasks`/`implement`; chưa xác định cần sửa.
- Quyền ghi vào repo con sẽ được xác nhận ở `/speckit-implement`, kèm tên branch riêng cho từng repo (hoặc sửa thẳng `main` như 000044 nếu người dùng chọn).
- Workstation chỉ chứa spec/plan; không chứa Jenkinsfile, script hay manifest (Nguyên tắc I).
