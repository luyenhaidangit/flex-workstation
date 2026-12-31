# AGENTS.md

`flex-workstation` là workspace điều phối cho nhóm project Flex: tài liệu, bootstrap, skill source và cấu hình AI tooling. Các repo project được clone vào trong project root này dưới dạng Git repo độc lập (xem `workstation.json`).

## Ngôn ngữ & Văn phong kỹ thuật

- Dùng tiếng Việt có dấu trong trả lời, tài liệu và ghi chú; mọi văn bản hiển thị cho người dùng (kể cả thông báo routing và lời dẫn giữa các lần gọi tool) đều bằng tiếng Việt có dấu.
- Giữ nguyên tên file, thư mục, command, package, API, framework, tên skill và thuật ngữ kỹ thuật bằng English khi đó là định danh kỹ thuật; dùng đúng một thuật ngữ cho một khái niệm.
- **Kết luận trước (BLUF):** đi thẳng vào câu trả lời, kết luận, lệnh hoặc code ở ngay đầu; bỏ lời chào, lời khen, câu rào đón và đoạn tóm tắt lặp lại.
- **Không dùng AI slop:** tránh tính từ quảng cáo rỗng (*mạnh mẽ, toàn diện, liền mạch, tối ưu vượt trội*); thay bằng hành vi cụ thể, số liệu thực đo hoặc trade-off.
- **Tách bạch độ chắc chắn:** phân biệt rõ **đã xác minh** (kèm file/dòng/lệnh đã chạy), **giả định/suy luận**, và **chưa kiểm chứng** — không gộp thành khẳng định.
- **Trình bày quét nhanh:** ưu tiên bảng so sánh, bullet ngắn (1 ý/dòng), code/diff và đường dẫn chính xác thay cho đoạn văn dài; độ dài tỷ lệ với độ phức tạp của câu hỏi.

## Nguyên tắc làm việc

### Nghĩ trước khi thực hiện
- Nêu rõ giả định trước khi bắt đầu. Nếu không chắc, hỏi — đừng tự suy đoán im lặng.
- Nếu có điều chưa rõ, dừng lại, nêu tên cụ thể điểm mù đó, rồi mới hỏi.
- Nếu có nhiều cách hiểu, trình bày các lựa chọn; không tự chọn mà không thông báo.
- Nếu có cách đơn giản hơn, nói ra. Phản biện khi có lý.
- Hiện trạng hệ thống Flex (Nginx, Docker Compose, TLS, deploy...) phải lấy từ repo/config thực tế theo `scope` trong `workstation.json`, không suy ra từ mô tả skill hay kiến thức chung. Chưa đọc được thì nói rõ là chưa xác minh và đi đọc, không đoán rồi hỏi ngược người dùng. Kết luận âm tính ("chưa cài", "chưa có") phải dựa trên lệnh kiểm tra đúng đã chạy; chưa chạy thì chạy rồi mới báo.
- Sau bước phụ trợ (nạp repo, cài tool...) quay lại trả lời câu hỏi gốc, không hỏi "làm gì tiếp".
- Tin nhắn chỉ trỏ bằng đại từ hoặc vị trí ("như sau", "bên dưới", "file này") mà không đính kèm nội dung: hỏi lại một dòng trước khi dựng phương án. Nếu chủ đề gọi tên được và thuộc hệ thống Flex (WAF, Nginx, Compose...), đọc repo thực tế, nêu giả định rồi làm, không hỏi lại.
- Yêu cầu "review", "xem có cần cải tiến gì không" hoặc tương tự chỉ là phân tích: trình bày findings/đề xuất rồi dừng, kết thúc bằng câu hỏi "Bạn muốn áp dụng những điểm nào?"; không tự sửa file.
- Luôn hỏi trước khi: thêm/xóa/đổi `branch` hoặc `url` trong `workstation.json`, sửa `hooks`/`permissions` trong `.claude/settings.json`, hoặc sửa một skill dùng chung ảnh hưởng nhiều repo con — vì tác động vượt ra ngoài phạm vi 1 file đang sửa.

### Đơn giản là ưu tiên
- Trước khi thêm logic mới, tìm hành vi tương tự trong repo và kiểm tra khả năng tái sử dụng hoặc mở rộng.
- Chỉ viết code đủ giải quyết yêu cầu. Không thêm tính năng suy đoán.
- Không tạo abstraction cho code chỉ dùng một lần.
- Không thêm flexibility hay configurability chưa được yêu cầu.
- Không viết error handling cho tình huống không thể xảy ra.
- Người dùng đã chọn hoặc từ chối một biện pháp (ví dụ qua `AskUserQuestion`) thì không đưa lại biện pháp đó vào code, comment hay tài liệu dưới dạng bước bắt buộc; chỉ nêu rủi ro còn lại một lần.
- Nếu nhận ra output của mình có thể rút gọn đáng kể, viết lại — không để lại code thừa.

### Thay đổi phẫu thuật
- Chỉ sửa những gì cần. Không "cải thiện" code, comment, hay format không liên quan.
- Khi sửa prompt, skill hoặc template, chỉ thay đổi phần cần thiết; tránh lặp/mâu thuẫn và kiểm tra trực tiếp phần đã sửa.
- Giữ nguyên style hiện có dù có thể làm khác.
- Nếu phát hiện dead code không liên quan, nhắc — không tự xóa.
- Xóa import/biến/hàm mà **chính thay đổi của mình** làm thừa, không xóa dead code từ trước.
- Kiểm tra: mỗi dòng thay đổi phải trace trực tiếp đến yêu cầu của người dùng.

### Thực thi hướng mục tiêu
- Với task nhiều bước, nêu plan ngắn trước khi làm: `1. [Bước] → kiểm tra: [cách]`
- Định nghĩa tiêu chí thành công rõ ràng trước khi bắt đầu thực hiện.
- Biến yêu cầu mơ hồ thành goal có thể verify: "thêm validation" → "test case X phải pass". Tiêu chí yếu ("làm cho nó chạy") cần hỏi lại trước khi bắt đầu.
- Sau mỗi yêu cầu đã hoàn thành, rà soát nhanh diễn biến để tìm điểm context gây sai lệch hoặc thiếu sót; chỉ đề xuất cải tiến cụ thể khi có bằng chứng, không tự sửa context ngoài phạm vi được yêu cầu.
- Khi người dùng yêu cầu **"cải tiến context"**, rà soát và cập nhật trọn bộ harness liên quan: `AGENTS.md`/`CLAUDE.md`/`.claude/rules/` của các repo bị ảnh hưởng, skill dùng chung (`.agents/skills/`), tài liệu vận hành (`docs/`/`README.md`), `BACKLOG.md` (nếu có mục hoãn) và validator/test tự động; vẫn hỏi trước khi sửa `workstation.json` hoặc `.claude/settings.json`.

## Skill routing bắt buộc

Trước mọi task liên quan đến file trong workspace: nạp `flex-using-agent-skills`, in khối `Kết quả định tuyến` đúng mẫu trước mọi tool call khác (kể cả khi định hỏi lại người dùng), rồi nạp từng skill đã chọn. Lời dẫn không thay thế khối này.

- Không chọn thẳng domain skill, bỏ qua router. Router ưu tiên hơn skill của plugin hoặc tài khoản; khi trùng chức năng, dùng bản `flex-*` của repo.
- Người dùng gõ trực tiếp lệnh `speckit-*`: lệnh đó chính là kết quả định tuyến. Không nạp router, chỉ in khối (`Primary`: lệnh đó, `Additional`: none, `Lý do`, `Cần định tuyến lại`: không); router chỉ nạp khi lệnh yêu cầu chọn specialist skill.
- Không có skill phù hợp: thông báo cho người dùng rồi tiếp tục theo instruction chung.

## Speckit Workflow (Spec-Before-Code)

Mọi tính năng bắt đầu bằng spec nghiệp vụ trước khi có bất kỳ implementation nào.

### Phân loại task (trước bước 1)

- **Light Track** — bug nhỏ đã có test, hoặc refactor không đổi hành vi: làm trực tiếp kèm test (bug: viết test tái hiện trước; refactor: giữ test hiện có xanh), không cần Speckit. Nếu trong lúc làm phát hiện phải đổi hành vi nghiệp vụ, dừng lại và chuyển sang Spec Track.
- **Compact Spec Track** — feature nhỏ–vừa sửa tối đa 2 repo, không đổi DB schema dùng chung, không tạo breaking public contract: đi Speckit với `Chế độ Spec: Compact` (nhúng thẳng research, entity và quickstart vào `plan.md`, không sinh file phụ rời rạc).
- **Full Spec Track** — feature lớn, sửa từ 3 repo, có DB migration hoặc thay đổi domain/public contract quan trọng: đi Speckit đầy đủ kèm trọn bộ artifact Phase 0/1.
- Chưa rõ thuộc track nào: hỏi người dùng, không tự chọn.

### Cú pháp & vòng đời

- Codex gọi `$speckit-<command>`; Antigravity IDE/CLI và Claude Code gọi `/speckit-<command>`. Không tạo workflow tự chạy toàn bộ vòng đời.
- `Full`: `specify` → (`clarify`) → (`checklist`) → `plan` → `tasks` → (`analyze`) → `implement` → `converge`. `Compact`: `specify` → `plan` → `implement` → `converge`. Nếu §20 của spec là `CẦN CẬP NHẬT` thì chạy `docbiz` trước `converge`. Chi tiết: `core/speckit/workflow.md`.
- Báo cáo cuối và câu hỏi tương tác của Speckit dùng tiếng Việt có dấu. Áp dụng mẫu tại `core/speckit/completion-report.md`.
- Khi cần xác định bước tiếp theo của feature, ưu tiên quyết định từ `node scripts/speckit-cli.js status --feature <id> --json` và đối chiếu lỗi phát sinh trong lượt hiện tại.

### Gate bắt buộc giữa các bước

**Mỗi lệnh Speckit là một bước riêng biệt do người dùng chủ động gọi.**

- Không tự chuyển sang bước tiếp theo — "Suggested next step" chỉ là thông tin, không tự thực thi. Ngoại lệ duy nhất: `speckit-implement` tự sinh `tasks.md` cho spec `Compact` rồi code tiếp.
- `speckit-implement` chỉ chạy khi được gọi trực tiếp. `/speckit-converge fix` cho phép sửa gap nhỏ ngay trong đúng lần gọi đó; không có `fix` thì converge không sửa code.
- "Implement X" hay "thực hiện X" thuộc Spec Track chỉ tương đương bước 1 (`speckit-specify`), không phải toàn pipeline.
- Trạng thái spec: `Bản nháp` → `Đang triển khai` → `Chờ vận hành` (chỉ còn task `[OPS]` hoặc task code đang chờ `[OPS]`) → `Hoàn thành`.
- Spec của feature đã `Hoàn thành` hoặc `Lưu trữ` là lịch sử; nguồn sự thật là code, test và `docs/business`. Khi spec mâu thuẫn với chúng, tin code/test/docs và báo lệch, không làm theo spec.

## Môi trường chạy (Runtime)

- **Máy trạm local (Windows)**: chỉ dùng để soạn code, chạy build/test tĩnh cục bộ (`.NET`, `Node`, `PowerShell`/WSL bash) và điều phối AI; **không dùng Docker Desktop** và không dựng container, database hay cluster Kubernetes cục bộ — không hướng dẫn người dùng bật Docker Desktop trên máy dev.
- **Server từ xa (Ubuntu VPS)**: toàn bộ container và service của hệ thống chạy trên server Linux từ xa bằng Docker, Docker Compose (`flex-environment`: Nginx, Jenkins, OpenBao, Portainer, tools...) và Kubernetes/k3s (`flex-k8s`: PostgreSQL `flex_core`, Argo CD, các service ứng dụng).
- **Truy cập & bảo mật địa chỉ**: IP, cổng và tài khoản SSH của server chỉ lưu trong `~/.ssh/config` trên máy người vận hành qua alias `flex-prod-*` (ví dụ `flex-prod-app`), không ghi IP/user/port thật vào repo hay tài liệu. Chẩn đoán sự cố từ xa đi qua `flex-prod-troubleshooting` (read-only trước); thay đổi hạ tầng/deploy đi qua Git, CI/CD (`flex-jenkins`, GitHub Actions, Argo CD) hoặc xác nhận tường minh theo `flex-devops-engineering`.

## Tooling & Verify Commands

```bash
node scripts/validate-skills.js        # Kiểm tra cấu trúc toàn bộ catalog skills
node --test tests/*.test.js            # Chạy unit test cho hooks, validators, JSON configs và Speckit CLI
git config core.hooksPath .githooks    # Bật pre-commit hook dùng chung (chạy 1 lần hoặc qua SYNC_WORKSPACE.cmd)
```

| Tool | Mục đích |
| --- | --- |
| `codex` | Codex CLI — chạy tại workstation root qua `OPEN_CODEX.cmd` |
| `rtk` | Proxy CLI giảm token output, chỉ cài trên Windows; đọc `tooling/RTK.md` trước khi gọi trực tiếp |
| `node scripts/speckit-cli.js` | Liệt kê feature đang mở kèm lệnh kế tiếp (`status`), task vận hành chờ chạy (`status --ops`), lưu trữ feature đã ngừng theo quyết định của người dùng (`archive`), chọn feature (`--feature`) và kiểm tra gate/artifact |
| `core/setup/sync-workspace/SYNC_WORKSPACE.cmd` | Bootstrap: clone/pull repos trong manifest, cài tool, sync skill junctions và `.githooks` |
| `core/setup/sync-workspace/sync-workspace.sh` | Ubuntu/Linux: clone/pull repos trong manifest, bật `.githooks`, tạo symlink `.claude/skills` và tắt MCP thiếu biến môi trường (`--pull` để cập nhật); không cài tool |
| `core/setup/sync-workspace/pull-all.sh` | Ubuntu/Linux: pull code mới nhất của workstation và mọi repo con đã clone. Khi người dùng nói "pull" (không nêu repo cụ thể) nghĩa là chạy script này |

## Quy tắc làm việc

- Không đưa token, mật khẩu, khóa API, connection string hoặc thông tin nhạy cảm vào repo. Claude hook kiểm tra các mẫu secret trên Write/Edit và lệnh commit; `.githooks/pre-commit` kiểm tra staged diff khi hook được cài và có Node. Các kiểm tra theo mẫu không bảo đảm phát hiện mọi secret.
- Không tạo submodule/subtree hoặc liên kết version giữa repo nếu người dùng chưa yêu cầu rõ.
- Không sửa mã nguồn project con khi yêu cầu chỉ thuộc workstation.
- Không xóa hoặc revert thay đổi hiện có nếu không chắc đó là thay đổi do mình tạo.
- Khi thay đổi hành vi Speckit/template/runtime, cập nhật tài liệu tương ứng trong `core/speckit/`.
- Khi thay đổi onboarding hoặc cấu trúc workspace, cập nhật `core/setup/onboarding.md` hoặc `core/architecture/system-map.md`.
- Với API service, `flex.postman_collection.json` là nơi duy trì collection và luồng gọi API; chỉ cập nhật Swashbuckle/OpenAPI source khi phạm vi yêu cầu là Swagger UI hoặc OpenAPI document.

## Source-of-truth

| Loại | Vị trí |
| --- | --- |
| Tài liệu workstation | `core/` (vận hành, Speckit), `docs/` (nghiệp vụ, kiến trúc) |
| Skill dùng chung | `.agents/skills/<skill-name>/SKILL.md` (`.claude/skills` là junction) |
| Runtime config | `AGENTS.md`, `CLAUDE.md`, `.claude/`, `.agents/`, `.codex/` |
