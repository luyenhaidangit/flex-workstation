# Tasks: Trang web Publish Chat Mây

**Đầu vào** — `spec.md`, `plan.md` · **Chế độ Spec** — Compact

## Phase 1: User Story 1 - Mở trang và bắt đầu trò chuyện (P1)

**Independent Test** — Mở `/assets/publish-chat/index.html` khi backend tắt, kiểm tra lời chào, bốn gợi ý và nhãn demo. Kiểm tra bố cục trực tiếp bằng ảnh tham chiếu Figma.

- [X] T001 [US1] Dựng thanh bên, lời chào, form có nhãn, gợi ý và điều khiển minh họa vô hiệu hóa trong `flex-microfrontend/src/assets/publish-chat/index.html`. *(MVP-001, FR-001, FR-005, AC-001, AC-009, BR-002)*
- [X] T002 [US1] Định dạng hai vùng desktop, trạng thái thu gọn ở 390 px, dấu focus và nhận diện Mây bằng `flex-microfrontend/src/assets/publish-chat/publish-chat.css`. *(FR-001, FR-005, NFR-001, NFR-002)*
- [X] T003 [US1] Thêm thao tác điền gợi ý để sửa trước khi gửi và mở/đóng thanh bên trong `flex-microfrontend/src/assets/publish-chat/publish-chat.js`. *(FR-003, AC-002, NFR-002)*

## Phase 2: User Story 2 - Đọc và tiếp tục hội thoại demo (P1)

**Independent Test** — Điền ba câu hỏi, gửi và kiểm tra đúng vai trò, thứ tự, ô soạn và phản hồi mẫu. Dùng Network và Application để kiểm tra dữ liệu của phiên.

- [X] T004 [US2] Dựng vùng transcript, tiêu đề, gợi ý hỏi tiếp và điều khiển bản mẫu trong `flex-microfrontend/src/assets/publish-chat/index.html` (phụ thuộc T001). *(MVP-002, FR-002, FR-005, AC-009, BR-002)*
- [X] T005 [US2] Tách phản hồi cố định và dữ liệu tám hội thoại mẫu, gồm kế hoạch ba giai đoạn, vào `flex-microfrontend/src/assets/publish-chat/publish-chat-data.js`. *(FR-002, BR-001, FR-004)*
- [X] T006 [US2] Hoàn thiện submit, hiển thị văn bản an toàn, từ chối khoảng trắng, cuộn tới lượt mới và điền gợi ý hỏi tiếp trong `flex-microfrontend/src/assets/publish-chat/publish-chat.js` (phụ thuộc T003, T004, T005). *(FR-002, FR-003, AC-003, AC-004, AC-005, BR-001, SEC-001, SC-002)*

## Phase 3: User Story 3 - Mở hội thoại mẫu và tạo cuộc trò chuyện mới (P1)

**Independent Test** — Mở các hội thoại ở hai nhóm, hỏi tiếp, chọn lại mục đang mở, nhấn Trò chuyện mới và tải lại.

- [X] T007 [US3] Kết nối danh sách hai nhóm, chọn lại cuộc đang mở, giữ lượt trong phiên và đặt lại qua Trò chuyện mới hoặc tải lại trong `flex-microfrontend/src/assets/publish-chat/publish-chat.js` (phụ thuộc T006). *(FR-004, AC-006, AC-007, AC-008, SEC-001, SC-001, SC-002)*

## Phase 4: Kiểm chứng

- [X] T008 Chạy máy chủ tĩnh bằng `python3 -m http.server 4173 --bind 127.0.0.1 --directory src` từ repo frontend. Kiểm chứng UI 1440 × 900 và 390 px, focus, toàn bộ điều khiển minh họa, nội dung thử không đi qua Network hoặc storage. *(FR-005, BR-002, SEC-001, NFR-001, NFR-002, SC-001, SC-002, SC-003)*
- [X] T009 Chạy `npm run build -- --configuration development` từ repo frontend. Kiểm tra file demo trong `dist/skote/assets/publish-chat/index.html` và mở `/publish` trên máy chủ Angular để kiểm tra màn hình Instagram.

## Yêu cầu hoãn

- Không có.

## Validation Commands

Các lệnh bên dưới chạy từ `flex-microfrontend`.

- **Cú pháp** — `node --check src/assets/publish-chat/publish-chat.js` và `node --check src/assets/publish-chat/publish-chat-data.js`.
- **Trình duyệt** — `python3 -m http.server 4173 --bind 127.0.0.1 --directory src`, mở demo và thực hiện T008.
- **Gói build** — `npm run build -- --configuration development` và `test -f dist/skote/assets/publish-chat/index.html`. Phục vụ gói cục bộ và kiểm tra `/publish` mở màn hình Instagram.

<!-- plan-hash: 9b99922a5f07 -->
