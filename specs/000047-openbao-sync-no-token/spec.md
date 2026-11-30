# Đặc tả tính năng: Đồng bộ secret OpenBao không cần nhập token

**Branch**: `000047-openbao-sync-no-token`  
**Ngày tạo**: 2026-11-30  
**Chế độ Spec**: Compact  
**Trạng thái**: Hoàn thành  
**Ngày reconcile cuối**: 2026-11-30 — không đổi  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Bỏ việc phải nhập token OpenBao thủ công mỗi lần chạy job đồng bộ secret, đồng thời gom phần thiết lập một lần và phần đồng bộ về mỗi việc một nơi, bỏ thành phần thiết lập trùng lặp hiện có.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
Mỗi khi thêm secret hoặc khoá mới cho két OpenBao, quản trị viên phải chạy job đồng bộ trên Jenkins và tự nhập một token có quyền rất rộng (đọc được mọi giá trị trong két). Token này phải được cất ở nơi ngoài hệ thống và gõ lại mỗi lần. Việc đó chậm, dễ nhập sai và làm lộ một credential mạnh qua giao diện web Jenkins.

Song song, phần thiết lập OpenBao hiện nằm ở hai nơi chồng chéo: một thành phần thiết lập chạy tay (vừa tạo quyền đọc cho Jenkins/code-server, vừa tạo secret thiếu) và một job đồng bộ (cũng tạo secret thiếu và thêm khoá). Một token đồng bộ do thành phần thiết lập tạo ra thực tế không được ai dùng, và việc gia hạn token chỉ xảy ra khi thành phần này được chạy tay.

**Tổng quan tính năng**:
Quản trị viên chỉ cần bấm chạy job đồng bộ, không nhập gì; hệ thống tự dùng credential đã lưu an toàn trên máy chủ. Phần thiết lập một lần được gom vào quy trình khởi tạo OpenBao hiện có, phần đồng bộ và gia hạn token được gom về một nơi, và thành phần thiết lập trùng lặp được bỏ đi.

---

## 2. Mục tiêu

- **MT-001**: Quản trị viên đồng bộ secret và khoá mới vào OpenBao mà không phải nhập token ở bất kỳ bước nào.
- **MT-002**: Mỗi việc (thiết lập một lần, đồng bộ và gia hạn token) chỉ còn một nơi chịu trách nhiệm, không còn thành phần trùng lặp.
- **MT-003**: Jenkins và code-server tiếp tục đọc được secret của mình sau khi hệ thống khởi động lại, không gián đoạn do thay đổi này.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Job đồng bộ secret chạy được chỉ bằng thao tác bấm chạy, không có ô nhập token.
- **MVP-002**: Phần thiết lập một lần (bật két, quyền đọc/ghi theo từng bên dùng, token tương ứng) được thực hiện trong quy trình khởi tạo OpenBao hiện có, chạy lại nhiều lần an toàn.
- **MVP-003**: Việc đồng bộ secret, thêm khoá thiếu và gia hạn các token đang dùng được thực hiện cùng một lần chạy đồng bộ.
- **MVP-004**: Thành phần thiết lập chạy tay trùng lặp hiện có được gỡ bỏ cùng toàn bộ tham chiếu và tài liệu nhắc tới nó.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Quản trị viên hạ tầng Flex (dự án chỉ có một người phát triển và vận hành).
- **Bối cảnh sử dụng**: Khi thêm secret hoặc khoá mới vào danh sách secret của hệ thống, khi khởi tạo hoặc dựng lại két OpenBao, và khi cần cấp lại quyền đọc cho Jenkins hoặc code-server.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Đồng bộ secret mới không nhập token (Ưu tiên: P1)

Quản trị viên thêm một khoá mới vào danh sách secret của hệ thống, đưa thay đổi lên nhánh chính, rồi bấm chạy job đồng bộ trên Jenkins. Job tạo khoá còn thiếu với giá trị giữ chỗ, không đòi nhập credential nào; quản trị viên sau đó vào giao diện OpenBao điền giá trị thật.

- **Lý do ưu tiên**: Đây là thao tác thường xuyên nhất và là nguồn gốc của sự bất tiện hiện tại.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-004
- **Test độc lập**: Thêm một khoá thử vào danh sách, chạy job, kiểm tra khoá xuất hiện trong OpenBao với giá trị giữ chỗ và các giá trị đã điền trước đó không đổi.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** OpenBao đang mở khoá và danh sách secret có một khoá chưa tồn tại, **Khi** quản trị viên bấm chạy job đồng bộ, **Thì** job kết thúc thành công mà không hiển thị ô nhập token và khoá mới có mặt trong OpenBao với giá trị giữ chỗ.
2. **AC-002**: **Cho trước** một secret đã có giá trị thật do quản trị viên điền, **Khi** job đồng bộ chạy, **Thì** giá trị thật đó giữ nguyên và không xuất hiện trong nhật ký của job.
3. **AC-003**: **Cho trước** danh sách secret không có thay đổi, **Khi** job đồng bộ chạy lại, **Thì** job báo mọi secret đã đủ khoá và không thay đổi gì trong OpenBao.

### US-002 — Thiết lập một lần khi khởi tạo OpenBao (Ưu tiên: P1)

Khi khởi tạo két lần đầu (hoặc khi cần đổi quyền), quản trị viên chạy quy trình khởi tạo OpenBao hiện có; quy trình này còn thiết lập sẵn két, các quyền đọc/ghi theo từng bên dùng và token tương ứng, để Jenkins và code-server khởi động được và job đồng bộ chạy được.

- **Lý do ưu tiên**: Nếu thiếu bước này Jenkins không khởi động và job đồng bộ không có credential để chạy.
- **Liên quan yêu cầu**: FR-005, FR-006, FR-007
- **Test độc lập**: Trên OpenBao mới, chạy quy trình khởi tạo rồi khởi động Jenkins và code-server; cả hai đọc được secret của mình. Chạy lại quy trình lần hai, không có thay đổi nào và không mất token đang dùng.

**Acceptance Criteria**:
1. **AC-004**: **Cho trước** OpenBao vừa khởi tạo, **Khi** quản trị viên hoàn tất quy trình khởi tạo, **Thì** két, quyền đọc của Jenkins, quyền đọc của code-server và quyền đồng bộ đều đã sẵn sàng mà không cần chạy thêm thành phần thiết lập riêng.
2. **AC-005**: **Cho trước** hệ thống đã thiết lập, **Khi** quy trình được chạy lại, **Thì** token và cấu hình đang dùng được giữ nguyên.
3. **AC-006**: **Cho trước** quyền đồng bộ cần mở rộng so với trước, **Khi** quy trình được chạy lại có root token, **Thì** token đồng bộ hiện có nhận quyền mới mà không phải cấp lại token.

### US-003 — Token luôn còn hạn (Ưu tiên: P2)

Các token do hệ thống cấp (đồng bộ, Jenkins, code-server) được gia hạn tự động mỗi lần chạy đồng bộ, để quản trị viên không phải nhớ gia hạn.

- **Lý do ưu tiên**: Nếu bỏ thành phần thiết lập cũ mà không có cơ chế thay thế, token sẽ hết hạn và Jenkins không đọc được secret khi khởi động lại.
- **Liên quan yêu cầu**: FR-008
- **Test độc lập**: Sau một lần chạy đồng bộ, thời hạn của cả ba token được kéo dài.

**Acceptance Criteria**:
1. **AC-007**: **Cho trước** ba token đã được cấp, **Khi** job đồng bộ chạy thành công, **Thì** cả ba token được gia hạn.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Danh sách secret rỗng → job báo lỗi rõ ràng và không đổi gì trong OpenBao.
- **Dữ liệu không hợp lệ**: Tên secret hoặc khoá chứa ký tự không an toàn → job dừng và báo dòng sai, không ghi gì.
- **Không có quyền**: Token đồng bộ thiếu hoặc không đủ quyền → job báo lỗi rõ nguyên nhân (thiếu file token hoặc thiếu quyền), không rơi vào trạng thái nửa chừng.
- **Lỗi hệ thống / Timeout**: OpenBao đang bị khoá (sealed) hoặc chưa chạy → job dừng với thông báo cần mở khoá rồi chạy lại.
- **Xung đột / Thao tác lặp lại**: Hai lần chạy cùng lúc không được phép; chạy lại nhiều lần cho cùng kết quả (idempotent).
- **Trường hợp biên khác**: Tệp token đồng bộ chưa tồn tại (chưa thiết lập) → job báo cần chạy bước thiết lập, không chạy tiếp.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Job đồng bộ secret PHẢI chạy được mà không yêu cầu quản trị viên nhập token hay credential nào. *(Liên quan: US-001, AC-001)*
- **FR-002** `[P1]`: Đồng bộ PHẢI tạo secret chưa có và thêm khoá còn thiếu vào secret đã có, với giá trị giữ chỗ. *(Liên quan: US-001, AC-001)*
- **FR-003** `[P1]`: Đồng bộ KHÔNG ĐƯỢC ghi đè giá trị đã có và KHÔNG ĐƯỢC in giá trị nào của secret ra nhật ký. *(Liên quan: US-001, AC-002)*
- **FR-004** `[P1]`: Chạy đồng bộ lặp lại với cùng danh sách PHẢI cho cùng kết quả và không thay đổi dữ liệu. *(Liên quan: US-001, AC-003)*
- **FR-005** `[P1]`: Quy trình khởi tạo OpenBao PHẢI thiết lập két, quyền đọc cho Jenkins, quyền đọc cho code-server, quyền đồng bộ, cùng các token và tệp cấu hình mà các bên này cần. *(Liên quan: US-002, AC-004)*
- **FR-006** `[P1]`: Quy trình thiết lập PHẢI chạy lại an toàn: không tạo lại token đang dùng, không làm Jenkins hoặc code-server mất quyền đọc. *(Liên quan: US-002, AC-005)*
- **FR-007** `[P1]`: Quyền đồng bộ PHẢI đủ để tạo secret, đọc giá trị và thêm khoá vào secret đã có, và KHÔNG ĐƯỢC có quyền ngoài phạm vi đó; khi quyền thay đổi, token hiện có PHẢI nhận quyền mới. *(Liên quan: US-002, AC-006)*
- **FR-008** `[P2]`: Mỗi lần đồng bộ thành công PHẢI gia hạn token đồng bộ, token của Jenkins và token của code-server. *(Liên quan: US-003, AC-007)*
- **FR-009** `[P1]`: Thành phần thiết lập chạy tay trùng lặp hiện có PHẢI được gỡ bỏ, và tài liệu cùng chú thích trong cấu hình PHẢI không còn hướng dẫn nhập token hay nhắc tới thành phần đó. *(Liên quan: MVP-004)*
- **FR-010** `[P1]`: Credential dùng để đồng bộ KHÔNG ĐƯỢC hiển thị hay lưu trong Jenkins. *(Liên quan: US-001, AC-001)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: Quy trình thêm secret/khoá mới giữ nguyên các bước người dùng đã quen (khai báo vào danh sách, đưa lên nhánh chính, chạy job, điền giá trị thật ở giao diện OpenBao), chỉ bỏ bước nhập token.
- **BR-002**: Giá trị giữ chỗ không bao giờ được coi là giá trị thật; giá trị thật chỉ do quản trị viên điền.
- **BR-003**: Thay đổi không được làm gián đoạn Jenkins hoặc code-server đang chạy; việc chuyển đổi chỉ chính thức sau khi job đồng bộ mới chạy tốt.

**Luồng trạng thái** *(ghi "Không áp dụng" nếu không có máy trạng thái)*:

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Không áp dụng | Không áp dụng | Không áp dụng | Không có máy trạng thái nghiệp vụ |

---

## 9. Thực thể dữ liệu

- **Secret và khoá**: Cặp tên secret – tên khoá khai báo trong danh sách secret của hệ thống; giá trị thật do quản trị viên điền.
- **Token vận hành**: Credential của từng bên dùng két (đồng bộ, Jenkins, code-server); mỗi token chỉ có quyền đúng phạm vi của bên đó và có thời hạn cần gia hạn.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Quản trị viên hạ tầng chạy job đồng bộ và quy trình khởi tạo; chỉ quản trị viên giữ root token và các unseal key.
- **Ai bị chặn**: Người dùng Jenkins không phải quản trị viên; Jenkins không được giữ credential đọc toàn bộ két.
- **Dữ liệu nhạy cảm**: Có — toàn bộ giá trị secret, các token vận hành, root token và unseal key.
- **SEC-001**: Hệ thống PHẢI kiểm tra quyền và phạm vi dữ liệu trước khi thực hiện thao tác.
- **SEC-002**: Token đồng bộ PHẢI chỉ nằm trên máy chủ, không xuất hiện trong Jenkins, nhật ký hay tham số dòng lệnh.
- **SEC-003**: Chỉ tài khoản vận hành được cấp quyền mới kích hoạt được việc đồng bộ, và chỉ với đúng một thao tác đã định sẵn.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Không áp dụng — dự án một người vận hành; lịch sử lần chạy job đã có trong Jenkins và lịch sử thay đổi cấu hình nằm trong Git. Bật audit device của OpenBao vẫn là việc còn lại riêng, ngoài phạm vi.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Một lần chạy đồng bộ kết thúc trong vòng 5 phút (giới hạn thời gian hiện có của job).
- **NFR-002**: Quy trình thiết lập và đồng bộ chạy lại nhiều lần cho cùng kết quả.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Quản trị viên đồng bộ một khoá mới vào OpenBao chỉ bằng một thao tác bấm chạy, 0 lần nhập token.
- **SC-002**: Sau thay đổi, 0 thành phần thiết lập trùng lặp còn tồn tại và 0 tài liệu còn hướng dẫn nhập token cho việc đồng bộ.
- **SC-003**: Sau khi khởi động lại hệ thống, Jenkins và code-server đọc được secret của mình trong 100% lần kiểm tra.
- **SC-004**: Sau mỗi lần đồng bộ thành công, cả ba token vận hành đều còn hạn.

---

## 14. Giả định & Ràng buộc

- **Giả định**: Tài khoản vận hành máy chủ đã dùng cho các job hạ tầng khác được dùng lại cho việc đồng bộ này; Jenkins đã đọc được khoá SSH của tài khoản đó từ OpenBao. Việc mở khoá OpenBao sau mỗi lần khởi động lại vẫn làm thủ công, như hiện nay.
- **Ràng buộc**: Phạm vi chỉ gồm repo `flex-environment` và tài liệu liên quan; không đổi cách Jenkins hay code-server lấy secret lúc khởi động; unseal key không bao giờ lưu trên máy chủ; chưa kiểm chứng chạy thật được từ máy phát triển, phần thao tác trên máy chủ do quản trị viên thực hiện.

---

## 15. Ngoài phạm vi

- Mở khoá (unseal) OpenBao tự động.
- Bật audit device, sao lưu định kỳ hay giới hạn IP cho đường vào OpenBao.
- Đưa secret từ OpenBao sang Secret của k8s một cách tự động.
- Đổi cách Jenkins hoặc code-server đọc secret lúc khởi động.
- Cơ chế xác thực khác (AppRole, JWT) thay cho token.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|--------|----------|----------|----------------------|
| Token đồng bộ đọc được mọi giá trị nên là mục tiêu giá trị cao nếu lộ | Thấp | Cao | Chỉ lưu trên máy chủ, không đưa vào Jenkins; thư mục chứa hạn chế quyền truy cập |
| Gỡ thành phần cũ làm mất cơ chế gia hạn token Jenkins/code-server | Trung | Cao | Gia hạn trở thành một phần của mỗi lần đồng bộ (FR-008) |
| Script đồng bộ chạy với quyền cao từ bản clone trên máy chủ | Thấp | Trung | Chỉ cho phép đúng một thao tác cố định; chấp nhận như launcher vận hành hiện có |
| Chuyển đổi làm Jenkins hoặc code-server mất quyền đọc | Thấp | Cao | Chỉ gỡ thành phần cũ sau khi job đồng bộ mới và thiết lập mới đã chạy tốt |
| Chưa kiểm chứng chạy thật trên máy chủ từ môi trường phát triển | Cao | Trung | Kiểm tra tĩnh trước; quản trị viên chạy chuyển đổi trên máy chủ và đối chiếu kết quả |

---

## 17. Phụ thuộc

- Job `infra/openbao-sync` và các job hạ tầng dùng tài khoản vận hành máy chủ hiện có.
- Quy trình khởi tạo OpenBao hiện có và việc mở khoá bằng unseal key do quản trị viên giữ.
- Danh sách secret của hệ thống (`secrets.list`) làm nguồn khai báo tên secret và khoá.
- Tài khoản vận hành máy chủ đã được cài đặt trước khi chuyển đổi; nếu chưa, cần một bước cài tay một lần.

---

## 18. Câu hỏi mở

- Không có

---

## Clarifications

<!-- Do /speckit-clarify quản lý (`### Session YYYY-MM-DD` -> `- Q: ... → A: ...`). Khi trả lời xong mục ở §18, thay marker bằng `[ĐÃ LÀM RÕ → Clarifications / Session YYYY-MM-DD]`. -->

---

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

<!-- Chi tiết 16 tiêu chí chất lượng được chấm tại checklists/requirements.md (tránh lặp lại tại đây). -->

- [ ] Quality gate tại `checklists/requirements.md` đạt `Pass` hoặc `Pass có điều kiện`.
- [ ] Mọi câu hỏi mở chặn phạm vi/dữ liệu/bảo mật tại §18 đã được giải quyết hoặc ghi nhận ngoại lệ.
- [ ] Đánh giá tác động tài liệu nghiệp vụ (§20) đã hoàn tất (không còn `CHƯA ĐÁNH GIÁ`).

---

## 20. Đánh giá tác động tài liệu nghiệp vụ

<!-- Gate bắt buộc do /speckit-docbiz cập nhật sau lần sửa cuối của spec.md và trước /speckit-plan. -->

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: Thay đổi thuần vận hành hạ tầng (§1, §3, §5): bỏ bước nhập token và gom thành phần thiết lập OpenBao, không đổi luồng nghiệp vụ, vai trò, quy tắc hay thực thể nghiệp vụ của FlexSim (§8, §9 chỉ nói về secret/token vận hành). Đã quét `docs/`: không có tài liệu nghiệp vụ nào nhắc OpenBao; `docs/business/07-agent-service-restructure.md` chỉ liệt kê tài liệu hạ tầng là ngoài phạm vi. Tài liệu vận hành (`AGENTS.md`, `SETUP_SERVER.md` của `flex-environment`) thuộc phạm vi triển khai, không phải tài liệu nghiệp vụ.
- **Tài liệu đã cập nhật**: Không áp dụng
