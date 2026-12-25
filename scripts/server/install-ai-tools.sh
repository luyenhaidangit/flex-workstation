#!/usr/bin/env bash
# Cài đặt và kiểm tra bộ công cụ AI (Antigravity CLI `agy`, Codex CLI `codex`, Claude Code CLI `claude`) trên máy chủ Ubuntu (x86_64 / arm64).
# Đồng thời cài nodejs (gói Ubuntu) nếu thiếu: hook trong .claude/settings.json và .githooks/pre-commit cần `node`.
# Cách dùng:
#   bash scripts/server/install-ai-tools.sh            # interactive (TTY): hiện menu lựa chọn; non-interactive: cài tất cả
#   bash scripts/server/install-ai-tools.sh --check    # chỉ kiểm tra, không thay đổi gì (exit 1 nếu còn thiếu)
#   bash scripts/server/install-ai-tools.sh --force    # xóa binary công cụ AI hiện tại và cài lại bản mới nhất
#   bash scripts/server/install-ai-tools.sh --tool agy|codex|claude|all  # chỉ kiểm tra/cài một công cụ hoặc tất cả
# Biến môi trường tùy chọn:
#   AGY_INSTALL_DIR    Thư mục đặt binary agy (mặc định: ~/.local/bin của user đích)
#   AGY_INSTALL_URL    URL script cài đặt Antigravity CLI chính thức (mặc định: https://antigravity.google/cli/install.sh)
#   AGY_LINK_PATH      Symlink để gõ 'agy' ngay không cần cấu hình PATH (mặc định: /usr/local/bin/agy)
#   CODEX_INSTALL_URL  URL script cài đặt Codex CLI chính thức (mặc định: https://chatgpt.com/codex/install.sh)
#   CODEX_VERSION      Phiên bản Codex CLI (vd. 0.180.0 hoặc rust-v0.180.0; mặc định: latest)
#   CODEX_INSTALL_DIR  Thư mục đặt binary codex (mặc định: cùng AGY_INSTALL_DIR / ~/.local/bin của user đích)
#   CODEX_LINK_PATH    Symlink để gõ 'codex' ngay không cần cấu hình PATH (mặc định: /usr/local/bin/codex)
#   CLAUDE_INSTALL_URL URL script cài đặt Claude Code CLI chính thức (mặc định: https://claude.ai/install.sh)
#   CLAUDE_VERSION     Kênh/phiên bản Claude Code CLI (vd. latest, stable hoặc 2.1.89; mặc định: latest)
#   CLAUDE_LINK_PATH   Symlink để gõ 'claude' ngay không cần cấu hình PATH (mặc định: /usr/local/bin/claude)
# Chạy lại nhiều lần an toàn (idempotent). Nếu gọi qua sudo từ user thường, công cụ vẫn được cài vào HOME của user đó.

set -euo pipefail

AGY_INSTALL_URL="${AGY_INSTALL_URL:-https://antigravity.google/cli/install.sh}"
AGY_LINK_PATH="${AGY_LINK_PATH:-/usr/local/bin/agy}"
CODEX_INSTALL_URL="${CODEX_INSTALL_URL:-https://chatgpt.com/codex/install.sh}"
CODEX_VERSION="${CODEX_VERSION:-latest}"
CODEX_LINK_PATH="${CODEX_LINK_PATH:-/usr/local/bin/codex}"
CLAUDE_INSTALL_URL="${CLAUDE_INSTALL_URL:-https://claude.ai/install.sh}"
CLAUDE_VERSION="${CLAUDE_VERSION:-latest}"
CLAUDE_LINK_PATH="${CLAUDE_LINK_PATH:-/usr/local/bin/claude}"
SUPPORTED_ARCHS="x86_64 amd64 aarch64 arm64"

CHECK_ONLY=""
FORCE_REINSTALL=""
SELECTED_TOOL="all"
HAS_EXPLICIT_ARGS=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --check) CHECK_ONLY=1; HAS_EXPLICIT_ARGS=1 ;;
    --force) FORCE_REINSTALL=1; HAS_EXPLICIT_ARGS=1 ;;
    --tool)
      shift
      if [ "$#" -eq 0 ] || [[ ! "$1" =~ ^(all|agy|codex|claude)$ ]]; then
        echo "!! --tool chỉ nhận all, agy, codex hoặc claude." >&2
        exit 2
      fi
      SELECTED_TOOL="$1"
      HAS_EXPLICIT_ARGS=1
      ;;
    -h|--help)
      sed -n '2,20s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"
      exit 0
      ;;
    *)
      echo "!! Tham số không hợp lệ: '$1' (chỉ nhận --check, --force, --tool, --help)." >&2
      exit 2
      ;;
  esac
  shift
done

if [ -n "$CHECK_ONLY" ] && [ -n "$FORCE_REINSTALL" ]; then
  echo "!! Không dùng chung --check với --force." >&2
  exit 2
fi

# Khi chạy mặc định trên terminal tương tác (TTY), hiện menu cho người dùng chọn.
# Khi có cờ hoặc chạy non-interactive (CI/pipe/cron), bỏ qua menu để không treo chờ input.
if [ -z "$HAS_EXPLICIT_ARGS" ] && [ -t 0 ]; then
  echo "Chọn thao tác:"
  echo "  1) Cài / kiểm tra tất cả (agy + codex + claude) [mặc định]"
  echo "  2) Chỉ Antigravity CLI (agy)"
  echo "  3) Chỉ Codex CLI (codex)"
  echo "  4) Chỉ Claude Code CLI (claude)"
  echo "  5) Chỉ kiểm tra trạng thái (--check)"
  echo "  0) Thoát"
  read -r -p "Lựa chọn [1]: " menu_choice
  case "${menu_choice:-1}" in
    1) SELECTED_TOOL="all" ;;
    2) SELECTED_TOOL="agy" ;;
    3) SELECTED_TOOL="codex" ;;
    4) SELECTED_TOOL="claude" ;;
    5) CHECK_ONLY=1; SELECTED_TOOL="all" ;;
    0) echo "Đã thoát."; exit 0 ;;
    *)
      echo "!! Lựa chọn không hợp lệ: '$menu_choice'." >&2
      exit 2
      ;;
  esac
fi

if [ "$(id -u)" -eq 0 ]; then
  SUDO=""
else
  SUDO="sudo"
fi

# Nếu gọi qua `sudo bash ...` từ user thường (vd. ubuntu), cài vào đúng HOME của user đó thay vì nhầm sang /root.
TARGET_USER="${SUDO_USER:-$(id -un)}"
TARGET_HOME="$(getent passwd "$TARGET_USER" | cut -d: -f6)"
if [ -z "$TARGET_HOME" ] || [ ! -d "$TARGET_HOME" ]; then
  echo "!! Không xác định được thư mục HOME của user '$TARGET_USER'." >&2
  exit 1
fi
TARGET_DIR="${AGY_INSTALL_DIR:-$TARGET_HOME/.local/bin}"
CODEX_TARGET_DIR="${CODEX_INSTALL_DIR:-$TARGET_DIR}"

run_as_target() {
  if [ "$(id -u)" -eq 0 ] && [ "$TARGET_USER" != "root" ]; then
    runuser -u "$TARGET_USER" -- env HOME="$TARGET_HOME" "$@"
  else
    env HOME="$TARGET_HOME" "$@"
  fi
}

MISSING=0
ok()    { echo "[OK]    $1"; }
todo()  { echo "[THIẾU]  $1"; MISSING=1; }
doing() { echo ">> $1"; }

# --- 1. Hệ điều hành & kiến trúc CPU --------------------------------------
check_platform() {
  if [ ! -r /etc/os-release ]; then
    echo "!! Không tìm thấy /etc/os-release (cần Ubuntu)." >&2
    exit 1
  fi
  . /etc/os-release
  if [ "${ID:-}" != "ubuntu" ]; then
    echo "!! Script chỉ hỗ trợ Ubuntu (phát hiện: ${ID:-unknown})." >&2
    exit 1
  fi

  local arch
  arch="$(uname -m)"
  if [[ " $SUPPORTED_ARCHS " != *" $arch "* ]]; then
    echo "!! Kiến trúc CPU '$arch' không được hỗ trợ (cần x86_64 hoặc arm64)." >&2
    exit 1
  fi
  ok "Ubuntu ${VERSION_ID:-?} ($arch), user đích: $TARGET_USER ($TARGET_HOME)"
}

# --- 2. Gói nền cho bộ cài CLI (curl, ca-certificates, tar, gzip) và nodejs cho hook/pre-commit của workspace --
ensure_base_packages() {
  local base_missing=()
  command -v curl >/dev/null 2>&1 || base_missing+=(curl)
  command -v tar >/dev/null 2>&1 || base_missing+=(tar)
  command -v gzip >/dev/null 2>&1 || base_missing+=(gzip)
  command -v node >/dev/null 2>&1 || base_missing+=(nodejs)
  command -v sha512sum >/dev/null 2>&1 || base_missing+=(coreutils)
  dpkg -s ca-certificates >/dev/null 2>&1 || base_missing+=(ca-certificates)

  if [ "${#base_missing[@]}" -eq 0 ]; then
    ok "Gói nền đã đủ (curl, ca-certificates, tar, gzip, sha512sum, node)"
  elif [ -n "$CHECK_ONLY" ]; then
    todo "Thiếu gói nền: ${base_missing[*]}"
  else
    doing "Cài gói nền còn thiếu: ${base_missing[*]}..."
    $SUDO apt-get update -y
    $SUDO apt-get install -y "${base_missing[@]}"
    ok "Đã cài gói nền: ${base_missing[*]}"
  fi
}

# --- 3. Antigravity CLI (agy) ---------------------------------------------
ensure_antigravity_cli() {
  local binary_path="$TARGET_DIR/agy"
  local current_ver="" tmp_installer=""

  if [ -n "$FORCE_REINSTALL" ] && [ -f "$binary_path" ]; then
    doing "Xóa binary cũ tại $binary_path để cài lại (--force)..."
    run_as_target rm -f "$binary_path"
  fi

  if [ -x "$binary_path" ]; then
    current_ver="$(run_as_target "$binary_path" --version 2>/dev/null | head -n 1 || true)"
  fi

  if [ -n "$current_ver" ]; then
    ok "Antigravity CLI đã cài tại $binary_path ($current_ver)"
    return 0
  fi

  if [ -n "$CHECK_ONLY" ]; then
    todo "Antigravity CLI chưa cài tại $binary_path"
    return 0
  fi

  doing "Tải và cài đặt Antigravity CLI vào $TARGET_DIR..."
  tmp_installer="$(mktemp)"
  curl -fsSL "$AGY_INSTALL_URL" -o "$tmp_installer"
  chmod 0755 "$tmp_installer"
  run_as_target bash "$tmp_installer" --dir "$TARGET_DIR"
  rm -f "$tmp_installer"

  if [ -x "$binary_path" ]; then
    current_ver="$(run_as_target "$binary_path" --version 2>/dev/null | head -n 1 || true)"
  fi
  if [ -z "$current_ver" ]; then
    echo "!! Đã chạy bộ cài nhưng không thực thi được '$binary_path --version'." >&2
    exit 1
  fi
  ok "Đã cài đặt Antigravity CLI: $current_ver ($binary_path)"
}

# --- 3b. Codex CLI (codex) ------------------------------------------------
ensure_codex_cli() {
  local binary_path="$CODEX_TARGET_DIR/codex"
  local standalone_current="${CODEX_HOME:-$TARGET_HOME/.codex}/packages/standalone/current"
  local current_ver="" tmp_installer=""

  if [ -n "$FORCE_REINSTALL" ] && [ -f "$binary_path" ]; then
    doing "Xóa binary cũ tại $binary_path để cài lại (--force)..."
    run_as_target rm -f "$binary_path"
  fi

  if [ -x "$binary_path" ] && [ -e "$standalone_current" ]; then
    current_ver="$(run_as_target "$binary_path" --version 2>/dev/null | head -n 1 || true)"
  fi

  if [ -n "$current_ver" ]; then
    ok "Codex CLI đã cài đầy đủ tại $binary_path ($current_ver)"
    return 0
  fi

  if [ -n "$CHECK_ONLY" ]; then
    if [ -x "$binary_path" ]; then
      todo "Codex CLI tại $binary_path thiếu gói standalone ($standalone_current); cần cài lại bằng installer chính thức"
    else
      todo "Codex CLI chưa cài tại $binary_path"
    fi
    return 0
  fi

  doing "Tải và cài đặt Codex CLI ($CODEX_VERSION) bằng installer chính thức vào $CODEX_TARGET_DIR..."
  tmp_installer="$(mktemp)"
  trap 'rm -f "$tmp_installer"' RETURN
  curl -fsSL "$CODEX_INSTALL_URL" -o "$tmp_installer"
  chmod 0755 "$tmp_installer"
  run_as_target env \
    CODEX_INSTALL_DIR="$CODEX_TARGET_DIR" \
    CODEX_RELEASE="$CODEX_VERSION" \
    CODEX_NON_INTERACTIVE=true \
    sh "$tmp_installer"

  if [ -x "$binary_path" ] && [ -e "$standalone_current" ]; then
    current_ver="$(run_as_target "$binary_path" --version 2>/dev/null | head -n 1 || true)"
  fi
  if [ -z "$current_ver" ]; then
    echo "!! Đã chạy bộ cài nhưng Codex CLI chưa đầy đủ tại $binary_path (hoặc thiếu $standalone_current)." >&2
    exit 1
  fi
  ok "Đã cài đặt Codex CLI đầy đủ: $current_ver ($binary_path)"
}

# --- 3c. Claude Code CLI (claude) -----------------------------------------
ensure_claude_cli() {
  local binary_path="$TARGET_HOME/.local/bin/claude"
  local current_ver="" tmp_installer=""

  if [ -n "$FORCE_REINSTALL" ] && { [ -f "$binary_path" ] || [ -L "$binary_path" ]; }; then
    doing "Xóa binary cũ tại $binary_path để cài lại (--force)..."
    run_as_target rm -f "$binary_path"
  fi

  if [ -x "$binary_path" ]; then
    current_ver="$(run_as_target "$binary_path" --version 2>/dev/null | head -n 1 || true)"
  fi

  if [ -n "$current_ver" ]; then
    ok "Claude Code CLI đã cài tại $binary_path ($current_ver)"
    return 0
  fi

  if [ -n "$CHECK_ONLY" ]; then
    todo "Claude Code CLI chưa cài tại $binary_path"
    return 0
  fi

  doing "Tải và cài đặt Claude Code CLI ($CLAUDE_VERSION) bằng installer chính thức..."
  tmp_installer="$(mktemp)"
  trap 'rm -f "$tmp_installer"' RETURN
  curl -fsSL "$CLAUDE_INSTALL_URL" -o "$tmp_installer"
  chmod 0755 "$tmp_installer"
  run_as_target bash "$tmp_installer" "$CLAUDE_VERSION"

  if [ -x "$binary_path" ]; then
    current_ver="$(run_as_target "$binary_path" --version 2>/dev/null | head -n 1 || true)"
  fi
  if [ -z "$current_ver" ]; then
    echo "!! Đã chạy bộ cài nhưng không thực thi được '$binary_path --version'." >&2
    exit 1
  fi
  ok "Đã cài đặt Claude Code CLI: $current_ver ($binary_path)"
}

# --- 4. Đảm bảo thư mục chứa CLI nằm trong PATH của shell -----------------
ensure_user_path() {
  local bashrc="$TARGET_HOME/.bashrc"
  local path_line="export PATH=\"$TARGET_DIR:\$PATH\""
  if [ "$TARGET_DIR" = "$TARGET_HOME/.local/bin" ]; then
    path_line='export PATH="$HOME/.local/bin:$PATH"'
  fi

  # Chỉ tin đúng dòng export do script này ghi; các dòng .local/bin mặc định của Ubuntu không đủ vì chỉ có hiệu lực khi đăng nhập lại.
  local configured=""
  if [ -f "$bashrc" ] && grep -Fxq "$path_line" "$bashrc"; then
    configured=1
  fi

  if [ -n "$configured" ]; then
    ok "~/.bashrc đã có cấu hình PATH cho $TARGET_DIR"
  elif [ -n "$CHECK_ONLY" ]; then
    todo "PATH chưa có $TARGET_DIR (cần thêm vào $bashrc)"
  else
    doing "Bổ sung $TARGET_DIR vào $bashrc..."
    run_as_target touch "$bashrc"
    printf '\n# Flex AI tools\n%s\n' "$path_line" | run_as_target tee -a "$bashrc" >/dev/null
    ok "Đã ghi cấu hình PATH vào $bashrc"
  fi
}

# --- 5. Liên kết CLI vào /usr/local/bin: phiên shell đang mở gõ được ngay, không cần source ---
# Một script con không đổi được PATH của shell cha, nhưng /usr/local/bin vốn đã nằm trong PATH của mọi phiên.
ensure_global_link() {
  local binary_path="$1"
  local link_path="$2"
  local label="$3"
  [ -x "$binary_path" ] || return 0

  if [ -L "$link_path" ] && [ "$(readlink "$link_path")" = "$binary_path" ]; then
    ok "Đã có liên kết $link_path -> $binary_path"
  elif [ -e "$link_path" ] && [ ! -L "$link_path" ]; then
    echo "[CẢNH BÁO] $link_path đã tồn tại và không phải symlink; giữ nguyên, không ghi đè." >&2
  elif [ -n "$CHECK_ONLY" ]; then
    todo "Chưa có liên kết $link_path -> $binary_path"
  else
    doing "Tạo liên kết $link_path -> $binary_path..."
    $SUDO ln -sfn "$binary_path" "$link_path"
    ok "Đã tạo liên kết $link_path (gõ '$label' dùng được ngay, không cần source)"
  fi
}

check_platform
ensure_base_packages
if [ "$SELECTED_TOOL" = "all" ] || [ "$SELECTED_TOOL" = "agy" ]; then
  ensure_antigravity_cli
  ensure_global_link "$TARGET_DIR/agy" "$AGY_LINK_PATH" "agy"
fi
if [ "$SELECTED_TOOL" = "all" ] || [ "$SELECTED_TOOL" = "codex" ]; then
  ensure_codex_cli
  ensure_global_link "$CODEX_TARGET_DIR/codex" "$CODEX_LINK_PATH" "codex"
fi
if [ "$SELECTED_TOOL" = "all" ] || [ "$SELECTED_TOOL" = "claude" ]; then
  ensure_claude_cli
  ensure_global_link "$TARGET_HOME/.local/bin/claude" "$CLAUDE_LINK_PATH" "claude"
fi
ensure_user_path

# --- Kết quả & hướng dẫn đăng nhập trên server ----------------------------
echo
if [ "$MISSING" -ne 0 ]; then
  echo ">> Còn mục chưa đạt ở trên. Chạy 'bash scripts/server/install-ai-tools.sh' (không --check) để cài đặt." >&2
  exit 1
fi

if [ -n "$CHECK_ONLY" ]; then
  echo ">> Kiểm tra hoàn tất: các công cụ AI đã sẵn sàng."
  exit 0
fi

if { [ "$SELECTED_TOOL" = "all" ] || [ "$SELECTED_TOOL" = "agy" ]; } && ! command -v agy >/dev/null 2>&1; then
  echo ">> Phiên shell đang mở chưa nhận 'agy'. Chạy lệnh sau (hoặc mở phiên SSH mới) rồi mới gõ 'agy':"
  echo "   source ~/.bashrc"
fi
if { [ "$SELECTED_TOOL" = "all" ] || [ "$SELECTED_TOOL" = "codex" ]; } && ! command -v codex >/dev/null 2>&1; then
  echo ">> Phiên shell đang mở chưa nhận 'codex'. Chạy lệnh sau (hoặc mở phiên SSH mới) rồi mới gõ 'codex':"
  echo "   source ~/.bashrc"
fi
if { [ "$SELECTED_TOOL" = "all" ] || [ "$SELECTED_TOOL" = "claude" ]; } && ! command -v claude >/dev/null 2>&1; then
  echo ">> Phiên shell đang mở chưa nhận 'claude'. Chạy lệnh sau (hoặc mở phiên SSH mới) rồi mới gõ 'claude':"
  echo "   source ~/.bashrc"
fi
if [ "$SELECTED_TOOL" = "all" ] || [ "$SELECTED_TOOL" = "agy" ]; then
  echo
  echo ">> Đăng nhập Antigravity CLI lần đầu trên Ubuntu server (SSH không có trình duyệt):"
  echo "   - Cách 1 (Google OAuth từ xa): chạy 'agy', mở URL in ra trên trình duyệt máy cá nhân rồi dán mã xác thực vào terminal."
  echo "   - Cách 2 (Gemini API Key): ghi '{\"modelProvider\":\"gemini\"}' vào ~/.gemini/antigravity-cli/settings.json và export GEMINI_API_KEY='<key>'."
fi
if [ "$SELECTED_TOOL" = "all" ] || [ "$SELECTED_TOOL" = "codex" ]; then
  echo
  echo ">> Đăng nhập & sử dụng Codex CLI lần đầu trên Ubuntu server (SSH không có trình duyệt):"
  echo "   - Cách 1 (ChatGPT Plus/Pro/Team): chạy 'codex login --device-auth', mở URL và nhập mã trên trình duyệt máy cá nhân."
  echo "   - Cách 2 (OpenAI API Key): chạy 'printenv OPENAI_API_KEY | codex login --with-api-key' hoặc export OPENAI_API_KEY='<key>'."
  echo "   - Chạy tại thư mục gốc workspace để nạp AGENTS.md và .agents/skills/: 'cd ~/flex-workstation && codex'."
fi
if [ "$SELECTED_TOOL" = "all" ] || [ "$SELECTED_TOOL" = "claude" ]; then
  echo
  echo ">> Đăng nhập & sử dụng Claude Code CLI lần đầu trên Ubuntu server (SSH không có trình duyệt):"
  echo "   - Cách 1 (Claude Pro/Max/Team/Enterprise): chạy 'claude', mở URL in ra trên trình duyệt máy cá nhân rồi dán mã xác thực vào terminal."
  echo "   - Cách 2 (Anthropic API Key): export ANTHROPIC_API_KEY='<key>'."
  echo "   - Chạy tại thư mục gốc workspace để nạp CLAUDE.md và .claude/skills/: 'cd ~/flex-workstation && claude'."
fi
