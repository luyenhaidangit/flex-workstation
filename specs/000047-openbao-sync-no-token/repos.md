# Phạm vi repo: Đồng bộ secret OpenBao không cần nhập token (000047)

Nguồn: `flex-repo-scope` (đối chiếu `scope` trong `workstation.json` và nội dung thực tế repo `flex-environment` đã clone, đọc ngày 2026-11-30). Chế độ local: chỉ đọc, chưa chỉnh sửa repo con nào.

| Repo | Nhóm | Lý do | Khu vực chạm |
| --- | --- | --- | --- |
| `flex-environment` | Edit | Nơi chứa toàn bộ thành phần OpenBao, job Jenkins `infra/openbao-sync`, launcher của tài khoản `flex-ops` và tài liệu vận hành | `scripts/bao-init.sh`, `scripts/openbao-sync.sh` (mới), `jenkins/openbao-sync.Jenkinsfile`, `jenkins/openbao-sync.sh` (xóa), `jenkins/host-bootstrap.sh`, `setup/05-init-host-ops.sh`, `mounts/jenkins/jobs/infra.groovy`, `docker-compose.openbao.yml`, `docker-compose.infra.yml`, `docker-compose.tools.yml`, `mounts/code-server/entrypoint.sh`, `mounts/openbao/secrets.list`, `.gitignore`, `AGENTS.md`, `SETUP_SERVER.md` |
| `flex-k8s` | Skip | Việc đưa secret sang Secret K8s vẫn làm tay, ngoài phạm vi (spec §15) | Không sửa |
| `flex-database` | Skip | Không chạm DB/schema | Không sửa |
| `flex-auth-service` | Skip | Không liên quan | Không sửa |
| `flex-api-gateway` | Skip | Không liên quan | Không sửa |
| `flex-microfrontend` | Skip | Không liên quan | Không sửa |
| `flex-agent-service` | Skip | Không liên quan | Không sửa |
| `flex-exchange-service` | Skip | Không liên quan | Không sửa |

## Giả định

- Spec và plan nằm ở workstation; script, compose, job Jenkins và tài liệu vận hành nằm hoàn toàn trong `flex-environment` (Nguyên tắc I).
- Không có tài liệu nào trong `docs/` của workstation nhắc OpenBao (đã quét ở bước docbiz), nên không sửa `docs/`.
- Quyền ghi vào `flex-environment` và tên branch riêng của repo này sẽ được xác nhận ở `/speckit-implement`; thao tác trên máy chủ do quản trị viên thực hiện.
