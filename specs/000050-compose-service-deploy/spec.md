# Đặc tả tính năng: Triển khai từng dịch vụ Docker Compose

**Branch**: `000050-compose-service-deploy`  
**Ngày tạo**: 2026-12-05  
**Chế độ Spec**: Compact  
**Trạng thái**: Hoàn thành  
**Ngày reconcile cuối**: 2026-12-05 — không đổi  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Người vận hành cần triển khai một dịch vụ Compose vào môi trường đã cấu hình bằng image có sẵn hoặc image được build trên máy chủ. Mỗi lượt phải kiểm tra kết quả và cung cấp thông tin để quay lui khi cần.

## Nguyên tắc phạm vi

Đặc tả mô tả hành vi và kết quả vận hành. Thiết kế kỹ thuật thuộc về `plan.md`.

## 1. Bối cảnh & vấn đề

Các job hạ tầng hiện có phục vụ từng thao tác chuyên biệt. Người vận hành cần một thao tác chung để đưa phiên bản mới của một dịch vụ Compose đủ điều kiện vào chạy, giới hạn phạm vi thay đổi và biết chính xác phiên bản nào đang hoạt động.

## 2. Mục tiêu

- **MT-001**: Triển khai một dịch vụ đủ điều kiện bằng một lượt chạy với một trong hai chế độ lấy image.
- **MT-002**: Xác định được phiên bản trước và sau, trạng thái sẵn sàng và bước thất bại của từng lượt.

## 3. Phạm vi MVP

- **MVP-001**: Job chạy tay `infra/compose-deploy` triển khai đúng một dịch vụ đủ điều kiện vào đích production đã cấu hình. Mô tả job hiển thị trước khi chạy: “Triển khai một dịch vụ của Docker Compose project `flex-platform` lên production.”
- **MVP-002**: Job nhận `SERVICE` dạng chuỗi và `DEPLOY_MODE` với hai giá trị `PULL_IMAGE` và `BUILD_ON_SERVER`.
- **MVP-003**: Kiểm tra cấu hình, quyền triển khai, định danh image, điều kiện phụ thuộc và tình trạng sau khởi động. Các thao tác cùng cập nhật checkout dùng chung phải chạy tuần tự.
- **MVP-004**: Ghi nhận phiên bản và cung cấp thông tin quay lui. Giữ quy trình vận hành chuyên biệt của các job hạ tầng hiện có.

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người vận hành Flex có quyền chạy job triển khai.
- **Bối cảnh sử dụng**: Sau khi thay đổi cấu hình triển khai đã được hợp nhất hoặc khi cần triển khai lại một phiên bản được phê duyệt.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Người vận hành kỹ thuật biết tên dịch vụ, đích và chế độ triển khai.

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Triển khai từ image có sẵn (Ưu tiên: P1)

Người vận hành chọn một dịch vụ đã được phép triển khai và chạy job với chế độ mặc định.

- **Lý do ưu tiên**: Triển khai trực tiếp phiên bản image đã khai báo.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-004, FR-006.
- **Test độc lập**: Chạy với một dịch vụ đủ điều kiện, sau đó đối chiếu image và trạng thái của dịch vụ đích với kết quả job.

**Acceptance Criteria**

1. **AC-001**: **Cho trước** cấu hình mới đã hợp nhất có dịch vụ đủ điều kiện và image khả dụng, **khi** nhập `SERVICE` và chạy với mặc định, **thì** job lấy image đã khai báo và xác nhận dịch vụ đích đang chạy đúng image đó.
2. **AC-002**: **Cho trước** cấu hình hoặc tham số sai, dịch vụ bị giới hạn, thiếu điều kiện phụ thuộc, cập nhật checkout thất bại hoặc không lấy được image, **khi** chạy job, **thì** job báo rõ bước lỗi trước khi khởi động hay tạo lại dịch vụ.

### US-002 — Build image trên máy chủ (Ưu tiên: P1)

Người vận hành chọn chế độ build cho dịch vụ đã có khai báo build.

- **Lý do ưu tiên**: Triển khai dịch vụ có quy trình build riêng và truy vết được phiên bản nguồn.
- **Liên quan yêu cầu**: FR-002, FR-003, FR-004, FR-006.
- **Test độc lập**: Chạy build một biến thể đã khai báo, đối chiếu commit nguồn và image thực tế. Lặp lại với dịch vụ thiếu cấu hình build.

**Acceptance Criteria**

1. **AC-003**: **Cho trước** dịch vụ có cấu hình build và commit nguồn xác định, **khi** chọn `BUILD_ON_SERVER`, **thì** job build từ commit đó, dùng đúng image vừa build và ghi lại commit cùng định danh image. Hai biến thể có đầu vào khác nhau phải phân biệt được dù dùng cùng commit.
2. **AC-004**: **Cho trước** dịch vụ thiếu cấu hình build, không xác định được commit hoặc build thất bại, **khi** chạy ở chế độ build, **thì** job báo lỗi và dừng trước khi thay container.

### US-003 — Chạy đồng thời và xử lý lỗi sau khi khởi động (Ưu tiên: P1)

Người vận hành theo dõi các lượt đang chờ và biết trạng thái thực tế khi triển khai thất bại.

- **Lý do ưu tiên**: Tránh thay đổi checkout giữa chừng và giữ đủ thông tin để khôi phục dịch vụ.
- **Liên quan yêu cầu**: FR-004, FR-005, FR-006.
- **Test độc lập**: Chạy đan xen một lượt triển khai và một job khác dùng chung checkout. Mô phỏng timeout sau khi container đã được thay.

**Acceptance Criteria**

1. **AC-005**: **Cho trước** một lượt đang giữ checkout dùng chung, **khi** một lượt khác của job này hoặc job Nginx, OpenBao sync hay host-ops cần cập nhật hoặc dùng checkout, **thì** lượt đó chờ trước khi thay đổi checkout và chỉ tiếp tục khi lượt trước đã kiểm tra xong.
2. **AC-006**: **Cho trước** dịch vụ đã được thay container, **khi** kiểm tra sẵn sàng thất bại hoặc quá hạn, **thì** job báo thất bại, cho biết thay đổi đã xảy ra, ghi nhận phiên bản trước đó nếu có và cung cấp thông tin quay lui.
3. **AC-007**: **Cho trước** dịch vụ có health check đã khai báo, **khi** image đã chạy nhưng health check chưa đạt, **thì** job tiếp tục chờ trong giới hạn đã đặt và chỉ báo thành công khi health check đạt.

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- **Không có dữ liệu**: Lần triển khai đầu ghi rõ chưa có phiên bản trước đó. Thiếu tên dịch vụ hoặc thiếu cấu hình môi trường cần thiết thì dừng trước khi đổi container.
- **Dữ liệu không hợp lệ**: Từ chối tên không khớp chính xác với dịch vụ của cấu hình đã cập nhật, chế độ sai hoặc dịch vụ ngoài phạm vi cho phép.
- **Không có quyền**: Từ chối lượt chạy hoặc thao tác ngoài phạm vi được cấp quyền.
- **Lỗi hệ thống / Timeout**: Báo lỗi theo giai đoạn. Lỗi trước khi khởi động giữ nguyên container đang chạy. Lỗi sau khi bắt đầu thay container phải báo trạng thái quan sát được.
- **Xung đột / Thao tác lặp lại**: Tuần tự hóa các lượt dùng chung checkout. Chạy lại với cùng cấu hình và cùng image phải hội tụ về cùng phiên bản dịch vụ.
- **Trường hợp biên khác**: Dịch vụ có phụ thuộc chưa sẵn sàng phải dừng trước khi thay container. Dịch vụ không có health check được xác nhận ở mức trạng thái đang chạy.

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Job PHẢI dùng đích đã cấu hình và kiểm tra cấu hình triển khai sau khi cập nhật. Tên dịch vụ PHẢI khớp chính xác và được phép triển khai qua job chung. *(US-001, AC-001, AC-002)*
- **FR-002** `[P1]`: Job PHẢI kiểm tra khả năng thực hiện chế độ đã chọn. Khi lấy image có sẵn, PHẢI dùng phiên bản hoặc digest được khai báo. Lỗi chuẩn bị PHẢI chặn bước khởi động. *(US-001, AC-001, AC-002; US-002, AC-004)*
- **FR-003** `[P1]`: Chế độ build PHẢI chốt commit nguồn trước khi build, dùng đúng image tạo ra và ghi nhận biến thể tương ứng. Nếu nguồn nằm trong repo triển khai, dùng commit triển khai đã chốt. *(US-002, AC-003, AC-004)*
- **FR-004** `[P1]`: Job PHẢI chỉ cập nhật dịch vụ được chọn. Job PHẢI kiểm tra phụ thuộc cần thiết trước khi thay container, sau đó đợi có giới hạn để xác nhận dịch vụ đang chạy hoặc healthy nếu có health check. *(US-001, AC-001, AC-002; US-003, AC-006, AC-007)*
- **FR-005** `[P1]`: Các lượt có thể đụng cùng checkout PHẢI chạy tuần tự xuyên suốt từ trước khi cập nhật đến hết thao tác và kiểm tra của lượt đang giữ checkout. *(US-003, AC-005)*
- **FR-006** `[P1]`: Job PHẢI ghi nhận kết quả, commit cấu hình, commit nguồn nếu build, định danh image trước và sau nếu xác định được, cùng trạng thái vận hành quan sát được. Khi thất bại sau khi bắt đầu thay container, job PHẢI cung cấp thông tin phục vụ quay lui. *(US-001, AC-001, AC-002; US-002, AC-003; US-003, AC-006)*

## 8. Quy tắc nghiệp vụ

- **BR-001**: Một lượt triển khai nhắm tới một dịch vụ thuộc một project trên một đích cố định.
- **BR-002**: Dịch vụ có quy trình vận hành chuyên biệt, gồm Nginx và Jenkins, chỉ triển khai qua quy trình được chỉ định.
- **BR-003**: Version cấu hình được lấy từ nhánh đã cấu hình với điều kiện cập nhật fast-forward. Chế độ build dùng commit nguồn do phiên bản cấu hình đó xác định.

| Trạng thái hiện tại | Hành động | Trạng thái tiếp theo | Điều kiện |
|---|---|---|---|
| Chờ | Bắt đầu kiểm tra và chuẩn bị | Đang chuẩn bị | Đã được quyền thao tác checkout |
| Đang chuẩn bị | Kiểm tra và chuẩn bị xong | Đang áp dụng | Cấu hình, dịch vụ, điều kiện phụ thuộc và image hợp lệ |
| Đang chuẩn bị | Phát hiện lỗi | Thất bại trước khi áp dụng | Giữ nguyên container đang chạy |
| Đang áp dụng | Kiểm tra sau khởi động | Thành công hoặc thất bại sau khi áp dụng | Theo kết quả kiểm tra sẵn sàng trong thời hạn |

## 9. Thực thể dữ liệu

- **Đích triển khai**: Môi trường, máy chủ, project và checkout được cấu hình cho job.
- **Dịch vụ đủ điều kiện**: Dịch vụ thuộc cấu hình đích và được phép triển khai qua job chung.
- **Phiên bản triển khai**: Commit cấu hình, commit nguồn khi build, biến thể và định danh image.
- **Lượt triển khai**: Người thực hiện, đích, dịch vụ, chế độ, kết quả và các phiên bản quan sát được.

## 10. Phân quyền & Bảo mật

- **Ai được xem / thao tác**: Người vận hành được phân quyền xem và chạy job theo quyền tương ứng.
- **Ai bị chặn**: Người thiếu quyền chạy job và thao tác nằm ngoài danh sách dịch vụ hoặc chế độ được cấp.
- **Dữ liệu nhạy cảm**: Credential truy cập máy chủ và registry, nội dung env file và secret của dịch vụ.
- **SEC-001**: Job PHẢI dùng tài khoản vận hành giới hạn quyền, xác thực đúng máy chủ đích và giới hạn lệnh được phép. Log KHÔNG ĐƯỢC chứa credential, secret hoặc cấu hình chứa giá trị bí mật.

## 11. Audit & Lịch sử thay đổi

- **Có cần audit không**: Có. Lịch sử lượt chạy ghi người khởi tạo, thời điểm, đích, dịch vụ, chế độ, kết quả, giai đoạn lỗi và phiên bản trước/sau khi có thể xác định. Phiên bản gồm commit cấu hình, commit nguồn khi build và image theo định danh kiểm chứng được.

## 12. Yêu cầu phi chức năng

- **NFR-001**: Mỗi lượt có giới hạn chờ và thời gian kiểm tra sẵn sàng hữu hạn. Hết thời hạn phải trả về lỗi xác định được giai đoạn.
- **NFR-002**: Với hai lượt cùng dùng checkout, tại mọi thời điểm chỉ một lượt được giữ quyền thao tác từ bước cập nhật đến hết kiểm tra.

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Hai kịch bản thành công, một cho mỗi chế độ, đều chỉ thay dịch vụ đã chọn và ghi nhận đúng phiên bản chạy.
- **SC-002**: Tất cả kịch bản lỗi trước khi áp dụng trong §5 đều giữ nguyên container đang chạy.
- **SC-003**: Thử nghiệm hai lượt dùng chung checkout không ghi nhận khoảng thời gian thao tác chồng lấn.
- **SC-004**: Kịch bản lỗi sau khi thay container báo đúng trạng thái và cho phép xác định phiên bản trước đó nếu từng tồn tại.

## 14. Giả định & Ràng buộc

- **Giả định**: Job chạy tay. `PULL_IMAGE` là mặc định. Đích có checkout và cấu hình môi trường do người vận hành quản lý.
- **Ràng buộc**: Áp dụng cho project chính `flex-platform`. Bản build production dùng commit nguồn đã ghim, với định danh phân biệt biến thể. Dịch vụ có phụ thuộc chỉ được triển khai riêng khi phụ thuộc đã sẵn sàng.

## 15. Ngoài phạm vi

- Triển khai workload trong `flex-k8s`, project Compose riêng `flex-secrets` hoặc môi trường ngoài đích đã cấu hình.
- Thêm `report-worker` thật. Đây là ví dụ về tham số dịch vụ trong đề xuất.
- Tạo lại toàn bộ stack, tự động quay lui, tự thay đổi schema hoặc dùng job chung thay cho quy trình Nginx và Jenkins.
- Chạy triển khai lên production trong giai đoạn soạn đặc tả.

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|---|---|---|---|
| Job khác đổi checkout giữa lượt | Trung | Cao | Khóa chung theo checkout, bao phủ các job cùng sử dụng checkout |
| Chọn dịch vụ đặc thù hoặc phụ thuộc chưa sẵn sàng | Trung | Cao | Kiểm tra quyền triển khai theo dịch vụ và điều kiện phụ thuộc |
| Container mới không sẵn sàng | Trung | Cao | Giới hạn thời gian chờ, đánh dấu thất bại và giữ thông tin phiên bản để quay lui |
| Hai bản build cùng nguồn nhưng khác cấu hình dùng chung định danh | Trung | Cao | Phân biệt biến thể build và ghi định danh image thực tế |

## 17. Phụ thuộc

- Checkout `flex-environment` và cấu hình môi trường của `flex-platform` trên máy chủ đích.
- Jenkins Job DSL, tài khoản vận hành và credential hiện có. Registry phải cho phép tải image của dịch vụ, hoặc nguồn và khai báo build phải khả dụng với chế độ build.
- Các job khác dùng chung checkout phải phối hợp cùng cơ chế tuần tự hóa.

## 18. Câu hỏi mở

Không có.

## Clarifications

<!-- Do /speckit-clarify quản lý. -->

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

- [x] Quality gate tại `checklists/requirements.md` đạt `Pass`.
- [x] Không có câu hỏi mở chặn phạm vi, dữ liệu hoặc bảo mật tại §18.
- [x] Đánh giá tác động tài liệu nghiệp vụ tại §20 đã hoàn tất.

## 20. Đánh giá tác động tài liệu nghiệp vụ

- **Trạng thái**: KHÔNG CẦN CẬP NHẬT
- **Căn cứ**: §3 và §5 bổ sung thao tác triển khai từng dịch vụ hạ tầng cho người vận hành. §8 quy định đích triển khai, phiên bản nguồn và cách áp dụng quy trình riêng cho Nginx, Jenkins. Các thay đổi này thuộc vận hành kỹ thuật. Đối chiếu [mục lục nghiệp vụ FlexSim](../../docs/business/business-docs-index.md) và [bản đồ hệ thống](../../docs/architecture/system-map.md) cho thấy phạm vi, vai trò, luồng và quy tắc nghiệp vụ của FlexSim giữ nguyên.
- **Tài liệu đã cập nhật**: Không áp dụng.
