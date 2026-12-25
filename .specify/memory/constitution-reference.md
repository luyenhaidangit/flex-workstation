# Constitution — phần tra cứu

Thuộc constitution và có hiệu lực như `constitution.md`. Đọc khi review PR, khi ghi ngoại lệ hoặc khi sửa constitution.

---

## 9. Checklist review tối thiểu

Reviewer PHẢI kiểm tra:

- Scope có khớp spec không?
- Requirement P1/P2 có trace sang plan/task/test không?
- Có còn câu hỏi `CẦN LÀM RÕ` chặn task/code/release không?
- Có thay API/contract không? Consumer bị ảnh hưởng là ai?
- Có thay dữ liệu/schema không? Migration/backfill/rollback thế nào?
- Có permission/security impact không?
- Có log/trace đủ debug không? Có lộ dữ liệu nhạy cảm không?
- Có task/test cho rủi ro chính không?
- Có over-engineering hoặc abstraction ngoài scope không?
- Có chạm source code sub-repo khi yêu cầu chỉ thuộc workstation không?
- Nếu feature có thay đổi database/schema/migration: `plan.md` đã xác định đúng database đích và repo chứa migration, có dẫn chứng `system-map.md` hoặc tiền lệ spec không? (Constitution VI)

---

## 10. Ngoại lệ và biện minh độ phức tạp

Mọi ngoại lệ với constitution PHẢI ghi rõ:

- Nguyên tắc bị vi phạm
- Lý do cần vi phạm
- Phương án đơn giản hơn đã xem xét
- Rủi ro chấp nhận
- Người phê duyệt
- Kế hoạch xử lý sau nếu có

Mỗi ngoại lệ PHẢI có trạng thái:

- `Proposed`: Đang đề xuất
- `Approved`: Đã được phê duyệt
- `Rejected`: Bị từ chối
- `Expired`: Hết hiệu lực
- `Resolved`: Đã xử lý xong

Format ngoại lệ chuẩn:

| ID | Nguyên tắc vi phạm | Lý do | Rủi ro | Người phê duyệt | Trạng thái | Hạn xử lý |
|----|--------------------|-------|--------|------------------|------------|-----------|
| EX-001 | Principle | Lý do | Rủi ro | Tên | Approved | 2026-07-11 |

Nếu ngoại lệ ảnh hưởng release, ngoại lệ PHẢI được phản ánh trong `plan.md` và review/release note tương ứng.

---

## 11. Quản trị

- Constitution có hiệu lực cao hơn template, practice cá nhân và đề xuất tự động từ AI.
- Mọi thay đổi constitution PHẢI có lý do, người phê duyệt và lịch sử thay đổi.
- Thay đổi nguyên tắc cốt lõi PHẢI cập nhật các template liên quan: `spec-template.md`, `plan-template.md`, `tasks-template.md`.
- Nếu plan hoặc task vi phạm constitution, PHẢI ghi ngoại lệ trong `plan.md`.
- Mọi PR/review PHẢI xác minh các gate liên quan đã pass hoặc có ngoại lệ được phê duyệt.
- Khi thay đổi hành vi Speckit/template/runtime, PHẢI cập nhật tài liệu tương ứng trong `core/speckit/`.
- Khi thay đổi onboarding hoặc cấu trúc workspace, PHẢI cập nhật `core/setup/onboarding.md` hoặc `core/architecture/system-map.md`.
- Version dùng SemVer:
  - **MAJOR**: xóa hoặc tái định nghĩa nguyên tắc cốt lõi/gate bắt buộc theo cách không tương thích.
  - **MINOR**: thêm nguyên tắc, section hoặc gate mới; mở rộng guidance có hiệu lực kiểm tra.
  - **PATCH**: làm rõ, sửa diễn đạt, ví dụ, lỗi chính tả hoặc tinh chỉnh không đổi nghĩa.
