# Kế hoạch triển khai: Job đồng bộ OpenBao chạy hoàn toàn trong Jenkins

**Branch**: `000062-jenkins-openbao-sync` | **Ngày**: 2027-01-01 | **Chế độ Spec**: Full | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `specs/000062-jenkins-openbao-sync/spec.md` và `repos.md`

## Tóm tắt

- **Yêu cầu chính từ spec**: Job làm toàn bộ việc đồng bộ trong Jenkins, giữ nguyên kết quả cho dịch vụ, gỡ đường chạy trên host.
- **Hướng tiếp cận kỹ thuật**: Một script trong `flex-jenkins` gọi OpenBao HTTP API, ghi file qua mount `.secrets`, patch Secret k3s bằng ServiceAccount sẵn có.
- **Kết quả research**: DEC-001..006 trong [research.md](./research.md).

## Phạm vi kỹ thuật

- **Trong phạm vi**: `flex-jenkins`, `flex-environment`, `flex-k8s` theo [repos.md](./repos.md).
- **Ngoài phạm vi kỹ thuật**: Các job SSH khác; `bao-init.sh`; policy OpenBao; JCasC; dọn các bản script cũ khác trong `flex-environment/jenkins/`.

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: Bash, Declarative Jenkinsfile, Job DSL, Docker Compose, Kubernetes YAML.
- **Service / Repo liên quan**: 3 repo `Edit`.
- **Convention skill áp dụng**: `flex-devops-engineering`, `flex-codebase-architect` cho cả ba repo.
- **Lưu trữ & Phụ thuộc chính**: OpenBao KV v2, k3s API, `curl`, `jq`, `kubectl` (đã có trong image Jenkins).
- **Kiểm thử & Đơn vị deploy**: Test bash với `curl`/`kubectl` giả; job Jenkins; container Jenkins; Argo CD app `flex`.
- **Mục tiêu hiệu năng & Ràng buộc**: NFR-001 (5 phút); server 3,8 GiB RAM, không thêm container.

## Kiểm tra constitution

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Bảng traceability phủ MVP, US, FR, BR, SEC, NFR |
| Test & Security Gate | Pass | Pass | Test script, quickstart 2; đánh đổi mount ghi ở DEC-002 |
| Compatibility & DB Placement (VI) | Pass | Pass | Không có DB; contract token giữ nguyên |
| Observability & Complexity Gate | Pass | Pass | Log theo từng mục; bớt launcher, sudoers, SSH |
| Specialist Skill Gate | Pass | Pass | Đã áp dụng `flex-repo-scope`, `flex-devops-engineering`, `flex-codebase-architect` |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Gọi OpenBao | HTTP API | Mẫu `k8s-secret-sync` | `docker exec`, CLI `bao` |
| DEC-002 | Giao token | Mount `.secrets` | Giữ đường dẫn consumer | Mount từng thư mục |
| DEC-003 | Khoá vòng | Bỏ secret `k8s_sync_vault` | Không thêm bước tay | File rỗng |
| DEC-004 | Quyền k3s | RoleBinding cho SA sẵn có, Secret khai báo trước | Không thêm credential, không cần `create` | SA riêng |
| DEC-005 | Nơi đặt logic | `flex-jenkins`, checkout danh sách | Một nơi chứa logic | Chạy script từ `flex-environment` |
| DEC-006 | Ghi file | File tạm rồi `mv` | Không để file hỏng | Ghi đè trực tiếp |

## Thiết kế tổng quan

- **Luồng xử lý chính**: checkout `flex-jenkins` và `env/` → kiểm đầu vào và `sys/health` → đồng bộ khoá → policy và token reader → patch Secret k3s → gia hạn token → exit theo cờ lỗi.
- **Component / Module tham gia & Boundary**: `flex-environment` sở hữu danh sách và mount; `flex-jenkins` sở hữu logic; `flex-k8s` sở hữu quyền trong cụm.
- **Luồng lỗi & Idempotency / Concurrency**: `disableConcurrentBuilds`; `cas=0` khi tạo; không cấp lại token hợp lệ; không patch Secret khi trùng. Khoá checkout trên host không còn cần vì job không đụng clone.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID (`MVP`/`US`/`FR`/`BR`/`SEC`/`NFR`) | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| MVP-001 | P1 | Script mới thực hiện đồng bộ, reader, gia hạn | flex-jenkins/pipelines/infra/openbao-sync.sh | OpenBao HTTP API | Danh sách khoá/reader | unit |
| MVP-002 | P1 | Ghi file qua mount; patch Secret k3s | openbao-sync.sh | contracts/token-delivery.md | Token reader, token k3s | quickstart 4-8 |
| MVP-003 | P2 | Gỡ action, launcher, sudoers, script | flex-environment/jenkins/, setup/ | Không áp dụng | Không áp dụng | host-transaction.test.sh |
| MVP-004 | P2 | DEC-003 | docker-compose.infra.yml | Không áp dụng | Token reader | quickstart 3 |
| US-001 / FR-001 | P1 | Bỏ `runOnHost`, chạy `sh` trong Jenkins | openbao-sync.Jenkinsfile | Không áp dụng | Không áp dụng | quickstart 4 |
| FR-002 | P1 | Checkout `flex-environment` main vào `env/` | openbao-sync.Jenkinsfile | Git | Danh sách | quickstart 6 |
| FR-003 | P1 | Cron `H H/12 * * *` ở cả hai nơi khai báo; GitHub Actions giữ nguyên | job-dsl/common.groovy, Jenkinsfile | Không áp dụng | Không áp dụng | kiểm trên Jenkins sau seed |
| FR-004 | P1 | `cas=0` khi tạo, merge-patch khoá thiếu | openbao-sync.sh | KV v2 | Khoá | unit |
| FR-005 | P1 | Ghi policy `flex-reader-<service>` | openbao-sync.sh | sys/policies/acl | Reader | unit |
| FR-006 | P1 | lookup-self trước khi cấp; lỗi kết nối thì giữ | openbao-sync.sh | auth/token | Token reader | unit |
| FR-007 | P1 | DEC-002, DEC-006, chown | openbao-sync.sh | token-delivery | Token reader | unit (mode), quickstart 8 |
| FR-008 | P1 | renew-self mọi token ở cuối, kể cả khi có lỗi | openbao-sync.sh | auth/token | Token vận hành | unit |
| FR-009 | P1 | Kiểm `sys/health` trước mọi thao tác ghi | openbao-sync.sh | sys/health | Không áp dụng | unit |
| FR-010 | P1 | Cờ `failed`, exit cuối | openbao-sync.sh | Không áp dụng | Không áp dụng | unit |
| US-002 / FR-011 | P2 | So sánh rồi `kubectl patch` qua stdin | openbao-sync.sh | Kubernetes API | Token k3s | unit, quickstart 5 |
| FR-012 | P2 | Kubeconfig không hợp lệ (rỗng/`CHANGE_ME`): cảnh báo; lỗi khi đã cấu hình: đỏ | openbao-sync.sh | Kubernetes API | Token k3s | unit |
| US-003 / FR-013 | P2 | Bỏ Docker secret `k8s_sync_vault` | docker-compose.infra.yml, k8s-secret-sync.sh | Không áp dụng | Token reader | quickstart 3, 7 |
| FR-014 | P2 | Giữ đường dẫn file, không cấp lại token hợp lệ | openbao-sync.sh | token-delivery | Token reader | quickstart 4 |
| FR-015 | P2 | Gỡ ở đợt cuối sau khi xác nhận | flex-environment | Không áp dụng | Không áp dụng | quickstart 9 |
| FR-016 | P2 | Cập nhật mô tả job, SETUP_SERVER.md, AGENTS/rules, comment | ba repo | Không áp dụng | Không áp dụng | review |
| BR-001 | P1 | Chỉ ghi `CHANGE_ME` | openbao-sync.sh | KV v2 | Khoá | unit |
| BR-002 | P1 | `bao-init.sh` không đổi, không đưa root token/unseal key vào Jenkins | Không đổi | Không áp dụng | Không áp dụng | review |
| BR-003 | P1 | Không có thao tác xoá/thu hồi | openbao-sync.sh | Không áp dụng | Không áp dụng | unit |
| SEC-001 | P1 | Dùng token `flex-sync`, không đổi policy | openbao-sync.sh | Không áp dụng | Token đồng bộ | review |
| SEC-002 | P1 | Token qua stdin (`curl -K -`), không `set -x`, không `jq --arg` với token | openbao-sync.sh | Không áp dụng | Token | unit quét log và argv |
| SEC-003 | P2 | DEC-004 | flex-k8s/manifests/openbao-reader/ | RBAC | Token k3s | quickstart 2 |
| NFR-001 | P1 | `timeout` 5 phút, `--max-time` mỗi request | openbao-sync.Jenkinsfile | Không áp dụng | Không áp dụng | quickstart 4 |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Không áp dụng | — | — |
| API / Contract | Không đổi contract giao token | Consumer giữ nguyên | quickstart 7, 8 |
| Permission / Security | Jenkins đọc ghi `.secrets`; SA thêm `get/patch` một Secret | Job sai chạm được secret khác trong `.secrets` | quickstart 2, review |
| Logging / Audit | Log build thay log qua SSH | Lộ token nếu bật trace | test quét log |
| UI / UX | Mô tả job | Không | xem trên Jenkins |
| Job / Worker / Integration | `k8s-secret-sync` đổi đường dẫn file; `jenkins/host-transaction.sh` bớt action | Sai thứ tự rollout làm job đỏ | quickstart 7, 9 |

## API/Contract Detail

**Có thay đổi contract không**: Không áp dụng — định dạng file và Secret giữ nguyên ([contracts/token-delivery.md](./contracts/token-delivery.md)).

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Token `flex-sync` (KV `flex`) | Có | Có | Có (patch) | Không | Không | Không đổi |
| SA `jenkins-secret-sync` trên `openbao-reader` | Có | Không | Có | Không | Không | Đúng một Secret |
| Người có quyền build | Có (log) | Không | Không | Không | Có | Quyền Jenkins hiện có |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Không áp dụng — không chạm DB/schema.
- **Database đích & Repo chứa migration**: Không áp dụng.
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: Không áp dụng; file token hiện có dùng tiếp.
- **Rủi ro & Cách xác minh dữ liệu**: `sha256sum` trước và sau chuyển đổi (quickstart 3, 4).

## Chiến lược kiểm thử

- **Unit test**: `flex-jenkins/tests/openbao-sync.test.sh` (thêm vào `validate.yml`).
- **Integration / Contract test**: [quickstart.md](./quickstart.md) trên server dev.
- **Permission / Security test**: quickstart 2; test không có token trong log và tham số lệnh.
- **E2E / Manual / Quickstart validation**: [quickstart.md](./quickstart.md).
- **Regression test**: `tests/host-runner.test.sh` (`flex-jenkins`), `jenkins/tests/host-transaction.test.sh` và `host-bootstrap.test.sh` (`flex-environment`), `tests/release.test.sh` (`flex-k8s`, thêm `openbao-reader` vào danh sách hạ tầng).

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT
- **Tài liệu cần cập nhật khi đóng feature**: Không áp dụng (tài liệu vận hành nằm trong task).

## Cấu trúc project

### Artifacts của feature
`specs/000062-jenkins-openbao-sync/`: `spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`.

### Source code

```text
flex-k8s/
├── manifests/openbao-reader/{secret,role,rolebinding}.yaml   # mới
├── tests/release.test.sh
└── README.md
flex-jenkins/
├── pipelines/infra/openbao-sync.sh                           # mới
├── pipelines/infra/openbao-sync.Jenkinsfile
├── pipelines/infra/k8s-secret-sync.{sh,Jenkinsfile}
├── job-dsl/common.groovy
├── shared/host-runner/run-on-host.sh                         # gỡ openbao-sync
├── tests/openbao-sync.test.sh                                # mới
├── .github/workflows/validate.yml
└── AGENTS.md
flex-environment/
├── docker-compose.infra.yml
├── jenkins/{host-transaction.sh,host-bootstrap.sh,tests/}
├── setup/init-host-ops.sh                                    # gỡ và xoá launcher flex-openbao-sync
├── scripts/openbao/{openbao-sync.sh,k3s-reader-secret.sh}    # xoá
├── doctor.sh, SETUP_SERVER.md, .claude/rules/openbao.md
└── mounts/{openbao/*.list,code-server,fluent-bit}            # comment và thông báo lỗi
```

**Quyết định cấu trúc**: Script đặt cạnh Jenkinsfile như `k8s-secret-sync`; không tạo thư viện dùng chung vì chưa có nơi dùng thứ ba.

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**: Bốn đợt, đợt sau chỉ bắt đầu khi đợt trước đã kiểm:
  1. `flex-k8s`: manifest, Sync app `flex` `[OPS]` (quickstart 1, 2).
  2. `flex-environment`: thêm mount, giữ secret cũ; pull và recreate Jenkins `[OPS]` (quickstart 3).
  3. `flex-jenkins`: script, Jenkinsfile, đường dẫn mới của `k8s-secret-sync`; push kích hoạt seed (quickstart 4–8).
  4. Gỡ đường cũ ở `flex-environment` và `run-on-host.sh`; bỏ secret `k8s_sync_vault`; chạy `infra/jenkins-host-access` và recreate Jenkins `[OPS]` (quickstart 9).
- **Rollback code/config**: Mục Rollback trong [quickstart.md](./quickstart.md).
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: Không có dữ liệu cần rollback; kích hoạt khi một dịch vụ không đọc được secret.

## Observability & Debug

- **Log / Metric / Trace cần có**: Kết quả từng secret, reader, Secret k3s, từng lần gia hạn; lỗi kèm mã HTTP.
- **Dữ liệu KHÔNG ĐƯỢC log**: Token, giá trị secret, kubeconfig.
- **Cách kiểm tra sau release**: Hai lần chạy theo lịch liên tiếp xanh.

## Theo dõi độ phức tạp

Không có vi phạm.

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` (nếu chạm repo con) đã rõ, khớp MVP của `spec.md`.
- [x] Mọi câu hỏi kỹ thuật chặn thiết kế/task đã được chốt (trong `research.md` hoặc bảng quyết định ở trên).
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã map sang module/path, contract, data và kiểm thử.
- [x] Database đích và repo chứa migration đã đối chiếu `core/architecture/system-map.md` (hoặc ghi `Không áp dụng`).
- [x] Chiến lược kiểm thử, rollout/rollback và observability (kèm danh mục cấm log secret) đã rõ.
- [x] Khối cấu trúc source code đã thay hoàn toàn bằng path thật (không còn khối mẫu).
- [x] Bảng Kiểm tra constitution không còn blocker chưa được phê duyệt.

<!-- spec-business-hash: 36000c79d8b9 -->
