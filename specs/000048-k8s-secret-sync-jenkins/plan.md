# Kế hoạch triển khai: Đồng bộ secret từ OpenBao vào k3s bằng Jenkins

**Branch**: `000048-k8s-secret-sync-jenkins` | **Ngày**: 2026-12-02 | **Chế độ Spec**: Compact | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `/specs/000048-k8s-secret-sync-jenkins/spec.md` và phạm vi repo tại `repos.md`

<!-- Chế độ Compact (1 repo, không đổi DB dùng chung, không breaking public contract): nhúng thẳng research, entity/data và quickstart gọn ngay trong file plan.md này, không cần sinh file rời research.md / data-model.md / quickstart.md trừ khi thực sự phức tạp. Chế độ Full: sinh đầy đủ các file Phase 0/1. Giữ nguyên các heading; phần không liên quan ghi "Không áp dụng — <lý do 1 dòng>". -->

## Tóm tắt

- **Yêu cầu chính từ spec**: Job Jenkins `infra` chạy tay đọc bốn mật khẩu từ OpenBao (`flex/postgres`) và tạo/cập nhật Secret `postgres-secret` trong k3s; mặc định chỉ kiểm tra lệch, chỉ ghi khi bật; từ chối giá trị giữ chỗ hoặc rỗng; không lộ giá trị; không tự restart Pod; quyền tối thiểu (US-001, US-002, US-003, FR-001..FR-010, SEC-002).
- **Hướng tiếp cận kỹ thuật**: Một Jenkinsfile gọi một script bash trong repo (`jenkins/k8s-secret-sync.sh`) chạy ngay trong container Jenkins. Script đọc OpenBao bằng token chỉ-đọc riêng (reader `k8s-sync`, mount vào Jenkins như Docker secret) qua `curl`, và ghi Secret bằng `kubectl` với kubeconfig của một ServiceAccount giới hạn một Secret (file credential Jenkins nạp từ OpenBao qua JCasC). `kubectl` và `jq` được cài vào image Jenkins. Không launcher host, không plugin Vault.
- **Kết quả research**: Ghi trực tiếp ở bảng quyết định bên dưới. Bốn điểm cần xác minh trên server thật trước khi ghi (phiên bản k3s để ghim `kubectl`, TLS và đường mạng từ container Jenkins tới `6443`, cú pháp JCasC cho file credential, `jq` chưa có trong image) được tách thành task kiểm tra ở bước `tasks`, không chặn thiết kế.

## Phạm vi kỹ thuật

- **Trong phạm vi**: `flex-environment` (image Jenkins, compose, JCasC, job `infra/k8s-secret-sync`, Jenkinsfile và script, hai danh sách OpenBao, `SETUP_SERVER.md`) và `flex-k8s` (manifest quyền tối thiểu `manifests/jenkins-secret-sync/`, `README.md`). Khớp `repos.md` và MVP-001..004.
- **Ngoài phạm vi kỹ thuật**: Secret khác `postgres`, đồng bộ tự động/liên tục (External Secrets Operator), tự restart Pod, chạy `postgres-bootstrap`, đổi mật khẩu trong database, xoay vòng mật khẩu, thay đổi `openbao-sync` hay `set-secret.sh` hiện có (giữ làm phương án thủ công).

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: Bash (script chạy trong Jenkins), Groovy (Jenkinsfile, Job DSL), Dockerfile/Compose, YAML Kubernetes thuần (không Helm/Kustomize theo `flex-k8s/AGENTS.md`).
- **Service / Repo liên quan**: `flex-environment` (Edit), `flex-k8s` (Edit); các repo khác Skip theo `repos.md`.
- **Convention skill áp dụng**: `flex-devops-engineering` cho cả hai repo (Dockerfile/Compose ghim version, quyền tối thiểu, không lộ secret, kiểm tĩnh khác với đã triển khai, rollback trước khi đổi); `flex-repo-scope` cho `repos.md`.
- **Lưu trữ & Phụ thuộc chính**: OpenBao KV `flex` (đọc `flex/postgres`; thêm khóa `k3s_sync_kubeconfig` vào `flex/jenkins`), k3s một node (Secret `postgres-secret` namespace `default`), Docker secret của Jenkins, Argo CD đồng bộ `manifests/` (đồng bộ thủ công).
- **Kiểm thử & Đơn vị deploy**: Kiểm tra tĩnh (`bash -n`, `shellcheck` nếu có, `docker compose config`, `kubectl apply --dry-run=client`), kiểm tra quyền bằng `kubectl auth can-i`, chạy job thật trên server mới; đơn vị deploy là image Jenkins + một job + một ServiceAccount.
- **Mục tiêu hiệu năng & Ràng buộc**: NFR-001: một lần chạy dưới 5 phút. Server 3,8 GiB RAM, không swap: không thêm thành phần thường trực; Jenkins giữ heap hiện tại.

## Kiểm tra constitution

*GATE: Đánh giá trước Phase 0 và xác nhận lại sau Phase 1 design.*

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Khớp MVP-001..004; mọi FR/SEC/NFR/BR P1 có mapping ở bảng Traceability |
| Test & Security Gate | Pass | Pass | Reader OpenBao chỉ đọc một secret; ServiceAccount một Secret; kiểm quyền bằng `kubectl auth can-i`; quét log tìm giá trị; không secret trong repo |
| Compatibility & DB Placement (VI) | Không áp dụng | Không áp dụng | Không tạo hay đổi database/schema; không đổi contract hiện có |
| Observability & Complexity Gate | Pass | Pass | Log theo khóa (khớp/lệch/chưa có) không giá trị; thiết kế tối giản: một script, một job, không plugin mới, không thành phần thường trực |
| Specialist Skill Gate | Pass | Pass | Đã route `flex-devops-engineering`, đọc và áp dụng trước khi quyết định |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Nơi chạy logic đồng bộ | Jenkinsfile gọi `jenkins/k8s-secret-sync.sh` ngay trong container Jenkins | Theo quyết định người vận hành (FR-010); script nằm trong repo nên có lịch sử và review | Launcher cài tay trên host (người vận hành loại); logic dài viết trong Groovy (giá trị đi qua bộ nhớ Groovy, khó kiểm soát log) |
| DEC-002 | Cách đọc OpenBao | Reader mới `k8s-sync` trong `readers.list` (policy chỉ đọc `flex/postgres`), token nằm ở `.secrets/k8s_sync_vault/vault`, compose mount vào Jenkins như Docker secret `k8s_sync_vault`; script gọi `curl` đưa header token qua stdin (`-K -`) và đọc JSON bằng `jq` | Tái dùng đúng cơ chế reader sẵn có (job `openbao-sync` tự tạo policy, token, gia hạn hằng ngày); token không nằm trong tham số lệnh; không bước dán tay | `hashicorp-vault-plugin` `withVault` (thêm cấu hình plugin và credential Vault, giá trị qua Groovy); token JCasC của Jenkins (chỉ phủ `jenkins`/`dockerhub`/`github`, mở rộng cần root token `bao-init.sh --setup`); token đồng bộ hay root (quyền quá rộng) |
| DEC-003 | Quyền và đường vào k3s | ServiceAccount `jenkins-secret-sync` (namespace `default`) + Role: `get`, `patch`, `update` trên `secrets` giới hạn `resourceNames: postgres-secret`, và `create` trên `secrets` (Kubernetes không giới hạn `create` theo tên). Kubeconfig của ServiceAccount (token dài hạn từ Secret kiểu `service-account-token`) lưu base64 ở OpenBao `jenkins/k3s_sync_kubeconfig`, JCasC khai báo file credential `k3s-secret-sync-kubeconfig`, pipeline nạp bằng `withCredentials` kiểu file. Server `https://host.docker.internal:6443` với `tls-server-name: kubernetes` | SEC-002; kubeconfig theo đúng mẫu credential từ OpenBao đã có; không cần sửa cấu hình hay khởi động lại k3s | Kubeconfig admin của k3s (quyền quá rộng); mount `/etc/rancher/k3s/k3s.yaml` từ host (quyền admin vào Jenkins); `ClusterRole` (vượt phạm vi); thêm `tls-san` rồi restart k3s (gián đoạn API không cần thiết) |
| DEC-004 | Công cụ trong Jenkins | Thêm `kubectl` (ghim phiên bản khớp k3s, kiểm sha256, chọn kiến trúc bằng `dpkg --print-architecture`) và `jq` vào `mounts/jenkins/Dockerfile`; build lại image và tạo lại container Jenkins | Một lần build, mọi job dùng chung; không phụ thuộc docker.sock | `docker run` image kubectl qua docker.sock (kubeconfig và đường dẫn là của host, token dễ lộ ở tham số) |
| DEC-005 | Chế độ chạy | Tham số boolean `APPLY` mặc định `false`; không có tham số restart; không trigger tự động; `disableConcurrentBuilds`, timeout 5 phút | FR-001, FR-003, FR-005, NFR-001; chạy một lần tại một thời điểm | Tham số `RESTART` (spec cấm tự restart); poll SCM hoặc cron (đổi giá trị ở UI OpenBao không có commit, và Secret đổi có thể ảnh hưởng Pod) |
| DEC-006 | Ánh xạ khóa OpenBao → key Secret | Hằng số trong script cho một secret (`admin_password`→`POSTGRES_PASSWORD`, `hnx_db_password`→`HNX_DB_PASSWORD`, `aspnetidentity_db_password`→`AUTH_DB_PASSWORD`, `agentdb_password`→`AGENT_DB_PASSWORD`) | v1 chỉ một secret; tách file ánh xạ là abstraction dùng một lần; khớp bảng ở `flex-k8s/README.md` | File ánh xạ riêng `k8s-secrets.list` (để dành cho khi thêm secret khác) |
| DEC-007 | Cách ghi và so sánh | Như `flex-k8s/set-secret.sh`: dựng JSON `{"data":{KEY: base64}}` bằng builtin `printf` rồi `kubectl patch --type merge --patch-file /dev/stdin` (tạo Secret rỗng nếu chưa có); so sánh bằng base64 trong biến shell, chỉ in trạng thái từng key; `set +x`, `umask 077`, dọn tệp tạm bằng `trap` | FR-007, FR-008, FR-006: merge giữ key ngoài bốn key; giá trị không vào tham số lệnh hay log | `kubectl create secret --from-literal` (giá trị lộ trong tham số); `kubectl apply` cả Secret (xóa mất key người khác thêm tay) |
| DEC-008 | Chặn giá trị sai | Trước mọi thao tác ghi: gom các khóa rỗng, `null`, `CHANGE_ME`, `REPLACE_ME*` hoặc có xuống dòng; nếu có thì in tên khóa và thoát mã khác 0 | FR-004, AC-005, BR-002 | Chỉ cảnh báo rồi vẫn ghi phần hợp lệ (ghi một phần, vi phạm FR-004) |

## Thiết kế tổng quan

- **Luồng xử lý chính**: (1) Người vận hành bấm job `infra/k8s-secret-sync`, tham số `APPLY` mặc định tắt. (2) Jenkinsfile checkout repo rồi chạy script trong `withCredentials` file `k3s-secret-sync-kubeconfig`. (3) Script đọc `/run/secrets/k8s_sync_vault`, kiểm tra OpenBao đã unseal, đọc `flex/postgres`. (4) Script kiểm tra giá trị (DEC-008); sai thì dừng. (5) Script so với Secret hiện có và in trạng thái từng key (chưa có, khớp, lệch). (6) Nếu `APPLY` bật: tạo Secret nếu chưa có rồi patch bốn key; in kết quả đã tạo, đã cập nhật hoặc không đổi. (7) Nhắc: restart Pod và chạy `postgres-bootstrap` là bước riêng của người vận hành.
- **Component / Module tham gia & Boundary**: `jenkins/k8s-secret-sync.Jenkinsfile` chỉ điều phối (checkout, credential, gọi script); `jenkins/k8s-secret-sync.sh` giữ toàn bộ logic đọc, kiểm tra, so sánh, ghi; `mounts/jenkins/jobs/infra.groovy` khai báo job; `manifests/jenkins-secret-sync/` giới hạn quyền; `readers.list` và `secrets.list` khai báo nguồn.
- **Luồng lỗi & Idempotency / Concurrency**: OpenBao sealed hay không đọc được, giá trị sai, hoặc kubeconfig bị từ chối thì dừng trước khi ghi và nêu nguyên nhân (không ghi một phần); `kubectl patch --type merge` và so sánh trước khi ghi nên chạy lại cùng giá trị không đổi gì; `disableConcurrentBuilds` tránh hai lần chạy cùng lúc.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID (`MVP`/`US`/`FR`/`BR`/`SEC`/`NFR`) | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| US-001 / FR-001 / FR-010 / MVP-001 | P1 | Job `infra` chạy tay, logic trong script chạy ở Jenkins | `flex-environment/mounts/jenkins/jobs/infra.groovy`, `jenkins/k8s-secret-sync.Jenkinsfile`, `jenkins/k8s-secret-sync.sh` | Contract nội bộ: tên job, tham số `APPLY` | Secret nguồn, Secret đích | Chạy job `APPLY=true` trên server; Pod `postgres` Ready |
| FR-002 / DEC-006 | P1 | Ánh xạ bốn khóa sang bốn key | `flex-environment/jenkins/k8s-secret-sync.sh` | Tên key theo `specs/000044.../contracts/connection-contract.md` | `postgres-secret` | So tên key bằng `kubectl describe secret` |
| FR-003 / US-003 / MVP-002 | P1 | `APPLY` mặc định `false`; chế độ kiểm tra không gọi lệnh ghi | `jenkins/k8s-secret-sync.Jenkinsfile`, `mounts/jenkins/jobs/infra.groovy` | Không áp dụng | Không áp dụng | Hash dữ liệu Secret trước/sau khi chạy kiểm tra giống nhau (SC-005) |
| FR-004 / BR-002 / US-002 / MVP-003 | P1 | Chặn giá trị rỗng, giữ chỗ, xuống dòng trước khi ghi | `jenkins/k8s-secret-sync.sh` | Không áp dụng | Secret nguồn | Để một khóa là `CHANGE_ME`, chạy: thất bại, nêu đúng tên, Secret không đổi (SC-003) |
| FR-005 / BR-004 / MVP-004 | P1 | Không có lệnh restart; Role không có quyền trên Deployment | `manifests/jenkins-secret-sync/role.yaml`, `jenkins/k8s-secret-sync.sh` | Không áp dụng | Không áp dụng | `kubectl auth can-i patch deployments --as=...` trả về `no`; Pod không restart sau khi ghi |
| FR-006 / SEC-001 / SC-002 | P1 | Token qua stdin, JSON qua stdin, `set +x`, không in giá trị; file credential Jenkins che trong log | `jenkins/k8s-secret-sync.sh`, `mounts/jenkins/jenkins.yaml` | Không áp dụng | Không áp dụng | Quét log build và repo tìm giá trị mật khẩu và chuỗi base64 của chúng |
| FR-007 / SEC-002 | P1 | ServiceAccount chỉ một Secret; reader OpenBao chỉ `flex/postgres` | `flex-k8s/manifests/jenkins-secret-sync/`, `flex-environment/mounts/openbao/readers.list` | Contract quyền: `get/patch/update` trên `postgres-secret`, `create` secrets | Không áp dụng | `kubectl auth can-i` các hành động ngoài phạm vi; đọc `flex/jenkins` bằng token reader bị từ chối |
| FR-008 / BR-001 | P1 | `patch --type merge` một chiều OpenBao → cụm; chỉ so sánh trước khi ghi | `jenkins/k8s-secret-sync.sh` | Không áp dụng | `postgres-secret` | Chạy lại lần hai: báo "không đổi" (SC-004); key thêm tay còn nguyên |
| FR-009 / US-003 | P1 | Log từng key và dòng kết luận | `jenkins/k8s-secret-sync.sh` | Không áp dụng | Không áp dụng | Đọc log các ca: tạo, cập nhật, không đổi, lệch, lỗi |
| BR-003 | P1 | Không động tới database; nhắc bước `postgres-bootstrap` trong log và README | `flex-k8s/README.md`, `jenkins/k8s-secret-sync.sh` | Không áp dụng | Không áp dụng | Rà README và log cuối job |
| NFR-001 | P2 | `timeout(time: 5, unit: 'MINUTES')`, `--request-timeout` cho `kubectl` và `curl` | `jenkins/k8s-secret-sync.Jenkinsfile`, `jenkins/k8s-secret-sync.sh` | Không áp dụng | Không áp dụng | Thời gian build thực tế dưới 5 phút |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Không áp dụng — không đổi schema hay dữ liệu database | Không có | Không áp dụng |
| API / Contract | Thêm job, ServiceAccount và reader mới; không đổi contract hiện có | Tên Secret và bốn key giữ đúng contract của spec 000044 | Đối chiếu `specs/000044-postgres-database-deployment/contracts/connection-contract.md` |
| Permission / Security | Jenkins nắm token chỉ-đọc OpenBao và kubeconfig quyền một Secret | Token hoặc kubeconfig lộ trong log; ServiceAccount có `create` trên mọi Secret của namespace `default` (không thể giới hạn theo tên) | Quét log; `kubectl auth can-i`; xác nhận `create` là quyền thừa còn lại và ghi vào rủi ro |
| Logging / Audit | Lịch sử build Jenkins ghi người chạy, thời điểm, tham số, kết quả | Lộ giá trị hoặc base64 trong log | Quét log sau mỗi ca kiểm thử |
| UI / UX | Không áp dụng — không có giao diện người dùng | Không có | Không áp dụng |
| Job / Worker / Integration | Thêm job `infra/k8s-secret-sync`; tạo lại container Jenkins để có `kubectl`, `jq` và Docker secret mới | Gián đoạn CI ngắn khi tạo lại; JCasC lỗi ở lần khởi động nếu khóa `k3s_sync_kubeconfig` chưa có giá trị hợp lệ; compose không khởi động Jenkins nếu file reader chưa có | Thứ tự rollout bên dưới; job `openbao-sync`, `nginx-deploy`, `host-ops-sync` vẫn chạy sau khi tạo lại |

## API/Contract Detail

**Có thay đổi contract không**: Không áp dụng — không thay đổi API/event/contract hiện có; chỉ thêm job và quyền nội bộ. Contract kết nối `postgres-secret` (tên Secret, bốn key) giữ nguyên theo spec 000044.

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Người vận hành (đăng nhập Jenkins) | Có | Có | Có | Không | Có | Chạy job; chỉ bật `APPLY` khi chủ động; không xóa Secret qua job |
| Job: reader OpenBao `k8s-sync` | Có | Không | Không | Không | Không | Chỉ đọc `flex/postgres`; đọc secret khác bị từ chối |
| Job: ServiceAccount `jenkins-secret-sync` | Có | Có | Có | Không | Không | `get/patch/update` đúng `postgres-secret`; `create` secrets trong `default`; không quyền trên Deployment/Pod |
| Người ẩn danh / service khác | Không | Không | Không | Không | Không | Jenkins chặn truy cập ẩn danh |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Không áp dụng — không chạm database hay schema.
- **Database đích & Repo chứa migration**: Không áp dụng.
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: Không áp dụng. Thực thể vận hành: Secret nguồn (`flex/postgres` bốn khóa), Secret đích (`postgres-secret` bốn key), file credential `k3s-secret-sync-kubeconfig`, token reader `k8s-sync`.
- **Rủi ro & Cách xác minh dữ liệu**: Chỉ có rủi ro ghi giá trị sai vào Secret; xác minh bằng chế độ kiểm tra (so khớp) trước khi bật ghi.

## Chiến lược kiểm thử

- **Unit test**: Không áp dụng — script hạ tầng, không có logic ứng dụng; kiểm bằng `bash -n` và `shellcheck` nếu có.
- **Integration / Contract test**: Chạy job thật trên server mới: `APPLY=false` khi chưa có Secret, rồi `APPLY=true`, rồi chạy lại; đổi một khóa ở OpenBao, chạy `APPLY=true`, chỉ key đó đổi và không Pod nào restart.
- **Permission / Security test**: `kubectl auth can-i` với ServiceAccount cho: `get secret/postgres-secret` (yes), `get secret/<khác>` (no), `delete secrets` (no), `get pods` (no), `patch deployments` (no); đọc `flex/jenkins` bằng token reader `k8s-sync` bị từ chối; để khóa là `CHANGE_ME` thì job thất bại và Secret không đổi; quét log build tìm mật khẩu và chuỗi base64 của chúng.
- **E2E / Manual / Quickstart validation**: Xác minh trước khi ghi, trên server mới (chỉ đọc): (1) `k3s --version` để chọn phiên bản `kubectl` ghim; (2) từ container Jenkins mới gọi `https://host.docker.internal:6443` với `tls-server-name: kubernetes` và kiểm tra bắt tay TLS thành công; (3) đọc lại cú pháp file credential của JCasC trên bản plugin `configuration-as-code` đang dùng; (4) xác nhận `jq` chưa có trong image. Sau triển khai: `kubectl describe secret postgres-secret` (chỉ tên key và kích thước, không `-o yaml`/`jsonpath` giá trị), `kubectl get pods -l app=postgres`, hash dữ liệu Secret trước và sau `APPLY=false`.
- **Regression test**: Jenkins khởi động bình thường và đăng nhập được; credential hiện có (`github-ssh`, `dockerhub-creds`, `host-ops-*`) còn nguyên; job `infra/openbao-sync`, `infra/nginx-deploy`, `infra/host-ops-sync` vẫn chạy; Pod nginx, gateway và Argo CD không bị ảnh hưởng.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT
- **Tài liệu hiện hữu đã cập nhật**: Không áp dụng
- **Cập nhật còn lại sau implementation**: Tài liệu kỹ thuật (không phải nghiệp vụ): `flex-k8s/README.md` mục `## PostgreSQL` (thay bước tạo Secret bằng job, giữ `set-secret.sh` làm phương án thủ công, thêm cách tạo kubeconfig cho ServiceAccount) và `flex-environment/SETUP_SERVER.md` mục OpenBao/Jenkins (job mới, reader `k8s-sync`, khóa `k3s_sync_kubeconfig`). Spec `000044` đã `Hoàn thành` là lịch sử, không sửa.

## Cấu trúc project

### Artifacts của feature
`specs/000048-k8s-secret-sync-jenkins/`: `spec.md`, `plan.md`, `repos.md`, `tasks.md` *(sinh bởi `/speckit-tasks`)*, `checklists/requirements.md`. Chế độ Compact nên không có `research.md`, `data-model.md`, `contracts/`, `quickstart.md`.

### Source code

```text
flex-environment/
├── mounts/jenkins/
│   ├── Dockerfile                     # thêm kubectl (ghim, kiểm sha256) và jq
│   ├── jenkins.yaml                   # thêm file credential k3s-secret-sync-kubeconfig (từ khóa k3s_sync_kubeconfig)
│   └── jobs/infra.groovy              # thêm pipelineJob infra/k8s-secret-sync (tham số APPLY)
├── jenkins/
│   ├── k8s-secret-sync.Jenkinsfile    # checkout, withCredentials file, gọi script
│   └── k8s-secret-sync.sh             # đọc OpenBao, kiểm tra, so sánh, ghi Secret (git add --chmod=+x)
├── mounts/openbao/
│   ├── readers.list                   # thêm dòng: k8s-sync postgres
│   └── secrets.list                   # thêm dòng: jenkins k3s_sync_kubeconfig
├── docker-compose.infra.yml           # thêm extra_hosts host-gateway và Docker secret k8s_sync_vault cho Jenkins
└── SETUP_SERVER.md                    # ghi chú job, reader, khóa mới và thứ tự rollout
flex-k8s/
├── manifests/jenkins-secret-sync/
│   ├── serviceaccount.yaml
│   ├── role.yaml
│   ├── rolebinding.yaml
│   └── secret.yaml                    # Secret kiểu service-account-token (không chứa giá trị trong Git)
└── README.md                          # cập nhật mục PostgreSQL
```

**Quyết định cấu trúc**: Job hạ tầng chung nằm ở `infra.groovy` và Jenkinsfile ở `jenkins/` theo `flex-environment/.claude/rules/jenkins.md` (tên job đặt theo hành động). Manifest quyền theo quy ước `flex-k8s` (một thư mục `manifests/<app>/`, mỗi kind một file, không có Deployment cùng tên nên `restart.sh jenkins-secret-sync` chỉ apply, không restart gì); Argo CD đồng bộ thư mục này khi bấm Sync. Script `.sh` mới phải `git add --chmod=+x`.

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**: Thứ tự bắt buộc, vì compose không khởi động Jenkins khi thiếu file reader và JCasC lỗi khi khóa kubeconfig chưa hợp lệ: (1) thêm dòng `readers.list` và `secrets.list`, push `main`, chạy `infra/openbao-sync` trên Jenkins hiện tại để tạo policy, token, file reader và khóa `k3s_sync_kubeconfig` (giá trị `CHANGE_ME`); (2) thêm manifest quyền ở `flex-k8s`, push, Sync Argo CD (hoặc `restart.sh jenkins-secret-sync`); (3) tạo kubeconfig từ token ServiceAccount, mã hóa base64 và người vận hành dán vào khóa `k3s_sync_kubeconfig` ở UI OpenBao (một lần, không đọc lại giá trị); (4) cập nhật Dockerfile, compose, `jenkins.yaml`, `infra.groovy`; sao lưu volume `jenkins_data` và gắn thẻ image Jenkins hiện tại làm điểm quay lại; xin xác nhận của người vận hành trước khi chạy `publish-jenkins.sh` (đẩy image lên Docker Hub và tạo lại container, theo ranh giới trong `flex-environment/AGENTS.md`); (5) chạy job `APPLY=false`, rồi `APPLY=true`, rồi kiểm tra Pod `postgres`. Không có feature flag.
- **Rollback code/config**: Gỡ khai báo job khỏi `infra.groovy` và revert commit `flex-environment`; khởi động lại Jenkins bằng image đã gắn thẻ trước khi build; xóa thư mục `manifests/jenkins-secret-sync/` rồi Sync Argo CD. Secret `postgres-secret` không bị đụng khi rollback.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: Không có migration. Kích hoạt rollback khi Jenkins không khởi động hoặc mất credential cũ sau khi tạo lại; khi cần quay lại thì khôi phục từ bản sao `jenkins_data`. Không xóa volume hay PVC khi chưa xác nhận.

## Observability & Debug

- **Log / Metric / Trace cần có**: Console log của job: một dòng cho mỗi key (`POSTGRES_PASSWORD`, `HNX_DB_PASSWORD`, `AUTH_DB_PASSWORD`, `AGENT_DB_PASSWORD`) với trạng thái chưa có, khớp, lệch hoặc đã ghi; dòng kết luận (đã tạo, đã cập nhật, không đổi, lỗi); tên khóa còn thiếu khi bị chặn. Trường tham số `APPLY` và người chạy do Jenkins tự ghi.
- **Dữ liệu KHÔNG ĐƯỢC log**: Mật khẩu, chuỗi base64 của mật khẩu, token reader OpenBao, kubeconfig và token ServiceAccount, nội dung JSON gửi tới `kubectl`.
- **Cách kiểm tra sau release**: Đọc console log build; `kubectl describe secret postgres-secret` (tên key, kích thước); `kubectl get pods -l app=postgres`; `kubectl auth can-i` cho ServiceAccount; quét log tìm giá trị.

## Theo dõi độ phức tạp

> Chỉ điền khi có ngoại lệ vi phạm Constitution cần biện minh; mặc định ghi `Không có vi phạm.`

Không có vi phạm. Lưu ý độ phức tạp thêm vào: năm thay đổi hạ tầng (kubectl/jq trong image, Docker secret, file credential, ServiceAccount, reader mới) so với một launcher; phương án đơn giản hơn (launcher host) đã bị người vận hành loại vì muốn giữ logic trong Jenkins và repo.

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
