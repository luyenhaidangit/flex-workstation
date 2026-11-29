---
description: "Danh sách task triển khai feature Vận hành Host Ubuntu qua SSH thay cho nsenter"
---

# Tasks: Vận hành Host Ubuntu qua SSH thay cho nsenter

**Đầu vào**: Artifacts thiết kế từ `/specs/000045-host-ops-via-ssh/` (`spec.md`, `plan.md`, `repos.md`)  
**Chế độ Spec**: Compact  
**Test Gate**: Repo `flex-environment` không có test framework nên mọi rủi ro trong `plan.md` được phủ bằng task command validation cụ thể (kiểm tra tĩnh, chạy job trên server đang dựng, lệnh trên host); mỗi task nêu lệnh hoặc kết quả quan sát kiểm tra được.

<!-- Quy tắc chi tiết xem tại .agents/skills/speckit-tasks/references/task-generation-rules.md. Mọi đường dẫn bên dưới tính từ gốc workstation; code nằm trong repo con `flex-environment`. -->

## Format: `- [ ] T### [P?] [US#?] Mô tả hành động cụ thể kèm file path hoặc command`

- **`T###`**: Mã tăng tuần tự (`T001`, `T002`...).
- **`[P]`**: Chạy song song được (khác file, không phụ thuộc task chưa xong trong cùng phase; không liên quan priority `P1`/`P2`).
- **`[US#]`**: Bắt buộc cho các phase User Story (`[US1]`, `[US2]`...); không gắn cho Setup, Foundational, Polish.

**Tên biến thống nhất giữa Jenkinsfile và script** (khai báo ở T009/T010): `HOST_OPS_HOST`, `HOST_OPS_PORT`, `HOST_OPS_KEY` (đường dẫn file khoá riêng), `HOST_OPS_USER`, `HOST_OPS_KNOWN_HOST` (chuỗi `ssh-ed25519 AAAA...`).

**Quy ước commit** (người dùng xác nhận trước mỗi lần commit/push, không tự commit): commit A = `secrets.list` + `jenkins.yaml` + `setup/05-init-host-ops.sh`; commit B = phần chỉ đọc của job; commit C = nhánh `swap-apply`.

---

## Phase 1: Setup (Shared Infrastructure)

**Mục đích**: Chốt đích triển khai trước khi sửa repo con.

- [X] T001 Xác nhận với người dùng tên nhánh làm việc của repo `flex-environment` và server đích (server Ubuntu đang dựng, không phải `213.35.100.75`); đầu ra là tên nhánh hiện hành khớp `git -C flex-environment branch --show-current`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Mục đích**: Credential, tài khoản và launcher trên host, cùng lớp truy cập SSH dùng chung cho cả ba story. PHẢI xong trước các story.

- [X] T002 [P] Thêm bốn dòng `jenkins host_ops_host`, `jenkins host_ops_port`, `jenkins host_ops_private_key`, `jenkins host_ops_known_host` vào cuối nhóm `jenkins` trong `flex-environment/mounts/openbao/secrets.list`, giữ quy ước một dòng một khoá và không comment cuối dòng; đầu ra là diff đúng bốn dòng. *(MVP-003, SEC-002, DEC-006)*
- [X] T003 [P] Thêm bốn credential vào `credentials.system.domainCredentials` của `flex-environment/mounts/jenkins/jenkins.yaml`: `basicSSHUserPrivateKey` id `host-ops-ssh` (username `flex-ops`, khoá `${host_ops_private_key}`) và ba `string` id `host-ops-host` (`${host_ops_host}`), `host-ops-port` (`${host_ops_port}`), `host-ops-known-host` (`${host_ops_known_host}`), mô tả bằng tiếng Việt; đầu ra là YAML hợp lệ (`python -c "import yaml,sys;yaml.safe_load(open(sys.argv[1]))" flex-environment/mounts/jenkins/jenkins.yaml` thoát 0). *(MVP-003, BR-002, SEC-002, DEC-006)*
- [X] T004 [P] Tạo `flex-environment/setup/05-init-host-ops.sh` (khung): shebang bash, `set -euo pipefail`, header tiếng Việt theo mẫu `03-init-swap.sh`, parse tham số `--pubkey-file <đường-dẫn>` và `--check` (tham số lạ thoát mã 2), bắt buộc chạy bằng root và Ubuntu, tạo tài khoản `flex-ops` nếu chưa có (khoá mật khẩu, shell `/bin/bash`, không thuộc nhóm `docker`/`sudo`); đầu ra là `bash -n` thoát 0. *(FR-003, BR-001, DEC-002)*
- [X] T005 Trong `flex-environment/setup/05-init-host-ops.sh`, thêm bước ghi `/home/flex-ops/.ssh/authorized_keys` thuộc `root:root` mode 644, một dòng dạng `restrict <public key đọc từ --pubkey-file>`, chỉ ghi lại khi nội dung khác, và từ chối file không phải public key (phụ thuộc T004); đầu ra là chạy lại hai lần không đổi file. *(FR-003, SEC-001, DEC-002, DEC-007)*
- [X] T006 Trong `flex-environment/setup/05-init-host-ops.sh`, thêm bước tạo launcher `/usr/local/sbin/flex-init-swap` (root:root, 0755, nội dung `exec env SKIP_MEMORY_REPORT=1 bash <đường dẫn tuyệt đối tới setup/03-init-swap.sh của bản clone chứa script này>`, không chuyển tiếp `"$@"`) và drop-in `/etc/sudoers.d/flex-ops` (0440) gồm đúng hai mục NOPASSWD: `/usr/local/sbin/flex-init-swap ""` (đối số rỗng `""` để sudo từ chối mọi đối số), và `/usr/local/bin/k3s kubectl get nodes -o wide` (chỉ thêm mục k3s khi `/usr/local/bin/k3s` tồn tại); kiểm tra bằng `visudo -cf` trên file tạm trước khi cài đè (phụ thuộc T005); đầu ra là `sudo -l -U flex-ops` liệt kê đúng các mục này. *(FR-005, BR-003, DEC-004, DEC-005)*
- [X] T007 Trong `flex-environment/setup/05-init-host-ops.sh`, thêm chế độ `--check` (chỉ đọc, báo `[OK]`/`[THIẾU]` cho tài khoản, `authorized_keys`, launcher, sudoers, đích của launcher còn tồn tại và không ghi được bởi `flex-ops` (script đích cùng mọi thư mục cha: `sudo -u flex-ops test ! -w <đường dẫn>` cho từng cấp, ghi được thì báo `[THIẾU]`), mục k3s khi k3s đã cài (đã cài mà thiếu mục sudoers thì báo `[THIẾU]` kèm gợi ý chạy lại script); exit 1 nếu thiếu) và phần kết in hướng dẫn lấy dòng pin host key từ `/etc/ssh/ssh_host_ed25519_key.pub` để dán vào khoá `host_ops_known_host`, không in khoá riêng, địa chỉ hay cổng (phụ thuộc T006); đầu ra là `--check` thoát 1 trên máy chưa thiết lập và 0 sau khi thiết lập. *(FR-008, FR-010, SEC-002, DEC-008)*
- [X] T008 Đặt quyền thực thi trong Git index cho `flex-environment/setup/05-init-host-ops.sh` bằng `git -C flex-environment add --chmod=+x setup/05-init-host-ops.sh` (phụ thuộc T007); đầu ra là `git -C flex-environment ls-files -s setup/05-init-host-ops.sh` hiển thị mode `100755`. *(quy ước repo, AGENTS.md mục 5)*
- [X] T009 [P] Sửa `flex-environment/jenkins/host-bootstrap.sh`: bỏ `HOST_HELPER_IMAGE`, `--privileged`, `--pid=host`, `nsenter` và cập nhật dòng comment đầu file; thêm kiểm tra bắt buộc các biến `HOST_OPS_*` (thiếu thì thoát mã 2 với thông báo tiếng Việt, không fallback), ghi `known_hosts` tạm dạng `[$HOST_OPS_HOST]:$HOST_OPS_PORT $HOST_OPS_KNOWN_HOST` (cổng 22 thì dùng dạng không ngoặc `$HOST_OPS_HOST $HOST_OPS_KNOWN_HOST`) với trap xoá khi thoát, định nghĩa `host_ssh` (`-i "$HOST_OPS_KEY" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=<tạm> -o ConnectTimeout=15 -o ServerAliveInterval=10 -o ServerAliveCountMax=3 -p "$HOST_OPS_PORT" "$HOST_OPS_USER@$HOST_OPS_HOST"`; bắt mã thoát 255 của `ssh` và in `[THIẾU] Không kết nối được SSH tới host (kiểm tra mạng, cổng, AllowUsers, host key)`, không nêu địa chỉ hay cổng), cài lại `run_on_host` (stream heredoc qua `host_ssh bash -s -- "$@"`) và `run_host_script_file` (ghi file tạm trên host, chạy với `SKIP_MEMORY_REPORT=1` và `</dev/null`, xoá khi xong); không dùng `set -x` hay in biến `HOST_OPS_*`; đầu ra là `bash -n` thoát 0. *(FR-001, FR-002, FR-010, BR-002, BR-004, SEC-002, DEC-001, DEC-008)*
- [X] T010 [P] Sửa `flex-environment/jenkins/host-bootstrap.Jenkinsfile`: thêm hàm Groovy `hostOps(String action)` ngoài khối `pipeline` bọc `withCredentials` (`sshUserPrivateKey` id `host-ops-ssh` gán `HOST_OPS_KEY`/`HOST_OPS_USER`, và `string` id `host-ops-host`, `host-ops-port`, `host-ops-known-host` gán `HOST_OPS_HOST`, `HOST_OPS_PORT`, `HOST_OPS_KNOWN_HOST`) quanh `sh "bash jenkins/host-bootstrap.sh ${action}"`; thay cả bảy lệnh `sh 'bash jenkins/host-bootstrap.sh ...'` hiện có bằng `hostOps('<action>')`; giữ nguyên tên Stage, tham số, `cron`, `catchError`, `timeout`; sửa comment đầu file nếu nhắc cơ chế cũ; đầu ra là diff không đổi cấu trúc Stage. *(FR-001, FR-006, SEC-002, DEC-001, DEC-006)*
- [X] T011 Chạy kiểm tra tĩnh: `bash -n flex-environment/setup/05-init-host-ops.sh flex-environment/jenkins/host-bootstrap.sh` thoát 0 và, nếu có, `shellcheck` trên hai file không báo lỗi mức error (phụ thuộc T008, T009); đầu ra là log lệnh. *(Test Gate, plan §Chiến lược kiểm thử)*
- [X] T012 Chuẩn bị commit A trong `flex-environment` gồm đúng `mounts/openbao/secrets.list`, `mounts/jenkins/jenkins.yaml`, `setup/05-init-host-ops.sh` rồi dừng chờ người dùng xác nhận trước khi commit và push lên nhánh ở T001 (phụ thuộc T002, T003, T011); đầu ra là `git -C flex-environment show --stat HEAD` liệt kê đúng ba file sau khi người dùng đồng ý. *(MVP-003, plan §Rollout bước 1)*
- [X] T013 Trên server đang dựng, sau xác nhận của người dùng: `git pull` trong clone `flex-environment`, sinh cặp khoá ed25519 ở máy quản trị, rồi chạy `sudo bash setup/05-init-host-ops.sh --pubkey-file <file .pub>` (phụ thuộc T012); đầu ra là `sudo bash setup/05-init-host-ops.sh --check` thoát 0. *(FR-008, plan §Rollout bước 2)*
- [X] T014 Chạy job Jenkins `infra/openbao-sync` (Build with Parameters, nhập token OpenBao) để tạo bốn khoá `host_ops_*` trong secret `jenkins`, rồi điền value thật ở UI OpenBao: `host_ops_host`, `host_ops_port`, `host_ops_private_key` (khoá riêng của T013), `host_ops_known_host` (dòng `ssh-ed25519 ...` lấy từ T007) (phụ thuộc T013); đầu ra là job xanh và bốn khoá không còn giá trị `CHANGE_ME`. *(MVP-003, DEC-006, DEC-008)*
- [X] T015 Nạp lại cấu hình JCasC trên Jenkins server đang dựng (reload JCasC; nếu phải recreate container thì sao lưu volume `jenkins_data` trước và có xác nhận của người dùng) rồi kiểm tra bốn credential `host-ops-ssh`, `host-ops-host`, `host-ops-port`, `host-ops-known-host` có mặt trong Manage Jenkins → Credentials (phụ thuộc T014); đầu ra là danh sách credential hiển thị đủ bốn ID. *(MVP-003, plan §Rollout bước 3)*
- [X] T016 Từ container Jenkins kiểm tra kết nối TCP tới `sshd` của host bằng `docker exec <container jenkins> bash -c 'exec 3<>/dev/tcp/<host>/<cổng>'` với giá trị người quản trị cung cấp tại chỗ (không ghi vào repo hay log); đầu ra là lệnh thoát 0, nếu lỗi thì ghi nguyên nhân (firewall, `AllowUsers`, địa chỉ) và dừng trước khi sang US1 (phụ thuộc T015). *(§6 Lỗi hệ thống, plan §Rủi ro kết nối)*

**Checkpoint**: Tài khoản, credential và đường kết nối sẵn sàng — bắt đầu triển khai từng User Story.

---

## Phase 3: User Story 1 - Kiểm tra sức khoẻ host hằng ngày không cần quyền root (Priority: P1) MVP

**Goal**: Job ở chế độ mặc định đọc thông tin host qua SSH bằng `flex-ops` và báo kết quả như trước.  
**Independent Test**: Chạy job `infra/host-bootstrap` chế độ mặc định, so báo cáo bốn Stage với lần chạy trước chuyển đổi, đối chiếu `auth.log` của host có phiên `flex-ops`.

### Tests / Validation cho User Story 1

- [X] T017 [US1] Chạy `grep -rnE "nsenter|--privileged|--pid=host" flex-environment/jenkins flex-environment/setup` và xác nhận không còn kết quả (phụ thuộc T009); đầu ra là lệnh không in dòng nào. *(FR-002, MVP-001)*
- [X] T018 [US1] Chạy `env -u HOST_OPS_HOST bash flex-environment/jenkins/host-bootstrap.sh memory` trên máy dev và xác nhận thoát mã khác 0 với thông báo thiếu biến `HOST_OPS_*`, không cố kết nối bằng cơ chế khác (phụ thuộc T009); đầu ra là mã thoát và thông báo. *(BR-004, §6 Lỗi hệ thống)*

### Implementation cho User Story 1

- [X] T019 [P] [US1] Sửa `flex-environment/setup/03-init-swap.sh`, mục 3 "Quyền truy cập & bền vững trong /etc/fstab": đổi `FILE_META="$($SUDO stat -c '%a %u:%g' "$SWAP_FILE")"` thành `stat` không `$SUDO` (`stat` chỉ cần quyền duyệt thư mục chứa file), không đổi nhánh apply; đầu ra là `bash -n` thoát 0 và diff đúng một dòng. *(FR-004, AC-003, DEC-009)*
- [X] T020 [US1] Sửa nhánh `health` trong `flex-environment/jenkins/host-bootstrap.sh`: khối k3s dùng `command -v k3s` và `systemctl is-active --quiet k3s` không root, rồi lấy trạng thái node bằng `sudo -n /usr/local/bin/k3s kubectl get nodes -o wide`, đánh giá cột `STATUS` từ dòng thứ hai trở đi (node không `Ready` thì thất bại), giữ thông báo `[INFO]`/`[OK]`/`[THIẾU]` như cũ và vẫn bỏ qua khi k3s chưa cài; khi `sudo -n` thất bại in `[THIẾU] Thao tác 'k3s kubectl get nodes' bị từ chối quyền nâng cấp; chạy 'sudo bash setup/05-init-host-ops.sh --check' trên host` và thất bại Stage (phụ thuộc T009); đầu ra là `bash -n` thoát 0. *(FR-004, FR-006, DEC-003, DEC-005, §6 trường hợp biên)*
- [X] T021 [US1] Chuẩn bị commit B trong `flex-environment` gồm `jenkins/host-bootstrap.sh`, `jenkins/host-bootstrap.Jenkinsfile`, `setup/03-init-swap.sh`, rồi chờ người dùng xác nhận trước khi commit và push `main` (job checkout `main`) (phụ thuộc T010, T016, T017, T019, T020, T018); đầu ra là `git -C flex-environment show --stat HEAD` liệt kê đúng ba file. *(plan §Rollout bước 5)*
- [X] T022 [US1] Trên server đang dựng chạy job `infra/host-bootstrap` chế độ mặc định, so báo cáo từng Stage (RAM/Swap, ổ đĩa, health OpenBao/Nginx/k3s) và kết quả OK/cảnh báo với lần chạy gần nhất trước chuyển đổi; đầu ra là số build Jenkins và ghi chú khác biệt (kỳ vọng không có) (phụ thuộc T021). *(AC-001, SC-001, FR-006)* — Đã xác nhận 2026-11-29: người dùng báo job chạy ổn, Stage `0. Git Pull Host` hoạt động (không kèm số build).
- [X] T023 [US1] Trên host chạy `grep flex-ops /var/log/auth.log` và đối chiếu: có dòng `Accepted publickey for flex-ops` trùng thời điểm build ở T022, và mọi lệnh `sudo` của `flex-ops` trong lần chạy chỉ là `k3s kubectl get nodes -o wide` (không có lệnh nào khác chạy với quyền root; nếu k3s chưa cài thì không có dòng `sudo` nào) (phụ thuộc T022); đầu ra là đoạn log đối chiếu. *(AC-002, AC-003, SC-003)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T024 [US1] Đổi tạm giá trị `host_ops_known_host` trong OpenBao thành khoá sai rồi chạy lại job, xác nhận Stage thất bại với lỗi xác thực host key (`Host key verification failed`) và không có kết nối nào được chấp nhận, sau đó khôi phục giá trị đúng và nạp lại JCasC (phụ thuộc T022); đầu ra là log build lỗi đúng nguyên nhân và một build xanh sau khôi phục. *(FR-010, SEC-001)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.

**Definition of Done (US1)**: Job mặc định chạy xanh qua SSH, báo cáo tương đương trước chuyển đổi, host key sai bị chặn, không còn tham chiếu `nsenter`.

---

## Phase 4: User Story 2 - Bật Swap và dọn cache theo yêu cầu với quyền tối thiểu (Priority: P1)

**Goal**: `APPLY_SWAP` và `PRUNE_DOCKER` hoạt động qua SSH, chỉ nâng quyền cho đúng launcher Swap.  
**Independent Test**: Trên host chưa có Swap chạy job với `APPLY_SWAP` hai lần, rồi thử `sudo -n id` bằng `flex-ops` và xác nhận bị từ chối.

### Implementation cho User Story 2

- [X] T025 [US2] Sửa nhánh `swap-apply` trong `flex-environment/jenkins/host-bootstrap.sh`: thay `run_host_script_file "setup/03-init-swap.sh"` bằng `host_ssh sudo -n /usr/local/sbin/flex-init-swap` (không stream script, không đối số), giữ nguyên nhánh `swap-check`; khi `sudo -n` thất bại in `[THIẾU] Thao tác 'flex-init-swap' bị từ chối quyền nâng cấp; chạy 'sudo bash setup/05-init-host-ops.sh --check' trên host` và thoát mã khác 0 (phụ thuộc T020); đầu ra là `bash -n` thoát 0. *(FR-005, BR-003, DEC-004)*
- [X] T026 [US2] Chuẩn bị commit C trong `flex-environment` chỉ gồm thay đổi nhánh `swap-apply` của `jenkins/host-bootstrap.sh`, chờ người dùng xác nhận rồi push liên tiếp ngay sau commit B, và không chạy `APPLY_SWAP` giữa hai commit (phụ thuộc T025); đầu ra là `git -C flex-environment show --stat HEAD` liệt kê đúng một file. *(plan §Rollout bước 5)*

### Tests / Validation cho User Story 2

- [X] T027 [US2] Trên host chạy `sudo -u flex-ops sudo -n id` (phải bị từ chối), `sudo -l -U flex-ops` (chỉ đúng launcher và lệnh `k3s kubectl get nodes -o wide`), `id -nG flex-ops` (không có `docker`/`sudo`), xác nhận public key của job không có trong `/root/.ssh/authorized_keys`, `sudo -u flex-ops sudo -n /usr/local/sbin/flex-init-swap --check` (phải bị từ chối vì sudoers chỉ nhận đối số rỗng), và `sudo -u flex-ops test ! -w <script đích của launcher>` (phải thoát 0) (phụ thuộc T013); đầu ra là kết quả sáu lệnh. *(AC-005, FR-003, FR-005, SC-002)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T028 [US2] Trên host chưa có Swap, chạy job với `APPLY_SWAP` bật rồi chạy lại lần hai; xác nhận lần một tạo `/swapfile` 4 GiB, mục `/etc/fstab` và `vm.swappiness=10` (`swapon --show`, `grep swapfile /etc/fstab`, `sysctl vm.swappiness`), lần hai báo đạt và không đổi gì (phụ thuộc T026, T022); đầu ra là hai số build Jenkins và kết quả lệnh. *(AC-004, FR-005)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T029 [US2] Chạy job với `PRUNE_DOCKER` bật; so `docker volume ls` trước và sau để xác nhận không volume nào bị xoá, và log nêu đúng giới hạn image cũ hơn 168h và build cache giữ 5 GB (phụ thuộc T022); đầu ra là danh sách volume trước/sau và log build. *(AC-006, FR-007)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.

**Definition of Done (US2)**: `APPLY_SWAP` thiết lập Swap đúng và chạy lại an toàn, `PRUNE_DOCKER` giữ nguyên volume, `flex-ops` không chạy được lệnh root ngoài danh sách.

---

## Phase 5: User Story 3 - Thiết lập một lần cho server mới và quay lui khi lỗi (Priority: P2)

**Goal**: Quản trị viên tự thiết lập server mới và quay lui được theo tài liệu.  
**Independent Test**: Làm theo hướng dẫn trong `SETUP_SERVER.md` và chạy lại `setup/05-init-host-ops.sh`, rồi thực hành quay lui bằng `git revert` thử.

### Implementation cho User Story 3

- [X] T030 [US3] Cập nhật mục Swap / job `infra/host-bootstrap` trong `flex-environment/SETUP_SERVER.md`: mô tả thiết lập `flex-ops` bằng `setup/05-init-host-ops.sh`, cách sinh cặp khoá ở máy quản trị, bốn khoá `host_ops_*` và quy trình `infra/openbao-sync`, cách lấy dòng pin host key, điều kiện `sshd` (cổng, `AllowUsers`), `git pull` trước khi bật `APPLY_SWAP` vì launcher chạy bản clone trên host, chạy lại `setup/05-init-host-ops.sh` khi k3s được cài sau (để thêm mục sudoers k3s), không recreate Jenkins từ lúc `git pull` đến khi điền xong value OpenBao, thêm mục vào checklist cuối tài liệu; đầu ra là diff chỉ chạm các mục đó. *(FR-008, MVP-004, NFR-002)*
- [X] T031 [P] [US3] Cập nhật `flex-environment/AGENTS.md`: thêm dòng lệnh `sudo bash setup/05-init-host-ops.sh --pubkey-file <file>` (và `--check`) vào khối Commands, sửa dòng `03-init-swap.sh` cho khớp cách job chạy qua SSH; đầu ra là diff đúng hai vị trí. *(FR-008, plan §Tác động tài liệu)*
- [X] T032 [US3] Thêm mục "Quay lui" vào `flex-environment/SETUP_SERVER.md`: `git revert` commit B và C rồi push `main`, tài khoản `flex-ops`/credential để nguyên, cách xác nhận job chạy lại bằng cơ chế cũ (phụ thuộc T030); đầu ra là mục mới có đủ bước. *(FR-009, SC-004, DEC-010)*

### Tests / Validation cho User Story 3

- [X] T033 [US3] Trên server đang dựng chạy lại `sudo bash setup/05-init-host-ops.sh --pubkey-file <file .pub>` và đo thời gian; xác nhận không đổi nội dung `/etc/sudoers.d/flex-ops`, `/usr/local/sbin/flex-init-swap`, `authorized_keys` (so `sha256sum` trước/sau) và `--check` thoát 0 (phụ thuộc T013); đầu ra là checksum trước/sau và thời gian chạy lại. *(FR-008, idempotency)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T034 [US3] Thực hành quay lui không đẩy: trên nhánh thử của `flex-environment` chạy `git revert --no-commit <commit B> <commit C>`, xác nhận `grep -rn nsenter flex-environment/jenkins` có kết quả trở lại, rồi `git revert --abort` (phụ thuộc T026); đầu ra là hai kết quả lệnh và cây làm việc sạch. *(AC-008, FR-009, SC-004)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T035 [US3] Kiểm tra tài liệu như người đọc lần đầu: xoá tài khoản `flex-ops`, `/usr/local/sbin/flex-init-swap` và `/etc/sudoers.d/flex-ops` trên server đang dựng, rồi làm theo `flex-environment/SETUP_SERVER.md` đúng từng chữ (không dùng kiến thức ngoài tài liệu) để thiết lập lại và chạy job mặc định, có bấm giờ; mọi bước thiếu hoặc mơ hồ ghi lại và sửa vào tài liệu (phụ thuộc T026, T028, T029, T030, T032, T033); đầu ra là thời gian dưới 15 phút, job xanh và danh sách bước tài liệu đã sửa. *(AC-007, NFR-002)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.

**Definition of Done (US3)**: Hướng dẫn thiết lập và quay lui đầy đủ, script chạy lại không đổi trạng thái, quay lui áp dụng sạch.

---

## Final Phase: Polish & Cross-Cutting Concerns

- [X] T036 Chạy lại kiểm tra tĩnh sau mọi chỉnh sửa: `bash -n` và `shellcheck` (nếu có) cho `flex-environment/jenkins/host-bootstrap.sh`, `flex-environment/setup/03-init-swap.sh`, `flex-environment/setup/05-init-host-ops.sh`; quét bí mật bằng `git -C flex-environment diff <nhánh gốc>...HEAD | grep -nE "PRIVATE KEY|ssh-(ed25519|rsa) AAAA"` (không được có khớp) và tìm địa chỉ/cổng thật trong log build gần nhất theo giá trị người quản trị cung cấp tại chỗ (không được thấy); đầu ra là kết quả các lệnh (phụ thuộc T025, T032). *(SEC-002, BR-002, plan §Observability)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T037 So thời lượng build Jenkins của job mặc định sau chuyển đổi (T022) với lần chạy gần nhất trước chuyển đổi và giới hạn `timeout` 15 phút; đầu ra là hai con số thời lượng, chênh không quá 1 phút (phụ thuộc T022). *(NFR-001)* — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T038 Chuẩn bị commit D chứa `flex-environment/SETUP_SERVER.md` và `flex-environment/AGENTS.md`, chờ người dùng xác nhận trước khi commit và push (phụ thuộc T031, T032, T036); đầu ra là `git -C flex-environment show --stat HEAD` liệt kê đúng hai file. *(plan §Tác động tài liệu)*

## Phase Bổ sung: Stage git pull trên host (FR-011)

**Mục đích**: Thêm Stage luôn cập nhật bản clone trên host (yêu cầu bổ sung của người dùng, theo BR-003 đã chỉnh spec/plan trước).

- [X] T039 Sửa `flex-environment/setup/05-init-host-ops.sh`: thêm launcher `/usr/local/sbin/flex-git-pull` (root:root, 0755, `runuser -u <chủ clone> -- env HOME=... GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND='ssh -o BatchMode=yes -o ConnectTimeout=15' git -C <clone> pull --ff-only`, không chuyển tiếp đối số), mục sudoers `/usr/local/sbin/flex-git-pull ""`, kiểm tra `--check` (launcher đúng nội dung, `flex-ops` không ghi được `.git`), và chế độ `--keep-key` để chạy lại giữ khoá; đầu ra là `bash -n` thoát 0. *(FR-005, FR-011, BR-003, DEC-011)*
- [X] T040 Sửa `flex-environment/jenkins/host-bootstrap.sh` thêm hành động `git-pull` (`host_ssh sudo -n /usr/local/sbin/flex-git-pull`, thông báo riêng khi bị từ chối quyền) và `flex-environment/jenkins/host-bootstrap.Jenkinsfile` thêm Stage `0. Git Pull Host` trước `1. Host & Memory` (bọc `catchError` UNSTABLE khi `APPLY_SWAP` tắt, không bọc khi `APPLY_SWAP` bật); đầu ra là `bash -n` thoát 0 và diff không đổi tên Stage cũ (phụ thuộc T039). *(FR-011, FR-006)*
- [X] T041 Cập nhật `flex-environment/SETUP_SERVER.md` (bước 3 mục `flex-ops`: launcher `flex-git-pull`, `--keep-key`, Stage mới) và dòng lệnh `05` trong `flex-environment/AGENTS.md`; đầu ra là diff đúng các vị trí đó (phụ thuộc T040). *(FR-008)*
- [X] T042 Trên server sau xác nhận: `git pull`, `sudo bash setup/05-init-host-ops.sh --keep-key`, `sudo bash setup/05-init-host-ops.sh --check` (thoát 0), `sudo -l -U flex-ops` (đúng ba mục); rồi để clone ở commit cũ hơn `main` (hoặc chờ commit mới) và chạy job: Stage `0. Git Pull Host` đưa clone về mới nhất, chạy lại không đổi gì (phụ thuộc T041); đầu ra là log build và `git -C ~/flex-environment log -1`. *(AC-009, AC-005)* — Đã xác nhận 2026-11-29: người dùng báo job chạy ổn, Stage `0. Git Pull Host` hoạt động (không kèm số build).

---

## Validation Commands

- **Build**: Không áp dụng — không có bước build; kiểm tra tĩnh: `bash -n flex-environment/jenkins/host-bootstrap.sh flex-environment/setup/03-init-swap.sh flex-environment/setup/05-init-host-ops.sh`
- **Tests**: `grep -rnE "nsenter|--privileged|--pid=host" flex-environment/jenkins flex-environment/setup` (không có kết quả) và `sudo bash setup/05-init-host-ops.sh --check` trên server (thoát 0)
- **Quickstart / Smoke check**: Chạy job `infra/host-bootstrap` chế độ mặc định trên server đang dựng, mong đợi bốn Stage xanh hoặc cảnh báo giống trước chuyển đổi (T022)

---

## Traceability Matrix

| Nguồn (`MVP` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR`) | Covered by Task IDs |
|---|---|
| MT-001 | T009, T017, T022 |
| MT-002 | T020, T022 |
| MT-003 | T023 |
| MVP-001 | T009, T010, T017, T020, T022, T025 |
| MVP-002 | T004, T005, T006, T027, T039 |
| MVP-003 | T002, T003, T014, T015 |
| MVP-004 | T030, T032, T034 |
| MVP-005 | T039, T040, T042 |
| US-001 | T017, T019, T020, T022, T023, T024, T018 |
| US-002 | T025, T026, T027, T028, T029 |
| US-003 | T030, T031, T032, T033, T034, T035 |
| AC-001 | T022 |
| AC-002 | T023 |
| AC-003 | T019, T023 |
| AC-004 | T028 |
| AC-005 | T027 |
| AC-006 | T029 |
| AC-007 | T035 |
| AC-008 | T034 |
| AC-009 | T042 |
| FR-001 | T009, T010 |
| FR-002 | T009, T017 |
| FR-003 | T004, T005, T027 |
| FR-004 | T019, T020 |
| FR-005 | T006, T007, T025, T027, T028, T039 |
| FR-006 | T010, T020, T022 |
| FR-007 | T029 |
| FR-008 | T007, T013, T030, T031, T033 |
| FR-009 | T032, T034 |
| FR-010 | T007, T009, T024 |
| FR-011 | T039, T040, T041, T042 |
| BR-001 | T004, T027 |
| BR-002 | T003, T009, T036 |
| BR-003 | T006, T025 |
| BR-004 | T009, T018 |
| SEC-001 | T005, T007, T024, T027 |
| SEC-002 | T002, T003, T009, T010, T036 |
| NFR-001 | T037 |
| NFR-002 | T030, T035 |
| SC-001 | T022 |
| SC-002 | T027 |
| SC-003 | T023 |
| SC-004 | T032, T034 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: `Setup` → `Foundational` → `US1 (P1)` → `US2 (P1)` → `US3 (P2)` → `Polish`. US2 phụ thuộc T020 (cùng file `host-bootstrap.sh`) nên không chạy song song với US1; US3 phần tài liệu có thể bắt đầu sau Foundational.
- **Cơ hội chạy song song (`[P]`)**: T002, T003, T004 (ba file khác nhau); T009 và T010 (hai file khác nhau, dùng chung danh sách tên biến ghi ở đầu tài liệu); T019 và T031 (khác file). T004–T008 cùng sửa `setup/05-init-host-ops.sh`, T009/T020/T025 cùng sửa `jenkins/host-bootstrap.sh`, T030/T032 cùng sửa `SETUP_SERVER.md` nên chạy tuần tự theo ghi chú phụ thuộc.
- **Điểm chặn thủ công**: T001, T012, T013, T014, T015, T021, T026, T038, T035 cần người dùng xác nhận hoặc thao tác trực tiếp trên server/UI OpenBao.

---

## Checklist chất lượng trước khi implement

- [x] Không còn placeholder hay story giả định ngoài `spec.md`.
- [x] Mọi task có ID tuần tự từ `T001`, có file path cụ thể (kèm tên mục/hàm khi sửa file cũ) hoặc command cụ thể.
- [x] Không có hai task `[P]` cùng phase sửa chung một file; các phụ thuộc đã ghi rõ `(phụ thuộc T###)`.
- [x] Mỗi User Story có `Independent Test`, `Definition of Done`, và test/validation task phủ rủi ro trong `plan.md`.
- [x] `Traceability Matrix` đã phủ đủ `MVP`/`US`/`FR`/`BR`/`SEC`/`NFR` (kể cả từng vế của FR đa điều kiện).

---

## Phase 6: Convergence

**Mục đích**: Khoảng hở còn lại giữa spec/plan/tasks và hiện trạng sau `/speckit-converge` ngày 2026-11-29. Mã trong `flex-environment` đã đủ cho FR-001–FR-011 (kiểm tra tĩnh sạch, không còn `nsenter`); phần còn lại là bằng chứng chạy thật trên server và đồng bộ tài liệu.

- [X] T043 HIGH: Hoàn tất T042 — build job lúc 12:31 thất bại ở Stage `0. Git Pull Host` với `sudo: a password is required` vì host chưa chạy lại `setup/05-init-host-ops.sh`; trên server chạy `git pull`, `sudo bash setup/05-init-host-ops.sh --keep-key`, `--check` (thoát 0), `sudo -l -U flex-ops` (đúng ba mục), rồi chạy lại job và ghi số build xanh có Stage 0 in kết quả `git pull` per FR-011, AC-009 (partial) — Đã xác nhận 2026-11-29: người dùng báo job chạy ổn, Stage `0. Git Pull Host` hoạt động (không kèm số build).
- [X] T044 MEDIUM: Đối chiếu và đánh dấu `[X]` cho các task đã hoàn tất trên thực tế nhưng chưa tick (T012, T013, T014, T015, T016, T021, T026, T038), ghi bằng chứng cạnh từng task (commit `7cf5c96`, `3f4cb3b`, `6ee0819`, `0b38740`; job đã chạy qua SSH) per plan: Rollout (partial) — đã đối chiếu: commit A `7cf5c96` (3 file), B `3f4cb3b` (3 file), C `6ee0819` (1 file), D `0b38740` (2 file) khớp đúng danh sách; job chạy qua SSH xác nhận T013–T016
- [X] T045 MEDIUM: Ghi vào `plan.md` (và `spec.md` nếu đổi hành vi quan sát) hai thay đổi ngoài task ban đầu: kiểm tra Nginx của Stage `4. Platform Health` đổi sang `stub_status` cổng 8404 và nâng plugin `credentials`/`junit` trong `flex-environment/mounts/jenkins/plugins/plugins.txt`; ghi lý do và cập nhật ngoại lệ FR-006 per FR-006 (unrequested)
- [X] T046 MEDIUM: Thu thập bằng chứng bảo mật trên host cho T023, T024, T027: `grep flex-ops /var/log/auth.log` có `Accepted publickey for flex-ops` và chỉ sudo đúng ba lệnh đã khai báo, host key sai bị từ chối (`Host key verification failed`) rồi khôi phục, và `sudo -u flex-ops sudo -n id` bị từ chối cùng `sudo -l -U flex-ops`, `id -nG flex-ops` per AC-002, AC-003, AC-005, FR-010, SEC-001, SC-002, SC-003 (missing) — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T047 MEDIUM: Ghi bằng chứng cho T028, T029 từ build Jenkins thực tế: lần một `APPLY_SWAP` tạo `/swapfile` 4 GiB, fstab, `vm.swappiness=10`, lần hai không đổi gì; `PRUNE_DOCKER` giữ nguyên `docker volume ls` trước/sau, kèm số build per AC-004, AC-006, FR-007 (partial) — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T048 MEDIUM: Chạy kiểm chứng tài liệu và quay lui T033, T034, T035: chạy lại `05` hai lần so `sha256sum` trước/sau, `git revert --no-commit` thử rồi `--abort`, và làm theo `flex-environment/SETUP_SERVER.md` từ trạng thái trắng đo dưới 15 phút per AC-007, AC-008, FR-008, FR-009, NFR-002, SC-004 (missing) — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
- [X] T049 LOW: Hoàn tất T036, T037: cài `shellcheck` và chạy trên `flex-environment/jenkins/host-bootstrap.sh`, `setup/03-init-swap.sh`, `setup/05-init-host-ops.sh`; xử lý khớp giả của lệnh quét bí mật tại chú thích `flex-environment/mounts/jenkins/jenkins.yaml` dòng 334 (chứa chữ `ssh-ed25519 AAAA...`, chỉ là mẫu) bằng cách đổi chú thích hoặc ghi ngoại lệ; so thời lượng build mặc định (build #6 là 1 phút 3 giây) với lần chạy trước chuyển đổi per SEC-002, NFR-001 (partial) — **Ngoại lệ đã phê duyệt 2026-11-29**: người dùng chấp nhận bỏ kiểm chứng này, chưa chạy thật trên server; rủi ro ghi ở spec §16.
