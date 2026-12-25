# Contract: quy ước đặt tên và cấu trúc

Nội dung này là nguồn để viết `flex-database/docs/conventions.md`; sau khi tạo, file đó là chuẩn duy nhất.

| Nội dung | Quy ước | Kiểm tự động |
|---|---|---|
| File migration | `YYYYMMDD_<ticket>_<mo_ta>.sql`; ticket gồm chữ, số, `-`; mô tả `snake_case` | Có |
| Changeset | `--changeset flex-team:YYYYMMDD-<ticket>-<mo-ta>`; bằng tên file sau khi đổi `_` thành `-` | Có |
| Nhiều changeset một file | Thêm hậu tố `-2`, `-3`… từ changeset thứ hai | Có |
| Repeatable | File tên đúng đối tượng; id `<loại>-<tên>`, có `runOnChange:true` | Có |
| Vị trí | `databases/<db>/changelog/releases/<version>/<domain>/`; seed bắt buộc ở `seeds/reference` hoặc `seeds/bootstrap` | Có (đã có sẵn) |
| Phiên bản | `vMAJOR.MINOR[.PATCH]`, tăng dần, không sửa release đã phát hành | Có |
| Bảng, cột | `snake_case`; bảng số nhiều | Chỉ `snake_case` |
| Đối tượng | `pk_`, `fk_`, `ux_` (unique index), `uq_` (unique constraint), `ix_`, `ck_`, `v_`, `fn_`, `sp_`, `trg_` | Có, khi khai báo tường minh |
| Môi trường | `dev`, `uat`, `prod` | Có, tại deploy |
| Ngữ cảnh seed | `@dev`, `@test` | Có (đã có sẵn) |
| Chạy lại | `IF NOT EXISTS`, `ON CONFLICT`, `CREATE OR REPLACE` theo loại đối tượng | Review; lệch định nghĩa do so schema phát hiện |

## Thao tác phải giải trình
`DROP TABLE|COLUMN|SCHEMA|VIEW ... CASCADE`, `TRUNCATE`, `DELETE`/`UPDATE` không có `WHERE`, `ALTER COLUMN ... TYPE`. Miễn trừ trong cùng changeset:

```sql
-- allow-destructive: <lý do, ít nhất 10 ký tự>
```

`releases/v1.0/` được miễn các quy ước tên mới.
