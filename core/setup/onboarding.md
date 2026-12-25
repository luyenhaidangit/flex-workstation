# Onboarding workstation

Tài liệu này hướng dẫn bootstrap `flex-workstation` trên Windows.

## Cấu trúc workspace

Các repository project Flex được clone vào trong workstation root khi chạy sync. Đây là các Git repo độc lập và được ignore bởi Git của workstation:

```text
flex-workstation\
|-- flex-auth-service\
|-- flex-api-gateway\
|-- flex-microfrontend\
|-- flex-environment\
+-- ...
```

## Bật Git hook thủ công

Nếu cần cài pre-commit hook dùng chung mà không chạy bootstrap, chạy `git config core.hooksPath .githooks` tại workstation root.

## Chạy bootstrap

Double-click:

```text
core\setup\sync-workspace\SYNC_WORKSPACE.cmd
```

Hoặc chạy thủ công từ thư mục `flex-workstation`:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\bootstrap.ps1
```

Trên Ubuntu/Linux, chạy script để clone repo, bật git hooks và tạo symlink `.claude/skills` cho Claude Code (không cài tool, không cấu hình WSL):

```bash
bash core/setup/sync-workspace/sync-workspace.sh          # clone repo còn thiếu
bash core/setup/sync-workspace/sync-workspace.sh --pull   # clone và pull repo đã có
bash core/setup/sync-workspace/pull-all.sh                # pull workstation + mọi repo con đã clone
```

`sync-workspace.sh` cũng tắt các MCP database trong `.mcp.json` còn thiếu biến `FLEX_*_DB_URL` bằng cách ghi `disabledMcpjsonServers` vào `.claude/settings.local.json`. Muốn dùng lại: đặt biến, cài `npx`, rồi xóa tên server khỏi danh sách đó.

Quy ước: khi nói "pull" mà không nêu repo cụ thể, nghĩa là pull toàn bộ code mới nhất của workstation và mọi repo con (chạy `pull-all.sh`). Script dùng `git fetch --prune` + `git pull --ff-only`, bỏ qua repo có thay đổi local hoặc chưa clone, và trả exit code khác 0 nếu có repo pull lỗi.

Cần `git` và `python3`. Repo private cần SSH key đã thêm vào GitHub: nếu `ssh -T git@github.com` xác thực được, script tự đặt `git config --global url."git@github.com:".insteadOf "https://github.com/"` để clone/pull qua SSH mà không phải đổi URL HTTPS trong `workstation.json` (dùng chung với Windows). Nếu chưa có SSH key, đăng nhập HTTPS bằng `gh auth login` hoặc token.

Bootstrap kiểm tra `git`, VS Code CLI `code` và `winget`; tự động cấu hình UTF-8 cho PowerShell profile và tệp toàn cục `%USERPROFILE%\.wslconfig` (`localhostForwarding=false`) trên Windows; sau đó clone sub-repos và cài tool:

Bootstrap đọc `workstation.json`, clone các repo còn thiếu vào workstation root, và cập nhật repo đã tồn tại bằng `git fetch --prune` + `git pull --ff-only`. Nếu repo có local changes, origin khác cấu hình hoặc đang ở detached HEAD, bootstrap cảnh báo và bỏ qua repo đó để tránh ghi đè thay đổi cục bộ.

`.claude/settings.local.json` được giữ nguyên nếu đã tồn tại vì đây là cấu hình local theo máy/người dùng.

Bootstrap cũng kiểm tra/cài `ccusage`, `rtk`, Antigravity CLI `agy`, `uv`, `specify-cli` và Claude Code khi cần. Bootstrap không cài hoặc đồng bộ Flex skill vào thư mục user-local; skill được dùng trực tiếp từ project. Với workspace mới, bootstrap chạy `specify init . --integration agy --script ps` để khởi tạo Spec Kit. Dùng `-SkipAntigravityInstall`, `-SkipCcusageInstall`, `-SkipRtkInstall`, `-SkipRtkInit`, `-SkipSpecifyInstall`, `-SkipSpecifyInit` hoặc `-UseWinget` khi cần kiểm soát các bước này.

Với workspace đã có `.specify/`, bootstrap không tự migration để tránh ghi đè tùy biến. Sau khi worktree sạch, chạy tường minh:

```powershell
.\scripts\migrate-speckit-antigravity.ps1
```

Script kiểm tra `agy`, backup tạm các skill/template/runtime tùy biến, chuyển integration mặc định sang `agy`, rồi khôi phục các artifact đã bảo vệ. Chạy `agy` lần đầu trong terminal để hoàn tất Google sign-in nếu được yêu cầu.

Sau migration, kiểm tra tĩnh runtime và skill source:

```powershell
.\scripts\test-antigravity-runtime.ps1 -RequireCli
```

## Truy cập SSH của AI tới server dev

Để AI chẩn đoán server dev (skill `flex-prod-troubleshooting`), mỗi máy cần một key riêng và alias `flex-prod-app` trong `~/.ssh/config`. Script làm phần phía máy local và có thể chạy lại bất cứ lúc nào để chuẩn hóa nếu cấu hình bị lệch:

1. Copy `scripts\windows\prod-access.env.example` thành `.local\prod-access.env` (thư mục `.local` đã gitignore) rồi điền `PROD_HOST`, `PROD_PORT`, `PROD_USER`. Không ghi mật khẩu vào file này.
2. Chạy `scripts\windows\SETUP_PROD_ACCESS.cmd`: tạo key `flex_prod_agent`, ghi block alias do script quản lý và in lệnh nạp public key.
3. Tự đăng nhập server và chạy các lệnh script in ra để nạp public key (script không đăng nhập thay bạn và không dùng mật khẩu).
4. Kiểm tra: `scripts\windows\SETUP_PROD_ACCESS.cmd -Check` (exit 1 nếu còn thiếu hoặc lệch).

Ưu tiên `PROD_USER` ít quyền (không `sudo`); chỉ dùng `root` tạm thời. Mỗi người dùng key riêng, không chia sẻ key.

## Cấu hình agent

| Công cụ | File cấu hình | Ghi chú |
| --- | --- | --- |
| Claude Code | `.claude/settings.json` | Cấu hình model và permissions dùng chung. |
| Claude Code | `.claude/settings.local.json` | Thiết lập local theo máy/người dùng. |
| Codex CLI | `.codex/config.toml` | Cấu hình model, approval policy và sandbox. |
| Codex | `AGENTS.md`, `.agents/` | Context và resource runtime cho Codex. |
| Antigravity IDE/CLI | `AGENTS.md`, `.agents/skills/` | Context chung và slash skill `/speckit-*`. |

Skill Speckit dùng chung có source runtime tại `.agents/skills/`; bootstrap chuyển các đường dẫn tương ứng trong `.claude/skills/` thành junction để Claude Code và Codex đọc cùng một bản. Không có Flex skill nào được cài hoặc đồng bộ vào thư mục global của Claude Code hay Codex.

## Cấu hình workstation

Danh sách repo được clone khi sync nằm ở `workstation.json`, trong `repositories.items`. Thêm repo mới bằng cách bổ sung entry:

```json
{
  "name": "ten-repo",
  "url": "https://github.com/org/ten-repo.git",
  "branch": "main"
}
```

Trường `branch` là tùy chọn. Không đưa token hoặc credential vào URL trong manifest. Danh sách đầy đủ các trường (gồm `scope` và `cloudEnabled`) nằm ở [workstation-manifest.md](workstation-manifest.md).

## Mở workstation và coding agent

- `OPEN_VSCODE.cmd`: mở workstation root trong VS Code.
- `OPEN_CLAUDE.cmd`: mở Claude Code tại workstation root với `--dangerously-skip-permissions`; chỉ dùng trong workstation tin cậy.
- `OPEN_CODEX.cmd`: mở Codex tại workstation root; hành vi CLI lấy từ `.codex/config.toml`.
- `OPEN_ANTIGRAVITY.cmd`: mở Antigravity CLI tại workstation root với permission prompt mặc định.

Trong Antigravity, gọi `/skills` để xác nhận skill source đã được nạp, sau đó dùng `/speckit-specify`, `/speckit-plan` và các bước kế tiếp. Không dùng workflow tự chạy toàn bộ Speckit: từng gate vẫn cần được người dùng gọi tường minh.

## Troubleshooting

- Nếu `code`, `agy`, `claude` hoặc `codex` chưa có trong PATH, cài công cụ tương ứng và mở terminal mới.
- Với cấu hình local theo máy/người dùng, sửa trực tiếp `.claude/settings.local.json`.
