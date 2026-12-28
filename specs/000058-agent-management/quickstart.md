# Quickstart: kiểm chứng quản lý AI Agent

Contract: [agents-api.md](./contracts/agents-api.md). Quy tắc dữ liệu: [data-model.md](./data-model.md).

## Điều kiện

- .NET SDK 9, Node.js 20 trở lên, Liquibase và công cụ PostgreSQL 16.
- Một database PostgreSQL cá nhân. KHÔNG chạy `update` tay vào database dùng chung.
- Biến `LIQUIBASE_COMMAND_URL`, `LIQUIBASE_COMMAND_USERNAME`, `LIQUIBASE_COMMAND_PASSWORD` trỏ tới database cá nhân.
- Cấu hình agent service đặt ngoài git.

## 1. Kiểm tra migration

Từ `flex-database`:

```bash
npm ci
npm test
bash scripts/db.sh check flex_core --offline
bash scripts/db.sh preview flex_core --offline
npm run test:postgres
```

Kết quả: mọi lệnh thành công; SQL xem trước không có thao tác mất dữ liệu; tạo mới và nâng cấp cho cùng schema.

Áp dụng vào database cá nhân: `bash scripts/db.sh update flex_core`.

## 2. Kiểm tra tự động

```bash
# flex-agent-service
dotnet build Flex.Agent.sln
dotnet test Flex.Agent.sln

# flex-microfrontend
npx ng test --watch=false --browsers=ChromeHeadless
npx ng build
```

## 3. Kịch bản đầu cuối

| # | Thao tác | Kết quả |
|---|---|---|
| 1 | Tạo Agent đủ ảnh, tên, vai trò, nhóm, chỉ dẫn; tải lại trang | Mọi trường đúng; "Chưa phát hành" (AC-001) |
| 2 | Tạo thiếu nhóm; tạo trùng tên; chọn ảnh quá 2 MB; tạo không ảnh | Ba trường hợp đầu báo lỗi đúng chỗ; trường hợp cuối dùng ảnh mặc định (AC-002–AC-005) |
| 3 | Sửa và lưu Agent ở cả ba trạng thái | Nội dung đổi, trạng thái giữ nguyên (AC-006) |
| 4 | Bấm Sửa từ danh sách | Mở trang chi tiết ở chế độ sửa (AC-007) |
| 5 | Sửa rồi bấm Hủy, bấm menu khác, bấm quay lại | Đều hỏi xác nhận (AC-008) |
| 6 | Tắt agent service rồi lưu | Báo lỗi một lần, nội dung còn nguyên (AC-009) |
| 7 | Lọc nhóm, trạng thái và từ khóa cùng lúc; lọc không có kết quả | Kết quả thỏa mọi điều kiện; có nút xóa bộ lọc (AC-010, AC-011) |
| 8 | Đổi tên Agent nhóm Marketing | Nhóm giữ nguyên (AC-012) |
| 9 | Phát hành, ngừng, kích hoạt lại | Trạng thái đúng; xác nhận ngừng có cảnh báo về kênh (AC-013, AC-014) |
| 10 | Xóa Agent chưa phát hành; xem menu của Agent đã phát hành | Xóa được; không có nút Xóa (AC-015, AC-016) |
| 11 | Mở danh sách ở hai tab; tab A phát hành, tab B xóa | Bị từ chối, nêu trạng thái hiện tại (AC-017) |
| 12 | Gọi API không có token, gồm cả endpoint ảnh | 401 (SEC-001) |
| 13 | Gửi chỉ dẫn chứa `<img src=x onerror=alert(1)>` qua API rồi mở trang xem và sửa | Không có mã nào chạy (SEC-002) |

## 4. Trùng tên đồng thời

Gửi hai yêu cầu tạo cùng tên cùng lúc tới service dùng PostgreSQL. Kết quả: một 201 và một 409 `AGENT_NAME_DUPLICATE`, không có 500.

## 5. Hiệu năng

Nạp 200 Agent vào database cá nhân, mở danh sách rồi lọc và tìm kiếm. Kết quả hiện trong vòng 1 giây (NFR-001).
