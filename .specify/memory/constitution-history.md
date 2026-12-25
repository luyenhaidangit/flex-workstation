# Lịch sử constitution

## Lịch sử thay đổi

| Phiên bản | Ngày | Người thay đổi | Thay đổi | Lý do |
|-----------|------|----------------|----------|-------|
| 1.6.2 | 2026-12-25 | Nhóm Flex | §8: `Chờ vận hành` gồm cả khi task code còn lại đang chờ task `[OPS]` | Feature không bị giữ ở `Đang triển khai` khi không còn code nào làm được ngay |
| 1.6.1 | 2026-12-25 | Nhóm Flex | Tách chi tiết §2, §5, §6 sang `constitution-reference.md`, `constitution.md` chỉ giữ quy tắc bắt buộc, gate và Definition of Done; không đổi nghĩa quy tắc | Mỗi lệnh Speckit nạp constitution một lần, phần lý do và cách kiểm tra ít khi cần |
| 1.6.0 | 2026-12-25 | Nhóm Flex | §4: spec đã đóng là lịch sử; §5 II: `speckit-implement` tự sinh `tasks.md` cho Compact; chuyển §9–§11 sang `constitution-reference.md` | Gỡ mâu thuẫn với `AGENTS.md`, bớt một lệnh cho Compact và giảm context nạp mỗi lệnh |
| 1.4.0 | 2026-11-26 | Nhóm Flex | Bổ sung chế độ `Compact` trong Spec Track, tích hợp Spec Reconciliation + Final Specialist Review + chốt `Trạng thái: Hoàn thành` vào nhánh `converged` của `speckit-converge`, và kiểm tra tĩnh qua `scripts/speckit-cli.js` | Giảm ~60% overhead template/artifact cho feature nhỏ và khép kín bước kết sổ cuối pipeline vốn dễ bị bỏ sót |
| 1.3.0 | 2026-08-15 | Nhóm Flex | Bổ sung Specialist Skill Gate và final specialist review sau converge | Bảo đảm Speckit luôn route và áp dụng skill Flex phù hợp với artifact thực tế, không chỉ kiểm coverage spec/plan/tasks |
| 1.2.1 | 2026-08-05 | Nhóm Flex | Bổ sung câu hỏi kiểm tra database đích/repo migration (Nguyên tắc VI) vào Checklist review tối thiểu (Section 9) | Section 9 thiếu mục kiểm tra tương ứng Nguyên tắc VI dù đã lan sang `plan-template.md`, khiến reviewer có thể bỏ sót rủi ro |
| 1.2.0 | 2026-07-11 | Nhóm Flex | Mở rộng constitution theo template hiện hành, thêm gate/DoD/exception/source-of-truth và làm rõ cú pháp command đa agent | Đồng bộ constitution với template Speckit tiếng Việt và quy tắc làm việc của workspace |
| 1.1.1 | 2026-07-08 | Nhóm Flex | Làm rõ vai trò command Speckit và Việt hóa label hiển thị | Đồng bộ workflow Spec-Before-Code |
| 1.1.0 | 2026-07-05 | Nhóm Flex | Thiết lập nguyên tắc workstation ban đầu | Khởi tạo governance cho `flex-workstation` |

## Báo cáo đồng bộ 1.4.0

```text
BÁO CÁO TÁC ĐỘNG ĐỒNG BỘ
==================
Thay đổi phiên bản: 1.3.0 -> 1.4.0
Section đã sửa:
  - Nguyên tắc II (Spec trước code) & Section 8 (Definition of Done): bổ sung chế độ Compact Spec Track, kiểm tra tĩnh qua scripts/speckit-cli.js và gộp Spec Reconciliation + Final Specialist Review + chốt Trạng thái: Hoàn thành vào nhánh converged của speckit-converge
Đã thêm: Không có section mới
Đã bỏ: Không có
Lý do: Giảm ~60% chi phí token template, xóa ma sát cho feature nhỏ 1 repo bằng chế độ Compact, và khép kín bước kết sổ cuối pipeline vốn dễ bị bỏ sót.
Template đã cập nhật:
  ✅ .specify/templates/plan-template.md — bổ sung Chế độ Spec (Compact nhúng thẳng research/data/quickstart), bắt buộc repos.md
  ✅ .specify/templates/spec-template.md — bổ sung Chế độ Spec, gọn hóa §19 và hướng dẫn inline
  ✅ .specify/templates/tasks-template.md — tách quy tắc sinh task sang references/task-generation-rules.md
  ✅ .specify/templates/requirements-template.md — mặc định [Status: Chưa kiểm], đồng bộ bước /speckit-docbiz
  ✅ .specify/templates/checklist-template.md — tinh gọn khung output
  ⚠ .specify/templates/constitution-template.md — là template generic, không mang nội dung đặc thù workstation
    (tương tự dòng sub-repo ở Nguyên tắc V), không cập nhật theo chủ đích
  ✅ .specify/templates/commands/*.md — không tồn tại trong workspace này
Tài liệu đã cập nhật: Không cần, amendment chỉ sửa checklist nội bộ constitution
TODO hoãn lại: Không có
```
