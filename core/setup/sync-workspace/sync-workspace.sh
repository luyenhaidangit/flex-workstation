#!/usr/bin/env bash
# flex-workstation / Sync Workspace (Ubuntu/Linux)
# Clone (hoặc pull với --pull) các repo khai báo trong workstation.json, rồi bật git hooks dùng chung.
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
    origin="$(git -C "$target" remote get-url origin 2>/dev/null || true)"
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

echo "Hoàn tất."
