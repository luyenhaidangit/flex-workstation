# Đặc tả tính năng: Chuẩn hóa pipeline cài công cụ trên host

**Branch**: `000053-install-tools-stages`  
**Ngày tạo**: 2026-12-08  
**Chế độ Spec**: Compact  
**Trạng thái**: Bản nháp  
**Ngày reconcile cuối**: Chưa reconcile  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Tổ chức các bước cài công cụ trên host để người vận hành kiểm tra điều kiện, theo dõi cài đặt và xác minh kết quả.

## 1. Bối cảnh & vấn đề

Pipeline hiện gộp cài đặt và kiểm tra, khiến khó phân biệt lỗi điều kiện, cài đặt và xác minh; cần kết quả rõ ràng khi không chọn công cụ.

## 2. Mục tiêu

- **MT-001**: Người vận hành thấy điều kiện và kết quả từng công cụ được chọn.
- **MT-002**: Phát hiện lỗi trước khi báo cài đặt thành công.

## 3. Phạm vi MVP

- **MVP-001**: Áp dụng cho công cụ Liquibase hiện có, gồm kiểm tra driver PostgreSQL.
- **MVP-002**: Cho phép bổ sung công cụ bằng tùy chọn và bước cài đặt riêng trong tương lai.

## 4. Người dùng & Bối cảnh

Người vận hành có quyền chạy job thủ công trên host đã cấu hình.

## 5. Kịch bản người dùng

### US-001 — Cài công cụ được chọn (Ưu tiên: P1)

Người vận hành chọn Liquibase và chạy job để cài, theo dõi kết quả và xử lý lỗi.

- **Lý do ưu tiên**: Bảo đảm công cụ sẵn sàng cho vận hành.
- **Liên quan yêu cầu**: FR-001, FR-002, FR-003, FR-004
- **Test độc lập**: Chạy trên host thử nghiệm với điều kiện hợp lệ và không hợp lệ.

**Acceptance Criteria**:
1. **AC-001**: Cho trước lựa chọn hợp lệ và host sẵn sàng, khi chạy job, kết quả thể hiện công cụ và phiên bản đã xác minh.
2. **AC-002**: Cho trước thiếu điều kiện hoặc lỗi cài đặt, khi chạy job, hệ thống báo bước lỗi và không báo thành công.
3. **AC-003**: Cho trước không chọn công cụ, khi chạy job, hệ thống báo không có thao tác cài đặt.
4. **AC-004**: Cho trước công cụ đã có, khi chạy lại, hệ thống xác minh trạng thái hoặc báo xung đột mà không ghi đè bản khác.

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

- Không lựa chọn: báo rõ không cài gì.
- Thiếu điều kiện, sai checksum, thiếu quyền, mất kết nối hoặc timeout: báo lỗi và dừng bước phụ thuộc.
- Chạy lặp: xác minh bản đã cài; không ghi đè bản khác.
- Lỗi sau cài đặt: báo thất bại và nêu trạng thái cần xử lý.

## 7. Yêu cầu chức năng

- **FR-001** `[P1]`: Hệ thống PHẢI hiển thị lựa chọn và phiên bản dự kiến trước khi cài. *(US-001, AC-001, AC-003)*
- **FR-002** `[P1]`: Hệ thống PHẢI kiểm tra điều kiện kết nối, quyền, công cụ nền và xung đột trước cài đặt. *(US-001, AC-002, AC-004)*
- **FR-003** `[P1]`: Hệ thống PHẢI xác minh công cụ đã chọn, phiên bản và khả năng nạp driver PostgreSQL sau cài đặt. *(US-001, AC-001, AC-002)*
- **FR-004** `[P1]`: Hệ thống PHẢI báo kết quả từng bước, không báo thành công khi kiểm tra thất bại. *(US-001, AC-001, AC-002)*
- **FR-005** `[P1]`: Hệ thống KHÔNG ĐƯỢC ghi đè bản cài khác hoặc tự chạy migration. *(US-001, AC-004)*

## 8. Quy tắc nghiệp vụ

- **BR-001**: Chỉ cài công cụ được chọn; mặc định không chọn công cụ.
- **BR-002**: Bản cài phải được kiểm tra tính toàn vẹn trước khi sử dụng.

**Luồng trạng thái**: Chọn → kiểm tra → cài đặt → xác minh → báo kết quả; lỗi dừng các bước phụ thuộc.

## 9. Thực thể dữ liệu

- **Lần cài đặt**: Lựa chọn, host đích, phiên bản và kết quả của các bước.

## 10. Phân quyền & Bảo mật

- Người vận hành được cấp quyền job mới được thực hiện.
- **SEC-001**: Hệ thống PHẢI giữ cơ chế quyền host hiện có và không tiết lộ credential trong log.

## 11. Audit & Lịch sử thay đổi

Lưu lịch sử build gồm người chạy, thời điểm, lựa chọn, phiên bản và kết quả; không lưu credential.

## 12. Yêu cầu phi chức năng

- **NFR-001**: Giữ giới hạn thời gian và cơ chế ngăn chạy đồng thời hiện có.

## 13. Tiêu chí thành công

- **SC-001**: Một lần chạy hợp lệ hiển thị được kết quả cho toàn bộ bước và công cụ được chọn.
- **SC-002**: Các trường hợp thiếu điều kiện, xung đột hoặc xác minh thất bại không được báo thành công.

## 14. Giả định & Ràng buộc

- Giữ host đích và cơ chế quyền, khóa host và credential hiện có.
- Không chọn công cụ là thao tác không thay đổi host.
- Driver PostgreSQL được kiểm tra trên bản cài thực tế trước khi quyết định cần bổ sung.

## 15. Ngoài phạm vi

- Chạy job trên host thật, cài Jenkins, triển khai migration hoặc thay đổi database.

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|---|---|---|---|
| Lỗi sau khi đặt file cài | Trung | Trung | Báo trạng thái rõ, kiểm tra và hướng dẫn khôi phục an toàn. |
| Driver thiếu dù công cụ chạy được | Trung | Trung | Xác minh driver riêng. |

## 17. Phụ thuộc

Launcher host, credential và quyền Jenkins đã cấu hình; gói cài và phiên bản Java tương thích.

## 18. Câu hỏi mở

Không có.

## Clarifications

Không có.

## 19. Điều kiện sẵn sàng để lập plan kỹ thuật

- [x] Quality gate tại `checklists/requirements.md` đạt `Pass`.
- [x] Không còn câu hỏi mở chặn phạm vi, dữ liệu hoặc bảo mật.
- [ ] Đánh giá tác động tài liệu nghiệp vụ (§20) đã hoàn tất.

## 20. Đánh giá tác động tài liệu nghiệp vụ

- **Trạng thái**: CHƯA ĐÁNH GIÁ
- **Căn cứ**: Chờ đánh giá bởi `speckit-docbiz`.
- **Tài liệu đã cập nhật**: Chưa đánh giá.
