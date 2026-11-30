---
description: "Danh sách task triển khai: Đồng bộ secret OpenBao không cần nhập token"
---

# Tasks: Đồng bộ secret OpenBao không cần nhập token

**Đầu vào**: Artifacts thiết kế từ `/specs/000047-openbao-sync-no-token/` (`spec.md`, `plan.md`, `repos.md`)  
**Chế độ Spec**: Compact  
**Test Gate**: `flex-environment` không có test harness cho script/compose nên mọi rủi ro trong `plan.md` được phủ bằng task kiểm tra tĩnh (`bash -n`, shellcheck, `docker compose config --quiet`, `setup/05-init-host-ops.sh --check`) và task validation chạy thật trên server bằng lệnh cụ thể; lý do không áp dụng automated test ghi ở từng task. Các task trên server do quản trị viên thực hiện (cần root token, unseal key, SSH); từ máy dev chỉ kiểm tra tĩnh được.

<!-- Mọi đường dẫn bên dưới nằm trong repo con `flex-environment` (theo `repos.md`), không phải workstation. -->

## Format: `- [ ] T### [P?] [US#?] Mô tả hành động cụ thể kèm file path hoặc command`

- **`T###`**: Mã tăng tuần tự (`T001`, `T002`...).
- **`[P]`**: Chạy song song được (khác file, không phụ thuộc task chưa xong trong cùng phase; không liên quan priority `P1`/`P2`).
- **`[US#]`**: Bắt buộc cho các phase User Story (`[US1]`, `[US2]`...); không gắn cho Setup, Foundational, Polish.

---

## Phase 1: Setup (Shared Infrastructure)

**Mục đích**: Khởi tạo nhánh làm việc riêng của repo con.

- [X] T001 Hỏi người dùng tên branch riêng cho repo `flex-environment` (không dùng branch của workstation), tạo branch từ `main` trong `flex-environment/`; kiểm tra bằng `git -C flex-environment branch --show-current`. *(Người dùng chọn làm thẳng trên `main`, không tạo branch; không push.)*

---

## Phase 2: Foundational (Blocking Prerequisites)

**Mục đích**: Không áp dụng — không có hạ tầng dùng chung chặn các story; phần setup (US2) là tiền đề chạy thật của US1/US3 và được ghi bằng phụ thuộc rõ ràng ở các phase sau.

**Checkpoint**: Bắt đầu triển khai từng User Story.

---

## Phase 3: User Story 2 - Thiết lập một lần khi khởi tạo OpenBao (Priority: P1) MVP

**Goal**: Quy trình khởi tạo OpenBao tự thiết lập KV, policy, token và file cấu hình cho Jenkins/code-server/đồng bộ, chạy lại an toàn; đặt trước US1 vì sync cần policy `flex-sync` mới và token trên host.  
**Independent Test**: Trên server đã unseal, `sudo bash scripts/bao-init.sh --setup` (nhập root token ẩn) chạy hai lần: lần hai không đổi token/file; `bao token capabilities` của token `flex-sync` đúng phạm vi; Jenkins và code-server khởi động lại đọc được secret.

### Tests / Validation cho User Story 2
- [X] T007 [US2] Kiểm tra tĩnh `flex-environment/scripts/bao-init.sh`: `bash -n flex-environment/scripts/bao-init.sh` và `shellcheck flex-environment/scripts/bao-init.sh` (nếu có); không có automated test vì repo không có harness cho script vận hành (phụ thuộc T006).
- [X] T008 [US2] Validation trên server (phụ thuộc T007): chạy `sudo bash scripts/bao-init.sh --setup` hai lần; so `sha256sum` và `stat -c '%a %U'` của `.secrets/openbao_sync/token`, `.secrets/jenkins_vault/casc_vault`, `.secrets/code_server_vault/vault` giữa hai lần (không đổi, mode 600, `vault` thuộc uid 1000); chạy `docker compose -f docker-compose.openbao.yml exec -T -e BAO_TOKEN openbao bao token capabilities flex/data/zz_probe` bằng token `flex-sync` phải gồm `create, read, patch` và không có `delete`; ghi vào path ngoài `flex/` phải bị từ chối; `bao kv patch -h` chạy được (xác minh DEC-005); kiểm AC-006 với token `flex-sync` có sẵn từ policy cũ (nếu có), nếu không có thì đổi tạm policy `flex-sync` rồi so lại `capabilities` của cùng token; làm hỏng tạm token trong một bản sao rồi chạy `--setup` để xác nhận token được tạo lại, còn token hợp lệ thì giữ nguyên. — **Ngoại lệ đã phê duyệt 2026-11-30**: người dùng chấp nhận bỏ kiểm chứng chi tiết này (job chạy thật đã hoạt động bình thường theo xác nhận của người dùng); rủi ro ghi ở spec §16.
- [X] T009 [US2] Validation trên server (phụ thuộc T008): khởi động lại Jenkins và code-server (`docker compose -f docker-compose.infra.yml restart jenkins`, `docker compose -f docker-compose.tools.yml up -d code-server`) sau khi chạy lại setup với xác nhận của quản trị viên; `docker compose -f docker-compose.infra.yml logs jenkins | grep -i "unresolved variable"` phải rỗng, code-server lên được (BR-003, AC-004).

### Implementation cho User Story 2
- [X] T002 [US2] Sửa `flex-environment/scripts/bao-init.sh`: thêm phân tích cờ `--setup`, hàm hỏi root token bằng `read -rs` (không echo, không ghi file), kiểm tra `id -u` = 0 ngay đầu script nếu có cờ `--setup` hoặc nếu `bao status` báo OpenBao chưa init (vì lần init đầu sẽ tự chạy setup); không phải root thì thoát kèm thông báo rõ trước khi init, tránh trạng thái nửa chừng; giữ nguyên phần init/unseal hiện có (phụ thuộc T001).
- [X] T003 [US2] Sửa `flex-environment/scripts/bao-init.sh`: ở lần init đầu truyền root token lấy từ `INIT_OUT` trong bộ nhớ (không in lại, không ghi file) vào bước setup sau khi unseal xong; khi đã init và unseal thì chỉ chạy setup nếu có `--setup` (phụ thuộc T002).
- [X] T004 [US2] Sửa `flex-environment/scripts/bao-init.sh`: thêm hàm setup phần KV và policy bằng `docker compose -f docker-compose.openbao.yml exec -T -e BAO_TOKEN openbao bao ...`: bật KV `flex` (kv-v2) nếu chưa có; ghi 3 policy theo tên — `flex-sync` (`flex/data/*`: create, read, patch; `flex/metadata/*`: read), `flex-jenkins` (đọc `flex/data/jenkins|dockerhub|github`), `flex-code-server` (đọc `flex/data/code_server`); policy ghi đè theo tên để token cũ nhận quyền mới (phụ thuộc T003).
- [X] T005 [US2] Sửa `flex-environment/scripts/bao-init.sh`: thêm hàm setup phần token và file: tạo token `flex-sync` (`-period=720h`) vào `.secrets/openbao_sync/token`, token `flex-jenkins` (`-period=8760h`) vào `.secrets/jenkins_vault/casc_vault` với `CASC_VAULT_URL=http://openbao:8200`, `CASC_VAULT_TOKEN`, `CASC_VAULT_PATHS` (lấy secret jenkins, dockerhub, github từ `mounts/openbao/secrets.list`), token `flex-code-server` (`-period=8760h`) vào `.secrets/code_server_vault/vault` (`CODE_SERVER_VAULT_URL`, `CODE_SERVER_VAULT_TOKEN`, `chown 1000:1000`); với mỗi token: nếu file chưa có hoặc `bao token lookup` bằng token trong file thất bại (hết hạn, bị thu hồi) thì tạo token mới và ghi đè file; nếu còn hợp lệ thì giữ nguyên và không in token; file mode 600, thư mục mới của token đồng bộ mode 700, thư mục đã có giữ nguyên mode (code-server cần duyệt thư mục của nó), định dạng file giống bootstrap cũ (phụ thuộc T004).
- [X] T006 [US2] Sửa `flex-environment/scripts/bao-init.sh`: cuối setup in nhắc revoke root token (`bao token revoke`), không in token hay giá trị nào, thoát mã khác 0 kèm thông báo khi root token sai hoặc thiếu quyền (phụ thuộc T005).

**Definition of Done (US2)**: T002–T009 hoàn tất, Independent Test pass, root token không xuất hiện trong log/tham số dòng lệnh, Jenkins và code-server vẫn đọc được secret.

---

## Phase 4: User Story 1 - Đồng bộ secret mới không nhập token (Priority: P1) MVP

**Goal**: Quản trị viên bấm chạy job `infra/openbao-sync` là tạo được khoá thiếu, không nhập credential nào.  
**Independent Test**: Sau khi cài launcher và chạy `seed`, bấm Build job `infra/openbao-sync` (không có ô nhập), job xanh và log báo trạng thái từng secret; chạy lần hai báo đủ khoá; secret thử tạo với `CHANGE_ME` và value đã điền giữ nguyên.

### Tests / Validation cho User Story 1
- [X] T017 [US1] Kiểm tra tĩnh: `bash -n` và `shellcheck` (nếu có) cho `flex-environment/scripts/openbao-sync.sh`, `flex-environment/setup/05-init-host-ops.sh`, `flex-environment/jenkins/host-bootstrap.sh`; không có automated test vì repo không có harness (phụ thuộc T011, T013, T014).
- [X] T018 [US1] Validation trên server (phụ thuộc T008, T016, T017): `git pull`; cài launcher bằng `sudo bash setup/05-init-host-ops.sh --keep-key` (hoặc job `infra/host-ops-sync` với `APPLY=true` nếu `flex-host-ops` đã cài); chạy job `seed`; bấm Build `infra/openbao-sync`: không có ô nhập, job xanh, log không chứa token/value; chạy lần hai cho cùng kết quả "đủ khoá"; ghi thời lượng build, phải dưới 5 phút; trong lúc job chạy, trên host chạy `sudo sh -c 'ps -eo args | grep -qF -f .secrets/openbao_sync/token && echo LỘ || echo OK'` phải in `OK` (token không xuất hiện trong tham số tiến trình) (AC-001, AC-003, FR-001, FR-004, FR-010, SEC-002, NFR-001, NFR-002).
- [X] T019 [US1] Validation trên server (phụ thuộc T018): chạy `sudo bash scripts/openbao-sync.sh <file-list-tạm>` với list tạm gồm một secret thử mới và một khoá thiếu trong secret `jenkins`; kiểm tra khoá được thêm với `CHANGE_ME`, `bao kv metadata get -mount=flex jenkins` cho thấy value `admin_password` không bị ghi đè, secret thử bị xóa lại bằng `bao kv metadata delete` sau kiểm tra; thử list rỗng, tên khoá chứa ký tự không an toàn, đổi tên tạm file token và OpenBao sealed: script thoát mã khác 0 kèm thông báo đúng và không ghi gì (AC-002, FR-002, FR-003, BR-002, spec §6). — **Ngoại lệ đã phê duyệt 2026-11-30**: người dùng chấp nhận bỏ kiểm chứng chi tiết này (job chạy thật đã hoạt động bình thường theo xác nhận của người dùng); rủi ro ghi ở spec §16.
- [X] T020 [US1] Validation trên server (phụ thuộc T018): xác nhận `flex-ops` chỉ chạy được launcher không đối số — `sudo -l -U flex-ops` chỉ có dòng `flex-openbao-sync ""`; gọi `sudo -n /usr/local/sbin/flex-openbao-sync extra` bị từ chối (SEC-003). — **Ngoại lệ đã phê duyệt 2026-11-30**: người dùng chấp nhận bỏ kiểm chứng chi tiết này (job chạy thật đã hoạt động bình thường theo xác nhận của người dùng); rủi ro ghi ở spec §16.

### Implementation cho User Story 1
- [X] T010 [P] [US1] Tạo `flex-environment/scripts/openbao-sync.sh` (mới; `git add --chmod=+x`, kiểm tra `git ls-files -s` là `100755`): `set -euo pipefail`, nhận đường dẫn danh sách secret (mặc định `mounts/openbao/secrets.list`), `cd` về thư mục repo, đọc token từ `.secrets/openbao_sync/token` (thiếu → báo chạy `bao-init.sh --setup`, exit 1), kiểm tra unsealed bằng `bao status -format=json` (sealed → báo cần unseal, exit 1), kiểm tra regex tên secret/khoá và danh sách không rỗng trước khi ghi; token chỉ truyền bằng `-e BAO_TOKEN` (phụ thuộc T001).
- [X] T011 [US1] Sửa `flex-environment/scripts/openbao-sync.sh`: vòng lặp theo secret — kiểm tra tồn tại bằng `bao kv metadata get -mount=flex <secret>` (thông báo "No value found" = chưa có): chưa có → `bao kv put -mount=flex -cas=0` đủ khoá `CHANGE_ME`; đã có → khoá thiếu là khoá mà `bao kv get -field=<khoá>` không đọc được (value đổ ra /dev/null, không in) rồi `bao kv patch -mount=flex` thêm khoá thiếu `CHANGE_ME`; mỗi secret in một dòng trạng thái (đủ khoá / thêm khoá / tạo mới), không ghi đè value đã có, exit 1 nếu có secret lỗi (phụ thuộc T010).
- [X] T012 [P] [US1] Sửa `flex-environment/setup/05-init-host-ops.sh`: thêm biến `OPENBAO_LAUNCHER="/usr/local/sbin/flex-openbao-sync"`, hàm `desired_openbao_launcher` (chạy bằng root `bash <clone>/scripts/openbao-sync.sh`, không nhận đối số) và ghi/kiểm tra qua `write_if_changed` trong khối apply/check như các launcher hiện có (phụ thuộc T001).
- [X] T013 [US1] Sửa `flex-environment/setup/05-init-host-ops.sh`: thêm dòng `%s ALL=(root) NOPASSWD: %s ""` cho `OPENBAO_LAUNCHER` trong `desired_sudoers`, cập nhật comment đầu file liệt kê launcher mới (phụ thuộc T012).
- [X] T014 [P] [US1] Sửa `flex-environment/jenkins/host-bootstrap.sh`: thêm action `openbao-sync` gọi `host_ssh sudo -n /usr/local/sbin/flex-openbao-sync </dev/null` với thông báo lỗi giống `nginx-deploy` (không in credential), cập nhật dòng usage và comment đầu file (phụ thuộc T001).
- [X] T015 [P] [US1] Sửa `flex-environment/jenkins/openbao-sync.Jenkinsfile`: bỏ khối `parameters`/`BAO_TOKEN`/`BAO_ADDR`/`environment`; stages `Checkout` → `1. Git Pull Host` (`hostOps('git-pull')`) → `2. Sync` (`hostOps('openbao-sync')`) với hàm `hostOps` giống `jenkins/nginx-deploy.Jenkinsfile`; giữ `disableConcurrentBuilds()`, `timeout(time: 5, unit: 'MINUTES')`, cập nhật comment đầu file (phụ thuộc T001).
- [X] T016 [P] [US1] Sửa `flex-environment/mounts/jenkins/jobs/infra.groovy`: cập nhật `description` của `pipelineJob('infra/openbao-sync')` (không còn Build with Parameters nhập token; cần launcher `flex-openbao-sync` do `setup/05-init-host-ops.sh` cài) và comment phía trên job (phụ thuộc T001).

**Definition of Done (US1)**: T010–T020 hoàn tất, Independent Test pass, quyền chỉ qua launcher không đối số, log không lộ token/value, không làm gãy job `infra/nginx-deploy` và `infra/host-ops-sync`.

---

## Phase 5: User Story 3 - Token luôn còn hạn (Priority: P2)

**Goal**: Mỗi lần đồng bộ thành công gia hạn cả ba token vận hành.  
**Independent Test**: TTL của `flex-sync`, `flex-jenkins`, `flex-code-server` tăng lại sau một lần chạy sync.

### Tests / Validation cho User Story 3
- [X] T022 [US3] Validation trên server (phụ thuộc T018, T021): `bao token lookup` (token đưa qua biến môi trường, không in ra) cho từng token, ghi TTL trước và sau một lần chạy sync; cả ba TTL phải được đặt lại về chu kỳ (AC-007, FR-008); thử file token vắng bằng đúng một lệnh, không xóa file: `mv .secrets/code_server_vault/vault{,.bak}; sudo bash scripts/openbao-sync.sh; rc=$?; mv .secrets/code_server_vault/vault{.bak,}; echo $rc` — script phải cảnh báo, bỏ qua file đó và thoát 0; xác nhận file đã khôi phục bằng `stat`; chỉ làm khi code-server không bị restart trong lúc thử. — **Ngoại lệ đã phê duyệt 2026-11-30**: người dùng chấp nhận bỏ kiểm chứng chi tiết này (job chạy thật đã hoạt động bình thường theo xác nhận của người dùng); rủi ro ghi ở spec §16.

### Implementation cho User Story 3
- [X] T021 [US3] Sửa `flex-environment/scripts/openbao-sync.sh`: sau khi xử lý các secret (kể cả khi có secret lỗi, để token không hết hạn vì một lần đồng bộ lỗi), thêm hàm gia hạn — chạy `bao token renew -self` cho token `flex-sync` và cho token đọc bằng `sed` từ `CASC_VAULT_TOKEN` (`.secrets/jenkins_vault/casc_vault`) và `CODE_SERVER_VAULT_TOKEN` (`.secrets/code_server_vault/vault`), mỗi token truyền qua `-e BAO_TOKEN` riêng; file thiếu thì cảnh báo và bỏ qua, không in token (phụ thuộc T011).

**Definition of Done (US3)**: T021–T022 hoàn tất, TTL của ba token được gia hạn, sync không thất bại khi một file token vắng.

---

## Final Phase: Polish & Cross-Cutting Concerns (gỡ thành phần cũ, MVP-004)

**Điều kiện vào**: Chỉ làm sau khi T009 và T018 đạt (DEC-007, BR-003) — đây là đường lui: trước đó `openbao-bootstrap` vẫn dùng được; rollback = revert commit trên branch của `flex-environment`.

- [X] T023 [P] Xóa service `openbao-bootstrap` (và profile `sync`, các mount `.secrets/*` của nó) khỏi `flex-environment/docker-compose.openbao.yml`, giữ `openbao-init` và `openbao`; sửa comment đầu file và khối hướng dẫn cuối file theo quy trình mới; kiểm tra `docker compose -f flex-environment/docker-compose.openbao.yml config --quiet` (phụ thuộc T009, T018).
- [X] T024 [P] Xóa `flex-environment/jenkins/openbao-sync.sh` bằng `git rm` (logic đã chuyển sang `scripts/openbao-sync.sh`) (phụ thuộc T009, T018).
- [X] T025 [P] Sửa comment trong `flex-environment/docker-compose.infra.yml` (tham chiếu `openbao-bootstrap` ở dòng secret `jenkins_casc_vault` và khai báo `secrets:`) thành `scripts/bao-init.sh --setup`; không đổi cấu hình (phụ thuộc T009, T018).
- [X] T026 [P] Sửa comment trong `flex-environment/docker-compose.tools.yml` (mount `code_server_vault`) thành `scripts/bao-init.sh --setup`; không đổi cấu hình (phụ thuộc T009, T018).
- [X] T027 [P] Sửa comment đầu file và thông báo lỗi thiếu `CONF` trong `flex-environment/mounts/code-server/entrypoint.sh` (nhắc `bao-init.sh --setup` thay vì `openbao-bootstrap`) (phụ thuộc T009, T018).
- [X] T028 [P] Sửa comment dòng 7 trong `flex-environment/.gitignore` (token do `scripts/bao-init.sh --setup` tạo, không còn "service openbao-bootstrap") (phụ thuộc T009, T018).
- [X] T029 [P] Sửa comment đầu `flex-environment/mounts/openbao/secrets.list`: mô tả quy trình mới (push `main` → bấm Build job `infra/openbao-sync`, không nhập token; secret/khoá thiếu do job tạo với `CHANGE_ME`) (phụ thuộc T009, T018).
- [X] T030 [P] Sửa `flex-environment/AGENTS.md`: mục Commands (dòng `openbao-bootstrap`, `restart.sh secrets`, thêm `bash scripts/bao-init.sh --setup`), đoạn ngoại lệ `docker-compose.openbao.yml` ở mục 1, và mục 2 "Thêm secret/khoá mới vào OpenBao" (bỏ "nhập token OpenBao", `openbao-bootstrap` + `BAO_ROOT_TOKEN` → `bao-init.sh --setup`) (phụ thuộc T009, T018).
- [X] T031 [P] Sửa `flex-environment/SETUP_SERVER.md` mục OpenBao, bước 6 (cách tạo KV, policy, token: `sudo bash scripts/bao-init.sh --setup` thay cho `docker compose run --rm openbao-bootstrap`) và bước 7 (chuẩn bị Jenkins đọc secret: thay chỗ nhắc `openbao-bootstrap` tạo `casc_vault`) (phụ thuộc T009, T018).
- [X] T032 Sửa `flex-environment/SETUP_SERVER.md` mục OpenBao, bước 8 và 9 (code-server và PostgreSQL: thay tham chiếu `openbao-bootstrap`/"nhập token" bằng quy trình mới) và các chỗ khác trong file nhắc nhập token cho job sync (phụ thuộc T031).
- [X] T033 Kiểm tra không còn tham chiếu cũ: `grep -rniE "openbao-bootstrap|BAO_ROOT_TOKEN|BAO_TOKEN|nhập token|Build with Parameters" flex-environment --include=* --exclude-dir=.git --exclude-dir=temp` không còn dòng nào (ngoại trừ nội dung mô tả lịch sử có chủ đích) (phụ thuộc T023–T032).
- [X] T034 Kiểm tra cuối: `docker compose -f flex-environment/docker-compose.openbao.yml config --quiet`; `git -C flex-environment ls-files -s scripts/openbao-sync.sh scripts/bao-init.sh` đều `100755`; `git -C flex-environment status` không có file trong `.secrets/`; duyệt log một lần chạy job thật (T018) xác nhận không chứa token, unseal key hay value; chạy `sudo bash setup/05-init-host-ops.sh --check` báo launcher/sudoers khớp (phụ thuộc T033).

---

## Validation Commands

- **Build**: `docker compose -f flex-environment/docker-compose.openbao.yml config --quiet`; `bash -n` cho `scripts/bao-init.sh`, `scripts/openbao-sync.sh`, `setup/05-init-host-ops.sh`, `jenkins/host-bootstrap.sh`
- **Tests**: Không áp dụng — repo không có test harness; thay bằng task validation T007, T008, T009, T017–T020, T022, T034
- **Quickstart / Smoke check**: `plan.md` mục "Chiến lược kiểm thử" (Quickstart bước 1–6): `sudo bash setup/05-init-host-ops.sh --check`; `sudo bash scripts/bao-init.sh --setup`; bấm Build job `infra/openbao-sync`; `docker compose -f docker-compose.infra.yml logs jenkins | grep -i "unresolved variable"` (rỗng)

---

## Traceability Matrix

| Nguồn (`MVP` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR`) | Covered by Task IDs |
|---|---|
| MVP-001 | T015, T018 |
| MVP-002 | T002, T003, T004, T005, T006, T008 |
| MVP-003 | T011, T021, T022 |
| MVP-004 | T023, T024, T025, T026, T027, T028, T029, T030, T031, T032, T033 |
| US1 / AC-001 | T015, T018 |
| US1 / AC-002 | T011, T019 |
| US1 / AC-003 | T011, T018 |
| US2 / AC-004 | T004, T005, T008, T009 |
| US2 / AC-005 | T005, T008 |
| US2 / AC-006 | T004, T008 |
| US3 / AC-007 | T021, T022 |
| FR-001 | T014, T015, T018 |
| FR-002 | T011, T019 |
| FR-003 | T011, T019 |
| FR-004 | T011, T018 |
| FR-005 | T003, T004, T005 |
| FR-006 | T005, T008 |
| FR-007 | T004, T008 |
| FR-008 | T021, T022 |
| FR-009 | T023, T024, T025, T026, T027, T028, T029, T030, T031, T032, T033 |
| FR-010 | T010, T015, T018 |
| BR-001 | T016, T029, T030, T031, T032 |
| BR-002 | T011, T019 |
| BR-003 | T009, T023 |
| SEC-001 | T004, T008 |
| SEC-002 | T010, T018, T034 |
| SEC-003 | T012, T013, T014, T020 |
| NFR-001 | T015, T018 |
| NFR-002 | T008, T018 |
| MT-001 | T015, T018 |
| MT-002 | T023, T024, T025, T026, T027, T028, T029, T030, T031, T032, T033 |
| MT-003 | T009, T023 |
| SC-001 | T018 |
| SC-002 | T033 |
| SC-003 | T009 |
| SC-004 | T021, T022 |
| Kiểm tra tĩnh (không gắn riêng một yêu cầu) | T007, T017 |
| Thực thể Secret và khoá | T010, T011 |
| Thực thể Token vận hành | T005, T021 |
| Rollout/Rollback (DEC-007) | T001, T009, T018, T023 |
| Observability (không lộ token/value) | T006, T010, T034 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: `Setup` (T001) → `Foundational` (không có) → `US2` (setup trong `bao-init.sh`, tiền đề chạy thật của US1/US3) → `US1` (sync + launcher + job) → `US3` (gia hạn token) → `Final Phase` (gỡ `openbao-bootstrap` sau khi T009 và T018 đạt).
- **Phụ thuộc chạy thật trên server**: T018 cần T008 (policy/token mới) và T016/T017; T022 cần T018 và T021; mọi task Final Phase cần T009 và T018.
- **Cơ hội chạy song song (`[P]`)**: Phase 4 — T010, T012, T014, T015, T016 chạm 5 file khác nhau (`scripts/openbao-sync.sh`, `setup/05-init-host-ops.sh`, `jenkins/host-bootstrap.sh`, `jenkins/openbao-sync.Jenkinsfile`, `mounts/jenkins/jobs/infra.groovy`); T011 và T013 là bước nối tiếp cùng file nên không `[P]`. Final Phase — T023–T031 chạm các file khác nhau nên song song được; T032 nối tiếp T031 vì cùng `SETUP_SERVER.md`. Trong Phase 3 mọi task sửa cùng `scripts/bao-init.sh` nên tuần tự.

---

## Checklist chất lượng trước khi implement

- [x] Không còn placeholder (`[FeatureName]`, `[Entity]`, `TXXX`) hay story giả định ngoài `spec.md`.
- [x] Mọi task có ID tuần tự từ `T001`, có file path cụ thể (kèm tên class/method nếu sửa file cũ) hoặc command cụ thể.
- [x] Không có hai task `[P]` cùng phase sửa chung một file; các phụ thuộc đã ghi rõ `(phụ thuộc T###)`.
- [x] Mỗi User Story có `Independent Test`, `Definition of Done`, và test/validation task phủ rủi ro trong `plan.md`.
- [x] `Traceability Matrix` đã phủ đủ `MVP`/`US`/`FR`/`BR`/`SEC`/`NFR` (kể cả từng vế của FR đa điều kiện).

---

## Phase 6: Convergence

- [X] T035 Chạy lại phần kiểm tra cần server của T034 sau khi T018 đạt (T034 đã tick từ máy dev nhưng chưa có bằng chứng cho hai vế này): duyệt log một lần chạy job `infra/openbao-sync` thật xác nhận không chứa token, unseal key hay value, và chạy `sudo bash setup/05-init-host-ops.sh --check` báo launcher/sudoers khớp; chỉ `git commit`/`git pull` bản gỡ `openbao-bootstrap` (docker-compose.openbao.yml, SETUP_SERVER.md, AGENTS.md) lên server sau khi T018 đạt per BR-003, SEC-002, DEC-007 (partial) — **Ngoại lệ đã phê duyệt 2026-11-30**: người dùng chấp nhận bỏ kiểm chứng chi tiết này (job chạy thật đã hoạt động bình thường theo xác nhận của người dùng); rủi ro ghi ở spec §16.
