# Đặc tả tính năng: Hoàn thiện quản lý AI Agent

**Branch**: `000058-agent-management`  
**Ngày tạo**: 2026-12-28  
**Chế độ Spec**: Full  
**Trạng thái**: Chờ vận hành  
**Ngày reconcile cuối**: Chưa reconcile  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Khảo sát MISA AMIS Agentwork để đánh giá và đề xuất chức năng quản lý AI Agent cho Flex. Trước mắt tập trung vào tạo, xem, sửa, xóa; chưa làm chat.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Chờ vận hành (chỉ còn task [OPS] hoặc task chờ [OPS]) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:

Flex đã có danh mục Agent và màn hình tạo, xem, sửa, xóa, nhưng người quản lý chưa thể tin vào dữ liệu mình nhập:

- Chỉ dẫn cho Agent là ô bắt buộc nhưng không được lưu. Mở lại Agent, người dùng thấy nội dung mẫu thay cho nội dung đã nhập.
- Ảnh đại diện chọn được nhưng không được lưu.
- Nút "Lưu nháp" báo đã lưu trong khi không lưu gì.
- Nhóm Agent được đoán từ từ khóa trong tên và mô tả, nên có thể sai và không sửa được.
- Trạng thái "tạm ngừng" có trong hệ thống nhưng danh sách không có nhãn; lưu một Agent đang ngừng sẽ đổi nó về chưa phát hành.
- Agent đang phát hành vẫn xóa được.
- Có hai nơi sửa Agent với các trường khác nhau.

**Đối chiếu với MISA AMIS Agentwork** (khảo sát ngày 2026-12-28, chỉ xem):

| Khả năng | Agentwork | Flex hiện tại | Đề xuất |
|---|---|---|---|
| Danh sách | Thẻ hoặc danh sách, gom theo nhóm sản phẩm | Thẻ hoặc bảng, nhóm do đoán | Nhóm do người dùng chọn |
| Tìm và lọc | Tìm kiếm thông minh; lọc khách hàng, nhóm, trạng thái | Tìm theo từ khóa, lọc nhóm | Thêm lọc trạng thái |
| Trạng thái | Chưa phát hành, Đã phát hành, Ngừng hoạt động | Hai nhãn, thiếu nhãn tạm ngừng | Dùng đủ ba trạng thái |
| Thao tác | Xóa chỉ thấy ở Agent chưa phát hành; Agent đã phát hành thì ngừng hoạt động, Agent đã ngừng thì kích hoạt lại | Sửa và xóa ở mọi trạng thái | Áp dụng quy tắc của Agentwork |
| Thông tin chung | Ảnh, tên, mã, vai trò, mô tả chi tiết, nhóm khách hàng, nhóm sản phẩm, sản phẩm, chỉ dẫn, nguyên tắc giao tiếp | Chỉ lưu tên và vai trò | Lưu thêm ảnh, nhóm, chỉ dẫn |
| Xem và sửa | Trang chi tiết có chế độ xem và nút Sửa | Trang chi tiết và popup sửa riêng | Chỉ dùng trang chi tiết |

**Tổng quan tính năng**:

Hoàn thiện phần quản lý Agent đang có, không xây lại từ đầu. Người quản lý nhập gì thì hệ thống lưu đúng cái đó, tìm được Agent nhanh, và không xóa nhầm Agent đang phát hành.

---

## 2. Mục tiêu

- **MT-001**: Mọi thông tin chung người quản lý nhập đều được lưu và hiển thị lại đúng.
- **MT-002**: Người quản lý phân loại và tìm Agent theo nhóm, trạng thái và từ khóa.
- **MT-003**: Agent đang hoặc đã từng phát hành không thể bị xóa; người quản lý có cách ngừng và kích hoạt lại.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Lưu và hiển thị lại đầy đủ ảnh đại diện, tên, vai trò, nhóm và chỉ dẫn.
- **MVP-002**: Danh sách lọc được theo nhóm và trạng thái, kết hợp với tìm kiếm.
- **MVP-003**: Ba trạng thái thống nhất, kèm thao tác ngừng hoạt động, kích hoạt lại và quy tắc xóa.
- **MVP-004**: Một luồng sửa duy nhất tại trang chi tiết.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người quản lý Agent đã đăng nhập Flex.
- **Bối cảnh sử dụng**: Khi khai báo Agent mới, cập nhật thông tin, tìm lại Agent hoặc ngừng một Agent không còn dùng.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Người dùng nghiệp vụ hoặc quản trị viên, không cần biết kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Tạo Agent với đầy đủ thông tin (Ưu tiên: P1)

Người quản lý nhập thông tin chung, tạo Agent và khi mở lại thấy đúng những gì đã nhập.

- **Lý do ưu tiên**: Mất dữ liệu đã nhập là lỗi nghiêm trọng nhất hiện nay.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-004, FR-005
- **Test độc lập**: Tạo Agent với đủ thông tin, tải lại trang, so từng trường.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** người quản lý đã nhập ảnh, tên, vai trò, nhóm và chỉ dẫn hợp lệ, **Khi** tạo Agent rồi mở lại, **Thì** mọi trường hiển thị đúng nội dung đã nhập và Agent ở trạng thái "Chưa phát hành".
2. **AC-002**: **Cho trước** thiếu tên, nhóm hoặc chỉ dẫn, **Khi** tạo Agent, **Thì** hệ thống không tạo và chỉ rõ từng trường cần bổ sung.
3. **AC-003**: **Cho trước** đã có Agent trùng tên, **Khi** tạo Agent, **Thì** hệ thống từ chối, báo tên đã tồn tại và giữ nguyên nội dung trong form.
4. **AC-004**: **Cho trước** người quản lý chọn ảnh sai định dạng hoặc quá 2 MB, **Khi** chọn ảnh, **Thì** hệ thống từ chối ảnh và nêu giới hạn.
5. **AC-005**: **Cho trước** người quản lý không chọn ảnh, **Khi** tạo Agent, **Thì** Agent dùng ảnh mặc định.

### US-002 — Xem và sửa Agent (Ưu tiên: P1)

Người quản lý mở chi tiết Agent ở chế độ xem, chuyển sang sửa và lưu.

- **Lý do ưu tiên**: Agent cần được chỉnh nhiều lần trong quá trình sử dụng.
- **Liên quan yêu cầu**: FR-005, FR-006, FR-007, FR-008, FR-009
- **Test độc lập**: Với mỗi trạng thái, sửa chỉ dẫn rồi lưu; kiểm tra nội dung mới và trạng thái không đổi.

**Acceptance Criteria**:
1. **AC-006**: **Cho trước** một Agent ở bất kỳ trạng thái nào, **Khi** người quản lý sửa và lưu, **Thì** thay đổi được lưu, thời điểm cập nhật thay đổi và trạng thái giữ nguyên.
2. **AC-007**: **Cho trước** người quản lý chọn "Sửa" từ danh sách, **Khi** màn hình mở ra, **Thì** đó là trang chi tiết ở chế độ sửa với đầy đủ các trường, không phải popup rút gọn.
3. **AC-008**: **Cho trước** có thay đổi chưa lưu, **Khi** người quản lý hủy hoặc rời trang, **Thì** hệ thống hỏi xác nhận trước khi bỏ thay đổi.
4. **AC-009**: **Cho trước** việc lưu thất bại, **Khi** hệ thống phản hồi, **Thì** người quản lý thấy thông báo lỗi, không thấy thông báo thành công, và nội dung đang nhập còn nguyên.

### US-003 — Tìm và lọc Agent (Ưu tiên: P2)

Người quản lý thu hẹp danh sách theo nhóm, trạng thái và từ khóa.

- **Lý do ưu tiên**: Cần khi số Agent tăng; danh sách hiện tại vẫn dùng được khi còn ít.
- **Liên quan yêu cầu**: FR-010, FR-011
- **Test độc lập**: Chuẩn bị Agent ở nhiều nhóm và trạng thái, kết hợp bộ lọc rồi đối chiếu kết quả.

**Acceptance Criteria**:
1. **AC-010**: **Cho trước** có Agent ở nhiều nhóm và trạng thái, **Khi** chọn một nhóm, một trạng thái và nhập từ khóa, **Thì** danh sách chỉ hiện Agent thỏa mọi điều kiện.
2. **AC-011**: **Cho trước** không có Agent phù hợp, **Khi** lọc, **Thì** danh sách hiện thông báo không có kết quả và cách xóa bộ lọc.
3. **AC-012**: **Cho trước** một Agent thuộc nhóm "Marketing", **Khi** đổi tên Agent, **Thì** nhóm không thay đổi.

### US-004 — Ngừng, kích hoạt lại và xóa Agent (Ưu tiên: P1)

Người quản lý ngừng Agent không còn dùng, kích hoạt lại khi cần, và chỉ xóa Agent chưa phát hành.

- **Lý do ưu tiên**: Xóa nhầm Agent đang phát hành gây mất dữ liệu không khôi phục được.
- **Liên quan yêu cầu**: FR-012, FR-013, FR-014, FR-015, FR-016
- **Test độc lập**: Thử từng thao tác trên Agent ở cả ba trạng thái.

**Acceptance Criteria**:
1. **AC-013**: **Cho trước** Agent "Đã phát hành", **Khi** người quản lý xác nhận ngừng hoạt động, **Thì** Agent chuyển sang "Ngừng hoạt động" và dữ liệu giữ nguyên.
2. **AC-014**: **Cho trước** Agent "Ngừng hoạt động", **Khi** kích hoạt lại, **Thì** Agent trở về "Đã phát hành".
3. **AC-015**: **Cho trước** Agent "Chưa phát hành", **Khi** xác nhận xóa, **Thì** Agent biến mất khỏi danh sách.
4. **AC-016**: **Cho trước** Agent "Đã phát hành" hoặc "Ngừng hoạt động", **Khi** mở danh sách thao tác, **Thì** không có lựa chọn xóa; yêu cầu xóa gửi bằng cách khác cũng bị từ chối kèm lý do.
5. **AC-017**: **Cho trước** Agent vừa được người khác phát hành, **Khi** người quản lý xóa từ danh sách chưa cập nhật, **Thì** hệ thống từ chối và cho biết trạng thái hiện tại.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Danh mục trống hiện hướng dẫn tạo Agent đầu tiên; khác với thông báo khi bộ lọc không có kết quả.
- **Dữ liệu không hợp lệ**: Không lưu; báo lỗi tại từng trường và giữ nội dung đã nhập.
- **Không có quyền**: Người chưa đăng nhập được chuyển tới trang đăng nhập và không xem được dữ liệu Agent.
- **Lỗi hệ thống / Timeout**: Báo lỗi và cho thử lại; không báo thành công khi chưa lưu xong.
- **Xung đột / Thao tác lặp lại**: Nhấn tạo hoặc lưu nhiều lần chỉ tạo ra một kết quả. Hai người cùng sửa thì lần lưu sau được giữ. Agent đã bị xóa thì báo không còn tồn tại.
- **Trường hợp biên khác**: Agent cũ chưa có nhóm hoặc chỉ dẫn vẫn xem được; hệ thống yêu cầu bổ sung khi lưu lần sau.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Hệ thống PHẢI lưu và hiển thị lại đúng ảnh đại diện, tên, vai trò, nhóm và chỉ dẫn của Agent. *(Liên quan: US-001, AC-001)*
- **FR-002** `[P1]`: Hệ thống PHẢI yêu cầu tên, nhóm và chỉ dẫn; vai trò và ảnh đại diện là tùy chọn. *(Liên quan: US-001, AC-002, AC-005)*
- **FR-003** `[P1]`: Hệ thống PHẢI từ chối tên trùng, tên quá 100 ký tự, vai trò quá 500 ký tự và chỉ dẫn quá 10.000 ký tự, kèm thông báo tại trường sai. *(Liên quan: US-001, AC-002, AC-003)*
- **FR-004** `[P1]`: Hệ thống PHẢI chỉ nhận ảnh PNG, JPG hoặc WebP không quá 2 MB. *(Liên quan: US-001, AC-004)*
- **FR-005** `[P1]`: Hệ thống KHÔNG ĐƯỢC báo đã lưu khi dữ liệu chưa được lưu; nút "Lưu nháp" không có tác dụng PHẢI được bỏ. *(Liên quan: US-001, US-002, AC-009)*
- **FR-006** `[P1]`: Hệ thống PHẢI có chế độ chỉ xem và chế độ sửa trên cùng trang chi tiết. *(Liên quan: US-002, AC-007)*
- **FR-007** `[P1]`: Mọi lối vào sửa Agent PHẢI dẫn tới trang chi tiết; popup sửa rút gọn PHẢI được bỏ. *(Liên quan: US-002, AC-007)*
- **FR-008** `[P1]`: Lưu thông tin KHÔNG ĐƯỢC thay đổi trạng thái Agent; phát hành là thao tác riêng. *(Liên quan: US-002, AC-006)*
- **FR-009** `[P2]`: Hệ thống PHẢI hỏi xác nhận trước khi bỏ thay đổi chưa lưu. *(Liên quan: US-002, AC-008)*
- **FR-010** `[P2]`: Người quản lý PHẢI kết hợp được lọc nhóm, lọc trạng thái và tìm theo tên hoặc vai trò. *(Liên quan: US-003, AC-010, AC-011)*
- **FR-011** `[P1]`: Nhóm PHẢI là giá trị người quản lý chọn; hệ thống KHÔNG ĐƯỢC suy đoán từ tên hoặc vai trò. *(Liên quan: US-003, AC-012)*
- **FR-012** `[P1]`: Danh sách và trang chi tiết PHẢI hiển thị cùng một nhãn cho mỗi trạng thái trong ba trạng thái ở §8. *(Liên quan: US-004, AC-013, AC-014)*
- **FR-013** `[P1]`: Hệ thống PHẢI cho ngừng Agent đã phát hành và kích hoạt lại Agent đã ngừng. *(Liên quan: US-004, AC-013, AC-014)*
- **FR-014** `[P1]`: Hệ thống PHẢI chỉ cho xóa Agent "Chưa phát hành", và kiểm tra trạng thái tại thời điểm xóa. *(Liên quan: US-004, AC-015, AC-016, AC-017)*
- **FR-015** `[P1]`: Hệ thống PHẢI hỏi xác nhận trước khi xóa hoặc ngừng, nêu tên Agent và hậu quả. *(Liên quan: US-004, AC-013, AC-015)*
- **FR-016** `[P1]`: Xác nhận ngừng hoạt động PHẢI nói rõ thao tác này chưa ngắt các kênh đã kết nối. *(Liên quan: US-004, AC-013)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: Tên Agent là duy nhất trong danh mục.
- **BR-002**: Mỗi Agent thuộc đúng một nhóm: "Nội bộ", "Tài chính - Kế toán" hoặc "Marketing".
- **BR-003**: Agent cũ được gắn "Chưa phân nhóm" cho đến khi người quản lý chọn nhóm. Không chọn được giá trị này cho Agent mới.
- **BR-004**: Agent mới luôn bắt đầu ở "Chưa phát hành".
- **BR-005**: Agent đã từng phát hành không quay lại "Chưa phát hành", nên không xóa được.

**Luồng trạng thái**:

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Không có | Tạo | Chưa phát hành | Thông tin bắt buộc hợp lệ |
| Chưa phát hành | Phát hành | Đã phát hành | Thông tin bắt buộc hợp lệ |
| Chưa phát hành | Xóa | Không còn tồn tại | Người quản lý xác nhận |
| Đã phát hành | Ngừng hoạt động | Ngừng hoạt động | Người quản lý xác nhận |
| Ngừng hoạt động | Kích hoạt lại | Đã phát hành | Thông tin bắt buộc hợp lệ |

---

## 9. Thực thể dữ liệu

- **Agent**: Nhân viên AI do người quản lý khai báo. Gồm ảnh đại diện, tên, vai trò, nhóm, chỉ dẫn, trạng thái, thời điểm tạo và cập nhật. Có thể gắn với các kênh đã kết nối.
- **Nhóm Agent**: Lĩnh vực Agent phục vụ. Một nhóm có nhiều Agent; danh sách nhóm cố định trong phiên bản này.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Mọi người dùng đã đăng nhập, như hiện nay.
- **Ai bị chặn**: Người chưa đăng nhập.
- **Dữ liệu nhạy cảm**: Có thể có — chỉ dẫn có thể chứa quy trình nội bộ, nên chỉ hiển thị cho người đã đăng nhập.
- **SEC-001**: Hệ thống PHẢI kiểm tra đăng nhập trước mọi thao tác xem, tạo, sửa, đổi trạng thái và xóa.
- **SEC-002**: Chỉ dẫn có định dạng PHẢI được hiển thị an toàn, không chạy nội dung độc hại do người khác nhập.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có, ở mức tối thiểu. Ghi lại ai, thao tác gì (tạo, sửa, đổi trạng thái, xóa), trên Agent nào và khi nào để tra cứu khi có sự cố. Chưa cần màn hình xem lịch sử hay lưu nội dung trước và sau.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Với 200 Agent, người quản lý thấy kết quả lọc hoặc tìm kiếm trong vòng 1 giây sau khi danh sách đã tải.
- **NFR-002**: Agent ở nơi lưu trữ cũ không tự chuyển sang nơi lưu trữ mới. Khi người vận hành chủ động chuyển, tên, vai trò, trạng thái và kênh đã kết nối PHẢI giữ nguyên.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: 100% trường thông tin chung hiển thị đúng nội dung đã nhập sau khi lưu và mở lại.
- **SC-002**: Người quản lý tạo xong một Agent với đủ thông tin bắt buộc trong dưới 3 phút.
- **SC-003**: Với danh mục 50 Agent, người quản lý tìm được một Agent cho trước trong dưới 15 giây.
- **SC-004**: Không có Agent nào đã từng phát hành bị xóa qua chức năng quản lý.

---

## 14. Giả định & Ràng buộc

- **Giả định**:
  - Người dùng muốn hoàn thiện danh mục Agent hiện có thay vì xây một phân hệ mới.
  - Ba nhóm đang hiển thị trên Flex đủ dùng cho phiên bản đầu.
  - Quy tắc xóa và ngừng hoạt động theo cách Agentwork đang thể hiện.
  - Agent hiện ở trạng thái tạm ngừng trong hệ thống tương ứng với "Ngừng hoạt động".
- **Ràng buộc**:
  - Tính năng kế thừa luồng "tạo trước, cấu hình sau" đã có.
  - Kết quả đối chiếu Agentwork chỉ dựa trên những màn hình đã xem; chưa thử tạo, lưu hay xóa trên đó.

---

## 15. Ngoài phạm vi

- Chat, xem trước hội thoại và việc dùng chỉ dẫn đã lưu để trả lời. Chỉ dẫn được lưu nhưng chưa tác động tới câu trả lời của Agent.
- Tự động ngắt kênh hoặc chặn trả lời khi Agent ngừng hoạt động.
- Tri thức, kỹ năng, liên kết, quy tắc, lịch và kênh phát hành mới.
- Mã Agent, nhóm khách hàng, sản phẩm, môi trường, điểm đánh giá, mẫu Agent và tìm kiếm thông minh của Agentwork.
- Quản lý danh sách nhóm, nhân bản Agent, phiên bản Agent và khôi phục Agent đã xóa.
- Phân quyền theo vai trò hoặc theo từng Agent.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|--------|----------|----------|----------------------|
| Người dùng tưởng chỉ dẫn đã lưu sẽ thay đổi câu trả lời ngay | Trung | Trung | Nêu rõ trong tài liệu nghiệp vụ; làm ở tính năng chat |
| Người dùng tưởng ngừng hoạt động sẽ dừng trả lời trên kênh | Trung | Cao | Cảnh báo khi xác nhận theo FR-016 |
| Agent phát hành nhầm không xóa được | Thấp | Thấp | Ngừng hoạt động và lọc theo trạng thái |
| Mọi người đăng nhập đều sửa được mọi Agent | Trung | Trung | Ghi lại thao tác theo §11; phân quyền làm sau |

---

## 17. Phụ thuộc

- Danh mục và trang cấu hình Agent hiện có (`specs/000026-agent-catalog`, `specs/000029-agent-create-page`, `specs/000040-agent-creation-gating`).
- Cơ chế đăng nhập hiện có của Flex.

---

## 18. Câu hỏi mở

- Không có. Các lựa chọn mặc định được ghi tại §14 để người phụ trách xác nhận hoặc điều chỉnh.

---

## Clarifications

<!-- Do /speckit-clarify quản lý (`### Session YYYY-MM-DD` -> `- Q: ... → A: ...`). Khi trả lời xong mục ở §18, thay marker bằng `[ĐÃ LÀM RÕ → Clarifications / Session YYYY-MM-DD]`. -->

### Session 2026-12-28

- Q: Dữ liệu Agent đặt ở database nào? → A: Dùng `flex_core`; dữ liệu cũ (nếu có) không tự chuyển sang (cập nhật NFR-002).

---

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

Điều kiện chuyển sang plan do `speckit-cli.js setup-plan` kiểm: `checklists/requirements.md` không còn mục mở, §18 không còn câu hỏi chờ trả lời, §20 đã đánh giá.

---

## 20. Đánh giá tác động tài liệu nghiệp vụ

<!-- Gate bắt buộc trước /speckit-plan: /speckit-specify và /speckit-clarify đánh giá (CẦN CẬP NHẬT / KHÔNG CẦN CẬP NHẬT); /speckit-docbiz viết tài liệu sau khi code xong (CÓ CẬP NHẬT). -->

- **Trạng thái**: CẦN CẬP NHẬT
- **Căn cứ**: §8 thêm vòng đời ba trạng thái và quy tắc chỉ xóa Agent chưa phát hành; §9 thêm nhóm do người dùng chọn; FR-005 bỏ nút "Lưu nháp" mà BR-005 của tài liệu hiện hành đang mô tả.
- **Tài liệu cần cập nhật**: `docs/business/12-agent-creation-and-configuration.md`
- **Tài liệu đã cập nhật**: Chưa có — thực hiện bằng `/speckit-docbiz` sau khi code xong.
