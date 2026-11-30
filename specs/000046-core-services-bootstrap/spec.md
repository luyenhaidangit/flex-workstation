# Đặc tả tính năng: Triển khai bộ dịch vụ nền tảng cơ bản (giao diện web, cổng API, xác thực)

**Branch**: `000046-core-services-bootstrap`  
**Ngày tạo**: 2026-11-29  
**Chế độ Spec**: Full  
**Trạng thái**: Đang triển khai  
**Ngày reconcile cuối**: Chưa reconcile  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Triển khai các service cơ bản như giao diện web (FE), cổng API (API gateway) và dịch vụ xác thực (auth service) để chạy được cùng nhau như một bộ.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
Ba thành phần nền tảng của Flex (giao diện web, cổng API, dịch vụ xác thực) hiện tồn tại như các dự án riêng lẻ nhưng chưa được đưa vào chạy cùng nhau như một bộ hoàn chỉnh: chưa được triển khai lên nền tảng chạy ứng dụng chung của Flex (cụm k8s, manifest mới khởi tạo và chưa có workload ứng dụng), nên chưa có cách nhất quán để khởi động, kiểm tra và sử dụng cả bộ. Nếu thiếu bộ nền tảng này, các dịch vụ nghiệp vụ phía sau (đại lý AI, sàn giao dịch, hệ thống…) không có điểm vào chung và không có cơ chế đăng nhập thống nhất để dựa vào.

**Tổng quan tính năng**:
Đưa ba dịch vụ nền tảng vào trạng thái chạy được cùng nhau trong môi trường Flex: người dùng mở giao diện web, đăng nhập, và các yêu cầu đi qua một cổng API duy nhất tới dịch vụ xác thực. Kết quả là "xương sống" tối thiểu để các dịch vụ nghiệp vụ khác gắn vào sau này, dành cho người vận hành/nhà phát triển Flex và người dùng cuối của hệ thống.

---

## 2. Mục tiêu

- **MT-001**: Người dùng hợp lệ đăng nhập thành công từ giao diện web và truy cập được khu vực yêu cầu đăng nhập, mà mọi yêu cầu đều đi qua một điểm vào API duy nhất.
- **MT-002**: Người vận hành khởi động, kiểm tra tình trạng và dừng cả bộ ba dịch vụ bằng quy trình thống nhất, lặp lại được trên môi trường mới mà không cần thao tác thủ công ngoài tài liệu.
- **MT-003**: Các dịch vụ nghiệp vụ hiện có hoặc sắp có có thể gắn thêm vào cổng API mà không phải thay đổi cách người dùng đăng nhập.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Giao diện web truy cập được từ trình duyệt, có trang đăng nhập, chức năng đăng xuất và điều hướng bảo vệ khu vực cần đăng nhập.
- **MVP-002**: Cổng API là điểm vào duy nhất cho các yêu cầu từ giao diện web, chuyển tiếp đúng tới dịch vụ xác thực và báo tình trạng sức khỏe.
- **MVP-003**: Dịch vụ xác thực cho phép đăng nhập bằng tên đăng nhập/mật khẩu, cấp phiên làm việc và cho phép cổng API xác minh phiên đó.
- **MVP-004**: Quy trình khởi động/dừng/kiểm tra tình trạng cả bộ ba dịch vụ, có tài liệu hướng dẫn, chạy được trên nền tảng chạy ứng dụng chung (k8s) của Flex.
- **MVP-005**: Có một tài khoản quản trị đầu tiên do người vận hành đặt khi triển khai (mật khẩu lấy từ nơi quản lý bí mật, không nằm trong kho mã) để đăng nhập và kiểm thử luồng đăng nhập.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người dùng cuối của hệ thống Flex (đăng nhập và dùng giao diện web); người vận hành/nhà phát triển Flex (khởi động và kiểm tra bộ dịch vụ).
- **Bối cảnh sử dụng**: Triển khai môi trường mới hoặc làm mới môi trường đích; kiểm thử đăng nhập đầu-cuối trước khi gắn dịch vụ nghiệp vụ khác.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Người dùng cuối là người dùng nghiệp vụ; người vận hành là kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Đăng nhập từ giao diện web (Ưu tiên: P1)

Người dùng mở giao diện web, nhập tên đăng nhập và mật khẩu hợp lệ, được vào khu vực chính; khi chưa đăng nhập mà mở trang cần quyền thì được đưa về trang đăng nhập.

- **Lý do ưu tiên**: Đây là giá trị cốt lõi chứng minh cả ba dịch vụ phối hợp đúng.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-004, FR-005
- **Test độc lập**: Dùng tài khoản quản trị đầu tiên đăng nhập từ trình duyệt trên môi trường đích đã triển khai sạch.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** bộ ba dịch vụ đang chạy và tài khoản hợp lệ, **Khi** người dùng đăng nhập từ giao diện web, **Thì** người dùng vào được khu vực chính và các yêu cầu sau đó mang phiên hợp lệ.
2. **AC-002**: **Cho trước** người dùng chưa đăng nhập, **Khi** mở một trang cần đăng nhập, **Thì** được chuyển về trang đăng nhập.
3. **AC-003**: **Cho trước** thông tin đăng nhập sai, **Khi** gửi đăng nhập, **Thì** hiển thị thông báo chung không tiết lộ sai tên đăng nhập hay mật khẩu và không cấp phiên.
4. **AC-010**: **Cho trước** người dùng đã đăng nhập, **Khi** bấm đăng xuất, **Thì** giao diện kết thúc phiên, đưa người dùng về trang đăng nhập và các trang cần đăng nhập không còn truy cập được nếu không đăng nhập lại.

### US-002 — Mọi yêu cầu đi qua một cổng API (Ưu tiên: P1)

Giao diện web chỉ gọi một địa chỉ API duy nhất; cổng API chuyển tiếp yêu cầu tới đúng dịch vụ và chặn yêu cầu cần đăng nhập nhưng không có phiên hợp lệ.

- **Lý do ưu tiên**: Cổng API là điểm vào chung để các dịch vụ khác gắn vào.
- **Liên quan yêu cầu**: FR-006, FR-007, FR-008
- **Test độc lập**: Gọi cổng API với phiên hợp lệ, không có phiên và phiên hết hạn.

**Acceptance Criteria**:
1. **AC-004**: **Cho trước** cổng API đang chạy, **Khi** gọi chức năng đăng nhập qua cổng, **Thì** nhận được kết quả từ dịch vụ xác thực như khi gọi trực tiếp.
2. **AC-005**: **Cho trước** yêu cầu tới chức năng cần đăng nhập, **Khi** không có phiên hoặc phiên hết hạn/không hợp lệ, **Thì** cổng từ chối với mã báo chưa xác thực và không chuyển tiếp tới dịch vụ phía sau.
3. **AC-006**: **Cho trước** dịch vụ xác thực tạm ngừng, **Khi** gọi qua cổng, **Thì** cổng trả lỗi dịch vụ không khả dụng dễ hiểu thay vì treo vô hạn.

### US-003 — Khởi động và kiểm tra cả bộ dịch vụ (Ưu tiên: P2)

Người vận hành khởi động ba dịch vụ bằng một quy trình, xem được dịch vụ nào khỏe/không khỏe và dừng chúng khi cần.

- **Lý do ưu tiên**: Giúp dựng và khôi phục môi trường nhanh, ít sai sót.
- **Liên quan yêu cầu**: FR-009, FR-010, FR-011
- **Test độc lập**: Triển khai lên môi trường đích sạch chỉ theo tài liệu.

**Acceptance Criteria**:
1. **AC-007**: **Cho trước** môi trường đích có đủ điều kiện tiên quyết trong tài liệu, **Khi** thực hiện quy trình khởi động, **Thì** cả ba dịch vụ lên trạng thái khỏe và có thể đăng nhập được.
2. **AC-008**: **Cho trước** một dịch vụ lỗi, **Khi** kiểm tra tình trạng, **Thì** chỉ rõ dịch vụ nào không khỏe mà không cần đọc nhật ký thủ công.
3. **AC-009**: **Cho trước** bộ dịch vụ đang chạy, **Khi** chạy lại quy trình khởi động, **Thì** kết quả giữ nguyên, không tạo trùng hay mất dữ liệu người dùng.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Môi trường mới chưa có người dùng thì chỉ có tài khoản quản trị đầu tiên do người vận hành đặt khi triển khai; không có tài khoản nào được tạo sẵn trong kho mã.
- **Dữ liệu không hợp lệ**: Tên đăng nhập hoặc mật khẩu để trống/sai định dạng bị từ chối với thông báo rõ ràng ngay trên giao diện.
- **Không có quyền**: Truy cập chức năng cần đăng nhập khi chưa có phiên thì bị từ chối (xem AC-002, AC-005).
- **Lỗi hệ thống / Timeout**: Dịch vụ phía sau không phản hồi thì cổng trả lỗi không khả dụng trong thời gian giới hạn và giao diện hiển thị thông báo thân thiện, không lộ chi tiết nội bộ.
- **Xung đột / Thao tác lặp lại**: Bấm đăng nhập nhiều lần liên tiếp chỉ tạo một phiên hợp lệ cho mỗi lần thành công; khởi động lặp lại bộ dịch vụ là an toàn (AC-009); đăng nhập sai liên tiếp nhiều lần chưa bị làm chậm hay tạm khóa ở MVP (dịch vụ xác thực chưa có chính sách này; xem §15).
- **Trường hợp biên khác**: Phiên hết hạn khi đang dùng giao diện thì người dùng được yêu cầu đăng nhập lại mà không mất ngữ cảnh một cách đột ngột; đồng hồ lệch giữa các dịch vụ không làm phiên hợp lệ bị từ chối oan quá một khoảng dung sai ngắn.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Hệ thống PHẢI cung cấp giao diện web truy cập được từ trình duyệt với trang đăng nhập. *(Liên quan: US-001, AC-001)*
- **FR-002** `[P1]`: Hệ thống PHẢI cho phép người dùng hợp lệ đăng nhập bằng tên đăng nhập và mật khẩu và nhận phiên làm việc có thời hạn. *(Liên quan: US-001, AC-001)*
- **FR-003** `[P1]`: Hệ thống PHẢI chuyển người dùng chưa đăng nhập về trang đăng nhập khi mở trang cần đăng nhập. *(Liên quan: US-001, AC-002)*
- **FR-004** `[P1]`: Hệ thống KHÔNG ĐƯỢC tiết lộ việc sai tên đăng nhập hay sai mật khẩu trong thông báo lỗi đăng nhập. *(Liên quan: US-001, AC-003)*
- **FR-005** `[P1]`: Hệ thống PHẢI cho phép người dùng đăng xuất chủ động và kết thúc phiên hiện tại ở giao diện. Phiên đã cấp có thể vẫn hợp lệ tới khi hết hạn vì thu hồi phiên phía máy chủ nằm ngoài phạm vi (§15). *(Liên quan: US-001, AC-010)*
- **FR-006** `[P1]`: Hệ thống PHẢI cung cấp cổng API là điểm vào duy nhất mà giao diện web dùng để gọi các dịch vụ phía sau. *(Liên quan: US-002, AC-004)*
- **FR-007** `[P1]`: Cổng API PHẢI chuyển tiếp các yêu cầu xác thực tới dịch vụ xác thực và trả kết quả nguyên vẹn về cho người gọi. *(Liên quan: US-002, AC-004)*
- **FR-008** `[P1]`: Cổng API PHẢI từ chối yêu cầu tới chức năng cần đăng nhập khi phiên thiếu, hết hạn hoặc không hợp lệ, và KHÔNG ĐƯỢC chuyển tiếp yêu cầu đó. *(Liên quan: US-002, AC-005, AC-006)*
- **FR-009** `[P2]`: Hệ thống PHẢI cung cấp quy trình khởi động, dừng và khởi động lặp lại an toàn cho cả bộ ba dịch vụ. *(Liên quan: US-003, AC-007, AC-009)*
- **FR-010** `[P2]`: Mỗi dịch vụ PHẢI báo được tình trạng sức khỏe và hệ thống PHẢI cho xem tình trạng tổng hợp của cả bộ. *(Liên quan: US-003, AC-008)*
- **FR-011** `[P2]`: Hệ thống PHẢI có tài liệu hướng dẫn triển khai và vận hành bộ dịch vụ trên môi trường đích đủ để người mới làm theo mà không cần hỏi thêm. *(Liên quan: US-003, AC-007)*
- **FR-012** `[P1]`: Hệ thống KHÔNG ĐƯỢC lưu thông tin bí mật thật (mật khẩu, khóa ký phiên, chuỗi kết nối) trong mã nguồn hoặc tệp cấu hình được đưa vào kho mã. *(Liên quan: US-003, AC-007)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: Chỉ người dùng có thông tin đăng nhập đúng mới được cấp phiên. Ở MVP dịch vụ xác thực chưa có trạng thái hoạt động hay khóa tài khoản để kiểm tra khi đăng nhập; việc này là hạn chế đã chấp nhận (xem §15).
- **BR-002**: Phiên làm việc có thời hạn; hết hạn thì người dùng phải đăng nhập lại.
- **BR-003**: Chức năng nào cần đăng nhập được xác định tại cổng API; chức năng công khai (đăng nhập, kiểm tra sức khỏe) không yêu cầu phiên.
- **BR-004**: Tài khoản đầu tiên do người vận hành đặt khi triển khai, mật khẩu lấy từ nơi quản lý bí mật; không có tài khoản mẫu cố định hay mật khẩu mặc định trong kho mã ở bất kỳ môi trường nào.

**Luồng trạng thái** *(ghi "Không áp dụng" nếu không có máy trạng thái)*:

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Chưa đăng nhập | Đăng nhập đúng | Đã đăng nhập | Thông tin hợp lệ, tài khoản đang hoạt động |
| Chưa đăng nhập | Đăng nhập sai | Chưa đăng nhập | Thông tin không hợp lệ |
| Đã đăng nhập | Đăng xuất | Chưa đăng nhập | Người dùng chủ động đăng xuất |
| Đã đăng nhập | Hết hạn phiên | Chưa đăng nhập | Quá thời hạn phiên |

---

## 9. Thực thể dữ liệu

- **Người dùng**: Người được phép đăng nhập hệ thống; có tên đăng nhập, trạng thái hoạt động và vai trò.
- **Phiên làm việc**: Bằng chứng người dùng đã đăng nhập, có thời hạn, gắn với một người dùng; cổng API dựa vào đó để cho phép hoặc từ chối yêu cầu.
- **Dịch vụ**: Một thành phần trong bộ nền tảng (giao diện web, cổng API, xác thực) có trạng thái sức khỏe quan sát được.
- **Tuyến chuyển tiếp**: Quy tắc ở cổng API cho biết một nhóm chức năng thuộc dịch vụ phía sau nào và có cần đăng nhập hay không.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Người dùng đã đăng nhập dùng khu vực cần đăng nhập; mọi người được dùng trang đăng nhập; người vận hành được khởi động/dừng và xem tình trạng bộ dịch vụ.
- **Ai bị chặn**: Yêu cầu không có phiên hợp lệ tới chức năng cần đăng nhập; truy cập trực tiếp từ bên ngoài vào dịch vụ xác thực mà không qua cổng API.
- **Dữ liệu nhạy cảm**: Có — mật khẩu, khóa ký phiên, thông tin kết nối; không được ghi vào nhật ký hoặc kho mã.
- **SEC-001**: Hệ thống PHẢI kiểm tra quyền và phạm vi dữ liệu trước khi thực hiện thao tác.
- **SEC-002**: Mật khẩu người dùng KHÔNG ĐƯỢC lưu hoặc ghi nhật ký ở dạng đọc được.
- **SEC-003**: Bí mật vận hành PHẢI lấy từ nơi quản lý bí mật chuẩn của hệ thống, không nằm trong tệp được đưa vào kho mã.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có — mỗi lần đăng nhập thành công hoặc thất bại PHẢI ghi lại Ai (tên đăng nhập), Thao tác gì (đăng nhập thành công/thất bại, đăng xuất), Thời điểm, và nguồn truy cập; không ghi mật khẩu hay nội dung phiên. Không cần dữ liệu trước/sau và lý do.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Mọi yêu cầu đi qua cổng API PHẢI có mã định danh để truy vết xuyên suốt qua các dịch vụ.
- **NFR-002**: Dùng chuẩn mặc định hệ thống cho hiệu năng, hiển thị và độ khả dụng; không đặt ngưỡng riêng ở phiên bản đầu.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Người vận hành triển khai cả bộ ba dịch vụ lên môi trường đích sạch và đăng nhập thành công lần đầu chỉ bằng tài liệu trong vòng 30 phút.
- **SC-002**: 100% lần đăng nhập đúng bằng tài khoản quản trị đầu tiên trong kiểm thử chấp nhận đều vào được khu vực chính; 100% lần đăng nhập sai bị từ chối.
- **SC-003**: 100% yêu cầu tới chức năng cần đăng nhập mà không có phiên hợp lệ bị từ chối ở cổng API trong kiểm thử chấp nhận.
- **SC-004**: Sau khi khởi động lại toàn bộ, cả bộ trở lại trạng thái khỏe và đăng nhập được mà không cần can thiệp thủ công bổ sung.
- **SC-005**: Người dùng thấy kết quả đăng nhập (thành công hoặc lỗi) trong vòng 3 giây ở điều kiện mạng nội bộ bình thường.

---

## 14. Giả định & Ràng buộc

- **Giả định**:
  - Môi trường đích của phiên bản này là cụm k8s của Flex trên server Ubuntu mới (chưa production), theo quy ước: dự án app triển khai trong k8s, còn môi trường chung chỉ chạy dịch vụ dùng chung toàn công ty. Server production cũ không thuộc phạm vi.
  - Giao diện web, cổng API và dịch vụ xác thực đã có mã nguồn ở các repo riêng; phạm vi chủ yếu là đưa chúng chạy được cùng nhau và hoàn thiện luồng đăng nhập đầu-cuối, không viết lại từ đầu.
  - Nơi lưu người dùng là PostgreSQL chạy trong cụm; dịch vụ xác thực đã dùng PostgreSQL (đã xác minh trong mã), không còn việc bỏ Oracle trong phạm vi này.
  - Dùng phiên đăng nhập chuẩn theo tên đăng nhập/mật khẩu; đăng nhập một lần (SSO) hay xác thực nhiều lớp (MFA) chưa cần.
  - Dịch vụ dùng chung (reverse proxy/cổng vào, quản lý bí mật, CI/CD, giám sát) do môi trường chung cung cấp; cơ sở dữ liệu người dùng dùng PostgreSQL chạy trong cụm (đã có manifest, chưa triển khai).
- **Ràng buộc**:
  - Ba dịch vụ PHẢI triển khai trong k8s theo quy ước manifest của repo k8s (image có tag cụ thể, bí mật không nằm trong manifest); KHÔNG ĐƯỢC thêm vào tầng ứng dụng của môi trường chung.
  - Các thay đổi nằm ở nhiều repo con, mỗi repo có nhánh và PR riêng.
  - Không đụng tới server production hiện tại trong phạm vi này.

---

## 15. Ngoài phạm vi

- Triển khai lên server production cũ và CI/CD tự động đầy đủ cho cả bộ.
- Chạy bộ dịch vụ bằng Docker Compose trong môi trường chung.
- Đăng nhập một lần (SSO), xác thực nhiều lớp (MFA), đăng ký tự phục vụ, khôi phục mật khẩu.
- Gia hạn phiên không cần đăng nhập lại và thu hồi phiên phía máy chủ (phiên hết hạn thì đăng nhập lại).
- Quản trị người dùng/vai trò nâng cao và phân quyền chi tiết theo chức năng nghiệp vụ.
- Kiểm tra trạng thái hoạt động của tài khoản và khóa tài khoản khi đăng nhập sai liên tiếp (dịch vụ xác thực hiện chưa có).
- Việc gắn các dịch vụ nghiệp vụ khác (đại lý AI, sàn giao dịch…) vào cổng API ngoài đường xác thực.
- Di chuyển dữ liệu người dùng từ hệ cũ.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|--------|----------|----------|----------------------|
| Tài liệu cũ của dịch vụ xác thực còn nhắc Oracle dù mã đã dùng PostgreSQL, dễ gây hiểu nhầm khi vận hành | Thấp | Thấp | Đã xác minh mã dùng PostgreSQL; việc sửa tài liệu cũ ngoài phạm vi, ghi nhận ở `plan.md` |
| Phiên đã đăng xuất vẫn dùng được tới khi hết hạn vì chưa thu hồi phiên phía máy chủ | Trung | Trung | Giữ thời hạn phiên ngắn; ghi rõ là hạn chế đã chấp nhận ở MVP |
| Cấu hình hiện có chứa thông tin bí mật trong tệp nguồn | Trung | Cao | Chuyển sang nơi quản lý bí mật chuẩn; rà soát trước khi đưa vào môi trường chung |
| Địa chỉ gọi API của giao diện web đang trỏ tới nhiều đích khác nhau | Trung | Trung | Thống nhất một điểm vào là cổng API (FR-006) |
| Thay đổi trải dài nhiều repo gây lệch phiên bản giữa các dịch vụ | Trung | Trung | Ghi rõ phạm vi từng repo và thứ tự triển khai trong `repos.md` |
| Cụm k8s và cơ sở dữ liệu người dùng mới ở mức manifest, chưa có workload thật nên có thể lộ vấn đề hạ tầng khi triển khai lần đầu | Trung | Trung | Xác minh PostgreSQL đã chạy rồi triển khai theo thứ tự cơ sở dữ liệu → xác thực → cổng API → giao diện web; kiểm tra sức khỏe từng bước |

---

## 17. Phụ thuộc

- Nền tảng k8s (`flex-k8s`): nơi triển khai ba dịch vụ và cơ sở dữ liệu người dùng.
- Môi trường chung (`flex-environment`): chỉ các dịch vụ dùng chung toàn công ty — reverse proxy/cổng vào, quản lý bí mật, CI/CD.
- Dự án giao diện web (`flex-microfrontend`), cổng API (`flex-api-gateway`), dịch vụ xác thực (`flex-auth-service`).
- Dự án lược đồ dữ liệu dùng chung (`flex-database`) nếu cần dữ liệu người dùng khởi tạo.
- PostgreSQL trong cụm phải đang chạy và đã có database `aspnetidentity` (`specs/000044-postgres-database-deployment`; xác minh ở bước đầu của `tasks.md`); dịch vụ xác thực đã dùng PostgreSQL nên không còn phụ thuộc `specs/000009-auth-postgres-migration`.

---

## 18. Câu hỏi mở

- Không có — môi trường đích, hệ lưu trữ, tài khoản đầu tiên và phạm vi phiên đã được làm rõ ở Clarifications / Session 2026-11-29.

---

## Clarifications

<!-- Do /speckit-clarify quản lý (`### Session YYYY-MM-DD` -> `- Q: ... → A: ...`). Khi trả lời xong mục ở §18, thay marker bằng `[ĐÃ LÀM RÕ → Clarifications / Session YYYY-MM-DD]`. -->

### Session 2026-11-29

- Q: Môi trường đích của phiên bản này là gì? → A: k3s trên server Ubuntu mới (chưa production).
- Q: Dịch vụ xác thực lưu người dùng ở đâu? → A: PostgreSQL trong cụm; phải bỏ Oracle trước hoặc cùng đợt.
- Q: Tài khoản đăng nhập đầu tiên ở môi trường đích được tạo thế nào? → A: Tài khoản quản trị do người vận hành đặt khi triển khai, mật khẩu từ nơi quản lý bí mật.
- Q: Phạm vi quản lý phiên trong MVP? → A: Chỉ đăng xuất chủ động; gia hạn phiên và thu hồi phiên phía máy chủ ngoài phạm vi.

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
- **Căn cứ**: Đánh giá ngày 2026-11-29. §1–§3 và MVP-002/MVP-004 là triển khai kỹ thuật bộ dịch vụ nền tảng lên k8s, không đổi nghiệp vụ FlexSim (thị trường chứng khoán, AI Agent, kho tri thức). Luồng đăng nhập/đăng xuất (§5, §8 BR-001–BR-004, §9) là xác thực chuẩn, chưa có tài liệu nào trong `docs/business/` mô tả; các tài liệu `10-ai-chat-basics.md`, `14-ai-video-knowledge-base.md` chỉ coi "người dùng đã đăng nhập" là điều kiện đầu vào và không bị đổi nghĩa. Chính sách phiên và tài khoản đầu tiên đã được ghi đầy đủ trong spec này nên viết thêm tài liệu nghiệp vụ sẽ chỉ lặp lại spec.
- **Tài liệu đã cập nhật**: Không áp dụng
