# Kế hoạch triển khai: Trang web Publish Chat Mây

**Branch**: `000042-publish-chat-page` | **Ngày**: 2026-12-29 | **Chế độ Spec**: Compact | **Đặc tả**: [spec.md](./spec.md)

## Phạm vi & Bối cảnh kỹ thuật

- **Hướng tiếp cận** — Trang tĩnh độc lập tại `/assets/publish-chat/index.html`, chứa hai trạng thái trong cùng một tài liệu. `flex-microfrontend/angular.json` đã khai báo `src/assets` cho build và serve. Cùng một bộ file có thể xem thử qua máy chủ tĩnh cục bộ trước khi build Angular.
- **Repo & Convention skill** — Theo [repos.md](./repos.md), mã thuộc `flex-microfrontend`. Áp dụng `flex-repo-scope` để giới hạn phạm vi, `flex-codebase-architect` để chọn vị trí và tái sử dụng có kiểm chứng, cùng `flex-frontend-engineering` để đối chiếu trang hiện hữu, ngôn ngữ giao diện và biểu tượng.
- **Ngôn ngữ / Framework / Phụ thuộc** — HTML, CSS và JavaScript chạy trong trình duyệt, dùng tài nguyên cục bộ. Tận dụng bộ Boxicons có sẵn tại `flex-microfrontend/src/assets/fonts/boxicons.woff2` cho các nút có biểu tượng phù hợp. Build Angular 16 hiện có đóng gói nguyên thư mục tài nguyên. Không thêm package npm.
- **Ngoài phạm vi kỹ thuật** — API, Agent thật, cơ chế lưu phiên, xác thực, hạ tầng phát hành, domain và thay đổi trên các route nghiệp vụ hiện có.

## Kiểm tra constitution

| Gate | Trạng thái | Dẫn chứng |
|------|------------|-----------|
| Scope & Traceability | Pass | Một repo mã. Bảng bên dưới nối yêu cầu đến file và bước kiểm chứng. Bước lập plan chỉ cập nhật artifact Speckit. |
| Test & Security | Pass ở bước thiết kế | Kiểm tra luồng trên trình duyệt, ở hai kích thước và bằng bàn phím. Nội dung thử được hiển thị như văn bản và chỉ ở bộ nhớ. |
| Compatibility & DB Placement (VI) | Không áp dụng phần DB | Không có migration hay thay đổi contract. Kiểm tra gói build chứa trang tĩnh và route Instagram vẫn mở đúng màn hình. |
| Specialist Skill | Pass | Đã đối chiếu manifest, cấu trúc Angular, module Publish hiện có, trang Chat, khung chat xem trước Agent và tài nguyên giao diện. |
| Complexity | Pass | Một trang, một form soạn, dữ liệu mẫu cục bộ và không có dịch vụ dùng chung hoặc package mới. |
| Observability & Release | Không áp dụng cho production | Dùng Network, Console và smoke test cục bộ. Plan không yêu cầu phát hành lên môi trường vận hành. |

## Quyết định thiết kế

| Mã | Quyết định | Lý do và nguồn | Phương án đã loại |
|----|------------|-----------------|-------------------|
| DEC-001 | Đặt trang tại `src/assets/publish-chat/index.html` trong repo frontend. | `angular.json` đã copy toàn bộ `src/assets`. `src/app/app-routing.module.ts` và `pages/publish/publish.component.ts` cho thấy `/publish` đang dùng cho Instagram và callback OAuth. `core/services/app-initializer.service.ts` và `core/auth/auth.service.ts` cho thấy Angular bootstrap có thể gọi backend nếu trình duyệt đang có phiên đăng nhập. Trang độc lập hoạt động kể cả khi backend tắt và cùng trình duyệt đó đang có phiên Flex. | Thay `/publish` có thể làm hỏng callback Instagram. Thêm route Angular kéo theo bootstrap hiện tại. Mở riêng một project build tăng cấu hình cho một trang. |
| DEC-002 | Dùng một form soạn và một vùng hội thoại trong cùng trang. Tách fixture khỏi xử lý sự kiện, giữ CSS cục bộ. | `pages/chat/chat.component.ts` có mẫu gửi form, dữ liệu mẫu và vùng cuộn để tham khảo. Component đó phụ thuộc Angular và SimpleBar. `features/agent-catalog/components/agent-editor-wizard/agent-editor-wizard.component.ts` phụ thuộc `AgentChatService` và Agent thật. Không tìm thấy composer độc lập phù hợp trong `shared/` và `core/components/`. | Nhúng nguyên component chat có sẵn hoặc tạo service, store và lớp trừu tượng dùng chung cho một trang. |
| DEC-003 | Bố cục và nội dung theo hai khung Figma, cùng trạng thái thu gọn thanh bên trên màn hình hẹp. | Khung `1:2` và `1:180` tại §17 của spec dùng cùng thanh bên. Tham chiếu tỷ lệ desktop 268 px cho thanh bên và tối đa khoảng 760 px cho cột chat. Dùng logo Mây từ lớp thiết kế nếu xuất được và lưu cục bộ, kiểm tra tương phản và focus. | Dùng nguyên bố cục quản trị Skote làm mất cấu trúc trang trong Figma. Nhúng ảnh chụp toàn màn hình không hỗ trợ tương tác hoặc bàn phím. |

## Traceability

Các đường dẫn ở cột giữa tính từ gốc `flex-microfrontend`.

| Spec ID | Module / Path | Kiểm thử hoặc cách xác minh |
|---|---|---|
| US-001, FR-001, AC-001–AC-002 | `src/assets/publish-chat/index.html`, `publish-chat.css`, `publish-chat.js` cùng thư mục | Mở địa chỉ trực tiếp khi backend tắt. Đối chiếu bốn gợi ý và lời chào, chọn từng gợi ý, sửa trong ô soạn trước khi gửi. |
| US-002, FR-002–FR-003, AC-003–AC-005, BR-001, SC-002 | `src/assets/publish-chat/publish-chat.js`, `publish-chat-data.js` cùng thư mục | Gửi ba lượt qua cả nút Gửi và gợi ý hỏi tiếp. Kiểm tra đúng thứ tự và vai trò. Thử ô rỗng và khoảng trắng. Cuộn transcript dài và xác nhận vẫn tiếp cận được ô hỏi tiếp. |
| US-003, FR-004, AC-006–AC-008, SC-001 | `src/assets/publish-chat/publish-chat.js`, `publish-chat-data.js` cùng thư mục | Mở lần lượt các mục mẫu, đối chiếu ba giai đoạn của **Kế hoạch ra mắt ứng dụng**, chọn lại mục đang mở sau khi thêm lượt. Dùng **Trò chuyện mới** và sau đó tải lại trang để kiểm tra hai cách đặt lại. |
| FR-005, BR-002, AC-009 | `src/assets/publish-chat/index.html`, `publish-chat.js` cùng thư mục | Kiểm tra chỉ dấu bản demo trên hai trạng thái, điều khiển minh họa bị vô hiệu hóa và không báo thành công. |
| SEC-001 | `src/assets/publish-chat/publish-chat.js`, `publish-chat-data.js` cùng thư mục | Dùng một chuỗi nhận diện riêng trong câu hỏi. Xác minh Network không mang chuỗi này và Application không ghi nó vào storage. Kiểm tra tải lại và mở ở tab mới. Kiểm tra ký tự HTML hiển thị nguyên văn. |
| NFR-001–NFR-002, SC-003 | `src/assets/publish-chat/index.html`, `publish-chat.css`, `publish-chat.js` cùng thư mục | Chạy luồng mẫu và hỏi tiếp ở 1440 × 900 và chiều rộng 390 px. Đối chiếu Figma, kiểm tra thanh bên ở màn hình hẹp, chữ dài, cuộn dọc và không cuộn ngang trang. Dùng Tab, Shift+Tab, Enter hoặc Space để thao tác và kiểm tra focus. |

## Thay đổi & Rủi ro

- **File tạo/sửa** — Tạo `flex-microfrontend/src/assets/publish-chat/index.html`, `publish-chat.css`, `publish-chat.js` và `publish-chat-data.js` cùng thư mục. Đặt ảnh nhận diện Mây cục bộ cùng thư mục nếu xuất từ thiết kế. HTML tham chiếu file bằng đường dẫn tương đối. Phạm vi build hiện tại đủ để copy thư mục này.
- **Contract, dữ liệu, phân quyền** — Một đường dẫn HTML mở trực tiếp, không thêm endpoint API. Fixture gồm hội thoại có ID, nhóm và tiêu đề, tin nhắn văn bản mang vai trò người xem hoặc Mây, cùng các gợi ý có nhãn và nội dung điền. Dữ liệu phát sinh trong bản demo gắn với tài liệu hiện tại, dùng bản sao trạng thái thay vì sửa fixture. Không yêu cầu đăng nhập và không đọc hồ sơ Flex.
- **Luồng lỗi & thao tác lặp** — Một handler submit dùng nội dung đã trim. Câu hỏi hợp lệ được thêm cùng phản hồi mẫu một lần, sau đó xóa ô soạn. Gợi ý điền văn bản và đưa focus về ô soạn. Chọn lại mục đang mở giữ nguyên trạng thái. Chuyển giữa các hội thoại mẫu giữ các lượt đã nhập trong lần mở trang. **Trò chuyện mới** mở bản trống. Tải lại khởi tạo trạng thái từ fixture. Dùng `textContent` cho nội dung do người dùng nhập.
- **Rollout / Rollback** — Duyệt tại máy phát triển, rồi xác minh thư mục demo được đóng gói trong `dist/skote/assets/`. Nếu cần bỏ demo khỏi gói, revert thay đổi thư mục mới rồi build lại.
- **Observability** — Dùng Console để kiểm tra lỗi JS và Network để kiểm tra tài nguyên tải thành công cùng tính cô lập của dữ liệu. Không ghi câu hỏi vào log hoặc telemetry.

## Kiểm chứng

- **Tự động** — Từ `flex-microfrontend`, chạy `node --check src/assets/publish-chat/publish-chat.js` và `node --check src/assets/publish-chat/publish-chat-data.js` cho các script tải bằng `defer`. Với Node.js 20 trở lên theo README repo, chạy `npm ci` nếu chưa có dependencies, sau đó `npm run build -- --configuration development` và `test -f dist/skote/assets/publish-chat/index.html`.
- **Trình duyệt** — Từ `flex-microfrontend`, chạy `python3 -m http.server 4173 --bind 127.0.0.1 --directory src` và mở `http://127.0.0.1:4173/assets/publish-chat/index.html`. Chạy các bước trong bảng traceability. Sau build, phục vụ `dist/skote` theo cùng cách hoặc chạy `npm start -- --host 127.0.0.1` để kiểm tra URL demo và xác nhận `/publish` vẫn mở trang Instagram. Không cần thực hiện OAuth.
- **Cần chạy trên server hoặc cần người dùng (task `[OPS]`)** — Không có. Kiểm tra demo và lưu bằng chứng trong bước triển khai.

## Tác động tài liệu nghiệp vụ

- **Kết quả §20 của spec.md** — `KHÔNG CẦN CẬP NHẬT`. Demo dùng dữ liệu mẫu và không thay đổi luồng kiểm tra hay phát hành Agent trong tài liệu nghiệp vụ.

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi khớp MVP của `spec.md` và `repos.md` (nếu chạm repo con).
- [x] Không còn câu hỏi kỹ thuật chặn thiết kế.
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã có path và cách kiểm chứng.

<!-- spec-business-hash: aab41d7365bc -->
