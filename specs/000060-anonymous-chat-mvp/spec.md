# Đặc tả tính năng: MVP Chat AI ẩn danh (Giai đoạn 1)

**Branch**: `000060-anonymous-chat-mvp`  
**Ngày tạo**: 2026-12-29  
**Chế độ Spec**: Full  
**Trạng thái**: Bản nháp  
**Ngày reconcile cuối**: Chưa reconcile  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Cho phép người dùng chưa đăng nhập truy cập và trò chuyện nhiều lượt với trợ lý AI ngay lập tức trong phiên khách 24 giờ, khôi phục được lịch sử hội thoại khi tải lại trang, đồng thời bảo vệ chặt quyền truy cập hội thoại, kiểm soát hết hạn phiên và hạn mức sử dụng theo Giai đoạn 1.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Chờ vận hành (chỉ còn task [OPS] hoặc task chờ [OPS]) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
Hiện tại, người dùng muốn trải nghiệm trợ lý AI của hệ thống phải đăng nhập tài khoản trước và các năng lực AI Chat cơ bản mới dừng ở tác vụ đơn lẻ một lượt. Rào cản đăng nhập ngay từ đầu làm giảm tỷ lệ dùng thử của khách truy cập mới, trong khi nếu mở chat tự do mà không quản lý phiên, quyền sở hữu hội thoại, thời hạn lưu trữ và hạn mức chi phí thì hệ thống dễ bị lạm dụng, lộ nội dung giữa các khách hoặc mất toàn bộ lịch sử ngay khi tải lại trang.

**Tổng quan tính năng**:
MVP Chat AI ẩn danh (Giai đoạn 1) cho phép người dùng chưa đăng nhập truy cập trang Chat AI và trò chuyện nhiều lượt ngay lập tức thông qua một phiên khách tạm thời do hệ thống quản lý. Trợ lý AI ghi nhớ ngữ cảnh trong từng cuộc hội thoại, hiển thị phản hồi dần từng phần, cho phép dừng phản hồi giữa chừng và khôi phục trọn vẹn lịch sử khi tải lại trang trong thời hạn 24 giờ. Song song đó, hệ thống khóa chặt quyền truy cập theo từng phiên khách, chặn truy cập ngay khi phiên hết hạn và kiểm soát hạn mức lượt dùng, tần suất, độ dài câu hỏi và trần ngân sách khách hàng ngày.

---

## 2. Mục tiêu

- **MT-001**: Cho phép khách chưa đăng nhập bắt đầu cuộc trò chuyện AI nhiều lượt ngay trên trang web mà không phải đăng ký hay đăng nhập trước.
- **MT-002**: Bảo đảm tính liên tục trải nghiệm khi tải lại trang hoặc đóng rồi mở lại trình duyệt trong thời hạn phiên 24 giờ mà không làm mất lịch sử hội thoại.
- **MT-003**: Bảo vệ tuyệt đối ranh giới riêng tư giữa các phiên khách và ngăn chặn truy cập dữ liệu đã hết hạn.
- **MT-004**: Kiểm soát rủi ro lạm dụng và chi phí vận hành AI ở chế độ khách thông qua hạn mức lượt dùng, tốc độ gửi, xử lý đồng thời và trần ngân sách ngày.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên (Giai đoạn 1), tính năng PHẢI bao gồm:

- **MVP-001**: Mở trang Chat AI không bắt buộc đăng nhập; khởi tạo phiên khách ẩn danh theo cơ chế chỉ tạo khi khách gửi câu hỏi đầu tiên, thời hạn tuyệt đối 24 giờ kể từ thời điểm tạo.
- **MVP-002**: Trò chuyện văn bản nhiều lượt với một trợ lý AI mặc định, ghi nhớ ngữ cảnh các lượt trước trong cùng cuộc hội thoại (tự động rút gọn phần lịch sử cũ khi hội thoại dài vượt khung ngữ cảnh), hiển thị phản hồi dần từng phần và cho phép dừng sinh phản hồi giữa chừng.
- **MVP-003**: Lưu trữ và quản lý hội thoại phía máy chủ trong giới hạn tối đa 5 cuộc hội thoại cho mỗi phiên khách (tạo mới, xem danh sách, xem chi tiết, đổi tên, xóa); khôi phục nguyên trạng danh sách hội thoại và tin nhắn khi tải lại trang hoặc mở lại trình duyệt trong thời hạn phiên.
- **MVP-004**: Kiểm soát quyền sở hữu hội thoại nghiêm ngặt cho mọi thao tác đọc, đổi tên, xóa và gửi tiếp tin nhắn; từ chối truy cập ngay lập tức khi phiên khách hết hạn 24 giờ và tự động dọn dẹp dữ liệu hết hạn theo chu kỳ.
- **MVP-005**: Áp dụng đầy đủ chính sách chống lạm dụng và kiểm soát chi phí cho khách: hạn mức lượt chat/ngày, tốc độ gửi/phút, giới hạn theo nguồn truy cập, tối đa 1 yêu cầu AI xử lý đồng thời mỗi phiên, giới hạn độ dài đầu vào/đầu ra và trần ngân sách khách toàn hệ thống mỗi ngày.
- **MVP-006**: Theo dõi vận hành cơ bản cho dịch vụ Chat AI khách (lưu lượng, tỷ lệ lỗi, thời gian phản hồi, mức sử dụng và trạng thái ngân sách) phục vụ phát hiện sớm sự cố và kiểm soát chi phí.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Khách truy cập chưa đăng nhập (Guest) muốn hỏi đáp nhiều lượt với trợ lý AI ngay trên trình duyệt web.
- **Người dùng liên quan**: Người vận hành hệ thống theo dõi mức tiêu thụ ngân sách khách, tỷ lệ lỗi và tình trạng lạm dụng.
- **Bối cảnh sử dụng**: Khách truy cập trực tiếp vào trang Chat AI trên trình duyệt máy tính hoặc di động để đặt câu hỏi, hỏi nối tiếp nhiều lượt, có thể tải lại trang, mở nhiều tab hoặc quay lại trong ngày trên cùng trình duyệt.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Không chuyên; người dùng kỳ vọng vào là chat được ngay, thông báo lỗi và hạn mức dễ hiểu, không cần biết về phiên, token hay cấu hình kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Trò chuyện AI nhiều lượt ngay không cần đăng nhập (Ưu tiên: P1)

Khách truy cập mở trang Chat AI, gửi câu hỏi ngay mà không cần đăng nhập, nhận câu trả lời hiển thị dần từng phần, hỏi nối tiếp để AI trả lời dựa trên ngữ cảnh trước đó, có thể dừng AI khi đang trả lời và tạo cuộc hội thoại mới khi đổi chủ đề.

- **Lý do ưu tiên**: Đây là giá trị cốt lõi của MVP Chat AI ẩn danh.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007
- **Test độc lập**: Mở trình duyệt sạch ở chế độ chưa đăng nhập, truy cập trang Chat AI, gửi 3 câu hỏi nối tiếp cùng ngữ cảnh, thử dừng một câu trả lời đang hiển thị và tạo thêm cuộc hội thoại mới.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** khách chưa đăng nhập và chưa có phiên khách, **Khi** khách chỉ mở trang Chat AI mà chưa gửi tin nhắn, **Thì** giao diện hiển thị ô nhập câu hỏi, thông báo ngắn về chế độ khách lưu tối đa 24 giờ và hệ thống chưa khởi tạo phiên khách hay hội thoại rỗng.
2. **AC-002**: **Cho trước** khách chưa có phiên khách, **Khi** khách nhập câu hỏi hợp lệ và gửi, **Thì** hệ thống tự động khởi tạo phiên khách có thời hạn 24 giờ, tạo cuộc hội thoại mới, lưu tin nhắn của khách, hiển thị câu trả lời của AI dần từng phần và lưu hoàn chỉnh câu trả lời sau khi kết thúc.
3. **AC-003**: **Cho trước** khách đang ở trong một cuộc hội thoại đã có ít nhất một lượt hỏi đáp hoàn tất, **Khi** khách gửi câu hỏi nối tiếp tham chiếu thông tin ở lượt trước, **Thì** câu trả lời của AI phản ánh đúng ngữ cảnh đã trao đổi; nếu lịch sử hội thoại dài vượt khung ngữ cảnh cho phép, hệ thống tự động rút gọn các lượt cũ hơn và vẫn xử lý thành công.
4. **AC-004**: **Cho trước** AI đang hiển thị dần câu trả lời cho một câu hỏi của khách, **Khi** khách bấm nút dừng phản hồi, **Thì** hệ thống ngừng sinh tiếp nội dung, giữ nguyên phần câu trả lời đã hiển thị đến thời điểm dừng, đánh dấu phản hồi ở trạng thái đã dừng và cho phép khách gửi câu hỏi mới.
5. **AC-005**: **Cho trước** phiên khách đang có ít hơn 5 cuộc hội thoại, **Khi** khách chọn tạo cuộc hội thoại mới và gửi câu hỏi, **Thì** hệ thống tạo một cuộc hội thoại riêng biệt không mang ngữ cảnh từ hội thoại cũ; nếu phiên đã đạt 5 cuộc hội thoại, hệ thống thông báo đã đạt giới hạn số hội thoại và hướng dẫn xóa bớt hội thoại cũ trước khi tạo mới.

### US-002 — Khôi phục hội thoại khi tải lại trang hoặc mở lại trình duyệt (Ưu tiên: P1)

Khách đang trao đổi nhiều lượt rồi tải lại trang, mở thêm tab mới hoặc đóng rồi mở lại trình duyệt trong thời hạn phiên vẫn thấy đầy đủ danh sách hội thoại và lịch sử tin nhắn để tiếp tục trò chuyện.

- **Lý do ưu tiên**: Là yêu cầu ưu tiên trực tiếp của sản phẩm để đảm bảo trải nghiệm liền mạch như một công cụ chat thực thụ thay vì mất trắng sau mỗi lần tải lại trang.
- **Liên quan yêu cầu**: FR-008, FR-009, FR-010
- **Test độc lập**: Thực hiện hội thoại nhiều lượt, tải lại trang nhiều lần, mở tab thứ hai cùng trình duyệt, đóng và mở lại trình duyệt trong thời hạn phiên, đồng thời thử tải lại trang đúng lúc AI đang trả lời.

**Acceptance Criteria**:
1. **AC-006**: **Cho trước** khách đã có phiên còn hạn với ít nhất một cuộc hội thoại nhiều lượt đã hoàn tất, **Khi** khách tải lại trang, **Thì** hệ thống nhận diện lại đúng phiên khách, khôi phục danh sách hội thoại, hiển thị đầy đủ các tin nhắn theo đúng thứ tự và cho phép khách gửi tiếp câu hỏi nối tiếp mà AI vẫn nhớ ngữ cảnh.
2. **AC-007**: **Cho trước** khách đang có phiên còn hạn trong vòng 24 giờ, **Khi** khách mở một tab mới trên cùng trình duyệt hoặc đóng trình duyệt rồi mở lại trang Chat AI, **Thì** hệ thống khôi phục đúng phiên khách và toàn bộ hội thoại chưa hết hạn của phiên đó.
3. **AC-008**: **Cho trước** AI đang sinh phản hồi cho câu hỏi của khách, **Khi** khách tải lại trang hoặc bị ngắt kết nối giữa chừng, **Thì** hệ thống dừng xử lý phần còn lại của lượt đó, lưu phần nội dung đã nhận trước lúc ngắt với trạng thái bị gián đoạn; khi trang tải xong, khách nhìn thấy câu hỏi cùng phần trả lời dở dang kèm dấu hiệu bị gián đoạn và có thể gửi câu hỏi mới.

### US-003 — Bảo vệ quyền truy cập hội thoại giữa các phiên khách (Ưu tiên: P1)

Mỗi khách chỉ được xem và thao tác trên các cuộc hội thoại thuộc phiên của chính mình; người khác hoặc phiên khác không thể đọc, sửa, xóa hay gửi tiếp vào hội thoại đó dù biết mã định danh hay đường dẫn hội thoại.

- **Lý do ưu tiên**: Yêu cầu bắt buộc về bảo mật và quyền riêng tư trước khi mở tính năng cho người dùng ẩn danh.
- **Liên quan yêu cầu**: FR-011, FR-012, FR-013, SEC-001, SEC-002
- **Test độc lập**: Tạo hội thoại ở phiên khách A, sao chép đường dẫn/mã hội thoại rồi thử truy cập, đổi tên, xóa và gửi tiếp tin nhắn từ phiên khách B, từ trình duyệt chưa có phiên, và sau khi xóa dữ liệu phiên trên trình duyệt của A.

**Acceptance Criteria**:
1. **AC-009**: **Cho trước** cuộc hội thoại thuộc quyền sở hữu của phiên khách A, **Khi** phiên khách B hoặc người chưa có phiên gửi yêu cầu xem chi tiết, đọc tin nhắn, đổi tên, xóa hoặc gửi tiếp tin nhắn vào hội thoại đó, **Thì** hệ thống từ chối yêu cầu, không trả về nội dung tin nhắn và không tiết lộ sự tồn tại hay thông tin hội thoại của A.
2. **AC-010**: **Cho trước** khách A đang có hội thoại còn hạn trên trình duyệt, **Khi** khách A xóa dữ liệu phiên của trình duyệt (hoặc chuyển sang trình duyệt ẩn danh / thiết bị khác) rồi truy cập lại đường dẫn hội thoại cũ, **Thì** hệ thống coi đây là khách mới chưa có quyền với hội thoại cũ và từ chối truy cập vào hội thoại đó.
3. **AC-011**: **Cho trước** khách A đang sở hữu một cuộc hội thoại còn hạn, **Khi** khách A đổi tên hoặc xóa cuộc hội thoại đó, **Thì** thay đổi được lưu ngay; sau khi xóa, cuộc hội thoại không còn xuất hiện trong danh sách khi tải lại trang và mọi truy cập lại bằng đường dẫn cũ đều bị từ chối.

### US-004 — Xử lý hết hạn phiên 24 giờ và tự động dọn dẹp dữ liệu (Ưu tiên: P1)

Phiên khách chỉ tồn tại tối đa 24 giờ kể từ lúc được tạo; ngay khi quá hạn, mọi truy cập vào hội thoại cũ bị chặn lập tức, giao diện quay về trạng thái khách mới và dữ liệu hết hạn được dọn dẹp tự động.

- **Lý do ưu tiên**: Đảm bảo cam kết thời hạn lưu trữ, ngăn rò rỉ dữ liệu cũ và kiểm soát tăng trưởng dữ liệu khách.
- **Liên quan yêu cầu**: FR-014, FR-015, FR-016
- **Test độc lập**: Kiểm thử với phiên khách đã vượt mốc thời hạn tuyệt đối (kể cả khi có hoạt động chat sát mốc hết hạn), xác minh bị chặn truy cập ngay, có thể bắt đầu phiên mới sạch lịch sử và dữ liệu cũ được dọn dẹp theo chu kỳ.

**Acceptance Criteria**:
1. **AC-012**: **Cho trước** phiên khách đã vượt quá 24 giờ kể từ thời điểm khởi tạo ban đầu (kể cả khi khách vừa gửi tin nhắn trước mốc hết hạn), **Khi** khách tải lại trang hoặc thực hiện bất kỳ thao tác xem, đổi tên, xóa hay gửi tin nhắn vào hội thoại cũ, **Thì** hệ thống từ chối truy cập ngay lập tức, đưa trạng thái phiên về chưa đăng nhập/chưa có phiên và hiển thị thông báo phiên khách đã hết hạn.
2. **AC-013**: **Cho trước** phiên khách cũ đã hết hạn và bị chặn truy cập, **Khi** khách gửi một câu hỏi mới, **Thì** hệ thống khởi tạo một phiên khách mới độc lập với thời hạn 24 giờ mới và không hiển thị hay kế thừa bất kỳ hội thoại nào của phiên cũ.
3. **AC-014**: **Cho trước** có các phiên khách và hội thoại đã quá thời điểm hết hạn, **Khi** tác vụ dọn dẹp định kỳ chạy, **Thì** các hội thoại, tin nhắn và dữ liệu phiên đã hết hạn được xóa sạch khỏi nơi lưu trữ chính mà không ảnh hưởng tới các phiên đang còn hạn.

### US-005 — Kiểm soát hết lượt, giới hạn tần suất và ngân sách khách (Ưu tiên: P1)

Hệ thống cảnh báo khi khách sắp hết lượt miễn phí, chặn gửi mới khi hết lượt nhưng vẫn giữ nguyên hội thoại để đọc và sao chép, đồng thời ngăn vượt hạn mức khi gửi đồng thời, gửi quá nhanh, nhập quá dài hoặc khi ngân sách khách toàn hệ thống trong ngày đã hết.

- **Lý do ưu tiên**: Là tuyến phòng thủ sống còn chống lạm dụng và chống vượt chi phí AI khi mở truy cập không cần đăng nhập.
- **Liên quan yêu cầu**: FR-017, FR-018, FR-019, FR-020, FR-021, FR-022
- **Test độc lập**: Gửi lần lượt đến mốc cảnh báo và mốc hết lượt, thử gửi đồng thời nhiều yêu cầu khi chỉ còn 1 lượt, thử gửi vượt tần suất phút, thử gửi nội dung vượt giới hạn và mô phỏng cạn ngân sách toàn hệ thống.

**Acceptance Criteria**:
1. **AC-015**: **Cho trước** phiên khách đang sử dụng hạn mức miễn phí trong ngày, **Khi** số lượt còn lại giảm xuống đúng 2 lượt sau khi hoàn tất một phản hồi, **Thì** giao diện hiển thị cảnh báo nhẹ thông báo khách còn 2 lượt miễn phí trong ngày.
2. **AC-016**: **Cho trước** phiên khách đã dùng hết hạn mức 10 lượt/ngày, **Khi** khách cố gửi câu hỏi mới, **Thì** hệ thống từ chối yêu cầu, không gọi dịch vụ AI, hiển thị thông báo rõ ràng rằng khách đã hết lượt miễn phí trong ngày, đồng thời **giữ nguyên toàn bộ nội dung các cuộc hội thoại hiện có** để khách vẫn đọc và sao chép được.
3. **AC-017**: **Cho trước** phiên khách chỉ còn đúng 1 lượt miễn phí trong ngày, **Khi** khách gửi đồng thời từ 2 yêu cầu trở lên (nhấn gửi lặp hoặc gửi từ nhiều tab cùng lúc), **Thì** hệ thống chỉ chấp nhận và trừ lượt cho tối đa 1 yêu cầu; các yêu cầu đồng thời còn lại bị từ chối rõ ràng, không tạo phản hồi trùng và không làm số lượt còn lại bị âm.
4. **AC-018**: **Cho trước** phiên khách còn lượt ngày, **Khi** khách gửi vượt tốc độ 5 lượt/phút, gửi khi phiên đang có 1 phản hồi AI chưa hoàn tất, hoặc nhập câu hỏi vượt giới hạn 2.000 token đầu vào, **Thì** hệ thống từ chối yêu cầu kèm thông báo nguyên nhân và cách xử lý phù hợp (chờ lượt đang xử lý xong, thử lại sau ít phút hoặc rút gọn câu hỏi) và không trừ lượt ngày cho yêu cầu bị từ chối trước khi xử lý.
5. **AC-019**: **Cho trước** tổng ngân sách dành cho chế độ khách toàn hệ thống trong ngày đã đạt trần (mặc định 100 USD/ngày), **Khi** bất kỳ khách nào gửi câu hỏi mới (kể cả phiên mới hay phiên còn lượt cá nhân), **Thì** hệ thống tạm ngừng tiếp nhận câu hỏi mới ở chế độ khách, thông báo rõ dịch vụ khách tạm đạt giới hạn trong ngày, nhưng vẫn cho phép khách đang có phiên còn hạn đọc và sao chép lịch sử hội thoại hiện có.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Khi khách chưa có phiên hoặc đã xóa hết hội thoại, giao diện hiển thị trạng thái trống với ô nhập câu hỏi, gợi ý bắt đầu trò chuyện và lưu ý ngắn về thời hạn lưu 24 giờ.
- **Dữ liệu không hợp lệ**: Câu hỏi rỗng, chỉ có khoảng trắng hoặc vượt giới hạn độ dài đầu vào (2.000 token) bị từ chối trước khi tạo yêu cầu AI, kèm hướng dẫn chỉnh sửa rõ ràng và không trừ lượt ngày.
- **Không có quyền**: Truy cập hội thoại thuộc phiên khác, phiên đã bị xóa hoặc phiên đã hết hạn bị từ chối ngay; không trả về dữ liệu hội thoại và không xác nhận hội thoại có tồn tại hay không.
- **Lỗi hệ thống / Timeout**:
  - Nếu dịch vụ AI phản hồi lỗi hoặc vượt quá thời gian xử lý tối đa (90 giây), yêu cầu được kết thúc ở trạng thái thất bại, hiển thị thông báo dễ hiểu cho khách và cho phép gửi lại.
  - Nếu thành phần kiểm tra phiên/hạn mức hoặc lưu trữ hội thoại tạm thời gián đoạn khiến hệ thống không xác minh được quyền/hạn mức hoặc không lưu được câu hỏi, hệ thống tạm từ chối tiếp nhận yêu cầu mới thay vì cho gọi AI không kiểm soát.
- **Xung đột / Thao tác lặp lại**:
  - Nhấn gửi lặp nhiều lần cho cùng một câu hỏi không được tạo câu trả lời trùng hoặc gọi AI hai lần.
  - Gửi đồng thời từ hai tab thuộc cùng một phiên khách bị giới hạn tối đa 1 yêu cầu AI đang xử lý; yêu cầu thứ hai nhận thông báo yêu cầu chờ lượt hiện tại hoàn tất.
- **Trường hợp biên khác**:
  - Đang sinh phản hồi mà khách tải lại trang hoặc mất mạng: hủy phần xử lý còn lại, lưu nội dung đã nhận ở trạng thái bị gián đoạn.
  - Nội dung phản hồi AI đạt trần độ dài đầu ra (1.000 token): kết thúc phản hồi gọn gàng tại giới hạn và lưu phần nội dung đã trả về.
  - Một nguồn truy cập (IP) tạo phiên mới hoặc gửi yêu cầu bất thường vượt ngưỡng chống lạm dụng (mặc định 20 phiên/giờ hoặc 30 lượt/phút): tạm chặn yêu cầu vượt ngưỡng và thông báo thử lại sau.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Hệ thống PHẢI cho phép khách chưa đăng nhập truy cập giao diện Chat AI và chỉ khởi tạo phiên khách khi khách gửi câu hỏi đầu tiên hợp lệ. *(Liên quan: US-001, AC-001, AC-002)*
- **FR-002** `[P1]`: Hệ thống PHẢI tự động tạo cuộc hội thoại mới khi khách gửi câu hỏi không gắn với hội thoại sẵn có và lưu tin nhắn người dùng trước khi xử lý phản hồi AI. *(Liên quan: US-001, AC-002)*
- **FR-003** `[P1]`: Hệ thống PHẢI hiển thị phản hồi của trợ lý AI dần từng phần theo thời gian thực và lưu hoàn chỉnh nội dung phản hồi sau khi kết thúc. *(Liên quan: US-001, AC-002)*
- **FR-004** `[P1]`: Hệ thống PHẢI quản lý ngữ cảnh hội thoại ở phía máy chủ cho các lượt hỏi tiếp theo trong cùng cuộc hội thoại và tự động rút gọn lịch sử cũ theo cửa sổ ngữ cảnh cho phép (mặc định 8.000 token) khi hội thoại kéo dài. *(Liên quan: US-001, AC-003)*
- **FR-005** `[P1]`: Hệ thống PHẢI cung cấp thao tác dừng phản hồi khi AI đang trả lời, ngừng xử lý tiếp, lưu phần nội dung đã nhận với trạng thái đã dừng và giải phóng trạng thái bận của phiên. *(Liên quan: US-001, AC-004)*
- **FR-006** `[P1]`: Hệ thống PHẢI cho phép khách tạo cuộc hội thoại mới trong cùng phiên khách cho đến giới hạn tối đa 5 cuộc hội thoại; khi đạt giới hạn PHẢI từ chối tạo thêm và hướng dẫn xóa bớt hội thoại cũ. *(Liên quan: US-001, AC-005)*
- **FR-007** `[P1]`: Hệ thống KHÔNG ĐƯỢC chấp nhận câu hỏi rỗng, chỉ gồm khoảng trắng hoặc vượt giới hạn độ dài đầu vào (mặc định 2.000 token), và PHẢI giới hạn độ dài đầu ra mỗi lượt theo chính sách khách (mặc định 1.000 token). *(Liên quan: US-001, US-005, AC-002, AC-018)*
- **FR-008** `[P1]`: Hệ thống PHẢI khôi phục phiên khách, danh sách hội thoại và toàn bộ lịch sử tin nhắn theo đúng thứ tự khi khách tải lại trang trong thời hạn phiên 24 giờ. *(Liên quan: US-002, AC-006)*
- **FR-009** `[P1]`: Hệ thống PHẢI giữ nguyên phiên khách và cho phép truy cập cùng lịch sử hội thoại khi khách mở tab mới hoặc đóng rồi mở lại trình duyệt trong thời hạn phiên 24 giờ. *(Liên quan: US-002, AC-007)*
- **FR-010** `[P1]`: Khi kết nối bị ngắt hoặc khách tải lại trang trong lúc AI đang sinh phản hồi, hệ thống PHẢI ngừng xử lý phần còn lại, lưu phần nội dung đã nhận với trạng thái bị gián đoạn và hiển thị lại phần nội dung đó sau khi tải lại trang. *(Liên quan: US-002, AC-008)*
- **FR-011** `[P1]`: Hệ thống PHẢI xác minh quyền sở hữu giữa phiên khách hiện tại đang còn hiệu lực và cuộc hội thoại đích trước mọi thao tác xem danh sách, xem chi tiết, đọc tin nhắn, đổi tên, xóa hoặc gửi tiếp tin nhắn. *(Liên quan: US-003, AC-009, AC-010, AC-011)*
- **FR-012** `[P1]`: Hệ thống KHÔNG ĐƯỢC tin cậy định danh khách, quyền sử dụng hay cấu hình chỉ dẫn hệ thống do trình duyệt tự gửi lên; mọi xác định chủ sở hữu PHẢI dựa trên phiên khách đã được máy chủ xác thực. *(Liên quan: US-003, AC-009, AC-010)*
- **FR-013** `[P1]`: Hệ thống PHẢI cho phép chủ sở hữu phiên khách đổi tên và xóa cuộc hội thoại của chính mình; hội thoại đã xóa KHÔNG ĐƯỢC truy cập lại được và không xuất hiện sau khi tải lại trang. *(Liên quan: US-003, AC-011)*
- **FR-014** `[P1]`: Hệ thống PHẢI áp dụng thời hạn tuyệt đối 24 giờ kể từ thời điểm tạo phiên khách và KHÔNG ĐƯỢC tự động gia hạn phiên khi khách tiếp tục trò chuyện. *(Liên quan: US-004, AC-012)*
- **FR-015** `[P1]`: Ngay khi phiên khách hoặc cuộc hội thoại đạt mốc hết hạn, hệ thống PHẢI từ chối mọi thao tác truy cập vào dữ liệu phiên cũ, thông báo phiên đã hết hạn và cho phép khách khởi tạo phiên khách mới độc lập khi gửi câu hỏi mới. *(Liên quan: US-004, AC-012, AC-013)*
- **FR-016** `[P1]`: Hệ thống PHẢI chạy cơ chế dọn dẹp định kỳ để xóa các phiên khách, cuộc hội thoại và tin nhắn đã quá thời hạn lưu trữ mà không ảnh hưởng tới các phiên còn hiệu lực. *(Liên quan: US-004, AC-014)*
- **FR-017** `[P1]`: Hệ thống PHẢI theo dõi hạn mức lượt chat hàng ngày của từng phiên khách (mặc định 10 lượt/ngày) và hiển thị cảnh báo nhẹ khi phiên chỉ còn 2 lượt miễn phí. *(Liên quan: US-005, AC-015)*
- **FR-018** `[P1]`: Khi phiên khách hết lượt miễn phí trong ngày, hệ thống PHẢI từ chối tiếp nhận câu hỏi mới, thông báo rõ tình trạng hết lượt và PHẢI giữ nguyên toàn bộ nội dung hội thoại hiện có để khách đọc và sao chép. *(Liên quan: US-005, AC-016)*
- **FR-019** `[P1]`: Hệ thống PHẢI giữ hạn mức và khóa xử lý đồng thời một cách nguyên tử trước khi gọi dịch vụ AI sao cho mỗi phiên khách chỉ có tối đa 1 yêu cầu AI đang xử lý và không thể vượt quá hạn mức còn lại khi gửi đồng thời nhiều yêu cầu. *(Liên quan: US-005, AC-017, AC-018)*
- **FR-020** `[P1]`: Hệ thống PHẢI áp dụng giới hạn tần suất theo phiên khách (mặc định 5 lượt/phút) và theo nguồn truy cập (mặc định 30 lượt/phút và 20 phiên mới/giờ) để chống gửi ồ ạt hoặc tạo phiên hàng loạt. *(Liên quan: US-005, AC-018)*
- **FR-021** `[P1]`: Hệ thống PHẢI áp dụng trần ngân sách khách toàn hệ thống theo ngày (mặc định 100 USD/ngày); khi đạt trần PHẢI tạm ngừng tiếp nhận câu hỏi mới ở chế độ khách và thông báo rõ, vẫn giữ quyền đọc/sao chép hội thoại hiện có. *(Liên quan: US-005, AC-019)*
- **FR-022** `[P1]`: Hệ thống KHÔNG ĐƯỢC trừ lượt ngày cho các yêu cầu bị từ chối trước khi xử lý AI (như câu hỏi rỗng, vượt độ dài, vượt tốc độ phút hoặc đang bận lượt khác) và PHẢI đối soát, giải phóng khóa đồng thời sau khi yêu cầu hoàn tất, bị dừng, bị gián đoạn hoặc thất bại. *(Liên quan: US-001, US-002, US-005, AC-004, AC-008, AC-018)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001 — Khởi tạo phiên theo nhu cầu**: Chỉ tạo phiên khách khi khách thực sự gửi câu hỏi hợp lệ đầu tiên; việc chỉ mở trang không tạo phiên và không tiêu tốn hạn mức.
- **BR-002 — Thời hạn tuyệt đối 24 giờ**: Thời điểm hết hạn của phiên khách và toàn bộ hội thoại thuộc phiên đó cố định bằng thời điểm khởi tạo phiên cộng 24 giờ; hoạt động chat tiếp theo không làm kéo dài thời hạn này.
- **BR-003 — Chủ sở hữu duy nhất**: Tại mọi thời điểm trong Giai đoạn 1, mỗi cuộc hội thoại khách chỉ thuộc về duy nhất một phiên khách và không thể chia sẻ giữa các phiên khách khác nhau.
- **BR-004 — Hết lượt vẫn giữ quyền đọc**: Hết lượt miễn phí hoặc hết ngân sách khách toàn hệ thống chỉ chặn việc gửi câu hỏi mới, KHÔNG ĐƯỢC xóa hay ẩn lịch sử hội thoại đang còn hạn của khách.
- **BR-005 — Giới hạn phạm vi năng lực khách**: Ở chế độ khách, trợ lý AI chỉ trả lời văn bản thuần túy theo cấu hình mặc định của hệ thống; không cho phép chọn mô hình cao cấp, tải tệp đính kèm hay gọi công cụ thao tác dữ liệu nội bộ.
- **BR-006 — Ngăn gọi AI trùng lặp**: Khi cùng một yêu cầu bị gửi lặp trong lúc đang xử lý hoặc đã hoàn tất, hệ thống không gọi dịch vụ AI lần thứ hai cho cùng câu hỏi đó.
- **BR-007 — Không chấp nhận gọi AI khi mất kiểm soát hạn mức**: Nếu hệ thống không thể xác minh phiên/hạn mức hoặc không thể ghi nhận câu hỏi, yêu cầu phải bị từ chối an toàn thay vì bỏ qua bước kiểm soát.

**Luồng trạng thái phiên khách**:

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Chưa có phiên | Gửi câu hỏi hợp lệ đầu tiên | Đang hoạt động | Không vượt giới hạn nguồn truy cập và ngân sách khách chưa hết |
| Đang hoạt động | Gửi câu hỏi mới | Đang hoạt động | Phiên chưa quá 24 giờ, còn lượt ngày, không vượt tốc độ phút, không có yêu cầu AI đang chạy và ngân sách chưa hết |
| Đang hoạt động | Hết lượt ngày hoặc hết ngân sách khách | Hạn chế gửi mới (chỉ đọc) | Phiên chưa quá 24 giờ; vẫn xem/sao chép/đổi tên/xóa hội thoại |
| Đang hoạt động / Hạn chế gửi mới | Quá 24 giờ kể từ lúc tạo phiên hoặc khách xóa dữ liệu phiên | Hết hạn / Chưa có phiên | Chặn truy cập hội thoại cũ ngay; gửi câu hỏi mới sẽ tạo phiên mới độc lập |

**Luồng trạng thái phản hồi AI (Tin nhắn trợ lý)**:

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Đang chờ xử lý | Bắt đầu nhận nội dung từ AI | Đang sinh phản hồi | Đã giữ hạn mức và lưu tin nhắn người dùng |
| Đang sinh phản hồi | AI hoàn tất câu trả lời | Hoàn tất | Lưu đầy đủ nội dung và đối soát mức sử dụng |
| Đang sinh phản hồi | Khách bấm dừng phản hồi | Đã dừng | Lưu phần nội dung đã nhận và giải phóng khóa phiên |
| Đang sinh phản hồi | Khách tải lại trang hoặc mất kết nối | Bị gián đoạn | Hủy xử lý phía AI, lưu phần nội dung đã nhận và giải phóng khóa phiên |
| Đang chờ xử lý / Đang sinh phản hồi | Lỗi dịch vụ AI hoặc quá 90 giây | Thất bại | Ghi nhận trạng thái lỗi và giải phóng khóa phiên |

---

## 9. Thực thể dữ liệu

- **Phiên khách (Guest Session)**: Đại diện cho một người dùng chưa đăng nhập trong một trình duyệt, mang định danh ẩn danh nội bộ, thời điểm tạo, thời điểm hết hạn cố định (+24 giờ) và trạng thái hoạt động. Một phiên khách có thể sở hữu tối đa 5 cuộc hội thoại.
- **Cuộc hội thoại (Conversation)**: Một luồng trao đổi độc lập thuộc về duy nhất một phiên khách, gồm tiêu đề (có thể đổi tên), thời điểm tạo, thời điểm cập nhật gần nhất và thời điểm hết hạn theo phiên khách. Một cuộc hội thoại chứa nhiều tin nhắn theo thứ tự thời gian.
- **Tin nhắn (Message)**: Một lượt trao đổi trong cuộc hội thoại (của khách hoặc của trợ lý AI), có thứ tự tuần tự, nội dung văn bản, trạng thái xử lý (đang chờ, đang sinh, hoàn tất, đã dừng, bị gián đoạn, thất bại) và thông tin lượng sử dụng gắn với lượt yêu cầu.
- **Yêu cầu xử lý AI (AI Request)**: Ghi nhận một lần gửi câu hỏi lên trợ lý AI gắn với cuộc hội thoại, mã chống trùng lặp từ phía khách, trạng thái xử lý và thời điểm bắt đầu/kết thúc để chống gọi trùng và đối soát chi phí.
- **Hạn mức & Ngân sách khách (Guest Quota & Budget)**: Tập chỉ số theo dõi số lượt đã dùng trong ngày, tốc độ gửi trong phút, trạng thái yêu cầu đang chạy của từng phiên khách, mức lưu lượng theo nguồn truy cập và tổng chi phí khách toàn hệ thống trong ngày.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**:
  - Khách chưa đăng nhập: mở trang Chat AI, khởi tạo phiên khách khi gửi câu hỏi đầu tiên; chỉ được xem, tiếp tục chat, đổi tên và xóa các cuộc hội thoại thuộc đúng phiên khách còn hiệu lực của chính mình.
  - Người vận hành hệ thống: xem chỉ số giám sát vận hành và trạng thái ngân sách tổng hợp (không đọc nội dung hội thoại khách trong bảng điều khiển mặc định).
- **Ai bị chặn**:
  - Bất kỳ khách nào cố truy cập, đổi tên, xóa hoặc gửi tiếp tin nhắn vào cuộc hội thoại thuộc phiên khách khác hoặc thuộc phiên đã hết hạn.
  - Khách gửi câu hỏi khi đã hết lượt ngày, vượt tốc độ phút, đang có yêu cầu AI chưa hoàn tất, vượt giới hạn nguồn truy cập hoặc khi trần ngân sách khách toàn hệ thống đã cạn.
- **Dữ liệu nhạy cảm**: Có — nội dung hội thoại do khách nhập có thể chứa thông tin cá nhân hoặc thông tin nhạy cảm nghiệp vụ; định danh phiên khách là thông tin xác thực tạm thời.
- **SEC-001**: Hệ thống PHẢI xác thực phiên khách ở phía máy chủ và kiểm tra quyền sở hữu hội thoại kết hợp điều kiện chưa hết hạn trước mọi thao tác đọc, sửa, xóa hoặc gửi tiếp tin nhắn.
- **SEC-002**: Hệ thống PHẢI bảo vệ định danh phiên khách khỏi truy cập trái phép từ mã chạy trên trang web và chống giả mạo yêu cầu từ trang web khác.
- **SEC-003**: Hệ thống PHẢI làm sạch nội dung phản hồi AI trước khi hiển thị để ngăn mã độc thực thi trên trình duyệt khách, và KHÔNG ĐƯỢC để lộ khóa dịch vụ AI hay chỉ dẫn hệ thống ra phía trình duyệt.
- **SEC-004**: Hệ thống KHÔNG ĐƯỢC ghi nội dung câu hỏi/câu trả lời của khách vào nhật ký vận hành mặc định; dữ liệu hội thoại khách không được lưu đệm dùng chung giữa các người dùng.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có ở mức vận hành và chi phí (không ghi nội dung hội thoại). Hệ thống PHẢI ghi nhận các sự kiện nghiệp vụ tối thiểu gồm: tạo phiên khách, gửi yêu cầu AI (thời điểm, trạng thái hoàn tất/dừng/gián đoạn/thất bại, mức tiêu thụ và chi phí ước tính), từ chối do vượt hạn mức/hết ngân sách, và kết quả chạy dọn dẹp dữ liệu hết hạn — nhằm đối soát chi phí AI và điều tra lạm dụng mà vẫn tôn trọng quyền riêng tư của khách.

---

## 12. Yêu cầu phi chức năng

- **NFR-001 — Thời gian xử lý tối đa**: Mỗi yêu cầu AI PHẢI có giới hạn thời gian xử lý tối đa 90 giây để tránh treo kết nối và tiêu hao tài nguyên kéo dài.
- **NFR-002 — Khôi phục phản hồi mượt mà**: Phản hồi AI PHẢI hiển thị dần từng phần ngay khi nhận được dữ liệu từ dịch vụ AI, không bắt khách chờ hoàn tất toàn bộ câu trả lời mới nhìn thấy chữ đầu tiên.
- **NFR-003 — Vận hành đa nút không phụ thuộc phiên cục bộ**: Trạng thái phiên khách, hạn mức và lịch sử hội thoại KHÔNG ĐƯỢC lưu duy nhất trong bộ nhớ cục bộ của một máy chủ ứng dụng để việc tải lại trang hoặc điều phối tải giữa nhiều máy chủ vẫn giữ nguyên hội thoại.
- **NFR-004 — Độ trễ dọn dẹp dữ liệu**: Quyền truy cập hội thoại hết hạn PHẢI bị chặn ngay tại thời điểm quá hạn; dữ liệu hết hạn PHẢI được xóa khỏi nơi lưu trữ chính theo chu kỳ định kỳ (mặc định mỗi 10 phút) mà không gây gián đoạn trải nghiệm các phiên đang hoạt động.
- **NFR-005 — Giám sát vận hành cơ bản**: Hệ thống PHẢI xuất được các chỉ số vận hành cơ bản gồm lưu lượng yêu cầu, số luồng phản hồi đang mở, thời gian nhận nội dung đầu tiên, tỷ lệ lỗi, tỷ lệ yêu cầu bị gián đoạn và tổng chi phí khách theo ngày.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: 100% khách chưa đăng nhập gửi câu hỏi hợp lệ lần đầu (khi hệ thống còn ngân sách và không vượt giới hạn chống lạm dụng) bắt đầu được cuộc trò chuyện và nhìn thấy phản hồi hiển thị dần mà không cần qua bước đăng nhập.
- **SC-002**: 100% cuộc hội thoại đang còn trong thời hạn 24 giờ được khôi phục đầy đủ danh sách hội thoại và lịch sử tin nhắn sau khi khách tải lại trang hoặc đóng rồi mở lại cùng trình duyệt, và AI tiếp tục trả lời đúng ngữ cảnh ở lượt kế tiếp.
- **SC-003**: 0% trường hợp một phiên khách đọc, sửa, xóa hoặc gửi tiếp được vào hội thoại của phiên khách khác hoặc của phiên đã quá 24 giờ trong toàn bộ bộ kiểm thử quyền truy cập và hết hạn.
- **SC-004**: 100% kịch bản kiểm thử hết lượt (kể cả gửi đồng thời nhiều yêu cầu ở lượt cuối) chặn đúng ngưỡng hạn mức ngày (không vượt quá 10 lượt/ngày cho một phiên), đồng thời 100% lịch sử hội thoại hiện có vẫn đọc và sao chép được sau khi hết lượt.
- **SC-005**: 100% trường hợp khách bấm dừng phản hồi hoặc tải lại trang khi AI đang trả lời đều dừng sinh tiếp, giữ lại được phần nội dung đã nhận ở trạng thái rõ ràng và cho phép tiếp tục chat ở lượt sau.

---

## 14. Giả định & Ràng buộc

- **Giả định**:
  - Các thông số khởi điểm theo tài liệu kiến trúc (`24 giờ` thời hạn phiên tuyệt đối, `10 lượt/ngày`, `5 lượt/phút`, `1 yêu cầu đồng thời`, `5 hội thoại/phiên`, `2.000 token` đầu vào, `1.000 token` đầu ra, `8.000 token` khung ngữ cảnh, `90 giây` timeout, `20 phiên mới/giờ` và `30 lượt/phút` theo nguồn truy cập, `100 USD/ngày` ngân sách khách toàn hệ thống) là cấu hình mặc định cho MVP và có thể điều chỉnh theo cấu hình vận hành mà không cần đổi nghiệp vụ cốt lõi.
  - Vì đăng nhập và chuyển lịch sử khách sang tài khoản thuộc Giai đoạn 2, thông báo khi hết lượt ở Giai đoạn 1 tập trung báo rõ tình trạng hết lượt, giữ quyền đọc/sao chép hội thoại và hướng dẫn quay lại ở chu kỳ tiếp theo (chưa cam kết chuyển lịch sử khi đăng nhập ở Giai đoạn 1).
  - Một khách chủ động xóa dữ liệu phiên trên trình duyệt hoặc đổi trình duyệt được coi là người dùng mới; hệ thống chấp nhận thực tế không thể ngăn tuyệt đối việc tạo phiên mới mà tập trung tăng chi phí lạm dụng và khóa trần ngân sách toàn hệ thống.
  - Cam kết xóa sau 24 giờ áp dụng cho quyền truy cập và dữ liệu lưu trữ chính; bản sao lưu hạ tầng hoặc nhật ký hệ thống (nếu có) tuân theo chính sách lưu trữ riêng và không chứa nội dung chat mặc định.
- **Ràng buộc**:
  - Phạm vi phải bám sát Giai đoạn 1 (MVP) trong `core/architecture/chat/anonymous-session-chat.md`; không tự kéo các hạng mục Giai đoạn 2 và 3 vào đợt triển khai này.
  - Giai đoạn 1 chỉ sử dụng một nhà cung cấp AI mặc định và chỉ hỗ trợ trò chuyện văn bản.
  - Chính sách bảo mật cấm để lộ khóa API dịch vụ AI, chỉ dẫn hệ thống hoặc nội dung hội thoại của khách khác ra phía trình duyệt.

---

## 15. Ngoài phạm vi

Các hạng mục sau chủ đích KHÔNG nằm trong MVP Giai đoạn 1 (thuộc Giai đoạn 2 hoặc Giai đoạn 3):

- Đăng nhập bằng Google/Email và luồng chuyển lịch sử hội thoại khách sang tài khoản đã đăng nhập (Giai đoạn 2).
- CAPTCHA thích ứng theo tín hiệu bất thường (Giai đoạn 2).
- Đa nhà cung cấp AI, chọn mô hình cao cấp hoặc định tuyến mô hình thông minh (Giai đoạn 2–3).
- Đồng bộ lịch sử hội thoại giữa nhiều thiết bị hoặc nhiều trình duyệt khác nhau.
- Tiếp tục sinh câu trả lời ngầm và nối lại luồng streaming sau khi khách tải lại trang hoặc đóng tab (Giai đoạn 3).
- Tải tệp đính kèm, tìm kiếm kho tri thức (RAG), bộ nhớ dài hạn ngoài phiên 24 giờ, trò chuyện giọng nói, AI Agent gọi công cụ nội bộ và các gói trả phí Free/Pro (Giai đoạn 3).
- Hệ thống phân tích chuyên sâu và bảng điều khiển phân tích kinh doanh nâng cao (Giai đoạn 2–3).

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|---|---|---|---|
| Khách xóa dữ liệu phiên trình duyệt liên tục để né giới hạn 10 lượt/ngày | Cao | Trung | Kết hợp giới hạn tốc độ và tạo phiên theo nguồn truy cập (IP) cùng trần ngân sách khách toàn hệ thống theo ngày để khóa mức thiệt hại tối đa |
| Nhiều người dùng thật dùng chung mạng công ty/di động bị ảnh hưởng bởi giới hạn theo nguồn truy cập | Trung | Trung | Đặt ngưỡng theo nguồn truy cập đủ rộng hơn ngưỡng từng phiên (30 lượt/phút, 20 phiên/giờ) và cho phép điều chỉnh qua cấu hình vận hành |
| Tranh chấp đồng thời khi khách gửi nhiều yêu cầu lúc còn 1 lượt cuối gây vượt hạn mức | Trung | Cao | Áp dụng giữ hạn mức và khóa xử lý đồng thời nguyên tử trước khi gọi dịch vụ AI |
| Tải lại trang giữa lúc AI đang trả lời làm mất ngữ cảnh hoặc treo khóa phiên | Trung | Trung | Hủy xử lý khi mất kết nối, lưu phần nội dung đã nhận ở trạng thái bị gián đoạn và luôn giải phóng khóa phiên |
| Phản hồi AI chứa nội dung độc hại gây lỗi hiển thị hoặc thực thi mã trên trình duyệt | Thấp | Cao | Làm sạch nội dung hiển thị trước khi kết xuất và áp dụng chính sách bảo mật trình duyệt |

---

## 17. Phụ thuộc

- Tài liệu kiến trúc nền `core/architecture/chat/anonymous-session-chat.md` (chốt định hướng Giai đoạn 1).
- Một dịch vụ nhà cung cấp AI đã được cấp khóa và cấu hình ngân sách vận hành cho môi trường triển khai.
- Hạ tầng lưu trữ phiên/hạn mức, lưu trữ hội thoại và tác vụ chạy định kỳ trong hệ thống Flex (chi tiết chọn repo và thành phần sẽ chốt trong `/speckit-plan`).

---

## 18. Câu hỏi mở

Không có — toàn bộ các quyết định phạm vi, quyền truy cập hội thoại, hết hạn phiên 24 giờ, hạn mức lượt dùng và ngân sách cho Giai đoạn 1 đã được chốt theo tài liệu kiến trúc và các giả định ghi rõ tại §14.

---

## Clarifications

<!-- Do /speckit-clarify quản lý (`### Session YYYY-MM-DD` -> `- Q: ... → A: ...`). Khi trả lời xong mục ở §18, thay marker bằng `[ĐÃ LÀM RÕ → Clarifications / Session YYYY-MM-DD]`. -->

---

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

Điều kiện chuyển sang plan do `speckit-cli.js setup-plan` kiểm: `checklists/requirements.md` không còn mục mở, §18 không còn `CẦN LÀM RÕ`, §20 đã đánh giá.

---

## 20. Đánh giá tác động tài liệu nghiệp vụ

<!-- Gate bắt buộc trước /speckit-plan: /speckit-specify và /speckit-clarify đánh giá (CẦN CẬP NHẬT / KHÔNG CẦN CẬP NHẬT); /speckit-docbiz viết tài liệu sau khi code xong (CÓ CẬP NHẬT). -->

- **Trạng thái**: CẦN CẬP NHẬT
- **Căn cứ**: Tính năng bổ sung một luồng nghiệp vụ đầu-cuối mới hoàn toàn so với tài liệu AI Chat hiện hữu (`docs/business/10-ai-chat-basics.md` hiện chỉ mô tả tóm tắt một lượt cho người dùng đã đăng nhập): thêm vai trò khách chưa đăng nhập (`§4`), kịch bản chat nhiều lượt và khôi phục hội thoại (`§5`), quy tắc phiên 24 giờ, quyền sở hữu hội thoại, hạn mức lượt và ngân sách khách (`§7`, `§8`, `§10`) cùng tập thực thể nghiệp vụ mới (`§9`).
- **Tài liệu đã cập nhật**: Dự kiến tạo mới tài liệu nghiệp vụ trong `docs/business/` (ví dụ `docs/business/17-anonymous-ai-chat.md`) và cập nhật mục lục `docs/business/business-docs-index.md` sau khi hoàn tất triển khai qua `/speckit-docbiz`.
