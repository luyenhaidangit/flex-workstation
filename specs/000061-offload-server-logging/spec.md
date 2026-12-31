# Đặc tả tính năng: Chuyển lưu trữ và tra cứu log server test ra dịch vụ quản lý ngoài

**Branch**: `000061-offload-server-logging`  
**Ngày tạo**: 2026-12-31  
**Chế độ Spec**: Compact  
**Trạng thái**: Chờ vận hành  
**Ngày reconcile cuối**: Chưa reconcile  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Chuyển việc lưu trữ, lập chỉ mục và tra cứu log tập trung của server test sang dịch vụ quản lý bên ngoài bằng cấu hình hạ tầng tái lập được để giảm tải bộ nhớ cho server hiện tại.

<!-- Spec Compact: chỉ WHY + WHAT, giữ dưới ~10.000 ký tự. Giữ đủ §1–§20; mục không liên quan ghi đúng một dòng "Không áp dụng — <lý do>". Mỗi ý viết một lần, mục sau trỏ ID thay vì chép lại. -->

## 1. Bối cảnh & vấn đề

Server test chỉ có 3,8 GiB RAM và không có swap, không thể tự vận hành kho tìm kiếm log tập trung tại chỗ mà không gây thiếu bộ nhớ cho dịch vụ ứng dụng và hạ tầng. Cần chuyển kho log sang dịch vụ quản lý bên ngoài (gói miễn phí 4 GB RAM, 20 GB lưu trữ, tối đa 20 phân vùng/shard) bằng cấu hình hạ tầng tái lập được thay vì sửa từng ứng dụng.

## 2. Mục tiêu

- **MT-001**: Tra cứu log tập trung của server test trên giao diện web bên ngoài, không lưu kho log tại chỗ.
- **MT-002**: Giữ dung lượng và số phân vùng ổn định trong trần gói miễn phí (20 GB, 20 phân vùng).
- **MT-003**: Bảo vệ server test và dữ liệu nhạy cảm khi log đi sang dịch vụ ngoài.

## 3. Phạm vi MVP

- **MVP-001**: Thu thập và đẩy log ở tầng hạ tầng cho các dịch vụ chính trên server test (cụm ứng dụng và hạ tầng), không sửa mã nguồn ứng dụng.
- **MVP-002**: Khởi tạo tái lập chính sách gom nhóm chỉ mục và tự xóa log quá 7 ngày.
- **MVP-003**: Che/lọc dữ liệu nhạy cảm trước khi rời server và lưu thông tin kết nối trong kho bí mật tập trung.
- **MVP-004**: Giới hạn bộ đệm và cô lập lỗi khi dịch vụ log ngoài gián đoạn.

## 4. Người dùng & Bối cảnh

Người vận hành và kỹ sư phát triển cần xem nhanh lỗi, diễn biến dịch vụ trên môi trường test từ một nơi duy nhất và dựng lại cấu hình thu thập log khi tạo lại server.

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Tra cứu log tập trung ngoài server (Ưu tiên: P1)

Mở giao diện web ngoài để điều tra lỗi test mà không SSH vào server. Kiểm thử độc lập: phát sinh log thử từ một dịch vụ rồi tìm lại trên giao diện ngoài.

1. **AC-001**: **Cho trước** thu thập log đang chạy và kết nối được dịch vụ ngoài, **Khi** một dịch vụ trong phạm vi ghi log mới, **Thì** bản ghi xuất hiện trên giao diện ngoài trong thời gian `NFR-003`.
2. **AC-002**: **Cho trước** có log từ nhiều dịch vụ, **Khi** lọc theo dịch vụ, mức độ hoặc thời gian, **Thì** chỉ trả về bản ghi khớp kèm mốc thời gian và nguồn dịch vụ.

### US-002 — Chính sách lưu trữ & tự dọn log tái lập được (Ưu tiên: P1)

Áp dụng cấu hình khởi tạo từ mã nguồn để giữ dịch vụ ngoài trong giới hạn gói miễn phí. Kiểm thử độc lập: chạy lặp bước khởi tạo và kiểm tra chính sách trên dịch vụ ngoài.

1. **AC-003**: **Cho trước** chính sách đã khai báo trong mã nguồn, **Khi** chạy bước khởi tạo hai lần liên tiếp, **Thì** cả hai lần thành công, không lỗi trùng lặp và giữ nguyên chính sách.
2. **AC-004**: **Cho trước** chính sách đã áp dụng, **Khi** chỉ mục log mới phát sinh, **Thì** chúng tuân thủ gom nhóm phân vùng trong trần 20 phân vùng và đánh dấu tự xóa sau 7 ngày (`BR-001`).

### US-003 — Bảo vệ server và dữ liệu nhạy cảm (Ưu tiên: P1)

Giữ server ổn định khi dịch vụ ngoài lỗi và chặn rò rỉ bí mật. Kiểm thử độc lập: sinh log chứa chuỗi nhạy cảm mẫu và mô phỏng gián đoạn kết nối.

1. **AC-005**: **Cho trước** log mẫu chứa token, mật khẩu hoặc chuỗi kết nối, **Khi** chuyển sang dịch vụ ngoài, **Thì** giá trị nhạy cảm đã bị che/loại bỏ trước khi rời server.
2. **AC-006**: **Cho trước** dịch vụ log ngoài gián đoạn hoặc từ chối ghi, **Khi** dịch vụ trên server tiếp tục ghi log, **Thì** ứng dụng chạy bình thường, gửi lại có giới hạn và bộ đệm không vượt trần `NFR-002`.

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Mất kết nối / từ chối ghi**: Thử lại có giới hạn; khi bộ đệm chạm trần, bỏ bản ghi dư thay vì làm đầy đĩa hay treo ứng dụng.
- **Chạy lặp khởi tạo**: Idempotent, không tạo bản sao xung đột và không xóa log còn hạn.
- **Healthcheck nhiễu**: Loại bỏ log kiểm tra sức khỏe thành công theo `BR-003`.

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Hệ thống PHẢI thu thập và đẩy log của dịch vụ chính trên server test (cụm ứng dụng và hạ tầng) sang kho ngoài ở tầng hạ tầng, KHÔNG ĐƯỢC yêu cầu sửa code ứng dụng. *(Liên quan: US-001, AC-001)*
- **FR-002** `[P1]`: Mỗi bản ghi PHẢI giữ mốc thời gian, tên dịch vụ/nguồn, mức độ (nếu có) và nội dung sự kiện. *(Liên quan: US-001, AC-002)*
- **FR-003** `[P1]`: Hệ thống PHẢI có cấu hình/quy trình khởi tạo tái lập, idempotent cho chính sách chỉ mục và tự xóa log quá hạn. *(Liên quan: US-002, AC-003)*
- **FR-004** `[P1]`: Chính sách PHẢI giữ log tối đa 7 ngày và gom chỉ mục trong trần 20 phân vùng / 20 GB. *(Liên quan: US-002, AC-004)*
- **FR-005** `[P1]`: Trước khi rời server, log PHẢI qua bộ lọc che/loại bỏ mật khẩu, token, khóa truy cập và chuỗi kết nối phổ biến. *(Liên quan: US-003, AC-005)*
- **FR-006** `[P1]`: Khi dịch vụ ngoài lỗi, thành phần thu thập PHẢI cô lập lỗi, thử lại có giới hạn và chặn trần bộ đệm cục bộ. *(Liên quan: US-003, AC-006)*
- **FR-007** `[P2]`: Hệ thống PHẢI loại bỏ log kiểm tra sức khỏe định kỳ không có lỗi trước khi đẩy đi. *(Liên quan: US-002, AC-004)*

## 8. Quy tắc nghiệp vụ

- **BR-001**: Log môi trường test lưu tối đa 7 ngày rồi tự động xóa.
- **BR-002**: Bản ghi hợp lệ phải gắn nguồn dịch vụ và mốc thời gian.
- **BR-003**: Log kiểm tra sức khỏe định kỳ thành công là nhiễu, không đẩy lên kho ngoài.

## 9. Thực thể dữ liệu

- **Bản ghi log vận hành**: Sự kiện gồm mốc thời gian, nguồn dịch vụ, mức độ và nội dung đã lọc nhạy cảm.
- **Chính sách lưu trữ log**: Quy tắc gom chỉ mục, số phân vùng và thời hạn xóa (7 ngày).

## 10. Phân quyền & Bảo mật

- **SEC-001**: Thông tin kết nối dịch vụ log ngoài PHẢI nằm trong kho bí mật tập trung; KHÔNG ĐƯỢC đưa vào mã nguồn hay log khởi động.
- **SEC-002**: Ưu tiên tài khoản quyền tối thiểu cho tác vụ đẩy log (chỉ ghi nhóm chỉ mục đích), truyền qua TLS sau khi lọc theo `FR-005`.
- **SEC-003**: Khuyến nghị giới hạn IP truy cập dịch vụ log ngoài cho server test và người vận hành được ủy quyền.

## 11. Audit & Lịch sử thay đổi

Không áp dụng — hệ thống gom log vận hành cho môi trường test, không phải kho audit tuân thủ bắt buộc.

## 12. Yêu cầu phi chức năng

- **NFR-001**: Thành phần thu thập trên server PHẢI tiêu thụ dưới 100 MiB RAM trong vận hành bình thường.
- **NFR-002**: Bộ đệm đĩa cục bộ (nếu bật) PHẢI có trần cứng an toàn để không làm đầy ổ đĩa.
- **NFR-003**: Độ trễ từ lúc ghi log đến khi tra cứu được trên giao diện ngoài PHẢI dưới 60 giây khi mạng bình thường.

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Tra cứu log sự cố test trên web ngoài trong dưới 2 phút, không cần SSH.
- **SC-002**: Không hết bộ nhớ hay đầy đĩa trên server test do thu thập log trong 7 ngày chạy liên tục.
- **SC-003**: Sau 7 ngày, dung lượng và số phân vùng trên dịch vụ ngoài ổn định dưới 20 GB và dưới 20 phân vùng.
- **SC-004**: Dựng lại cấu hình thu thập và chính sách từ mã nguồn trong dưới 15 phút, không thao tác tay trên web.

## 14. Giả định & Ràng buộc

- Server test có 3,8 GiB RAM, không swap; dịch vụ log ngoài dùng gói miễn phí (4 GB RAM, 20 GB, 20 phân vùng, không SLA).
- Mặc định thu thập cả dịch vụ ứng dụng trên cụm triển khai chính và dịch vụ hạ tầng chính; có thể thu hẹp xuống một phía trước khi lập `plan.md`.
- Ứng dụng trong phạm vi xuất log ra `stdout`/`stderr` hoặc file chuẩn đọc được từ tầng hạ tầng; không có DB migration hay đổi public API.

## 15. Ngoài phạm vi

- Môi trường production và lưu trữ audit tuân thủ dài hạn.
- Thu thập metric hiệu năng (CPU/RAM/DB) hoặc distributed tracing.
- Sửa mã nguồn ứng dụng để gọi trực tiếp dịch vụ log ngoài.
- Cảnh báo tự động nâng cao, SSO nội bộ, hoặc khôi phục bộ dashboard cũ không tương thích.

## 16. Rủi ro

- **Gói miễn phí tạm dừng / không SLA**: Chấp nhận ở môi trường test; cô lập lỗi theo `FR-006`.
- **Chạm trần 20 phân vùng / 20 GB**: Giảm thiểu bằng gom chỉ mục và xóa sau 7 ngày (`FR-004`).
- **Lọc nhạy cảm theo mẫu không tuyệt đối**: Kiểm thử chuỗi mẫu (`AC-005`), kết hợp `SEC-002` và `SEC-003`.

## 17. Phụ thuộc

- Dịch vụ lưu trữ và tra cứu log bên ngoài ở trạng thái hoạt động (`Running`).
- Kho bí mật tập trung sẵn sàng cấp thông tin kết nối cho tác vụ thu thập và khởi tạo chính sách.

## 18. Câu hỏi mở

- Không có

## Clarifications

<!-- Do /speckit-clarify quản lý. -->

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

Điều kiện chuyển sang plan do `speckit-cli.js setup-plan` kiểm: `checklists/requirements.md` không còn mục mở, §18 không còn `CẦN LÀM RÕ`, §20 đã đánh giá.

## 20. Đánh giá tác động tài liệu nghiệp vụ

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: Tính năng thuộc phạm vi quan sát/thu thập log vận hành (observability) cho môi trường test (§1, §3, §7), không thêm hoặc thay đổi luồng nghiệp vụ, vai trò người dùng cuối hay thực thể nghiệp vụ hiện hữu.
- **Tài liệu đã cập nhật**: Không áp dụng
