# Đặc tả tính năng: Job đồng bộ OpenBao chạy hoàn toàn trong Jenkins

**Branch**: `000062-jenkins-openbao-sync`  
**Ngày tạo**: 2027-01-01  
**Chế độ Spec**: Full  
**Trạng thái**: Hoàn thành  
**Ngày reconcile cuối**: 2027-01-01 — đã cập nhật; kiểm thử: pass  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Người vận hành muốn job đồng bộ OpenBao được quản lý và chạy hoàn toàn trong Jenkins, không còn đăng nhập vào server hay chạy script trên server, và giữ nguyên hành vi hiện có.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Chờ vận hành (chỉ còn task [OPS] hoặc task chờ [OPS]) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
Job đồng bộ OpenBao hiện chỉ là nút bấm: công việc thật được thực hiện trên server, qua một tài khoản và một chuỗi quyền riêng cài sẵn trên đó. Người vận hành phải hiểu và bảo trì hai nơi. Lỗi có thể nằm ở kết nối tới server, quyền trên server hoặc bản mã nguồn trên server, không nhìn thấy hết từ Jenkins.

**Tổng quan tính năng**:
Toàn bộ việc đồng bộ được thực hiện bởi chính job trong Jenkins. Người vận hành quản lý logic, lịch chạy, quyền và kết quả ở một nơi. Kết quả mà các dịch vụ nhận được không đổi.

---

## 2. Mục tiêu

- **MT-001**: Một lần chạy job đồng bộ không cần đăng nhập vào server và không chạy script nào trên server.
- **MT-002**: Các dịch vụ đang dùng token đọc tiếp tục hoạt động trong và sau khi chuyển đổi, không phải cấu hình lại.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Đồng bộ danh sách khoá, cấp token đọc cho dịch vụ, gia hạn token vận hành, đều do Jenkins thực hiện.
- **MVP-002**: Giao token đọc cho các dịch vụ trên server và cho cụm k3s từ Jenkins.
- **MVP-003**: Gỡ đường chạy cũ trên server của riêng việc đồng bộ OpenBao.
- **MVP-004**: Dựng được server mới mà không bị khoá vòng giữa Jenkins và job đồng bộ.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người vận hành hệ thống Flex.
- **Bối cảnh sử dụng**: Khi thêm khoá hoặc dịch vụ mới, khi kiểm tra vì sao một dịch vụ không đọc được secret, khi dựng lại server; ngoài ra job tự chạy theo lịch.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Đồng bộ khoá và quyền đọc từ Jenkins (Ưu tiên: P1)

Người vận hành khai báo khoá hoặc dịch vụ mới trong danh sách, đẩy lên nhánh chính, và job tự hoàn tất việc đồng bộ.

- **Lý do ưu tiên**: Đây là công việc chính của job.
- **Liên quan yêu cầu**: FR-001 đến FR-010
- **Test độc lập**: Thêm một khoá và một dịch vụ thử vào danh sách, chạy job, kiểm tra kết quả và log.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** danh sách có một khoá chưa tồn tại, **Khi** thay đổi được đẩy lên nhánh chính, **Thì** job tự chạy và tạo khoá với giá trị giữ chỗ.
2. **AC-002**: **Cho trước** một khoá đã có giá trị, **Khi** job chạy lại, **Thì** giá trị đó không đổi.
3. **AC-003**: **Cho trước** một dịch vụ mới trong danh sách, **Khi** job chạy xong, **Thì** dịch vụ đó có token chỉ đọc đúng các secret đã khai báo.
4. **AC-004**: **Cho trước** token đọc của một dịch vụ còn hợp lệ, **Khi** job chạy, **Thì** token đó được giữ nguyên.
5. **AC-005**: **Cho trước** các token vận hành còn hợp lệ, **Khi** job chạy, **Thì** tất cả được gia hạn.
6. **AC-006**: **Cho trước** kho secret đang bị khoá (sealed) hoặc không liên lạc được, **Khi** job chạy, **Thì** job thất bại với thông báo nêu rõ nguyên nhân và không ghi gì.
7. **AC-007**: **Cho trước** một secret hoặc một dịch vụ bị lỗi, **Khi** job chạy, **Thì** các mục còn lại vẫn được xử lý, token vẫn được gia hạn và job kết thúc ở trạng thái thất bại.

### US-002 — Giao token cho cụm k3s (Ưu tiên: P2)

Token đọc dành cho k3s được Jenkins cập nhật vào cụm khi thay đổi.

- **Lý do ưu tiên**: Các ứng dụng trong k3s đọc secret qua token này.
- **Liên quan yêu cầu**: FR-011, FR-012
- **Test độc lập**: Chạy job hai lần, kiểm tra cụm nhận đúng token và lần hai không ghi lại.

**Acceptance Criteria**:
1. **AC-008**: **Cho trước** token trong cụm khác token hiện hành, **Khi** job chạy, **Thì** cụm nhận token hiện hành.
2. **AC-009**: **Cho trước** token trong cụm đã đúng, **Khi** job chạy, **Thì** không có thay đổi nào trong cụm.
3. **AC-010**: **Cho trước** quyền truy cập cụm chưa được cấu hình, **Khi** job chạy, **Thì** job cảnh báo, bỏ qua bước này và không thất bại vì nó.
4. **AC-011**: **Cho trước** quyền truy cập đã cấu hình nhưng cụm từ chối hoặc không liên lạc được, **Khi** job chạy, **Thì** job kết thúc ở trạng thái thất bại sau khi đã làm xong các bước khác.

### US-003 — Chuyển đổi và dựng lại server (Ưu tiên: P2)

Người vận hành chuyển server đang chạy sang cách mới và dựng được server mới theo cùng cách.

- **Lý do ưu tiên**: Sai bước này làm Jenkins hoặc các dịch vụ không khởi động được.
- **Liên quan yêu cầu**: FR-013 đến FR-016
- **Test độc lập**: Chuyển đổi trên server dev; kiểm tra điều kiện khởi động Jenkins khi thiếu file token của dịch vụ.

**Acceptance Criteria**:
1. **AC-012**: **Cho trước** server mới đã khởi tạo kho secret và chưa có file token đọc của dịch vụ nào, **Khi** khởi động Jenkins, **Thì** Jenkins lên được và job đồng bộ tạo các file đó.
2. **AC-013**: **Cho trước** server đang chạy theo cách cũ, **Khi** chuyển đổi xong, **Thì** các token đọc hiện có được giữ nguyên và dịch vụ vẫn đọc được secret.
3. **AC-014**: **Cho trước** chuyển đổi đã được xác nhận thành công, **Khi** kiểm tra server, **Thì** không còn đường chạy riêng nào cho việc đồng bộ OpenBao, các thao tác server khác vẫn chạy được.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Danh sách khoá rỗng hoặc không đọc được thì job thất bại, không ghi gì. Danh sách dịch vụ rỗng thì chỉ đồng bộ khoá và gia hạn token.
- **Dữ liệu không hợp lệ**: Tên khoá không hợp lệ thì job dừng trước khi ghi. Một dòng dịch vụ không hợp lệ thì bỏ qua dòng đó và job kết thúc thất bại.
- **Không có quyền**: Quyền của job không đủ thì báo rõ mục bị từ chối và cách cấp lại.
- **Lỗi hệ thống / Timeout**: Job bị giới hạn thời gian; dừng giữa chừng không được để lại file token hỏng hoặc rỗng.
- **Xung đột / Thao tác lặp lại**: Không có hai lần chạy song song. Chạy lại khi không có gì đổi thì không tạo token mới và không ghi đè gì.
- **Trường hợp biên khác**: Token vận hành đã hết hạn hoặc bị thu hồi thì job thất bại và chỉ dẫn chạy lại bước thiết lập bằng tay trên server.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Mọi bước của một lần đồng bộ PHẢI được thực hiện trong Jenkins và KHÔNG ĐƯỢC đăng nhập vào server hay chạy script trên server. *(Liên quan: US-001, AC-001)*
- **FR-002** `[P1]`: Job PHẢI dùng danh sách khoá và danh sách dịch vụ ở phiên bản mới nhất trên nhánh chính tại thời điểm chạy. *(Liên quan: US-001, AC-001)*
- **FR-003** `[P1]`: Job PHẢI tự chạy khi hai danh sách thay đổi trên nhánh chính, tự chạy mỗi 12 giờ và cho phép bấm chạy tay không cần nhập gì. *(Liên quan: US-001, AC-001, AC-005)*
- **FR-004** `[P1]`: Job PHẢI thêm khoá còn thiếu với giá trị giữ chỗ và KHÔNG ĐƯỢC ghi đè hoặc xoá giá trị đã có. *(Liên quan: US-001, AC-001, AC-002)*
- **FR-005** `[P1]`: Job PHẢI bảo đảm mỗi dịch vụ khai báo có quyền chỉ đọc đúng các secret đã liệt kê. *(Liên quan: US-001, AC-003)*
- **FR-006** `[P1]`: Job PHẢI giữ token đọc còn hợp lệ và chỉ cấp mới khi token thiếu hoặc hết hiệu lực. *(Liên quan: US-001, AC-004)*
- **FR-007** `[P1]`: Job PHẢI giao token đọc tới đúng nơi dịch vụ đang lấy, với cùng quyền sở hữu và mức hạn chế truy cập như hiện nay. *(Liên quan: US-001, AC-003)*
- **FR-008** `[P1]`: Job PHẢI gia hạn mọi token vận hành trong mỗi lần chạy, kể cả khi có mục đồng bộ lỗi. *(Liên quan: US-001, AC-005, AC-007)*
- **FR-009** `[P1]`: Job KHÔNG ĐƯỢC ghi gì khi kho secret bị khoá hoặc không liên lạc được. *(Liên quan: US-001, AC-006)*
- **FR-010** `[P1]`: Job PHẢI xử lý tiếp các mục còn lại khi một mục lỗi và PHẢI kết thúc ở trạng thái thất bại. *(Liên quan: US-001, AC-007)*
- **FR-011** `[P2]`: Job PHẢI cập nhật token đọc của k3s trong cụm chỉ khi khác token hiện hành. *(Liên quan: US-002, AC-008, AC-009)*
- **FR-012** `[P2]`: Job PHẢI cảnh báo và bỏ qua khi quyền truy cập cụm chưa được cấu hình, và PHẢI báo thất bại khi đã cấu hình mà không ghi được. *(Liên quan: US-002, AC-010, AC-011)*
- **FR-013** `[P2]`: Jenkins PHẢI khởi động được khi chưa có file token đọc của bất kỳ dịch vụ nào do job này tạo. *(Liên quan: US-003, AC-012)*
- **FR-014** `[P2]`: Việc chuyển đổi KHÔNG ĐƯỢC làm các token đọc còn hợp lệ bị cấp lại. *(Liên quan: US-003, AC-013)*
- **FR-015** `[P2]`: Đường chạy cũ của việc đồng bộ trên server PHẢI được gỡ sau khi cách mới được xác nhận, và KHÔNG ĐƯỢC làm hỏng các thao tác server khác. *(Liên quan: US-003, AC-014)*
- **FR-016** `[P2]`: Tài liệu vận hành và mô tả job PHẢI phản ánh cách chạy mới, gồm các bước còn phải làm tay và cách quay lại cách cũ. *(Liên quan: US-003, AC-012, AC-014)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: Giá trị thật của secret do người vận hành nhập; job chỉ tạo giá trị giữ chỗ.
- **BR-002**: Khởi tạo, mở khoá (unseal) và thiết lập quyền gốc của kho secret vẫn do người vận hành làm tay trên server. Khoá mở và quyền gốc KHÔNG ĐƯỢC đưa vào Jenkins.
- **BR-003**: Bỏ một khoá hoặc dịch vụ khỏi danh sách không tự xoá khoá hay thu hồi quyền đã cấp (như hiện nay).

**Luồng trạng thái**: Không áp dụng — job không có máy trạng thái nghiệp vụ.

---

## 9. Thực thể dữ liệu

- **Danh sách khoá**: Các khoá mà hệ thống cần có trong kho secret.
- **Danh sách dịch vụ đọc**: Mỗi dịch vụ và phạm vi secret được đọc.
- **Token vận hành**: Quyền có thời hạn của job đồng bộ, Jenkins và từng dịch vụ; phải được gia hạn.
- **Token đọc**: Quyền chỉ đọc được giao cho một dịch vụ hoặc cho k3s.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Người vận hành có quyền chạy job trên Jenkins.
- **Ai bị chặn**: Người không có quyền Jenkins; dịch vụ không được đọc secret ngoài phạm vi khai báo.
- **Dữ liệu nhạy cảm**: Có — token vận hành, token đọc và giá trị secret.
- **SEC-001**: Job PHẢI dùng quyền đồng bộ hiện có, không mở rộng thêm, và KHÔNG ĐƯỢC dùng quyền gốc.
- **SEC-002**: Token và giá trị secret KHÔNG ĐƯỢC xuất hiện trong log, mã nguồn, tham số lệnh hay dữ liệu còn lại sau lần chạy.
- **SEC-003**: Quyền của Jenkins trên cụm k3s PHẢI giới hạn ở việc quản lý đúng thông tin token đọc của k3s.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có — lịch sử build ghi thời điểm, nguồn kích hoạt, khoá được thêm, dịch vụ được cấp token và token được gia hạn; không ghi giá trị. Thay đổi danh sách và logic được lưu trong Git.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Một lần chạy PHẢI kết thúc, thành công hoặc thất bại, trong tối đa 5 phút.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: 100% lần chạy đồng bộ sau chuyển đổi không cần kết nối đăng nhập vào server.
- **SC-002**: Người vận hành xác định được nguyên nhân một lần chạy lỗi chỉ từ log của job.
- **SC-003**: Không dịch vụ nào mất khả năng đọc secret do việc chuyển đổi.
- **SC-004**: Dựng server mới không cần bước chạy tay nào của riêng việc đồng bộ ngoài khởi tạo, mở khoá và thiết lập quyền gốc của kho secret, nhập giá trị thật cho các secret Jenkins cần lúc khởi động (BR-001) và cấp quyền truy cập cụm k3s (§17).

---

## 14. Giả định & Ràng buộc

- **Giả định**: "Mỗi 12 giờ" nghĩa là hai lần mỗi ngày, cách nhau 12 giờ.
- **Giả định**: Không dịch vụ nào phụ thuộc vào việc job này cập nhật bản mã nguồn trên server (hiện là tác dụng phụ của job); cần xác minh khi lập plan.
- **Giả định**: Gỡ luôn khả năng chạy tay việc đồng bộ trên server, để chỉ còn một nơi chứa logic.
- **Ràng buộc**: Kho secret, Jenkins và k3s tiếp tục chạy trên cùng server như hiện nay.
- **Ràng buộc**: Quy trình thêm khoá của người vận hành không đổi.

---

## 15. Ngoài phạm vi

- Tự động mở khoá hoặc thiết lập quyền gốc của kho secret.
- Các job khác đang thao tác trên server.
- Xoay vòng giá trị secret, xoá khoá hoặc thu hồi quyền tự động.
- Thay đổi cách dịch vụ đọc secret.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|--------|----------|----------|----------------------|
| Jenkins giữ quyền đọc và thêm mọi secret của hệ thống; một job sai hoặc bị chèn mã lấy được | Thấp | Cao | Giữ quyền ở mức hiện có (SEC-001); người vận hành đã biết đánh đổi khi chọn phương án |
| Jenkins ngừng lâu hơn thời hạn token đồng bộ (30 ngày) và không còn cách chạy tay | Thấp | Trung | Chạy lại thiết lập quyền gốc trên server |
| Ghi sai file token làm dịch vụ không khởi động lại được | Trung | Cao | Ghi an toàn (§6), kiểm tra từng dịch vụ khi chuyển đổi |
| Khởi động lại Jenkins để chuyển đổi làm gián đoạn job đang chạy | Trung | Trung | Chọn lúc không có job chạy, sao lưu dữ liệu Jenkins trước |

---

## 17. Phụ thuộc

- Thay đổi phối hợp ở ba repo: cấu hình job, cấu hình môi trường server và cấu hình cụm k3s.
- Một lần khởi động lại Jenkins và cấu hình quyền truy cập cụm k3s do người vận hành thực hiện.

---

## 18. Câu hỏi mở

Không có.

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
- **Căn cứ**: Chỉ đổi nơi thực hiện một thao tác vận hành hạ tầng (§1, §7, §8); không thêm hay đổi luồng, quy tắc hoặc thực thể nghiệp vụ của sản phẩm. Tìm "openbao" trong `docs/` không có kết quả.
- **Tài liệu đã cập nhật**: Không áp dụng
