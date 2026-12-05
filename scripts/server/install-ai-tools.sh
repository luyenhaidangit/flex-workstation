#!/usr/bin/env bash
# Cài đặt và kiểm tra bộ công cụ AI (hiện gồm: Antigravity CLI `agy`) trên máy chủ Ubuntu (x86_64 / arm64).
# Cách dùng:
#   bash scripts/server/install-ai-tools.sh            # kiểm tra, thiếu thì cài gói nền + công cụ AI và cấu hình PATH
#   bash scripts/server/install-ai-tools.sh --check    # chỉ kiểm tra, không thay đổi gì (exit 1 nếu còn thiếu)
#   bash scripts/server/install-ai-tools.sh --force    # xóa binary công cụ AI hiện tại và cài lại bản mới nhất
# Biến môi trường tùy chọn:
#   AGY_INSTALL_DIR   Thư mục đặt binary agy (mặc định: ~/.local/bin của user đích)
#   AGY_INSTALL_URL   URL script cài đặt Antigravity CLI chính thức (mặc định: https://antigravity.google/cli/install.sh)
#   AGY_LINK_PATH     Symlink để gõ 'agy' ngay không cần cấu hình PATH (mặc định: /usr/local/bin/agy)
# Chạy lại nhiều lần an toàn (idempotent). Nếu gọi qua sudo từ user thường, công cụ vẫn được cài vào HOME của user đó.

set -euo pipefail

AGY_INSTALL_URL="${AGY_INSTALL_URL:-https://antigravity.google/cli/install.sh}"
AGY_LINK_PATH="${AGY_LINK_PATH:-/usr/local/bin/agy}"
SUPPORTED_ARCHS="x86_64 amd64 aarch64 arm64"

CHECK_ONLY=""
FORCE_REINSTALL=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --check) CHECK_ONLY=1 ;;
    --force) FORCE_REINSTALL=1 ;;
    -h|--help)
      sed -n '2,11s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"
      exit 0
      ;;
    *)
      echo "!! Tham số không hợp lệ: '$1' (chỉ nhận --check, --force, --help)." >&2
      exit 2
      ;;
  esac
  shift
done

if [ -n "$CHECK_ONLY" ] && [ -n "$FORCE_REINSTALL" ]; then
  echo "!! Không dùng chung --check với --force." >&2
  exit 2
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

# --- 2. Gói nền cần cho các bộ cài CLI (curl, ca-certificates, tar, gzip) --
ensure_base_packages() {
  local base_missing=()
  command -v curl >/dev/null 2>&1 || base_missing+=(curl)
  command -v tar >/dev/null 2>&1 || base_missing+=(tar)
  command -v gzip >/dev/null 2>&1 || base_missing+=(gzip)
  command -v sha512sum >/dev/null 2>&1 || base_missing+=(coreutils)
  dpkg -s ca-certificates >/dev/null 2>&1 || base_missing+=(ca-certificates)

  if [ "${#base_missing[@]}" -eq 0 ]; then
    ok "Gói nền đã đủ (curl, ca-certificates, tar, gzip, sha512sum)"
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

# --- 5. Liên kết agy vào /usr/local/bin: phiên shell đang mở gõ 'agy' được ngay, không cần source ---
# Một script con không đổi được PATH của shell cha, nhưng /usr/local/bin vốn đã nằm trong PATH của mọi phiên.
ensure_global_link() {
  local binary_path="$TARGET_DIR/agy"
  [ -x "$binary_path" ] || return 0

  if [ -L "$AGY_LINK_PATH" ] && [ "$(readlink "$AGY_LINK_PATH")" = "$binary_path" ]; then
    ok "Đã có liên kết $AGY_LINK_PATH -> $binary_path"
  elif [ -e "$AGY_LINK_PATH" ] && [ ! -L "$AGY_LINK_PATH" ]; then
    echo "[CẢNH BÁO] $AGY_LINK_PATH đã tồn tại và không phải symlink; giữ nguyên, không ghi đè." >&2
  elif [ -n "$CHECK_ONLY" ]; then
    todo "Chưa có liên kết $AGY_LINK_PATH -> $binary_path"
  else
    doing "Tạo liên kết $AGY_LINK_PATH -> $binary_path..."
    $SUDO ln -sfn "$binary_path" "$AGY_LINK_PATH"
    ok "Đã tạo liên kết $AGY_LINK_PATH (gõ 'agy' dùng được ngay, không cần source)"
  fi
}

check_platform
ensure_base_packages
ensure_antigravity_cli
ensure_global_link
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

if ! command -v agy >/dev/null 2>&1; then
  echo ">> Phiên shell đang mở chưa nhận 'agy'. Chạy lệnh sau (hoặc mở phiên SSH mới) rồi mới gõ 'agy':"
  echo "   source ~/.bashrc"
fi
echo
echo ">> Đăng nhập Antigravity CLI lần đầu trên Ubuntu server (SSH không có trình duyệt):"
echo "   - Cách 1 (Google OAuth từ xa): chạy 'agy', mở URL in ra trên trình duyệt máy cá nhân rồi dán mã xác thực vào terminal."
echo "   - Cách 2 (Gemini API Key): ghi '{\"modelProvider\":\"gemini\"}' vào ~/.gemini/antigravity-cli/settings.json và export GEMINI_API_KEY='<key>'."
