# Quickstart: kiểm chứng

Điều kiện: Node.js 20 trở lên, Liquibase, Docker; quyền chạy job Jenkins. Không ghi mật khẩu vào lệnh hoặc log.

## 1. Kiểm tra tĩnh (không chạm database)
```bash
cd flex-database && npm ci && npm test
bash scripts/db.sh check flex_core --offline
cd ../flex-jenkins && bash tests/database-state-git.test.sh && bash tests/database-deploy.test.sh
```
Mong đợi: tất cả đạt. `database-deploy.test.sh` dùng lệnh giả, phủ thiếu đích, trùng đích, sai thứ tự môi trường, lỗi sao lưu và schema lệch; ca bị từ chối không gọi lệnh ghi nào.

## 2. PR mẫu (SC-003)
Mở bốn PR nháp vào `flex-database`: hợp lệ; sai tên; sửa file `v1.0`; `DROP COLUMN` không giải trình.
Mong đợi: PR đầu đạt, ba PR sau không đạt và nêu đúng file.

## 3. Khôi phục mốc dev (AC-005)
1. Chạy `flex-database-ci` với `DB_BASELINE_REFS` là commit `c1f8eb2` (chỉ lần này), ghi lại số build.
2. Chạy deploy `dev` / `PREVIEW`. `historyBefore` trong `evidence/preview.json` PHẢI bằng `a716990afef5049443397ce9a5dbad296e80603d5646c0f979c60f301638dbc6`; khác thì dừng và điều tra.
3. Chạy `dev` / `RECONCILE`, phê duyệt.

Mong đợi: có `last-success.json`, `verified/<digest>.json` và tag `deployed/flex_core/dev/*`; số dòng `databasechangelog` vẫn là 2.

## 4. Trọn luồng trên dev (SC-001)
Dùng thay đổi thật kế tiếp của `flex_core`, không tạo thay đổi giả trong lịch sử: PR → merge → CI → `PREVIEW` → `UPDATE` với `BACKUP=true`.
Mong đợi: xác minh đạt, bản sao lưu khôi phục được vào container tạm. Chạy lại `UPDATE` cùng gói không thêm thay đổi.

## 5. Từ chối môi trường (SC-002)
Chạy `PREVIEW` với `uat` rồi `prod` khi chưa cấu hình.
Mong đợi: thất bại trước khi kết nối, nêu tên biến thiếu.

## 6. Thời gian (SC-006)
Lấy trung vị thời gian của 5 build CI thành công liên tiếp có chạy đủ kiểm thử; mong đợi không quá 5 phút.
