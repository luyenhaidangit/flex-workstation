---
paths:
  - "**/*.sh"
  - ".githooks/*"
---
# Script shell & Git hooks

- Luôn ghi file với định dạng dòng `LF` (`\n`), không dùng `CRLF`.
- Khi đưa script `.sh` hoặc file mới trong `.githooks/` vào Git, bảo đảm mode trong index là `100755` để chạy trực tiếp trên Linux. Kiểm tra bằng `git ls-files -s <file>`; nếu cần, dùng `git update-index --chmod=+x <file>` sau khi file đã được stage. Không stage file chỉ để thực hiện kiểm tra này.
- Ngoại lệ: script chỉ được mount vào container và gọi qua `sh`/`bash <file>` giữ nguyên mode hiện có.
