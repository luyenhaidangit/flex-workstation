---
paths:
  - "**/*.sh"
  - ".githooks/*"
---
# Script shell & Git hooks

- Luôn ghi file với định dạng dòng `LF` (`\n`), không dùng `CRLF`.
- Git trên Windows đặt `core.fileMode=false`, nên sau khi tạo mới script `.sh` hoặc file trong `.githooks/`, bắt buộc đánh dấu quyền thực thi trong Git index:
  ```bash
  git add --chmod=+x <file>
  ```
  (hoặc `git update-index --chmod=+x <file>` nếu file đã được track), kiểm tra bằng `git ls-files -s <file>` phải hiện `100755` để máy Linux `git pull` xong chạy trực tiếp `./<file>` được ngay.
- Ngoại lệ: script chỉ được mount vào container và gọi qua `sh`/`bash <file>` giữ nguyên mode hiện có.
