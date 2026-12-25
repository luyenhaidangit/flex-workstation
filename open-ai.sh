#!/usr/bin/env bash
# Khởi động nhanh các công cụ AI (Codex, Antigravity, Claude Code) tại root flex-workstation.
# Tất cả đều chạy ở mode FULL QUYỀN (không hỏi xác nhận) và dùng cấu hình mặc định của từng công cụ.
# Cách dùng:
#   bash open-ai.sh                       # mở menu lựa chọn tương tác
#   bash open-ai.sh codex [args...]       # mở thẳng Codex CLI
#   bash open-ai.sh agy [args...]         # mở thẳng Antigravity CLI
#   bash open-ai.sh claude [args...]      # mở thẳng Claude Code CLI

set -euo pipefail

WORKSTATION_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

show_help() {
  sed -n '2,8s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"
}

ensure_installed() {
  local bin="$1"
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "!! Không tìm thấy '$bin' trong PATH." >&2
    echo "   Chạy: bash scripts/server/install-ai-tools.sh --tool $bin" >&2
    exit 1
  fi
}

launch_tool() {
  local tool="$1"
  shift

  cd "$WORKSTATION_ROOT"

  case "$tool" in
    codex)
      ensure_installed codex
      echo ">> Workspace: $WORKSTATION_ROOT"
      echo ">> CẢNH BÁO: đang mở 'codex' ở mode FULL QUYỀN (bỏ qua mọi prompt xác nhận)."
      exec codex --dangerously-bypass-approvals-and-sandbox "$@"
      ;;
    agy|antigravity)
      ensure_installed agy
      echo ">> Workspace: $WORKSTATION_ROOT"
      echo ">> CẢNH BÁO: đang mở 'agy' ở mode FULL QUYỀN (bỏ qua mọi prompt xác nhận)."
      exec agy --dangerously-skip-permissions "$@"
      ;;
    claude)
      ensure_installed claude
      echo ">> Workspace: $WORKSTATION_ROOT"
      # Dùng renderer classic để terminal (kể cả qua SSH) tự lo con lăn, bôi đen và copy.
      export CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN=1
      unset CLAUDE_CODE_DISABLE_MOUSE
      if [ "$(id -u)" -eq 0 ]; then
        echo ">> LƯU Ý: đang chạy bằng root nên dùng '--permission-mode auto' (Claude cấm --dangerously-skip-permissions với root)."
        exec claude --permission-mode auto "$@"
      else
        echo ">> CẢNH BÁO: đang mở 'claude' ở mode FULL QUYỀN (bỏ qua mọi prompt xác nhận)."
        exec claude --dangerously-skip-permissions "$@"
      fi
      ;;
    *)
      echo "!! Công cụ không hợp lệ: '$tool' (chỉ nhận codex, agy, claude)." >&2
      exit 2
      ;;
  esac
}

if [ "$#" -gt 0 ]; then
  case "$1" in
    -h|--help)
      show_help
      exit 0
      ;;
    *)
      tool="$1"
      shift
      launch_tool "$tool" "$@"
      ;;
  esac
fi

if [ ! -t 0 ]; then
  echo "!! Không phải terminal tương tác (TTY). Hãy truyền tham số: codex | agy | claude." >&2
  exit 2
fi

echo "Chọn công cụ AI:"
echo "  1) Codex CLI (codex)"
echo "  2) Antigravity CLI (agy)"
echo "  3) Claude Code CLI (claude)"
echo "  0) Thoát"
read -r -p "Lựa chọn [1]: " choice

case "${choice:-1}" in
  1) launch_tool codex ;;
  2) launch_tool agy ;;
  3) launch_tool claude ;;
  0) echo "Đã thoát."; exit 0 ;;
  *)
    echo "!! Lựa chọn không hợp lệ: '$choice'." >&2
    exit 2
    ;;
esac
