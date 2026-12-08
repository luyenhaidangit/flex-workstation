# Nghiệp vụ quản trị cấu hình, phòng ban và chi nhánh

## Mục đích và phạm vi

Tài liệu mô tả các hồ sơ quản trị dùng chung của hệ thống Flex, gồm cấu hình, phòng ban, chi nhánh và yêu cầu thay đổi cần người có thẩm quyền xem xét. Phạm vi chuyển systemdb bao gồm khả năng lưu hồ sơ, theo dõi yêu cầu và tra cứu thông tin chi nhánh. Việc chuyển dữ liệu đang vận hành và chuyển kết nối ứng dụng nằm ngoài phạm vi này.

## Bối cảnh nghiệp vụ

Đội vận hành duy trì các cấu hình hệ thống và thông tin đơn vị, chi nhánh. Khi cần thay đổi thông tin chi nhánh, người đề nghị gửi nội dung cùng lý do hoặc dữ liệu liên quan. Người có thẩm quyền xem xét và ghi nhận quyết định. Hệ thống lưu lại người lập, người duyệt, thời điểm và nội dung trước hoặc sau thay đổi để hỗ trợ tra cứu.

```text
Đội vận hành → Quản lý hồ sơ và cấu hình
Người đề nghị → Gửi yêu cầu thay đổi → Người duyệt → Ghi nhận quyết định
```

## Vai trò trong hoạt động hệ thống

| Vai trò | Trách nhiệm | Trong phạm vi này |
|---|---|---|
| Đội vận hành | Duy trì cấu hình, phòng ban, chi nhánh và bộ cấp mã | Khởi tạo và kiểm tra hồ sơ |
| Người đề nghị | Gửi thay đổi thông tin chi nhánh | Yêu cầu được lưu kèm thông tin người gửi và thời điểm |
| Người duyệt | Xem xét và ghi nhận quyết định | Quyết định cùng người duyệt và thời điểm được lưu |
| Nhóm kiểm thử | Đối chiếu dữ liệu sau khi dựng môi trường | Kiểm tra hồ sơ, seed mẫu và lịch sử yêu cầu |

## Luồng nghiệp vụ đầu-cuối

1. Đội vận hành khởi tạo cấu hình, phòng ban, chi nhánh và các quy tắc cấp mã cần thiết.
2. Người đề nghị gửi yêu cầu tạo, sửa hoặc xóa thông tin chi nhánh kèm dữ liệu đề nghị.
3. Người duyệt xem yêu cầu và ghi nhận người xử lý, thời điểm cùng quyết định.
4. Nhân sự được giao tra cứu thông tin yêu cầu, bao gồm dữ liệu chi nhánh và thông tin đề nghị hoặc phê duyệt.
5. Nhóm kiểm thử có thể dựng các dữ liệu mẫu trong môi trường thử nghiệm để đối chiếu.

## Đối tượng nghiệp vụ và đầu ra

| Đối tượng | Ý nghĩa |
|---|---|
| Cấu hình hệ thống | Giá trị được quản lý theo khóa để các bộ phận vận hành thống nhất |
| Phòng ban | Đơn vị nội bộ và tình trạng hoạt động của đơn vị |
| Chi nhánh | Hồ sơ chi nhánh phục vụ hoạt động hệ thống |
| Yêu cầu thay đổi chi nhánh | Nội dung đề nghị cùng trạng thái và dấu vết xem xét |
| Nhật ký chi nhánh | Dấu vết nội dung trước và sau một thao tác đối với chi nhánh |
| Bộ cấp mã | Vị trí cấp tiếp theo, tiền tố và cách trình bày mã cho từng loại hồ sơ |

## Quy tắc nghiệp vụ

- Cấu hình được nhận diện bằng khóa để có thể tra cứu và duy trì từng giá trị độc lập.
- Mỗi yêu cầu chi nhánh cần giữ thông tin người đề nghị và người duyệt cùng thời điểm tương ứng, nhằm xác định ai đã gửi và xử lý yêu cầu.
- Giá trị hoạt động trong dữ liệu yêu cầu được hiểu linh hoạt theo các cách biểu diễn true/false thường gặp. Giá trị không nhận diện được không được hiển thị như một trạng thái hợp lệ.
- Các bộ cấp mã có tiền tố và vị trí riêng. Cập nhật cấu hình hệ thống không được làm lùi vị trí cấp hoặc xóa khóa cấp mã khác.
- Bộ dữ liệu phòng ban và chi nhánh trong môi trường thử nghiệm minh họa cách sử dụng. Trạng thái mặc định của phòng ban mẫu trong đặc tả được suy ra từ giá trị dùng để điền cho hồ sơ cũ và cần được xác minh trong quá trình triển khai.

## Kịch bản và ngoại lệ

| Tình huống | Kết quả nghiệp vụ mong đợi |
|---|---|
| Gửi yêu cầu có đủ dữ liệu chi nhánh | Có thể tra cứu các thông tin đề nghị và người liên quan |
| Một số trường tùy chọn trong yêu cầu bị thiếu | Yêu cầu vẫn tra cứu được, trường thiếu để trống |
| Giá trị trạng thái hoạt động không nhận diện được | Không quy đổi thành một trạng thái hợp lệ |
| Khởi tạo lại dữ liệu môi trường thử nghiệm sau khi bộ đếm đã tăng | Giữ vị trí cấp mã và các cấu hình được cập nhật |

## Ngoài phạm vi

- Sao chép hồ sơ đang vận hành từ hệ thống cũ.
- Chuyển ứng dụng sang sử dụng kho dữ liệu mới hoặc triển khai lên môi trường thật.
- Hợp nhất các mô hình chi nhánh đang được lưu trong các nhóm hồ sơ khác nhau.

## Truy vết và nguồn tham khảo

- [Cấu trúc thị trường chứng khoán Việt Nam](00-vietnamese-securities-market-structure.md): thuật ngữ thị trường dùng chung cho FlexSim.
