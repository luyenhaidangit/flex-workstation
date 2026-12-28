# Đặc tả tính năng: Đưa dịch vụ quản lý AI Agent lên môi trường dev

**Branch**: `000059-deploy-agent-service`  
**Ngày tạo**: 2026-12-28  
**Chế độ Spec**: Full  
**Trạng thái**: Hoàn thành  
**Ngày reconcile cuối**: 2026-12-28 — không đổi; kiểm thử: pass  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Đưa dịch vụ quản lý AI Agent lên môi trường dev để chức năng tạo, xem, sửa, xóa Agent dùng được trên web. Bước này chỉ lập đặc tả, chưa thay đổi server.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Chờ vận hành (chỉ còn task [OPS] hoặc task chờ [OPS]) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
Chức năng quản lý Agent (`000058-agent-management`) đã viết xong nhưng chưa ai dùng được trên dev. Hiện trạng ghi nhận ngày 2026-12-28:

- Nơi lưu dữ liệu Agent đã có trên dev và đang trống.
- Dịch vụ Agent chưa từng được đóng gói hay triển khai, và chưa nằm trong luồng phát hành tự động mà Gateway, Auth và giao diện web đang dùng (`000057-automate-app-cicd`).
- Gateway đã nhận yêu cầu về Agent nhưng chuyển tới một địa chỉ chỉ có trên máy phát triển.
- Giao diện quản lý Agent mới vẫn được giữ lại, vì đưa lên trước dịch vụ thì người dùng chỉ gặp lỗi.
- Kho mã nguồn của dịch vụ Agent chứa một số giá trị trông như bí mật thật. Kho này là riêng tư, nhưng gói phát hành của các ứng dụng Flex đang ở nơi ai cũng tải được. Đóng gói nguyên trạng có thể làm lộ các giá trị đó.
- Chức năng xem danh sách kênh Instagram đã kết nối của Agent chưa yêu cầu đăng nhập.

**Tổng quan tính năng**:
Dịch vụ Agent được phát hành lên dev theo cùng luồng với các ứng dụng khác, dùng bí mật từ OpenBao và tài khoản dữ liệu có quyền giới hạn. Sau khi dịch vụ hoạt động, giao diện mới mới được đưa lên. Kết quả là người quản lý đăng nhập web dev và quản lý được Agent từ đầu đến cuối.

---

## 2. Mục tiêu

- **MT-001**: Người quản lý tạo, xem, sửa, phát hành, ngừng, kích hoạt lại và xóa được Agent trên web dev.
- **MT-002**: Các lần phát hành sau của dịch vụ Agent không cần thao tác tay trên server.
- **MT-003**: Không có bí mật thật nào nằm trong gói phát hành của dịch vụ Agent.
- **MT-004**: Đăng nhập và các chức năng đang chạy trên dev không bị ảnh hưởng.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Đưa dịch vụ Agent vào luồng phát hành tự động hiện có, gồm kiểm tra đề xuất thay đổi, xác nhận sau triển khai và quay về bản cũ.
- **MVP-002**: Nối web dev, Gateway và dịch vụ Agent để toàn bộ chức năng ở MT-001 hoạt động.
- **MVP-003**: Cấp bí mật từ OpenBao và tài khoản dữ liệu quyền giới hạn cho dịch vụ Agent.
- **MVP-004**: Loại giá trị nhạy cảm khỏi gói phát hành và thay các giá trị đã từng nằm trong kho mã nguồn.
- **MVP-005**: Đóng chỗ truy cập dữ liệu Agent không cần đăng nhập.
- **MVP-006**: Đưa giao diện quản lý Agent mới lên dev sau khi dịch vụ đã được xác nhận.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người quản lý Agent dùng web dev.
- **Người dùng khác**: Người phát triển và người vận hành Flex (hiện là cùng một người).
- **Bối cảnh sử dụng**: Dùng thử quản lý Agent trên dev; phát hành bản mới của dịch vụ Agent; xử lý khi bản mới lỗi.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Người dùng nghiệp vụ và kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Quản lý Agent trên web dev (Ưu tiên: P1)

Người quản lý đăng nhập web dev, mở danh mục Agent và làm trọn các thao tác quản lý.

- **Lý do ưu tiên**: Đây là giá trị người dùng nhận được; các phần khác phục vụ kịch bản này.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-004
- **Test độc lập**: Trên web dev, tạo một Agent có ảnh, mở lại, sửa, phát hành, ngừng, kích hoạt lại; tạo Agent thứ hai rồi xóa.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** người quản lý đã đăng nhập web dev, **Khi** tạo Agent rồi mở lại, **Thì** thông tin và ảnh hiển thị đúng như đã nhập.
2. **AC-002**: **Cho trước** Agent vừa tạo, **Khi** người quản lý sửa, phát hành, ngừng và kích hoạt lại, **Thì** mỗi thao tác thành công và trạng thái hiển thị đúng.
3. **AC-003**: **Cho trước** ảnh hợp lệ có dung lượng sát 2 MB, **Khi** lưu Agent, **Thì** ảnh được lưu và hiển thị.
4. **AC-004**: **Cho trước** các chức năng kết nối kênh chưa mở trên dev, **Khi** người quản lý bấm kết nối kênh, **Thì** thấy thông báo chưa kết nối được, và các thao tác quản lý Agent khác vẫn dùng bình thường.

### US-002 — Không lộ bí mật và dữ liệu (Ưu tiên: P1)

Người vận hành đưa dịch vụ Agent lên dev mà không để lộ bí mật hay dữ liệu Agent ra ngoài.

- **Lý do ưu tiên**: Bí mật đã lộ công khai thì không thu hồi được, nên phải xong trước lần phát hành đầu tiên.
- **Liên quan yêu cầu**: FR-005, FR-006, FR-007, FR-008
- **Test độc lập**: Kiểm tra nội dung gói phát hành thử trước khi công bố; gọi từng chức năng của Agent khi chưa đăng nhập.

**Acceptance Criteria**:
1. **AC-005**: **Cho trước** gói phát hành của dịch vụ Agent, **Khi** kiểm tra toàn bộ nội dung, **Thì** không có bí mật thật nào.
2. **AC-006**: **Cho trước** gói còn chứa giá trị nhạy cảm, **Khi** luồng phát hành chạy, **Thì** việc phát hành dừng trước khi gói được công bố và nêu tên mục vi phạm, không nêu giá trị.
3. **AC-007**: **Cho trước** người chưa đăng nhập, **Khi** truy cập dữ liệu hoặc thao tác của Agent, kể cả danh sách kênh đã kết nối, **Thì** bị từ chối.
4. **AC-008**: **Cho trước** thiếu một bí mật bắt buộc hoặc bí mật còn là chỗ giữ chỗ, **Khi** triển khai, **Thì** dịch vụ Agent không phục vụ với giá trị sai và người vận hành biết tên mục thiếu.

### US-003 — Phát hành dịch vụ Agent tự động và an toàn (Ưu tiên: P1)

Người phát triển đưa thay đổi vào nhánh chính. Bản mới được kiểm thử, triển khai và xác nhận; nếu lỗi thì dev trở về bản cũ.

- **Lý do ưu tiên**: Thiếu bước này, mỗi lần sửa Agent lại phải thao tác tay trên server.
- **Liên quan yêu cầu**: FR-009, FR-010, FR-011, FR-012, FR-013
- **Test độc lập**: Phát hành một thay đổi nhỏ, rồi một bản cố ý không khởi động được; đối chiếu bản đang chạy sau mỗi lần.

**Acceptance Criteria**:
1. **AC-009**: **Cho trước** thay đổi ở nhánh chính đạt kiểm thử, **Khi** luồng phát hành chạy, **Thì** bản mới chạy trên dev và tra được thay đổi mã nguồn tương ứng.
2. **AC-010**: **Cho trước** một bản đang chạy tốt, **Khi** bản mới không đạt xác nhận, **Thì** dev trở về bản cũ và người phụ trách nhận thông báo.
3. **AC-011**: **Cho trước** chưa có bản nào từng chạy tốt, **Khi** bản đầu tiên không đạt xác nhận, **Thì** kết quả là thất bại, đăng nhập và các chức năng khác vẫn hoạt động, và giao diện mới chưa được đưa lên.
4. **AC-012**: **Cho trước** một đề xuất thay đổi chưa duyệt, **Khi** kiểm tra chạy, **Thì** kết quả hiện trên đề xuất, không phát hành gì và không dùng bí mật.
5. **AC-013**: **Cho trước** các bản đã phát hành, **Khi** người vận hành chọn một bản cũ, **Thì** dev chạy đúng bản đó mà không đóng gói lại.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Danh mục Agent trên dev bắt đầu trống; giao diện hiển thị trạng thái trống, không báo lỗi.
- **Dữ liệu không hợp lệ**: Bí mật rỗng, còn chỗ giữ chỗ hoặc sai độ dài bị từ chối; giá trị đang dùng giữ nguyên.
- **Không có quyền**: Người chưa đăng nhập hoặc phiên hết hạn bị từ chối và được đưa về đăng nhập.
- **Lỗi hệ thống / Timeout**: Dịch vụ Agent dừng thì chỉ phần Agent báo lỗi; đăng nhập và phần khác vẫn hoạt động. Mất kết nối dữ liệu tạm thời thì dịch vụ tự hoạt động lại khi kết nối trở lại.
- **Xung đột / Thao tác lặp lại**: Nhiều thay đổi liên tiếp thì bản mới nhất thắng. Chạy lại cùng một lần phát hành hoặc cấp quyền dữ liệu không gây lỗi hay trùng.
- **Trường hợp biên khác**: Khóa ký phiên đăng nhập ở dịch vụ Agent lệch với Auth thì mọi yêu cầu bị từ chối; bước xác nhận sau triển khai phải phát hiện được.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

**Dùng được trên web dev**

- **FR-001** `[P1]`: Người quản lý đã đăng nhập PHẢI thực hiện được trên web dev mọi thao tác nêu ở MT-001. *(Liên quan: US-001, AC-001, AC-002)*
- **FR-002** `[P1]`: Web dev PHẢI nhận được ảnh đại diện tới giới hạn 2 MB đã duyệt ở `000058`. *(Liên quan: US-001, AC-003)*
- **FR-003** `[P1]`: Khi chức năng kết nối kênh hoặc trò chuyện chưa sẵn sàng, dịch vụ PHẢI vẫn khởi động và quản lý Agent vẫn dùng được; hệ thống KHÔNG ĐƯỢC báo kết nối thành công. *(Liên quan: US-001, AC-004)*
- **FR-004** `[P1]`: Giao diện quản lý Agent mới KHÔNG ĐƯỢC lên dev trước khi dịch vụ Agent đã được xác nhận hoạt động qua web dev. *(Liên quan: US-001, US-003, AC-001, AC-011)*

**Bí mật và truy cập**

- **FR-005** `[P1]`: Dịch vụ Agent PHẢI nhận mọi bí mật từ OpenBao; khóa ký phiên đăng nhập PHẢI dùng chung nguồn với Auth và Gateway. *(Liên quan: US-002, AC-008)*
- **FR-006** `[P1]`: Luồng phát hành PHẢI kiểm tra và chặn gói chứa giá trị nhạy cảm trước khi công bố. *(Liên quan: US-002, AC-005, AC-006)*
- **FR-007** `[P1]`: Giá trị nhạy cảm từng nằm trong kho mã nguồn KHÔNG ĐƯỢC dùng trên dev; giá trị thật PHẢI được thay mới ở nơi cấp. *(Liên quan: US-002, AC-005, AC-008)*
- **FR-008** `[P1]`: Mọi chức năng đọc hoặc thay đổi dữ liệu Agent, gồm danh sách kênh đã kết nối, PHẢI yêu cầu đăng nhập. *(Liên quan: US-002, AC-007)*

**Phát hành**

- **FR-009** `[P1]`: Dịch vụ Agent PHẢI dùng chung luồng phát hành của `000057`: kiểm thử trước khi đóng gói, định danh bản duy nhất, tự triển khai và không để bản cũ ghi đè bản mới. *(Liên quan: US-003, AC-009)*
- **FR-010** `[P1]`: Sau triển khai, hệ thống PHẢI xác nhận qua web dev rằng đúng bản đang chạy, dịch vụ đọc được dữ liệu và chấp nhận phiên đăng nhập hợp lệ, rồi mới báo thành công. *(Liên quan: US-003, AC-009, AC-011)*
- **FR-011** `[P1]`: Khi không đạt xác nhận, hệ thống PHẢI quay về bản tốt gần nhất nếu có và báo người phụ trách. *(Liên quan: US-003, AC-010, AC-011)*
- **FR-012** `[P2]`: Đề xuất thay đổi PHẢI được kiểm thử và thử đóng gói mà không phát hành và không tiếp cận bí mật. *(Liên quan: US-003, AC-012)*
- **FR-013** `[P2]`: Người vận hành PHẢI chọn được một bản cũ để chạy lại mà không vào server. *(Liên quan: US-003, AC-013)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: Thứ tự đưa lên dev là: nơi lưu dữ liệu, dịch vụ Agent, đường nối từ Gateway, rồi giao diện mới. Bước trước chưa đạt thì không làm bước sau.
- **BR-002**: Dịch vụ Agent không tự thay đổi cấu trúc dữ liệu; việc đó đi qua quy trình database hiện có.
- **BR-003**: Đổi khóa ký phiên đăng nhập thì phải khởi động lại Auth, Gateway và dịch vụ Agent trong cùng một lần thao tác.
- **BR-004**: Quy tắc quản lý Agent (tên duy nhất, nhóm, vòng đời ba trạng thái, điều kiện xóa) giữ nguyên theo `000058`.

**Luồng trạng thái**: Không áp dụng — vòng đời một lần phát hành giữ nguyên theo `000057`.

---

## 9. Thực thể dữ liệu

- **Dịch vụ Agent**: Ứng dụng thứ tư trong danh sách ứng dụng được phát hành tự động; có bí mật và tài khoản dữ liệu riêng.
- **Bản phát hành**: Gói bất biến của dịch vụ Agent, gắn với đúng một thay đổi mã nguồn.
- **Bí mật của dịch vụ Agent**: Mật khẩu tài khoản dữ liệu, khóa ký phiên đăng nhập (dùng chung với Auth và Gateway), khóa bảo vệ thông tin kênh.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Mọi tài khoản đã đăng nhập web dev được quản lý Agent, như `000058`. Người vận hành nhập bí mật và chọn bản để chạy lại.
- **Ai bị chặn**: Người chưa đăng nhập; mã nguồn trong đề xuất chưa duyệt; thành phần khác trong hệ thống gọi thẳng dịch vụ Agent mà không qua Gateway.
- **Dữ liệu nhạy cảm**: Có — các bí mật ở §9 và chỉ dẫn của Agent.
- **SEC-001**: Hệ thống PHẢI kiểm tra đăng nhập trước mọi thao tác đọc hoặc thay đổi dữ liệu Agent.
- **SEC-002**: Giá trị bí mật KHÔNG ĐƯỢC xuất hiện trong gói phát hành, nhật ký, thông báo hoặc phiên bản hiện hành của kho mã nguồn.
- **SEC-003**: Tài khoản dữ liệu của dịch vụ Agent PHẢI chỉ đọc và ghi dữ liệu Agent; KHÔNG ĐƯỢC đọc dữ liệu tài khoản người dùng hoặc thay đổi cấu trúc dữ liệu.
- **SEC-004**: Dịch vụ Agent KHÔNG ĐƯỢC truy cập trực tiếp được từ Internet; mọi yêu cầu PHẢI đi qua web dev và Gateway.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có. Mỗi lần triển khai hoặc quay lại ghi người hoặc sự kiện kích hoạt, bản trước và sau, thời điểm và kết quả, theo cơ chế của `000057`. Lịch sử thao tác trên từng Agent không thuộc phạm vi này.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Từ lúc thay đổi vào nhánh chính tới lúc chạy trên dev không quá 15 phút; bản lỗi quay về bản cũ trong 5 phút kể từ khi bắt đầu triển khai.
- **NFR-002**: Thêm dịch vụ Agent KHÔNG ĐƯỢC làm dịch vụ đang chạy bị dừng vì thiếu bộ nhớ. Server có khoảng 4 GB, còn dùng được khoảng 1,1 GB lúc đo ngày 2026-12-28.
- **NFR-003**: Khi thay bản mới bằng bản mới hơn, người đang dùng web dev không bị gián đoạn thao tác quản lý Agent quá 1 phút.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Một người quản lý hoàn thành toàn bộ chuỗi thao tác ở US-001 trên web dev trong một lần, không gặp lỗi hệ thống.
- **SC-002**: Sau lần cài đầu, phát hành một thay đổi của dịch vụ Agent cần 0 thao tác tay trên server.
- **SC-003**: Kiểm tra gói phát hành đầu tiên tìm thấy 0 bí mật thật.
- **SC-004**: 100% chức năng đọc hoặc thay đổi dữ liệu Agent từ chối người chưa đăng nhập.
- **SC-005**: Trong 24 giờ sau khi đưa lên, đăng nhập vẫn hoạt động và không có dịch vụ nào bị dừng vì thiếu bộ nhớ.

---

## 14. Giả định & Ràng buộc

- **Giả định**:
  - Chưa mở kết nối Facebook, Instagram và trò chuyện trên dev, vì yêu cầu ở `000058` là quản lý Agent trước, chưa làm chat. Các chức năng này còn cần thành phần chưa có trên dev.
  - Không có dữ liệu Agent cũ để chuyển; server dev không có database Agent cũ (kiểm tra ngày 2026-12-28).
  - Gói phát hành vẫn để ở nơi công khai như ba ứng dụng hiện có, nên coi mọi nội dung trong gói là công khai.
  - Phê duyệt spec này là đồng ý thêm dịch vụ Agent vào danh sách ứng dụng tự động triển khai lên dev.
- **Ràng buộc**:
  - Dùng lại luồng phát hành, cách cấp bí mật và cách cấp tài khoản dữ liệu đang chạy; không thêm thành phần thường trú mới trên server nếu chưa chứng minh đủ bộ nhớ.
  - Đưa giao diện mới vào nhánh chính là tự lên dev, nên việc đó phải là bước cuối.
  - Mọi thay đổi trên server hoặc đưa mã lên nhánh chính chỉ làm khi người dùng cho phép.

---

## 15. Ngoài phạm vi

- Kết nối kênh Facebook, Instagram, nhận tin nhắn từ kênh, trò chuyện với Agent và cập nhật theo thời gian thực trên dev.
- Môi trường `uat` và `prod`.
- Chuyển gói phát hành của các ứng dụng Flex sang nơi riêng tư.
- Xóa giá trị nhạy cảm khỏi lịch sử của kho mã nguồn; FR-007 xử lý bằng cách thay giá trị.
- Sửa nguyên nhân Nginx trên dev khởi động lại; chỉ theo dõi như một rủi ro.
- Phân quyền chi tiết theo vai trò cho quản lý Agent.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|--------|----------|----------|----------------------|
| Bí mật nằm trong gói phát hành công khai | Cao nếu đóng gói nguyên trạng | Cao | FR-006 chặn trước khi công bố; FR-007 thay giá trị |
| Server thiếu bộ nhớ khi thêm dịch vụ | Trung | Cao | NFR-002; đặt giới hạn cho dịch vụ và theo dõi 24 giờ (SC-005) |
| Nginx trên dev đang thỉnh thoảng khởi động lại, làm bước xác nhận báo lỗi sai | Trung | Trung | Bước xác nhận thử lại nhiều lần trước khi kết luận |
| Đổi đường nối ở Gateway làm hỏng đăng nhập | Thấp | Cao | Gateway có xác nhận đăng nhập và tự quay về bản cũ theo `000057` |
| Giao diện mới lên trước dịch vụ | Thấp | Trung | FR-004, BR-001 |

---

## 17. Phụ thuộc

- `000058-agent-management` (hoàn thành): chức năng quản lý Agent; nơi lưu dữ liệu đã có trên dev; ba thay đổi giao diện chưa đưa lên.
- `000057-automate-app-cicd` (chờ vận hành): luồng phát hành dùng chung, đang chạy cho ba ứng dụng nhưng còn bước nghiệm thu chưa xong.
- Người vận hành nhập bí mật của dịch vụ Agent vào OpenBao và cấp quyền phát hành cho kho mã nguồn; hiện kho này chưa được cấp quyền nào.
- Người giữ tài khoản Meta và nơi cấp các giá trị khác thay mới bí mật đã từng nằm trong kho mã nguồn.

---

## 18. Câu hỏi mở

- Không có.

---

## Clarifications

<!-- Do /speckit-clarify quản lý (`### Session YYYY-MM-DD` -> `- Q: ... → A: ...`). Khi trả lời xong mục ở §18, thay marker bằng `[ĐÃ LÀM RÕ → Clarifications / Session YYYY-MM-DD]`. -->

---

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

Điều kiện chuyển sang plan do `speckit-cli.js setup-plan` kiểm: `checklists/requirements.md` không còn mục mở, §18 không còn `CẦN LÀM RÕ`, §20 đã đánh giá.

---

## 20. Đánh giá tác động tài liệu nghiệp vụ

<!-- Gate bắt buộc trước /speckit-plan: /speckit-specify và /speckit-clarify đánh giá (CẦN CẬP NHẬT / KHÔNG CẦN CẬP NHẬT); /speckit-docbiz viết tài liệu sau khi code xong (CÓ CẬP NHẬT). -->

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: Tính năng chỉ đưa chức năng đã có lên dev. §8 giữ nguyên quy tắc và vòng đời Agent của `000058`; §3, §5 và §9 không thêm luồng, vai trò hay thực thể nghiệp vụ. Hướng dẫn vận hành và tài liệu kiến trúc được cập nhật trong plan, không phải tài liệu nghiệp vụ.
- **Tài liệu đã cập nhật**: Không áp dụng
