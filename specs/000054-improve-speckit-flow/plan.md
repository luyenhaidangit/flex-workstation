# Kế hoạch triển khai: Cải tiến luồng Speckit

**Branch**: `000054-improve-speckit-flow` | **Ngày**: 2026-12-25 | **Chế độ Spec**: Compact | **Đặc tả**: [spec.md](./spec.md)

## Phạm vi & Bối cảnh kỹ thuật

- **Hướng tiếp cận**: Đưa phần kiểm được bằng máy vào CLI hiện có (gate, gợi ý bước, tham số, ngày thay đổi, lưu trữ, repo chưa commit). Phần cần phán đoán (sửa gap nhỏ, rút gọn artifact) nằm trong hướng dẫn skill. Làm CLI trước, rút gọn skill sau cùng để chỉ viết lại mỗi file một lần.
- **Repo & Convention skill**: Chỉ sửa workstation, không cần `repos.md`. Áp dụng `flex-codebase-architect` (code), `flex-skill-creator` (skill), `flex-context-engineering` (`AGENTS.md`).
- **Ngôn ngữ / Framework / Phụ thuộc**: Node.js, chỉ thư viện chuẩn (máy hiện tại chạy 18.19); test bằng `node:test`. Không thêm package.
- **Ngoài phạm vi kỹ thuật**: 3 skill `speckit-checklist`, `speckit-constitution`, `speckit-taskstoissues`; script PowerShell; `.claude/settings.json`; `workstation.json`; nội dung các feature đang mở.

## Kiểm tra constitution

| Gate | Trạng thái | Dẫn chứng |
|------|------------|-----------|
| Scope & Traceability | Pass | Mọi FR có path và cách kiểm ở bảng Traceability |
| Test & Security | Pass | Test viết trước cho mọi thay đổi CLI; không thêm quyền commit, push, deploy (SEC-001) |
| Compatibility & DB Placement (VI) | Pass | Không có DB. 4 feature đang mở có đủ artifact đều qua `validate --stage tasks` với 0 lỗi, nên gate mới không chặn chúng |
| Specialist Skill | Pass | Đã route và áp dụng 3 skill nêu trên |

## Quyết định thiết kế

| Mã | Quyết định | Lý do | Phương án đã loại |
|----|------------|-------|-------------------|
| DEC-001 | `check-prereqs --stage converge` dùng lại `enforceGate(paths, 'tasks')`. `analyze` giữ nguyên | `enforceGate` đã phục vụ implement và đã nới cho spec cũ thiếu §20. `analyze` chỉ đọc và cần báo lỗi thay vì dừng | Để agent tự gọi thêm `validate` |
| DEC-002 | `nextStep` dựa trên lỗi kiểm tra: lỗi plan → `/speckit-plan`, lỗi tasks → `/speckit-tasks` (cả Compact), §20 đang chờ → `/speckit-docbiz` | Gợi ý trùng với lệnh mà gate yêu cầu | Chỉ so plan với mẫu trống: bỏ sót plan điền dở |
| DEC-003 | `validate --stage specify` báo lỗi mục checklist mở bằng cùng hàm với `setup-plan`; `setup-plan` khử lỗi trùng | Một điều kiện, một thông báo | Chép điều kiện sang chỗ thứ hai |
| DEC-004 | Tách phân tích tham số sang `scripts/speckit-args.js`: bảng cờ theo từng lệnh, ghi rõ cờ nào cần giá trị; kiểm cả giá trị `--mode` và `--stage` | `speckit-cli.js` đã 763 dòng; hiện `check-prereqs --stage` gõ sai cũng bỏ qua gate | `util.parseArgs`: thông báo không nêu được cờ hợp lệ theo từng lệnh |
| DEC-005 | Sửa gap nhỏ kích hoạt bằng từ khóa `fix` khi gọi `/speckit-converge`, chỉ nằm trong skill | Người dùng cho phép đúng lần gọi đó (BR-001); mức độ gap là phán đoán, CLI không kiểm được | Tự hỏi mỗi lần có gap; tự sửa mặc định |
| DEC-006 | Ngày thay đổi cuối lấy từ một lần `git log` trên `specs/`; feature có file chưa commit thì lấy giờ sửa file mới nhất | Đo được khoảng 0,6 giây cho toàn bộ `specs/`. Giờ sửa file thuần túy sai sau khi clone | Gọi `git log` riêng từng feature; ghi ngày vào spec |
| DEC-007 | Bản clone nông: trả "chưa xác định" cho feature không có file chưa commit | Lịch sử bị cắt làm mọi feature có cùng ngày | Tự fetch thêm lịch sử |
| DEC-008 | Lệnh mới `archive --feature <id> --reason "<lý do>"`, bắt buộc cả hai cờ | Không lưu trữ nhầm theo con trỏ đã lưu | Skill mới; sửa tay `spec.md` |
| DEC-009 | Repo chưa commit được liệt kê trong kết quả `validate --verify-closed`, code đặt ở `speckit-converge-state.js` | File này đã có git, danh sách repo `Edit` và bộ lọc file workstation | Thêm lệnh riêng |
| DEC-010 | Rút gọn skill theo hạn mức từng file; mẫu tài liệu của `speckit-docbiz` chuyển sang `references/`, chỉ đọc khi tạo tài liệu mới | Đây là phần duy nhất chỉ cần trong một nhánh hiếm | Gom phần chung vào một file bắt buộc đọc: không giảm ngữ cảnh |

### Hành vi CLI

| Lệnh | Thay đổi |
|---|---|
| Mọi lệnh | Cờ lạ, cờ thiếu giá trị, `--mode` hoặc `--stage` sai: exit 1, nêu giá trị hợp lệ, không ghi file. `--mode` không phân biệt hoa thường và được chuẩn hóa thành `Compact`/`Full` |
| `status` | Thêm `lastChanged` (`YYYY-MM-DD` hoặc `null`) và `stale`; bản text thêm `đổi cuối <ngày>` và `bị bỏ quên`. Ngưỡng là hằng số 14 ngày, tính khi **quá** 14 ngày. Chỉ `status` gọi git, các lệnh khác không chậm thêm |
| `archive` | Ghi `**Trạng thái**: Lưu trữ — <lý do>, <YYYY-MM-DD>`, chỉ đổi dòng đó. Trả `ARCHIVED`, hoặc `ALREADY_CLOSED` kèm trạng thái hiện tại và không ghi. Lý do rỗng hoặc spec thiếu dòng trạng thái thì báo lỗi |
| `validate --verify-closed` | Thêm `info.uncommittedRepos`: repo còn thay đổi hoặc `chưa xác định`. Chỉ để báo, không làm fail |

Giá trị `--stage` hợp lệ: `specify`, `clarify`, `checklist`, `plan`, `tasks`, `analyze`, `taskstoissues`, `implement`, `converge`, `constitution`; `validate` giữ danh sách riêng 5 giá trị hiện có.

### Luồng `/speckit-converge fix`

1. Dò gap và ghi task như hiện tại. Không có `fix`, hoặc lượt đó không đạt BR-002: dừng ở `tasks_appended` và nêu lý do không sửa.
2. Đạt BR-002: áp dụng specialist skill đã route, sửa đúng các task vừa ghi, đánh dấu `[X]`, giữ `Đang triển khai`.
3. Chạy `Validation Commands`, rồi dò lại các gap đó cùng file vừa sửa; ưu tiên subagent chỉ đọc, không có thì ghi rõ là tự kiểm.
4. Sạch thì vào nhánh đóng hiện có (`--save`, `--pre-close`, reconcile, `--verify-closed`). Còn gap hoặc test lỗi: ghi task cho phần còn lại và dừng, không sửa lượt hai.

### Hạn mức độ dài skill (byte)

| Skill | Hiện tại | Tối đa | Phần cắt chính |
|---|---|---|---|
| converge | 14.696 | 12.200 | Danh sách nạp artifact, giải thích lặp; đã gồm phần `fix` |
| clarify | 14.422 | 10.300 | Bảng phân loại, quy tắc chấm lại checklist viết hai lần |
| implement | 10.423 | 8.300 | Bước 5–8 mô tả chung chung |
| analyze | 10.177 | 7.900 | Danh sách nạp artifact, "Operating Principles" |
| specify | 9.836 | 9.000 | Hướng dẫn chung ở cuối |
| docbiz | 9.170 | 6.300 | Mẫu tài liệu chuyển sang `references/` |
| plan | 8.780 | 7.400 | Phase 0/1 lặp với bước 4 |
| tasks | 7.773 | 6.800 | Bước 4–5 lặp với file quy tắc |
| **Tổng** | **85.277** | **68.200** | |

Bảo toàn quy tắc (AC-008): trước khi cắt, lập danh sách mọi điểm dừng, câu `MUST`/`never`/`only`, lệnh CLI và mục báo cáo của từng skill từ bản `HEAD`. Sau khi cắt, đối chiếu từng dòng: còn nguyên, gộp vào đâu, hoặc do CLI đảm nhận. Dòng không xếp được thì phải khôi phục. Giữ tiếng Anh theo `core/speckit/maintenance.md`.

### Artifact Compact vượt ngưỡng (FR-008)

`specify`, `plan`, `tasks` và bước tự sinh tasks của `implement`: khi `validate` cảnh báo vượt ngưỡng, rút gọn rồi kiểm lại. Vẫn vượt vì nội dung cần thiết thì ghi `<!-- Vượt ngưỡng: <lý do> -->` trong artifact, và báo cáo nêu lý do kèm đề xuất. Không bỏ yêu cầu để đạt ngưỡng.

## Traceability

| Spec ID | Module / Path | Kiểm thử hoặc cách xác minh |
|---|---|---|
| FR-001, AC-001 | `scripts/speckit-cli.js` (`check-prereqs`), skill converge | Test: tasks lỗi → exit 1, đủ lỗi; spec cũ thiếu §20 chỉ cảnh báo |
| FR-002, AC-002 | `scripts/speckit-status.js` (`nextStep`) | Test: plan là mẫu trống, tasks lỗi, checklist mở |
| FR-003, AC-003 | `scripts/validate-speckit-artifact.js`, `setup-plan` | Test: mục `Fail` mở bị báo; ngoại lệ đã duyệt thì qua; lỗi không lặp |
| FR-004, AC-004 | `scripts/speckit-args.js`, `scripts/speckit-cli.js` | Test: cờ, `--mode`, `--stage` sai → exit 1 và `specs/` không đổi |
| FR-005, FR-006, BR-001, BR-002, AC-005–AC-007 | `.agents/skills/speckit-converge/SKILL.md` | Chạy thử trong bản sao scratchpad: có `fix` + gap nhỏ, không `fix`, có gap CRITICAL |
| FR-007, AC-008 | 8 file `SKILL.md`, `speckit-docbiz/references/` | `wc -c`, bảng đối chiếu quy tắc, `validate-skills.js` |
| FR-008, AC-009 | Skill specify, plan, tasks, implement | Đọc lại skill; đo trên feature Compact kế tiếp (SC-004) |
| FR-009, AC-010 | `scripts/speckit-status.js` | Test trên git tạm: đúng 14 ngày, 15 ngày, file chưa commit, không có git, clone nông |
| FR-010, BR-003, AC-011 | `scripts/speckit-cli.js` (`archive`) | Test: lưu trữ, gọi lại, thiếu lý do, phần còn lại của spec không đổi |
| FR-011, AC-012 | `scripts/speckit-converge-state.js`, skill converge | Test: repo sạch, repo có thay đổi, repo chưa clone |
| SEC-001 | Skill converge | `fix` không chạy `[OPS]`, không commit hay push |
| NFR-001, NFR-002 | Toàn bộ CLI | Chỉ dùng Node chuẩn và `git`; chạy `validate`, `status` trên mọi feature đang mở và so với trước khi sửa |

## Thay đổi & Rủi ro

- **File tạo**: `scripts/speckit-args.js`, `.agents/skills/speckit-docbiz/references/business-doc-template.md`.
- **File sửa**: `scripts/speckit-cli.js`, `scripts/speckit-status.js`, `scripts/speckit-converge-state.js`, `scripts/validate-speckit-artifact.js`, `tests/speckit.test.js`, 8 file `SKILL.md` trong bảng hạn mức, `core/speckit/workflow.md`, `core/speckit/maintenance.md`, `AGENTS.md` (ngoại lệ `fix` trong mục Gate, lệnh `archive` trong bảng tool).
- **Contract, dữ liệu, phân quyền**: JSON hiện có chỉ thêm trường. Phá tương thích có chủ đích: tham số sai trước đây bị bỏ qua nay báo lỗi; các cờ đang dùng trong skill và tài liệu phải nằm trong bảng cờ.
- **Test hiện có phải sửa**: `code tasks that wait for an [OPS] task...` dùng `tasks.md` thiếu `Validation Commands` nên gợi ý đổi theo DEC-002; bổ sung mục đó vào dữ liệu mẫu, không nới kỳ vọng. Danh sách file của `speckitSandbox` thêm `speckit-args.js`.
- **Luồng lỗi & thao tác lặp**: Lỗi git không làm hỏng `status` hay bước đóng, chỉ trả "chưa xác định". `archive` gọi lại không ghi đè.
- **Spec còn câu hỏi mở**: `validate --stage specify` nay fail vì mục checklist mở; skill specify phải coi đây là kết quả đúng và gợi ý `/speckit-clarify`.
- **Rollout / Rollback**: Có hiệu lực khi pull. Tách commit CLI và commit skill để revert độc lập.
- **Observability**: Không áp dụng — công cụ dòng lệnh, lỗi in ra stderr.

## Kiểm chứng

- **Tự động** (ba lệnh độc lập, chạy song song): `node --test tests/speckit.test.js`, `node --test tests/harness.test.js`, `node scripts/validate-skills.js`
- **Độ dài skill**: `cat .agents/skills/speckit-{specify,clarify,plan,tasks,analyze,implement,converge,docbiz}/SKILL.md | wc -c` cho kết quả tối đa 68.200
- **Feature đang mở**: `node scripts/speckit-cli.js status` và `validate --stage tasks` cho 000043, 000046, 000048, 000052 vẫn PASS
- **Cần chạy trên server hoặc cần người dùng (task `[OPS]`)**: Không có. Windows chưa kiểm được trên máy này; ghi rõ khi báo cáo.

## Tác động tài liệu nghiệp vụ

- **Kết quả §20 của spec.md**: KHÔNG CẦN CẬP NHẬT

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi khớp MVP của `spec.md` và `repos.md` (nếu chạm repo con).
- [x] Không còn câu hỏi kỹ thuật chặn thiết kế.
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã có path và cách kiểm chứng.

<!-- spec-business-hash: c0b20d2df5d5 -->
