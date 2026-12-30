# Nghiệp vụ MVP 60 — Chat AI ẩn danh (Giai đoạn 1)

## Mục đích và phạm vi

MVP 60 giúp khách truy cập chưa đăng nhập có thể trải nghiệm ngay trợ lý AI nhiều lượt mà không gặp rào cản phải tạo tài khoản trước. Khách được trò chuyện liên tục với trợ lý AI nhớ ngữ cảnh, xem câu trả lời hiển thị dần từng phần, dừng phản hồi giữa chừng và giữ nguyên lịch sử hội thoại khi tải lại trang hoặc mở lại trình duyệt trong thời hạn 24 giờ. Phiên bản Giai đoạn 1 chủ đích chưa bao gồm đăng nhập chuyển lịch sử, tải tệp đính kèm hay đồng bộ nhiều thiết bị; toàn bộ đặc tả chi tiết được truy vết tại [specs/000060-anonymous-chat-mvp/spec.md](../../specs/000060-anonymous-chat-mvp/spec.md).

## Bối cảnh nghiệp vụ

Khi một người dùng mới tìm đến một sản phẩm trợ lý AI, việc buộc họ đăng ký và xác thực tài khoản trước khi đặt được câu hỏi đầu tiên thường làm giảm mạnh tỷ lệ dùng thử. Ngược lại, nếu mở chat tự do mà không quản lý phiên khách, ranh giới riêng tư và hạn mức chi phí thì hệ thống dễ bị lạm dụng tài nguyên, lộ nội dung giữa các khách hoặc làm mất trắng cuộc trò chuyện mỗi khi khách lỡ tải lại trang.

MVP này mô phỏng mô hình trải nghiệm khách ẩn danh an toàn: khách chỉ cần mở trang và đặt câu hỏi ngay, hệ thống âm thầm cấp một phiên tạm thời có thời hạn cố định 24 giờ để lưu giữ hội thoại riêng của khách đó và áp dụng các lớp kiểm soát chi phí công bằng.

## Vai trò trong thị trường thực tế

```text
Khách truy cập mới → Trải nghiệm Chat AI ẩn danh (24 giờ) → Bảo vệ quyền riêng tư & chi phí vận hành
                     └────────── Phạm vi MVP 60 ──────────┘
```

| Vai trò | Trách nhiệm thực tế | Trong MVP này |
|---|---|---|
| Khách chưa đăng nhập (Guest) | Dùng thử trợ lý AI nhiều lượt, đọc lại hoặc sao chép nội dung đã trao đổi trong ngày | Mở trang chat ngay không cần đăng nhập, gửi câu hỏi nối tiếp, dừng phản hồi, tạo/đổi tên/xóa tối đa 5 hội thoại và khôi phục lịch sử khi tải lại trang trong 24 giờ |
| Trợ lý AI mặc định | Trả lời văn bản mạch lạc dựa trên ngữ cảnh các lượt trước trong cùng hội thoại | Sinh câu trả lời hiển thị dần từng phần, tự động ưu tiên các lượt gần nhất khi hội thoại dài và tuân thủ giới hạn độ dài mỗi lượt |
| Người vận hành hệ thống | Kiểm soát chi phí AI, phát hiện lạm dụng và bảo vệ quyền riêng tư của khách | Theo dõi lưu lượng, tỷ lệ lỗi và tổng chi phí khách theo ngày qua chỉ số tổng hợp mà không đọc nội dung hội thoại khách |

## Luồng nghiệp vụ đầu-cuối

1. **[IN SCOPE]** Khách mở trang Chat AI mà chưa đăng nhập; hệ thống hiển thị ô nhập câu hỏi kèm lưu ý ngắn về thời hạn lưu tối đa 24 giờ và chưa tạo phiên hay hội thoại rỗng.
2. **[IN SCOPE]** Khi khách gửi câu hỏi hợp lệ đầu tiên, hệ thống cấp một phiên khách có thời hạn cố định 24 giờ, tự tạo cuộc hội thoại mới và hiển thị câu trả lời của trợ lý AI dần từng phần.
3. **[IN SCOPE]** Khách đặt các câu hỏi nối tiếp trong cùng hội thoại; trợ lý AI trả lời dựa trên ngữ cảnh đã trao đổi trước đó. Nếu hội thoại kéo dài, hệ thống tự động rút gọn phần lịch sử cũ để giữ câu trả lời ổn định.
4. **[IN SCOPE]** Khi đang nhận câu trả lời, khách có thể bấm dừng bất kỳ lúc nào; phần nội dung đã hiển thị được giữ lại ở trạng thái đã dừng để khách đọc hoặc hỏi tiếp.
5. **[IN SCOPE]** Trong vòng 24 giờ, khi khách tải lại trang, mở thêm tab hoặc đóng rồi mở lại cùng trình duyệt, danh sách hội thoại (tối đa 5 cuộc) và đầy đủ tin nhắn được khôi phục nguyên vẹn; khách cũng có thể đổi tên hoặc xóa hội thoại của chính mình.
6. **[IN SCOPE]** Hệ thống kiểm soát hạn mức miễn phí theo ngày (mặc định 10 lượt/ngày), cảnh báo nhẹ khi còn 2 lượt và chặn gửi câu hỏi mới khi hết lượt hoặc hết ngân sách khách trong ngày, đồng thời vẫn giữ nguyên toàn bộ nội dung hội thoại để khách đọc và sao chép.
7. **[IN SCOPE]** Ngay khi quá 24 giờ kể từ lúc tạo phiên, hệ thống chặn truy cập vào hội thoại cũ, thông báo phiên đã hết hạn, cho phép khách bắt đầu phiên mới sạch lịch sử và tự động dọn dẹp dữ liệu quá hạn theo chu kỳ.
8. **[Ngoài phạm vi — Giai đoạn 2]** Khách đăng nhập tài khoản và chuyển toàn bộ lịch sử hội thoại khách sang tài khoản cá nhân để lưu lâu dài.

## Đối tượng nghiệp vụ và đầu ra

| Đối tượng | Ý nghĩa trong MVP này |
|---|---|
| Phiên khách (Guest Session) | Định danh tạm thời gắn với một trình duyệt trong thời hạn tuyệt đối 24 giờ, sở hữu tối đa 5 cuộc hội thoại |
| Cuộc hội thoại (Conversation) | Một luồng hỏi đáp độc lập thuộc duy nhất một phiên khách, có tiêu đề (tự sinh từ câu hỏi đầu hoặc do khách đổi tên) và thời điểm hết hạn theo phiên |
| Tin nhắn (Message) | Một lượt hỏi của khách hoặc câu trả lời của trợ lý AI theo đúng thứ tự thời gian, mang trạng thái hoàn tất, đã dừng, bị gián đoạn hoặc thất bại |
| Hạn mức & Ngân sách khách | Chính sách giới hạn số lượt miễn phí trong ngày, tốc độ gửi, xử lý đồng thời (1 lượt tại một thời điểm) và trần ngân sách phục vụ khách toàn hệ thống mỗi ngày |

## Quy tắc nghiệp vụ

- **BR-001 — Khởi tạo phiên theo nhu cầu**: Chỉ tạo phiên khách khi khách thực sự gửi câu hỏi hợp lệ đầu tiên. Quy tắc này tránh lãng phí tài nguyên cho lượt truy cập chỉ xem trang rồi thoát hoặc lưu lượng tự động.
- **BR-002 — Thời hạn tuyệt đối 24 giờ**: Thời điểm hết hạn của phiên khách và toàn bộ hội thoại thuộc phiên đó cố định bằng thời điểm tạo phiên cộng 24 giờ, không tự kéo dài khi khách chat thêm — bảo đảm ranh giới lưu trữ tạm thời rõ ràng.
- **BR-003 — Quyền sở hữu duy nhất và kín đáo**: Mỗi cuộc hội thoại chỉ thuộc duy nhất một phiên khách; bất kỳ phiên khác, người chưa có phiên hoặc trình duyệt đã xóa dữ liệu phiên đều bị từ chối truy cập mà không tiết lộ nội dung hay sự tồn tại của hội thoại đó.
- **BR-004 — Hết lượt vẫn giữ quyền đọc và sao chép**: Khi hết lượt miễn phí trong ngày hoặc hết trần ngân sách khách toàn hệ thống, hệ thống chỉ khóa việc gửi câu hỏi mới, giữ nguyên toàn bộ lịch sử đang còn hạn để không làm gián đoạn giá trị khách đã nhận được.
- **BR-005 — Giới hạn năng lực chế độ khách**: Trợ lý AI ở chế độ khách chỉ trả lời văn bản theo cấu hình mặc định, không cho chọn mô hình cao cấp, tải tệp đính kèm hay thao tác dữ liệu nội bộ để kiểm soát rủi ro chi phí và bảo mật.
- **BR-006 — Không gọi trùng và không vượt lượt khi gửi đồng thời**: Các thao tác nhấn gửi lặp hoặc gửi đồng thời từ nhiều tab ở lượt cuối không được tạo câu trả lời trùng hay làm vượt hạn mức ngày; yêu cầu bị từ chối trước khi xử lý (rỗng, quá dài, gửi quá nhanh) không bị trừ lượt.
- **BR-007 — Ngừng tiếp nhận an toàn khi mất kiểm soát hạn mức**: Nếu hệ thống tạm thời không thể xác minh phiên, hạn mức hoặc không lưu được câu hỏi thì từ chối yêu cầu mới thay vì cho chạy không kiểm soát chi phí.

## Kịch bản và ngoại lệ

| Tình huống | Kết quả nghiệp vụ mong đợi |
|---|---|
| Khách mở trang lần đầu chưa gửi câu hỏi | Xem giao diện trò chuyện và lưu ý lưu tối đa 24 giờ; chưa phát sinh phiên hay hội thoại rỗng |
| Khách gửi nhiều câu hỏi nối tiếp trong cùng hội thoại | Trợ lý AI trả lời dần từng phần dựa trên ngữ cảnh trước đó; tự rút gọn lịch sử cũ nếu hội thoại dài |
| Khách bấm dừng khi AI đang trả lời | Ngừng sinh tiếp, giữ nguyên phần đã hiển thị ở trạng thái đã dừng và cho phép hỏi tiếp |
| Khách tải lại trang giữa lúc AI đang trả lời | Ngừng xử lý phần còn lại, lưu phần đã nhận ở trạng thái bị gián đoạn để khách xem lại và tiếp tục hỏi câu mới |
| Khách tạo mới khi đã có đủ 5 hội thoại | Thông báo đã đạt giới hạn 5 hội thoại và hướng dẫn xóa bớt hội thoại cũ |
| Phiên khách khác hoặc trình duyệt đã xóa dữ liệu mở đường dẫn hội thoại cũ | Từ chối truy cập, không hiển thị tin nhắn và không tiết lộ thông tin hội thoại |
| Phiên khách quá 24 giờ từ lúc khởi tạo | Chặn truy cập ngay, báo phiên đã hết hạn và cho phép gửi câu hỏi mới để tạo phiên mới sạch lịch sử |
| Khách còn 2 lượt miễn phí trong ngày | Hiển thị cảnh báo nhẹ về số lượt còn lại |
| Khách dùng hết 10 lượt/ngày hoặc hết ngân sách khách toàn hệ thống | Chặn gửi câu hỏi mới kèm thông báo rõ ràng nhưng giữ nguyên toàn bộ hội thoại hiện có để đọc và sao chép |
| Khách gửi đồng thời nhiều yêu cầu khi chỉ còn 1 lượt cuối | Chỉ tối đa 1 yêu cầu được xử lý; các yêu cầu đồng thời còn lại bị từ chối rõ ràng |

## Ngoài phạm vi

- **Tài khoản & chuyển lịch sử (Giai đoạn 2)**: Đăng nhập Google/Email và chuyển các cuộc hội thoại khách sang tài khoản cá nhân.
- **Chống lạm dụng & phân tích nâng cao (Giai đoạn 2–3)**: CAPTCHA thích ứng, đa nhà cung cấp/chọn mô hình cao cấp và bảng phân tích kinh doanh chuyên sâu.
- **Trải nghiệm mở rộng (Giai đoạn 3)**: Đồng bộ nhiều thiết bị, tiếp tục sinh câu trả lời ngầm khi đóng tab, tải tệp đính kèm, tìm kiếm kho tri thức (RAG), bộ nhớ dài hạn ngoài 24 giờ, trò chuyện giọng nói, AI Agent gọi công cụ nội bộ và các gói trả phí.

## Truy vết và nguồn tham khảo

- [Đặc tả tính năng](../../specs/000060-anonymous-chat-mvp/spec.md): user stories, acceptance criteria và ràng buộc nghiệp vụ.
- [Giải pháp kiến trúc Chat AI ẩn danh](../../core/architecture/chat/anonymous-session-chat.md): định hướng lộ trình Giai đoạn 1–3.
- [Nghiệp vụ MVP 32 — Chat AI cơ bản](10-ai-chat-basics.md): phạm vi AI Chat một lượt cho người dùng đã đăng nhập trước đó.
