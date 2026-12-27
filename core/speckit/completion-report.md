# Báo cáo cuối mỗi bước Speckit

Với lệnh gắn với feature, đặt `ACTIVE_FEATURE_DIRECTORY: <thư mục>` ở dòng đầu sau khi xác định được feature. Với `speckit-constitution`, bắt đầu trực tiếp bằng mục tiêu.

- **Mục tiêu** — Một câu nêu ai cần làm được việc gì và vì sao. Với constitution, nêu vấn đề của quy trình cần giải quyết.
- **Kết quả bước này** — Nêu điều đã chốt, đã làm hoặc đã xác minh. Gắn đường dẫn tài liệu, task ID và kết quả kiểm tra vào nội dung liên quan. Phân biệt phép kiểm đã chạy với việc còn chờ xác minh.
- **Còn vướng** — Chỉ hiện khi có việc cần chú ý. Nêu ảnh hưởng, ai cần xử lý nếu đã xác định và bằng chứng để đi tiếp. Với `[OPS]`, giữ lệnh, nơi chạy và bằng chứng theo hướng dẫn của skill.
- **Bước tiếp theo** — Đề xuất một hành động phù hợp với trạng thái thực tế, kèm mục đích và điều kiện thực hiện. Khi ghi tên lệnh trong báo cáo, dùng cú pháp của runtime hiện tại: `$speckit-*` trong Codex, `/speckit-*` trong Claude Code và Antigravity. Bỏ mục này khi đã hết việc cần làm hoặc quyết định.

Viết tiếng Việt có dấu. Mỗi mục thường cần một hoặc hai câu. Đặt bảng findings, coverage và chi tiết bắt buộc của từng lệnh sau phần tóm tắt. Nêu ảnh hưởng cụ thể trước mã trạng thái kỹ thuật. Khi bước chưa đạt hoặc chỉ chạy một phần, chỉ rõ phần đã hoàn tất và phần còn thiếu. Dừng sau báo cáo để người dùng chủ động gọi lệnh kế tiếp.

Khi skill dùng `status --json`, trình bày hành động và lý do từ `decision` theo cú pháp của runtime. Nếu đang chờ vận hành, nói rõ cần rà code trước hay đã đến lượt thực hiện task `[OPS]`.

## Ví dụ đủ điều kiện đi tiếp

`ACTIVE_FEATURE_DIRECTORY: specs/000123-kiem-tra-ket-noi`

**Mục tiêu** — Người vận hành cần biết kết nối có hoạt động trước khi xuất bản cấu hình.

**Kết quả bước này** — `specs/000123-kiem-tra-ket-noi/spec.md` dùng chế độ `Compact` và đã chốt hai tình huống gồm kết nối thành công và kết nối lỗi có hướng dẫn xử lý. Checklist yêu cầu đã đạt. §20 ghi `KHÔNG CẦN CẬP NHẬT` vì tài liệu vận hành đã mô tả bước kiểm tra trước khi xuất bản.

**Bước tiếp theo** — Gọi `$speckit-plan` để xác định repo cần sửa và cách kiểm thử hai tình huống.

## Ví dụ chờ vận hành

`ACTIVE_FEATURE_DIRECTORY: specs/000123-kiem-tra-ket-noi`

**Mục tiêu** — Người vận hành cần biết kết nối có hoạt động trước khi xuất bản cấu hình.

**Kết quả bước này** — Đã hiển thị kết quả kiểm tra trong màn hình xuất bản. Unit test cho hai tình huống đã đạt. Code đã qua review và feature đang ở trạng thái `Chờ vận hành`.

**Còn vướng** — Cần người phụ trách môi trường dev xác nhận thông báo lỗi hiển thị với cấu hình kết nối không hợp lệ.

**Bước tiếp theo** — Thực hiện việc vận hành bên dưới. Sau khi có bằng chứng và đủ điều kiện về tài liệu, gọi `$speckit-converge` để đối chiếu và đóng feature.

- `T012 [OPS]` — Trên màn hình xuất bản ở dev, chọn cấu hình kết nối mock gây lỗi và bấm **Kiểm tra kết nối**. Gắn ảnh thông báo lỗi vào task trong `tasks.md`.
