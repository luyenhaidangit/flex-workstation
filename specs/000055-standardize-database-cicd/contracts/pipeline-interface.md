# Contract: giao diện pipeline

## Biến cấu hình Jenkins (Compose của `flex-environment`)

| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `FLEX_DB_DEV_HOST`, `FLEX_DB_DEV_PORT` | Có | Giữ nguyên |
| `FLEX_DB_UAT_HOST`, `FLEX_DB_UAT_PORT` | Khi dùng uat | Thay `FLEX_DB_TEST_*`, `FLEX_DB_STAGING_*` |
| `FLEX_DB_PROD_HOST`, `FLEX_DB_PROD_PORT` | Khi dùng prod | Giữ nguyên |
| `FLEX_DB_AUTO_DEV` | — | Bỏ, không còn nơi đọc |

Khóa OpenBao trong `flex/postgres`: `flex_core_db_password`, `flex_core_uat_db_password`, `flex_core_prod_db_password`.

## Job `database/flex-database-deploy`

| Tham số | Giá trị |
|---|---|
| `ENVIRONMENT` | `dev`, `uat`, `prod` |
| `CI_BUILD` | Số build CI |
| `MODE` | `PREVIEW`, `UPDATE`, `RECONCILE`, `RESUME` |
| `BACKUP` | Mới, boolean, mặc định `false`; uat/prod luôn sao lưu bất kể giá trị |

Từ chối trước khi kết nối: thiếu host/port, trùng `host:port`, gói chưa qua môi trường trước. Mỗi lỗi kết thúc bằng dòng `Bước tiếp theo:`.

## Job `database/flex-database-ci`
Giữ `TRIGGER_REPO`, `TRIGGER_COMMIT`; thêm tham số chuỗi `DB_BASELINE_REFS` (mặc định rỗng) để nhập mốc bổ sung cho lần chạy đầu. Script đã đọc biến này nhưng job chưa có chỗ nhập.

Job `database/flex-database-pr` bị gỡ khỏi Job DSL.

## Kiểm tra PR (`flex-database`)
Workflow `Database PR`, hai job: `Quy ước` (dưới 1 phút) và `Migration PostgreSQL` (chỉ chạy khi job đầu đạt).
