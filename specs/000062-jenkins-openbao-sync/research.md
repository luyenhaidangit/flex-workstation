# Research: Job đồng bộ OpenBao chạy trong Jenkins

Nguồn là code trong ba repo tại thời điểm 2027-01-01; chưa kiểm tra gì trên server.

## DEC-001 — Gọi OpenBao
- **Decision**: HTTP API `http://openbao:8200` bằng `curl` + `jq` trong container Jenkins.
- **Rationale**: Jenkins và OpenBao cùng mạng `flex_net`; `pipelines/infra/k8s-secret-sync.sh` đã đọc theo cách này; image đã có `curl`, `jq`.
- **Alternatives considered**: `docker exec openbao bao` qua `docker.sock` (phụ thuộc tên container và Compose); cài CLI `bao` vào image (thêm phải rebuild, pin phiên bản).
- **Sources**: `flex-environment/docker-compose.infra.yml`, `docker-compose.openbao.yml`, `mounts/jenkins/Dockerfile`.

## DEC-002 — Giao file token và token đồng bộ
- **Decision**: Mount cả `./.secrets` của `flex-environment` vào Jenkins tại `/run/flex-secrets` (đọc ghi).
- **Rationale**: Giữ nguyên đường dẫn mà các dịch vụ đang đọc (FR-007, FR-014); thêm reader mới không phải sửa Jenkins.
- **Alternatives considered**: Mount từng thư mục (phải sửa compose và recreate Jenkins mỗi khi thêm reader); dời reader sang `.secrets/readers/` (đổi mount của mọi dịch vụ).
- **Đánh đổi**: Job trong Jenkins đọc và sửa được mọi file trong `.secrets`. Jenkins đã chạy `root` và có `docker.sock` nên không thêm đặc quyền thực tế.

## DEC-003 — Khoá vòng `k8s_sync_vault`
- **Decision**: Bỏ Docker secret `k8s_sync_vault`; `k8s-secret-sync.sh` đọc `/run/flex-secrets/k8s_sync_vault/vault`.
- **Rationale**: Compose không còn đòi file do chính job trong Jenkins tạo (FR-013). `jenkins_casc_vault` giữ nguyên vì do `bao-init.sh --setup` tạo.
- **Alternatives considered**: Tạo file rỗng khi dựng server (thêm bước tay, trái SC-004).

## DEC-004 — Quyền k3s
- **Decision**: Thêm Role/RoleBinding ở namespace `external-secrets` cho ServiceAccount sẵn có `default/jenkins-secret-sync`, chỉ `get`, `patch` Secret `openbao-reader`; Secret rỗng được khai báo trong Git. Dùng lại credential `k3s-secret-sync-kubeconfig`.
- **Rationale**: Không thêm ServiceAccount, kubeconfig, khoá OpenBao hay cấu hình JCasC; không cần quyền `create` (Kubernetes không giới hạn `create` theo tên, trái SEC-003).
- **Alternatives considered**: ServiceAccount riêng (thêm credential và bước dán kubeconfig); cấp `create` (rộng hơn cần thiết).
- **Chưa kiểm chứng**: Argo CD sync Secret không có `data` giữ nguyên `data` đang có trong cụm. Phải kiểm bằng quickstart bước 1 trước khi đi tiếp.

## DEC-005 — Nơi đặt logic và nguồn danh sách
- **Decision**: Script `flex-jenkins/pipelines/infra/openbao-sync.sh`; Jenkinsfile checkout thêm `flex-environment` (`main`) vào `env/` bằng credential `github-ssh`.
- **Rationale**: Cùng mẫu với `k8s-secret-sync`; `flex-environment` vẫn sở hữu danh sách.
- **Chưa kiểm chứng**: Khoá `github-ssh` đọc được `flex-environment`.

## DEC-006 — Ghi file an toàn
- **Decision**: Ghi file tạm cùng thư mục (mode 600, đúng chủ sở hữu) rồi `mv` đè.
- **Rationale**: Dừng giữa chừng không để file rỗng. Các dịch vụ mount cả thư mục nên thấy file mới.

## Tác dụng phụ `git pull` (giả định ở spec §14)
Đã đối chiếu `jenkins/host-transaction.sh`: các thao tác deploy tự `pull_repo`, và `common/workstation-sync` pull mỗi ngày. Không thấy dịch vụ nào dựa vào lần pull của job này. `SETUP_SERVER.md` bước code-server có dựa vào nó, phải sửa tài liệu.
