# Đặc tả tính năng: Đồng bộ secret từ OpenBao vào k3s bằng Jenkins

**Branch**: `000048-k8s-secret-sync-jenkins`  
**Ngày tạo**: 2026-12-02  
**Chế độ Spec**: Compact  
**Trạng thái**: Đang triển khai  
**Ngày reconcile cuối**: Chưa reconcile  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Một job Jenkins đọc mật khẩu thật của PostgreSQL từ OpenBao và tạo hoặc cập nhật Secret `postgres-secret` trong k3s, thay cho bước nhập tay từng mật khẩu; mặc định chỉ kiểm tra lệch, không tự restart Pod.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
PostgreSQL (spec `000044`) đã được khai báo trong cụm nhưng Pod `postgres` không khởi động được: Argo CD báo `Degraded` với lỗi `secret "postgres-secret" not found`, lặp hàng nghìn lần trong nhiều ngày. Mật khẩu thật đã nằm sẵn ở OpenBao, nhưng bước đưa chúng vào cụm hiện hoàn toàn thủ công: người vận hành phải nhập tay từng mật khẩu trên máy có quyền vào cụm. Bước này dễ bị bỏ sót (như hiện tại), dễ nhập sai, và không có cách nào kiểm tra Secret trong cụm có còn khớp OpenBao hay không.

**Tổng quan tính năng**:
Người vận hành bấm một job trong Jenkins (thư mục `infra`) để lấy mật khẩu của PostgreSQL từ OpenBao và đưa vào Secret `postgres-secret` trong cụm. Mặc định job chỉ kiểm tra và báo lệch; chỉ khi người vận hành chủ động bật ghi thì mới tạo hoặc cập nhật Secret. Job từ chối ghi khi giá trị còn là chỗ giữ chỗ hoặc rỗng, không bao giờ để lộ mật khẩu, và không tự khởi động lại bất kỳ Pod nào. v1 chỉ phủ secret `postgres`.

---

## 2. Mục tiêu

- **MT-001**: Pod `postgres` khởi động được mà người vận hành không phải nhập tay mật khẩu nào.
- **MT-002**: Người vận hành biết Secret trong cụm đang khớp hay lệch với OpenBao mà không cần xem giá trị.
- **MT-003**: Mật khẩu không xuất hiện ở bất kỳ nơi nào ngoài OpenBao và Secret trong cụm.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Một job Jenkins trong thư mục `infra`, chạy tay, đồng bộ secret `postgres` từ OpenBao sang Secret `postgres-secret` trong cụm (bốn mật khẩu, một chiều OpenBao → cụm).
- **MVP-002**: Chế độ kiểm tra lệch là mặc định (không ghi); ghi chỉ khi người vận hành chủ động bật.
- **MVP-003**: Chặn ghi khi giá trị còn chỗ giữ chỗ hoặc rỗng, nêu rõ tên khóa thiếu.
- **MVP-004**: Không tự khởi động lại Pod; không phủ secret nào ngoài `postgres`.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người vận hành hệ thống Flex (hiện là một người duy nhất, đồng thời là người phát triển).
- **Người dùng gián tiếp**: Pod `postgres` và quy trình tạo database/tài khoản (`postgres-bootstrap`) cần Secret này tồn tại và đúng.
- **Bối cảnh sử dụng**: Khi dựng server mới, khi thêm hoặc đổi mật khẩu ở OpenBao, hoặc khi Argo CD báo Pod thiếu Secret.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Đưa mật khẩu từ OpenBao vào cụm bằng một job (Ưu tiên: P1)

Người vận hành đã điền mật khẩu thật ở OpenBao. Họ bấm job Jenkins với chế độ ghi bật; sau khi job xong, Secret `postgres-secret` có đủ bốn mật khẩu và Pod `postgres` khởi động được.

- **Lý do ưu tiên**: Là nguyên nhân trực tiếp Pod `postgres` đang lỗi; thiếu bước này thì PostgreSQL không chạy được.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-007, FR-008, FR-009, FR-010
- **Test độc lập**: Với cụm chưa có Secret và OpenBao có đủ giá trị thật, chạy job ở chế độ ghi và kiểm tra Secret có đủ bốn key (chỉ tên và kích thước, không đọc giá trị) và Pod `postgres` Ready.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** cụm chưa có Secret `postgres-secret` và OpenBao có đủ bốn mật khẩu thật, **Khi** người vận hành chạy job với ghi được bật, **Thì** Secret `postgres-secret` được tạo với đủ bốn key và job báo "đã tạo".
2. **AC-002**: **Cho trước** Secret `postgres-secret` đã có và khớp OpenBao, **Khi** chạy lại job ở chế độ ghi, **Thì** dữ liệu Secret không đổi và job báo "không đổi".
3. **AC-003**: **Cho trước** một mật khẩu ở OpenBao đã đổi, **Khi** chạy job ở chế độ ghi, **Thì** chỉ key tương ứng được cập nhật, job báo "đã cập nhật", và không có Pod nào bị khởi động lại.
4. **AC-004**: **Cho trước** Secret vừa được tạo và Pod `postgres` đang báo thiếu Secret, **Khi** cụm thử lại khởi động Pod, **Thì** Pod chuyển sang Ready mà không cần thao tác tay trên Pod.

### US-002 — Không bao giờ ghi giá trị sai hoặc thiếu vào cụm (Ưu tiên: P1)

Người vận hành chạy job khi một số mật khẩu ở OpenBao vẫn là chỗ giữ chỗ (chưa điền) hoặc OpenBao không đọc được. Job dừng, nói rõ lý do và không làm hỏng Secret đang có.

- **Lý do ưu tiên**: Ghi giá trị giữ chỗ làm Pod hoặc `postgres-bootstrap` chạy với mật khẩu sai, khó phát hiện.
- **Liên quan yêu cầu**: FR-004, FR-006, FR-008, FR-009
- **Test độc lập**: Để một khóa ở OpenBao còn giá trị giữ chỗ, chạy job ở chế độ ghi và kiểm tra job thất bại, nêu đúng tên khóa, Secret trong cụm không đổi.

**Acceptance Criteria**:
1. **AC-005**: **Cho trước** một hoặc nhiều mật khẩu ở OpenBao còn là chỗ giữ chỗ hoặc rỗng, **Khi** chạy job (bất kể chế độ), **Thì** job dừng với lỗi nêu đúng tên các khóa thiếu và Secret trong cụm không bị tạo mới hay thay đổi, kể cả một phần.
2. **AC-006**: **Cho trước** OpenBao đang khóa (sealed) hoặc không truy cập được, **Khi** chạy job, **Thì** job dừng, nêu rõ không đọc được OpenBao và không ghi gì vào cụm.

### US-003 — Kiểm tra Secret có khớp OpenBao không mà không lộ giá trị (Ưu tiên: P2)

Người vận hành chạy job ở chế độ mặc định để biết Secret đang thiếu, khớp hay lệch theo từng khóa, mà không thay đổi gì.

- **Lý do ưu tiên**: Giúp phát hiện lệch sớm; có thể dùng sau khi US-001 đã chạy.
- **Liên quan yêu cầu**: FR-003, FR-005, FR-006, FR-009
- **Test độc lập**: Chạy chế độ mặc định khi Secret chưa có, đang khớp và đang lệch; so sánh dữ liệu Secret trước và sau (phải giống nhau) và quét log tìm mật khẩu (phải không có).

**Acceptance Criteria**:
1. **AC-007**: **Cho trước** job ở chế độ mặc định, **Khi** chạy, **Thì** báo từng khóa ở trạng thái "chưa có", "khớp" hoặc "lệch" và dữ liệu Secret trong cụm không bị thay đổi.
2. **AC-008**: **Cho trước** job đã chạy xong ở bất kỳ chế độ nào, **Khi** xem log build và cấu hình job, **Thì** không thấy giá trị mật khẩu, kể cả dạng đã mã hóa đơn giản.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Secret `postgres` chưa có ở OpenBao hoặc thiếu khóa thì job dừng và nêu tên khóa thiếu (như AC-005); không tạo Secret rỗng trong cụm.
- **Dữ liệu không hợp lệ**: Giá trị rỗng, chỗ giữ chỗ (`CHANGE_ME`, `REPLACE_ME`) hoặc chứa xuống dòng bị từ chối.
- **Không có quyền**: Job không đọc được OpenBao hoặc không ghi được Secret thì dừng, nêu rõ phía nào từ chối, không thử cách khác.
- **Lỗi hệ thống / Timeout**: OpenBao sealed, cụm không truy cập được hoặc quá thời gian thì job thất bại rõ ràng, không ghi một phần.
- **Xung đột / Thao tác lặp lại**: Chạy lặp nhiều lần với cùng giá trị không đổi dữ liệu; hai lần chạy cùng lúc không được làm hỏng Secret (một lần chạy tại một thời điểm).
- **Trường hợp biên khác**: Secret đã có thêm key do người khác thêm tay (ngoài bốn key) thì giữ nguyên các key đó.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Hệ thống PHẢI cung cấp một job Jenkins trong thư mục `infra` để người vận hành bấm chạy tay; job KHÔNG ĐƯỢC tự chạy theo lịch hoặc theo commit. *(Liên quan: US-001, AC-001)*
- **FR-002** `[P1]`: Hệ thống PHẢI đọc bốn mật khẩu từ OpenBao (secret `postgres`: `admin_password`, `hnx_db_password`, `aspnetidentity_db_password`, `agentdb_password`) và đưa vào Secret `postgres-secret` với bốn key tương ứng `POSTGRES_PASSWORD`, `HNX_DB_PASSWORD`, `AUTH_DB_PASSWORD`, `AGENT_DB_PASSWORD`. *(Liên quan: US-001, AC-001, AC-003)*
- **FR-003** `[P1]`: Hệ thống PHẢI mặc định chạy ở chế độ chỉ kiểm tra và chỉ ghi vào cụm khi người vận hành chủ động bật ghi. *(Liên quan: US-001, US-003, AC-007)*
- **FR-004** `[P1]`: Hệ thống PHẢI từ chối ghi khi bất kỳ mật khẩu nào rỗng hoặc còn là chỗ giữ chỗ, nêu tên các khóa đó và không thay đổi Secret (không ghi một phần). *(Liên quan: US-002, AC-005)*
- **FR-005** `[P1]`: Hệ thống KHÔNG ĐƯỢC tự khởi động lại, tạo lại hoặc xóa bất kỳ Pod hoặc Deployment nào sau khi đồng bộ. *(Liên quan: US-001, US-003, AC-003)*
- **FR-006** `[P1]`: Hệ thống KHÔNG ĐƯỢC để lộ giá trị mật khẩu trong log build, tham số lệnh, tham số job hay cấu hình trong repo. *(Liên quan: US-002, US-003, AC-008)*
- **FR-007** `[P1]`: Hệ thống PHẢI chỉ tạo hoặc cập nhật Secret `postgres-secret`; KHÔNG ĐƯỢC đọc, ghi hay xóa Secret hoặc tài nguyên nào khác trong cụm. *(Liên quan: US-001, AC-003)*
- **FR-008** `[P1]`: Hệ thống PHẢI cho phép chạy lại nhiều lần an toàn và giữ nguyên các key của Secret không thuộc bốn key trên. *(Liên quan: US-001, US-002, AC-002)*
- **FR-009** `[P1]`: Hệ thống PHẢI báo kết quả cuối rõ ràng: đã tạo, đã cập nhật, không đổi, lệch (chế độ kiểm tra) hoặc lỗi kèm nguyên nhân và tên khóa liên quan, không kèm giá trị. *(Liên quan: US-001, US-002, US-003, AC-006, AC-007)*
- **FR-010** `[P1]`: Hệ thống PHẢI thực hiện đồng bộ ngay trong Jenkins, không dựa vào script cài sẵn trên máy chủ host. *(Liên quan: US-001, AC-001)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: OpenBao là nơi giữ giá trị đúng; Secret trong cụm chỉ là bản sao, đồng bộ một chiều OpenBao → cụm, không bao giờ đọc ngược từ cụm về OpenBao.
- **BR-002**: Giá trị chỗ giữ chỗ không bao giờ được đưa vào cụm.
- **BR-003**: Đồng bộ Secret không đổi mật khẩu bên trong database; việc đồng bộ mật khẩu vào database là bước riêng (`postgres-bootstrap`) do người vận hành chạy.
- **BR-004**: Secret đổi chỉ có hiệu lực với Pod đang chạy sau khi người vận hành chủ động khởi động lại Pod đó.

**Luồng trạng thái**: Không áp dụng — job chạy từng lần, không giữ trạng thái.

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Không áp dụng | Không áp dụng | Không áp dụng | Không áp dụng |

---

## 9. Thực thể dữ liệu

- **Secret nguồn**: Bốn mật khẩu của PostgreSQL ở OpenBao (secret `postgres`); nguồn giá trị đúng.
- **Secret đích**: `postgres-secret` trong cụm; bản sao bốn mật khẩu mà Pod `postgres` và quy trình tạo database đọc.
- **Job đồng bộ**: Thao tác chạy tay của người vận hành, có hai chế độ (kiểm tra, ghi).
- **Người vận hành**: Người duy nhất bấm job và quyết định bật ghi hoặc khởi động lại Pod.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Người vận hành đã đăng nhập Jenkins; chỉ người này chạy được job và bật ghi.
- **Ai bị chặn**: Người dùng ẩn danh; service khác trong hạ tầng không được dùng job này để đọc hay ghi mật khẩu.
- **Dữ liệu nhạy cảm**: Có — mật khẩu của tài khoản quản trị và tài khoản từng service trên PostgreSQL.
- **SEC-001**: Hệ thống PHẢI kiểm tra quyền và phạm vi dữ liệu trước khi thực hiện thao tác.
- **SEC-002**: Quyền của job PHẢI ở mức tối thiểu: chỉ đọc đúng secret `postgres` ở OpenBao và chỉ tạo/cập nhật đúng Secret `postgres-secret` trong cụm; không có quyền quản trị cụm hay xóa dữ liệu.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có, ở mức vận hành — lịch sử build Jenkins ghi Ai chạy, Khi nào, chế độ (kiểm tra hay ghi) và Kết quả cùng tên khóa liên quan; không ghi giá trị mật khẩu. Không cần lưu dữ liệu trước/sau.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Một lần chạy PHẢI hoàn tất hoặc báo lỗi trong vòng 5 phút.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Sau lần chạy ghi đầu tiên với giá trị thật, 4/4 key có trong Secret và Pod `postgres` hết lỗi thiếu Secret mà người vận hành không nhập tay mật khẩu nào.
- **SC-002**: 0 mật khẩu xuất hiện trong log build, cấu hình job và repo, xác nhận bằng quét sau khi chạy.
- **SC-003**: 100% lần chạy khi có giá trị rỗng hoặc chỗ giữ chỗ bị từ chối và Secret trong cụm giữ nguyên.
- **SC-004**: Chạy lại lần hai với cùng giá trị không đổi dữ liệu Secret và báo "không đổi".
- **SC-005**: Chạy chế độ kiểm tra không thay đổi bất cứ thứ gì trong cụm (dữ liệu Secret trước và sau giống nhau).

---

## 14. Giả định & Ràng buộc

- **Giả định**: OpenBao đã mở khóa và secret `postgres` đã có đủ bốn khóa với giá trị thật điền qua quy trình `openbao-sync` và giao diện OpenBao hiện có.
- **Giả định**: Cụm k3s một node đang chạy, Deployment `postgres` đã được Argo CD áp (spec `000044`); Secret nằm cùng namespace mặc định của Deployment.
- **Giả định**: Khi Secret xuất hiện, cụm tự thử lại khởi động Pod đang lỗi nên không cần job khởi động lại Pod.
- **Giả định**: Jenkins hiện chưa có đường truy cập vào cụm và chưa đọc OpenBao ở cấp pipeline; việc bổ sung thuộc `plan.md`.
- **Ràng buộc**: Xử lý trong Jenkins, không dùng script cài sẵn trên máy chủ host (quyết định của người vận hành).
- **Ràng buộc**: Server chỉ 3,8 GiB RAM, không swap; không thêm thành phần chạy thường trực, job chỉ chạy khi được bấm.
- **Ràng buộc**: Mật khẩu không ghi vào repo, không đặt trong tham số lệnh.

---

## 15. Ngoài phạm vi

- Các secret khác (`jwt`, `auth`, gateway, agent...); bổ sung sau theo cùng cách.
- Tự đồng bộ liên tục hoặc theo lịch (ví dụ dùng External Secrets Operator).
- Tự chạy `postgres-bootstrap` hay đổi mật khẩu bên trong database.
- Tự khởi động lại Pod hoặc Deployment sau khi Secret đổi.
- Xoay vòng mật khẩu định kỳ, sao lưu Secret.
- Thay đổi quy trình `openbao-sync` hiện có hoặc cách điền giá trị ở OpenBao.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|--------|----------|----------|----------------------|
| Jenkins nắm quyền đọc OpenBao và ghi Secret trong cụm, nếu Jenkins bị chiếm thì lộ mật khẩu | Thấp | Cao | SEC-002: quyền tối thiểu, một Secret, chạy tay, không giữ giá trị ngoài lúc chạy |
| Mật khẩu lộ trong log dưới dạng đã mã hóa đơn giản | Trung | Cao | FR-006 và AC-008, SC-002: quét log sau khi chạy |
| Người vận hành bật ghi khi OpenBao chứa giá trị sai (không phải giữ chỗ) | Trung | Trung | Chế độ kiểm tra mặc định, ghi chỉ khi chủ động bật, lịch sử build |
| Secret đổi nhưng Pod hoặc database vẫn dùng mật khẩu cũ | Trung | Trung | BR-003, BR-004 và hướng dẫn vận hành: khởi động lại Pod và chạy `postgres-bootstrap` là bước riêng |
| Cần bổ sung công cụ và quyền cho Jenkins nên phải tạo lại Jenkins, gián đoạn CI ngắn | Trung | Thấp | Làm lúc rảnh, sao lưu dữ liệu Jenkins trước (chi tiết ở `plan.md`) |

---

## 17. Phụ thuộc

- OpenBao đã mở khóa; job `infra/openbao-sync` đã tạo đủ khóa của secret `postgres`.
- Spec `000044-postgres-database-deployment`: hợp đồng tên Secret `postgres-secret` và bốn key.
- Jenkins hiện hữu với thư mục `infra`.
- Cụm k3s một node trên server mới và Argo CD đang đồng bộ manifest `postgres`.

---

## 18. Câu hỏi mở

- Không có — phạm vi (chỉ `postgres`, chạy tay, mặc định kiểm tra, không tự restart, xử lý trong Jenkins) đã được người vận hành chốt.

---

## Clarifications

<!-- Do /speckit-clarify quản lý (`### Session YYYY-MM-DD` -> `- Q: ... → A: ...`). Khi trả lời xong mục ở §18, thay marker bằng `[ĐÃ LÀM RÕ → Clarifications / Session YYYY-MM-DD]`. -->

---

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

<!-- Chi tiết 16 tiêu chí chất lượng được chấm tại checklists/requirements.md (tránh lặp lại tại đây). -->

- [x] Quality gate tại `checklists/requirements.md` đạt `Pass` hoặc `Pass có điều kiện`.
- [x] Mọi câu hỏi mở chặn phạm vi/dữ liệu/bảo mật tại §18 đã được giải quyết hoặc ghi nhận ngoại lệ.
- [x] Đánh giá tác động tài liệu nghiệp vụ (§20) đã hoàn tất (không còn `CHƯA ĐÁNH GIÁ`).

---

## 20. Đánh giá tác động tài liệu nghiệp vụ

<!-- Gate bắt buộc do /speckit-docbiz cập nhật sau lần sửa cuối của spec.md và trước /speckit-plan. -->

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: Tính năng chỉ là hạ tầng vận hành (§1, §3, §15): thêm một job Jenkins đưa mật khẩu PostgreSQL từ OpenBao vào Secret của cụm. Các quy tắc BR-001..BR-004 và thực thể ở §9 là quy tắc và thực thể kỹ thuật vận hành, không đổi luồng nghiệp vụ, vai trò, quy tắc hay thực thể nghiệp vụ đã được tài liệu hóa. Quét `docs/business/` (kể cả `business-docs-index.md`) không có tài liệu nào nói về OpenBao, Jenkins, k3s hay Secret; hai kết quả khớp từ "hạ tầng" (`04-database-clearing-settlement.md`, `07-agent-service-restructure.md`) nói về phạm vi khác, không liên quan. Cập nhật `docs/architecture/system-map.md` hoặc README vận hành (nếu cần) thuộc giai đoạn `/speckit-plan`, không thuộc tài liệu nghiệp vụ.
- **Tài liệu đã cập nhật**: Không áp dụng
