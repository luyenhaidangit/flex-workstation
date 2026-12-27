# Quickstart kiểm chứng

Điều kiện: OpenBao đã mở khóa, các khóa trong [secret-contract](contracts/secret-contract.md) có giá trị thật, đã chạy các bước chuẩn bị một lần ở `plan.md` mục Rollout.

| # | Kịch bản | Cách làm | Kết quả mong đợi | Phủ |
|---|---|---|---|---|
| 1 | Bí mật tự về cụm | `kubectl get externalsecret -A` | Mọi dòng `Ready=True`; Auth `Running` | AC-001 |
| 2 | Giá trị chưa điền | Trong namespace thử, trỏ tới khóa còn `CHANGE_ME` khi Secret đã có giá trị cũ | `Ready=False`, Secret cũ giữ nguyên, thông báo nêu tên khóa | AC-003 |
| 3 | Đổi khóa ký | Đổi `jwt_secret_key` ở OpenBao, chờ Secret đồng bộ; xác nhận Pod chưa đổi; bấm Restart Auth và Gateway trên Argo CD | Pod không tự khởi động lại; sau khi Restart thì đăng nhập lại được, web không gián đoạn, `flex-apps` không báo lệch | AC-002, SC-005 |
| 4 | Phát hành thường | Merge thay đổi nhỏ ở từng app | Endpoint phiên bản trả commit mới, không ai vào server | AC-005, SC-001 |
| 5 | Chỉ sửa tài liệu | Merge thay đổi `README.md` | Không có lượt phát hành | AC-008 |
| 6 | Đăng nhập lần đầu | Mở web, đăng nhập `admin` | Vào được hệ thống | AC-009, SC-002 |
| 7 | Bản lỗi | Phát hành image cố ý không khởi động, đồng thời gọi web liên tục | Web không gián đoạn, tag cũ trở lại, có email của GitHub (thêm email Argo CD nếu bật) | AC-010, AC-012, SC-003 |
| 8 | PR có test hỏng | Mở PR | PR báo đỏ, không có image mới | AC-006, AC-013 |
| 9 | Quay lại bản trước | Chạy `deploy.yml` với tag cũ, `source=manual` | Dev chạy tag cũ, không build lại | AC-015 |
| 10 | Quyền tài khoản Auth | Đăng nhập `flex_auth_app`, thử `CREATE TABLE`, `DROP TABLE users` | Bị từ chối; `SELECT` trên `users` được | SEC-004 |
| 11 | OpenBao không sẵn sàng | Trong namespace thử, dùng store trỏ địa chỉ sai | Secret cũ giữ nguyên, có cảnh báo | AC-004 |
| 12 | Tra phiên bản | Đọc endpoint phiên bản rồi mở commit | Dưới 1 phút | AC-007, SC-004 |
| 13 | Đổi mật khẩu database | Đổi `db_password`, chờ Secret đồng bộ, bấm Restart Auth ngay | Pod Auth mới chờ rồi đăng nhập được database, đăng nhập web được | BR-008 |
