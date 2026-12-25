# Data model: trạng thái và gói phát hành

Feature không đổi bảng nào trong `flex_core`. Các thực thể dưới đây là JSON, file hoặc tag Git do pipeline ghi.

## Gói phát hành — `release/release.json`
Giữ mọi trường hiện có, thêm:

| Trường | Quy tắc |
|---|---|
| `releaseVersion` | Release cuối trong master changelog, ví dụ `v1.0` |
| `schemaHash` | SHA-256 của `release/schema.sql` |

`release/schema.sql`: schema chuẩn đã bỏ owner, quyền và hai bảng của Liquibase.

## Trạng thái môi trường — `flex-database-state/databases/flex_core/<env>/`

| File | Ý nghĩa | Vòng đời |
|---|---|---|
| `last-success.json` | Mốc phát hành hiện tại | Ghi đè sau mỗi lần xác minh |
| `pending.json` | Đang áp dụng hoặc chờ đối soát | Tạo trước khi áp dụng, xóa khi xác minh hoặc chưa có gì chạy |
| `verified/<digest>.json` | Gói đã xác minh ở môi trường này | Chỉ thêm; `<digest>` là 64 ký tự hex, không có tiền tố `sha256:` |

`last-success.json` và `verified/*.json` có thêm `releaseVersion`, `systemIdentifier`, `requestedBy`, `approvedBy` (rỗng ở dev), `backup` (tên file và SHA-256, rỗng nếu không sao lưu), `destructiveReasons` (lý do chấp nhận mất dữ liệu của các changeset đã chạy). Mốc cũ thiếu trường mới vẫn đọc được.

`pending.json` có thêm `ciBuild`, `changesetsHash` (SHA-256 danh sách changeset của gói, để biết lần trước đã chạy đủ chưa), `backup` và `destructiveReasons`; hai trường sau được chuyển vào mốc khi `RECONCILE` hoặc `RESUME` đạt.

## Tag phát hành — `flex-database`
`deployed/flex_core/<env>/<commit12>`: bất biến, trỏ tới commit của gói. Tag đã có và cùng commit thì bỏ qua; khác commit thì báo lỗi.

## Bản sao lưu
`$JENKINS_HOME/flex-database/backups/<env>/<UTC yyyymmddThhmmssZ>-<commit12>.dump`, kèm file `.sha256`; quyền `600`; giữ 5 bản mới nhất mỗi môi trường.

## Chuyển trạng thái
Theo bảng "Luồng trạng thái" ở `spec.md` §8. Điều kiện vào "Đang áp dụng" được kiểm theo thứ tự: đích hợp lệ → preview còn đúng → gói đã qua môi trường trước → phê duyệt → sao lưu → ghi `pending.json`.
