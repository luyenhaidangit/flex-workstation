# Đặc tả tính năng: Chuẩn hóa luồng CI/CD database

**Branch**: `000055-standardize-database-cicd`  
**Ngày tạo**: 2026-12-25  
**Chế độ Spec**: Full  
**Trạng thái**: Hoàn thành  
**Ngày reconcile cuối**: 2026-12-26 — đã cập nhật; kiểm thử: pass  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Rà soát toàn bộ luồng CI/CD database (quy trình, quy ước đặt tên, cấu trúc) và chuẩn hóa, tối ưu để phát hành thay đổi database an toàn, nhất quán.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Chờ vận hành (chỉ còn task [OPS] hoặc task chờ [OPS]) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
Kết quả rà soát ngày 2026-12-25 cho thấy nền tảng tốt (gói phát hành bất biến, xem trước trước khi áp dụng, có đối soát), nhưng luồng đang đứt và quy ước không thống nhất:

- **Không triển khai được**: lần triển khai gần nhất thất bại vì nơi khai báo địa chỉ database và nơi sử dụng dùng hai bộ tên khác nhau.
- **Chọn môi trường chưa có tác dụng thật**: dev, uat và prod cùng trỏ về một địa chỉ. Chọn "prod" có thể tác động lên database khác với ý định.
- **Mất mốc đã phát hành**: mốc thành công của dev chưa được chuyển sang nơi lưu trạng thái mới. Vì vậy bước kiểm thử hiện không phát hiện được việc sửa nhầm migration đã phát hành.
- **Thiếu lưới an toàn**: kiểm tra trước khi merge chưa từng chạy; áp dụng thay đổi thông thường không cần phê duyệt ở bất kỳ môi trường nào; không có bản sao lưu trước khi áp dụng.
- **Quy ước mâu thuẫn**: ba tài liệu đưa ra ba cách đặt tên file, nhiều cách đặt mã thay đổi, hai cấu trúc thư mục và hai quy định về script chạy lại. Tên môi trường cũng khác nhau giữa các nơi.
- **Phản hồi chậm**: các lần kiểm thử thành công gần đây mất khoảng 6,5–14 phút.

**Tổng quan tính năng**:
Khôi phục luồng phát hành database, bảo đảm mỗi lần triển khai đến đúng môi trường với đủ bước kiểm soát, và đưa quy ước đặt tên, cấu trúc về một chuẩn duy nhất được kiểm tra tự động. Người hưởng lợi là người viết thay đổi database và người vận hành Flex.

---

## 2. Mục tiêu

- **MT-001**: Người vận hành phát hành được thay đổi database lên đúng môi trường đã chọn, có bằng chứng trước và sau.
- **MT-002**: Lỗi quy ước, sửa lịch sử đã phát hành và thao tác nguy hiểm bị chặn trước khi vào nhánh chính.
- **MT-003**: Chỉ còn một bộ quy ước đặt tên và cấu trúc, mọi tài liệu khác trỏ về đó.
- **MT-004**: Rút ngắn thời gian chờ kết quả kiểm thử mà không bỏ bớt loại kiểm tra nào.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Khôi phục triển khai lên dev, gồm chuyển và đối soát mốc phát hành cũ.
- **MVP-002**: Gắn mỗi môi trường với một đích riêng; môi trường chưa cấu hình bị từ chối.
- **MVP-003**: Phê duyệt và sao lưu theo mức rủi ro của môi trường.
- **MVP-004**: Một chuẩn duy nhất cho tên file, mã thay đổi, phiên bản, cấu trúc thư mục, tên đối tượng và tên môi trường; có kiểm tra tự động.
- **MVP-005**: Kiểm tra tự động cho mọi đề xuất thay đổi trước khi merge.
- **MVP-006**: Giảm thời gian kiểm thử và bỏ các lần chạy không cần thiết.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người phát triển viết thay đổi database; người vận hành triển khai. Hiện một người giữ cả hai vai trò.
- **Bối cảnh sử dụng**: Khi một tính năng cần đổi cấu trúc hoặc dữ liệu tham chiếu của database dùng chung, và khi cần xử lý một lần triển khai lỗi.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Triển khai đến đúng môi trường (Ưu tiên: P1)

Người vận hành chọn môi trường và gói đã kiểm thử, xem trước thay đổi rồi áp dụng. Hệ thống luôn cho biết đích thật và không thể nhầm môi trường.

- **Lý do ưu tiên**: Luồng triển khai đang hỏng và có nguy cơ tác động nhầm đích.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-004, FR-005
- **Test độc lập**: Triển khai một gói lên dev từ xem trước đến xác minh; thử chọn môi trường chưa cấu hình và kiểm tra bị từ chối.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** gói đã kiểm thử và dev đã cấu hình, **Khi** người vận hành xem trước, **Thì** hệ thống hiển thị môi trường, đích, phiên bản và danh sách thay đổi sẽ chạy, không thay đổi database.
2. **AC-002**: **Cho trước** bản xem trước hợp lệ trên dev, **Khi** người vận hành áp dụng, **Thì** thay đổi được áp dụng, xác minh và ghi thành mốc phát hành mới của dev.
3. **AC-003**: **Cho trước** môi trường chưa cấu hình đích, **Khi** người vận hành chọn môi trường đó, **Thì** hệ thống từ chối trước khi kết nối tới bất kỳ database nào và nêu cấu hình còn thiếu.
4. **AC-004**: **Cho trước** hai môi trường được cấu hình cùng một đích, **Khi** triển khai, **Thì** hệ thống từ chối và nêu hai môi trường bị trùng.
5. **AC-005**: **Cho trước** database dev đã có lịch sử thay đổi nhưng thiếu mốc ở nơi lưu mới, **Khi** người vận hành đối soát, **Thì** mốc được khôi phục khớp với lịch sử thật mà không chạy lại thay đổi cũ.

### US-002 — Phát hiện lỗi trước khi merge (Ưu tiên: P1)

Người phát triển gửi đề xuất thay đổi và nhận kết quả kiểm tra ngay trên đề xuất đó, trước khi mã vào nhánh chính.

- **Lý do ưu tiên**: Lỗi phát hiện sau merge buộc phải sửa tiếp trên lịch sử không được phép thay đổi.
- **Liên quan yêu cầu**: FR-006, FR-007, FR-008, FR-009
- **Test độc lập**: Gửi các đề xuất mẫu gồm một hợp lệ, một sai tên, một sửa migration đã phát hành và một có thao tác xóa dữ liệu; so sánh kết quả.

**Acceptance Criteria**:
1. **AC-006**: **Cho trước** đề xuất hợp lệ, **Khi** được gửi hoặc cập nhật, **Thì** kiểm tra tự chạy và kết quả hiện trên đề xuất.
2. **AC-007**: **Cho trước** đề xuất sửa, đổi tên hoặc xóa thay đổi đã phát hành ở bất kỳ môi trường nào, **Khi** kiểm tra chạy, **Thì** kết quả là không đạt và nêu đúng file vi phạm.
3. **AC-008**: **Cho trước** đề xuất có thao tác có thể mất dữ liệu mà không kèm lý do chấp nhận, **Khi** kiểm tra chạy, **Thì** kết quả là không đạt và nêu thao tác cần giải trình.
4. **AC-009**: **Cho trước** không đọc được mốc phát hành trong khi một môi trường đã từng triển khai, **Khi** kiểm tra chạy, **Thì** kết quả là không đạt, không được bỏ qua bước đối chiếu.

### US-003 — Một quy ước duy nhất (Ưu tiên: P1)

Người phát triển tra một nơi để biết cách đặt tên và nơi đặt file, dùng lệnh tạo khung để có sẵn kết quả đúng chuẩn.

- **Lý do ưu tiên**: Database mới có một phiên bản nền; thống nhất lúc này ít tốn kém nhất.
- **Liên quan yêu cầu**: FR-010, FR-011, FR-012, FR-013
- **Test độc lập**: Tạo khung một thay đổi mới và kiểm tra đạt ngay sau khi điền nội dung; đối chiếu các tài liệu không còn quy tắc khác nhau.

**Acceptance Criteria**:
1. **AC-010**: **Cho trước** người phát triển cần thêm thay đổi, **Khi** dùng lệnh tạo khung, **Thì** tên file, mã thay đổi và vị trí đều đúng chuẩn.
2. **AC-011**: **Cho trước** thay đổi mới sai chuẩn tên file, mã thay đổi, vị trí hoặc tên đối tượng, **Khi** kiểm tra, **Thì** thông báo nêu giá trị sai và dạng đúng.
3. **AC-012**: **Cho trước** phiên bản nền đã phát hành dùng quy ước cũ, **Khi** áp chuẩn mới, **Thì** phiên bản đó được giữ nguyên và không bị báo lỗi.

### US-004 — Kiểm soát và phục hồi ở môi trường quan trọng (Ưu tiên: P2)

Trước khi áp dụng lên uat hoặc prod, người vận hành phê duyệt đúng bản xem trước và có bản sao lưu dùng được nếu cần khôi phục.

- **Lý do ưu tiên**: Cần có trước lần triển khai uat/prod đầu tiên, chưa chặn dev.
- **Liên quan yêu cầu**: FR-014, FR-015, FR-016, FR-017
- **Test độc lập**: Trên môi trường thử, từ chối phê duyệt, làm lỗi bước sao lưu, rồi khôi phục một bản sao lưu vào database tạm.

**Acceptance Criteria**:
1. **AC-013**: **Cho trước** bản xem trước trên uat hoặc prod, **Khi** chưa được phê duyệt hoặc bị từ chối, **Thì** database không thay đổi.
2. **AC-014**: **Cho trước** sao lưu bắt buộc bị lỗi, **Khi** triển khai, **Thì** quy trình dừng trước khi thay đổi database.
3. **AC-015**: **Cho trước** gói chưa được xác minh ở môi trường liền trước, **Khi** triển khai lên môi trường tiếp theo, **Thì** hệ thống từ chối.
4. **AC-016**: **Cho trước** lần triển khai bị gián đoạn, **Khi** người vận hành mở kết quả, **Thì** thấy trạng thái hiện tại và hành động an toàn tiếp theo.

### US-005 — Nhận kết quả kiểm thử nhanh hơn (Ưu tiên: P3)

Người phát triển nhận kết quả sớm hơn và không phải chờ những lần chạy không liên quan đến nội dung phát hành.

- **Lý do ưu tiên**: Cải thiện năng suất, không ảnh hưởng tính đúng đắn.
- **Liên quan yêu cầu**: FR-018, FR-019
- **Test độc lập**: So sánh thời gian trước và sau trên cùng một thay đổi; gửi thay đổi chỉ gồm tài liệu.

**Acceptance Criteria**:
1. **AC-017**: **Cho trước** một thay đổi có lỗi quy ước, **Khi** kiểm tra chạy, **Thì** lỗi được báo trước khi khởi động phần kiểm thử tốn thời gian.
2. **AC-018**: **Cho trước** thay đổi chỉ gồm tài liệu, **Khi** được merge, **Thì** không tạo gói phát hành mới.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Môi trường mới hoàn toàn trống được triển khai từ phiên bản nền. Không có thay đổi mới thì báo "không có gì để áp dụng" và giữ nguyên database.
- **Dữ liệu không hợp lệ**: Gói không tồn tại, bị sửa, sai đích hoặc sai phiên bản database thì bị từ chối trước khi áp dụng.
- **Không có quyền**: Người không có quyền triển khai không áp dụng và không phê duyệt được.
- **Lỗi hệ thống / Timeout**: Dừng, giữ dấu hiệu chờ đối soát và chặn lần áp dụng mới cho đến khi xử lý.
- **Xung đột / Thao tác lặp lại**: Mỗi môi trường chỉ có một lần áp dụng tại một thời điểm. Áp dụng lại cùng gói không tạo thay đổi thêm.
- **Trường hợp biên khác**: Database bị sửa ngoài quy trình, hoặc bản xem trước đã cũ so với hiện trạng, thì PHẢI đối soát hoặc xem trước lại.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

**Triển khai và trạng thái**

- **FR-001** `[P1]`: Hệ thống PHẢI triển khai được gói đã kiểm thử lên dev theo trình tự xem trước, áp dụng, xác minh, ghi mốc. *(Liên quan: US-001, AC-001, AC-002)*
- **FR-002** `[P1]`: Hệ thống PHẢI gắn mỗi môi trường với đích và thông tin đăng nhập riêng, dùng cùng tên cấu hình ở nơi khai báo và nơi sử dụng. *(Liên quan: US-001, AC-001, AC-003)*
- **FR-003** `[P1]`: Hệ thống KHÔNG ĐƯỢC kết nối khi môi trường chưa cấu hình, hoặc triển khai khi hai môi trường trùng đích. *(Liên quan: US-001, AC-003, AC-004)*
- **FR-004** `[P1]`: Hệ thống PHẢI khôi phục mốc phát hành dev từ lịch sử thật của database và mốc cũ. *(Liên quan: US-001, AC-005)*
- **FR-005** `[P1]`: Hệ thống PHẢI hiển thị môi trường, đích, phiên bản và danh sách thay đổi trước khi áp dụng. *(Liên quan: US-001, AC-001)*

**Kiểm tra trước merge**

- **FR-006** `[P1]`: Hệ thống PHẢI tự kiểm tra mọi đề xuất thay đổi database và hiển thị kết quả trên đề xuất. *(Liên quan: US-002, AC-006)*
- **FR-007** `[P1]`: Hệ thống PHẢI đối chiếu với mốc phát hành của mọi môi trường và chặn sửa, đổi tên, xóa hoặc đổi thứ tự thay đổi đã phát hành. *(Liên quan: US-002, AC-007)*
- **FR-008** `[P1]`: Hệ thống PHẢI chặn thao tác có thể mất dữ liệu nếu không kèm lý do chấp nhận ngay tại thay đổi đó. *(Liên quan: US-002, AC-008)*
- **FR-009** `[P1]`: Hệ thống PHẢI báo không đạt khi thiếu mốc của môi trường đã từng triển khai. *(Liên quan: US-002, AC-009)*

**Quy ước và cấu trúc**

- **FR-010** `[P1]`: Hệ thống PHẢI có một tài liệu chuẩn duy nhất về tên file, mã thay đổi, phiên bản, thư mục, tên đối tượng, tên môi trường và quy tắc script chạy lại; tài liệu và hướng dẫn khác chỉ trỏ về đó. *(Liên quan: US-003, AC-010, AC-011)*
- **FR-011** `[P1]`: Hệ thống PHẢI kiểm tra tự động các quy ước kiểm được bằng máy và nêu dạng đúng khi vi phạm. *(Liên quan: US-003, AC-011)*
- **FR-012** `[P1]`: Lệnh tạo khung PHẢI sinh thay đổi đúng chuẩn. *(Liên quan: US-003, AC-010)*
- **FR-013** `[P1]`: Hệ thống KHÔNG ĐƯỢC sửa hoặc đổi tên thay đổi đã phát hành để phù hợp chuẩn mới. *(Liên quan: US-003, AC-012)*

**Kiểm soát rủi ro**

- **FR-014** `[P2]`: Hệ thống PHẢI yêu cầu phê duyệt trên đúng bản xem trước trước khi áp dụng lên uat và prod. *(Liên quan: US-004, AC-013)*
- **FR-015** `[P2]`: Hệ thống PHẢI tạo và kiểm tra bản sao lưu trước khi áp dụng lên uat và prod, lưu tách khỏi nơi chứa dữ liệu database và có hướng dẫn khôi phục đã thử. *(Liên quan: US-004, AC-014)*
- **FR-016** `[P2]`: Hệ thống PHẢI chỉ cho phép cùng một gói đi theo thứ tự dev → uat → prod. *(Liên quan: US-004, AC-015)*
- **FR-017** `[P2]`: Hệ thống PHẢI nêu trạng thái và hành động tiếp theo khi triển khai lỗi. *(Liên quan: US-004, AC-016)*

**Tối ưu**

- **FR-018** `[P3]`: Hệ thống PHẢI chạy kiểm tra nhanh trước và giữ đủ kiểm thử tạo mới, nâng cấp, chạy lại và dữ liệu theo ngữ cảnh. *(Liên quan: US-005, AC-017)*
- **FR-019** `[P3]`: Hệ thống KHÔNG ĐƯỢC tạo gói phát hành mới khi nội dung phát hành không đổi. *(Liên quan: US-005, AC-018)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: Thay đổi đã phát hành ở bất kỳ môi trường nào là bất biến; muốn sửa thì thêm thay đổi mới.
- **BR-002**: Mọi môi trường dùng chung một chuỗi thay đổi; chỉ khác đích và thông tin đăng nhập.
- **BR-003**: Chỉ dùng ba tên môi trường `dev`, `uat`, `prod`. Dữ liệu mẫu cho phát triển và kiểm thử không được đi vào uat hoặc prod.
- **BR-004**: Kiểm thử xong không tự động triển khai; người vận hành chủ động kích hoạt.
- **BR-005**: Tên mô tả của file và mã thay đổi phải tương ứng một–một và chứa ngày, mã công việc, mô tả ngắn.
- **BR-006**: Script mới phải chạy lại an toàn; việc bỏ qua đối tượng đã tồn tại không được che giấu định nghĩa sai lệch.
- **BR-007**: Thay đổi phá vỡ tương thích phải tách bước: thêm mới, chuyển ứng dụng và dữ liệu, rồi mới bỏ phần cũ ở phiên bản sau.

**Luồng trạng thái**:

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Đã kiểm thử | Xem trước | Đã xem trước | Đúng đích, đúng gói |
| Đã xem trước | Áp dụng | Đang áp dụng | dev: không cần phê duyệt; uat/prod: đã phê duyệt, sao lưu đạt, đã xác minh ở môi trường trước |
| Đang áp dụng | Xác minh đạt | Đã phát hành | Lịch sử khớp gói |
| Đang áp dụng | Lỗi hoặc gián đoạn | Chờ đối soát | Chặn lần áp dụng mới |
| Chờ đối soát | Đối soát: chưa có gì chạy | Đã kiểm thử | Lịch sử không đổi |
| Chờ đối soát | Đối soát: đã chạy đủ | Đã phát hành | Xác minh đạt |
| Chờ đối soát | Chạy tiếp | Đang áp dụng | Cùng gói, đã phê duyệt |

---

## 9. Thực thể dữ liệu

- **Thay đổi database**: Đơn vị nhỏ nhất có mã duy nhất, thuộc một phiên bản và một nhóm nghiệp vụ.
- **Phiên bản**: Tập thay đổi có thứ tự; bất biến sau khi phát hành.
- **Gói phát hành**: Bản đóng gói bất biến của chuỗi thay đổi đã kiểm thử, dùng lại cho mọi môi trường.
- **Môi trường**: dev, uat hoặc prod; có đích riêng, thông tin đăng nhập riêng và mức kiểm soát riêng.
- **Mốc phát hành**: Gói gần nhất đã xác minh trên một môi trường, kèm dấu vết lịch sử tại thời điểm đó.
- **Bản sao lưu**: Thuộc một lần triển khai uat hoặc prod, có kết quả kiểm tra và thời điểm tạo.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Người phát triển gửi đề xuất và xem kết quả; người vận hành xem trước, áp dụng, đối soát và phê duyệt.
- **Ai bị chặn**: Người không có quyền triển khai; mã của đề xuất chưa merge không được tiếp cận bí mật hoặc database dùng chung.
- **Dữ liệu nhạy cảm**: Có — thông tin đăng nhập database và bản sao lưu chứa dữ liệu người dùng.
- **SEC-001**: Hệ thống PHẢI kiểm tra quyền của người yêu cầu trước khi áp dụng, đối soát hoặc phê duyệt.
- **SEC-002**: Hệ thống KHÔNG ĐƯỢC ghi thông tin đăng nhập vào mã nguồn, gói phát hành, nhật ký hoặc bằng chứng.
- **SEC-003**: Kiểm tra đề xuất chưa merge KHÔNG ĐƯỢC có quyền truy cập bí mật hoặc database dùng chung.
- **SEC-004**: Bản sao lưu PHẢI giới hạn quyền truy cập cho người vận hành.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có. Mỗi lần triển khai ghi người yêu cầu, người phê duyệt, hành động, thời điểm, môi trường, đích, gói, trạng thái lịch sử trước/sau, bản sao lưu liên quan và kết quả. Thao tác có thể mất dữ liệu ghi thêm lý do chấp nhận.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Kiểm tra quy ước trả kết quả trong tối đa 1 phút kể từ khi bắt đầu chạy.
- **NFR-002**: Kiểm thử đầy đủ với một mốc phát hành hoàn tất trong tối đa 5 phút khi có sẵn thành phần dùng lại; mức hiện tại khoảng 6,5–14 phút.
- **NFR-003**: Luồng kiểm thử và triển khai không làm gián đoạn dịch vụ khác trên máy chủ hiện tại (3,8 GiB RAM).

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Một thay đổi thử đi trọn luồng từ đề xuất đến "Đã phát hành" trên dev mà không cần sửa tay cấu hình hoặc trạng thái.
- **SC-002**: 100% lần thử chọn môi trường chưa cấu hình hoặc trùng đích bị từ chối, không thay đổi database nào.
- **SC-003**: 100% ca vi phạm mẫu (sai tên, sai vị trí, sửa lịch sử, mất dữ liệu không giải trình) bị chặn trước merge.
- **SC-004**: Rà soát tài liệu database không còn hai quy tắc trái ngược về cùng một nội dung.
- **SC-005**: Khôi phục thành công ít nhất một bản sao lưu vào database tạm trước lần triển khai uat hoặc prod đầu tiên.
- **SC-006**: Thời gian kiểm thử trung vị của 5 lần thành công liên tiếp không quá 5 phút.

---

## 14. Giả định & Ràng buộc

- **Giả định**:
  - `flex_core` là database dùng chung duy nhất đang được luồng này quản lý, theo danh mục database hiện hành và thực tế trên máy chủ.
  - Hiện chỉ dev có database thật; uat và prod ở trạng thái chưa cấu hình và bị từ chối cho đến khi có đích.
  - Vì chỉ có một người vận hành, người yêu cầu được tự phê duyệt; phê duyệt là bước dừng để kiểm tra lại và lưu vết.
  - Giữ quy định hiện có của repo database rằng script phải chạy lại an toàn; các hướng dẫn khác được sửa theo.
  - Theo quyết định ngày 2026-12-25 và 2026-12-26, kiểm tra đề xuất chỉ hiển thị kết quả, chưa được đặt là điều kiện bắt buộc để merge. Chưa có bằng chứng chạy thật cho SC-003 (đề xuất mẫu), SC-005 (khôi phục bản sao lưu; phải làm trước lần triển khai uat/prod đầu tiên) và SC-006 (thời gian kiểm thử).
- **Ràng buộc**:
  - Phiên bản nền `v1.0` đã chạy trên dev nên không được sửa.
  - Tên biến cấu hình, tên công việc và nơi khai báo liên quan nhiều repo, phải đổi đồng bộ.
  - Máy chủ hiện tại hạn chế RAM và còn khoảng 9,8 GB đĩa trống.

---

## 15. Ngoài phạm vi

- Chuyển dịch vụ xác thực hoặc service khác sang dùng `flex_core`.
- Đưa dữ liệu, script trong khu lưu trữ cũ vào chuỗi thay đổi hiện hành, hoặc xóa khu lưu trữ đó.
- Quản lý nhiều database trong cùng luồng; chỉ làm khi có database thứ hai thật sự.
- Tách kiểm thử sau merge khỏi máy điều phối (`TD-001` trong `BACKLOG.md`).
- Đổi nơi thực thi migration sang cụm Kubernetes.
- Dựng database uat và prod mới.
- Tự động hoàn tác thay đổi trên prod.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|--------|----------|----------|----------------------|
| Khôi phục sai mốc dev khiến kiểm tra bất biến dựa trên dữ liệu sai | Trung | Cao | Đối chiếu mốc cũ với lịch sử thật của database trước khi ghi |
| Đổi cấu hình không đồng bộ giữa các repo làm hỏng luồng | Cao | Trung | Xác định thứ tự phát hành và xem trước trên dev sau mỗi bước |
| Quy tắc chặn thao tác nguy hiểm báo nhầm | Trung | Thấp | Cho phép ghi lý do chấp nhận ngay tại thay đổi |
| Bản sao lưu làm đầy đĩa máy chủ | Trung | Cao | Giới hạn số bản giữ lại và kiểm tra dung lượng trước khi tạo |
| Kiểm tra đề xuất chưa merge chạy mã không tin cậy | Trung | Cao | Tách hoàn toàn khỏi bí mật, máy điều phối và database dùng chung |

---

## 17. Phụ thuộc

- Các repo `flex-database`, `flex-jenkins`, `flex-environment`, `flex-k8s` và `flex-database-state`.
- Quyền ghi vào nơi lưu trạng thái phát hành và nơi lưu bí mật của Flex.
- Người vận hành khởi động lại máy điều phối khi cấu hình đích thay đổi.
- Tính năng `000052-migrate-systemdb-postgres` còn bước vận hành trên cùng nhóm bảng; cần đối chiếu trước khi phát hành phiên bản tiếp theo.

---

## 18. Câu hỏi mở

- Không có

---

## Clarifications

<!-- Do /speckit-clarify quản lý (`### Session YYYY-MM-DD` -> `- Q: ... → A: ...`). Khi trả lời xong mục ở §18, thay marker bằng `[ĐÃ LÀM RÕ → Clarifications / Session YYYY-MM-DD]`. -->

---

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

Điều kiện chuyển sang plan do `speckit-cli.js setup-plan` kiểm: `checklists/requirements.md` không còn mục mở, §18 không còn `CẦN LÀM RÕ`, §20 đã đánh giá.

---

## 20. Đánh giá tác động tài liệu nghiệp vụ

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: §3, §7 và §8 chỉ thay đổi quy trình kỹ thuật phát hành database; không đổi luồng nghiệp vụ chứng khoán, vai trò người dùng cuối, thực thể hay nghĩa vụ tuân thủ trong `docs/business`. Tài liệu kỹ thuật được cập nhật trong phạm vi FR-010.
- **Tài liệu đã cập nhật**: Không áp dụng

