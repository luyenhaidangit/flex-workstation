# Kế hoạch triển khai: Chuẩn hóa luồng CI/CD database

**Branch**: `000055-standardize-database-cicd` | **Ngày**: 2026-12-25 | **Chế độ Spec**: Full | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `/specs/000055-standardize-database-cicd/spec.md` và phạm vi repo tại `repos.md`

## Tóm tắt

- **Yêu cầu chính từ spec**: Khôi phục deploy dev, đúng đích theo môi trường, chặn lỗi trước merge, một chuẩn quy ước (P1); phê duyệt, sao lưu, thứ tự môi trường (P2); CI nhanh hơn (P3).
- **Hướng tiếp cận kỹ thuật**: Giữ kiến trúc hiện có (Docker image bất biến, Liquibase, Private Git State) và sửa tại chỗ. Kiểm tra PR chuyển sang GitHub Actions không secret.
- **Kết quả research**: 11 quyết định trong [research.md](./research.md). Mốc dev cũ khớp lịch sử thật nên khôi phục bằng `RECONCILE`, không cần script chuyển đổi.

## Phạm vi kỹ thuật

- **Trong phạm vi**: `flex-database`, `flex-jenkins`, `flex-environment`, `flex-database-state` và tài liệu workstation, theo [repos.md](./repos.md).
- **Ngoài phạm vi kỹ thuật**: Migration nghiệp vụ mới, agent Jenkins riêng (`TD-001`), Kubernetes Job, nhiều database, dựng uat/prod, plugin phân quyền Jenkins, sao lưu ngoài máy.

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: Bash, Node.js 20+, Jenkins Declarative Pipeline và Job DSL, GitHub Actions, Liquibase 5.0.2, PostgreSQL 16.16.
- **Service / Repo liên quan**: Theo `repos.md`.
- **Convention skill áp dụng**: `flex-jenkins`, `flex-environment` → `flex-devops-engineering`; `flex-database` → `flex-database-engineering`; script và validator → `flex-codebase-architect`; tài liệu `AGENTS.md` → `flex-context-engineering` khi implement.
- **Lưu trữ & Phụ thuộc chính**: `flex_core` trên PostgreSQL trong k3s, OpenBao, Docker Hub, repo state. Không thêm package.
- **Kiểm thử & Đơn vị deploy**: `node --test`, test Bash với lệnh giả, PostgreSQL tạm; đơn vị phát hành là Docker image theo digest.
- **Mục tiêu hiệu năng & Ràng buộc**: Quy ước tối đa 1 phút, CI tối đa 5 phút; server 2 CPU, 3,8 GiB RAM, khoảng 9,8 GB đĩa trống.

## Kiểm tra constitution

*GATE: Đánh giá trước Phase 0 và xác nhận lại sau Phase 1 design.*

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Mọi FR, BR, SEC, NFR có dòng ở bảng traceability |
| Test & Security Gate | Pass | Pass | Test từ chối cho từng điều kiện; PR không có secret; rủi ro quyền Jenkins ghi ở R9 |
| Compatibility & DB Placement (VI) | Pass | Pass | Không có migration mới; `flex_core` thuộc `flex-database` theo `flex-database/docs/database-catalog.md` và database thật; `system-map.md` chưa ghi `flex_core` nên được cập nhật trong feature này |
| Observability & Complexity Gate | Pass | Pass | Bằng chứng JSON mỗi lần chạy; không thêm package hay dịch vụ |
| Specialist Skill Gate | Pass | Pass | Đã áp dụng ba skill nêu trên và `flex-repo-scope` |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001 | Đích theo môi trường (R1, R2) | `FLEX_DB_<ENV>_*`, khóa mật khẩu riêng, so thêm định danh cụm | Dev đã có biến; bắt được bí danh trùng | Một `FLEX_DB_HOST` chung |
| DEC-002 | Mốc cho PR (R4) | Tag bất biến `deployed/flex_core/<env>/<commit12>` | PR không cần secret | Deploy Key trong PR; so `origin/main` |
| DEC-003 | Nơi kiểm tra PR (R5) | GitHub Actions | Cô lập, kết quả hiện trên PR | Agent Jenkins cùng máy |
| DEC-004 | Script chạy lại và lệch định nghĩa (R7) | Giữ `IF NOT EXISTS`, so schema sau khi áp dụng | Đúng quy định của repo, vẫn bắt được lệch | `liquibase diff` |
| DEC-005 | Sao lưu (R8) | Client cùng phiên bản, khôi phục thử vào container tạm | Tránh lệch phiên bản 17/16 | `pg_dump` có sẵn trong Jenkins |
| DEC-006 | Thứ tự môi trường (R9) | Ghi `verified/<digest>.json` | Biết chính xác gói nào đã qua | Chỉ đọc `last-success.json` |

## Thiết kế tổng quan

- **Luồng xử lý chính**:
  1. PR: quy ước, bất biến, thao tác mất dữ liệu → kiểm thử PostgreSQL.
  2. Merge vào `main`: Jenkins CI kiểm lại với mọi mốc, xuất schema chuẩn, đóng gói image.
  3. Deploy: kiểm đích → `PREVIEW` → kiểm thứ tự → phê duyệt → sao lưu → `pending.json` → áp dụng.
  4. Xác minh lịch sử, `verification.sql` và schema → ghi mốc → đẩy tag.
- **Component / Module tham gia & Boundary**: `flex-database` giữ quy ước, validator và kiểm thử; `flex-jenkins` giữ điều phối và an toàn triển khai; `flex-database-state` chỉ chứa dữ liệu.
- **Luồng lỗi & Idempotency / Concurrency**: Giữ `flock`, `disableConcurrentBuilds` và `pending.json`. Ghi mốc hoặc đẩy tag lỗi thì job báo lỗi; chạy lại `RECONCILE` sẽ bổ sung phần thiếu mà không chạy lại thay đổi. CI thoát sớm phải in `CI_BUILD` có thể dùng để deploy.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID (`MVP`/`US`/`FR`/`BR`/`SEC`/`NFR`) | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| US-001 / FR-001, FR-002 / MVP-001, MVP-002 | P1 | DEC-001 | `flex-jenkins/pipelines/database/deploy.sh`, `flex-environment/docker-compose.infra.yml` | [pipeline](./contracts/pipeline-interface.md) | Môi trường | `tests/database-deploy.test.sh`, quickstart 4 |
| US-001 / FR-003 | P1 | R1, R2: từ chối thiếu hoặc trùng đích | `deploy.sh` | pipeline | `systemIdentifier` | test từ chối, quickstart 5 |
| US-001 / FR-004 | P1 | R3: `RECONCILE` | Vận hành, `docs/database-deployment.md` | `MODE` | `last-success.json` | quickstart 3 |
| US-001 / FR-005 | P1 | In môi trường, đích, phiên bản, changeset chờ chạy | `deploy.sh`, `ci.sh` | `release.json` | `releaseVersion` | test đầu ra preview |
| US-002 / FR-006 / MVP-005 / SEC-003 | P1 | DEC-003 | `flex-database/.github/workflows/database-pr.yml` | pipeline | Không áp dụng | quickstart 2 |
| US-002 / FR-007, FR-009 / BR-001 | P1 | DEC-002 | `flex-database/scripts/validate-structure.js`, `flex-jenkins/pipelines/database/ci.sh`, `deploy.sh` | Tag | Tag phát hành | unit test, quickstart 2 |
| US-002 / FR-008 / BR-007 | P1 | R6; tách bước tương thích do review | `flex-database/scripts/lint-migration.js` | [quy ước](./contracts/naming-and-structure.md) | Thay đổi database | unit test |
| US-003 / FR-010 / MVP-004 / BR-006 | P1 | R11, DEC-004 | `flex-database/docs/conventions.md` và các tài liệu trỏ về | quy ước | Không áp dụng | rà soát SC-004 |
| US-003 / FR-011, FR-012, FR-013 / BR-005 | P1 | R6 | `lint-migration.js`, `validate-structure.js`, `scaffold.js` | quy ước | Phiên bản | `tests/*.test.js` |
| US-004 / FR-014 / MVP-003 / SEC-001 | P2 | R9: `input` cho uat/prod | `flex-jenkins/pipelines/database/deploy.Jenkinsfile` | pipeline | `approvedBy` | test từ chối, chạy thử |
| US-004 / FR-015 / SEC-004 | P2 | DEC-005 | `flex-jenkins/pipelines/database/backup.sh` | `BACKUP` | Bản sao lưu | test lỗi, quickstart 4 |
| US-004 / FR-016 | P2 | DEC-006 | `deploy.sh` | pipeline | `verified/` | test thứ tự |
| US-004 / FR-017 | P2 | Mỗi lỗi có `Bước tiếp theo:` | `deploy.sh` | pipeline | `pending.json` | test thông báo |
| US-005 / FR-018 / MVP-006 / NFR-001, NFR-002, NFR-003 | P3 | R10 | `flex-database/scripts/postgres-workspace.js`, `ci.sh` | Không áp dụng | Không áp dụng | quickstart 6 |
| US-005 / FR-019 | P3 | Thu hẹp `paths`, giữ tái sử dụng theo `artifactHash` | Workflow `database-ci.yml` của `flex-database` và `flex-jenkins` | Không áp dụng | Gói phát hành | merge chỉ có tài liệu |
| BR-002, BR-003, BR-004 / SEC-002 | P1 | Giữ hành vi hiện có: một chuỗi, ngữ cảnh `@dev`/`@test`, CI không gọi CD, bí mật từ OpenBao | `deploy.sh`, `validate.yml` | Không áp dụng | Không áp dụng | regression, quét bằng chứng |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Không thêm changeset; `RECONCILE` chỉ đọc `flex_core` | Schema dev đã lệch thì `RECONCILE` dừng | So `historyBefore`, đếm changeset |
| API / Contract | Đổi biến uat, thêm `BACKUP`, gỡ job PR | TEST/STAGING đang rỗng nên không ai dùng; job PR 0 build | Chạy Seed Job, xem job bị disable |
| Permission / Security | Workflow PR không secret; thêm khóa riêng uat/prod | Tài khoản Jenkins nào cũng có toàn quyền | Kiểm `permissions`; xử lý trước khi có prod |
| Logging / Audit | Thêm người yêu cầu, phê duyệt, bản sao lưu | Lộ secret trong bằng chứng | Quét artifact |
| UI / UX | Thêm tham số và bước phê duyệt | Không đáng kể | Xem màn hình job |
| Job / Worker / Integration | Đẩy tag cần quyền ghi `flex-database` | `github-ssh` chưa xác minh có quyền ghi | Đẩy thử `--dry-run` trước khi bật |

## API/Contract Detail

**Có thay đổi contract không**: Có — giao diện nội bộ của pipeline.

| Contract | Loại | Thay đổi | Backward compatible | Consumer bị ảnh hưởng |
|----------|------|----------|---------------------|-----------------------|
| Biến đích Jenkins | Cấu hình | TEST/STAGING → UAT; bỏ `AUTO_DEV` | Có với dev | Job deploy |
| Tham số deploy, CI | Jenkins | Deploy thêm `BACKUP`; CI thêm `DB_BASELINE_REFS` | Có | Người vận hành |
| `release.json`, state JSON | File | Thêm trường và `verified/` | Có khi đọc; gói CI cũ thiếu `schemaHash` nên phải build CI mới | `deploy.sh` |
| Tag `deployed/*` | Git | Mới | Có | CI, PR |

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|-----------------|-----|-----|-----|-----|-------------|---------------------|
| Người phát triển (GitHub) | Có | Có | Có | Không | Không | Qua PR; không chạm secret |
| Người vận hành (Jenkins) | Có | Có | Không | Không | Có | Được tự phê duyệt theo spec §14 |
| Workflow PR | Có | Không | Không | Không | Không | `contents: read` |
| Người chưa đăng nhập | Không | Không | Không | Không | Không | `allowAnonymousRead: false` |

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Không đổi schema; có thay đổi dữ liệu trạng thái phát hành.
- **Database đích & Repo chứa migration**: `flex_core`, repo `flex-database` (`docs/database-catalog.md`; database thật có owner `flex_core_migrator`). `system-map.md` đang thiếu dòng này và sẽ được bổ sung.
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: [data-model.md](./data-model.md); `v1.0` giữ nguyên.
- **Rủi ro & Cách xác minh dữ liệu**: Quickstart 3; giữ nguyên mốc cũ trên đĩa Jenkins cho đến khi feature đóng.

## Chiến lược kiểm thử

- **Unit test**: Quy ước, đối chiếu mã–tên file, thao tác mất dữ liệu và miễn trừ, thiếu mốc, miễn trừ `v1.0`, lệnh tạo khung.
- **Integration / Contract test**: `tests/database-deploy.test.sh` với `docker`, `psql` và OpenBao giả; kiểm thử PostgreSQL thật ở PR và CI.
- **Permission / Security test**: Thiếu phê duyệt không áp dụng; workflow PR không khai báo secret; quyền file sao lưu `600`.
- **E2E / Manual / Quickstart validation**: [quickstart.md](./quickstart.md).
- **Regression test**: 12 test validator; `database-state-git.test.sh`. Test state hiện thất bại trên server dev ở ca thiếu SSH key vì `set -e` không có tác dụng trong `if`; sửa `state_init` để trả lỗi tường minh.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT
- **Tài liệu cần cập nhật khi đóng feature**: Không áp dụng cho `docs/business`; tài liệu kỹ thuật nằm trong FR-010.

## Cấu trúc project

### Artifacts của feature
`specs/000055-standardize-database-cicd/`: `spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`, `tasks.md` *(sinh bởi `/speckit-tasks`)*.

### Source code

```text
flex-database/
├── .github/workflows/database-ci.yml        # sửa paths
├── .github/workflows/database-pr.yml        # mới
├── scripts/lint-migration.js                # mới
├── scripts/validate-structure.js
├── scripts/scaffold.js
├── scripts/postgres-workspace.js            # bớt lượt chạy, thêm lệnh schema
├── scripts/db.sh, scripts/db.ps1            # lệnh schema
├── tests/validate-structure.test.js
├── tests/lint-migration.test.js             # mới
├── docs/conventions.md                      # mới, chuẩn duy nhất
├── docs/migration-guide.md, docs/ci-cd.md
└── README.md, AGENTS.md
flex-jenkins/
├── job-dsl/database.groovy
├── pipelines/database/ci.sh, deploy.sh, state-git.sh, deploy.Jenkinsfile
├── pipelines/database/backup.sh             # mới
├── pipelines/database/pr.Jenkinsfile        # xóa
├── tests/database-deploy.test.sh            # mới
├── tests/database-state-git.test.sh
├── .github/workflows/validate.yml, database-ci.yml
└── docs/database-deployment.md
flex-environment/docker-compose.infra.yml
flex-database-state/README.md
docs/architecture/liquibase-sql-first.md
core/architecture/system-map.md
BACKLOG.md
.agents/skills/flex-database-engineering/SKILL.md   # hỏi người dùng trước khi sửa
```

**Quyết định cấu trúc**: Sửa file hiện có là chính. Chỉ tách hai script mới vì có trách nhiệm riêng và được gọi, kiểm thử độc lập.

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**:
  1. `flex-database`: chuẩn, validator, kiểm thử. Chưa bật workflow PR.
  2. `flex-jenkins`: đích, CI, deploy. Lần CI đầu dùng `DB_BASELINE_REFS` vì chưa có mốc.
  3. Khôi phục mốc dev bằng `RECONCILE`; xác nhận tag đã có.
  4. Bật workflow PR và đặt làm kiểm tra bắt buộc.
  5. `flex-environment`: đổi biến uat; chỉ có tác dụng ở lần tạo lại Jenkins kế tiếp, không cần làm gấp.
  6. P2, rồi P3.
- **Rollback code/config**: Revert commit ở repo tương ứng; Seed Job bật lại job PR. File trạng thái có trường mới vẫn đọc được bằng script cũ.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: Không có migration. Mốc ghi sai thì revert commit ở `flex-database-state`; dừng ngay nếu mã băm lịch sử khác giá trị ở quickstart 3.

## Observability & Debug

- **Log / Metric / Trace cần có**: `evidence/*.json` gồm môi trường, đích, phiên bản, digest, người yêu cầu, người phê duyệt, bản sao lưu, kết quả; thời gian từng pha CI trong log.
- **Dữ liệu KHÔNG ĐƯỢC log**: Mật khẩu, token, khóa SSH, chuỗi kết nối có mật khẩu, nội dung bản sao lưu.
- **Cách kiểm tra sau release**: Quickstart 3–6; xem lịch sử commit của `flex-database-state`.

## Theo dõi độ phức tạp

Không có vi phạm.

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` (nếu chạm repo con) đã rõ, khớp MVP của `spec.md`.
- [x] Mọi câu hỏi kỹ thuật chặn thiết kế/task đã được chốt (trong `research.md` hoặc bảng quyết định ở trên).
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã map sang module/path, contract, data và kiểm thử.
- [x] Database đích và repo chứa migration đã đối chiếu `core/architecture/system-map.md` (hoặc ghi `Không áp dụng`).
- [x] Chiến lược kiểm thử, rollout/rollback và observability (kèm danh mục cấm log secret) đã rõ.
- [x] Khối cấu trúc source code đã thay hoàn toàn bằng path thật.
- [x] Bảng Kiểm tra constitution không còn blocker chưa được phê duyệt.

<!-- spec-business-hash: ebdafcd07b85 -->
