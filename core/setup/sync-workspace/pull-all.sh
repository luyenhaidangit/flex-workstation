#!/usr/bin/env bash
# flex-workstation / Pull All (Ubuntu/Linux)
# Pull code mới nhất của workstation và mọi repo con đã clone trong workstation.json.
# Không clone repo thiếu (dùng sync-workspace.sh cho việc đó). Repo có thay đổi local sẽ bị bỏ qua.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
CONFIG="$ROOT/workstation.json"

ok()   { printf '\033[32m[OK]\033[0m %s\n' "$*"; }
warn() { printf '\033[33m[WARN]\033[0m %s\n' "$*"; }

command -v git >/dev/null     || { echo "Thiếu git: sudo apt install -y git" >&2; exit 1; }
command -v python3 >/dev/null || { echo "Thiếu python3: sudo apt install -y python3" >&2; exit 1; }
[[ -f "$CONFIG" ]] || { echo "Không thấy $CONFIG" >&2; exit 1; }

failed=0

pull_repo() {
  local name="$1" dir="$2"
  if [[ ! -d "$dir/.git" ]]; then
    warn "$name chưa được clone: $dir (chạy sync-workspace.sh)"
    return
  fi
  if [[ -n "$(git -C "$dir" status --porcelain)" ]]; then
    warn "$name có thay đổi local - bỏ qua pull"
    return
  fi
  if git -C "$dir" fetch --prune origin && git -C "$dir" pull --ff-only; then
    ok "$name updated"
  else
    warn "$name pull lỗi. Xử lý thủ công: $dir"
    failed=$((failed + 1))
  fi
}

DEST_ROOT="$(python3 - "$CONFIG" "$ROOT" <<'PY'
import json, os, sys
cfg = json.load(open(sys.argv[1], encoding="utf-8-sig"))
d = cfg.get("repositories", {}).get("destinationRoot") or "."
print(os.path.normpath(os.path.join(sys.argv[2], d)))
PY
)"

echo "==> Pulling workstation"
pull_repo "flex-workstation" "$ROOT"

echo "==> Pulling child repositories"
while IFS= read -r name; do
  [[ -n "$name" ]] && pull_repo "$name" "$DEST_ROOT/$name"
done < <(python3 - "$CONFIG" <<'PY'
import json, sys
cfg = json.load(open(sys.argv[1], encoding="utf-8-sig"))
for r in cfg.get("repositories", {}).get("items", []):
    if r.get("name"):
        print(r["name"])
PY
)

echo "Hoàn tất. Số repo pull lỗi: $failed"
[[ "$failed" -eq 0 ]]
