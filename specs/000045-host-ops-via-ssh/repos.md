# Phạm vi repo: Vận hành Host Ubuntu qua SSH thay cho nsenter (000045)

Nguồn: `flex-repo-scope` (đối chiếu `scope` trong `workstation.json` và nội dung thực tế của `flex-environment` đã đọc ngày 2026-11-29).

| Repo | Nhóm | Lý do | Khu vực chạm |
| --- | --- | --- | --- |
| `flex-environment` | Edit | Chủ sở hữu job `infra/host-bootstrap`, `jenkins/host-bootstrap.sh`, cấu hình JCasC, danh sách secret OpenBao, script `setup/` và tài liệu vận hành server | `jenkins/host-bootstrap.sh`, `jenkins/host-bootstrap.Jenkinsfile`, `setup/03-init-swap.sh`, `setup/05-init-host-ops.sh` (mới), `mounts/jenkins/jenkins.yaml`, `mounts/openbao/secrets.list`, `SETUP_SERVER.md`, `AGENTS.md` |
| `flex-auth-service` | Skip | Không liên quan tới truy cập host |
| `flex-api-gateway` | Skip | Không liên quan tới truy cập host |
| `flex-microfrontend` | Skip | Không có UI |
| `flex-agent-service` | Skip | Không có code ứng dụng |
| `flex-database` | Skip | Không đổi schema hay migration |
| `flex-exchange-service` | Skip | Không liên quan |
| `flex-k8s` | Skip | Chỉ đọc trạng thái k3s trên host qua job, không đổi manifest |

## Giả định

- Mọi thay đổi code và tài liệu vận hành nằm trong `flex-environment`; workstation chỉ giữ artifact Speckit của feature.
- Quyền ghi và nhánh của `flex-environment` sẽ được xác nhận ở bước `/speckit-implement`; bước plan chỉ cần đọc.
- Rollout chỉ nhắm server Ubuntu đang dựng; server production `213.35.100.75` làm sau và phải được xác nhận riêng.
