# Đặc tả tính năng: Trang web Publish Chat Mây

**Branch**: `000042-publish-chat-page`  
**Ngày tạo**: 2026-09-17  
**Chế độ Spec**: Compact  
**Trạng thái**: Hoàn thành  
**Ngày reconcile cuối**: 2026-12-29 — không đổi; kiểm thử: pass  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Tạo một trang web Publish Chat theo thiết kế Mây AI để người xem có thể dùng thử giao diện bắt đầu và hội thoại bằng dữ liệu mẫu trước khi tích hợp backend.

## 1. Bối cảnh & vấn đề

Người duyệt giao diện cần mở được bản demo bằng trình duyệt và thao tác qua luồng chat để kiểm tra bố cục, nội dung và cách chuyển trạng thái trước khi kết nối dịch vụ AI.

## 2. Mục tiêu

- **MT-001**: Người xem mở trực tiếp một trang web và trải nghiệm cả hai trạng thái trong cùng một phiên demo (SC-001–SC-003).

## 3. Phạm vi MVP

- **MVP-001**: Một trang web có địa chỉ mở trực tiếp, với hai trạng thái **Bắt đầu** và **Hội thoại** theo Figma.
- **MVP-002**: Dùng thử bằng câu hỏi tự nhập, gợi ý và hội thoại mẫu tại trình duyệt. Giao diện minh họa các chức năng ngoài MVP theo §8.

## 4. Người dùng & Bối cảnh

Người xem bản demo có địa chỉ trang để duyệt giao diện hoặc thử các thao tác chat cơ bản mà không cần tài khoản.

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Mở trang và bắt đầu trò chuyện (Ưu tiên: P1)

1. **AC-001**: **Cho trước** người xem có địa chỉ trang, **Khi** mở trực tiếp, **Thì** trang hiển thị trạng thái Bắt đầu, thanh bên, lời chào Mây, ô soạn, bốn gợi ý và thông tin nhận diện bản demo.
2. **AC-002**: **Cho trước** ô soạn ở trạng thái Bắt đầu, **Khi** người xem chọn một gợi ý, **Thì** ô soạn nhận nội dung gợi ý để người xem sửa hoặc gửi.
3. **AC-009**: **Cho trước** một trong hai trạng thái đang hiển thị, **Khi** người xem quan sát các điều khiển trong BR-002, **Thì** chúng có trạng thái chưa khả dụng và không kích hoạt thao tác.

### US-002 — Đọc và tiếp tục hội thoại demo (Ưu tiên: P1)

1. **AC-003**: **Cho trước** người xem nhập câu hỏi có nội dung, **Khi** gửi, **Thì** trang chuyển sang Hội thoại và thêm đúng một cặp câu hỏi và phản hồi mẫu, phân biệt bên gửi.
2. **AC-004**: **Cho trước** trang đang hiển thị hội thoại, **Khi** người xem chọn gợi ý hỏi tiếp rồi gửi, **Thì** cặp tin nhắn mới nối sau các lượt trước, đúng thứ tự.
3. **AC-005**: **Cho trước** ô soạn rỗng hoặc chỉ có khoảng trắng, **Khi** người xem cố gửi, **Thì** không có lượt mới và trạng thái trang giữ nguyên.

### US-003 — Mở hội thoại mẫu và tạo cuộc trò chuyện mới (Ưu tiên: P1)

1. **AC-006**: **Cho trước** thanh bên hiển thị danh sách mẫu, **Khi** người xem chọn một mục mẫu, **Thì** trang mở hội thoại tương ứng, hiển thị tiêu đề và đánh dấu mục đang mở. Chọn lại mục đang mở giữ nguyên nội dung hiện tại.
2. **AC-007**: **Cho trước** trang đang hiển thị hội thoại, **Khi** chọn **Trò chuyện mới**, **Thì** trang trở về Bắt đầu với ô soạn trống.
3. **AC-008**: **Cho trước** người xem đã thêm một lượt trong bản demo, **Khi** tải lại trang, **Thì** trang trở về Bắt đầu với dữ liệu mẫu ban đầu.

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Bắt đầu**: Chưa có tin nhắn trong cuộc trò chuyện mới. Các hội thoại có sẵn thuộc bộ dữ liệu mẫu.
- **Hội thoại**: Danh sách tin nhắn dài cuộn được và người xem vẫn tiếp cận được ô hỏi tiếp. Các trường hợp gửi rỗng, chọn lại hội thoại và tải lại theo AC-005–AC-008.

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Trang PHẢI mở trực tiếp ở trạng thái Bắt đầu, dùng tiếng Việt và thể hiện nhận diện Mây, bố cục hai vùng, tiêu đề Mây Pro, lời chào, khu vực soạn và bốn gợi ý **Viết nội dung**, **Lên ý tưởng**, **Phân tích dữ liệu**, **Lập trình** theo khung Figma `1:2`. *(US-001, AC-001)*
- **FR-002** `[P1]`: Trang PHẢI hiển thị trạng thái Hội thoại theo khung Figma `1:180` với tiêu đề, câu hỏi căn phải, phản hồi Mây căn trái, vùng gợi ý hỏi tiếp và ô soạn. Hội thoại mẫu **Kế hoạch ra mắt ứng dụng** PHẢI thể hiện nội dung ba giai đoạn như thiết kế. *(US-002, AC-003–AC-004, US-003, AC-006)*
- **FR-003** `[P1]`: Gợi ý PHẢI điền vào ô soạn để chỉnh sửa. Mỗi lần gửi hợp lệ PHẢI thêm đúng một lượt hỏi–đáp mẫu. Trang KHÔNG ĐƯỢC thêm lượt khi nội dung rỗng hoặc chỉ có khoảng trắng. *(US-001, AC-002, US-002, AC-003–AC-005)*
- **FR-004** `[P1]`: Thanh bên PHẢI hiển thị các hội thoại mẫu theo nhóm **Hôm nay** và **7 ngày qua**, cho phép mở từng hội thoại mẫu và trở về Bắt đầu qua **Trò chuyện mới**. Tải lại PHẢI khôi phục trạng thái ban đầu. *(US-003, AC-006–AC-008)*
- **FR-005** `[P1]`: Trang PHẢI hiển thị chỉ dấu bản demo ở cả hai trạng thái và phân biệt các điều khiển minh họa với các thao tác dùng được theo BR-002. *(US-001, AC-001, AC-009)*

## 8. Quy tắc nghiệp vụ

- **BR-001**: Phản hồi là nội dung mẫu cố định. Lượt nhập thử chỉ tồn tại trong phiên trang đang mở.
- **BR-002**: Các điều khiển Figma ngoài luồng demo, gồm Tìm kiếm, Dự án, hồ sơ, menu Mây Pro, menu tùy chọn, đính kèm, tìm trên web, microphone, chia sẻ, sao chép và tạo lại phản hồi, được hiển thị ở trạng thái chưa khả dụng. Trang KHÔNG ĐƯỢC báo các thao tác đó đã thành công.

## 9. Thực thể dữ liệu

- **Hội thoại demo**: Một chủ đề mẫu hoặc cuộc trò chuyện tạo trong phiên trang, gồm các tin nhắn theo thứ tự.
- **Tin nhắn demo**: Văn bản của người xem hoặc phản hồi mẫu của Mây, thuộc một hội thoại.
- **Gợi ý**: Nội dung điền trước vào ô soạn, gắn với trạng thái Bắt đầu hoặc Hội thoại.

## 10. Phân quyền & Bảo mật

- **SEC-001**: Người có địa chỉ bản demo được xem dữ liệu mẫu và thao tác trong phiên của mình. Trang KHÔNG ĐƯỢC dùng hồ sơ, lịch sử thật, gửi nội dung câu hỏi ra ngoài trình duyệt hoặc lưu nội dung người dùng qua lần tải lại.

## 11. Audit & Lịch sử thay đổi

Không áp dụng — bản demo chỉ dùng nội dung mẫu và dữ liệu tạm của phiên.

## 12. Yêu cầu phi chức năng

- **NFR-001**: Ở khung desktop 1440 × 900, các vùng chính giữ thứ tự và bố cục theo hai khung Figma. Ở chiều rộng 390 px, người xem vẫn mở được thanh bên, đọc tin nhắn và gửi câu hỏi mà không cuộn ngang trang.
- **NFR-002**: Người dùng bàn phím PHẢI tiếp cận được các thao tác thuộc MVP với chỉ báo focus nhìn thấy được.

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Từ địa chỉ bản demo, người xem thực hiện được cả hai đường vào Hội thoại, gồm gửi một câu hỏi mới và mở **Kế hoạch ra mắt ứng dụng** từ thanh bên.
- **SC-002**: Người xem gửi được ba lượt liên tiếp, thấy đúng ba câu hỏi và ba phản hồi mẫu đúng thứ tự, rồi trở về Bắt đầu bằng **Trò chuyện mới**.
- **SC-003**: Người xem hoàn tất luồng mở hội thoại mẫu, hỏi tiếp và tạo cuộc trò chuyện mới ở cả hai kích thước trong NFR-001.

## 14. Giả định & Ràng buộc

- Mặc định mở trạng thái Bắt đầu. Trên màn hình hẹp, thanh bên thu gọn và có thể mở lại.
- Mây và Mây Pro là tên hiển thị trong mẫu. Trang có một địa chỉ demo dùng chung, không chọn hoặc gắn Agent thật.

## 15. Ngoài phạm vi

- Tích hợp backend hoặc AI, xác thực tài khoản, lưu hay đồng bộ hội thoại, kết nối kênh Website với Agent đã phát hành và cấp link chia sẻ cho từng hội thoại.
- Triển khai lên môi trường production và cấu hình tên miền.

## 16. Rủi ro

Người xem có thể hiểu nhầm nội dung mẫu là phản hồi AI thực tế. Áp dụng chỉ dấu bản demo ở cả hai trạng thái theo FR-005.

## 17. Phụ thuộc

- [Figma Mây AI • Trò chuyện](https://www.figma.com/design/WnbILDERS8r1CG2U0ICAg7/M%C3%A2y-AI-%E2%80%A2-Tr%C3%B2-chuy%E1%BB%87n?node-id=0-1): khung `1:2` **Bắt đầu** và `1:180` **Hội thoại**.

## 18. Câu hỏi mở

Không có.

## Clarifications

<!-- Do /speckit-clarify quản lý. -->

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

Điều kiện chuyển sang plan do `speckit-cli.js setup-plan` kiểm: `checklists/requirements.md` không còn mục mở, §18 không còn marker làm rõ, §20 đã đánh giá.

## 20. Đánh giá tác động tài liệu nghiệp vụ

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: §3 và §15 giới hạn thay đổi ở bản demo giao diện dùng dữ liệu mẫu. Luồng kiểm tra Agent thực tế và vòng đời phát hành đã được mô tả trong tài liệu nghiệp vụ hiện có.
- **Tài liệu đã cập nhật**: Không áp dụng. Đã đối chiếu `docs/business/11-ai-chat-integration.md` và `docs/business/12-agent-creation-and-configuration.md`.
