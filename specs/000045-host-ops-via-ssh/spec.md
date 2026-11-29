# Đặc tả tính năng: Vận hành Host Ubuntu qua SSH thay cho nsenter

**Branch**: `000045-host-ops-via-ssh`  
**Ngày tạo**: 2026-11-29  
**Chế độ Spec**: Compact  
**Trạng thái**: Hoàn thành  
**Ngày reconcile cuối**: 2026-11-29 — đã cập nhật  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Job Jenkins `infra/host-bootstrap` hiện chạm vào máy chủ Ubuntu bằng cách chui thẳng vào tiến trình gốc của host với quyền root; cần chuyển sang đăng nhập SSH có kiểm soát để an toàn và đúng chuẩn production.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

**Vấn đề cần giải quyết**:
Job `infra/host-bootstrap` (kiểm tra RAM, Swap, ổ đĩa, dọn cache Docker, kiểm tra sức khoẻ nền tảng) hiện thao tác lên máy chủ Ubuntu bằng cách đứng trong container Jenkins rồi nhảy thẳng vào không gian tiến trình gốc của host, với toàn quyền root trên máy. Cách này:

- cấp cho một job tự động quyền root không giới hạn trên toàn bộ máy chủ, dù phần lớn các Stage chỉ cần đọc thông tin;
- không để lại dấu vết đăng nhập theo cách một quản trị viên hệ thống quen đọc (không có phiên đăng nhập, không gắn với một tài khoản định danh);
- không theo quy ước vận hành production thông thường, nơi mọi thao tác từ xa lên máy chủ đi qua kênh đăng nhập có xác thực và tài khoản được phân quyền tối thiểu.

Nếu job hoặc Jenkins bị lạm dụng, kẻ tấn công đạt được quyền kiểm soát hoàn toàn máy chủ chỉ qua một job hạ tầng.

**Tổng quan tính năng**:
Chuyển toàn bộ thao tác của job `infra/host-bootstrap` lên Host Ubuntu sang kênh đăng nhập SSH bằng một tài khoản chuyên dụng, không phải root, chỉ được cấp đúng quyền cần cho các Stage hiện có. Hành vi quan sát được của job (các Stage, kết quả kiểm tra, tham số `APPLY_SWAP` và `PRUNE_DOCKER`, lịch chạy hằng ngày) giữ nguyên; thay đổi nằm ở cách job truy cập máy chủ. Dành cho quản trị viên hạ tầng duy nhất của Flex, người vận hành server production và server Ubuntu đang dựng.

---

## 2. Mục tiêu

- **MT-001**: Job `infra/host-bootstrap` không còn dùng cơ chế chui vào tiến trình gốc của host với quyền root; mọi thao tác lên host đi qua phiên SSH của một tài khoản chuyên dụng không phải root.
- **MT-002**: Kết quả của từng Stage trên server Ubuntu đang dựng sau chuyển đổi tương đương trước chuyển đổi, nên quản trị viên không phải thay đổi cách đọc báo cáo hay cách bấm tham số.
- **MT-003**: Mỗi lần job truy cập host để lại dấu vết đăng nhập định danh trên host, đối chiếu được với lần chạy Jenkins.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Tất cả 6 hành động hiện có của job (`memory`, `swap-check`, `swap-apply`, `disk-check`, `disk-prune`, `health`) chạy được qua SSH và cho kết quả tương đương hiện tại.
- **MVP-002**: Một tài khoản chuyên dụng trên host, không phải root, chỉ được nâng quyền cho đúng ba việc: thiết lập Swap, cập nhật mã nguồn bản clone repo trên host (`git pull`) và đọc trạng thái node k3s (chỉ đọc); không có quyền shell root tự do.
- **MVP-005**: Job có một Stage cập nhật mã nguồn bản clone trên host (`git pull`) ở mỗi lần chạy, để thao tác ghi trên host luôn dùng mã mới nhất của `main`.
- **MVP-003**: Thông tin đăng nhập SSH của job được lưu ở kho bí mật đã dùng cho Jenkins, không nằm trong repo hay log.
- **MVP-004**: Hướng dẫn thiết lập tài khoản và khoá SSH một lần cho server mới, cùng cách quay lui về cơ chế cũ nếu chuyển đổi lỗi.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Quản trị viên hạ tầng Flex (solo project, một người vận hành).
- **Bối cảnh sử dụng**: Bấm `Build with Parameters` khi cần bật Swap hoặc dọn cache Docker; job cũng tự chạy lúc 02:00 hằng ngày ở chế độ chỉ kiểm tra; dùng cho server production và server Ubuntu đang dựng.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Kiểm tra sức khoẻ host hằng ngày không cần quyền root (Ưu tiên: P1)

Quản trị viên để job chạy theo lịch hằng ngày. Job đăng nhập vào host bằng tài khoản chuyên dụng, thu thập RAM, Swap, ổ đĩa, tình trạng container và k3s, rồi báo kết quả như trước đây mà không cần quyền root.

- **Lý do ưu tiên**: Đây là phần chạy thường xuyên nhất và chỉ đọc; chuyển phần này sang SSH đã loại bỏ phần lớn bề mặt rủi ro.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-006
- **Test độc lập**: Chạy job ở chế độ mặc định và so sánh báo cáo từng Stage với lần chạy ngay trước khi chuyển đổi.

**Acceptance Criteria**:
1. **AC-001**: **Cho trước** tài khoản và khoá SSH chuyên dụng đã được thiết lập trên host, **Khi** chạy job ở chế độ mặc định, **Thì** cả 4 Stage báo cáo thông tin thật của host và kết quả (OK / cảnh báo) giống với kết quả trước chuyển đổi.
2. **AC-002**: **Cho trước** job chạy xong, **Khi** quản trị viên xem nhật ký đăng nhập trên host, **Thì** thấy phiên đăng nhập của tài khoản chuyên dụng (không phải root) trùng thời điểm với lần chạy job.
3. **AC-003**: **Cho trước** job ở chế độ mặc định, **Khi** job chạy, **Thì** mọi thao tác trên host chạy với quyền không phải root, trừ lệnh cập nhật bản clone (`git pull`) và lệnh đọc trạng thái node k3s đã khai báo (lệnh k3s chỉ phát sinh khi k3s đã cài).

### US-002 — Bật Swap và dọn cache theo yêu cầu với quyền tối thiểu (Ưu tiên: P1)

Quản trị viên bấm `Build with Parameters` với `APPLY_SWAP` hoặc `PRUNE_DOCKER`. Thao tác ghi lên host được thực hiện qua SSH; riêng việc tạo Swap cần nâng quyền thì chỉ được nâng quyền cho đúng thao tác này.

- **Lý do ưu tiên**: Đây là phần duy nhất có ghi lên host; nếu quyền nâng cấp quá rộng thì lợi ích bảo mật bị mất.
- **Liên quan yêu cầu**: FR-004, FR-005, FR-007, FR-011
- **Test độc lập**: Trên host chưa có Swap, bật `APPLY_SWAP`, kiểm tra Swap được tạo; sau đó thử dùng tài khoản chuyên dụng chạy một lệnh root ngoài danh sách và xác nhận bị từ chối.

**Acceptance Criteria**:
1. **AC-004**: **Cho trước** host chưa có Swap 4 GiB, **Khi** chạy job với `APPLY_SWAP` bật, **Thì** Swap 4 GiB, cấu hình khởi động và mức `swappiness` được thiết lập đúng như trước chuyển đổi, và chạy lại lần nữa không gây thay đổi hay lỗi.
2. **AC-005**: **Cho trước** tài khoản chuyên dụng, **Khi** nó thử chạy một lệnh root không thuộc danh sách cho phép, **Thì** host từ chối.
3. **AC-006**: **Cho trước** host còn cache Docker cũ, **Khi** chạy job với `PRUNE_DOCKER` bật, **Thì** chỉ image không dùng quá 7 ngày và build cache dư được dọn, volume không bị đụng tới.
4. **AC-009**: **Cho trước** bản clone trên host chưa ở commit mới nhất của `main`, **Khi** chạy job (mọi chế độ), **Thì** Stage cập nhật clone đưa bản clone về commit mới nhất theo kiểu fast-forward trước các Stage dùng mã trên host, và chạy lại khi clone đã mới nhất thì không thay đổi gì.

### US-003 — Thiết lập một lần cho server mới và quay lui khi lỗi (Ưu tiên: P2)

Khi dựng server Ubuntu mới, quản trị viên làm theo hướng dẫn để tạo tài khoản chuyên dụng, cấp khoá SSH và cấp quyền nâng cấp tối thiểu. Nếu chuyển đổi gặp lỗi, quản trị viên khôi phục được hành vi cũ.

- **Lý do ưu tiên**: Cần để lặp lại chuyển đổi trên mỗi server và để an toàn khi triển khai, nhưng chỉ làm một lần cho mỗi máy.
- **Liên quan yêu cầu**: FR-008, FR-009
- **Test độc lập**: Làm theo hướng dẫn trên một server trắng và chạy job; sau đó thực hiện bước quay lui.

**Acceptance Criteria**:
1. **AC-007**: **Cho trước** server Ubuntu trắng, **Khi** quản trị viên làm theo hướng dẫn thiết lập, **Thì** job chạy thành công mà không cần bước thủ công nào ngoài hướng dẫn.
2. **AC-008**: **Cho trước** chuyển đổi gặp lỗi trên một server, **Khi** quản trị viên làm theo bước quay lui, **Thì** job trở về chạy được như trước chuyển đổi.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Không áp dụng — job chỉ đọc trạng thái hệ thống, không phụ thuộc dữ liệu nghiệp vụ.
- **Dữ liệu không hợp lệ**: Hành động không nằm trong danh sách 6 hành động được từ chối với thông báo rõ và mã thoát khác 0, giống hiện tại.
- **Không có quyền**: Khi tài khoản chuyên dụng thiếu quyền cho một thao tác đã khai báo, Stage báo lỗi quyền rõ ràng, nêu thao tác bị từ chối, và job không tự leo thang quyền.
- **Lỗi hệ thống / Timeout**: Khi không kết nối được SSH (host tắt, sai khoá, sai cổng, host key thay đổi), Stage thất bại với thông báo nêu nguyên nhân kết nối; job không tự chuyển về cơ chế root cũ.
- **Xung đột / Thao tác lặp lại**: Job vẫn không chạy song song; chạy lại `APPLY_SWAP` nhiều lần an toàn như hiện tại.
- **Trường hợp biên khác**: Host chưa cài k3s thì Stage kiểm tra k3s vẫn bỏ qua như hiện tại, không coi là lỗi.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Job PHẢI thực hiện mọi thao tác trên Host Ubuntu qua phiên SSH đã xác thực bằng khoá. *(Liên quan: US-001, AC-001)*
- **FR-002** `[P1]`: Job KHÔNG ĐƯỢC dùng cơ chế chui vào không gian tiến trình gốc của host, cũng không chạy container đặc quyền để truy cập host. *(Liên quan: US-001, AC-003)*
- **FR-003** `[P1]`: Job PHẢI đăng nhập bằng một tài khoản chuyên dụng không phải root, và khoá SSH của job KHÔNG ĐƯỢC cho phép đăng nhập root trên host. *(Liên quan: US-001, AC-002)*
- **FR-004** `[P1]`: Các thao tác chỉ đọc (`memory`, `swap-check`, `disk-check`, các kiểm tra trong `health`) PHẢI chạy không cần quyền root, ngoại trừ việc đọc trạng thái node k3s: việc này cần quyền root và chỉ được nâng quyền cho đúng một lệnh chỉ đọc đã khai báo. *(Liên quan: US-001, AC-003)*
- **FR-005** `[P1]`: Các thao tác ghi cần quyền cao (`swap-apply` và cập nhật bản clone `git pull`) PHẢI chỉ được nâng quyền cho đúng lệnh đã khai báo của từng thao tác; tài khoản KHÔNG ĐƯỢC có quyền root không giới hạn. *(Liên quan: US-002, AC-004, AC-005, AC-009)*
- **FR-006** `[P1]`: Báo cáo, tên Stage, tham số `APPLY_SWAP` / `PRUNE_DOCKER`, ngưỡng cảnh báo ổ đĩa và lịch chạy hằng ngày PHẢI giữ nguyên hành vi hiện tại (ngoại lệ đã duyệt: Stage cập nhật clone ở FR-011; kiểm tra Nginx dùng điểm `stub_status` nhưng vẫn báo "Nginx phản hồi HTTP 200" như cũ, xem DEC-012). *(Liên quan: US-001, AC-001)*
- **FR-007** `[P1]`: Thao tác dọn cache Docker PHẢI giữ nguyên giới hạn hiện tại (chỉ image không dùng quá 7 ngày, build cache giữ 5 GB, không đụng volume). *(Liên quan: US-002, AC-006)*
- **FR-008** `[P2]`: Repo PHẢI có hướng dẫn thiết lập tài khoản, khoá SSH và quyền nâng cấp tối thiểu cho server mới, chạy lại nhiều lần an toàn. *(Liên quan: US-003, AC-007)*
- **FR-009** `[P2]`: Repo PHẢI mô tả cách quay lui về cơ chế cũ khi chuyển đổi gặp lỗi. *(Liên quan: US-003, AC-008)*
- **FR-011** `[P1]`: Job PHẢI có một Stage cập nhật mã nguồn bản clone trên host (`git pull`, chỉ fast-forward) chạy ở mỗi lần chạy, đặt trước các Stage khác. Khi `APPLY_SWAP` bật thì lỗi cập nhật PHẢI dừng job (không chạy bản mã cũ với quyền cao); khi không bật thì lỗi chỉ đánh dấu cảnh báo và các Stage còn lại vẫn chạy. *(Liên quan: US-002, AC-009)*
- **FR-010** `[P1]`: Job PHẢI kiểm tra định danh máy chủ khi kết nối (host key) và KHÔNG ĐƯỢC chấp nhận khoá máy chủ lạ một cách im lặng. *(Liên quan: US-001, AC-001)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: Tài khoản chuyên dụng chỉ phục vụ job `infra/host-bootstrap`; không dùng chung với quản trị viên đăng nhập tay.
- **BR-002**: Khoá SSH riêng của job chỉ nằm trong kho bí mật của Jenkins, không được commit, không được in ra log.
- **BR-003**: Không mở rộng quyền nâng cấp của tài khoản chuyên dụng ngoài danh sách thao tác đã khai báo trong spec/plan; thêm thao tác mới phải đi qua thay đổi spec.
- **BR-004**: Server nào chưa hoàn tất thiết lập tài khoản chuyên dụng thì job báo lỗi kết nối rõ ràng, không tự dùng lại cơ chế root.

**Luồng trạng thái**: Không áp dụng — job không có máy trạng thái nghiệp vụ.

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Không áp dụng | Không áp dụng | Không áp dụng | Không áp dụng |

---

## 9. Thực thể dữ liệu

- **Tài khoản vận hành host**: Danh tính chuyên dụng trên Host Ubuntu dành cho job, gắn với một khoá SSH và một danh sách thao tác được nâng quyền.
- **Khoá SSH của job**: Cặp khoá xác thực; phần riêng nằm ở kho bí mật Jenkins, phần công khai nằm trên host.
- **Danh sách thao tác được nâng quyền**: Tập các thao tác root mà tài khoản được phép (hiện gồm thiết lập Swap, cập nhật bản clone trên host và đọc trạng thái node k3s).

---

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Quản trị viên hạ tầng bấm job trên Jenkins; chỉ job này dùng khoá SSH.
- **Ai bị chặn**: Người dùng Jenkins khác không được đọc khoá SSH; tài khoản chuyên dụng không được đăng nhập root hay chạy lệnh root ngoài danh sách.
- **Dữ liệu nhạy cảm**: Có — khoá SSH riêng và địa chỉ/cổng SSH của server (không ghi vào repo, giữ ở kho bí mật hoặc cấu hình cục bộ).
- **SEC-001**: Hệ thống PHẢI kiểm tra danh tính tài khoản và giới hạn quyền nâng cấp trước khi thực hiện thao tác ghi lên host.
- **SEC-002**: Không giá trị bí mật nào (khoá riêng, địa chỉ, cổng) xuất hiện trong repo, tài liệu hay nhật ký job.

---

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có.
  - **Ai**: tài khoản chuyên dụng trên host và người bấm job trên Jenkins.
  - **Thao tác gì**: hành động (`memory`, `swap-apply`, `disk-prune`, ...) và các lệnh nâng quyền.
  - **Thời điểm**: nhật ký đăng nhập của host và nhật ký lần chạy Jenkins phải đối chiếu được theo thời gian.
  - **Dữ liệu trước/sau**: Swap và dung lượng đĩa trước/sau đã được in trong báo cáo của job.
  - **Lý do**: phục vụ truy vết khi cần kiểm tra ai đã làm thay đổi host.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Tổng thời gian một lần chạy job mặc định sau chuyển đổi không vượt quá thời gian trước chuyển đổi cộng 1 phút, và vẫn nằm trong giới hạn 15 phút của job.
- **NFR-002**: Thiết lập tài khoản chuyên dụng trên một server mới hoàn tất trong 15 phút bằng hướng dẫn trong repo.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: 100% hành động của job chạy thành công qua SSH trên server Ubuntu đang dựng, với báo cáo từng Stage tương đương trước chuyển đổi.
- **SC-002**: Không còn thao tác nào của job trên host chạy với quyền root tự do; tài khoản chuyên dụng bị host từ chối khi chạy lệnh root ngoài danh sách (kiểm tra thực tế ít nhất một lệnh).
- **SC-003**: Mỗi lần job chạy để lại ít nhất một dòng đăng nhập của tài khoản chuyên dụng trên host, đối chiếu được với lần chạy Jenkins.
- **SC-004**: Quản trị viên quay lui được về hành vi cũ trong 10 phút theo hướng dẫn.

---

## 14. Giả định & Ràng buộc

- **Giả định**:
  - Host Ubuntu có dịch vụ SSH sẵn (đã dùng để quản trị), truy cập được từ container Jenkins qua mạng.
  - Khoá SSH của job được lưu bằng cơ chế credential của Jenkins đã có, theo quy ước tên `<hệ-thống>-<loại>`.
  - Giữ nguyên toàn bộ 6 hành động; không thêm hành động mới.
  - Server production `213.35.100.75` đã dùng tài khoản `ubuntu`; việc có thay bằng tài khoản chuyên dụng riêng hay không được quyết định ở bước plan, nhưng không dùng root.
- **Ràng buộc**:
  - Chỉ một quản trị viên; hướng dẫn phải đủ ngắn để tự làm một mình.
  - Không chạy `restart.sh`, `docker compose down` hay `publish-jenkins.sh` trên server production khi chưa xác nhận.
  - Không lộ địa chỉ, cổng SSH và khoá trong repo.

---

## 15. Ngoài phạm vi

- Gỡ quyền truy cập Docker của Jenkins (các lệnh `docker ps`, `docker system df`, `docker image prune` của job vẫn dùng kênh Docker hiện có); quyền này cũng gần tương đương root và cần một feature riêng.
- Thêm hành động mới cho job hoặc đổi ngưỡng cảnh báo, lịch chạy.
- Triển khai cho các job Jenkins khác ngoài `infra/host-bootstrap`.
- Siết chặt toàn bộ cấu hình SSH của host (ngoài tài khoản chuyên dụng của job).

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|--------|----------|----------|----------------------|
| Quyền Docker của Jenkins vẫn gần tương đương root nên lợi ích bảo mật chỉ đạt một phần | Cao | Trung | Ghi rõ ở §15; đề xuất feature riêng cho phần Docker |
| Cấu hình quyền nâng cấp quá rộng làm mất mục đích | Trung | Cao | Giới hạn theo script cụ thể, kiểm tra bằng lệnh root ngoài danh sách (AC-005) |
| Sai cấu hình khiến tự khoá SSH hoặc job không chạy được | Trung | Trung | Giữ phiên SSH hiện có khi thiết lập; có bước quay lui (FR-009) |
| Chấp nhận khoá máy chủ lạ làm lộ khoá/đường truyền | Thấp | Cao | FR-010: bắt buộc kiểm tra host key |
| Khoá SSH riêng bị lộ qua log hoặc repo | Thấp | Cao | BR-002, SEC-002; kiểm tra bằng secret-guard |
| Một số kiểm chứng chưa chạy thật trên server khi đóng spec (ngoại lệ đã phê duyệt 2026-11-29): host key sai bị từ chối, `sudo -n id` bị từ chối, `auth.log`, `APPLY_SWAP` lần hai, `git revert` thử, làm theo `SETUP_SERVER.md` từ trạng thái trắng, `shellcheck`, so thời lượng build | Trung | Trung | Mã đã có cơ chế tương ứng (`StrictHostKeyChecking=yes`, sudoers đối số rỗng, `05 --check`); chạy `sudo bash setup/05-init-host-ops.sh --check` định kỳ và kiểm chứng khi dựng server mới |

---

## 17. Phụ thuộc

- Job `infra/host-bootstrap` và script hỗ trợ hiện có trong `flex-environment`.
- Dịch vụ SSH trên Host Ubuntu và quyền quản trị của quản trị viên để tạo tài khoản chuyên dụng.
- Kho credential của Jenkins để lưu khoá SSH.
- Script thiết lập Swap hiện có (`setup/03-init-swap.sh`) giữ vai trò thao tác được nâng quyền.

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
- **Căn cứ**: Feature chỉ đổi cách job hạ tầng truy cập host (§1, §3, §7), không thêm hay đổi luồng, vai trò, quy tắc hay thực thể của nghiệp vụ Flex. Đã quét `docs/` (kể cả `docs/business/` và `business-docs-index.md`): không tài liệu nào đề cập `host-bootstrap` hoặc `nsenter`; `docs/business/` chỉ mô tả nghiệp vụ chứng khoán và AI chat. Hướng dẫn thiết lập SSH (FR-008, FR-009) thuộc tài liệu vận hành của repo `flex-environment` (`SETUP_SERVER.md`), sẽ cập nhật ở bước plan/implement, không phải tài liệu nghiệp vụ. Đánh giá lại ngày 2026-11-29 sau khi làm rõ FR-003, FR-004 và AC-003 (ngoại lệ đọc node k3s, nghĩa của "không đăng nhập root"): vẫn chỉ là ràng buộc truy cập hạ tầng, không đổi luồng, vai trò, quy tắc hay thực thể nghiệp vụ. Lần chỉnh MVP-002 và §9 (đồng bộ danh sách thao tác được nâng quyền với FR-004) cùng ngày không làm đổi kết luận. Lần thêm MVP-005, FR-011, AC-009 (Stage `git pull` bản clone trên host, quyền nâng thứ ba, theo BR-003) cùng ngày cũng chỉ là ràng buộc vận hành hạ tầng nên không đổi kết luận.
- **Tài liệu đã cập nhật**: Không áp dụng
