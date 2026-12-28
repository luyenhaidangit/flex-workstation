# Nghiệp vụ MVP 12 — Tạo và cấu hình AI Agent

## Mục đích và phạm vi

MVP này làm rõ giai đoạn khởi tạo một AI Agent trước khi người dùng bổ sung tri thức, kỹ năng, kiểm thử và phát hành. Người dùng phải chủ động xác nhận việc tạo Agent từ thông tin chung; sau đó hệ thống mới cho phép tiếp tục cấu hình. Luồng này giúp phân biệt một Agent chưa tồn tại với một Agent đã được tạo nhưng chưa phát hành. Tham chiếu đặc tả: [specs/000040-agent-creation-gating/spec.md](../../specs/000040-agent-creation-gating/spec.md).

Tài liệu cũng mô tả việc quản lý Agent sau khi tạo: xem, sửa, phân nhóm, tìm lại, phát hành, ngừng hoạt động, kích hoạt lại và xóa. Tham chiếu đặc tả: [specs/000058-agent-management/spec.md](../../specs/000058-agent-management/spec.md).

Cơ chế lưu phiên bản và các màn hình cấu hình tri thức, kỹ năng, đào tạo chưa thuộc phạm vi này.

## Bối cảnh nghiệp vụ

Người quản lý Agent thường bắt đầu từ việc đặt tên, mô tả vai trò và cung cấp chỉ dẫn chung cho một nhân viên AI. Những thông tin này cần được xác nhận để hệ thống tạo ra một Agent cụ thể trước khi người dùng có thể gắn tri thức, thiết lập kỹ năng hoặc kiểm tra cách Agent phản hồi.

Nếu các bước sau được hiển thị như đã sẵn sàng ngay từ đầu, người dùng có thể tưởng rằng Agent đã tồn tại hoặc có thể kiểm thử một cấu hình chưa được khởi tạo. Vì vậy, hệ thống cần thể hiện rõ hai giai đoạn: tạo Agent và cấu hình Agent.

## Vai trò trong luồng thực tế

```text
[Người quản lý Agent]
        │ nhập thông tin chung và xác nhận tạo
        ▼
[Agent "Chưa phát hành"] ── xóa ──▶ [Không còn tồn tại]
        │ phát hành
        ▼
[Agent "Đã phát hành"]
        │ ngừng hoạt động   ▲ kích hoạt lại
        ▼                   │
[Agent "Ngừng hoạt động"] ─┘
```

| Vai trò | Trách nhiệm thực tế | Trong FlexSim MVP này |
|---|---|---|
| Người quản lý Agent | Định danh Agent, mô tả vai trò và chuẩn bị cấu hình | Nhập thông tin chung, chủ động tạo Agent, tiếp tục cấu hình và quyết định phát hành, ngừng hoặc xóa |
| AI Agent | Hoạt động theo vai trò, tri thức và chỉ dẫn được giao | Chưa được kiểm thử khi chưa được khởi tạo; được kiểm thử sau khi có Agent |
| Hệ thống quản lý Agent | Ghi nhận Agent và kiểm soát điều kiện chuyển giai đoạn | Hiển thị trạng thái, khóa bước chưa đủ điều kiện, mở khóa sau khi tạo thành công và từ chối thao tác không hợp với trạng thái |

## Luồng nghiệp vụ đầu-cuối

1. Người quản lý mở màn hình **Tạo Agent mới**. **Trong phạm vi MVP.**
2. Người quản lý nhập thông tin chung. Tên, nhóm và chỉ dẫn là bắt buộc; vai trò và ảnh đại diện là tùy chọn. **Trong phạm vi MVP.**
3. Trước khi tạo, các bước Tri thức, Kỹ năng, Đào tạo và Phát hành được hiển thị là chưa khả dụng; khu vực Hội thoại, Báo cáo hoạt động và khung Chat cũng chưa thể sử dụng. **Trong phạm vi MVP.**
4. Người quản lý bấm **Tạo Agent và tiếp tục** để xác nhận việc khởi tạo. **Trong phạm vi MVP.**
5. Hệ thống tạo Agent, trả về mã định danh và hiển thị trạng thái **Chưa phát hành**. **Trong phạm vi MVP.**
6. Các bước cấu hình được mở khóa; người quản lý có thể chọn bước tiếp theo và dùng **Lưu và tiếp tục** khi cần bảo toàn thay đổi. **Trong phạm vi MVP.**
7. Người quản lý bổ sung tri thức, kỹ năng, đào tạo và kiểm thử theo các MVP tương ứng. **Ngoài phạm vi chi tiết của MVP này.**
8. Người quản lý phát hành Agent bằng một thao tác riêng; việc lưu thông tin không làm Agent được phát hành. **Trong phạm vi MVP.**
9. Người quản lý tìm lại Agent trong danh mục bằng cách kết hợp nhóm, trạng thái và từ khóa theo tên hoặc vai trò, rồi mở trang chi tiết để xem hoặc sửa. **Trong phạm vi MVP.**
10. Khi không còn dùng, người quản lý ngừng Agent đã phát hành (có thể kích hoạt lại) hoặc xóa Agent chưa phát hành. **Trong phạm vi MVP.**

## Đối tượng nghiệp vụ và đầu ra

| Đối tượng | Ý nghĩa trong MVP này |
|---|---|
| Thông tin chung | Ảnh đại diện, tên, vai trò, nhóm và chỉ dẫn của Agent |
| Nhóm Agent | Lĩnh vực Agent phục vụ: Nội bộ, Tài chính - Kế toán hoặc Marketing |
| Agent | Nhân viên AI đã được hệ thống khởi tạo để tiếp tục cấu hình |
| Mã định danh Agent | Dấu hiệu cho biết Agent đã tồn tại và đủ điều kiện mở các bước tiếp theo |
| Chưa phát hành | Agent đã được tạo nhưng chưa từng phát hành; là trạng thái duy nhất cho phép xóa |
| Đã phát hành | Agent đã được người quản lý đưa vào sử dụng |
| Ngừng hoạt động | Agent đã phát hành nhưng tạm thôi sử dụng; dữ liệu được giữ nguyên |
| Stepper cấu hình | Cách thể hiện các giai đoạn và điều kiện truy cập của Agent |

## Quy tắc nghiệp vụ

- **BR-001**: Người quản lý chỉ được thao tác thông tin chung trước khi Agent được khởi tạo. Điều này tránh cấu hình vào một đối tượng chưa tồn tại.
- **BR-002**: Nhấp vào một bước chưa khả dụng không được tự động tạo Agent. Việc tạo phải là hành động xác nhận rõ ràng của người quản lý.
- **BR-003**: Sau khi Agent được khởi tạo, các bước cấu hình được mở khóa và Agent được nhận biết là "Chưa phát hành" cho đến khi được phát hành.
- **BR-004**: Chỉ được kiểm thử Agent sau khi Agent tồn tại và đã đạt điều kiện sẵn sàng tương ứng.
- **BR-005**: Lưu thông tin không làm thay đổi trạng thái Agent. Phát hành, ngừng và kích hoạt lại là các thao tác riêng, để việc sửa nội dung không vô tình đưa Agent vào hoặc ra khỏi hoạt động. Giao diện không còn nút “Lưu nháp”.
- **BR-006**: Tên Agent là duy nhất trong danh mục, để người quản lý không nhầm hai Agent với nhau. Tên chỉ khác nhau ở chữ hoa và chữ thường vẫn được coi là hai tên khác nhau.
- **BR-007**: Mỗi Agent thuộc đúng một nhóm do người quản lý chọn; hệ thống không suy đoán nhóm từ tên hoặc vai trò.
- **BR-008**: Agent có từ trước khi có phân nhóm được hiển thị là “Chưa phân nhóm” cho đến khi người quản lý chọn nhóm. Không chọn được giá trị này cho Agent mới.
- **BR-009**: Agent phải có nhóm và chỉ dẫn thì mới phát hành hoặc kích hoạt lại được.
- **BR-010**: Chỉ xóa được Agent “Chưa phát hành”. Agent đã từng phát hành không quay lại trạng thái này, nên chỉ có thể ngừng hoạt động.
- **BR-011**: Trước khi xóa hoặc ngừng, người quản lý phải xác nhận. Ngừng hoạt động chưa ngắt các kênh đã kết nối; muốn ngắt phải thực hiện riêng cho từng kênh.

## Kịch bản và ngoại lệ

| Tình huống | Kết quả nghiệp vụ mong đợi |
|---|---|
| Người quản lý mở màn hình tạo mới | Chỉ thông tin chung được thao tác; các bước còn lại có biểu tượng khóa |
| Người quản lý nhấp vào bước khóa | Hệ thống giải thích cần tạo Agent trước và không tạo Agent ngầm |
| Thông tin chung chưa hợp lệ | Người quản lý được chỉ ra lỗi và vẫn ở bước hiện tại |
| Tạo Agent trùng tên | Hệ thống báo tên đã tồn tại và giữ nguyên nội dung đã nhập |
| Tạo Agent thành công | Hệ thống hiển thị trạng thái "Chưa phát hành" và mở khóa bước cấu hình |
| Người quản lý mở khung Chat trước khi Agent tồn tại | Hệ thống hiển thị hướng dẫn, không cho gửi câu hỏi kiểm thử |
| Người quản lý lưu và tiếp tục sau khi Agent đã tạo | Thay đổi hợp lệ được bảo toàn trước khi chuyển sang cấu hình tiếp theo |
| Người quản lý rời trang khi còn thay đổi chưa lưu | Hệ thống hỏi xác nhận trước khi bỏ thay đổi |
| Lưu không thành công | Hệ thống báo lỗi và giữ nguyên nội dung đang nhập |
| Người quản lý ngừng một Agent đã phát hành | Hệ thống cảnh báo các kênh đã kết nối chưa bị ngắt; sau khi xác nhận, Agent chuyển sang "Ngừng hoạt động" |
| Hai người cùng thao tác trên một Agent | Thao tác dựa trên trạng thái cũ bị từ chối, kèm trạng thái hiện tại của Agent |
| Không có Agent nào khớp bộ lọc | Hệ thống cho biết không có kết quả và cho phép xóa bộ lọc |

## Ngoài phạm vi

- Cơ chế lưu phiên bản, nhân bản Agent và khôi phục Agent đã xóa.
- Quản lý danh sách nhóm.
- Dùng chỉ dẫn đã lưu để trả lời: chỉ dẫn được lưu nhưng chưa tác động tới câu trả lời của Agent.
- Tự động ngắt kênh hoặc chặn trả lời khi Agent ngừng hoạt động.
- Thiết kế chi tiết kho tri thức, kỹ năng, đào tạo và kiểm thử.
- Hội thoại khách hàng thực tế và báo cáo hoạt động sau phát hành.
- Thay đổi quy tắc phân quyền hiện có.

## Truy vết và nguồn tham khảo

- [Đặc tả tạo Agent](../../specs/000040-agent-creation-gating/spec.md): user stories, quy tắc nghiệp vụ và phạm vi MVP.
- [Đặc tả quản lý Agent](../../specs/000058-agent-management/spec.md): nhóm, vòng đời trạng thái, quy tắc xóa và tìm kiếm.
- [Nghiệp vụ kết nối kênh Meta](13-meta-channel-connections.md): kết nối và ngắt kênh của Agent.
- [Nghiệp vụ tích hợp chat AI](11-ai-chat-integration.md): điều kiện Agent sẵn sàng trước khi kiểm thử trong khung xem trước.
- [Kiến trúc nền tảng AI Agent](../architecture/agent-platform-architecture.md): định hướng Agent Studio, Simulation/Test Lab và Publishing & Channel.

