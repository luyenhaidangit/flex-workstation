# Quickstart kiểm chứng: Triển khai bộ dịch vụ nền tảng cơ bản (000046)

Hướng dẫn chạy kiểm chứng đầu-cuối sau khi implement. Không chứa mã triển khai hay giá trị bí mật; lệnh dùng biến môi trường cho mọi bí mật. Chỉ thực hiện trên server Ubuntu mới (k3s, chưa production) và chỉ khi được phép thay đổi cụm.

## Điều kiện tiên quyết

- Spec 000044 đã triển khai: PostgreSQL chạy trong cụm, database `aspnetidentity` và role cùng tên đã tạo bằng `scripts/postgres-bootstrap.sh`.
- Secret OpenBao `jwt` (khóa `secret_key`) và `auth` (khóa `bootstrap_admin_password`) đã có giá trị thật (job `infra/openbao-sync` rồi điền ở UI OpenBao).
- Image `flex-auth-service`, `flex-api-gateway` và `flex-microfrontend` đã được build và push với tag cụ thể (auth và gateway qua Jenkins; FE build tay lần đầu).
- Máy vận hành có `kubectl` tới cụm và Liquibase CLI.

## Kịch bản 1 — Schema và tài khoản (liên quan MVP-003, MVP-005, BR-004)

1. Mở cổng tạm tới PostgreSQL: `kubectl port-forward svc/postgres 5432:5432`.
2. Trong `flex-database/aspnetidentity`: chạy `liquibase validate`, `liquibase update-sql`, rồi (khi đã được phép) `liquibase update`. Kỳ vọng: changeset xóa `admin`, `admin2` có trong lịch sử, không còn người dùng nào trong `users`.

## Kịch bản 2 — Triển khai theo thứ tự (liên quan US-003, FR-009, FR-010)

1. Tạo Secret bằng `set-secret.sh` trong `flex-k8s` cho `flex-auth-service-secret` (chuỗi kết nối, khóa ký JWT, mật khẩu admin đầu tiên, giá trị giữ chỗ cho khóa RabbitMQ) và `flex-api-gateway-secret` (khóa ký JWT, cùng giá trị). Giá trị lấy từ biến môi trường, không gõ vào lệnh.
2. Chạy `restart.sh` lần lượt cho `flex-auth-service`, `flex-api-gateway`, `flex-microfrontend`, rồi `nginx`.
3. Kỳ vọng: `kubectl get pods` cho cả bốn ứng dụng ở trạng thái Ready; `kubectl rollout status` thành công cho từng Deployment; chạy lại `restart.sh` không tạo trùng hay mất dữ liệu (AC-009).

## Kịch bản 3 — Đăng nhập đầu-cuối (liên quan US-001, US-002)

Từ máy có thể tới NodePort của nginx k8s, dùng địa chỉ cổng vào làm gốc (`BASE`):

| Bước | Lệnh kiểm tra | Kỳ vọng |
| --- | --- | --- |
| Trang giao diện | `curl -i BASE/` | 200, trả trang Angular (không còn "Đang xây dựng") |
| Đăng nhập đúng | `curl -i -X POST BASE/api/auth/login` với tên đăng nhập và mật khẩu lấy từ biến môi trường | 200, nhận token (AC-001, AC-004) |
| Đăng nhập sai | Như trên, mật khẩu sai | 400, thông báo chung (AC-003) |
| Không token | `curl -i BASE/api/auth/me` | 401 từ gateway, không chuyển tiếp (AC-005) |
| Token hợp lệ | `curl -i -H "Authorization: Bearer token" BASE/api/auth/me` | 200 |
| Token sai hoặc hết hạn | Như trên với token hỏng | 401 |
| Đăng xuất | `curl -i -X POST -H "Authorization: Bearer token" BASE/api/auth/logout` | 200 |
| Trình duyệt | Mở `BASE/`, đăng nhập, đăng xuất; mở trang cần đăng nhập khi chưa đăng nhập | Về trang đăng nhập (AC-002, AC-010) |

## Kịch bản 4 — Lỗi và hồi phục (liên quan AC-006, AC-008, SC-004)

1. `kubectl scale deployment/flex-auth-service --replicas=0`, rồi gọi đăng nhập. Kỳ vọng: gateway trả 503 hoặc 504 trong vài giây, không treo (AC-006). Khôi phục `--replicas=1` và đăng nhập lại thành công.
2. `kubectl rollout restart` cho cả ba dịch vụ. Kỳ vọng: cả bộ Ready trở lại và đăng nhập được mà không can thiệp thêm (SC-004).
3. Tìm dịch vụ không khỏe chỉ bằng `kubectl get pods` và `kubectl describe` (AC-008).

## Kịch bản 5 — Không lộ bí mật và không cần broker (liên quan FR-012, SEC-002, TQ-004)

1. `kubectl logs` của ba dịch vụ và tìm tên đăng nhập, mật khẩu, chuỗi kết nối, token: kỳ vọng không xuất hiện.
2. Quét kho mã đã đổi (`flex-k8s`, `flex-api-gateway`, `flex-auth-service`, `flex-microfrontend`, `flex-environment`, `flex-database`) bằng `.claude/hooks/secret-guard.js` hoặc pre-commit: không có bí mật mới.
3. Auth khởi động và đăng nhập được khi chưa có RabbitMQ; bản ghi `outbox_messages` ở trạng thái chờ xử lý.

## Hoàn tác

- Ứng dụng: `kubectl rollout undo deployment/tên` (auth, gateway, FE); nginx: khôi phục ConfigMap về bản trước rồi `restart.sh nginx`.
- Dữ liệu: changeset xóa tài khoản là forward-only; muốn có lại tài khoản, tạo qua bootstrap. Không xóa PVC `postgres-data`.
