# flex-workstation

`flex-workstation` là workspace điều phối: quản lý tài liệu, bootstrap, skill source và cấu hình AI tooling dùng chung cho các project Flex.

## Mục đích

- Tập trung tài liệu định hướng cho các project trong cùng workspace.
- Cung cấp entrypoint Windows để bootstrap và mở workspace.
- Lưu skill source dùng chung trong `.agents/skills/`.

## Cấu trúc chính

```text
flex-workstation/
├── docs/            # Tài liệu workspace
├── scripts/         # Bootstrap và tooling scripts
├── .agents/         # Skill source chung cho Codex, Antigravity và Claude Code
├── .claude/         # Cấu hình Claude Code
├── .codex/          # Cấu hình Codex CLI
├── workstation.json # Manifest repo được clone khi bootstrap
├── CLAUDE.md        # Context cho Claude Code
├── AGENTS.md        # Context cho Codex agent
└── <repo-con>/      # Repo con độc lập, ignore bởi Git của workstation
```

## Khởi tạo nhanh

Double-click `core/setup/sync-workspace/SYNC_WORKSPACE.cmd` để chạy bootstrap. Script sẽ:

- Cấu hình mã hóa UTF-8 cho PowerShell và tự động thiết lập toàn cục `%USERPROFILE%\.wslconfig` (`localhostForwarding=false`) cho WSL2 trên Windows.
- Đọc `workstation.json` và clone repo còn thiếu vào `flex-workstation/`.
- Cập nhật repo đã có bằng `git fetch --prune` + `git pull --ff-only`.
- Kiểm tra và cài Antigravity CLI `agy`, Claude Code, `ccusage`, `rtk`, `uv` và `specify-cli` nếu thiếu.

Trên Ubuntu/Linux, chạy `bash core/setup/sync-workspace/sync-workspace.sh` (thêm `--pull` để cập nhật repo đã có). Script này clone/pull repo, bật git hooks và tạo symlink `.claude/skills` cho Claude Code, không cài tool.

Repo đang có local changes, origin khác cấu hình hoặc đang ở detached HEAD sẽ được cảnh báo và bỏ qua. Sau khi sync xong, dùng `OPEN_VSCODE.cmd`, `OPEN_ANTIGRAVITY.cmd`, `OPEN_CLAUDE.cmd` hoặc `OPEN_CODEX.cmd` theo nhu cầu.

## Entrypoint Windows

| File | Mục đích |
| --- | --- |
| `core/setup/sync-workspace/SYNC_WORKSPACE.cmd` | Bootstrap: clone/pull repos trong manifest và cài tool |
| `OPEN_VSCODE.cmd` | Mở workstation trong VS Code |
| `OPEN_CLAUDE.cmd` | Mở Claude Code với `--dangerously-skip-permissions` |
| `OPEN_CODEX.cmd` | Mở Codex |
| `OPEN_ANTIGRAVITY.cmd` | Mở Antigravity CLI với permission prompt mặc định |

## Cấu hình coding agent

| Công cụ | Runtime config |
| --- | --- |
| Claude Code | `.claude/`, `CLAUDE.md` |
| Codex agent | `.agents/`, `AGENTS.md` |
| Codex CLI | `.codex/` |
| Antigravity IDE/CLI | `.agents/skills/`, `AGENTS.md` |

## Cấu hình workstation

Khai báo repo cần có trong workspace tại `workstation.json`:

- `repositories.items[].name`: tên thư mục local.
- `repositories.items[].url`: Git remote URL.
- `repositories.items[].branch`: nhánh cần clone, tùy chọn.
- `repositories.items[].cloudEnabled`: `false` để tắt repo trong cloud session, tùy chọn (mặc định `true`).
- `repositories.items[].preload`: `true` để nạp sẵn repo lõi ở cloud session, tùy chọn (mặc định `false`).

Chi tiết từng trường xem [core/setup/workstation-manifest.md](core/setup/workstation-manifest.md).

## Tài liệu

- [CLAUDE.md](CLAUDE.md): quy ước khi làm việc trong `flex-workstation`.
- `node scripts/speckit-cli.js status` (`--all` gồm cả feature đã đóng): theo dõi spec Speckit đang chạy song song.
- [core/setup/onboarding.md](core/setup/onboarding.md): bootstrap máy mới và cách mở workspace.
- [core/architecture/system-map.md](core/architecture/system-map.md): bản đồ workspace, runtime AI tooling và tổng quan kiến trúc hệ thống.
- [docs/architecture/liquibase-sql-first.md](docs/architecture/liquibase-sql-first.md): quy ước triển khai PostgreSQL/pgvector bằng Liquibase SQL-first trong `flex-database`.
- [core/speckit/workflow.md](core/speckit/workflow.md): luồng sử dụng Speckit.
- [core/speckit/template-guidelines.md](core/speckit/template-guidelines.md): quy ước thiết kế và bảo trì template Speckit.
- [core/speckit/maintenance.md](core/speckit/maintenance.md): ghi chú bảo trì Speckit/runtime.
