# Đặc tả tính năng: Chuyển cơ sở dữ liệu xác thực sang PostgreSQL

**Branch**: `000052-migrate-systemdb-postgres`  
**Ngày tạo**: 2026-12-07  
**Chế độ Spec**: Full  
**Trạng thái**: Đang triển khai
**Ngày reconcile cuối**: Chưa reconcile  
**Người phụ trách**: Luyện Hải Đăng  
**Stakeholder xác nhận**: Luyện Hải Đăng  
**Đầu vào**: Chuyển database xác thực để hỗ trợ đăng nhập người dùng và quản lý vai trò trên PostgreSQL.

<!-- Lifecycle Trạng thái: Bản nháp (/speckit-specify) -> Đang triển khai (/speckit-implement) -> Hoàn thành (/speckit-converge sau khi 0 gap + Reconcile + Final Specialist Review pass; hoặc sửa tay: Đã thay thế bởi <feature-id>). Spec chỉ mô tả WHY + WHAT; HOW thuộc plan.md. Giữ đủ các đề mục §1–§20; mục không liên quan ghi "Không áp dụng — <lý do ngắn>". -->

---

## Nguyên tắc phạm vi

Spec này chỉ mô tả WHY và WHAT. Các chi tiết kỹ thuật (HOW) thuộc về `plan.md`.

---

## 1. Bối cảnh & vấn đề

Các script của database xác thực đang dùng Oracle. Đội vận hành cần dựng database PostgreSQL chứa tài khoản, vai trò và dữ liệu liên quan để người dùng có thể đăng nhập và được nhận diện quyền phù hợp.

**Tổng quan tính năng**: Migration này dựng lại database xác thực từ bộ script hiện có. Phạm vi ưu tiên hồ sơ user, role, liên kết và dữ liệu hỗ trợ xác thực, đồng thời giữ dấu vết đăng nhập để phục vụ kiểm tra.

---

## 2. Mục tiêu

- **MT-001**: Khởi tạo database xác thực từ đầu để người dùng có thể được tra cứu và xác thực.
- **MT-002**: Bảo toàn liên kết user-role, trạng thái bảo mật và lịch sử đăng nhập qua các lần triển khai.

---

## 3. Phạm vi MVP

Trong phiên bản đầu tiên, tính năng PHẢI bao gồm:

- **MVP-001**: Chuyển user, role, liên kết user-role, claims và các trường trạng thái cần thiết cho xác thực.
- **MVP-002**: Chuyển dữ liệu mẫu vai trò/quyền và login history nếu được khai báo trong bộ nguồn, để kiểm thử đăng nhập và phân quyền cơ bản.

---

## 4. Người dùng & Bối cảnh

- **Người dùng chính**: Người dùng đăng nhập; đội vận hành và nhóm kiểm thử quản lý, xác minh tài khoản.
- **Bối cảnh sử dụng**: Khi người dùng đăng nhập vào ứng dụng Flex, hệ thống cần xác minh tài khoản, trạng thái bảo mật và vai trò được gán.
- **Mức độ am hiểu hệ thống/nghiệp vụ**: Người dùng ứng dụng và quản trị viên kỹ thuật.

---

## 5. Kịch bản người dùng *(bắt buộc)*

### US-001 — Dựng nền dữ liệu đăng nhập (P1)

Đội vận hành khởi tạo database xác thực để ứng dụng có thể tìm tài khoản, kiểm tra trạng thái và sử dụng password hash hiện có.

- **Lý do ưu tiên**: Đây là điều kiện để người dùng đăng nhập.
- **Liên quan yêu cầu**: FR-001, FR-002
- **Test độc lập**: Dựng database trống, kiểm kê dữ liệu user/role và kiểm tra việc tra cứu tài khoản cùng trạng thái bảo mật.

**Acceptance Criteria**:
1. **AC-001**: Trên database trống, sau khi khởi tạo có đầy đủ nhóm hồ sơ user, role, liên kết và claims trong phạm vi nguồn.
2. **AC-002**: Tài khoản có password hash và trạng thái khóa/kích hoạt được giữ nguyên để ứng dụng xác thực theo dữ liệu.

### US-002 — Triển khai lại và giữ lịch sử xác thực (P1)

Đội vận hành nâng cấp chuỗi phát hành mà không làm mất tài khoản, role assignment, claims hoặc lịch sử đăng nhập.

- **Lý do ưu tiên**: Tránh người dùng mất quyền hoặc lịch sử sau lần triển khai tiếp theo.
- **Liên quan yêu cầu**: FR-003
- **Test độc lập**: Thay đổi fixture, chạy lại update và đối chiếu số dòng cùng dữ liệu đã thay đổi.

**Acceptance Criteria**:
1. **AC-003**: Chạy lại bản phát hành không reset dữ liệu user/role/claims và không nhân đôi seed.

---

## 6. Trạng thái dữ liệu, lỗi & thao tác lặp

Database trống phải dựng được. Nếu thiếu quyền hoặc gặp object xung đột, migration phải báo lỗi và không ghi nhận hoàn tất. Nếu database bị gián đoạn giữa lúc triển khai, người vận hành có thể nhận biết changeset còn thiếu và tiếp tục an toàn. Tài khoản bị khóa hoặc inactive phải giữ trạng thái nguồn.

---

## 7. Yêu cầu chức năng *(bắt buộc)*

- **FR-001** `[P1]`: Bản phát hành PHẢI tạo đầy đủ dữ liệu user, role, liên kết user-role, claims và login history có trong phạm vi nguồn. *(US-001, AC-001)*
- **FR-002** `[P1]`: Migration PHẢI giữ password hash, trạng thái xác nhận, lockout, MFA và trạng thái active để ứng dụng có thể xác thực theo dữ liệu đã lưu. *(US-001, AC-002)*
- **FR-003** `[P1]`: Triển khai lại KHÔNG ĐƯỢC đặt lại hồ sơ user, role assignment, claims hoặc lịch sử đăng nhập. *(US-002, AC-003)*

---

## 8. Quy tắc nghiệp vụ

- **BR-001**: Tên đăng nhập/email chuẩn hóa cần được duy trì cùng tài khoản để tra cứu và ngăn định danh trùng theo quy tắc nguồn.
- **BR-002**: Một tài khoản có thể được gán một hoặc nhiều vai trò qua liên kết user-role.
- **BR-003**: Password hash và các dấu bảo mật được giữ nguyên; migration không xác minh hay thay mật khẩu người dùng.
- **BR-004**: Trạng thái khóa, số lần đăng nhập sai, MFA và trạng thái hoạt động ảnh hưởng tới khả năng đăng nhập nên phải được bảo toàn.

---

## 9. Thực thể dữ liệu

- **User**: Danh tính đăng nhập và trạng thái bảo mật của một người dùng.
- **Role**: Nhóm quyền được gán cho người dùng.
- **User-role assignment**: Mối liên hệ giữa người dùng và một vai trò.
- **Claim**: Thông tin quyền hoặc thuộc tính gắn với user/role.
- **Login history**: Dấu vết các lần đăng nhập phục vụ tra soát.

---

## 10. Phân quyền & Bảo mật

- **Ai được xem/thao tác**: Ứng dụng xác thực và đội vận hành được phân quyền truy cập database.
- **Dữ liệu nhạy cảm**: Password hash, MFA secret, security stamp, email và thông tin liên hệ.
- **SEC-001**: Credential database phải lấy từ secret store hoặc cấu hình local được bảo vệ; không ghi vào changelog, log hay repository.
- **SEC-002**: Migration PHẢI giữ nguyên password hash/MFA secret, không xuất giá trị nhạy cảm ra output kiểm thử.

---

## 11. Audit & Lịch sử thay đổi

Có. Bảo toàn login history và các trường theo dõi đăng nhập trong user record. Không ghi password/hash/MFA secret vào nhật ký migration.

---

## 12. Yêu cầu phi chức năng

- **NFR-001**: Dữ liệu tiếng Việt ở tên người dùng hiển thị và tên vai trò được bảo toàn đúng dấu.
- **NFR-002**: Chạy lại chuỗi migration không làm thay đổi dữ liệu xác thực đã có.

---

## 13. Tiêu chí thành công *(bắt buộc)*

- **SC-001**: Đối chiếu đầy đủ bảng user, role, liên kết, claims và login history trong nguồn được chọn.
- **SC-002**: Password hash, lockout/MFA/active state và role assignment giữ đúng sau migration.
- **SC-003**: Chạy lại migration không làm mất hoặc nhân đôi dữ liệu mẫu và fixture.

---

## 14. Giả định & Ràng buộc

- **Giả định**: Database đích có tên `flex_identity` trên PostgreSQL; lần đầu dựng từ database trống. Mục tiêu là chuẩn bị nền dữ liệu để người dùng đăng nhập trước.
- **Ràng buộc**: Không chuyển dữ liệu vận hành từ Oracle trong scope này. Giữ password hash nguyên trạng, không đổi thuật toán hoặc reset credential.

---

## 15. Ngoài phạm vi

- Database `systemdb`, cấu hình, phòng ban, chi nhánh và bộ cấp mã.
- Chuyển kết nối ứng dụng sang PostgreSQL và triển khai production.
- Thay đổi thuật toán password hashing, reset mật khẩu hoặc quy trình đăng ký người dùng.

---

## 16. Rủi ro

| Rủi ro | Khả năng | Tác động | Biện pháp giảm thiểu |
|---|---|---|---|
| Password hash hoặc cờ lockout/MFA bị đổi khi chuyển kiểu | Trung bình | Cao | So sánh source/target trên fixture, không biến đổi nội dung nhạy cảm |
| Nguồn role/user schema không đồng nhất giữa các release | Cao | Cao | Đối chiếu từng release và chọn schema cuối có căn cứ trước DDL |
| Thiếu bảng liên kết/claims | Trung bình | Cao | Kiểm kê toàn bộ changelog và nghiệm thu bằng ma trận entity |
| Seed role/quyền mang dữ liệu môi trường cụ thể | Trung bình | Trung bình | Phân loại seed và chỉ đưa dữ liệu demo vào context tường minh |

---

## 17. Phụ thuộc

Bộ script `flex-database/old_data/aspnetidentity/` là nguồn đối chiếu, gồm migrations, seeders, changelog releases và login history.

---

## 18. Câu hỏi mở

Không có câu hỏi chặn phạm vi. Chọn bộ schema cuối cho roles/permissions và phân loại seed cần được chứng minh trong plan từ các release nguồn.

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

- **Trạng thái**: CÓ CẬP NHẬT
- **Căn cứ**: §1–5 bổ sung luồng người dùng đăng nhập và trách nhiệm vận hành hồ sơ; §8–9 xác định quy tắc và đối tượng tài khoản, vai trò, liên kết vai trò, thông tin quyền và lịch sử đăng nhập. Đây là thay đổi business flow, actor responsibility và business entities.
- **Tài liệu đã cập nhật**: Tạo `docs/business/16-user-login-and-roles.md` và thêm vào `docs/business/business-docs-index.md`. Gỡ liên kết đặc tả đã lỗi thời khỏi `docs/business/15-systemdb-configuration-departments-branches.md` vì tài liệu đó chỉ mô tả systemdb.



