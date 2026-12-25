# Tasks: Cải tiến luồng Speckit

**Đầu vào**: `spec.md`, `plan.md` · **Chế độ Spec**: Compact

## Phase 1: User Story 1 - Được dẫn đúng bước và biết lỗi sớm (P1)

**Independent Test**: `node --test tests/speckit.test.js` đạt các test mới của US1

- [X] T001 [US1] Viết test trong `tests/speckit.test.js`: converge dừng khi plan/tasks lỗi và spec cũ thiếu §20 chỉ cảnh báo; `status` gợi ý theo lỗi nội dung; checklist `Fail` mở bị báo, ngoại lệ đã duyệt qua, lỗi không lặp; cờ, `--mode`, `--stage` sai bị từ chối và `specs/` không đổi. Thêm `speckit-args.js` vào `speckitSandbox`, thêm `Validation Commands` cho dữ liệu mẫu task vận hành *(FR-001, FR-002, FR-003, FR-004, SC-001)*
- [X] T002 [US1] Tạo `scripts/speckit-args.js` (bảng cờ theo lệnh, kiểm `--mode`, `--stage`) và dùng trong `main` của `scripts/speckit-cli.js` (phụ thuộc T001) *(FR-004, AC-004, MVP-001)*
- [X] T003 [US1] Báo mục checklist mở trong `validateStage` stage `specify` của `scripts/validate-speckit-artifact.js`; khử lỗi trùng ở `setup-plan` trong `scripts/speckit-cli.js` (phụ thuộc T002) *(FR-003, AC-003)*
- [X] T004 [US1] Dùng `enforceGate` cho `check-prereqs --stage converge` trong `scripts/speckit-cli.js` (phụ thuộc T003) *(FR-001, AC-001)*
- [X] T005 [US1] Sửa `nextStep` trong `scripts/speckit-status.js` theo DEC-002 (phụ thuộc T003) *(FR-002, AC-002, MT-001)*

## Phase 2: User Story 4 - Dọn feature và biết việc còn lại (P3)

**Independent Test**: `node --test tests/speckit.test.js` đạt các test mới của US4

- [X] T006 [US4] Viết test trong `tests/speckit.test.js`: `status` với feature đúng 14 ngày, 15 ngày, file chưa commit, không có git, clone nông; `archive` lưu trữ, gọi lại, thiếu lý do, giữ nguyên phần còn lại; `--verify-closed` báo repo sạch, repo có thay đổi, repo chưa clone (phụ thuộc T005) *(FR-009, FR-010, FR-011)*
- [X] T007 [US4] Thêm ngày thay đổi cuối và dấu bị bỏ quên vào `scripts/speckit-status.js` và đầu ra `status` của `scripts/speckit-cli.js` (phụ thuộc T006) *(FR-009, AC-010, MVP-004)*
- [X] T008 [US4] Thêm lệnh `archive` vào `scripts/speckit-cli.js` (phụ thuộc T007) *(FR-010, BR-003, AC-011)*
- [X] T009 [US4] Thêm `uncommittedRepos` vào `scripts/speckit-converge-state.js` và kết quả `validate --verify-closed` của `scripts/speckit-cli.js` (phụ thuộc T008) *(FR-011, AC-012)*

## Phase 3: User Story 2 - Xử lý gap nhỏ trong một lượt (P2)

**Independent Test**: Chạy luồng `fix` trên feature mẫu trong scratchpad

- [X] T010 [US2] Thêm chế độ `fix`, dừng khi gate lỗi và báo repo chưa commit vào `.agents/skills/speckit-converge/SKILL.md`, đồng thời rút gọn còn tối đa 12.200 byte (phụ thuộc T009) *(FR-001, FR-005, FR-006, FR-007, FR-011, BR-001, BR-002, SEC-001, MVP-002)*
- [X] T011 [US2] Chạy thử trong scratchpad ba trường hợp: có `fix` và gap nhỏ, không có `fix`, có gap CRITICAL (phụ thuộc T010) *(AC-005, AC-006, AC-007, SC-002)*

## Phase 4: User Story 3 - Làm việc với ít ngữ cảnh hơn (P2)

**Independent Test**: Tổng 8 file `SKILL.md` tối đa 68.200 byte và bảng đối chiếu không còn quy tắc bị mất

- [X] T012 [P] [US3] Rút gọn `.agents/skills/speckit-clarify/SKILL.md` còn tối đa 10.300 byte *(FR-007)*
- [X] T013 [P] [US3] Rút gọn `.agents/skills/speckit-analyze/SKILL.md` còn tối đa 7.900 byte *(FR-007)*
- [X] T014 [P] [US3] Rút gọn `.agents/skills/speckit-implement/SKILL.md` còn tối đa 8.300 byte, thêm xử lý vượt ngưỡng khi tự sinh tasks *(FR-007, FR-008)*
- [X] T015 [P] [US3] Rút gọn `.agents/skills/speckit-specify/SKILL.md` còn tối đa 9.000 byte, thêm xử lý vượt ngưỡng và trường hợp validate fail do câu hỏi mở *(FR-003, FR-007, FR-008)*
- [X] T016 [P] [US3] Rút gọn `.agents/skills/speckit-plan/SKILL.md` còn tối đa 7.400 byte, thêm xử lý vượt ngưỡng *(FR-007, FR-008)*
- [X] T017 [P] [US3] Rút gọn `.agents/skills/speckit-tasks/SKILL.md` còn tối đa 6.800 byte, thêm xử lý vượt ngưỡng *(FR-007, FR-008, AC-009)*
- [X] T018 [P] [US3] Chuyển mẫu tài liệu sang `.agents/skills/speckit-docbiz/references/business-doc-template.md`, rút gọn `.agents/skills/speckit-docbiz/SKILL.md` còn tối đa 6.300 byte *(FR-007, MVP-003)*
- [X] T019 [US3] Đối chiếu từng điểm dừng, câu bắt buộc, lệnh CLI và mục báo cáo của 8 skill với bản `HEAD`, khôi phục phần bị mất; đo tổng độ dài bằng `wc -c` (phụ thuộc T010, T012, T013, T014, T015, T016, T017, T018) *(AC-008, SC-003, MT-002)*

## Phase 5: Tài liệu & kiểm tra chung

- [X] T020 Cập nhật `core/speckit/workflow.md`, `core/speckit/maintenance.md`, `AGENTS.md` theo hành vi mới (phụ thuộc T019) *(FR-005, FR-009, FR-010, NFR-001)*
- [X] T021 Chạy `Validation Commands`; so kết quả `validate` và `status` của feature đang mở với trước khi sửa (phụ thuộc T020) *(NFR-001, NFR-002)*

## Yêu cầu hoãn

- SC-004: chỉ đo được trên feature Compact đầu tiên sau cải tiến.

## Validation Commands

- **Speckit**: `node --test tests/speckit.test.js`
- **Harness**: `node --test tests/harness.test.js`
- **Skill**: `node scripts/validate-skills.js`
- **Độ dài skill (tối đa 68200)**: `cat .agents/skills/speckit-{specify,clarify,plan,tasks,analyze,implement,converge,docbiz}/SKILL.md | wc -c`

<!-- plan-hash: 9f501d60c899 -->

## Phase 6: Convergence

- [X] T022 Sửa `nextStep` trong `scripts/speckit-status.js`: khi plan lỗi, xét trước câu hỏi mở (`/speckit-clarify`), §20 đang chờ hoặc thiếu (`/speckit-docbiz`), checklist mở (`/speckit-specify`) rồi mới gợi ý `/speckit-plan`; thêm test cho ba trường hợp vào `tests/speckit.test.js` per FR-002, MT-001 (partial)
- [X] T023 Sửa `listUncommittedRepos` trong `scripts/speckit-converge-state.js`: tính file `docs/` được nêu trong plan, tasks hoặc §20, đọc đúng tên file có dấu cách (`git status -z`), và liệt kê repo con được nhắc là chưa xác định khi thiếu `repos.md`; thêm test cho từng trường hợp per FR-011, AC-012 (partial)
- [X] T024 Thêm checklist còn mở vào `WARNINGS` của `check-prereqs --stage converge` trong `scripts/speckit-cli.js`, kèm test per MT-001 (partial)
- [X] T025 Đọc đúng tên file có dấu cách trong `getLastChanges` của `scripts/speckit-status.js`, kèm test per FR-009 (partial)
- [X] T026 Từ chối `--pre-close` và `--verify-closed` khi stage không phải `converge` trong `scripts/speckit-args.js`, kèm test per FR-004 (partial)
- [X] T027 Quy định `fix` là đối số đứng riêng, không phải một phần tên feature hay câu phủ định, trong `.agents/skills/speckit-converge/SKILL.md` per FR-006, BR-001 (partial)
- [X] T028 Bỏ nhánh "when it has none" ở bước 7.1 của `.agents/skills/speckit-converge/SKILL.md` vì gate đã bắt buộc `Validation Commands` per plan: DEC-001 (contradicts)
- [X] T029 Báo cả lỗi plan lẫn thiếu tasks khi `check-prereqs --stage converge --require-tasks` trong `scripts/speckit-cli.js`, kèm test per AC-001 (partial)
