# Speckit Workflow

Luồng làm việc chuẩn với bộ Speckit cho `flex-workstation`.

Ghi chú cú pháp: Codex gọi skill bằng `$speckit-*`; Antigravity IDE/CLI và Claude Code gọi bằng `/speckit-*`. Cả ba runtime dùng chung source `.agents/skills/`. `speckit-specify` cho phép model tự kích hoạt khi người dùng mô tả feature tự nhiên; 10 skill `speckit-*` còn lại đặt `disable-model-invocation: true` để bảo vệ gate người dùng chủ động gọi tường minh từng phase.

## Phân loại Track (trước bước 1)

- **Light Track** — bug nhỏ đã có test, hoặc refactor không đổi hành vi: làm trực tiếp kèm test, không cần Speckit. Nếu phát hiện phải đổi hành vi nghiệp vụ, dừng và chuyển sang Spec Track.
- Feature quá ~40 task: tách theo user story, hoặc chạy `speckit-implement` từng story.
- **Compact Spec Track** — feature nhỏ–vừa sửa tối đa 2 repo, không đổi DB schema dùng chung, không tạo breaking public contract: đi Speckit với `Chế độ Spec: Compact` (nhúng thẳng research, entity và quickstart ngay trong `plan.md`, tránh đẻ thêm các file rời `research.md`, `data-model.md`, `quickstart.md` không cần thiết).
- **Full Spec Track** — feature lớn, sửa từ 3 repo, có DB migration hoặc thay đổi domain/contract quan trọng: đi Speckit đầy đủ kèm trọn bộ artifact Phase 0/1.
- Chưa rõ thuộc track nào thì hỏi người dùng.

## Sơ đồ luồng

```mermaid
flowchart TD
    START(["Bắt đầu"])

    subgraph SETUP ["⚙️  Setup — chạy một lần cho project"]
        constitution["$speckit-constitution hoặc /speckit-constitution\nThiết lập nguyên tắc dự án"]
    end

    subgraph FEATURE ["🔁  Mỗi feature (Compact hoặc Full)"]
        specify["$speckit-specify hoặc /speckit-specify\n&lt;mô tả nghiệp vụ — chỉ WHAT + WHY&gt;\nGắn Chế độ Spec, đánh giá §20"]
        clarify_gate{Còn mơ hồ?}
        clarify["$speckit-clarify hoặc /speckit-clarify\nTối đa 5 câu làm rõ spec"]
        checklist_gate{Cần checklist\ndomain?}
        checklist["$speckit-checklist domain\nChecklist ux / security / api"]
        plan["$speckit-plan hoặc /speckit-plan\nTạo repos.md + thiết kế kỹ thuật\nCompact: inline | Full: Phase 0/1 files"]
        mode_gate{Chế độ Spec?}
        tasks["$speckit-tasks hoặc /speckit-tasks\nSinh tasks.md + static validation"]
        issues_gate{Dùng\nGitHub Issues?}
        taskstoissues["$speckit-taskstoissues\nChuyển tasks → GitHub Issues"]
        analyze_gate{Cần quality\ngate?}
        analyze["$speckit-analyze\nCross-artifact consistency check"]
        docs_gate{§20 là\nCẦN CẬP NHẬT?}
        docbiz["$speckit-docbiz\nViết tài liệu nghiệp vụ"]
        implement["$speckit-implement\nThực thi tasks (Trạng thái: Đang triển khai)"]
        converge["$speckit-converge\nGap code ↔ spec/plan/tasks\n+ Specialist Review"]
        gap_check{Còn gap hoặc\nvi phạm specialist skill?}
        fix_gate{Gọi với fix và\nmọi gap đều nhỏ?}
        fix["Sửa một lượt, chạy test, dò lại"]
        blocked_gate{Còn task OPS\nhoặc tài liệu chưa viết?}
        unblock["Người dùng chạy task [OPS]\nhoặc $speckit-docbiz"]
        closeout["Closeout trong speckit-converge\n1. validate --pre-close\n2. Spec Reconciliation\n3. Chốt Trạng thái: Hoàn thành"]
        done(["✅ Feature hoàn thành & sẵn sàng PR"])
    end

    START --> constitution --> specify --> clarify_gate
    clarify_gate -->|Có| clarify --> checklist_gate
    clarify_gate -->|Không| checklist_gate
    checklist_gate -->|Có| checklist --> plan
    checklist_gate -->|Không| plan
    plan --> mode_gate
    mode_gate -->|Compact — implement tự sinh tasks.md| implement
    mode_gate -->|Full| tasks --> issues_gate
    issues_gate -->|Có| taskstoissues --> analyze_gate
    issues_gate -->|Không| analyze_gate
    analyze_gate -->|Có| analyze --> implement
    analyze_gate -->|Không| implement
    implement --> docs_gate
    docs_gate -->|Có| docbiz --> converge
    docs_gate -->|Không| converge
    converge --> gap_check
    gap_check -->|Có — append tasks.md| fix_gate
    fix_gate -->|Không, hoặc sửa xong vẫn còn gap| implement
    fix_gate -->|Có| fix -->|Sạch| blocked_gate
    gap_check -->|Không — 0 gap| blocked_gate
    blocked_gate -->|Có| unblock --> converge
    blocked_gate -->|Không| closeout --> done
```

## Bảng commands

| # | Command | Loại | Input | Output |
|---|---------|------|-------|--------|
| 0 | `$speckit-constitution` / `/speckit-constitution` | Core · Setup | Nguyên tắc dự án | `.specify/memory/constitution.md` |
| 1 | `$speckit-specify` / `/speckit-specify` | Core | Mô tả nghiệp vụ (WHAT + WHY) | `specs/<id>/spec.md` (`Compact`/`Full`), `checklists/requirements.md` |
| 2 | `$speckit-clarify` / `/speckit-clarify` | **Optional** | — | `spec.md` cập nhật (tối đa 5 câu hỏi) |
| 2a | `$speckit-docbiz` / `/speckit-docbiz` | Khi §20 là `CẦN CẬP NHẬT` (sau khi code xong), hoặc khi §20 còn trống | `spec.md` và `docs/` | Sửa/tạo doc nghiệp vụ, ghi `CÓ CẬP NHẬT` |
| 3 | `$speckit-checklist [domain]` / `/speckit-checklist [domain]` | **Optional** | `ux` / `security` / `api` | `checklists/<domain>.md` |
| 4 | `$speckit-plan` / `/speckit-plan` | Core | Tech stack + architecture | `repos.md` (nếu chạm sub-repo), `plan.md` (+ `research.md`, `data-model.md`, `contracts/`, `quickstart.md` ở chế độ `Full`) |
| 5 | `$speckit-tasks` / `/speckit-tasks` | Core ở `Full`, **Optional** ở `Compact` | — | `tasks.md` (đã qua kiểm tra tĩnh) |
| 6 | `$speckit-taskstoissues` / `/speckit-taskstoissues` | **Optional** | — | GitHub Issues từ `tasks.md` |
| 7 | `$speckit-analyze` / `/speckit-analyze` | **Optional** | — | Báo cáo cross-artifact read-only (ưu tiên subagent độc lập) |
| 8 | `$speckit-implement` / `/speckit-implement` | Core | Lọc tùy chọn: `US1`, `Phase 3` | Code, mark tasks `[X]`, `Đang triển khai` hoặc `Chờ vận hành` |
| 9 | `$speckit-converge` / `/speckit-converge` | Core · Convergence & Closeout | Tùy chọn: `fix` | Còn gap/vi phạm → append `tasks.md`; còn `[OPS]` hoặc tài liệu chờ viết → `blocked`; sạch → Spec Reconciliation + `Trạng thái: Hoàn thành` |

## Ghi chú vận hành quan trọng

Sau mỗi lệnh, [báo cáo cuối](completion-report.md) nêu mục tiêu, kết quả, điểm đang vướng và hành động kế tiếp nếu có. Người dùng chủ động gọi lệnh kế tiếp.

Ở Phase 0 của `speckit-plan`, kiểm tra cách triển khai và dependency trong repo trước. Tra cứu bên ngoài khi còn quyết định kỹ thuật quan trọng chưa có lời giải. Ghi nguồn và lý do chọn phương án trong `plan.md` (Compact) hoặc `research.md` (Full).

### CLI đa nền tảng & làm việc song song nhiều feature (`scripts/speckit-cli.js`)
Thứ tự ưu tiên xác định thư mục feature trên cả Windows lẫn Linux Cloud container:
1. Tham số trực tiếp trong lệnh/CLI: `--feature <id-hoặc-slug>` (ví dụ `/speckit-plan 000042` hoặc `node scripts/speckit-cli.js setup-plan --feature 42 --json`).
2. Biến môi trường `SPECIFY_FEATURE_DIRECTORY` (chỉ có hiệu lực trong phiên shell đó, **không ghi đè** vào `.specify/feature.json`).
3. `.specify/feature.local.json` (đã gitignore — mọi lệnh Speckit gọi kèm `--feature` tự ghim vào đây khi feature có `spec.md`; `paths` và `validate` không ghim, trừ `paths --pin`).
4. `.specify/feature.json` (fallback chung của Spec Kit; lệnh Speckit không tự ghi vào file này).

Các lệnh kiểm tra tĩnh tự động (thay thế việc LLM đếm checkbox/placeholder bằng mắt):
```bash
node scripts/speckit-cli.js validate --feature <id> --stage specify|plan|tasks|implement|converge [--stamp|--pre-close|--verify-closed]
node scripts/speckit-cli.js status [--all]                 # tiến độ và lệnh kế tiếp của từng feature
node scripts/speckit-cli.js archive --feature <id> --reason "<lý do>"  # lưu trữ feature đã ngừng, chỉ khi người dùng quyết định
node scripts/speckit-cli.js status --ops [--feature <id>]  # task [OPS] chưa chạy: đang chờ task nào, mở khóa task nào
```

- Cờ lạ, cờ thiếu giá trị, `--mode` hoặc `--stage` sai thì CLI dừng với exit 1 trước khi ghi file.
- `status` gợi ý lệnh kế tiếp theo kết quả kiểm tra nội dung: plan lỗi thì `/speckit-plan` (sau khi spec hết câu hỏi mở, §20 đã đánh giá và checklist đạt), tasks lỗi thì `/speckit-tasks`. Lệnh cũng hiện ngày đổi cuối và đánh dấu `bị bỏ quên` khi feature đang mở không đổi quá 14 ngày. Bản clone nông không đủ lịch sử nên ghi `chưa xác định`.

Khi không truyền `--feature`, lệnh Speckit dừng nếu con trỏ đã lưu trỏ tới feature đã đóng, hoặc khi máy chỉ có con trỏ chung `.specify/feature.json` mà đang mở từ 2 feature (máy hoặc phiên cloud mới), và trả `RESOLUTION_SOURCE` để agent báo feature đang chọn ngay đầu phiên.

### Tránh tạo trùng `short-name` khi chạy lại `/speckit-specify`
- `/speckit-specify` dùng `node scripts/speckit-cli.js setup-specify --short-name <slug> --mode <Compact|Full> --json` (đa nền tảng Windows/Linux): tự dò trùng `specs/*-<short-name>` trước khi tạo thư mục hoặc chạy `HOOKS.before`, rồi hỏi người dùng chọn **cập nhật spec hiện có** hoặc **tạo feature mới**.
- Khi cập nhật spec hiện có (`--feature <selected>`), `checklists/requirements.md` được giữ nguyên lịch sử review/ngoại lệ và chỉ đánh giá lại các mục `CHK###`; đồng thời `.specify/feature.local.json` được ghim vào feature đó.

### Documentation Impact Gate (`speckit-docbiz`) & Repo Scope Gate (`repos.md`)
- `speckit-specify` và `speckit-clarify` đánh giá và điền `spec.md` §20 (`CẦN CẬP NHẬT` / `KHÔNG CẦN CẬP NHẬT`); tài liệu chỉ được viết bằng `speckit-docbiz` sau khi code xong và trước `speckit-converge` (để converge kiểm tra và đóng trong một lượt), lúc đó ghi `CÓ CẬP NHẬT`. Tiêu chí đánh giá dùng chung: `.agents/skills/speckit-docbiz/references/impact-criteria.md`. `setup-plan` chặn nếu §20 còn `CHƯA ĐÁNH GIÁ` hoặc `CẦN ĐÁNH GIÁ LẠI`, còn `[CẦN LÀM RÕ: ...]`, hoặc `checklists/requirements.md` còn mục mở. Lần lập plan đầu còn phải pass `validate --stage specify` (đủ §1–§20, có checklist, không còn placeholder); lập lại plan cho spec cũ thì các lỗi đó chỉ là cảnh báo.
- `validate`, `status` và các lệnh chuyển bước dùng cùng quy tắc nhận diện câu hỏi mở và kiểm tra checklist yêu cầu. Giải quyết câu hỏi bằng `/speckit-clarify`. Checklist theo mẫu hiện tại phải có đủ một dòng cho mỗi mã `CHK001–CHK006`, với `Status` khớp checkbox. Checklist cũ giữ các mục đã review. Checklist yêu cầu rỗng luôn bị báo lỗi. `converge` có thể bắt đầu review khi checklist còn lỗi, nhưng gate đóng feature chặn các lỗi đó.
- `setup-tasks`, `check-prereqs --stage implement` và `--stage converge` chạy validator trước khi tiếp tục. Spec cũ chưa có §20 được cảnh báo tại các gate này. `validate --stage plan --stamp` ghi dấu vân tay nội dung §1–§17 vào cuối `plan.md`. Khi các mục này đổi hoặc feature đang mở có dấu vân tay theo phạm vi cũ, chạy `/speckit-plan` để đối chiếu và xác nhận lại thiết kế. Các plan cũ chưa có dấu vân tay vẫn được đọc.
- Khi `/speckit-specify` (chế độ cập nhật) hoặc `/speckit-clarify` sửa `§3`, `§5`, `§7`, `§8`, `§9`, `§15`, agent đánh giá lại §20 ngay trong lần sửa đó.
- `/speckit-clarify` ưu tiên gom câu hỏi độc lập vào interactive picker, tối đa 4 câu mỗi lượt và 5 câu mỗi phiên (khi runtime hỗ trợ) và ghi `spec.md` theo batch; chỉ hỏi tuần tự 1 câu/lượt khi câu sau phụ thuộc câu trước hoặc runtime không có picker.
- Ngay đầu `/speckit-plan`, nếu feature chạm bất kỳ sub-repo nào trong `workstation.json` mà chưa có `specs/<id>/repos.md`, agent bắt buộc chạy `flex-repo-scope` để khởi tạo `repos.md` (`Edit`/`Read`/`Skip`).

### Đổi yêu cầu giữa chừng
Khi `tasks.md` đã có tiến độ mà yêu cầu hoặc thiết kế đổi, chạy lại từ bước bị ảnh hưởng, không tạo feature mới và không sửa tay `tasks.md`:
1. Đổi nghiệp vụ: `/speckit-specify` (chọn cập nhật) hoặc `/speckit-clarify`. Chỉ đổi thiết kế: bỏ qua bước này.
2. `/speckit-plan` cập nhật `plan.md` hiện có.
3. `/speckit-tasks` (cả `Compact`) giữ ID, task `[X]`, `[Miễn: ...]`, `[Bằng chứng: ...]`, chỉ sửa hoặc thêm task bị ảnh hưởng.
4. `/speckit-implement`.

`validate --stage tasks --stamp` ghi dấu vân tay `plan.md` vào `tasks.md`. Plan đổi sau đó thì triển khai và hội tụ dừng để `speckit-tasks` đối chiếu lại task. Artifact cũ chưa có dấu vẫn được đọc. Sau khi rà soát, dùng `--stamp` trong bước tương ứng để ghi nhận phiên bản đã đối chiếu.

### Quality Gates & Khử thiên kiến tự chấm (Self-Grading Bias)
- `checklists/requirements.md` sinh từ template mặc định ở trạng thái `- [ ] ... [Status: Chưa kiểm]` để buộc đánh giá từng tiêu chí `CHK001–CHK006`. Quy ước checkbox: `Pass`, `Không áp dụng` và `Fail (ngoại lệ đã phê duyệt)` dùng `[x]`; `Fail` chưa duyệt hoặc `Chưa kiểm` dùng `[ ]` và chặn `/speckit-implement`.
- `speckit-checklist` tự chấm mục vừa sinh. Checklist mặc định là bắt buộc, kể cả file cũ chưa ghi vai trò. Mục bắt buộc còn mở hoặc chưa kiểm chặn trước khi sinh task trong Compact implement và khi đóng feature. Checklist bổ sung chỉ dùng `**Vai trò**: Tham khảo` khi người dùng chọn vai trò đó, kèm việc cần theo dõi nếu đã thống nhất. `requirements.md` luôn bắt buộc. `speckit-clarify` chấm lại các mục bị ảnh hưởng sau khi spec đổi.
- `/speckit-implement` chạy `Validation Commands` và checklist `Verification` của specialist skill rồi sửa ngay, để converge không phải trả về thêm vòng.
- Với `/speckit-analyze` và `/speckit-converge`, khi chạy nối tiếp trong cùng phiên vừa viết plan/code, ưu tiên ủy quyền bước dò lỗi cho subagent chỉ đọc (Claude Code: `general-purpose`; Antigravity: `research`) để tăng tính khách quan.

### Đóng vòng đời tại `/speckit-converge` (Convergence & Closeout)
- **Phải chạy test**: khi 0 gap, chạy `Validation Commands` của `tasks.md`; fail thì thành finding, không đóng. `validate --stage tasks` báo lỗi khi thiếu mục này hoặc còn `[command thật]`.
- **Không dò lại khi không đổi**: `converge-state --save` lưu dấu vân tay ý định, code và artifact thiết kế của feature, gồm `contracts/`, `data-model.md`, `research.md`, `quickstart.md`, `repos.md` và `rollback.md`. Lần sau `UNCHANGED` thì chỉ kiểm tra điều kiện đóng. Nếu review sạch và còn kiểm thử phải chạy ở `[OPS]`, dùng `--save --review-only`. Lần sau `REVIEWED` cho phép dùng lại review, còn kiểm thử phải có kết quả thật trước khi đóng. Tick task, ghi ngoại lệ hoặc bằng chứng không tính là đổi ý định. Plan nhắc repo con mà thiếu `repos.md` thì luôn dò lại.
- **Khi còn gap hoặc vi phạm chuẩn kỹ thuật (`tasks_appended`)**: chỉ append `## Phase N: Convergence` vào cuối `tasks.md`, giữ `Trạng thái: Đang triển khai` để quay lại `/speckit-implement`.
- **Sửa gap nhỏ trong cùng lượt (`/speckit-converge fix`)**: chỉ khi có tối đa 3 gap, không gap nào CRITICAL, và việc sửa không đổi spec, plan, dữ liệu, contract, phân quyền hay cần thao tác vận hành. Sửa một lượt, chạy test, dò lại rồi mới đóng; không commit, push hay chạy `[OPS]`. Còn gap thì dừng ở `tasks_appended`.
- **Specialist review** chạy cùng lượt với dò gap (route qua `flex-using-agent-skills`), lỗi Blocker/High vào chung `tasks.md`.
- **Khi 0 gap nhưng chưa đóng được (`blocked`)**: báo task `[OPS]` còn mở hoặc thiếu bằng chứng, mục checklist bắt buộc còn mở và việc cần xử lý ở §20 nếu có.
- **Khi đóng (`converged`)**:
  1. `validate --stage converge --pre-close` (task, checklist, độ phủ ID, tài liệu) trước khi sửa `spec.md`.
  2. **Spec Reconciliation**: đối chiếu hành vi thực tế, ghi `**Ngày reconcile cuối**` và `**Trạng thái**: Hoàn thành`.
  3. `validate --stage converge --verify-closed` để xác nhận (bắt buộc có `; kiểm thử: pass` ở dòng reconcile); fail thì trả lại trạng thái cũ. Kết quả liệt kê repo trong phạm vi còn thay đổi chưa commit (`UNCOMMITTED`), không tự commit.

### Chế độ Compact

- Sau khi chốt `repos.md`, kiểm tra lại giới hạn Compact. Nếu có hơn hai repo `Edit`, dừng trước khi sinh task hoặc triển khai để người dùng chọn chuyển Full hoặc tách feature.
- `setup-specify`, `setup-plan`, `setup-tasks` dùng template `*-compact.md`; `validate` cảnh báo khi `spec.md`/`tasks.md` vượt ~10.000 ký tự, `plan.md` vượt ~14.000. Lệnh tạo artifact phải rút gọn trước khi báo xong; vẫn vượt vì nội dung cần thiết thì ghi `<!-- Vượt ngưỡng: <lý do> -->` trong file và nêu đề xuất.
- Không cần gọi `speckit-tasks`: `check-prereqs --stage implement` trả `TASKS_MISSING` và `speckit-implement` tự sinh, kiểm tra `tasks.md` rồi code.

### Task vận hành, task được miễn và độ phủ yêu cầu
- `[OPS]`: task cần server, credential, push/deploy, sự cho phép hoặc thao tác tay; gom ở phase `Vận hành`. Gate đóng yêu cầu mỗi task `[OPS]` đã tick có `[Bằng chứng: kết quả, YYYY-MM-DD]` hoặc ngoại lệ đã được duyệt. Lịch sử đã đóng giữ nguyên. Chỉ còn `[OPS]` hoặc task code đang chờ `[OPS]` thì spec chuyển `Chờ vận hành`.
- Viết phụ thuộc trong dòng task theo mẫu `(phụ thuộc T001, T002)`. Validator chặn ID phụ thuộc bị thiếu hoặc vòng phụ thuộc. `status --json` trả `decision.taskIds` khi có task code đủ phụ thuộc. `status --ops` cho biết task nào đang chờ và ID nào bị thiếu. Điều kiện phụ thuộc chỉ xác nhận thứ tự task. Quyết định chạy `[OPS]` vẫn theo gate review và quyền được cấp.
- `status --feature <id> --json` trả `decision` gồm mã, hành động và lý do. Báo cáo dùng quyết định này để hướng dẫn người dùng. Rà code bằng `converge` trước khi chạy `[OPS]` nếu chưa có lượt review đạt cho phiên bản hiện tại. Nếu một `[OPS]` sẵn sàng là điều kiện để tiếp tục code, xử lý việc vận hành đó trước. Dùng `status --ops` để xem task sẵn sàng và phụ thuộc.
- `[Miễn: lý do, người duyệt, ngày]`: kiểm chứng người dùng chấp nhận bỏ; CLI đếm và liệt kê riêng, báo lỗi khi thiếu một trong ba trường.
- ID `MVP`/`FR`/`BR`/`SEC`/`NFR`/`SC` không có trong `tasks.md` bị cảnh báo, và chặn khi đóng (trừ `SC`, vì có thể là KPI sau phát hành). Converge append task cho ID còn thiếu. ID hoãn ghi ở mục `Yêu cầu hoãn`.

## Artifacts sinh ra theo từng feature

```text
specs/
└── 000001-ten-feature/
    ├── spec.md              ← /speckit-specify (Compact | Full)
    ├── repos.md             ← /speckit-plan qua flex-repo-scope (khi chạm repo con)
    ├── plan.md              ← /speckit-plan (Compact nhúng thẳng research/data/quickstart)
    ├── research.md          ← /speckit-plan (chế độ Full — phase 0)
    ├── data-model.md        ← /speckit-plan (chế độ Full — phase 1)
    ├── quickstart.md        ← /speckit-plan (chế độ Full — phase 1)
    ├── contracts/           ← /speckit-plan (chế độ Full / khi có contract riêng)
    ├── tasks.md             ← /speckit-tasks, hoặc /speckit-implement ở Compact (+ /speckit-converge appends)
    ├── converge-state.json  ← /speckit-converge (gitignored)
    └── checklists/
        ├── requirements.md  ← /speckit-specify (bắt buộc)
        └── <domain>.md      ← /speckit-checklist [ux|security|api]

.specify/
├── feature.local.json       ← Con trỏ feature cục bộ (gitignored)
├── feature.json             ← Con trỏ mặc định Spec Kit
└── memory/
    └── constitution.md      ← /speckit-constitution
```
