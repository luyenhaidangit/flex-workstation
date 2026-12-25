#!/usr/bin/env bash
# flex-workstation / Sync Workspace (Ubuntu/Linux)
# Clone (hoặc pull với --pull) các repo khai báo trong workstation.json, rồi bật git hooks dùng chung
# và tạo symlink .claude/skills để Claude Code đọc .agents/skills.
# Cần: git, python3 (có sẵn trên Ubuntu).
set -euo pipefail

PULL_EXISTING=false
[[ "${1:-}" == "--pull" ]] && PULL_EXISTING=true

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
CONFIG="$ROOT/workstation.json"

ok()   { printf '\033[32m[OK]\033[0m %s\n' "$*"; }
warn() { printf '\033[33m[WARN]\033[0m %s\n' "$*"; }

command -v git >/dev/null     || { echo "Thiếu git: sudo apt install -y git" >&2; exit 1; }
command -v python3 >/dev/null || { echo "Thiếu python3: sudo apt install -y python3" >&2; exit 1; }
[[ -f "$CONFIG" ]] || { echo "Không thấy $CONFIG" >&2; exit 1; }

# Manifest dùng URL HTTPS (chung với Windows). Nếu SSH tới GitHub chạy được, tự đổi HTTPS -> SSH trên máy này.
ssh_out="$(ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new -T git@github.com 2>&1 || true)"
if [[ "$ssh_out" == *"successfully authenticated"* ]]; then
  if [[ "$(git config --global --get url."git@github.com:".insteadOf || true)" != "https://github.com/" ]]; then
    git config --global url."git@github.com:".insteadOf "https://github.com/"
    ok "git config --global url.git@github.com:.insteadOf = https://github.com/"
  fi
else
  warn "SSH tới GitHub chưa xác thực - repo private sẽ cần đăng nhập HTTPS (gh auth login hoặc token)."
fi

echo "==> Syncing declared Git repositories"

DEST_ROOT="$(python3 - "$CONFIG" "$ROOT" <<'PY'
import json, os, sys
cfg = json.load(open(sys.argv[1], encoding="utf-8-sig"))
d = cfg.get("repositories", {}).get("destinationRoot") or "."
print(os.path.normpath(os.path.join(sys.argv[2], d)))
PY
)"
mkdir -p "$DEST_ROOT"

while IFS=$'\t' read -r name url branch; do
  [[ -n "$name" && -n "$url" ]] || { warn "Bỏ qua entry thiếu name hoặc url."; continue; }
  target="$DEST_ROOT/$name"

  if [[ -d "$target/.git" ]]; then
    origin="$(git -C "$target" config --get remote.origin.url 2>/dev/null || true)"
    if [[ -n "$origin" && "$origin" != "$url" ]]; then
      warn "$name đã tồn tại nhưng origin khác. Config: $url; local: $origin"
      continue
    fi
    if $PULL_EXISTING; then
      if [[ -n "$(git -C "$target" status --porcelain)" ]]; then
        warn "$name có thay đổi local - bỏ qua pull: $target"
      elif git -C "$target" fetch --prune origin && git -C "$target" pull --ff-only; then
        ok "$name updated: $target"
      else
        warn "$name pull lỗi. Xử lý thủ công: $target"
      fi
    else
      ok "$name already exists: $target"
    fi
  elif [[ -e "$target" ]]; then
    warn "$target đã tồn tại nhưng không phải Git repo - bỏ qua."
    continue
  else
    echo "Cloning $name..."
    args=()
    [[ -n "$branch" ]] && args=(--branch "$branch")
    if git clone "${args[@]}" "$url" "$target"; then
      ok "$name cloned: $target"
    else
      warn "$name clone lỗi (repo private? cần đăng nhập GitHub bằng token hoặc SSH key)."
      continue
    fi
  fi

  # Hooks: ưu tiên .githooks của chính repo, nếu không thì dùng .githooks của workstation.
  if [[ -d "$target/.githooks" ]]; then
    git -C "$target" config --local core.hooksPath .githooks
  elif [[ -d "$ROOT/.githooks" && "$(dirname "$target")" == "$ROOT" ]]; then
    git -C "$target" config --local core.hooksPath ../.githooks
  fi
done < <(python3 - "$CONFIG" <<'PY'
import json, sys
cfg = json.load(open(sys.argv[1], encoding="utf-8-sig"))
for r in cfg.get("repositories", {}).get("items", []):
    print("\t".join(str(r.get(k) or "") for k in ("name", "url", "branch")))
PY
)

[[ -d "$ROOT/.githooks" ]] && git -C "$ROOT" config core.hooksPath .githooks && ok "workstation hooksPath = .githooks"

# Claude Code chỉ đọc .claude/skills; symlink cả thư mục nên skill mới không cần sync lại.
skills_link="$ROOT/.claude/skills"
if [[ "$skills_link" -ef "$ROOT/.agents/skills" ]]; then
  ok ".claude/skills đã trỏ tới .agents/skills"
elif [[ -e "$skills_link" || -L "$skills_link" ]]; then
  warn "$skills_link đã tồn tại nhưng không trỏ tới .agents/skills - xử lý thủ công."
else
  mkdir -p "$ROOT/.claude"
  ln -s ../.agents/skills "$skills_link"
  ok ".claude/skills -> ../.agents/skills (mở lại Claude Code để nạp skill)"
fi

# Tắt các MCP database chưa có biến FLEX_*_DB_URL trên máy này.
if command -v node >/dev/null; then
  node "$ROOT/scripts/disable-unset-mcp.js" || warn "Không cập nhật được danh sách MCP tắt."
fi

echo "Hoàn tất."
