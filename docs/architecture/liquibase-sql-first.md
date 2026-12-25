# Triển khai database PostgreSQL với Liquibase SQL-first

Tài liệu này quy định cách tổ chức và triển khai migration PostgreSQL trong repository độc lập `flex-database`. Liquibase chỉ theo dõi, kiểm tra và chạy các file SQL; schema không phụ thuộc vào EF Core migration.

## Mục tiêu và phạm vi

- Giữ lịch sử thay đổi schema rõ ràng, có thứ tự và có thể audit.
- Dùng SQL thuần để kiểm soát đầy đủ DDL PostgreSQL.
- Chạy migration tập trung qua CI/CD; không chạy từ từng pod ứng dụng.
- Không đưa mật khẩu, connection string thật hoặc secret vào repository.
- Mô phỏng ba tổ chức chứng khoán bằng ba database độc lập, không tạo foreign key, join hay transaction xuyên database.

Phân chia dự kiến theo tổ chức (chưa triển khai; hiện chỉ có `flex_core`):

| Database | Phạm vi nghiệp vụ | MVP |
| --- | --- | --- |
| `exchange` | Sở giao dịch: reference data, order, trade và outbox | MVP 01–04 |
| `broker` | Back-office công ty chứng khoán: customer, account, reservation, inbox/outbox | MVP 05–06 |
| `vsd` | Lưu ký, thanh toán và đối soát: ledger, settlement, reconciliation, inbox/outbox | MVP 07–08 |

`exchange` là schema dùng chung cho một instance Sở giao dịch. Khi mô phỏng đồng thời HoSE và HNX, chạy cùng master changelog này vào hai database/instance riêng, chẳng hạn `flex_exchange_hose` và `flex_exchange_hnx`; không nhân bản bộ migration theo tên sàn khi schema không khác nhau.

## Quy ước và quy trình hiện hành

| Nội dung | Nguồn duy nhất |
| --- | --- |
| Cấu trúc thư mục, đặt tên, cách viết và tính bất biến của migration | `flex-database/docs/conventions.md` |
| Lệnh tạo khung, kiểm tra và kiểm thử | `flex-database/docs/migration-guide.md` |
| Danh mục database đang triển khai | `flex-database/docs/database-catalog.md` |
| CI, triển khai theo môi trường, phê duyệt, sao lưu, đối soát | `flex-jenkins/docs/database-deployment.md` |

## Nguyên tắc kiến trúc

- Mỗi database có một master changelog và một lịch sử riêng; mọi môi trường chạy cùng chuỗi migration.
- Chỉ một pipeline chạy Liquibase trên mỗi database đích tại một thời điểm; khóa `DATABASECHANGELOGLOCK` không thay thế việc điều phối này.
- Khi các tổ chức có database riêng, không tạo foreign key, join hoặc transaction xuyên `exchange`, `broker` và `vsd`; trao đổi bằng event hoặc message có business reference truy vết được.
- Migration chạy trước khi triển khai ứng dụng cần schema mới.
- Với production, ưu tiên changeset sửa lỗi và khôi phục từ bản sao lưu; không tự động rollback.

## Tham khảo

- [Liquibase `update`](https://docs.liquibase.com/secure/reference-guide-5-1-1/init-update-and-rollback-commands/update)
- [Liquibase `validate`](https://docs.liquibase.com/secure/reference-guide-5-2/database-inspection-change-tracking-and-utility-commands/validate)
- [Liquibase changelog và lock tables](https://docs.liquibase.com/secure/user-guide-5-2-1/what-is-the-database-changelog-lock-table)
