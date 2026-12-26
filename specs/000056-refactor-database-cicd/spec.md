# Đặc tả tính năng: Chọn bản phát hành database bằng phiên bản bất biến

**Branch**: `000056-refactor-database-cicd`  
**Ngày tạo**: 2026-12-26  
**Chế độ Spec**: Full  
**Trạng thái**: Hoàn thành  
**Ngày reconcile cuối**: 2026-12-26 — đã cập nhật; kiểm thử: pass  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Chọn bản database để triển khai bằng một phiên bản bất biến, tự đưa bản mới lên dev và triển khai trong một lượt chạy có cổng phê duyệt.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Chờ vận hành (chỉ còn task [OPS] hoặc task chờ [OPS]) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
Người vận hành phải đọc log lần đóng gói rồi gõ tay số build để chọn bản triển khai. Số build không cho biết nội dung, dễ gõ nhầm, và bản phát hành chỉ còn khi công cụ còn giữ lần build đó. Bản đã đạt kiểm thử cũng phải được người đưa lên dev bằng tay, qua hai lượt chạy (xem trước, rồi áp dụng).

**Tổng quan tính năng**:
Mỗi bản phát hành có một phiên bản bất biến gắn với nội dung; người vận hành chọn từ danh sách; dev nhận bản mới tự động; một lượt chạy đi từ xem trước, phê duyệt đến áp dụng trên đúng một bản.

---

## 2. Mục tiêu

- **MT-001**: Chọn bản triển khai không cần tra số build hay gõ tay.
- **MT-002**: Bản đạt kiểm thử trên nhánh chính có mặt ở dev mà không cần thao tác.
- **MT-003**: Nội dung được duyệt luôn là nội dung được áp dụng.

---

## 3. Phạm vi MVP

- **MVP-001**: Phiên bản bất biến `<releaseVersion>-<shortSha>` (ví dụ `1.0.0.1-e6e7aa1`) làm khóa chọn bản; số build chỉ để tra log.
- **MVP-002**: Danh sách bản đạt kiểm thử gần nhất, mặc định bản mới nhất.
- **MVP-003**: Tự triển khai lên dev sau khi đóng gói đạt trên nhánh chính.
- **MVP-004**: Một lượt chạy gồm xem trước, phê duyệt có thời hạn, áp dụng.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người vận hành triển khai database (hiện cũng là người viết thay đổi).
- **Bối cảnh sử dụng**: Sau khi thay đổi database vào nhánh chính, hoặc khi đưa một bản lên uat, prod.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Chọn đúng bản phát hành (Ưu tiên: P1)

Người vận hành chọn một phiên bản trong danh sách và triển khai đúng nội dung đã kiểm thử.

- **Lý do ưu tiên**: Là nền cho các kịch bản còn lại.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-004
- **Test độc lập**: Đóng gói hai bản, chọn bản cũ hơn để xem trước; thử chọn bản không tồn tại hoặc bị sửa.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** có các bản đạt kiểm thử, **Khi** mở màn hình triển khai, **Thì** thấy danh sách phiên bản mới nhất trước và bản mới nhất được chọn sẵn.
2. **AC-002**: **Cho trước** một phiên bản đã phát hành, **Khi** đóng gói lại cùng nội dung, **Thì** phiên bản đó không bị thay đổi.
3. **AC-003**: **Cho trước** bản được chọn thiếu, hoặc nội dung không khớp commit, mã băm đã ghi, **Khi** triển khai, **Thì** bị từ chối trước khi kết nối database.

### US-002 — Dev nhận bản mới tự động (Ưu tiên: P2)

- **Lý do ưu tiên**: Bỏ thao tác lặp lại, phụ thuộc US-001.
- **Liên quan yêu cầu**: FR-005, FR-006
- **Test độc lập**: Đưa một thay đổi vào nhánh chính và theo dõi dev.

**Acceptance Criteria**:
1. **AC-004**: **Cho trước** bản mới đạt kiểm thử trên nhánh chính, **Khi** đóng gói xong, **Thì** dev được triển khai đúng phiên bản đó mà không chờ phê duyệt.
2. **AC-005**: **Cho trước** kiểm thử không đạt, hoặc bản đóng gói đã được xác minh ở dev, **Khi** đóng gói kết thúc, **Thì** không có triển khai nào được khởi động.
3. **AC-006**: **Cho trước** dev đang chờ đối soát, **Khi** triển khai tự động chạy, **Thì** dừng an toàn và nêu bước tiếp theo.

### US-003 — Một lượt chạy có cổng phê duyệt (Ưu tiên: P1)

- **Lý do ưu tiên**: Bảo đảm duyệt đúng thứ sẽ áp dụng ở uat, prod.
- **Liên quan yêu cầu**: FR-007, FR-008, FR-009
- **Test độc lập**: Chạy trên uat rồi duyệt, từ chối, để hết hạn.

**Acceptance Criteria**:
1. **AC-007**: **Cho trước** uat hoặc prod, **Khi** xem trước xong, **Thì** hệ thống chờ phê duyệt, hiển thị môi trường và phiên bản; duyệt thì áp dụng đúng bản đó.
2. **AC-008**: **Cho trước** bị từ chối hoặc hết hạn chờ, **Khi** lượt chạy kết thúc, **Thì** database không đổi.
3. **AC-009**: **Cho trước** hiện trạng database đổi sau bản xem trước, **Khi** áp dụng, **Thì** bị từ chối.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Chưa có bản đạt kiểm thử thì danh sách rỗng và triển khai bị từ chối.
- **Dữ liệu không hợp lệ**: Phiên bản sai dạng hoặc không tồn tại bị từ chối.
- **Không có quyền**: Giữ quyền hiện hành của công cụ triển khai.
- **Lỗi hệ thống / Timeout**: Không đọc được nơi lưu trạng thái thì dừng, không triển khai.
- **Xung đột / Thao tác lặp lại**: Triển khai lại bản đã áp dụng không tạo thay đổi. Lượt đang chờ phê duyệt làm lượt sau (kể cả dev tự động) phải xếp hàng tối đa bằng thời hạn chờ.
- **Trường hợp biên khác**: Lần cập nhật dở dang từ trước khi chuyển đổi vẫn đối soát được.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Mỗi bản đạt kiểm thử PHẢI có phiên bản `<releaseVersion>-<shortSha>` (kèm hậu tố theo BR-003 khi trùng) và được lưu đủ để triển khai lại mà không phụ thuộc lịch sử build. *(US-001, AC-001)*
- **FR-002** `[P1]`: Bản đã phát hành KHÔNG ĐƯỢC bị ghi đè. *(US-001, AC-002)*
- **FR-003** `[P1]`: Trước khi kết nối database, hệ thống PHẢI kiểm tra phiên bản khớp commit và mã băm của bản. *(US-001, AC-003)*
- **FR-004** `[P1]`: Người vận hành PHẢI chọn bản từ danh sách bản đạt kiểm thử gần nhất, mặc định bản mới nhất; số build KHÔNG ĐƯỢC là khóa chọn. *(US-001, AC-001)*
- **FR-005** `[P2]`: Bản mới đạt kiểm thử trên nhánh chính PHẢI tự triển khai lên dev. *(US-002, AC-004, AC-005)*
- **FR-006** `[P2]`: Triển khai tự động KHÔNG ĐƯỢC nhắm tới uat, prod hoặc bỏ qua chặn đối soát. *(US-002, AC-006)*
- **FR-007** `[P1]`: Một lượt chạy PHẢI đi qua xem trước, phê duyệt, áp dụng trên cùng một bản. *(US-003, AC-007, AC-009)*
- **FR-008** `[P1]`: uat, prod PHẢI được phê duyệt trong thời hạn; dev bỏ qua khi cập nhật thường. Đối soát và chạy tiếp vẫn luôn cần phê duyệt. *(US-003, AC-007)*
- **FR-009** `[P1]`: Từ chối hoặc hết hạn KHÔNG ĐƯỢC thay đổi database. *(US-003, AC-008)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: uat chỉ nhận bản đã xác minh ở dev; prod chỉ nhận bản đã xác minh ở uat.
- **BR-002**: Gói sửa cho lần cập nhật dở dang phải mới hơn gói đang chờ, xét theo lịch sử commit, không theo số build.
- **BR-003**: Cùng một phiên bản nhưng nội dung khác (đổi phiên bản PostgreSQL hoặc quy trình mà commit database không đổi): bản mới nhận hậu tố lần đóng gói (`-r2`, `-r3`...), bản cũ giữ nguyên.

**Luồng trạng thái**: Không áp dụng — giữ nguyên trạng thái đối soát hiện có.

---

## 9. Thực thể dữ liệu

- **Bản phát hành**: Gói bất biến đã kiểm thử, định danh bằng phiên bản; gồm commit, mã băm nội dung, schema chuẩn; số build là thông tin tra cứu.
- **Mốc triển khai**: Bản đang chạy hoặc đang dở ở mỗi môi trường, trỏ tới bản phát hành.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Người có tài khoản công cụ triển khai.
- **Ai bị chặn**: Truy cập ẩn danh.
- **Dữ liệu nhạy cảm**: Có — thông tin kết nối database, không đưa vào bản phát hành hay danh sách phiên bản.
- **SEC-001**: Hệ thống PHẢI giữ nguyên việc kiểm tra đích và phê duyệt hiện có. Mọi tài khoản đăng nhập hiện có toàn quyền, kể cả tài khoản tự động; PHẢI phân quyền trước khi có prod (ngoài phạm vi feature này).

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có — ghi người yêu cầu (hoặc tự động), người duyệt, phiên bản, môi trường, kết quả, số build.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Mốc và trạng thái chờ ghi theo định dạng cũ PHẢI vẫn đọc được.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Triển khai uat, prod cần một lượt chạy và không phải gõ định danh bản.
- **SC-002**: Triển khai dev sau khi thay đổi vào nhánh chính cần 0 thao tác.
- **SC-003**: 100% bản bị sửa hoặc không khớp bị từ chối trước khi chạm database.

---

## 14. Giả định & Ràng buộc

- **Giả định**: "staging" trong yêu cầu là môi trường `uat` hiện có.
- **Giả định**: Bản đóng gói trước khi chuyển đổi không cần xuất hiện trong danh sách; đóng gói lại một lần là có bản theo phiên bản mới.
- **Ràng buộc**: Công cụ triển khai hiện chưa có khả năng danh sách động; bổ sung cần khởi động lại công cụ.
- **Ràng buộc**: Quy định hiện hành của repo pipeline cấm đóng gói tự gọi triển khai; yêu cầu này nới riêng cho dev và phải sửa quy định đó.

---

## 15. Ngoài phạm vi

- Phân quyền người dùng công cụ triển khai; cấp phát database uat, prod.
- Đổi cách kiểm thử, sao lưu, đối soát.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|---|---|---|---|
| Thay đổi lỗi vào nhánh chính tự lên dev | Trung | Trung | Chỉ sau khi kiểm thử đạt; giữ xem trước và đối soát |
| Mặc định bản mới nhất khiến chọn nhầm ở uat, prod | Thấp | Cao | Phê duyệt hiển thị phiên bản; BR-001 |
| Bản cũ không còn triển khai lại được sau chuyển đổi | Thấp | Trung | Đóng gói lại; không chuyển đổi khi còn lần cập nhật dở dang |

---

## 17. Phụ thuộc

- Nơi lưu trạng thái database, công cụ CI/CD và kho image hiện có; tiếp nối feature `000055-standardize-database-cicd`.

---

## 18. Câu hỏi mở

- [ĐÃ LÀM RÕ → Clarifications / Session 2026-12-26]

---

## Clarifications

### Session 2026-12-26

- Q: Cùng phiên bản nhưng nội dung khác thì làm gì? → A: Thêm hậu tố lần đóng gói (`-r2`, `-r3`...).
- Q: Có cài thêm khả năng danh sách động (Active Choices) không? → A: Có, chấp nhận khởi động lại công cụ.
- Q: Có nới quy định cấm đóng gói tự gọi triển khai không? → A: Có, chỉ cho dev.

---

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

Điều kiện chuyển sang plan do `speckit-cli.js setup-plan` kiểm: `checklists/requirements.md` không còn mục mở, §18 không còn `CẦN LÀM RÕ`, §20 đã đánh giá.

---

## 20. Đánh giá tác động tài liệu nghiệp vụ

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: §3, §15: chỉ đổi cách vận hành pipeline database, không đổi luồng, quy tắc hay thực thể nghiệp vụ; tài liệu vận hành của repo pipeline được cập nhật trong phần triển khai.
- **Tài liệu đã cập nhật**: Không áp dụng
