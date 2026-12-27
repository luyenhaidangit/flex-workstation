# Đặc tả tính năng: Tự động hóa CI/CD cho các ứng dụng Flex

**Branch**: `000057-automate-app-cicd`  
**Ngày tạo**: 2026-12-27  
**Chế độ Spec**: Full  
**Trạng thái**: Chờ vận hành  
**Ngày reconcile cuối**: Chưa reconcile  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Sau khi điền bí mật vào OpenBao, người vận hành vẫn phải lên server thao tác tay quá nhiều. Cần chuẩn hóa thành luồng CI/CD phổ biến trong các dự án thực tế, để từ lúc đưa code vào nhánh chính tới lúc ứng dụng chạy không còn bước tay trên server.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Chờ vận hành (chỉ còn task [OPS] hoặc task chờ [OPS]) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
Để đưa một ứng dụng Flex lên môi trường dev, người vận hành hiện phải tự nối các bước rời rạc: chép bí mật từ OpenBao vào cụm, bấm build, chờ số phiên bản, sửa số đó vào cấu hình triển khai, lên server chạy lệnh áp dụng, rồi tự kiểm tra. Hiện trạng ghi nhận ngày 2026-12-27:

- Dịch vụ đăng nhập (Auth) không khởi động được vì chưa ai chép bí mật vào cụm. Lỗi này lặp nhiều ngày mà không có cảnh báo.
- Phiên bản Auth đang khai báo được build từ tháng 8, thiếu chức năng đã có trong code từ tháng 11.
- Giao diện web được khai báo triển khai với một phiên bản chưa từng tồn tại, và chưa có quy trình build tự động nào.
- Quy trình build của Gateway và Auth dừng ở bước tạo gói phát hành; bước kiểm thử để trống.

Hệ quả là người dùng chưa thể đăng nhập, và mỗi lần phát hành đều phụ thuộc trí nhớ của một người.

**Tổng quan tính năng**:
Người phát triển đưa code vào nhánh chính là đủ để phiên bản mới được kiểm thử, đóng gói, triển khai lên dev và xác nhận hoạt động. Người vận hành chỉ nhập bí mật một lần ở OpenBao, hệ thống tự đưa vào cụm; khi đổi giá trị, người vận hành chủ động khởi động lại ứng dụng liên quan mà không vào server. Khi bản mới lỗi, hệ thống tự giữ hoặc quay về bản đang chạy tốt và báo cho người phụ trách. Đợt đầu áp dụng cho Gateway, Auth và giao diện web.

---

## 2. Mục tiêu

- **MT-001**: Không còn thao tác tay trên server trong một lần phát hành thông thường lên dev.
- **MT-002**: OpenBao là nơi duy nhất con người nhập hoặc đổi bí mật của ứng dụng.
- **MT-003**: Luôn biết môi trường đang chạy phiên bản nào, từ thay đổi code nào.
- **MT-004**: Bản phát hành lỗi không làm gián đoạn bản đang chạy tốt.
- **MT-005**: Đăng nhập được trên web dev bằng tài khoản quản trị đầu tiên, dựng hoàn toàn qua luồng mới.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Ba ứng dụng Gateway, Auth và giao diện web dùng chung một luồng phát hành.
- **MVP-002**: Tự kiểm thử, đóng gói và triển khai lên dev khi nhánh chính có thay đổi.
- **MVP-003**: Tự đưa bí mật từ OpenBao vào cụm cho ba ứng dụng, kể cả khi giá trị thay đổi; ứng dụng đang chạy nhận giá trị mới khi người vận hành khởi động lại.
- **MVP-004**: Tự xác nhận sau triển khai; lỗi thì quay về bản tốt gần nhất và báo.
- **MVP-005**: Tự chuẩn bị tài khoản database quyền giới hạn cho Auth.
- **MVP-006**: Kiểm tra đề xuất thay đổi (Pull Request) trước khi vào nhánh chính.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người phát triển và người vận hành hệ thống Flex (hiện là cùng một người).
- **Người dùng gián tiếp**: Người dùng web dev, cần hệ thống đăng nhập được và ổn định.
- **Bối cảnh sử dụng**: Khi đưa thay đổi vào nhánh chính, khi thêm hoặc đổi bí mật, khi bản phát hành lỗi, khi dựng lại server.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Nhập bí mật một nơi, chủ động áp dụng (Ưu tiên: P1)

Người vận hành điền hoặc đổi giá trị ở OpenBao, hệ thống tự đưa vào cụm. Lần cài đầu ứng dụng tự khởi động. Khi đổi giá trị, người vận hành chọn thời điểm khởi động lại ứng dụng cần dùng trên giao diện quản lý triển khai.

- **Lý do ưu tiên**: Đây là điểm đang chặn Auth khởi động và là việc tay gây phiền nhất.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-004, FR-005
- **Test độc lập**: Đổi một bí mật thử ở OpenBao; xác nhận ứng dụng không tự khởi động lại, rồi khởi động lại trên giao diện và xác nhận ứng dụng dùng giá trị mới, không vào server.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** bí mật của Auth đã có giá trị thật ở OpenBao và chưa có trong cụm, **Khi** chu kỳ đồng bộ diễn ra, **Thì** Auth nhận đủ bí mật và khởi động được mà không ai vào server.
2. **AC-002**: **Cho trước** Auth và Gateway đang chạy, **Khi** khóa ký token đổi ở OpenBao, **Thì** cụm có giá trị mới nhưng hai ứng dụng vẫn chạy với giá trị cũ; sau khi người vận hành khởi động lại cả hai, đăng nhập lại thành công.
3. **AC-003**: **Cho trước** một bí mật còn là chỗ giữ chỗ hoặc rỗng, **Khi** đồng bộ, **Thì** giá trị đang dùng được giữ nguyên và cảnh báo nêu tên khóa, không nêu giá trị.
4. **AC-004**: **Cho trước** OpenBao đang khóa hoặc không truy cập được, **Khi** đồng bộ, **Thì** ứng dụng đang chạy không bị ảnh hưởng và có cảnh báo.

### US-002 — Đưa code vào nhánh chính là lên dev (Ưu tiên: P1)

Người phát triển hợp nhất thay đổi vào nhánh chính. Phiên bản mới tự được kiểm thử, đóng gói, triển khai lên dev và xác nhận.

- **Lý do ưu tiên**: Giá trị cốt lõi của CI/CD, thay toàn bộ chuỗi bước tay hiện nay.
- **Liên quan yêu cầu**: FR-006, FR-007, FR-008, FR-009, FR-010, FR-011, FR-012, FR-016
- **Test độc lập**: Hợp nhất một thay đổi nhỏ nhìn thấy được của từng ứng dụng; xác nhận nó xuất hiện trên dev.

**Acceptance Criteria**:
1. **AC-005**: **Cho trước** nhánh chính của một trong ba ứng dụng có thay đổi, **Khi** kiểm thử đạt, **Thì** phiên bản mới chạy trên dev mà không cần thao tác thêm.
2. **AC-006**: **Cho trước** kiểm thử thất bại, **Khi** luồng chạy, **Thì** không có gói phát hành nào được tạo và dev giữ nguyên.
3. **AC-007**: **Cho trước** một bản đã triển khai, **Khi** người phụ trách tra cứu, **Thì** thấy phiên bản, thay đổi code tương ứng, thời điểm và kết quả.
4. **AC-008**: **Cho trước** thay đổi chỉ thuộc tài liệu, **Khi** vào nhánh chính, **Thì** không tạo phiên bản mới.
5. **AC-009**: **Cho trước** Auth được triển khai lần đầu với database chưa có người dùng, **Khi** triển khai xong, **Thì** tài khoản quản trị đầu tiên tồn tại và đăng nhập được trên web dev.

### US-003 — Bản lỗi không làm hỏng môi trường (Ưu tiên: P1)

Khi bản mới không hoạt động, dev vẫn phục vụ bằng bản cũ và người phụ trách biết lỗi ở đâu.

- **Lý do ưu tiên**: Tự động triển khai mà không tự bảo vệ sẽ nhân nhanh sự cố.
- **Liên quan yêu cầu**: FR-010, FR-013, FR-014, FR-015
- **Test độc lập**: Phát hành một bản cố ý không khởi động được; xác nhận web vẫn dùng được và có thông báo.

**Acceptance Criteria**:
1. **AC-010**: **Cho trước** bản cũ đang chạy tốt, **Khi** bản mới không đạt xác nhận trong thời hạn, **Thì** hệ thống quay về bản cũ, người dùng vẫn truy cập được và lần phát hành được ghi là thất bại.
2. **AC-011**: **Cho trước** chưa từng có bản tốt nào, **Khi** bản đầu tiên thất bại, **Thì** hệ thống báo lỗi rõ và không báo thành công.
3. **AC-012**: **Cho trước** một lần phát hành thất bại, **Khi** kết thúc, **Thì** người phụ trách nhận thông báo gồm ứng dụng, phiên bản, bước lỗi và nơi xem chi tiết.

### US-004 — Phát hiện lỗi trước khi vào nhánh chính (Ưu tiên: P2)

Người phát triển mở đề xuất thay đổi và biết ngay nó có đạt kiểm thử, đóng gói được không.

- **Lý do ưu tiên**: Nhánh chính tự lên dev nên cần chặn lỗi sớm hơn.
- **Liên quan yêu cầu**: FR-017, FR-018
- **Test độc lập**: Mở một đề xuất có kiểm thử hỏng; xác nhận hiện trạng thái không đạt và dev không đổi.

**Acceptance Criteria**:
1. **AC-013**: **Cho trước** một đề xuất thay đổi, **Khi** được mở hoặc cập nhật, **Thì** kết quả kiểm tra hiện ngay trên đề xuất và không có gì được phát hành.
2. **AC-014**: **Cho trước** đề xuất chứa code chưa được duyệt, **Khi** kiểm tra chạy, **Thì** code đó không tiếp cận được bí mật nào.

### US-005 — Quay lại phiên bản cũ có chủ đích (Ưu tiên: P2)

Người vận hành phát hiện lỗi nghiệp vụ sau khi bản mới đã được xác nhận và chọn quay lại một bản trước.

- **Lý do ưu tiên**: Xác nhận tự động không bắt được mọi lỗi nghiệp vụ.
- **Liên quan yêu cầu**: FR-009, FR-019
- **Test độc lập**: Chọn bản liền trước; xác nhận dev chạy đúng bản đó và không cần đóng gói lại.

**Acceptance Criteria**:
1. **AC-015**: **Cho trước** các bản đã phát hành, **Khi** người vận hành chọn một bản cũ, **Thì** dev chạy đúng gói cũ đó, không tạo gói mới, và lịch sử ghi lại người chọn.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Thiếu bí mật bắt buộc thì không triển khai ứng dụng đó; báo tên khóa thiếu.
- **Dữ liệu không hợp lệ**: Bí mật rỗng, còn chỗ giữ chỗ hoặc khóa ký dưới 32 ký tự bị từ chối; giá trị đang dùng giữ nguyên.
- **Không có quyền**: Thiếu quyền ở bất kỳ bước nào thì dừng, báo bước lỗi, không thử cách khác.
- **Lỗi hệ thống / Timeout**: Mỗi bước có thời hạn; quá hạn tính là thất bại và xử lý theo US-003.
- **Xung đột / Thao tác lặp lại**: Nhiều thay đổi liên tiếp của cùng ứng dụng thì bản mới nhất thắng; bản cũ hơn không được ghi đè bản mới. Chạy lại cùng một thay đổi không gây trùng dữ liệu.
- **Trường hợp biên khác**: Ứng dụng cần cấu trúc database mới hơn dev đang có thì bản mới không đạt xác nhận và bản cũ được giữ. Sửa tay trên cụm bị phát hiện là lệch so với khai báo.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

**Bí mật**

- **FR-001** `[P1]`: Hệ thống PHẢI tự đưa bí mật đã khai báo từ OpenBao tới từng ứng dụng trong phạm vi, không cần thao tác trên server. *(Liên quan: US-001, AC-001)*
- **FR-002** `[P1]`: Khi bí mật thay đổi, hệ thống PHẢI tự cập nhật giá trị trong cụm và hiển thị trạng thái đồng bộ, nhưng KHÔNG ĐƯỢC tự khởi động lại ứng dụng; người vận hành PHẢI khởi động lại được từng ứng dụng mà không vào server. *(Liên quan: US-001, AC-002)*
- **FR-003** `[P1]`: Giá trị dùng chung (khóa ký token) PHẢI có một nguồn duy nhất cho mọi ứng dụng dùng nó. *(Liên quan: US-001, AC-002)*
- **FR-004** `[P1]`: Hệ thống KHÔNG ĐƯỢC thay giá trị đang dùng bằng giá trị rỗng, chỗ giữ chỗ hoặc không hợp lệ, và PHẢI cảnh báo tên khóa. *(Liên quan: US-001, AC-003)*
- **FR-005** `[P1]`: Khi OpenBao không sẵn sàng, ứng dụng đang chạy PHẢI tiếp tục hoạt động và hệ thống PHẢI cảnh báo. *(Liên quan: US-001, AC-004)*

**Phát hành lên dev**

- **FR-006** `[P1]`: Thay đổi ảnh hưởng tới ứng dụng ở nhánh chính PHẢI tự kích hoạt luồng phát hành; thay đổi chỉ thuộc tài liệu KHÔNG ĐƯỢC tạo phiên bản. *(Liên quan: US-002, AC-005, AC-008)*
- **FR-007** `[P1]`: Hệ thống PHẢI chạy kiểm thử hiện có trước khi đóng gói và KHÔNG ĐƯỢC phát hành khi kiểm thử thất bại. *(Liên quan: US-002, AC-006)*
- **FR-008** `[P1]`: Mỗi bản phát hành PHẢI có định danh duy nhất, không bị ghi đè và truy được về thay đổi code. *(Liên quan: US-002, AC-007)*
- **FR-009** `[P1]`: Một gói đã phát hành PHẢI dùng lại được nguyên vẹn cho lần triển khai khác, không đóng gói lại. *(Liên quan: US-002, US-005, AC-007, AC-015)*
- **FR-010** `[P1]`: Phiên bản mong muốn của môi trường PHẢI được khai báo ở một nơi có lịch sử thay đổi; khi thực tế khác khai báo, hệ thống PHẢI hiển thị là lệch. *(Liên quan: US-002, US-003, AC-007, AC-010)*
- **FR-011** `[P1]`: Bản đạt kiểm thử PHẢI tự được triển khai lên dev, không cần sửa số phiên bản bằng tay. *(Liên quan: US-002, AC-005)*
- **FR-012** `[P1]`: Hệ thống PHẢI tự chuẩn bị tài khoản database của Auth và giữ mật khẩu khớp OpenBao. *(Liên quan: US-002, AC-009)*

**Xác nhận và phục hồi**

- **FR-013** `[P1]`: Sau triển khai, hệ thống PHẢI xác nhận ứng dụng khỏe và đường đăng nhập từ web tới Auth phản hồi đúng, rồi mới báo thành công. *(Liên quan: US-003, AC-010, AC-011)*
- **FR-014** `[P1]`: Khi không đạt xác nhận, hệ thống PHẢI tự quay về bản tốt gần nhất nếu có, và khai báo phiên bản PHẢI khớp với bản đang chạy sau đó. *(Liên quan: US-003, AC-010)*
- **FR-015** `[P1]`: Hệ thống PHẢI thông báo người phụ trách khi phát hành hoặc đồng bộ bí mật thất bại. *(Liên quan: US-003, AC-012)*
- **FR-016** `[P1]`: Mỗi ứng dụng chỉ có một lần triển khai tại một thời điểm; bản cũ hơn KHÔNG ĐƯỢC ghi đè bản mới hơn, trừ khi quay lại có chủ đích. *(Liên quan: US-002, AC-005)*

**Kiểm tra trước và quay lại**

- **FR-017** `[P2]`: Đề xuất thay đổi PHẢI được kiểm thử và thử đóng gói, kết quả hiện trên chính đề xuất. *(Liên quan: US-004, AC-013)*
- **FR-018** `[P2]`: Kiểm tra đề xuất KHÔNG ĐƯỢC phát hành, triển khai hoặc tiếp cận bí mật. *(Liên quan: US-004, AC-013, AC-014)*
- **FR-019** `[P2]`: Người vận hành PHẢI chọn được một bản đã phát hành để triển khai lại mà không vào server. *(Liên quan: US-005, AC-015)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: Chỉ `dev` được triển khai tự động. Môi trường cao hơn, khi có, phải do người vận hành chủ động duyệt và dùng đúng gói đã đạt ở `dev`.
- **BR-002**: Thay đổi cấu trúc database vẫn đi qua quy trình database hiện có và phải lên trước ứng dụng cần nó. Luồng ứng dụng không tự đổi cấu trúc database.
- **BR-003**: Cấu trúc database mới phải tương thích với bản ứng dụng liền trước, để việc quay về không gây lỗi.
- **BR-004**: Mật khẩu quản trị đầu tiên chỉ có tác dụng khi chưa có quản trị viên; đổi ở OpenBao sau đó không đổi mật khẩu tài khoản đã có.
- **BR-005**: Đổi khóa ký token làm mọi phiên đăng nhập hiện có hết hiệu lực.
- **BR-006**: Sửa tay trên cụm chỉ dành cho sự cố khẩn cấp và phải được đưa lại vào khai báo.
- **BR-007**: Đổi khóa ký token thì phải khởi động lại cả Auth và Gateway trong cùng một lần thao tác.
- **BR-008**: Đổi mật khẩu database của Auth thì phải khởi động lại Auth ngay sau khi đồng bộ, vì mật khẩu trong database cũng đổi theo và kết nối mới bằng mật khẩu cũ sẽ lỗi.

**Luồng trạng thái** (một lần phát hành):

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Mới | Kiểm thử | Đã đóng gói | Kiểm thử đạt |
| Mới | Kiểm thử | Thất bại | Kiểm thử không đạt |
| Đã đóng gói | Triển khai | Đang xác nhận | Là bản mới nhất, đủ bí mật |
| Đã đóng gói | Triển khai | Bỏ qua | Đã có bản mới hơn |
| Đã đóng gói | Triển khai | Thất bại | Thiếu bí mật bắt buộc |
| Đang xác nhận | Xác nhận | Thành công | Đạt trong thời hạn |
| Đang xác nhận | Quay về | Đã quay về bản cũ | Không đạt, có bản tốt trước đó |
| Đang xác nhận | Dừng | Thất bại | Không đạt, chưa có bản tốt nào |

---

## 9. Thực thể dữ liệu

- **Ứng dụng**: Thành phần được phát hành độc lập (Gateway, Auth, giao diện web); có một danh sách bí mật cần dùng.
- **Bản phát hành**: Gói bất biến của một ứng dụng, gắn với đúng một thay đổi code.
- **Môi trường**: Nơi chạy ứng dụng; mỗi môi trường khai báo một phiên bản mong muốn cho từng ứng dụng.
- **Lần triển khai**: Việc đưa một bản phát hành lên môi trường, gồm người hoặc sự kiện kích hoạt, thời điểm, kết quả.
- **Bí mật**: Giá trị nhạy cảm có nguồn ở OpenBao; một bí mật có thể phục vụ nhiều ứng dụng.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Người phát triển đưa thay đổi vào nhánh chính và xem kết quả. Người vận hành nhập bí mật, chọn quay lại phiên bản.
- **Ai bị chặn**: Code trong đề xuất chưa duyệt không được dùng bí mật hoặc triển khai. Mỗi ứng dụng chỉ nhận bí mật của mình.
- **Dữ liệu nhạy cảm**: Có — mật khẩu database, khóa ký token, mật khẩu quản trị đầu tiên, thông tin truy cập kho gói và cụm.
- **SEC-001**: Hệ thống PHẢI kiểm tra quyền và phạm vi dữ liệu trước khi thực hiện thao tác.
- **SEC-002**: Giá trị bí mật KHÔNG ĐƯỢC xuất hiện trong kho mã nguồn, nhật ký, thông báo hoặc gói phát hành.
- **SEC-003**: Thành phần tự động PHẢI có quyền tối thiểu: phần đọc bí mật chỉ đọc đúng danh sách khai báo, phần triển khai chỉ tác động ứng dụng trong phạm vi.
- **SEC-004**: Auth KHÔNG ĐƯỢC dùng tài khoản có quyền thay đổi cấu trúc database; tài khoản của Auth chỉ đọc và ghi dữ liệu cần thiết.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có. Mỗi lần triển khai và quay lại ghi: ai hoặc sự kiện nào kích hoạt, ứng dụng, phiên bản trước và sau, thay đổi code, thời điểm, kết quả. Mỗi lần đồng bộ bí mật ghi tên khóa thay đổi và thời điểm, không ghi giá trị.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Từ lúc thay đổi vào nhánh chính tới lúc chạy trên dev không quá 15 phút với Gateway và Auth, 20 phút với giao diện web.
- **NFR-002**: Bí mật đổi ở OpenBao có mặt trong cụm trong 5 phút; sau khi người vận hành khởi động lại, ứng dụng dùng giá trị mới trong 5 phút và không bị gián đoạn.
- **NFR-003**: Bản lỗi được phát hiện và quay về bản cũ trong 5 phút kể từ khi bắt đầu triển khai.
- **NFR-004**: Luồng phát hành KHÔNG ĐƯỢC làm các dịch vụ đang chạy trên server dev ngừng hoạt động vì thiếu bộ nhớ (server có khoảng 4 GB, hiện còn trống khoảng 1,3 GB).

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Số thao tác tay trên server cho một lần phát hành thông thường lên dev giảm từ nhiều bước xuống 0, kiểm chứng qua ít nhất một lần phát hành của mỗi ứng dụng.
- **SC-002**: Sau khi bí mật có giá trị thật, quản trị viên đăng nhập được trên web dev mà không ai chạy lệnh trên server.
- **SC-003**: Thử phát hành một bản lỗi: người dùng vẫn truy cập được web trong suốt quá trình và người phụ trách nhận thông báo.
- **SC-004**: Với bất kỳ bản nào đang chạy trên dev, người phụ trách tìm được thay đổi code tương ứng trong dưới 1 phút.
- **SC-005**: Đổi khóa ký token chỉ bằng một lần nhập ở OpenBao và một lần khởi động lại hai ứng dụng trên giao diện, không chạy lệnh trên server; sau đó đăng nhập lại thành công.

---

## 14. Giả định & Ràng buộc

- **Giả định**:
  - Yêu cầu tự động hóa bao gồm việc cho phép triển khai và đồng bộ tự động lên `dev`. Quy định hiện hành của `flex-jenkins` chỉ cho phép ngoại lệ này với database, và `flex-k8s` yêu cầu hỏi trước khi bật đồng bộ tự động; phê duyệt spec này là đồng ý mở rộng cho ba ứng dụng ở `dev`.
  - Auth dùng database `flex_core` với tài khoản riêng quyền giới hạn (SEC-004), thay cho tài khoản quản lý cấu trúc database.
  - Thông báo lỗi dùng kênh sẵn có, mặc định là email; kênh cụ thể chọn ở plan.
  - Email cảnh báo từ cụm có công tắc bật/tắt, mặc định tắt cho tới khi có tài khoản gửi. Khi tắt, cảnh báo hiện trên giao diện Argo CD; email của GitHub khi triển khai lỗi vẫn có.
  - Giá trị thật đã được người vận hành điền ở OpenBao.
- **Ràng buộc**:
  - Tận dụng công cụ đang chạy (GitHub, Jenkins, OpenBao, Argo CD, k3s); thêm thành phần mới phải có lý do và nằm trong giới hạn bộ nhớ ở NFR-004.
  - Quy trình database (`000055`, `000056`) giữ nguyên.
  - Không mở thêm cổng ra Internet.

---

## 15. Ngoài phạm vi

- Dựng môi trường `uat` và `prod`; v1 chỉ bảo đảm gói phát hành dùng lại được.
- Các dịch vụ khác (agent, exchange, AI gateway) và hạ tầng dùng chung (nginx ngoài cụm, Jenkins, OpenBao).
- Triển khai từng phần người dùng (canary, blue/green).
- Tự mở khóa OpenBao sau khi server khởi động lại.
- Viết bù kiểm thử cho phần code chưa có; v1 chạy các kiểm thử hiện có.
- Triển khai RabbitMQ; đăng nhập không phụ thuộc thành phần này.
- Tách máy build riêng (`TD-001` trong `BACKLOG.md`), trừ khi cần để đạt NFR-004.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|--------|----------|----------|----------------------|
| Build giao diện web làm server hết bộ nhớ | Cao | Cao | NFR-004; plan phải chọn nơi build không dùng chung bộ nhớ với dịch vụ đang chạy, hoặc chứng minh đủ |
| Kiểm thử hiện có mỏng, lỗi vẫn lên dev | Cao | Trung | Xác nhận sau triển khai (FR-013), quay lại nhanh (FR-019) |
| Quay về bản cũ không khớp cấu trúc database mới | Thấp | Cao | BR-002, BR-003 |
| Khóa ký đổi lệch thời điểm giữa Auth và Gateway | Thấp | Trung | Một nguồn (FR-003), khởi động lại cùng lúc (BR-007) |
| Đổi bí mật nhưng quên khởi động lại, ứng dụng chỉ đổi ở lần khởi động sau | Trung | Trung | Bảng "đổi khóa nào, khởi động lại ứng dụng nào" trong tài liệu vận hành (BR-007, BR-008) |
| Bật đồng bộ tự động ghi đè thay đổi tay trên cụm | Trung | Trung | Rà soát lệch và đưa vào khai báo trước khi bật |
| Tự động hóa có quyền rộng bị lạm dụng | Thấp | Cao | SEC-003, FR-018 |

---

## 17. Phụ thuộc

- OpenBao đã mở khóa và có giá trị thật cho Auth, Gateway, PostgreSQL.
- `000046-core-services-bootstrap` (đang mở): cấu hình ba ứng dụng; phần hướng dẫn triển khai tay sẽ được thay bằng luồng này.
- `000048-k8s-secret-sync-jenkins` (đang mở): đồng bộ bí mật PostgreSQL chạy tay; plan phải quyết định mở rộng hay thay thế, không để hai cơ chế cùng ghi một bí mật.
- Database `flex_core` đã có cấu trúc và vai trò `Admin` ở `dev`.

---

## 18. Câu hỏi mở

- Không có.

---

## Clarifications

<!-- Do /speckit-clarify quản lý (`### Session YYYY-MM-DD` -> `- Q: ... → A: ...`). Khi trả lời xong mục ở §18, thay marker bằng `[ĐÃ LÀM RÕ → Clarifications / Session YYYY-MM-DD]`. -->

### Session 2026-12-27

- Q: Chưa có tài khoản Gmail thì email cảnh báo xử lý thế nào? → A: Có cấu hình bật/tắt, mặc định tắt.

- Q: Khi bí mật đổi ở OpenBao, ứng dụng tự khởi động lại hay người vận hành chủ động? → A: Tự đồng bộ vào cụm, người vận hành chủ động khởi động lại trên giao diện; không cài thành phần tự khởi động lại.

---

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

Điều kiện chuyển sang plan do `speckit-cli.js setup-plan` kiểm: `checklists/requirements.md` không còn mục mở, §18 không còn `CẦN LÀM RÕ`, §20 đã đánh giá.

---

## 20. Đánh giá tác động tài liệu nghiệp vụ

<!-- Gate bắt buộc trước /speckit-plan: /speckit-specify và /speckit-clarify đánh giá (CẦN CẬP NHẬT / KHÔNG CẦN CẬP NHẬT); /speckit-docbiz viết tài liệu sau khi code xong (CÓ CẬP NHẬT). -->

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: §3, §7 và §8 chỉ đổi cách kiểm thử, phát hành và cấp bí mật cho ứng dụng. Luồng đăng nhập, vai trò và quy tắc người dùng mô tả ở `docs/business/16-user-login-and-roles.md` không đổi. Tài liệu vận hành trong các repo liên quan được cập nhật ở bước implement.
- **Tài liệu đã cập nhật**: Không áp dụng
