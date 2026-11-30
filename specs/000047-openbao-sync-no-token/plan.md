# Kế hoạch triển khai: Đồng bộ secret OpenBao không cần nhập token

**Branch**: `000047-openbao-sync-no-token` | **Ngày**: 2026-11-30 | **Chế độ Spec**: Compact | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `/specs/000047-openbao-sync-no-token/spec.md` và phạm vi repo tại `repos.md` (nếu chạm repo con)

<!-- Chế độ Compact (1 repo, không đổi DB dùng chung, không breaking public contract): nhúng thẳng research, entity/data và quickstart gọn ngay trong file plan.md này, không cần sinh file rời research.md / data-model.md / quickstart.md trừ khi thực sự phức tạp. Chế độ Full: sinh đầy đủ các file Phase 0/1. Giữ nguyên các heading; phần không liên quan ghi "Không áp dụng — <lý do 1 dòng>". -->

## Tóm tắt

- **Yêu cầu chính từ spec**: Job `infra/openbao-sync` chạy không cần nhập token (US-001); phần thiết lập một lần gom vào quy trình khởi tạo OpenBao và gỡ service `openbao-bootstrap` (US-002, MVP-004); gia hạn 3 token trong mỗi lần đồng bộ (US-003); policy `flex-sync` đủ create + read + patch (FR-007).
- **Hướng tiếp cận kỹ thuật**: Chuyển sync thành script host `scripts/openbao-sync.sh` chạy qua launcher `flex-openbao-sync` của tài khoản `flex-ops` (cùng pattern `flex-nginx-deploy`/`flex-host-ops`); token `flex-sync` nằm trên host, Jenkins chỉ SSH gọi launcher. Setup một lần (KV, 3 policy, token, file cấu hình) thêm vào `scripts/bao-init.sh`, dùng `docker compose exec` thay cho service compose riêng.
- **Kết quả research**: Ghi trực tiếp ở bảng "Câu hỏi kỹ thuật & Quyết định thiết kế" (DEC-001..DEC-007). Không còn câu hỏi chặn.

## Phạm vi kỹ thuật

- **Trong phạm vi**: Repo `flex-environment` (khớp `repos.md`): `scripts/`, `jenkins/`, `setup/05-init-host-ops.sh`, `mounts/jenkins/jobs/infra.groovy`, các file compose, `entrypoint.sh` của code-server, `secrets.list`, `.gitignore`, `AGENTS.md`, `SETUP_SERVER.md`.
- **Ngoài phạm vi kỹ thuật**: Unseal tự động, audit device, backup raft, AppRole/JWT, đưa secret sang K8s, đổi cách Jenkins/code-server đọc secret lúc khởi động (spec §15).

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: Bash (script host và job), Jenkins Declarative Pipeline + Job DSL, Docker Compose, OpenBao 2.4.0 CLI (`bao`).
- **Service / Repo liên quan**: `flex-environment` (Edit), theo `repos.md`.
- **Convention skill áp dụng**: `flex-environment` → `flex-devops-engineering` (Compose, Jenkins, secrets, script host, launcher). Không có code .NET/Angular/DB nên không thêm skill khác.
- **Lưu trữ & Phụ thuộc chính**: OpenBao KV v2 mount `flex` (Raft, volume `openbao_data`); file token trong `.secrets/openbao_sync`, `.secrets/jenkins_vault`, `.secrets/code_server_vault` (gitignore); tài khoản `flex-ops` và credential `host-ops-*` hiện có.
- **Kiểm thử & Đơn vị deploy**: `bash -n` + shellcheck (nếu có), `docker compose config --quiet`, `setup/05-init-host-ops.sh --check`; chạy thật trên server bằng job Jenkins. Không có test tự động cho `flex-environment`.
- **Mục tiêu hiệu năng & Ràng buộc**: Một lần sync < 5 phút (NFR-001, `timeout` của job); script idempotent (NFR-002).

## Kiểm tra constitution

*GATE: Đánh giá trước Phase 0 và xác nhận lại sau Phase 1 design.*

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Khớp MVP-001..004; bảng Traceability map đủ US/FR/SEC/NFR. Mọi sửa đổi nằm trong `flex-environment` (Nguyên tắc I, V). |
| Test & Security Gate | Pass | Pass | Không có test harness; thay bằng kiểm tra tĩnh và quickstart chạy thật. Token chỉ trên host, không qua tham số dòng lệnh/log (SEC-002). |
| Compatibility & DB Placement (VI) | Không áp dụng | Không áp dụng | Không chạm PostgreSQL/Liquibase. KV OpenBao giữ nguyên tên secret/khoá. |
| Observability & Complexity Gate | Pass | Pass | Script không in value; không thêm abstraction mới; bỏ một service compose và một script thay vì thêm. |
| Specialist Skill Gate | Pass | Pass | Đã route `flex-devops-engineering` + `flex-repo-scope` và áp dụng: pin image, health/readiness, không lộ secret, rollout/rollback, không `down -v`. |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Nơi đặt phần setup một lần (KV, policy, token, file cấu hình) | Thêm bước setup vào `scripts/bao-init.sh` (cờ `--setup`, tự chạy ở lần init đầu), dùng `docker compose exec -T -e BAO_TOKEN openbao bao ...` | Script đã giữ root token ở lần init đầu và dùng đúng cách gọi này (truyền biến qua `-e`); bỏ được service compose, khối shell trong YAML (`$$`) và 4 mount `.secrets` | Giữ service `openbao-bootstrap` (trùng lặp, spec §1); đưa vào job Jenkins (Jenkins cần `casc_vault` trước khi chạy, và cần root token — không khả thi) |
| DEC-002 | Cách job gọi sync mà Jenkins không giữ token | Job SSH tới host bằng `flex-ops` qua `host-bootstrap.sh openbao-sync` → `sudo -n /usr/local/sbin/flex-openbao-sync` (không đối số) | Đúng pattern `flex-nginx-deploy`/`flex-host-ops`; credential `host-ops-*` đã có trong OpenBao nên không thêm credential mới | Mount file token vào Jenkins (Jenkins giữ token đọc mọi secret, lộ qua web Jenkins công khai); AppRole (vẫn cần `secret_id` lưu ở đâu đó) |
| DEC-003 | Launcher chạy bằng quyền nào | Chạy bằng root, cố định `bash <clone>/scripts/openbao-sync.sh`, không nhận đối số | Token file nằm trong `.secrets/` mode 700 của root (giữ nguyên như bootstrap tạo); precedent `flex-host-ops` cũng chạy script của clone bằng root. Rủi ro (chủ clone sửa được script) ghi ở spec §16 | `runuser` chủ clone như `flex-nginx-deploy` (chủ clone không đọc được token root 600; hạ quyền file token sẽ khác hành vi hiện tại của Jenkins/code-server) |
| DEC-004 | Quyền `flex-sync` | `flex/data/*`: create, read, patch; `flex/metadata/*`: read. Ghi đè policy theo tên; **không tạo lại token đang hợp lệ** vì token tra policy theo tên lúc dùng (token hết hạn hoặc bị thu hồi thì setup tạo lại); `read` trên `flex/metadata/*` thuộc phạm vi quyền đồng bộ | Sync cần đọc khoá hiện có để biết khoá thiếu và patch để thêm khoá (FR-007); token cũ nhận quyền mới ngay | Tạo lại token mỗi lần đổi policy (không cần, thêm bước thủ công) |
| DEC-005 | Cách sync thao tác OpenBao | `docker compose -f docker-compose.openbao.yml exec -T -e BAO_TOKEN openbao bao kv get/put/patch`, token đọc từ file rồi truyền tên biến qua `-e` | Không phụ thuộc `curl`/`bash`/`mktemp` trong image; token không nằm trong tham số dòng lệnh. `bao kv patch` (HTTP PATCH, cần capability `patch`) kế thừa từ `vault kv patch`; xác nhận bằng `bao kv patch -h` ở bước verify | Giữ `curl` + `bash` trong script cũ (chưa xác minh image có đủ lệnh) |
| DEC-006 | Gia hạn token | Cuối mỗi lần sync thành công, `bao token renew -self` cho từng token có file (`flex-sync`, Jenkins, code-server) — đọc token từ 3 file trên host | Thay thế đúng việc bootstrap đang làm; nếu bỏ, token Jenkins/code-server (chu kỳ 8760h) hết hạn sau 1 năm (FR-008) | Gia hạn riêng bằng cron (thêm cơ chế mới) |
| DEC-007 | Thứ tự chuyển đổi để không gián đoạn | Thêm thành phần mới và chạy thử trên server trước; chỉ xóa `openbao-bootstrap`/`jenkins/openbao-sync.sh` ở commit cuối | BR-003: Jenkins/code-server không được mất quyền đọc; giữ đường lui | Xóa bootstrap ngay trong cùng bước (mất đường lui) |

## Thiết kế tổng quan

- **Luồng xử lý chính**:
  - *Setup (quản trị viên, hiếm khi)*: `bash scripts/bao-init.sh` (init/unseal như cũ) → ở lần init đầu tự chạy setup bằng root token vừa sinh; về sau `bash scripts/bao-init.sh --setup` hỏi root token bằng `read -rs`. Setup: bật KV `flex` nếu thiếu → ghi 3 policy (`flex-sync`, `flex-jenkins`, `flex-code-server`) → tạo token và file cấu hình **chỉ khi file chưa có** (giữ mode/chủ sở hữu như bootstrap: `casc_vault` root 600; `code_server_vault/vault` chown 1000:1000, 600; `openbao_sync/token` root 600). Cần chạy bằng root để ghi/chown.
  - *Sync (job, thường xuyên)*: Jenkins `infra/openbao-sync` → Stage Checkout → Git Pull Host (`flex-git-pull`) → Sync (`flex-openbao-sync`) → script đọc `secrets.list`, kiểm tra OpenBao unsealed, với mỗi secret: `bao kv get` (chưa có → `bao kv put -cas=0` đủ khoá `CHANGE_ME`; có → tìm khoá thiếu → `bao kv patch` thêm `CHANGE_ME`) → gia hạn 3 token.
- **Component / Module tham gia & Boundary**: `bao-init.sh` giữ trách nhiệm khởi tạo + setup (cần root token, chạy tay); `openbao-sync.sh` giữ sync + renew (chỉ dùng token `flex-sync` trên host); launcher là ranh giới đặc quyền Jenkins → host; `docker-compose.openbao.yml` chỉ còn `openbao-init` + `openbao`.
- **Luồng lỗi & Idempotency / Concurrency**: OpenBao sealed → script thoát 1 kèm thông báo unseal. Thiếu file token → thoát 1 kèm hướng dẫn chạy setup. Tên secret/khoá sai ký tự → dừng trước khi ghi (giữ regex hiện có). Không in value; không ghi đè value (put dùng `-cas=0`, patch chỉ thêm khoá thiếu). `disableConcurrentBuilds()` của Jenkins chặn chạy song song; chạy lại nhiều lần cho cùng kết quả.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID (`MVP`/`US`/`FR`/`BR`/`SEC`/`NFR`) | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| US-001 / FR-001, FR-010, SEC-002 | P1 | Bỏ tham số `BAO_TOKEN`; job gọi `host-bootstrap.sh openbao-sync` qua SSH; token chỉ trên host | `flex-environment/jenkins/openbao-sync.Jenkinsfile`, `jenkins/host-bootstrap.sh`, `mounts/jenkins/jobs/infra.groovy` | Không áp dụng — không đổi contract công khai | Token `flex-sync` (file host) | Chạy job: không có ô nhập; log không có token |
| US-001 / FR-002, FR-003, FR-004 | P1 | Script sync tạo/patch khoá thiếu bằng `bao kv`, không ghi đè, không in value, idempotent | `flex-environment/scripts/openbao-sync.sh` | Không áp dụng | Secret/khoá trong KV `flex` | Chạy 2 lần: lần 2 báo "đủ khoá"; value cũ giữ nguyên (so sánh trước/sau bằng UI) |
| US-002 / FR-005, FR-006 | P1 | Setup trong `bao-init.sh`: KV, policy, token, file; chỉ tạo token khi file chưa có | `flex-environment/scripts/bao-init.sh` | Không áp dụng | Policy/token/file `.secrets/*` | Chạy `--setup` 2 lần: lần 2 không đổi token (so mode/mtime/nội dung hash) |
| US-002 / FR-007, SEC-001 | P1 | Policy `flex-sync` create+read+patch trên `flex/data/*`, read metadata; không thêm quyền khác | `flex-environment/scripts/bao-init.sh` | Không áp dụng | Policy `flex-sync` | `bao token capabilities` trên `flex/data/x`; ghi vào path ngoài `flex/` bị từ chối |
| US-003 / FR-008 | P2 | Cuối sync gia hạn 3 token bằng `bao token renew -self` | `flex-environment/scripts/openbao-sync.sh` | Không áp dụng | 3 file token | `bao token lookup` TTL tăng sau sync |
| MVP-004 / FR-009 | P1 | Xóa service `openbao-bootstrap`, `jenkins/openbao-sync.sh`; sửa comment/tài liệu | `docker-compose.openbao.yml`, `docker-compose.infra.yml`, `docker-compose.tools.yml`, `mounts/code-server/entrypoint.sh`, `mounts/openbao/secrets.list`, `.gitignore`, `AGENTS.md`, `SETUP_SERVER.md` | Không áp dụng | Không áp dụng | `grep openbao-bootstrap` không còn; `docker compose -f docker-compose.openbao.yml config --quiet` |
| SEC-003 | P1 | Launcher cố định, không đối số, sudoers đúng một dòng cho `flex-ops` | `flex-environment/setup/05-init-host-ops.sh` | Không áp dụng | Không áp dụng | `sudo bash setup/05-init-host-ops.sh --check`; `visudo -cf` hợp lệ |
| BR-003 / NFR-001, NFR-002 | P1 | Thứ tự chuyển đổi DEC-007; `timeout(5 phút)` giữ ở Jenkinsfile; script idempotent | Toàn bộ | Không áp dụng | Không áp dụng | Quickstart bước 1–6 |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Không áp dụng — không chạm PostgreSQL/Liquibase | — | — |
| API / Contract | Không áp dụng — không đổi API/event | — | — |
| Permission / Security | Policy `flex-sync` mở rộng sang read (đọc được mọi value); token chỉ trên host root 600; launcher không đối số | Rủi ro lộ token → lộ toàn bộ secret; script chạy root từ clone | `capabilities` kiểm tra phạm vi; `ls -l .secrets`; kiểm tra `git status` không có token |
| Logging / Audit | Log sync chỉ ghi tên secret/khoá và trạng thái, không value/token | Lộ value nếu in nhầm | Duyệt log một lần chạy thật; grep `CHANGE_ME`-ngoại-lệ không lộ value |
| UI / UX | Job không còn ô nhập token (đổi từ Build with Parameters thành Build) | Người dùng quen nhập token sẽ không thấy ô nữa | Chạy job sau khi seed lại |
| Job / Worker / Integration | Job thêm Stage Git Pull Host; Jenkins SSH tới host; `host-bootstrap.sh` thêm action | Timeout SSH; launcher chưa cài → job lỗi rõ thông báo | Chạy job, kiểm tra thông báo lỗi khi launcher thiếu |

## API/Contract Detail

**Có thay đổi contract không**: Không áp dụng — không thay đổi API/event/public contract.

| Contract | Loại | Thay đổi | Backward compatible | Consumer bị ảnh hưởng |
|----------|------|----------|---------------------|-----------------------|
| Không áp dụng | — | — | — | — |

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Quản trị viên (root token + unseal key) | Có | Có | Có | Có | Có | Chạy `bao-init.sh`/`--setup`; chỉ giữ root token tạm thời |
| Jenkins (qua `flex-ops`) | Không | Không | Không | Không | Có | Chỉ kích hoạt `flex-openbao-sync` (không đối số); không thấy token |
| Token `flex-sync` (host) | Có | Có | Có (patch) | Không | Không | Chỉ `flex/data/*`; không có `delete` |
| Token `flex-jenkins` / `flex-code-server` | Có | Không | Không | Không | Không | Giữ nguyên: chỉ đọc secret của mình |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Không áp dụng
- **Database đích & Repo chứa migration**: Không áp dụng — không chạm DB/schema (Constitution VI).
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: Không áp dụng. Secret hiện có trong KV `flex` giữ nguyên; token và file `.secrets/*` đang dùng được giữ lại (không tạo lại).
- **Rủi ro & Cách xác minh dữ liệu**: Đối chiếu danh sách khoá trong UI OpenBao trước/sau lần sync đầu; value đã điền không đổi.

## Chiến lược kiểm thử

- **Unit test**: Không áp dụng — `flex-environment` không có test harness cho script; thay bằng kiểm tra tĩnh.
- **Integration / Contract test**: Chạy thật trên server: sync với `secrets.list` hiện có (kết quả "đủ khoá"), thêm một khoá thử rồi xóa, kiểm tra tạo secret mới bằng tên thử.
- **Permission / Security test**: `bao token capabilities` cho token `flex-sync` (đúng phạm vi); xác nhận `flex-ops` chỉ chạy được launcher không đối số (`sudo -l`); xác nhận token không có trong log job, `ps`, `git status`.
- **E2E / Manual / Quickstart validation**: Xem mục Quickstart ngay dưới.
- **Regression test**: Jenkins khởi động lại vẫn đọc được secret (`grep -i "unresolved variable"` rỗng); code-server khởi động được; job `infra/nginx-deploy` và `infra/host-ops-sync` vẫn chạy.

### Quickstart (kiểm chứng trên server, quản trị viên thực hiện)

1. Kiểm tra tĩnh trên máy dev: `bash -n scripts/*.sh jenkins/*.sh setup/05-init-host-ops.sh`; shellcheck nếu có; `docker compose -f docker-compose.openbao.yml config --quiet`.
2. Trên server: `git pull`; `sudo bash setup/05-init-host-ops.sh --keep-key` (hoặc job `infra/host-ops-sync` với `APPLY=true`) để cài launcher `flex-openbao-sync` và sudoers, rồi `--check` để xác nhận. Nếu launcher `flex-host-ops` chưa cài thì chạy tay `sudo bash setup/05-init-host-ops.sh --keep-key` một lần.
3. `docker compose -f docker-compose.openbao.yml exec openbao bao kv patch -h` xác nhận lệnh có sẵn.
4. `sudo bash scripts/bao-init.sh --setup` (nhập root token ẩn): chạy 2 lần, lần 2 không tạo lại token; kiểm tra `ls -l .secrets/*`, `bao token capabilities` của `flex-sync`; sau đó revoke root token.
5. Chạy job Jenkins `infra/openbao-sync` (sau khi chạy lại `seed`): không có ô nhập; log báo "đủ khoá" hoặc danh sách khoá thêm; `bao token lookup` cho thấy TTL đã gia hạn.
6. Khởi động lại Jenkins và code-server, kiểm tra không có `unresolved variable`; rồi mới thực hiện bước xóa phần cũ.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT
- **Tài liệu hiện hữu đã cập nhật**: Không áp dụng
- **Cập nhật còn lại sau implementation**: Không có tài liệu nghiệp vụ. Tài liệu vận hành của repo `flex-environment` (`AGENTS.md` mục Commands và mục 2, `SETUP_SERVER.md` mục OpenBao các bước 6–9, comment trong `secrets.list`/compose) được sửa trong phạm vi implementation (task sinh ở `/speckit-tasks`).

## Cấu trúc project

### Artifacts của feature
`specs/000047-openbao-sync-no-token/`: `spec.md`, `plan.md`, `repos.md`, `tasks.md` *(sinh bởi `/speckit-tasks`)*, `checklists/requirements.md`. Chế độ `Compact` nên không có `research.md`, `data-model.md`, `contracts/`, `quickstart.md` rời.

### Source code (thay bằng path thật của repo trong phạm vi)

```text
flex-environment/
├── scripts/
│   ├── bao-init.sh                 # sửa: thêm bước setup (KV, policy, token, file cấu hình)
│   └── openbao-sync.sh             # mới (git add --chmod=+x): sync + gia hạn token, chạy trên host
├── jenkins/
│   ├── openbao-sync.Jenkinsfile    # sửa: bỏ BAO_TOKEN; Checkout → Git Pull Host → Sync (hostOps)
│   ├── openbao-sync.sh             # xóa (logic chuyển sang scripts/openbao-sync.sh dùng bao CLI)
│   └── host-bootstrap.sh           # sửa: thêm action openbao-sync gọi flex-openbao-sync
├── setup/05-init-host-ops.sh       # sửa: launcher flex-openbao-sync + dòng sudoers + kiểm tra --check
├── mounts/
│   ├── jenkins/jobs/infra.groovy   # sửa: mô tả job (không còn nhập token)
│   ├── code-server/entrypoint.sh   # sửa: comment/thông báo lỗi nhắc bao-init.sh thay bootstrap
│   └── openbao/secrets.list        # sửa: comment mô tả quy trình mới
├── docker-compose.openbao.yml      # sửa: xóa service openbao-bootstrap, giữ openbao-init + openbao
├── docker-compose.infra.yml        # sửa: comment tham chiếu bootstrap
├── docker-compose.tools.yml        # sửa: comment tham chiếu bootstrap
├── .gitignore                      # sửa: comment tham chiếu bootstrap
├── AGENTS.md                       # sửa: Commands + mục 2 (bỏ nhập token, bỏ openbao-bootstrap)
└── SETUP_SERVER.md                 # sửa: mục OpenBao các bước 6–9 theo quy trình mới
```

**Quyết định cấu trúc**: Đặt script vận hành cạnh script cùng loại (`scripts/bao-init.sh`), giữ thư mục `jenkins/` cho phần chạy trong container Jenkins (`host-bootstrap.sh`, Jenkinsfile) và `setup/` cho launcher — đúng pattern của `nginx-deploy`/`host-ops`.

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**: (1) Thêm `scripts/openbao-sync.sh`, launcher, action `host-bootstrap.sh`, Jenkinsfile mới, bước setup trong `bao-init.sh` mà **chưa xóa** bootstrap; (2) trên server cài launcher, chạy `--setup`, chạy job `seed` rồi job sync; (3) khởi động lại Jenkins/code-server kiểm tra; (4) commit cuối xóa `openbao-bootstrap`, `jenkins/openbao-sync.sh` và sửa tài liệu.
- **Rollback code/config**: Revert commit; job cũ nhập token vẫn còn trong lịch sử Git. Trước bước 4, bootstrap vẫn chạy được nên mọi thứ dùng được đường lui cũ.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: Không có migration. Policy `flex-sync` mở rộng có thể thu hẹp bằng cách chạy lại `--setup` với bản cũ; kích hoạt khi job sync lỗi quyền hoặc Jenkins/code-server không đọc được secret sau khởi động.

## Observability & Debug

- **Log / Metric / Trace cần có**: Mỗi secret một dòng trạng thái (đủ khoá / thêm khoá `<tên>` / tạo mới), kết quả gia hạn từng token (không in giá trị token), exit code khác 0 khi lỗi.
- **Dữ liệu KHÔNG ĐƯỢC log**: Token (root, `flex-sync`, Jenkins, code-server), unseal key, mọi value của secret, nội dung trả về của `bao kv get`.
- **Cách kiểm tra sau release**: Chạy job `infra/openbao-sync` (kết quả xanh); `docker compose -f docker-compose.infra.yml logs jenkins | grep -i "unresolved variable"` rỗng; `bao token lookup` TTL của 3 token; job `infra/host-bootstrap` (health) báo OpenBao OK.

## Theo dõi độ phức tạp

> Chỉ điền khi có ngoại lệ vi phạm Constitution cần biện minh; mặc định ghi `Không có vi phạm.`

Không có vi phạm.

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` (nếu chạm repo con) đã rõ, khớp MVP của `spec.md`.
- [x] Mọi câu hỏi kỹ thuật chặn thiết kế/task đã được chốt (trong `research.md` hoặc bảng quyết định ở trên).
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã map sang module/path, contract, data và kiểm thử.
- [x] Database đích và repo chứa migration đã đối chiếu `docs/architecture/system-map.md` (hoặc ghi `Không áp dụng`).
- [x] Chiến lược kiểm thử, rollout/rollback và observability (kèm danh mục cấm log secret) đã rõ.
- [x] Khối cấu trúc source code đã thay hoàn toàn bằng path thật (không còn cây thư mục mẫu).
- [x] Bảng Kiểm tra constitution không còn blocker chưa được phê duyệt.
