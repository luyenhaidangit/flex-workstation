# Đặc tả tính năng: Cải tiến luồng Speckit

**Branch**: `000054-improve-speckit-flow`  
**Ngày tạo**: 2026-12-25  
**Chế độ Spec**: Compact  
**Trạng thái**: Hoàn thành  
**Ngày reconcile cuối**: 2026-12-25 — không đổi; kiểm thử: pass  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Rà soát toàn bộ luồng Speckit và cải tiến để làm việc nhanh hơn, ít vòng lặp và ít bị dẫn sai bước hơn.

<!-- Spec Compact: chỉ WHY + WHAT, giữ dưới ~10.000 ký tự. Giữ đủ §1–§20; mục không liên quan ghi đúng một dòng "Không áp dụng — <lý do>". Mỗi ý viết một lần, mục sau trỏ ID thay vì chép lại. -->

## 1. Bối cảnh & vấn đề

Rà soát ngày 2026-12-25 trên bộ lệnh, công cụ kiểm tra và 9 feature gần nhất cho thấy hai nhóm vấn đề.

**Dẫn sai hoặc báo muộn** (đã tái hiện trên bản sao):

- **PH-01**: Khi bắt đầu converge, công cụ chỉ trả cảnh báo và bỏ qua lỗi của plan/tasks. Người dùng chỉ thấy lỗi ở bước kiểm tra trước khi đóng, sau khi đã tốn công dò gap.
- **PH-02**: Lệnh xem trạng thái gợi ý bước kế tiếp theo việc file có tồn tại. Plan còn nguyên mẫu trống vẫn được gợi ý chuyển sang implement.
- **PH-03**: Kiểm tra spec không báo mục checklist `Fail` chưa duyệt, trong khi bước lập plan lại từ chối chính mục đó.
- **PH-04**: Tham số gõ sai bị bỏ qua im lặng; chế độ spec gõ sai (`compactt`) vẫn tạo feature.

**Tốn thời gian và ngữ cảnh**:

- **PH-05**: 3/4 feature đã đóng theo luồng hiện tại phải quay lại implement sau converge (000045, 000047: 1 vòng; 000050: 2 vòng). Mỗi vòng cần thêm hai lần gọi lệnh và nạp lại ngữ cảnh.
- **PH-06**: Cả 4 feature `Compact` đã có đủ artifact đều vượt cả ba ngưỡng độ dài (plan 20.000–25.200 ký tự so với 14.000). Mẫu Compact mới chưa được kiểm chứng qua trọn một feature.
- **PH-07**: Hướng dẫn của 8 lệnh chính dài khoảng 85.300 byte, có đoạn lặp giữa các lệnh và bước chung chung.
- **PH-08**: 6 feature đang mở, có bản nháp không đổi từ 2026-11-28, nhưng trạng thái không cho biết feature nào bị bỏ quên. Mở từ 2 feature thì máy mới buộc phải chỉ định feature.
- **PH-09**: Khi đóng feature, báo cáo ghi "sẵn sàng mở PR" nhưng không cho biết repo nào còn thay đổi chưa commit.

## 2. Mục tiêu

- **MT-001**: Mọi gợi ý bước kế tiếp đều chạy được ngay, không bị bước sau từ chối vì lỗi đã có thể biết trước.
- **MT-002**: Giảm số lần gọi lệnh và lượng ngữ cảnh phải nạp để đưa một feature từ spec tới đóng.

## 3. Phạm vi MVP

- **MVP-001**: Báo lỗi sớm và gợi ý đúng bước (PH-01 đến PH-04).
- **MVP-002**: Rút vòng converge ↔ implement cho gap nhỏ (PH-05).
- **MVP-003**: Giảm độ dài hướng dẫn và artifact Compact (PH-06, PH-07).
- **MVP-004**: Nhận biết feature bị bỏ quên và thay đổi chưa commit (PH-08, PH-09).

## 4. Người dùng & Bối cảnh

Thành viên nhóm Flex điều khiển Speckit qua Claude Code, Codex hoặc Antigravity; AI agent là bên thực thi lệnh.

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Được dẫn đúng bước và biết lỗi sớm (Ưu tiên: P1)

Người dùng xem trạng thái hoặc gọi một lệnh và nhận ngay lỗi cần xử lý. Test độc lập bằng feature mẫu có từng loại lỗi.

1. **AC-001**: **Cho trước** plan hoặc tasks có lỗi kiểm tra, **Khi** gọi converge, **Thì** lệnh dừng trước khi dò gap, nêu mọi lỗi và lệnh khắc phục.
2. **AC-002**: **Cho trước** plan còn mẫu chưa điền, **Khi** xem trạng thái, **Thì** bước gợi ý là lập plan.
3. **AC-003**: **Cho trước** checklist yêu cầu còn mục `Fail` chưa duyệt, **Khi** kiểm tra spec, **Thì** kết quả không đạt và nêu mục đó.
4. **AC-004**: **Cho trước** tham số không tồn tại hoặc chế độ spec sai, **Khi** chạy công cụ, **Thì** công cụ từ chối, nêu giá trị hợp lệ và không tạo file.

### US-002 — Xử lý gap nhỏ trong một lượt (Ưu tiên: P2)

Người dùng yêu cầu sửa luôn gap nhỏ ngay khi gọi converge. Test độc lập bằng feature có một gap nhỏ.

1. **AC-005**: **Cho trước** người dùng đã yêu cầu sửa luôn và mọi gap đều nhỏ (BR-002), **Khi** converge dò xong, **Thì** gap được ghi thành task, sửa, kiểm thử, dò lại và đóng trong cùng lượt nếu đủ điều kiện.
2. **AC-006**: **Cho trước** người dùng không yêu cầu, **Khi** converge thấy gap, **Thì** hành vi như hiện tại: chỉ ghi task rồi dừng.
3. **AC-007**: **Cho trước** có gap không nhỏ, hoặc còn gap hay kiểm thử lỗi sau một lượt sửa, **Khi** converge xử lý, **Thì** lệnh dừng, giữ trạng thái đang triển khai và báo phần còn lại.

### US-003 — Làm việc với ít ngữ cảnh hơn (Ưu tiên: P2)

Test độc lập bằng đo độ dài và chạy bộ kiểm tra.

1. **AC-008**: **Cho trước** hướng dẫn đã rút gọn, **Khi** đối chiếu với bản cũ, **Thì** mọi điểm dừng, gate và quy tắc bắt buộc vẫn còn.
2. **AC-009**: **Cho trước** artifact Compact vượt ngưỡng, **Khi** lệnh tạo ra nó kết thúc, **Thì** artifact đã được rút gọn, hoặc báo cáo nêu lý do vượt kèm đề xuất (đổi sang Full, tách feature hoặc giữ nguyên).

### US-004 — Dọn feature và biết việc còn lại (Ưu tiên: P3)

Test độc lập bằng feature mẫu cũ và một repo có thay đổi chưa commit.

1. **AC-010**: **Cho trước** feature đang mở không đổi quá 14 ngày, **Khi** xem trạng thái, **Thì** thấy ngày thay đổi cuối và dấu hiệu bị bỏ quên.
2. **AC-011**: **Cho trước** người dùng quyết định ngừng một feature, **Khi** yêu cầu lưu trữ kèm lý do, **Thì** feature chuyển `Lưu trữ`, giữ nguyên nội dung và rời danh sách đang mở.
3. **AC-012**: **Cho trước** repo trong phạm vi sửa còn thay đổi chưa commit, **Khi** đóng feature, **Thì** báo cáo liệt kê các repo đó và không tự commit.

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- Lưu trữ lại feature đã đóng: báo trạng thái hiện tại, không ghi đè.
- Không xác định được ngày thay đổi cuối hoặc repo chưa có trên máy: ghi "chưa xác định", không làm lệnh thất bại.
- Spec cũ chưa có §20 vẫn chỉ bị cảnh báo khi converge, như hiện tại.

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Converge PHẢI dừng trước khi dò gap khi plan hoặc tasks có lỗi kiểm tra. *(US-001, AC-001)*
- **FR-002** `[P1]`: Gợi ý bước kế tiếp PHẢI dựa trên kết quả kiểm tra nội dung, không chỉ sự tồn tại của file. *(US-001, AC-002)*
- **FR-003** `[P1]`: Kiểm tra spec PHẢI dùng cùng điều kiện checklist với bước lập plan. *(US-001, AC-003)*
- **FR-004** `[P1]`: Công cụ PHẢI từ chối tham số lạ và chế độ spec ngoài `Compact`/`Full` trước khi ghi file. *(US-001, AC-004)*
- **FR-005** `[P2]`: Converge PHẢI cho phép sửa gap nhỏ trong cùng lượt khi người dùng yêu cầu rõ lúc gọi lệnh, tối đa một lượt sửa. *(US-002, AC-005, AC-007)*
- **FR-006** `[P2]`: Khi không có yêu cầu đó, converge KHÔNG ĐƯỢC sửa code. *(US-002, AC-006)*
- **FR-007** `[P2]`: Hướng dẫn các lệnh PHẢI được rút gọn bằng cách bỏ phần lặp và chung chung, giữ nguyên điểm dừng, gate và quy tắc bắt buộc. *(US-003, AC-008)*
- **FR-008** `[P2]`: Lệnh sinh artifact Compact PHẢI xử lý phần vượt ngưỡng trước khi báo hoàn tất. *(US-003, AC-009)*
- **FR-009** `[P3]`: Trạng thái PHẢI hiển thị ngày thay đổi cuối và đánh dấu feature bị bỏ quên. *(US-004, AC-010)*
- **FR-010** `[P3]`: Người dùng PHẢI lưu trữ được feature kèm lý do bằng một thao tác. *(US-004, AC-011)*
- **FR-011** `[P3]`: Báo cáo đóng feature PHẢI liệt kê repo trong phạm vi sửa còn thay đổi chưa commit. *(US-004, AC-012)*

## 8. Quy tắc nghiệp vụ

- **BR-001**: Mỗi lệnh Speckit vẫn do người dùng chủ động gọi; yêu cầu ở FR-005 chỉ có hiệu lực cho đúng lần gọi đó.
- **BR-002**: Lượt converge chỉ có gap nhỏ khi có tối đa 3 gap, không gap nào ở mức CRITICAL, và việc sửa không đổi spec, plan, dữ liệu, contract hay phân quyền, cũng không cần thao tác vận hành.
- **BR-003**: Chỉ người dùng quyết định lưu trữ feature; công cụ chỉ nhắc.

## 9. Thực thể dữ liệu

- **Feature**: đơn vị công việc có trạng thái, tiến độ và ngày thay đổi cuối.
- **Gap**: phần chênh giữa ý định và code, có mức độ và nguồn yêu cầu.

## 10. Phân quyền & Bảo mật

- **SEC-001**: Cải tiến KHÔNG ĐƯỢC nới quyền commit, push, deploy hoặc chạy task `[OPS]` hiện có.

## 11. Audit & Lịch sử thay đổi

Lưu trữ ghi ngày và lý do trong spec. Gap sửa trong cùng lượt vẫn để lại task đã đánh dấu xong.

## 12. Yêu cầu phi chức năng

- **NFR-001**: Hành vi giống nhau trên Windows và Linux, và trên cả ba runtime.
- **NFR-002**: Feature đang mở tiếp tục dùng được mà không phải sửa tay artifact cũ.

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Cả 4 lỗi PH-01 đến PH-04 có kiểm thử tự động tái hiện và đều đạt.
- **SC-002**: Feature chỉ có gap nhỏ được đóng với 1 lần gọi converge, thay vì tối thiểu 3 lần gọi lệnh.
- **SC-003**: Tổng độ dài hướng dẫn của 8 lệnh chính giảm ít nhất 20% (từ khoảng 85.300 xuống tối đa 68.200 byte), kể cả phần chuyển sang file bắt buộc đọc.
- **SC-004**: Feature Compact đầu tiên sau cải tiến có đủ ba artifact trong ngưỡng, hoặc có lý do vượt được ghi lại.

## 14. Giả định & Ràng buộc

- Chọn cách "sửa luôn khi được yêu cầu" (FR-005) thay vì tự động sửa, để giữ nguyên tắc gate hiện có.
- Các ngưỡng 3 gap, 14 ngày và 20% là đề xuất ban đầu, chưa có số liệu dài hạn.
- Tài liệu Speckit và kiểm thử được cập nhật cùng thay đổi.

## 15. Ngoài phạm vi

- Lệnh chạy tự động toàn bộ vòng đời.
- Xóa bộ script PowerShell cũ (1.161 dòng, các lệnh không gọi tới, đang giữ có chủ đích để tương thích).
- Sửa nội dung hoặc tự lưu trữ các feature đang mở.
- Đổi mã nguồn repo con.

## 16. Rủi ro

- Rút gọn làm mất quy tắc: đối chiếu từng gate trước và sau (AC-008).
- Agent tự chấm phần vừa sửa: phải chạy kiểm thử và dò lại trước khi đóng (AC-005).
- Kiểm tra chặt hơn chặn feature cũ: chạy thử trên mọi feature đang mở (NFR-002).

## 17. Phụ thuộc

Không áp dụng — chỉ thay đổi trong workstation.

## 18. Câu hỏi mở

- Không có

## Clarifications

<!-- Do /speckit-clarify quản lý. -->

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

Điều kiện chuyển sang plan do `speckit-cli.js setup-plan` kiểm: `checklists/requirements.md` không còn mục mở, §18 không còn `CẦN LÀM RÕ`, §20 đã đánh giá.

## 20. Đánh giá tác động tài liệu nghiệp vụ

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: §3 và §7 chỉ đổi công cụ làm việc nội bộ, không đổi luồng, vai trò hay quy tắc nghiệp vụ FlexSim.
- **Tài liệu đã cập nhật**: Không áp dụng
