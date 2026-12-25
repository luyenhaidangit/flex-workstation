# Checklist chất lượng đặc tả: [TÊN TÍNH NĂNG]

## Metadata

**Mục đích**: Xác nhận `spec.md` đủ rõ, đầy đủ và sẵn sàng trước khi chuyển sang `/speckit-clarify`, `/speckit-docbiz` và `/speckit-plan`.  
**Checklist ID**: `REQ-[NNNNNN]`  
**Ngày tạo**: [NGÀY]  
**Người review**: {{GIT_USER_NAME}}  
**Trạng thái review**: Đang review  
**Lần review**: Lần 1  
**Tính năng**: [spec.md](../spec.md)  
**Artifact chính được kiểm tra**: `spec.md`  
**Nguồn tham chiếu**: `constitution.md`, `spec.md`

---

## Kết quả tổng hợp

**Trạng thái**: [Pass / Pass có điều kiện / Fail]  
**Tổng số item**: 6 | **Pass**: [N] | **Fail**: [N] | **Không áp dụng**: [N] | **Blocker fail**: [N]  
**Bước tiếp theo được phép**: `/speckit-clarify` (nếu còn mơ hồ) → `/speckit-docbiz` (bắt buộc nếu `spec.md §20` còn `CHƯA ĐÁNH GIÁ`) → `/speckit-plan`

**Quy tắc kết luận & checkbox**:
- `Pass` (không có `[Blocker]`/`[High]` fail), `Không áp dụng` (đã review và xác nhận không liên quan), và `Fail (ngoại lệ đã phê duyệt)` (có đủ thông tin ở bảng ngoại lệ bên dưới): dùng `[x]` và không chặn gate `/speckit-implement`.
- `Fail` chưa phê duyệt hoặc `Chưa kiểm`: dùng `[ ]` và chặn gate.

---

## Tiêu chí cần phán đoán

<!-- Phần kiểm bằng máy (placeholder, thiếu section, FR không trace, marker làm rõ) do `speckit-cli.js validate --stage specify` đảm nhận, không chấm lại ở đây. -->

- [ ] CHK001 `[High]` `[Status: Chưa kiểm]` Spec chỉ mô tả WHY/WHAT, stakeholder không chuyên đọc hiểu được, không lẫn chi tiết implementation. [Clarity]
- [ ] CHK002 `[Blocker]` `[Status: Chưa kiểm]` Mỗi requirement kiểm thử được; không có hai cách hiểu về phạm vi, quyền hoặc dữ liệu. [Measurability]
- [ ] CHK003 `[High]` `[Status: Chưa kiểm]` Acceptance criteria phủ luồng chính, luồng lỗi và thao tác lặp; success criteria đo được. [Coverage]
- [ ] CHK004 `[High]` `[Status: Chưa kiểm]` Phạm vi MVP, ngoài phạm vi, phụ thuộc và giả định không mâu thuẫn nhau và khớp hiện trạng hệ thống. [Consistency]
- [ ] CHK005 `[High]` `[Status: Chưa kiểm]` Phân quyền, dữ liệu nhạy cảm, audit và rủi ro được ghi đúng mức với feature này. [Constitution]
- [ ] CHK006 `[Medium]` `[Status: Chưa kiểm]` Quy mô đủ nhỏ để giao trong một đợt; nếu dự kiến trên ~40 task thì đã đề xuất tách. [Readiness]

---

## Ghi chú khi có item Fail

Khi item có `Status: Fail`, ghi trực tiếp ngay bên dưới item đó các trường: `Phát hiện`, `Ảnh hưởng`, `Đề xuất`, `Tham chiếu`, `Owner`, `Hạn xử lý`.

## Ngoại lệ được phê duyệt

| Item | Lý do ngoại lệ | Rủi ro chấp nhận | Owner | Hạn xử lý | Người phê duyệt | Hạn xem lại |
|------|----------------|------------------|-------|------------|------------------|-------------|
| Không áp dụng | Không áp dụng | Không áp dụng | Không áp dụng | Không áp dụng | Không áp dụng | Không áp dụng |

---

## Kết luận và hành động tiếp theo

**Kết quả checklist**: [Pass / Pass có điều kiện / Fail]  
**Có được chuyển bước tiếp theo không**: [Có / Không]  
**Bước tiếp theo được đề xuất**: [`/speckit-clarify` hoặc `/speckit-docbiz` trước khi sang `/speckit-plan`]
