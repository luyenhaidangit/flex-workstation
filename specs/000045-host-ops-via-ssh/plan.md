# Kế hoạch triển khai: Vận hành Host Ubuntu qua SSH thay cho nsenter

**Branch**: `000045-host-ops-via-ssh` | **Ngày**: 2026-11-29 | **Chế độ Spec**: Compact | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `/specs/000045-host-ops-via-ssh/spec.md` và phạm vi repo tại [repos.md](./repos.md)

<!-- Chế độ Compact (1 repo, không đổi DB dùng chung, không breaking public contract): nhúng thẳng research, entity/data và quickstart gọn ngay trong file plan.md này, không cần sinh file rời research.md / data-model.md / quickstart.md trừ khi thực sự phức tạp. Chế độ Full: sinh đầy đủ các file Phase 0/1. Giữ nguyên các heading; phần không liên quan ghi "Không áp dụng — <lý do 1 dòng>". -->

## Tóm tắt

- **Yêu cầu chính từ spec**: Job `infra/host-bootstrap` thôi dùng `docker run --privileged --pid=host` + `nsenter` (root toàn host); mọi thao tác lên host đi qua SSH bằng tài khoản chuyên dụng không phải root, chỉ nâng quyền cho thiết lập Swap, cập nhật clone `git pull` và đọc trạng thái k3s (US-001, US-002, FR-001..FR-005); hành vi báo cáo giữ nguyên (FR-006, FR-007); có hướng dẫn thiết lập một lần và quay lui (FR-008, FR-009); bắt buộc pin host key (FR-010).
- **Hướng tiếp cận kỹ thuật**: Jenkins gọi `ssh` từ container tới host với tài khoản `flex-ops`. Phần chỉ đọc chạy streaming qua `bash -s` không cần quyền root. Ba việc cần quyền cao (`git pull` clone, `swap-apply`, đọc node k3s) chạy qua `sudo -n` tới đúng hai launcher root-owned (`flex-git-pull`, `flex-init-swap`) và một lệnh `k3s kubectl` cố định, khai báo trong sudoers. Một script mới `setup/05-init-host-ops.sh` thiết lập tài khoản, khoá, launcher và sudoers cho mỗi server, chạy lại nhiều lần an toàn.
- **Kết quả research** (nhúng inline, chế độ Compact): xem bảng quyết định DEC-001..DEC-010 bên dưới. Điểm chốt: phần stream-vào-root bị loại vì tương đương root tùy ý; quyền Docker của Jenkins (`docker.sock`) nằm ngoài phạm vi (spec §15).

## Phạm vi kỹ thuật

- **Trong phạm vi**: Repo `flex-environment`: `jenkins/host-bootstrap.sh`, `jenkins/host-bootstrap.Jenkinsfile`, `setup/03-init-swap.sh` (một dòng), `setup/05-init-host-ops.sh` (mới), `mounts/jenkins/jenkins.yaml` (bốn credential), `mounts/openbao/secrets.list` (bốn khoá), `SETUP_SERVER.md` và `AGENTS.md` (tài liệu vận hành).
- **Ngoài phạm vi kỹ thuật**: Gỡ `docker.sock` khỏi Jenkins và các lệnh `docker ps` / `docker system df` / `docker image prune` của job (vẫn chạy trong container Jenkins như hiện tại); đổi cấu hình `sshd` toàn host (`PermitRootLogin` và tương tự); các job Jenkins khác; rollout lên server production `213.35.100.75`.

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: Bash (Ubuntu), Jenkins declarative pipeline (Groovy), JCasC YAML. Không có code ứng dụng.
- **Service / Repo liên quan**: `flex-environment` (`Edit`); các repo khác `Skip` (xem `repos.md`).
- **Convention skill áp dụng**: `flex-devops-engineering` (Docker/Jenkins/script/secret/rollback), `flex-repo-scope` (phạm vi repo). Không có C#, DB hay Angular nên không route thêm.
- **Lưu trữ & Phụ thuộc chính**: OpenBao (KV `flex`, secret `jenkins`) giữ khoá SSH và địa chỉ host; Jenkins credential store (JCasC); `sshd` và `sudo` trên host Ubuntu; client `ssh` có sẵn trong image Jenkins (đã dùng cho git qua SSH).
- **Kiểm thử & Đơn vị deploy**: Repo không có test framework. Dùng `bash -n`, `shellcheck` (nếu có), kiểm tra `grep` cấm `nsenter`, và smoke test thật trên server đang dựng. Đơn vị deploy: file repo (job checkout `main`), config JCasC nạp lại, script `setup/05` chạy tay một lần mỗi server.
- **Mục tiêu hiệu năng & Ràng buộc**: NFR-001 (thời gian chạy job không vượt trước chuyển đổi quá 1 phút, tối đa 15 phút) và NFR-002 (thiết lập server mới ≤ 15 phút). Chỉ một quản trị viên; không ghi địa chỉ, cổng, khoá vào repo.

## Kiểm tra constitution

*GATE: Đánh giá trước Phase 0 và xác nhận lại sau Phase 1 design.*

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Một repo, khớp MVP-001..004; mọi `FR`/`SEC`/`BR`/`NFR` P1/P2 có mapping ở bảng Traceability. |
| Test & Security Gate | Pass | Pass | Có test âm tính (AC-005 lệnh root ngoài danh sách bị từ chối, FR-010 host key sai bị chặn); khoá và host không vào repo/log. |
| Compatibility & DB Placement (VI) | Không áp dụng | Không áp dụng | Không chạm DB/schema; tương thích ngược về hành vi job (cùng Stage, tham số, lịch). |
| Observability & Complexity Gate | Pass | Pass | Dấu vết ở `auth.log` của host và log Jenkins; thiết kế tối giản (một script setup, không thêm plugin hay thành phần dịch vụ). |
| Specialist Skill Gate | Pass | Pass | Đã route `flex-devops-engineering` và `flex-repo-scope`; áp dụng: không `latest`, không secret trong repo, idempotent, validate trước runtime, rollback định trước, báo cáo phân biệt cấu hình và runtime. |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Kênh truy cập host | `ssh` từ container Jenkins, xác thực bằng khoá, `BatchMode`, `IdentitiesOnly`, `ConnectTimeout`, `StrictHostKeyChecking=yes` với `known_hosts` tạm dựng từ giá trị pin trong OpenBao | Đúng FR-001/FR-010; dùng client `ssh` đã có trong image; không thêm plugin | Plugin `ssh-agent`/`sshagent` (phải thêm plugin và build lại image); `StrictHostKeyChecking=accept-new` (chấp nhận khoá lạ im lặng, vi phạm FR-010) |
| DEC-002 | Tài khoản trên host | Tài khoản `flex-ops`: không mật khẩu, không thuộc nhóm `docker`/`sudo`; `authorized_keys` do root sở hữu với tuỳ chọn `restrict`, nên chính `flex-ops` không tự thêm khoá được | FR-003, BR-001; thu hẹp bề mặt nếu khoá bị lộ | Dùng `ubuntu` hoặc `root` (quyền rộng); thêm `flex-ops` vào nhóm `docker` (tương đương root) |
| DEC-003 | Phân tầng quyền theo hành động | `memory`, `swap-check`, `disk-check` và các kiểm tra của `health` chạy không root (đọc `/proc`, `df`, `ps`, `systemctl is-active`). Chỉ `swap-apply` và đọc node k3s dùng `sudo -n` | FR-004, FR-005; phần lớn bề mặt không cần root | Cấp sudo rộng cho cả script (mất mục đích) |
| DEC-004 | Cách chạy `swap-apply` với quyền root | Launcher `/usr/local/sbin/flex-init-swap` (root:root, 0755) gọi `setup/03-init-swap.sh` trong bản clone `flex-environment` trên host; sudoers chỉ cho đúng launcher này với đối số rỗng `""` (sudo từ chối mọi đối số), launcher không chuyển tiếp đối số. Script chạy từ clone trên host chứ không phải bản stream từ workspace Jenkins | Nếu cho `sudo bash -s` thì ai điều khiển được Jenkins có root tuỳ ý; chạy bản trên host thì root chỉ thực thi code đã nằm sẵn trên máy, Jenkins bị xâm phạm cũng không thêm được lệnh root. Tiền đề: `flex-ops` không có quyền ghi vào script đích và các thư mục cha; `setup/05 --check` kiểm tra tiền đề này | Stream script từ Jenkins rồi `sudo bash -s` (root tùy ý); forced-command dispatcher cài trên host (thêm thành phần phải đồng bộ phiên bản, vượt phạm vi spec) |
| DEC-005 | Đọc node k3s (cần quyền root vì `k3s.yaml` mode 0600) | Một mục sudoers khớp chính xác `/usr/local/bin/k3s kubectl get nodes -o wide`, không ký tự đại diện; job phân tích cột `STATUS` từ một lần gọi duy nhất | Giữ nguyên kiểm tra "node Ready" của FR-006; không cấp kubeconfig cluster-admin cho `flex-ops`; spec FR-004 và AC-003 ghi nhận đây là ngoại lệ hẹp duy nhất của chế độ không root | Chép kubeconfig cho `flex-ops` (cluster-admin, tương đương root cluster); bỏ kiểm tra node (đổi hành vi) |
| DEC-006 | Nơi lưu khoá và địa chỉ | Bốn khoá mới trong secret `jenkins` hiện có: `host_ops_host`, `host_ops_port`, `host_ops_private_key`, `host_ops_known_host`; JCasC tạo bốn credential `host-ops-ssh`, `host-ops-host`, `host-ops-port`, `host-ops-known-host` | Không đổi policy `flex-jenkins` (chỉ đọc secret `jenkins`, `dockerhub`, `github`) nên không cần root token OpenBao; dùng đúng quy trình thêm khoá `infra/openbao-sync`; credential bị Jenkins che trong log (SEC-002) | Secret mới `host_ops` (phải sửa policy bằng `openbao-bootstrap` với root token); biến môi trường toàn cục Jenkins (không bị che, lộ trong log) |
| DEC-007 | Nguồn gốc cặp khoá | Mặc định sinh cặp khoá trên máy quản trị, `setup/05` nhận **public key** qua `--pubkey-file`; private key dán vào OpenBao qua UI. Tuỳ chọn `--generate-key` (chỉ chạy trên terminal, không ghi đè khi đã có khoá) cho script tự sinh khoá, in khoá riêng một lần rồi xoá khi thoát | Với `--pubkey-file` script server không chạm private key; với `--generate-key` khoá riêng không được lưu lại trên server, chỉ in ra terminal một lần (đánh đổi vì tiện, người dùng chọn) | Sinh khoá trên server rồi in private key |
| DEC-008 | Pin host key | Quản trị lấy `ssh-ed25519 ...` từ `/etc/ssh/ssh_host_ed25519_key.pub` trên host rồi nhập vào `host_ops_known_host`; script dựng dòng `[host]:port <khoá>` vào file tạm, xoá khi thoát | FR-010 theo nguồn tin cậy, không phải TOFU | `ssh-keyscan` từ Jenkins (tin cậy ở lần đầu) |
| DEC-009 | `03-init-swap.sh --check` không có root | Sửa `$SUDO stat` thành `stat` ở bước kiểm tra quyền `/swapfile` (`stat` chỉ cần quyền duyệt thư mục `/`, không cần đọc file); không đổi hành vi ở nhánh apply | Cho phép `swap-check` chạy hoàn toàn không root (FR-004, AC-003) | Cấp sudo cho `stat` (thêm quyền không cần thiết) |
| DEC-010 | Quay lui | `git revert` commit script trong `flex-environment` rồi push `main` (job luôn checkout `main`, bản cũ còn trong lịch sử Git); tài khoản, khoá, sudoers trên host để nguyên vì vô hại | FR-009, SC-004 (≤ 10 phút) | Giữ cả hai cơ chế song song bằng cờ cấu hình (giữ lại đường root, trái mục tiêu) |
| DEC-011 | Cập nhật bản clone trên host (FR-011, AC-009) | Stage `0. Git Pull Host` chạy mọi lần, gọi `sudo -n /usr/local/sbin/flex-git-pull` (root:root, 0755, đối số rỗng `""`); launcher chạy `git pull --ff-only` bằng chủ sở hữu clone (`runuser`, `GIT_TERMINAL_PROMPT=0`, ssh `BatchMode`), không chuyển tiếp đối số. `APPLY_SWAP` bật thì lỗi pull dừng job; không bật thì `catchError` đánh dấu UNSTABLE | `flex-ops` không ghi được vào clone (DEC-004) nên cần nâng quyền; chỉ nâng cho đúng một lệnh cố định, git chạy bằng chủ clone nên dùng khoá GitHub sẵn có và không thêm root khi chủ clone khác root; mã Swap chạy bằng root luôn là bản mới nhất của `main` | Pull bên trong launcher Swap (không thấy trong pipeline, người dùng muốn Stage riêng); chuyển `flex-ops` làm chủ clone (flex-ops sửa được mã chạy bằng root, trái DEC-004) |
| DEC-012 | Điều chỉnh phát sinh khi chạy thật (FR-006) | (1) Kiểm tra Nginx ở Stage `4. Platform Health` gọi `http://nginx:8404/stub_status` thay cho `http://nginx:8080/healthz`, vì cổng 8080 trả `444` và `/healthz` chỉ có ở site HTTPS nên luôn báo `000000`; (2) nâng `credentials` và `junit` trong `mounts/jenkins/plugins/plugins.txt` lên mức các plugin khác yêu cầu để build image Jenkins qua | Giữ ý nghĩa "Nginx phản hồi HTTP 200" của báo cáo cũ; build image Jenkins phải qua để nạp credential `host-ops-*` | Mở `/healthz` ở cổng 8080 (đổi cấu hình Nginx); ghim phiên bản cũ của plugin (xung đột tiền đề) |

## Thiết kế tổng quan

- **Luồng xử lý chính**:
  0. Stage `0. Git Pull Host` (trước mọi Stage khác) chạy `host-bootstrap.sh git-pull` → `ssh ... sudo -n /usr/local/sbin/flex-git-pull`, cập nhật bản clone trên host để launcher Swap chạy mã mới nhất (DEC-011).
  1. `host-bootstrap.Jenkinsfile` bọc các `sh` bằng `withCredentials` lấy `host-ops-ssh` (khoá + username), `host-ops-host`, `host-ops-port`, `host-ops-known-host`.
  2. `host-bootstrap.sh` kiểm tra đủ biến, ghi `known_hosts` tạm, định nghĩa hàm `host_ssh` (các tuỳ chọn DEC-001) thay cho `run_on_host` / `run_host_script_file`; bỏ `HOST_HELPER_IMAGE`, `--privileged`, `--pid=host`, `nsenter`.
  3. Các heredoc đọc thông tin host (`memory`, `disk-check`, `disk-prune`, nhánh k3s của `health`) được stream qua `ssh ... bash -s`. `swap-check` stream `setup/03-init-swap.sh --check` dưới dạng file tạm trên host (giữ mẫu hiện tại để lệnh bên trong không nuốt stdin) với `SKIP_MEMORY_REPORT=1`.
  4. `swap-apply` gọi `ssh ... sudo -n /usr/local/sbin/flex-init-swap`; launcher đặt `SKIP_MEMORY_REPORT=1` để báo cáo giống trước.
  5. `health` gọi `systemctl is-active --quiet k3s` không root và `sudo -n /usr/local/bin/k3s kubectl get nodes -o wide` cho trạng thái node.
  6. Các lệnh `docker ...` vẫn chạy trong container Jenkins như hiện tại (ngoài phạm vi).
- **Component / Module tham gia & Boundary**: `host-bootstrap.sh` giữ trách nhiệm truy cập host; `setup/05-init-host-ops.sh` giữ trách nhiệm phía host (tài khoản, khoá, launcher, sudoers); `jenkins.yaml` và `secrets.list` giữ trách nhiệm cấp credential. Ranh giới mới: quyền root trên host chỉ tồn tại ở launcher và một lệnh `k3s kubectl`, không còn ở job.
- **Luồng lỗi & Idempotency / Concurrency**: Thiếu biến credential hoặc không kết nối được SSH thì thoát với thông báo rõ và không chuyển về cơ chế cũ (BR-004). Lỗi `ssh` mã 255 và `sudo -n` bị từ chối đều in thông báo nêu nguyên nhân (không kèm địa chỉ hay cổng) cùng gợi ý chạy `setup/05 --check`. Host key sai thì SSH từ chối kết nối. `setup/05` chạy lại nhiều lần không đổi kết quả (so sánh nội dung trước khi ghi, `visudo -cf` trước khi cài sudoers). `disableConcurrentBuilds` của job giữ nguyên.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID (`MVP`/`US`/`FR`/`BR`/`SEC`/`NFR`) | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| FR-001, FR-002, MVP-001 / US-001 | P1 | Thay `docker run --privileged --pid=host nsenter` bằng `host_ssh` (DEC-001) | `flex-environment/jenkins/host-bootstrap.sh` | Không áp dụng | Không áp dụng | `grep` cấm `nsenter`/`--privileged`/`--pid=host`; chạy job mặc định |
| FR-003, BR-001 / US-001 | P1 | Tài khoản `flex-ops`, không thuộc nhóm `docker`/`sudo`, `authorized_keys` root-owned (DEC-002) | `flex-environment/setup/05-init-host-ops.sh` | Không áp dụng | Tài khoản vận hành host | `id flex-ops`; đối chiếu `auth.log` (AC-002) |
| FR-004 / US-001 | P1 | Hành động chỉ đọc không root; sửa `stat` (DEC-003, DEC-009); ngoại lệ đọc node k3s qua một lệnh sudo cố định (DEC-005) | `host-bootstrap.sh`, `setup/03-init-swap.sh` | Không áp dụng | Không áp dụng | Chạy `swap-check` với `flex-ops`, xác nhận không gọi `sudo`; chạy `health` với k3s và đối chiếu `auth.log` chỉ có lệnh `k3s kubectl get nodes -o wide` |
| FR-005, BR-003 / US-002 | P1 | Launcher + sudoers đúng một lệnh (DEC-004, DEC-005) | `setup/05-init-host-ops.sh`, `/usr/local/sbin/flex-init-swap`, `/etc/sudoers.d/flex-ops` | Không áp dụng | Danh sách thao tác được nâng quyền | `sudo -n id` bị từ chối; `sudo -n -l` chỉ liệt kê đúng mục (AC-005) |
| FR-011, MVP-005 / US-002 | P1 | Stage `0. Git Pull Host` gọi launcher `flex-git-pull` qua sudo; launcher `git pull --ff-only` bằng chủ clone (DEC-011) | `host-bootstrap.sh`, `host-bootstrap.Jenkinsfile`, `setup/05-init-host-ops.sh`, `/usr/local/sbin/flex-git-pull` | Không áp dụng | Bản clone trên host | Chạy job khi clone cũ hơn `main`: clone về mới nhất (AC-009); `sudo -n -l` đúng ba mục; chạy lại không đổi gì |
| FR-006, FR-007 / US-001, US-002 | P1 | Giữ nguyên Stage, tham số, ngưỡng `DISK_WARN_PCT`, giới hạn prune 168h/5GB | `host-bootstrap.Jenkinsfile`, `host-bootstrap.sh` | Không áp dụng | Không áp dụng | So sánh báo cáo trước/sau (AC-001, AC-004, AC-006) |
| FR-008, NFR-002 / US-003 | P2 | Script thiết lập idempotent, có `--check` | `setup/05-init-host-ops.sh`, `SETUP_SERVER.md` | Không áp dụng | Không áp dụng | Chạy trên server trắng và chạy lại (AC-007) |
| FR-009, SC-004 / US-003 | P2 | `git revert` và push `main` (DEC-010) | `SETUP_SERVER.md` | Không áp dụng | Không áp dụng | Thực hành quay lui một lần (AC-008) |
| FR-010, SEC-001 / US-001 | P1 | `StrictHostKeyChecking=yes` + `known_hosts` pin (DEC-001, DEC-008) | `host-bootstrap.sh` | Không áp dụng | Khoá máy chủ pin | Đổi giá trị pin sai rồi chạy: kết nối bị từ chối |
| SEC-002, BR-002 / US-001 | P1 | Bốn credential Jenkins, không `set -x`, không in biến | `mounts/jenkins/jenkins.yaml`, `mounts/openbao/secrets.list`, `host-bootstrap.sh` | Không áp dụng | Khoá riêng, địa chỉ, cổng | Tìm chuỗi giá trị trong log build và `git diff` |
| BR-004, §6 lỗi kết nối | P1 | Thiếu biến hoặc lỗi SSH thì thoát mã khác 0, không fallback | `host-bootstrap.sh` | Không áp dụng | Không áp dụng | Chạy với credential bị xoá, quan sát lỗi |
| NFR-001 | P2 | Mỗi hành động một kết nối SSH, không thêm bước chờ | `host-bootstrap.sh` | Không áp dụng | Không áp dụng | Đo thời gian job trước/sau |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Không áp dụng | Không áp dụng | Không áp dụng |
| API / Contract | Không áp dụng — không đổi contract | Không áp dụng | Không áp dụng |
| Permission / Security | Bỏ quyền root toàn host của job; thêm tài khoản `flex-ops` và ba quyền sudo cố định | Nếu cấu hình sudoers quá rộng thì mất lợi ích; `docker.sock` của Jenkins vẫn gần tương đương root nên lợi ích chỉ đạt một phần | Test âm tính `sudo -n id`; `sudo -n -l` |
| Logging / Audit | Phiên đăng nhập `flex-ops` và lệnh `sudo` ghi vào `auth.log` của host | Nếu in nhầm biến thì lộ địa chỉ/khoá | Đối chiếu thời điểm với lần chạy Jenkins; `grep` giá trị trong log build |
| UI / UX | Không áp dụng — không có UI mới | Không áp dụng | Không áp dụng |
| Job / Worker / Integration | Job `infra/host-bootstrap` phụ thuộc kết nối SSH từ container tới host (timeout, cổng, firewall) | Container có thể không tới được `sshd` do firewall hoặc `AllowUsers` | Thử `ssh` từ container trước khi đổi job |

## API/Contract Detail

**Có thay đổi contract không**: Không áp dụng — không thay đổi API, event hay webhook. Giao diện job (tên Stage, tham số `APPLY_SWAP`, `PRUNE_DOCKER`) giữ nguyên.

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Quản trị Jenkins (`admin`) | Có | Không áp dụng | Không áp dụng | Không áp dụng | Có (bấm job) | Chỉ `loggedInUsersCanDoAnything` hiện có; khoá SSH không xem được qua UI |
| Tài khoản `flex-ops` (host) | Có (thông tin hệ thống chỉ đọc) | Không | Không | Không | Có, chỉ `flex-git-pull`, `flex-init-swap` và `k3s kubectl get nodes -o wide` qua sudo | Không thuộc nhóm `docker` hay `sudo`; không đăng nhập root |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Không áp dụng — không chạm DB/schema.
- **Database đích & Repo chứa migration**: Không áp dụng
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: Không áp dụng. Lưu ý trạng thái cấu hình mới: bốn khoá OpenBao và bốn credential Jenkins (không phải dữ liệu nghiệp vụ).
- **Rủi ro & Cách xác minh dữ liệu**: Không áp dụng

## Chiến lược kiểm thử

- **Unit test**: Không áp dụng — repo `flex-environment` không có test framework; kiểm tra tĩnh thay thế.
- **Integration / Contract test**: Không áp dụng — không có contract. Kiểm tra tĩnh: `bash -n` các script đổi, `shellcheck` nếu có, `visudo -cf` cho sudoers, validate YAML của `jenkins.yaml`, và `grep -rn "nsenter\|--privileged\|--pid=host" jenkins/ setup/` không còn kết quả.
- **Permission / Security test**: (1) với `flex-ops`: `sudo -n id` bị từ chối, `sudo -n -l` chỉ liệt kê đúng ba mục (AC-005); (2) `ssh root@...` bằng khoá của job bị từ chối; (3) đổi `host_ops_known_host` thành khoá sai thì kết nối bị từ chối (FR-010); (4) tìm giá trị khoá, host, cổng trong log build và `git diff` (SEC-002); (5) `sudo -n /usr/local/sbin/flex-init-swap --check` bị từ chối và `flex-ops` không ghi được vào script đích cùng các thư mục cha (DEC-004).
- **E2E / Manual / Quickstart validation**: Trên server đang dựng, theo thứ tự: chạy `setup/05-init-host-ops.sh --check` rồi không cờ; thử `ssh` từ container Jenkins; chạy job mặc định và so báo cáo với lần trước (AC-001); xem `auth.log` có phiên `flex-ops` (AC-002); chạy `APPLY_SWAP` hai lần, lần hai không đổi gì (AC-004); chạy `PRUNE_DOCKER` (AC-006); thực hành quay lui (AC-008). Đo thời gian job (NFR-001).
- **Regression test**: Lịch `H 2 * * *` còn nguyên; cảnh báo `UNSTABLE` của `catchError` vẫn hoạt động khi swap hoặc ổ đĩa chưa đạt.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT
- **Tài liệu hiện hữu đã cập nhật**: Không áp dụng
- **Cập nhật còn lại sau implementation**: Tài liệu vận hành (không phải tài liệu nghiệp vụ) của repo `flex-environment`: `SETUP_SERVER.md` (mục Swap/`infra/host-bootstrap`: thiết lập `flex-ops`, thêm khoá OpenBao, quay lui) và `AGENTS.md` (thêm lệnh `setup/05-init-host-ops.sh` vào danh sách Commands; sửa mô tả `03-init-swap.sh` và nhận xét `docker.sock` nếu cần).

## Cấu trúc project

### Artifacts của feature
`specs/000045-host-ops-via-ssh/`: `spec.md`, `plan.md`, `repos.md`, `tasks.md` *(sinh bởi `/speckit-tasks`)*, `checklists/requirements.md`.

### Source code

```text
flex-environment/
├── jenkins/
│   ├── host-bootstrap.sh          # sửa: host_ssh thay nsenter; bỏ HOST_HELPER_IMAGE
│   └── host-bootstrap.Jenkinsfile # sửa: withCredentials bọc các lệnh sh
├── setup/
│   ├── 03-init-swap.sh            # sửa 1 dòng: stat không dùng sudo ở bước kiểm tra quyền
│   └── 05-init-host-ops.sh        # mới: flex-ops, authorized_keys, launcher, sudoers; --check
├── mounts/
│   ├── jenkins/jenkins.yaml       # thêm 4 credential host-ops-*
│   └── openbao/secrets.list       # thêm 4 khoá vào secret jenkins
├── SETUP_SERVER.md                # cập nhật hướng dẫn thiết lập và quay lui
└── AGENTS.md                      # thêm lệnh setup/05 vào Commands
```

**Quyết định cấu trúc**: Đặt script thiết lập host trong `setup/` với số thứ tự kế tiếp (`05`) cùng quy ước `01`–`04` và có `--check`. Giữ logic truy cập host trong `jenkins/host-bootstrap.sh` như hiện tại để diff nhỏ. Script mới phải được `git add --chmod=+x` (mode `100755`) theo quy ước repo.

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**: Thứ tự an toàn vì job luôn checkout `main` (nếu Jenkinsfile mới lên trước credential thì job hằng ngày lỗi): (1) commit thứ nhất (không đụng job): `secrets.list`, `jenkins.yaml`, `setup/05-init-host-ops.sh`; (2) trên server đang dựng `git pull`, tạo cặp khoá ở máy quản trị rồi chạy `setup/05-init-host-ops.sh --pubkey-file <file>` (đã xác nhận trước khi chạy); (3) chạy job `infra/openbao-sync`, điền bốn value ở UI OpenBao (không recreate Jenkins từ lúc `git pull` đến khi điền xong, vì lúc khởi động secret chưa có value sẽ thành chuỗi rỗng), nạp lại cấu hình JCasC (nếu phải recreate Jenkins thì sao lưu `jenkins_data` trước, theo `AGENTS.md`); (4) thử kết nối TCP từ container Jenkins tới `sshd` của host; (5) commit thứ hai (phần chỉ đọc: `host-bootstrap.sh`, Jenkinsfile, `03-init-swap.sh`) rồi commit thứ ba (nhánh `swap-apply`), đẩy liên tiếp và không chạy `APPLY_SWAP` giữa hai commit; (6) chạy job và các kiểm tra ở mục kiểm thử. Server production `213.35.100.75` làm sau, riêng và có xác nhận.
- **Rollback code/config**: `git revert` commit thứ hai và push `main`; job lập tức dùng lại bản `nsenter`. Bốn credential và tài khoản `flex-ops` để nguyên.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: Không áp dụng — không có dữ liệu. Kích hoạt quay lui khi job mặc định không qua được ở (5) và không sửa được trong 15 phút, hoặc báo cáo khác trước chuyển đổi.

## Observability & Debug

- **Log / Metric / Trace cần có**: Log build Jenkins (mỗi Stage nêu hành động và kết quả như hiện tại). Trên host: `grep flex-ops /var/log/auth.log` thấy `Accepted publickey` và lệnh `sudo`. Thông báo lỗi riêng cho: thiếu credential, không kết nối được SSH, host key không khớp, bị từ chối sudo.
- **Dữ liệu KHÔNG ĐƯỢC log**: Khoá riêng, địa chỉ và cổng SSH của host, token OpenBao; không dùng `set -x` hay `echo` các biến này.
- **Cách kiểm tra sau release**: Chạy job mặc định, mong đợi 4 Stage xanh hoặc cảnh báo đúng như trước; `setup/05-init-host-ops.sh --check` báo đủ; đối chiếu `auth.log`.

## Theo dõi độ phức tạp

> Chỉ điền khi có ngoại lệ vi phạm Constitution cần biện minh; mặc định ghi `Không có vi phạm.`

Không có vi phạm.

| ID / Nguyên tắc | Vì sao cần | Phương án đơn giản hơn bị loại vì | Người phê duyệt & Hạn xử lý |
|-----------------|------------|-----------------------------------|-----------------------------|
| Không áp dụng | — | — | — |

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` (nếu chạm repo con) đã rõ, khớp MVP của `spec.md`.
- [x] Mọi câu hỏi kỹ thuật chặn thiết kế/task đã được chốt (trong `research.md` hoặc bảng quyết định ở trên).
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã map sang module/path, contract, data và kiểm thử.
- [x] Database đích và repo chứa migration đã đối chiếu `docs/architecture/system-map.md` (hoặc ghi `Không áp dụng`).
- [x] Chiến lược kiểm thử, rollout/rollback và observability (kèm danh mục cấm log secret) đã rõ.
- [x] Khối cấu trúc source code đã thay hoàn toàn bằng path thật (không còn cây thư mục mẫu).
- [x] Bảng Kiểm tra constitution không còn blocker chưa được phê duyệt.
