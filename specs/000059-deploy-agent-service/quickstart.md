# Quickstart kiểm chứng

## Trên máy, trước khi push

| # | Lệnh | Kết quả mong đợi | Phủ |
|---|---|---|---|
| 1 | `dotnet test Flex.Agent.sln` trong `flex-agent-service` | Đạt, gồm test duyệt mọi endpoint | AC-007, SC-004 |
| 2 | `dotnet test` trong `flex-auth-service` | Đạt, gồm bốn trạng thái của `release-check` | FR-010 |
| 3 | `bash tests/release.test.sh` trong `flex-k8s` | Đạt với bốn ứng dụng, gồm Agent bị 401 thì trả lại tag cũ | AC-010, AC-011, AC-013 |
| 4 | `bash tests/check-image.test.sh` (cần Docker) | Image sạch đạt; image có giá trị giả bị chặn, chỉ in tên khóa | AC-005, AC-006 |
| 5 | `bash tests/agent-db-access.test.sh` (cần Docker) | Đọc ghi được 8 bảng; `SELECT` trên `users` và `CREATE TABLE` bị từ chối | SEC-003 |
| 6 | Build image Agent, chạy `scripts/release/check-image.sh` | Mã thoát 0 | SC-003 |
| 7 | Chạy image với cấu hình như ConfigMap và PostgreSQL tạm, không có Redis | `/health` trả 200, danh sách Agent đọc được, kết nối kênh trả lỗi | AC-004, FR-003 |
| 8 | `kubectl apply --dry-run=client -R -f manifests/` | Không lỗi | — |

## Trên dev, sau khi được phép

Thứ tự triển khai ở `plan.md` mục Rollout.

| # | Kịch bản | Cách làm | Kết quả mong đợi | Phủ |
|---|---|---|---|---|
| 9 | Bí mật về cụm | `kubectl get externalsecret -A` | Mọi dòng `Ready=True` | AC-008, FR-005 |
| 10 | Bí mật còn giữ chỗ | Để `token_encryption_key` còn `CHANGE_ME` tới khi áp ExternalSecret của Agent, xem trạng thái rồi mới nhập giá trị | `Ready=False`, Pod Agent chưa chạy, log nêu tên khóa | AC-008 |
| 11 | Xác nhận qua web | Chạy *Deploy dev* cho Agent với tag đang chạy, `source=manual` | Thành công | FR-010, AC-009 |
| 12 | Chưa đăng nhập | Gọi `/api/v1/agents` và `/api/channels/instagram/connections` không kèm token | 401 cả hai | AC-007 |
| 13 | Quản lý Agent | Sau khi đưa giao diện lên: tạo có ảnh gần 2 MB, mở lại, sửa, phát hành, ngừng, kích hoạt lại; tạo Agent thứ hai rồi xóa | Không có lỗi hệ thống | AC-001, AC-002, AC-003, SC-001 |
| 14 | Kênh chưa mở | Bấm kết nối Facebook trong Agent | Thông báo không kết nối được, các phần khác vẫn dùng được | AC-004 |
| 15 | Phát hành thường | Merge một thay đổi nhỏ qua PR | PR không tạo image; sau merge, bản mới chạy trong 15 phút, không vào server | AC-009, AC-012, SC-002, NFR-001 |
| 16 | Bản lỗi | Phát hành bản cố ý không khởi động, gọi web liên tục | Trở về bản cũ trong 5 phút, có email, web không gián đoạn | AC-010, NFR-001, NFR-003 |
| 17 | Chọn bản cũ | *Deploy dev* với tag trước, `source=manual` | Chạy đúng tag cũ, không build lại | AC-013 |
| 18 | Theo dõi 24 giờ | `free -m`, `kubectl get pods -A`, tìm `OOMKilled` trong `kubectl describe pod` | Không có dịch vụ bị dừng vì thiếu bộ nhớ, đăng nhập vẫn được | NFR-002, SC-005 |
