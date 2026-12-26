# Kế hoạch triển khai: Chọn bản phát hành database bằng phiên bản bất biến

**Branch**: `000056-refactor-database-cicd` | **Ngày**: 2026-12-26 | **Chế độ Spec**: Full | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: `spec.md`, `repos.md`, `research.md`

## Tóm tắt

- **Yêu cầu chính từ spec**: US-001 (phiên bản bất biến, dropdown), US-002 (tự triển khai dev), US-003 (một lượt có phê duyệt).
- **Hướng tiếp cận kỹ thuật**: CI phát hành vào `releases/` của state repo; deploy đọc từ đó theo phiên bản; CI gọi deploy dev.
- **Kết quả research**: DEC-001..008 trong `research.md`. Ba stage của US-003 đã có sẵn, chỉ đổi mặc định `MODE` và khóa chọn bản.

## Phạm vi kỹ thuật

- **Trong phạm vi**: Theo `repos.md`.
- **Ngoài phạm vi kỹ thuật**: Phân quyền Jenkins, cấp phát uat/prod, đổi logic sao lưu/đối soát/kiểm thử.

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: Bash, Jenkins Declarative Pipeline, Job DSL.
- **Service / Repo liên quan**: `flex-jenkins`, `flex-environment`, `flex-database-state`, `flex-database` (Edit); `flex-k8s` (Read).
- **Convention skill áp dụng**: `flex-devops-engineering`, `flex-codebase-architect`.
- **Lưu trữ & Phụ thuộc chính**: State repo Git, Docker Hub, plugin `uno-choice:2.8.12`.
- **Kiểm thử & Đơn vị deploy**: Test bash với công cụ giả; image Jenkins và job.
- **Mục tiêu hiệu năng & Ràng buộc**: NFR-001; mở form không truy cập mạng.

## Kiểm tra constitution

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|------|--------------------|-----------------------|---------------------|
| Scope & Traceability Gate | Pass | Pass | Bảng traceability |
| Test & Security Gate | Pass | Pass | Test bash; phê duyệt giữ nguyên; script ngoài sandbox chỉ đọc một file |
| Compatibility & DB Placement (VI) | Pass | Pass | Không đổi schema; mốc cũ vẫn đọc được |
| Observability & Complexity Gate | Pass | Pass | Không thêm file script mới; `PINNED_VERSION` có lý do ở DEC-005 |
| Specialist Skill Gate | Pass | Pass | `flex-repo-scope`, `flex-devops-engineering`, `flex-codebase-architect` |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|----|---------------------|----------|------------|-------------------|
| DEC-001..008 | Xem `research.md` | — | — | — |

## Thiết kế tổng quan

- **Luồng xử lý chính**: CI kiểm thử → `publish_release` (trong `state-git.sh`) chọn phiên bản, ghi `releases/` và `last-ci.json` trong một commit → ghi danh sách vào `$JENKINS_HOME` → gọi deploy dev. Deploy: `prepare-release.sh` lấy bản từ state, kiểm tra → `deploy.sh` như cũ.
- **Component / Module tham gia & Boundary**: `state-git.sh` giữ mọi thao tác đọc/ghi state; Jenkinsfile chỉ điều phối.
- **Luồng lỗi & Idempotency / Concurrency**: Đẩy state thất bại thì CI fail, không trigger. CI đã `disableConcurrentBuilds`; sau `pull --rebase` nếu phiên bản vừa bị ghi bởi nơi khác thì dừng, không ghi đè. Điều kiện thoát sớm của CI yêu cầu thêm `artifactVersion` để lần đầu sau refactor luôn phát hành. Mọi lượt đạt, kể cả thoát sớm, chỉ trigger khi bản chưa được xác minh ở dev và nội dung artifact còn khớp đỉnh `main`, nên lượt hỏng giữa chừng chỉ cần chạy lại.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| US-001 / FR-001, FR-002 / MVP-001 | P1 | `publish_release`, DEC-002 | `ci.sh`, `state-git.sh` | — | `releases/` | state-git test: trùng nội dung, `-r2` |
| FR-003 / SC-003 / BR-002 | P1 | Kiểm tra bản; hậu duệ commit | `prepare-release.sh`, `deploy.sh` | — | `release.json` | deploy test |
| FR-004 / MVP-002 / SC-001 | P1 | DEC-003, DEC-004 | `job-dsl/database.groovy`, `plugins.txt` | tham số deploy | `artifacts.txt` | quickstart 1 |
| US-002 / FR-005, FR-006 / MVP-003 / SC-002 | P2 | DEC-005, chỉ `dev` | `ci.Jenkinsfile`, `validate.yml` | `PINNED_VERSION` | — | guard CI, quickstart 2–3 |
| US-003 / FR-007..009 / BR-001 / MVP-004 | P1 | `MODE` mặc định `UPDATE`; `verified/<version>` | `deploy.Jenkinsfile`, `deploy.sh` | `MODE` | `verified/` | deploy test |
| SEC-001 / NFR-001 | P1 | Giữ kiểm tra đích, phê duyệt; đọc mốc cũ | `deploy.sh` | — | mốc cũ | deploy test với mốc thiếu trường mới |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---------|------------------|----------------------------|---------------|
| Database / Migration | Không áp dụng | — | — |
| API / Contract | Tham số job đổi | `CI_BUILD` bị bỏ | Form sau Seed Job |
| Permission / Security | Thêm một script được duyệt | Mọi tài khoản đang toàn quyền (đã ghi ở SEC-001) | Script chỉ đọc file danh sách |
| Logging / Audit | Thêm phiên bản vào evidence và `jenkins-build.json` | — | Xem artifact |
| UI / UX | Dropdown thay ô nhập số | Script chưa duyệt thì dropdown báo lỗi | quickstart 1 |
| Job / Worker / Integration | CI gọi deploy dev | Deploy xếp hàng khi có lượt chờ duyệt, tối đa 15 phút | quickstart 2 |

## API/Contract Detail

**Có thay đổi contract không**: Có — xem `contracts/pipeline-interface.md`.

| Contract | Loại | Thay đổi | Backward compatible | Consumer bị ảnh hưởng |
|----------|------|----------|---------------------|-----------------------|
| Tham số `flex-database-deploy` | Event | `CI_BUILD` → `ARTIFACT_VERSION`, thêm `PINNED_VERSION` | Không | Người vận hành, CI |

## Permission Matrix

Không áp dụng — không đổi phân quyền.

## Dữ liệu & Migration

- **Có thay đổi dữ liệu/schema không**: Không áp dụng cho database; chỉ đổi file trong state repo (`data-model.md`).
- **Database đích & Repo chứa migration**: Không áp dụng — không chạm schema `flex_core`.
- **Chi tiết Migration / Backfill / Tương thích dữ liệu cũ**: Không backfill; xem `data-model.md`.
- **Rủi ro & Cách xác minh dữ liệu**: Kiểm tra không còn `pending.json` trước khi chuyển đổi (hiện không có).

## Chiến lược kiểm thử

- **Unit test**: `publish_release` trong `tests/database-state-git.test.sh`.
- **Integration / Contract test**: `tests/database-deploy.test.sh` đổi sang chọn theo phiên bản; thêm ca bản thiếu, sai schema, sai commit, gói sửa không phải hậu duệ.
- **Permission / Security test**: uat/prod thiếu người duyệt bị từ chối (đã có).
- **E2E / Manual / Quickstart validation**: `quickstart.md`.
- **Regression test**: đối soát, sao lưu, promotion hiện có; `tests/host-runner.test.sh` không đổi.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT
- **Tài liệu cần cập nhật khi đóng feature**: Không áp dụng (tài liệu vận hành nằm trong phạm vi code).

## Cấu trúc project

### Artifacts của feature
`spec.md`, `plan.md`, `repos.md`, `research.md`, `data-model.md`, `contracts/pipeline-interface.md`, `quickstart.md`, `tasks.md`.

### Source code

```text
flex-jenkins/
├── pipelines/database/{ci.Jenkinsfile,ci.sh,deploy.Jenkinsfile,deploy.sh,prepare-release.sh,state-git.sh}
├── job-dsl/database.groovy
├── tests/{database-state-git,database-deploy}.test.sh
├── .github/workflows/validate.yml      # guard: CI chỉ được gọi deploy với dev
├── docs/database-deployment.md
└── AGENTS.md                           # nới quy định cấm cho riêng dev
flex-environment/mounts/jenkins/plugins/plugins.txt
flex-database-state/README.md
flex-database/AGENTS.md
```

**Quyết định cấu trúc**: Sửa tại chỗ, không thêm file script.

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**:
  1. Push `flex-environment`, build lại image Jenkins và tạo lại container khi không có job đang chạy (Jenkins gián đoạn ngắn); kiểm tra plugin đã nạp.
  2. Push `flex-jenkins`. Workflow sẽ tự chạy Seed Job **và** CI; CI đạt sẽ tự `UPDATE` dev.
  3. Duyệt script ở In-process Script Approval.
  4. Sau lượt deploy đầu, chạy lại Seed Job, kiểm tra đủ 5 tham số (DEC-006).
  5. Chạy `quickstart.md`; push README và `AGENTS.md` các repo còn lại.
- **Rollback code/config**: Revert commit ở `flex-jenkins`, chạy Seed Job; plugin có thể để lại.
- **Rollback dữ liệu/migration & Điều kiện kích hoạt**: `releases/` vô hại với code cũ; mốc có thêm trường vẫn đọc được. Kích hoạt khi deploy dev không chạy được sau bước 4. Migration đã áp dụng lên dev không hoàn tác; sửa bằng changeset mới.

## Observability & Debug

- **Log / Metric / Trace cần có**: phiên bản, commit, digest, `ciBuild`, môi trường, người yêu cầu/duyệt.
- **Dữ liệu KHÔNG ĐƯỢC log**: mật khẩu database, token, khóa SSH.
- **Cách kiểm tra sau release**: log CI/deploy, commit mới trong state repo, `last-success.json` của dev.

## Theo dõi độ phức tạp

| ID / Nguyên tắc | Vì sao cần | Phương án đơn giản hơn bị loại vì | Người phê duyệt & Hạn xử lý |
|-----------------|------------|-----------------------------------|-----------------------------|
| Không áp dụng | — | — | — |

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` đã rõ, khớp MVP.
- [x] Mọi câu hỏi kỹ thuật chặn thiết kế/task đã được chốt.
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã map sang module/path, contract, data và kiểm thử.
- [x] Database đích và repo chứa migration: Không áp dụng.
- [x] Chiến lược kiểm thử, rollout/rollback và observability đã rõ.
- [x] Khối cấu trúc source code đã thay bằng path thật.
- [x] Bảng Kiểm tra constitution không còn blocker.

<!-- spec-business-hash: a3d706c258e2 -->
