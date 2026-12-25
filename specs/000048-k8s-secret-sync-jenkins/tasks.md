---
description: "Danh sách task đồng bộ secret OpenBao vào k3s bằng Jenkins"
---

# Tasks: Đồng bộ secret từ OpenBao vào k3s bằng Jenkins

**Đầu vào**: Artifacts thiết kế từ `/specs/000048-k8s-secret-sync-jenkins/` (`spec.md`, `plan.md`, `repos.md`)  
**Chế độ Spec**: Compact  
**Test Gate**: Tài nguyên là script, manifest và cấu hình hạ tầng, không có logic ứng dụng để viết unit test. Mọi rủi ro trong `plan.md` được phủ bằng kiểm tra tĩnh, kiểm thử cục bộ có stub (không đụng cụm) hoặc task command validation trên server thật, kèm lý do không áp dụng automated test.

## Format: `- [ ] T### [P?] [US#?] Mô tả hành động cụ thể kèm file path hoặc command`

- **`T###`**: Mã tăng tuần tự.
- **`[P]`**: Chạy song song được (khác file, không phụ thuộc task chưa xong trong cùng phase; không liên quan priority `P1`/`P2`).
- **`[US#]`**: Bắt buộc cho phase User Story. `US1` = US-001 (đưa mật khẩu từ OpenBao vào cụm bằng một job), `US2` = US-002 (không bao giờ ghi giá trị sai hoặc thiếu), `US3` = US-003 (kiểm tra lệch mà không lộ giá trị).

**Phạm vi**: Sửa `flex-environment` và `flex-k8s` (mỗi repo một branch riêng hoặc `main`, xem T001). Không sửa `flex-database`, các repo service và workstation (chỉ có spec/plan). Không đụng Secret nào khác `postgres-secret`, không restart Pod, không chạy `postgres-bootstrap`.

**Quy tắc an toàn xuyên suốt**: Task ghi `(cần cho phép)` thay đổi hoặc chạm server thật: chỉ chạy khi người dùng cho phép và đã xác định đúng server mới, không bao giờ nhắm vào server cũ (đã ngừng dùng). Truy cập server qua alias SSH trong `~/.ssh/config` của WSL (không ghi địa chỉ vào repo). Không in, ghi log hay đặt mật khẩu, token, kubeconfig trong tham số lệnh; mình không đọc giá trị trong OpenBao. Không xóa volume `jenkins_data`, PVC `postgres-data` hay Secret khi chưa xác nhận. Tạo lại Jenkins (T020) và đẩy image lên Docker Hub cần xác nhận rõ của người vận hành.

---

## Phase 1: Setup (Shared Infrastructure)

**Mục đích**: Chốt branch cho repo con và xác minh bốn điểm chưa kiểm chứng của plan (phiên bản k3s, TLS và đường mạng, công cụ trong image, cú pháp JCasC).

- [x] T001 Hỏi người dùng sửa thẳng `main` hay tạo branch riêng cho `flex-environment` và `flex-k8s` trước khi sửa (`flex-k8s/AGENTS.md`, `flex-repo-scope`: branch của workstation không áp dụng cho repo con). Kiểm tra được: lựa chọn cho từng repo được ghi lại trong phiên làm việc trước khi chạy T005 và T008.
- [ ] T002 [OPS] (cần cho phép) Hỏi người dùng cách truy cập server mới (alias `flex-prod-*` qua WSL), rồi chạy lệnh chỉ đọc trên server: `k3s --version`, `kubectl get nodes`, `kubectl get namespace default`, và `openssl s_client -connect 127.0.0.1:6443 -servername kubernetes </dev/null | openssl x509 -noout -text | grep -A1 "Alternative Name"`. Ghi vào mục **Kết quả** ngay dưới task này: phiên bản k3s (để ghim `kubectl`, chênh tối đa một minor) và xem chứng chỉ có tên `kubernetes` không (cơ sở của `tls-server-name` ở DEC-003). Kiểm tra được: có số phiên bản và kết luận TLS; nếu không có tên `kubernetes` thì dừng và báo người dùng để chọn lại DEC-003, không sang T013.
- [ ] T003 [OPS] (cần cho phép) Xác minh image Jenkins hiện tại chưa có công cụ và nguồn tải hợp lệ: `docker run --rm --entrypoint sh luyenhaidangit/flex-jenkins:<JENKINS_VERSION>-lts-jdk21 -c 'command -v jq kubectl curl'` (kỳ vọng `curl` có, `jq` và `kubectl` không); `curl -fsI https://dl.k8s.io/release/<phiên-bản-ở-T002>/bin/linux/amd64/kubectl.sha256` thành công (phụ thuộc T002). Kiểm tra được: kết quả ghi vào mục **Kết quả**; nếu `jq` đã có thì bỏ phần cài `jq` ở T015.
- [ ] T004 [OPS] Xác minh cú pháp JCasC cho file credential trên bản `configuration-as-code:2056.v6a_e126e16620`: người vận hành mở `/manage/configuration-as-code/reference` trên Jenkins hiện tại và gửi lại đúng tên khóa (loại credential file, trường tên file, trường nội dung base64); ghi vào mục **Kết quả**. Kiểm tra được: có cú pháp chính xác để dùng ở T017; không đoán.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Mục đích**: Nguồn đọc (reader OpenBao), đường ghi (quyền tối thiểu trong cụm, kubeconfig) và Jenkins có đủ công cụ phải sẵn sàng trước khi bất kỳ user story nào chạy được. Dùng chung cho US1, US2 và US3.

- [x] T005 [P] Thêm vào `flex-environment/mounts/openbao/readers.list` một dòng `k8s-sync postgres` (reader chỉ đọc secret `postgres`, chủ sở hữu file để trống vì Jenkins chạy bằng root) (phụ thuộc T001). Kiểm tra được: `git diff` chỉ thêm đúng một dòng, đúng định dạng `<service> <secret>[,<secret>...] [uid:gid]` của file.
- [x] T006 [P] Thêm vào `flex-environment/mounts/openbao/secrets.list` một dòng `jenkins k3s_sync_kubeconfig` theo quy ước snake_case của file (phụ thuộc T001). Kiểm tra được: `git diff` chỉ thêm đúng một dòng, tên khóa không trùng khóa của secret `jenkins`, `dockerhub`, `github` theo quy tắc trong chính file đó, không có giá trị.
- [ ] T007 [OPS] (cần cho phép) Người dùng merge hoặc push `flex-environment` lên `main`, chạy job Jenkins `infra/openbao-sync` trên Jenkins hiện tại để tạo policy `flex-reader-k8s-sync`, token và file `.secrets/k8s_sync_vault/vault`, và thêm khóa `k3s_sync_kubeconfig` (giá trị `CHANGE_ME`) (phụ thuộc T001, T005, T006). Kiểm tra được: log job báo `reader k8s-sync: đã tạo policy, token và file cấu hình` và `thêm khóa k3s_sync_kubeconfig`; người vận hành xác nhận file reader có trên host (mình không đọc token).
- [x] T008 [P] Tạo `flex-k8s/manifests/jenkins-secret-sync/serviceaccount.yaml`: ServiceAccount `jenkins-secret-sync`, nhãn `app: jenkins-secret-sync`, comment tiếng Việt kiểu file `manifests/flex-api-gateway/` (phụ thuộc T001).
- [x] T009 [P] Tạo `flex-k8s/manifests/jenkins-secret-sync/role.yaml`: Role `jenkins-secret-sync` trong `default` với hai rule trên `secrets`: `get`, `patch`, `update` giới hạn `resourceNames: ["postgres-secret"]`, và `create` (không giới hạn được theo tên); không có rule nào trên `deployments`, `pods` hay tài nguyên khác (phụ thuộc T001). Kiểm tra được: file không chứa `deployments`, `pods`, `delete`, `list`, `watch` hay dấu `*`.
- [x] T010 [P] Tạo `flex-k8s/manifests/jenkins-secret-sync/rolebinding.yaml`: RoleBinding gắn ServiceAccount `jenkins-secret-sync` với Role `jenkins-secret-sync` trong `default` (phụ thuộc T001).
- [x] T011 [P] Tạo `flex-k8s/manifests/jenkins-secret-sync/secret.yaml`: Secret `jenkins-secret-sync-token` kiểu `kubernetes.io/service-account-token` với annotation `kubernetes.io/service-account.name: jenkins-secret-sync`, không có trường dữ liệu (controller tự điền) (phụ thuộc T001). Kiểm tra được: file không chứa `data:` hay `stringData:`.
- [ ] T012 Kiểm tra tĩnh quyền: từ `flex-k8s` chạy `kubectl apply --dry-run=client -R -f manifests/jenkins-secret-sync/` và `grep -rn "latest" manifests/jenkins-secret-sync/` (kỳ vọng không có) (phụ thuộc T008, T009, T010, T011). Nếu `dry-run=client` cần API server mà không với tới được thì ghi rõ giới hạn; không coi là đã triển khai.
- [ ] T013 [OPS] (cần cho phép) Áp quyền lên cụm: từ `flex-k8s` chạy `bash restart.sh jenkins-secret-sync` (hoặc bấm Sync trên Argo CD cho thư mục `manifests/jenkins-secret-sync/`), rồi `kubectl -n default describe secret jenkins-secret-sync-token` (phụ thuộc T002, T012). Kiểm tra được: ServiceAccount, Role, RoleBinding tồn tại; Secret token liệt kê khóa `ca.crt`, `token`, `namespace` với kích thước khác 0; không dùng `-o yaml` hay `jsonpath` in giá trị.
- [ ] T014 [OPS] (cần cho phép) Tạo kubeconfig của ServiceAccount và đưa vào OpenBao: người vận hành chạy trên server, không ghi ra log hay tệp lâu dài: dựng kubeconfig có `server: https://host.docker.internal:6443`, `tls-server-name: kubernetes`, `certificate-authority-data` từ khóa `ca.crt`, `token` từ khóa `token` của Secret `jenkins-secret-sync-token`, `namespace: default`; mã hóa base64 một dòng (`base64 -w0`); dán vào khóa `k3s_sync_kubeconfig` của secret `jenkins` ở UI OpenBao; xóa tệp tạm (phụ thuộc T007, T013). Kiểm tra được: người vận hành xác nhận khóa không còn `CHANGE_ME`; trên server `kubectl --kubeconfig <tệp-tạm> -n default auth can-i get secret/postgres-secret` trả `yes` (thay `host.docker.internal` bằng `127.0.0.1` chỉ khi chạy thử trên host); mình không đọc giá trị.
- [x] T015 [P] Sửa `flex-environment/mounts/jenkins/Dockerfile`: trong khối `USER root` thêm một lớp `RUN` cài `jq` (apt, dọn cache) và tải `kubectl` đúng phiên bản ghim ở T002, chọn kiến trúc bằng `dpkg --print-architecture`, kiểm `sha256` với file `.sha256` của release trước khi `install` vào `/usr/local/bin` (phụ thuộc T002, T003). Kiểm tra được: `git diff` chỉ thêm lớp này, phiên bản ghi cụ thể (không `latest`/`stable`), có bước kiểm sha256 và dòng `ARG` hay biến cho phiên bản. **Kết quả**: ghim `KUBECTL_VERSION=v1.37.3` (bản stable lấy từ `dl.k8s.io/release/stable.txt`, file `.sha256` cho amd64 và arm64 đều trả HTTP 200); **chưa xác minh** phiên bản k3s thật trên server nên T002 vẫn mở: nếu k3s lệch quá một minor so với `v1.37` thì đổi ARG trước T019.
- [x] T016 [P] Sửa `flex-environment/docker-compose.infra.yml`, service `jenkins`: thêm `extra_hosts: ["host.docker.internal:host-gateway"]` (như `docker-compose.nginx.yml`), thêm `k8s_sync_vault` vào `secrets` của service, và khai báo `k8s_sync_vault: file: ./.secrets/k8s_sync_vault/vault` ở khối `secrets:` cấp cao, kèm comment tiếng Việt (phụ thuộc T001). Kiểm tra được: `git diff` chỉ thêm ba đoạn này.
- [x] T017 [P] Sửa `flex-environment/mounts/jenkins/jenkins.yaml`, khối `credentials.system.domainCredentials`: thêm file credential `id: k3s-secret-sync-kubeconfig`, tên file `kubeconfig`, nội dung từ `${k3s_sync_kubeconfig}` (Secret `flex/jenkins`, khóa `k3s_sync_kubeconfig`), dùng đúng cú pháp xác minh ở T004, mô tả bằng tiếng Việt (phụ thuộc T004). Kiểm tra được: `git diff` chỉ thêm khối này; không có giá trị kubeconfig. **Kết quả**: dùng kiểu `file` (cùng plugin `plain-credentials` với kiểu `string` đã dùng ở file này) với `fileName` và `secretBytes`; cú pháp này **chưa xác minh** trên bản `configuration-as-code:2056` thật nên T004 vẫn mở và phải đạt trước T020, nếu sai Jenkins báo lỗi JCasC lúc khởi động. Khóa `k3s_sync_kubeconfig` còn `CHANGE_ME` cũng làm JCasC lỗi (không phải base64), nên T014 phải xong trước T020.
- [x] T018 Kiểm tra tĩnh compose: từ `flex-environment` chạy `docker compose --env-file .env --env-file .env.nginx -f docker-compose.infra.yml config --quiet` và `grep -n "k8s_sync_vault\|host-gateway" docker-compose.infra.yml` (phụ thuộc T016). Kiểm tra được: lệnh thoát 0; cả hai chuỗi có trong file. **Kết quả**: máy dev không có `.env.nginx` (chỉ có trên server) nên đã chạy `docker compose --env-file .env -f docker-compose.infra.yml config --quiet` (file infra không dùng biến nginx): thoát 0; `k8s_sync_vault` và `host-gateway` có trong file.
- [ ] T019 [OPS] (cần cho phép) Build thử image (chưa đẩy, chưa tạo lại container): từ `flex-environment` chạy `docker compose -f docker-compose.infra.yml build jenkins`, rồi `docker run --rm --entrypoint sh <image-mới> -c 'kubectl version --client && jq --version'` (phụ thuộc T015, T018). Kiểm tra được: build thành công, hai lệnh in phiên bản; nếu build lỗi thì Jenkins đang chạy không bị ảnh hưởng.
- [ ] T020 [OPS] (cần cho phép, cần xác nhận rõ) Tạo lại Jenkins: gắn thẻ image Jenkins đang chạy làm điểm quay lại (`docker tag`), sao lưu volume `jenkins_data` (tệp nén ngoài volume), người vận hành xác nhận rồi chạy `bash publish-jenkins.sh` từ `flex-environment` (build rồi đẩy Docker Hub rồi tạo lại container) (phụ thuộc T007, T014, T016, T017, T019). Kiểm tra được: container `jenkins` ở trạng thái healthy; `docker compose -f docker-compose.infra.yml exec jenkins ls /run/secrets` có `k8s_sync_vault`; ghi tên thẻ image cũ và đường dẫn bản sao lưu vào mục **Kết quả** làm cơ sở rollback.
- [ ] T021 [OPS] (cần cho phép) Kiểm tra hồi quy Jenkins sau khi tạo lại: đăng nhập được; ở `/manage/credentials` còn `github-ssh`, `dockerhub-creds`, `host-ops-ssh` và có thêm `k3s-secret-sync-kubeconfig`; chạy job `infra/openbao-sync` thành công; `docker compose -f docker-compose.infra.yml logs --tail 100 jenkins` không có lỗi JCasC (phụ thuộc T020). Kiểm tra được: cả bốn điều kiện đạt; nếu mất credential cũ thì rollback bằng bản sao lưu ở T020.

**Checkpoint**: Reader, quyền trong cụm, kubeconfig và Jenkins mới sẵn sàng — bắt đầu triển khai từng User Story.

---

## Phase 3: User Story 1 - Đưa mật khẩu từ OpenBao vào cụm bằng một job (Priority: P1) MVP

**Goal**: Một job Jenkins chạy tay đọc bốn mật khẩu từ OpenBao và tạo hoặc cập nhật Secret `postgres-secret` với bốn key, Pod `postgres` hết lỗi thiếu Secret.  
**Independent Test**: Với cụm chưa có Secret và OpenBao có đủ giá trị thật, chạy job `APPLY=true`; Secret có đủ bốn key và Pod `postgres` Ready; chạy lại lần hai không đổi; đổi một khóa ở OpenBao rồi chạy lại thì chỉ key đó đổi và không Pod nào restart.

### Implementation cho User Story 1

- [x] T022 [US1] Tạo `flex-environment/jenkins/k8s-secret-sync.sh` (bash, `set -euo pipefail`, `umask 077`, không bao giờ bật `set -x`): đọc `K8S_SYNC_VAULT_URL` và `K8S_SYNC_VAULT_TOKEN` từ `/run/secrets/k8s_sync_vault`; kiểm tra OpenBao đã unseal qua `/v1/sys/health`; đọc `flex/data/postgres` bằng `curl --max-time` với header token đưa qua stdin (`curl -K -`), phân tích JSON bằng `jq -r --arg`; ánh xạ hằng số `admin_password`→`POSTGRES_PASSWORD`, `hnx_db_password`→`HNX_DB_PASSWORD`, `aspnetidentity_db_password`→`AUTH_DB_PASSWORD`, `agentdb_password`→`AGENT_DB_PASSWORD` (một chiều OpenBao → cụm); giá trị chỉ nằm trong biến, không in (phụ thuộc T001). Kiểm tra được: `bash -n` đạt; không có dòng nào đưa giá trị hoặc token vào tham số lệnh hay `echo`.
- [x] T023 [US1] Sửa `flex-environment/jenkins/k8s-secret-sync.sh`: thêm hàm ghi Secret chỉ chạy khi `APPLY=true`: tạo Secret rỗng `postgres-secret` trong namespace `default` nếu chưa có (`kubectl -n default create secret generic`), dựng JSON `{"data":{KEY:"<base64>"}}` bằng `printf` rồi `kubectl -n default patch secret postgres-secret --type merge --patch-file /dev/stdin` (giữ key khác bốn key); so hash dữ liệu Secret trước và sau để báo đã tạo, đã cập nhật hoặc không đổi; script chỉ nhắm `postgres-secret` trong `default` và không có lệnh `rollout`, `delete`, `restart` hay `exec` (phụ thuộc T022). Kiểm tra được: `grep -nE "rollout|delete|restart|exec|--from-literal" flex-environment/jenkins/k8s-secret-sync.sh` không có kết quả. **Kết quả triển khai**: khi Secret chưa có, script tạo bằng `kubectl create -f -` kèm sẵn dữ liệu (một bước, không để Secret rỗng nếu bước ghi lỗi) thay vì tạo rỗng rồi patch; khi đã có thì chỉ vá các key lệch; sau khi ghi đọc lại để xác nhận từng key khớp.
- [x] T024 [US1] Chạy `git add --chmod=+x flex-environment/jenkins/k8s-secret-sync.sh` trong `flex-environment` theo `.claude/rules/shell.md` (phụ thuộc T022). Kiểm tra được: `git ls-files -s jenkins/k8s-secret-sync.sh` hiển thị mode `100755`.
- [x] T025 [P] [US1] Tạo `flex-environment/jenkins/k8s-secret-sync.Jenkinsfile`: `agent { label 'master' }`; `options` gồm `disableConcurrentBuilds()`, `timestamps()`, `ansiColor('xterm')`, `buildDiscarder(logRotator(numToKeepStr: '30'))`, `skipDefaultCheckout(true)`, `timeout(time: 5, unit: 'MINUTES')`; không có `triggers`; stage `Checkout` (`deleteDir()` rồi `checkout scm`); stage `Đồng bộ` chạy `bash jenkins/k8s-secret-sync.sh` trong `withCredentials([file(credentialsId: 'k3s-secret-sync-kubeconfig', variable: 'KUBECONFIG')])` với biến môi trường `APPLY` lấy từ `params.APPLY`; comment đầu file tiếng Việt kiểu `jenkins/openbao-sync.Jenkinsfile` (phụ thuộc T001). Kiểm tra được: file không chứa giá trị mật khẩu, không có `triggers`, không có tham số restart.
- [x] T026 [P] [US1] Sửa `flex-environment/mounts/jenkins/jobs/infra.groovy`: thêm `pipelineJob('infra/k8s-secret-sync')` với `description` tiếng Việt, `parameters { booleanParam('APPLY', false, ...) }`, `cpsScm` (cùng repo `git@github.com:luyenhaidangit/flex-environment.git`, credentials `github-ssh`, branch `main`) và `scriptPath('jenkins/k8s-secret-sync.Jenkinsfile')`, theo mẫu `infra/host-ops-sync` (phụ thuộc T001). Kiểm tra được: `git diff` chỉ thêm khối job này; tham số `APPLY` mặc định `false`.

### Tests / Validation cho User Story 1

Lý do dùng command validation thay automated test: tài nguyên là script và cấu hình hạ tầng; hành vi cần kiểm chứng (ghi Secret, Pod khởi động) chỉ có trên cụm thật.

- [ ] T027 [US1] [OPS] (cần cho phép) Đưa job lên Jenkins: push `flex-environment` lên `main`, chờ job `seed` (poll khoảng 5 phút) hoặc chạy tay job `seed` (phụ thuộc T020, T021, T024, T025, T026). Kiểm tra được: job `infra/k8s-secret-sync` xuất hiện với tham số `APPLY` mặc định tắt.
- [ ] T028 [US1] [OPS] (cần cho phép) Kiểm tra tạo mới (AC-001, AC-004, SC-001): chạy job với `APPLY` tắt (kỳ vọng báo cả bốn key chưa có Secret), rồi chạy với `APPLY` bật; `kubectl -n default describe secret postgres-secret` liệt kê đủ bốn key với kích thước khác 0; theo dõi `kubectl get pods -l app=postgres` tối đa vài phút (phụ thuộc T014, T023, T027, T030, T031, T035, T036). Kiểm tra được: job báo đã tạo; Pod `postgres` chuyển Ready mà không thao tác tay trên Pod; nếu không tự Ready thì ghi lại nguyên nhân, không restart tự động.
- [ ] T029 [US1] [OPS] (cần cho phép) Kiểm tra chạy lặp và cập nhật (AC-002, AC-003, SC-004): chạy lại `APPLY` bật lần hai (kỳ vọng báo không đổi); người vận hành đổi mật khẩu của một khóa chưa dùng (database còn trống, chưa chạy `postgres-bootstrap`; ghi lại số phiên bản KV v2 để khôi phục được) ở OpenBao rồi chạy lại `APPLY` bật; so hash từng key (`kubectl get secret postgres-secret -o jsonpath='{.data.<KEY>}' | sha256sum`, không in giá trị) trước và sau (phụ thuộc T028). Kiểm tra được: lần hai không đổi; chỉ đúng key tương ứng đổi, key khác và Pod `RESTARTS`/AGE không đổi.

**Definition of Done (US1)**: T022–T029 hoàn tất, Independent Test pass, không làm gãy Jenkins hay workload hiện có.

---

## Phase 4: User Story 2 - Không bao giờ ghi giá trị sai hoặc thiếu vào cụm (Priority: P1)

**Goal**: Job dừng, nêu đúng tên khóa và không thay đổi Secret khi giá trị còn chỗ giữ chỗ, rỗng, hoặc khi OpenBao hay cụm không dùng được; quyền của job ở mức tối thiểu.  
**Independent Test**: Chạy script với `curl` và `kubectl` giả trả giá trị giữ chỗ, rỗng, OpenBao sealed: script thoát mã khác 0, nêu đúng khóa, không có lệnh ghi nào được gọi; ServiceAccount và token reader không vượt quyền.

### Implementation cho User Story 2

- [x] T030 [US2] Sửa `flex-environment/jenkins/k8s-secret-sync.sh`: thêm hàm kiểm tra từng giá trị (rỗng, `null`, `CHANGE_ME`, `REPLACE_ME*`, chứa xuống dòng) chạy sau khi đọc OpenBao và trước mọi lệnh ghi; gom tên các khóa vi phạm, in `LỖI: thiếu hoặc còn giá trị giữ chỗ: <tên khóa>` và thoát mã khác 0; bọc phần chạy chính bằng điều kiện `BASH_SOURCE == $0` để T032 có thể nạp hàm mà không chạy script (phụ thuộc T022). Kiểm tra được: `bash -n` đạt; lệnh kiểm tra nằm trước hàm ghi của T023 trong luồng chạy.
- [x] T031 [US2] Sửa `flex-environment/jenkins/k8s-secret-sync.sh`: thêm xử lý lỗi cho các nhánh còn lại, mỗi nhánh dừng trước khi ghi và nêu nguyên nhân: OpenBao sealed hoặc không kết nối được (mã HTTP của `/v1/sys/health` khác 200), reader bị từ chối khi đọc `flex/postgres` (HTTP 403), `kubectl` không kết nối hoặc bị từ chối (kiểm tra bằng `kubectl -n default get secret postgres-secret` phân biệt `NotFound` với `Forbidden`/lỗi kết nối); mọi lệnh `curl` và `kubectl` có timeout (phụ thuộc T023, T030). Kiểm tra được: mỗi nhánh có thông báo riêng nêu rõ phía nào từ chối và không có lệnh ghi nào chạy trước khi qua nhánh đó.

### Tests / Validation cho User Story 2

- [ ] T032 [US2] Kiểm thử cục bộ có stub, không cần cụm: tạo thư mục tạm ngoài repo chứa `curl` và `kubectl` giả đặt đầu `PATH` (`kubectl` giả ghi mỗi lệnh gọi vào tệp nhật ký, `curl` giả trả JSON theo ca); chạy `bash flex-environment/jenkins/k8s-secret-sync.sh` với `APPLY=true` cho các ca: một khóa `CHANGE_ME`, một khóa `REPLACE_ME_1`, một khóa rỗng, một khóa có xuống dòng, thiếu một khóa, OpenBao sealed (HTTP 503), reader bị từ chối (HTTP 403) (phụ thuộc T030, T031). Kiểm tra được: mọi ca thoát mã khác 0, nêu đúng tên khóa hoặc nguyên nhân, nhật ký `kubectl` giả không có lệnh `create`, `patch` hay `apply` (AC-005, AC-006, SC-003); xóa thư mục tạm sau khi chạy. Không dùng test tự động trong repo vì script hạ tầng không có khung test.
- [ ] T033 [US2] [OPS] (cần cho phép) Kiểm tra quyền của ServiceAccount (SEC-002, FR-007, FR-005): trên server chạy `kubectl -n default auth can-i <hành động> --as=system:serviceaccount:default:jenkins-secret-sync` cho: `get secret/postgres-secret` (kỳ vọng `yes`), `patch secret/postgres-secret` (`yes`), `get secret/jenkins-secret-sync-token` (`no`), `delete secrets` (`no`), `list secrets` (`no`), `get pods` (`no`), `patch deployments` (`no`), `get secrets -n kube-system` (`no`), và `create secrets` (`yes`, quyền thừa còn lại đã ghi ở `plan.md`) (phụ thuộc T013). Kiểm tra được: kết quả khớp bảng; ghi vào mục **Kết quả**.
- [ ] T034 [US2] [OPS] (cần cho phép) Kiểm tra phạm vi token reader (SEC-001, SEC-002): từ container Jenkins chạy `curl` với header token từ `/run/secrets/k8s_sync_vault` đưa qua stdin, chỉ in mã HTTP (`-o /dev/null -w '%{http_code}'`): đọc `flex/data/postgres` (kỳ vọng `200`) và `flex/data/jenkins` (kỳ vọng `403`) (phụ thuộc T020). Kiểm tra được: hai mã đúng kỳ vọng; không in token hay nội dung phản hồi.

**Definition of Done (US2)**: T030–T034 hoàn tất, Independent Test pass, quyền khớp ma trận ở `plan.md`.

---

## Phase 5: User Story 3 - Kiểm tra Secret có khớp OpenBao không mà không lộ giá trị (Priority: P2)

**Goal**: Ở chế độ mặc định, job báo từng key chưa có, khớp hoặc lệch và kết luận rõ ràng, không thay đổi gì và không lộ giá trị.  
**Independent Test**: Chạy mặc định khi Secret chưa có, đang khớp và đang lệch; dữ liệu Secret trước và sau giống nhau; log không chứa mật khẩu.

### Implementation cho User Story 3

- [x] T035 [US3] Sửa `flex-environment/jenkins/k8s-secret-sync.sh`: thêm bước so sánh từng key của `postgres-secret` với giá trị OpenBao (so chuỗi base64 trong biến shell), in một dòng cho mỗi key dạng `<KEY>: chưa có Secret|khớp|lệch|thiếu key`; khi `APPLY` không bật thì dừng sau bước này và không gọi lệnh ghi nào (phụ thuộc T023, T030). Kiểm tra được: `grep -n` cho thấy hàm ghi của T023 chỉ được gọi trong nhánh `APPLY=true`; dòng in chỉ có tên key và trạng thái.
- [x] T036 [US3] Sửa `flex-environment/jenkins/k8s-secret-sync.sh`: thêm dòng kết luận cuối cho mọi kết cục (đã tạo, đã cập nhật, không đổi, lệch ở chế độ kiểm tra, lỗi kèm tên khóa) và một dòng nhắc cố định khi có ghi: khởi động lại Pod và chạy `postgres-bootstrap` là bước riêng của người vận hành (BR-003, BR-004) (phụ thuộc T035). Kiểm tra được: mỗi kết cục có đúng một dòng kết luận; dòng nhắc không nêu giá trị.

### Tests / Validation cho User Story 3

- [ ] T037 [US3] [OPS] (cần cho phép) Kiểm tra chế độ kiểm tra lệch (AC-007, SC-005, FR-003): chạy job `APPLY` tắt khi Secret đang khớp (kỳ vọng cả bốn key `khớp`); người vận hành đổi lại một khóa ở OpenBao (không áp dụng) rồi chạy `APPLY` tắt (kỳ vọng đúng key đó `lệch`); so hash dữ liệu Secret trước và sau mỗi lần chạy bằng `kubectl -n default get secret postgres-secret -o jsonpath='{.data}' | sha256sum` (phụ thuộc T029, T036). Kiểm tra được: trạng thái từng key đúng; hash không đổi; sau cùng chạy `APPLY` bật để đồng bộ lại.
- [ ] T038 [US3] [OPS] (cần cho phép) Kiểm tra không lộ giá trị trong log (AC-008, FR-006, SC-002): đọc console log của các build ở T028, T029, T037 bằng `docker compose -f docker-compose.infra.yml exec jenkins` rồi `grep -cE '[A-Za-z0-9+/=]{24,}'` và `grep -ciE 'token|kubeconfig|password='` (chỉ in số đếm); người vận hành tự tìm các mật khẩu thật và dạng base64 của chúng trong cùng log (mình không đọc giá trị) (phụ thuộc T029, T037). Kiểm tra được: không có chuỗi giống base64 dài hay mật khẩu trong log; nếu có thì sửa script và chạy lại.

**Definition of Done (US3)**: T035–T038 hoàn tất, Independent Test pass.

---

## Final Phase: Polish & Cross-Cutting Concerns

- [x] T039 Kiểm tra tĩnh script và cấu hình toàn feature: `bash -n flex-environment/jenkins/k8s-secret-sync.sh`, `shellcheck` nếu có cài, `grep -nE "set -x|echo .*\\$(VAL|TOKEN|PW)" flex-environment/jenkins/k8s-secret-sync.sh` (kỳ vọng không có), và rà `flex-environment/jenkins/k8s-secret-sync.Jenkinsfile` (không `triggers`, không tham số restart) (phụ thuộc T024, T025, T036). Kiểm tra được: không lệnh nào báo lỗi; nếu `shellcheck` chưa cài thì ghi rõ chưa chạy. **Kết quả**: `bash -n` đạt; không có `set -x`, `echo` giá trị, `rollout/delete/restart/exec/--from-literal` trong script; Jenkinsfile không có `triggers` hay tham số restart; `shellcheck` chưa cài trên máy dev nên **chưa chạy**.
- [x] T040 [P] Cập nhật `flex-k8s/README.md` mục `## PostgreSQL`: thay bước tạo Secret bằng job `infra/k8s-secret-sync` (kiểm tra lệch rồi bật ghi), giữ `set-secret.sh` làm phương án thủ công, thêm bảng ánh xạ khóa đã có, nêu rõ Secret đổi không tự restart Pod và không đổi mật khẩu trong database (phải khởi động lại Pod và chạy `scripts/postgres-bootstrap.sh` riêng), và thêm cách tạo kubeconfig của ServiceAccount `jenkins-secret-sync` (các bước ở T014) (phụ thuộc T036).
- [x] T041 [P] Cập nhật `flex-environment/SETUP_SERVER.md` mục OpenBao/Jenkins: job `infra/k8s-secret-sync`, reader `k8s-sync`, khóa `k3s_sync_kubeconfig`, `extra_hosts` và Docker secret mới của Jenkins, thứ tự rollout (reader và khóa kubeconfig trước khi tạo lại Jenkins) và cách quay lại (thẻ image cũ, bản sao `jenkins_data`) (phụ thuộc T020).
- [x] T042 Quét secret trong diff: từ `flex-environment` và `flex-k8s` chạy `git diff` rồi `grep -rEni "(password|token|kubeconfig)\s*[:=]\s*['\"]?[A-Za-z0-9+/=]{12,}" jenkins mounts manifests` (kỳ vọng chỉ thấy tên khóa, không thấy giá trị) (phụ thuộc T040, T041). Kiểm tra được: không có kết quả khớp giá trị thật (FR-006, SC-002).
- [ ] T043 [OPS] (cần cho phép) Kiểm tra hồi quy: `kubectl get pods -A` xác nhận nginx, flex-api-gateway, Argo CD vẫn `Running` và không restart do thay đổi; chạy lại job `infra/nginx-deploy` hoặc `infra/host-ops-sync` ở chế độ chỉ kiểm tra để xác nhận job cũ vẫn chạy (phụ thuộc T038). Kiểm tra được: không workload hay job nào lỗi do feature; nếu chưa chạy được thì ghi rõ chưa xác minh.
- [ ] T044 [OPS] Ghi nhận hiệu năng và rollback: lấy thời gian chạy của các build ở T028, T029, T037 từ lịch sử Jenkins (kỳ vọng dưới 5 phút, NFR-001) và xác nhận điểm quay lại đã ghi ở T020 (thẻ image cũ, bản sao `jenkins_data`) còn dùng được; ghi cả hai vào mục **Kết quả** (phụ thuộc T038). Kiểm tra được: có số liệu thời gian; nếu chưa đo được thì ghi rõ chưa xác minh, không suy diễn.

---

## Validation Commands

- **Build**: `docker compose -f docker-compose.infra.yml build jenkins` (từ `flex-environment`).
- **Tests**: `bash -n flex-environment/jenkins/k8s-secret-sync.sh`; `kubectl apply --dry-run=client -R -f flex-k8s/manifests/jenkins-secret-sync/`; `docker compose --env-file .env --env-file .env.nginx -f docker-compose.infra.yml config --quiet`; `node scripts/speckit-cli.js validate --feature specs/000048-k8s-secret-sync-jenkins --stage tasks` (từ root workstation).
- **Quickstart / Smoke check**: Các task T028, T029, T033, T034, T037, T038 (chạy job `APPLY` tắt rồi bật, `kubectl describe secret postgres-secret`, `kubectl get pods -l app=postgres`, `kubectl auth can-i`).

---

## Traceability Matrix

| Nguồn (`MVP` / `US` / `FR` / `AC` / `BR` / `SEC` / `NFR`) | Covered by Task IDs |
|---|---|
| MVP-001 | T022, T023, T025, T026 |
| MVP-002 | T025, T026, T035, T037 |
| MVP-003 | T030, T032 |
| MVP-004 | T009, T022, T023, T033 |
| MT-001 | T028 |
| MT-002 | T035, T037 |
| MT-003 | T038, T042 |
| US1 / AC-001 | T028 |
| US1 / AC-002 | T029 |
| US1 / AC-003 | T029 |
| US1 / AC-004 | T028 |
| US2 / AC-005 | T030, T032 |
| US2 / AC-006 | T031, T032 |
| US3 / AC-007 | T035, T037 |
| US3 / AC-008 | T038 |
| FR-001 | T025, T026, T027 |
| FR-002 | T022, T023, T028 |
| FR-003 | T025, T026, T035, T037 |
| FR-004 | T030, T032 |
| FR-005 | T009, T023, T029, T033 |
| FR-006 | T022, T023, T038, T042 |
| FR-007 | T009, T023, T033 |
| FR-008 | T023, T029 |
| FR-009 | T036, T037 |
| FR-010 | T022, T025 |
| BR-001 | T022, T023 |
| BR-002 | T030, T032 |
| BR-003 | T036, T040 |
| BR-004 | T023, T029, T036, T040 |
| SEC-001 | T033, T034 |
| SEC-002 | T005, T009, T033, T034 |
| NFR-001 | T025, T044 |
| SC-001 | T028 |
| SC-002 | T038, T042 |
| SC-003 | T032 |
| SC-004 | T029 |
| SC-005 | T037 |
| Rollout / Rollback (`plan.md`) | T020, T041, T044 |
| Observability (`plan.md`) | T036, T038 |

---

## Dependencies & Parallel Opportunities

- **Thứ tự Phase**: `Setup` (T001 → T002 → T003, T004 độc lập) → `Foundational` (T005, T006 → T007; T008–T011 → T012 → T013 → T014; T015–T017 → T018 → T019 → T020 → T021) → `US1` → `US2` → `US3` → `Polish`. US2 và US3 chỉ sửa thêm file script của US1 nên triển khai sau US1, không song song; các task chạy thật trên server (T028, T029, T037, T038) chỉ chạy sau khi toàn bộ task sửa script xong (T030, T031, T035, T036).
- **Cơ hội chạy song song (`[P]`)**: T005 và T006 (khác file); T008, T009, T010, T011 (bốn file manifest khác nhau); T015, T016, T017 (Dockerfile, compose, `jenkins.yaml`); T025 và T026 (Jenkinsfile và `infra.groovy`); T040 và T041 (hai repo khác nhau). Task `(cần cho phép)` chạy tuần tự vì cùng thao tác trên một server.
- **File dùng chung**: `flex-environment/jenkins/k8s-secret-sync.sh` được sửa tuần tự qua T022 → T023 → T030 → T031 → T035 → T036, không đánh `[P]`.

---

## Checklist chất lượng trước khi implement

- [x] Không còn placeholder (`[FeatureName]`, `[Entity]`, `TXXX`) hay story giả định ngoài `spec.md`.
- [x] Mọi task có ID tuần tự từ `T001`, có file path cụ thể (kèm tên class/method nếu sửa file cũ) hoặc command cụ thể.
- [x] Không có hai task `[P]` cùng phase sửa chung một file; các phụ thuộc đã ghi rõ `(phụ thuộc T###)`.
- [x] Mỗi User Story có `Independent Test`, `Definition of Done`, và test/validation task phủ rủi ro trong `plan.md`.
- [x] `Traceability Matrix` đã phủ đủ `MVP`/`US`/`FR`/`BR`/`SEC`/`NFR` (kể cả từng vế của FR đa điều kiện).
