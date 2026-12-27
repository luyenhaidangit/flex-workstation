# Speckit Maintenance

Ghi chú bảo trì Speckit, runtime guidance, CLI kiểm tra tĩnh và constitution cho `flex-workstation`.

## Constitution & Kiến trúc hiện hành

- Constitution hiện ở version `1.6.2` (chi tiết §2, §5, §6 và §9–§11 ở `.specify/memory/constitution-reference.md`, lịch sử tại `.specify/memory/constitution-history.md`): hỗ trợ phân tầng `Light Track` / `Compact Spec Track` / `Full Spec Track`, Specialist Skill Gate hai pha qua `flex-using-agent-skills`, kiểm tra tĩnh đa nền tảng qua `scripts/speckit-cli.js`, và quy trình Closeout khép kín ngay trong nhánh `converged` của `speckit-converge`.
- Ba runtime (Codex `$speckit-*`, Antigravity `/speckit-*`, Claude Code `/speckit-*`) dùng chung source `.agents/skills/`.
- `speckit-specify` bật model-invocation (không đặt `disable-model-invocation: true`) để nhận yêu cầu tạo feature bằng ngôn ngữ tự nhiên; 10 skill `speckit-*` còn lại giữ `disable-model-invocation: true` để khóa cứng cơ chế user-gated giữa các bước.

## Quy ước bảo trì

- Khi thay đổi hành vi Speckit, template hoặc runtime guidance, đồng bộ `core/speckit/` và chạy các lệnh kiểm tra cơ học:
  - `node scripts/validate-skills.js` (kiểm tra frontmatter, routing table, độ dài dòng, `HARD STOP` và `ACTIVE_FEATURE_DIRECTORY` cho cả `flex-*` lẫn `speckit-*`).
  - `node --test tests/speckit.test.js` (gate và validator của `speckit-cli.js`).
  - `powershell -NoProfile -File scripts/test-antigravity-runtime.ps1` (hoặc `pwsh` nếu có).
- Mọi thao tác giải quyết đường dẫn feature, khởi tạo spec (`setup-specify`), đọc `.specify/extensions.yml` (`HOOKS`), kiểm tra điều kiện tiên quyết (`check-prereqs`, `setup-plan`, `setup-tasks`) và kiểm tra tĩnh (`validate`) ưu tiên gọi `node scripts/speckit-cli.js` (thuần Node stdlib, chạy giống hệt nhau trên Windows local và Linux Cloud container `CLAUDE_CODE_REMOTE=true`).
- Cách xử lý hook khi `.specify/extensions.yml` có khai báo nằm ở `core/speckit/extension-hooks.md`; skill chỉ giữ một dòng trỏ tới.
- Áp dụng [mẫu báo cáo cuối](completion-report.md) cho mọi lệnh Speckit. Mỗi skill bổ sung nội dung và bằng chứng cần báo ở bước của mình.
- Khi đổi gate hoặc thứ tự lệnh, kiểm tra cả `check-prereqs`, quyết định từ `status --json` và báo cáo của skill tương ứng. Giữ tương thích trường `next` khi bổ sung nội dung trong `decision`.
- Thêm cờ hoặc lệnh con cho `speckit-cli.js` thì khai báo trong `scripts/speckit-args.js`; cờ không khai báo bị từ chối.
- Khi rút gọn skill `speckit-*`, đối chiếu mọi điểm dừng, câu bắt buộc và lệnh CLI với bản trước. Tổng 8 skill vòng đời chính (specify, clarify, plan, tasks, analyze, implement, converge, docbiz) giữ dưới 68.200 byte.
- Nhãn có cú pháp thật trong template (như `[OPS]`) phải nằm trong `TEMPLATE_SYNTAX` của `scripts/validate-speckit-artifact.js`, nếu không sẽ bị báo là placeholder chưa điền.
- Các file `.specify/scripts/powershell/*.ps1` vẫn được giữ lại cho mục đích tương thích ngược với Spec Kit upstream / script bootstrap Windows; các skill `speckit-*` không gọi trực tiếp các script PowerShell này.
- Không để biến môi trường `SPECIFY_FEATURE_DIRECTORY` ghi đè ngược vào `.specify/feature.json`; khi cần ghim cục bộ cho từng máy/phiên, dùng `.specify/feature.local.json` (đã gitignore, qua cờ `--pin`).
- Giữ `.specify/templates/*.md` tinh gọn (chỉ chứa khung output và comment nhắc ngắn); quy tắc hướng dẫn dài và ví dụ mẫu cho AI phải đặt trong thư mục `references/` của skill tương ứng (như `.agents/skills/speckit-tasks/references/task-generation-rules.md` và `.agents/skills/speckit-checklist/references/domain-examples.md`).
- Trong `requirements-template.md`, giữ mặc định `- [ ] ... [Status: Chưa kiểm]` để `speckit-cli.js validate --stage specify` phát hiện được trường hợp AI bỏ sót không chấm từng mục `CHK###`.
- `speckit-implement` chỉ đặt `Trạng thái: Đang triển khai` hoặc `Chờ vận hành`; việc chuyển sang `Trạng thái: Hoàn thành` và ghi `Ngày reconcile cuối` thuộc độc quyền nhánh `converged` của `speckit-converge` sau khi đã pass Specialist Review và `speckit-cli.js validate --stage converge --pre-close`, rồi xác nhận bằng `--verify-closed`.
- Không sửa nát nội dung tiếng Anh của các skill gốc trong `.agents/skills/speckit-*` chỉ để dịch câu chữ sang tiếng Việt; quy tắc xuất bảng báo cáo/câu hỏi tiếng Việt được điều phối tập trung từ `AGENTS.md`.
- Khi upgrade `specify-cli` / Spec Kit upstream: không nhận tự động file đè lên `.agents/skills/` hoặc `.specify/templates/`. Diff thủ công với `.specify/integrations/claude.manifest.json` và `.specify/integrations/speckit.manifest.json` (xem `scripts/migrate-speckit-antigravity.ps1` cho danh sách `$protectedPaths` cần bảo toàn — bổ sung giữ `scripts/speckit-cli.js`, `scripts/speckit-args.js`, `scripts/speckit-converge-state.js`, `scripts/speckit-status.js`, `scripts/speckit-task-list.js`, `.specify/templates/*-compact.md`, `scripts/validate-speckit-artifact.js`, `.agents/skills/speckit-tasks/references/`, `.agents/skills/speckit-docbiz/references/` và `.agents/skills/speckit-checklist/references/`).
