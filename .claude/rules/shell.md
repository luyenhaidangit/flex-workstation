---
paths:
  - "**/*.sh"
  - ".githooks/*"
---
# Script shell và Git hooks

Giữ LF. Harness của workstation kiểm tra mode `100755` cho mọi file `*.sh` và `.githooks/*` đã track, kể cả script được gọi qua `sh` hoặc `bash`.

Dùng `git ls-files -s <file>` để kiểm tra. Nếu cần, dùng `git update-index --chmod=+x <file>` khi file đã được stage. Không stage chỉ để kiểm tra mode.
