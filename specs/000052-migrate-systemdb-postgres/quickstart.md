# Quickstart kiểm tra database đăng nhập `flex_identity`

Hướng dẫn này xác minh provisioning/schema trên PostgreSQL 16 thử nghiệm. Không dùng production credential và không chạy trên cluster thật nếu chưa được phê duyệt.

## Điều kiện trước

- PostgreSQL 16 thử nghiệm sẵn sàng; có quyền tạo database và role riêng.
- Liquibase CLI và PostgreSQL JDBC driver đã cài.
- Cấu hình Liquibase trỏ đúng database `flex_identity`; credential lấy từ biến môi trường/secret store.
- Login end-to-end cần thêm `flex-auth-service` trỏ tới DB mới, role `Admin` đã có và `BootstrapAdmin__Password` đến từ Secret. Chuyển app không nằm trong feature này.

## Kiểm tra changelog

Chạy trong `flex-database/` với target thử nghiệm:

```text
liquibase --defaults-file=databases/flex_identity/liquibase.properties.example \
  --changelog-file=databases/flex_identity/changelog/db.changelog-master.yaml validate

liquibase --defaults-file=databases/flex_identity/liquibase.properties.example \
  --changelog-file=databases/flex_identity/changelog/db.changelog-master.yaml update-sql
```

Trước khi áp dụng, review SQL sinh ra, xác nhận database đích, include order và không có thao tác xóa dữ liệu rộng.

## Fresh install và rerun

1. Tạo database test rỗng `flex_identity` và role ứng dụng riêng.
2. Áp changelog sau khi `validate` và review `update-sql` đạt.
3. Kiểm tra bảng/cột/constraints theo [data-model.md](./data-model.md), seed role `Admin`, permission catalog và lịch sử `DATABASECHANGELOG`.
4. Chạy `liquibase status --verbose`; xác nhận không còn changeset chưa chạy.
5. Chạy `liquibase update` lần nữa; xác nhận không nhân đôi seed, reset hoặc ghi đè dữ liệu ngoài vùng seed-owned.
6. Xác nhận role kết nối chỉ truy cập `flex_identity`, không phải superuser.

Ví dụ query kiểm tra metadata:

```sql
SELECT current_database(), current_user;

SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;

SELECT code, normalized_name FROM roles WHERE code = 'ADMIN';
```

## Fixture tổng hợp để kiểm tra rerun

Chỉ chạy trên DB thử nghiệm sau khi schema và seed đã được áp dụng. Fixture dùng định danh cố định, không chứa thông tin người dùng hoặc password hash thật; các câu lệnh có thể chạy lặp lại.

```sql
INSERT INTO users (user_name, normalized_user_name, email, normalized_email, full_name, status)
SELECT 'spec-fixture-login', 'SPEC_FIXTURE_LOGIN_20261207', 'spec-fixture@example.invalid', 'SPEC-FIXTURE@EXAMPLE.INVALID', 'Tài khoản kiểm thử tổng hợp', 'ACT'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE normalized_user_name = 'SPEC_FIXTURE_LOGIN_20261207');

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u CROSS JOIN roles r
WHERE u.normalized_user_name = 'SPEC_FIXTURE_LOGIN_20261207' AND r.code = 'ADMIN'
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO user_claims (user_id, claim_type, claim_value)
SELECT u.id, 'fixture', 'synthetic-claim-20261207'
FROM users u
WHERE u.normalized_user_name = 'SPEC_FIXTURE_LOGIN_20261207'
  AND NOT EXISTS (
      SELECT 1 FROM user_claims c
      WHERE c.user_id = u.id AND c.claim_type = 'fixture' AND c.claim_value = 'synthetic-claim-20261207'
  );

INSERT INTO login_histories (user_id, user_name, login_type, ip_address, result, failure_reason, occurred_on)
SELECT u.id, u.user_name, 'fixture', '192.0.2.10', 'S', NULL, TIMESTAMPTZ '2026-12-07 00:00:00+00'
FROM users u
WHERE u.normalized_user_name = 'SPEC_FIXTURE_LOGIN_20261207'
  AND NOT EXISTS (
      SELECT 1 FROM login_histories h
      WHERE h.user_id = u.id AND h.login_type = 'fixture' AND h.occurred_on = TIMESTAMPTZ '2026-12-07 00:00:00+00'
  );
```

Chụp snapshot trước và sau lần `liquibase update` thứ hai bằng cùng các truy vấn. Kết quả kỳ vọng là cùng một dòng cho mỗi truy vấn, các trường fixture không đổi và Liquibase báo không còn changeset pending.

```sql
SELECT u.normalized_user_name, u.email, u.full_name, u.status,
       r.code AS role_code, uc.claim_type, uc.claim_value,
       h.login_type, h.ip_address, h.result, h.occurred_on
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN roles r ON r.id = ur.role_id
JOIN user_claims uc ON uc.user_id = u.id
JOIN login_histories h ON h.user_id = u.id
WHERE u.normalized_user_name = 'SPEC_FIXTURE_LOGIN_20261207'
  AND uc.claim_type = 'fixture'
  AND h.login_type = 'fixture';

SELECT
    (SELECT COUNT(*) FROM users WHERE normalized_user_name = 'SPEC_FIXTURE_LOGIN_20261207') AS users,
    (SELECT COUNT(*) FROM user_roles ur JOIN users u ON u.id = ur.user_id JOIN roles r ON r.id = ur.role_id
     WHERE u.normalized_user_name = 'SPEC_FIXTURE_LOGIN_20261207' AND r.code = 'ADMIN') AS user_roles,
    (SELECT COUNT(*) FROM user_claims c JOIN users u ON u.id = c.user_id
     WHERE u.normalized_user_name = 'SPEC_FIXTURE_LOGIN_20261207' AND c.claim_type = 'fixture' AND c.claim_value = 'synthetic-claim-20261207') AS user_claims,
    (SELECT COUNT(*) FROM login_histories h JOIN users u ON u.id = h.user_id
     WHERE u.normalized_user_name = 'SPEC_FIXTURE_LOGIN_20261207' AND h.login_type = 'fixture'
       AND h.occurred_on = TIMESTAMPTZ '2026-12-07 00:00:00+00') AS login_histories;
```

## Kiểm tra bootstrap K8s

Trong môi trường test được định danh, provision key `FLEX_IDENTITY_DB_PASSWORD`, chạy `flex-k8s/scripts/postgres-bootstrap.sh` và xác nhận script tạo DB/role `flex_identity`, giới hạn quyền CONNECT, rồi chạy lại mà không xóa/reset dữ liệu. Không chạy bootstrap trên cluster thật trong bước kế hoạch.

## Giới hạn kết quả

Schema và bootstrap thành công chỉ chứng minh database sẵn sàng. Chỉ kết luận đăng nhập hoạt động sau khi `flex-auth-service` được chuyển connection/provider sang `flex_identity` và login smoke test thành công trong feature riêng.
