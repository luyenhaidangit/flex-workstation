# Kế hoạch triển khai: [TÍNH NĂNG]

**Branch**: `[NNNNNN-ten-tinh-nang]` | **Ngày**: [NGÀY] | **Chế độ Spec**: Compact | **Đặc tả**: [spec.md](./spec.md)

<!-- Plan Compact: sửa tối đa 2 repo, không đổi DB dùng chung, không breaking public contract. Giữ dưới ~14.000 ký tự: không chép lại nội dung spec.md, không thêm bảng cho phần không áp dụng. Research, entity và lệnh kiểm chứng ghi ngay tại đây, không sinh file rời. -->

## Phạm vi & Bối cảnh kỹ thuật

- **Hướng tiếp cận**: [Giải pháp được chọn, 2–3 câu]
- **Repo & Convention skill**: [Repo theo `repos.md` và skill áp dụng]
- **Ngôn ngữ / Framework / Phụ thuộc**: [Chỉ ghi phần liên quan]
- **Ngoài phạm vi kỹ thuật**: [Phần chủ đích không làm]

## Kiểm tra constitution

| Gate | Trạng thái | Dẫn chứng |
|------|------------|-----------|
| Scope & Traceability | Pass/Fail | [Ghi chú] |
| Test & Security | Pass/Fail | [Ghi chú] |
| Compatibility & DB Placement (VI) | Pass/Fail/Không áp dụng | [DB đích và repo migration nếu có] |
| Specialist Skill | Pass/Fail | [Skill đã áp dụng] |

## Quyết định thiết kế

| Mã | Quyết định | Lý do | Phương án đã loại |
|----|------------|-------|-------------------|
| DEC-001 | [Lựa chọn] | [Vì sao] | [Phương án khác] |

## Traceability

| Spec ID | Module / Path | Kiểm thử hoặc cách xác minh |
|---|---|---|
| FR-001 | [path thật] | [test hoặc command] |

## Thay đổi & Rủi ro

- **File tạo/sửa**: [Danh sách path thật]
- **Contract, dữ liệu, phân quyền**: [Thay đổi, hoặc "Không đổi"]
- **Luồng lỗi & thao tác lặp**: [Cách xử lý]
- **Rollout / Rollback**: [Cách triển khai và revert]
- **Observability**: [Log/metric cần có; dữ liệu cấm log]

## Kiểm chứng

- **Tự động**: `[command thật]`
- **Cần chạy trên server hoặc cần người dùng (task `[OPS]`)**: [Danh sách, hoặc "Không có"]

## Tác động tài liệu nghiệp vụ

- **Kết quả §20 của spec.md**: [CẦN CẬP NHẬT / CÓ CẬP NHẬT / KHÔNG CẦN CẬP NHẬT]

## Checklist sẵn sàng cho `/speckit-tasks`

- [ ] Phạm vi khớp MVP của `spec.md` và `repos.md` (nếu chạm repo con).
- [ ] Không còn câu hỏi kỹ thuật chặn thiết kế.
- [ ] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã có path và cách kiểm chứng.
