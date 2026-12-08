# Nghiệp vụ nền tảng — Đăng nhập và vai trò người dùng

## Mục đích và phạm vi

Tài liệu mô tả nền dữ liệu danh tính giúp người dùng Flex đăng nhập và nhận đúng vai trò được giao. Phạm vi hiện tại tập trung vào tài khoản, trạng thái bảo mật, liên kết vai trò và dấu vết đăng nhập; chưa bao gồm thay đổi quy trình đăng ký, đặt lại mật khẩu hay chuyển ứng dụng sang nền tảng xác thực mới. Xem [đặc tả chuyển cơ sở dữ liệu xác thực](../../specs/000052-migrate-systemdb-postgres/spec.md).

## Bối cảnh nghiệp vụ

Người dùng cần được nhận diện trước khi sử dụng các chức năng của ứng dụng. Khi đăng nhập, hệ thống tra cứu tài khoản, kiểm tra trạng thái bảo mật và xác định các vai trò đã được gán. Đội vận hành và nhóm kiểm thử duy trì, xác minh nền dữ liệu này để bảo đảm tài khoản bị khóa hoặc không hoạt động không bị xem như tài khoản hợp lệ.

## Vai trò trong thị trường thực tế

```text
Người dùng → Đăng nhập ứng dụng → Hệ thống xác minh tài khoản và vai trò
                                  └─ Phạm vi tài liệu này
Đội vận hành / Nhóm kiểm thử → Duy trì và xác minh hồ sơ
```

| Vai trò | Trách nhiệm thực tế | Trong FlexSim MVP này |
|---|---|---|
| Người dùng ứng dụng | Dùng tài khoản được cấp để truy cập ứng dụng | Đăng nhập bằng thông tin tài khoản hiện có |
| Đội vận hành | Duy trì nền hồ sơ và trạng thái tài khoản | Khởi tạo, kiểm tra dữ liệu tài khoản và vai trò |
| Nhóm kiểm thử | Xác minh tài khoản và quyền trong môi trường thử nghiệm | Đối chiếu đăng nhập, trạng thái bảo mật và vai trò |

## Luồng nghiệp vụ đầu-cuối

1. **Trong phạm vi** — Đội vận hành khởi tạo hồ sơ người dùng, vai trò và liên kết vai trò cần thiết.
2. **Trong phạm vi** — Người dùng gửi thông tin đăng nhập cho ứng dụng.
3. **Trong phạm vi** — Hệ thống tra cứu tài khoản, kiểm tra trạng thái bảo mật và dùng thông tin xác thực đã lưu để xác minh.
4. **Trong phạm vi** — Sau khi nhận diện tài khoản, hệ thống xác định vai trò được gán để phục vụ việc phân quyền.
5. **Trong phạm vi** — Dấu vết đăng nhập được lưu để hỗ trợ tra soát.
6. **Ngoài phạm vi** — Quy trình cấp tài khoản mới, đổi thuật toán mật khẩu và triển khai chuyển ứng dụng sang nền tảng xác thực mới được xử lý ở phạm vi khác.

## Đối tượng nghiệp vụ và đầu ra

| Đối tượng | Ý nghĩa trong MVP này |
|---|---|
| Tài khoản người dùng | Danh tính dùng để đăng nhập cùng trạng thái bảo mật liên quan |
| Vai trò | Nhóm quyền có thể được gán cho một hoặc nhiều người dùng |
| Liên kết người dùng-vai trò | Cho biết người dùng được giao những vai trò nào |
| Thông tin quyền gắn kèm | Thuộc tính hoặc quyền liên quan đến người dùng hay vai trò |
| Lịch sử đăng nhập | Dấu vết phục vụ tra soát các lần đăng nhập |

## Quy tắc nghiệp vụ

- Tên đăng nhập và email cần giữ đúng quy tắc chuẩn hóa của nguồn để có thể tra cứu nhất quán và tránh định danh trùng.
- Một người dùng có thể được gán một hoặc nhiều vai trò, vì trách nhiệm sử dụng ứng dụng có thể khác nhau.
- Thông tin xác minh mật khẩu hiện có và dấu bảo mật phải được giữ nguyên để người dùng tiếp tục đăng nhập mà không bị yêu cầu đặt lại mật khẩu.
- Trạng thái khóa, số lần đăng nhập sai, MFA và trạng thái hoạt động ảnh hưởng đến khả năng đăng nhập; cần được bảo toàn để không vô tình cho phép tài khoản không hợp lệ.
- Việc dựng lại môi trường không được làm mất người dùng, vai trò đã gán hoặc lịch sử đăng nhập.

## Kịch bản và ngoại lệ

| Tình huống | Kết quả nghiệp vụ mong đợi |
|---|---|
| Tài khoản hợp lệ có thông tin xác minh và trạng thái phù hợp | Hệ thống có thể tra cứu tài khoản để xác thực |
| Tài khoản đang khóa hoặc không hoạt động | Trạng thái được giữ để hệ thống không xử lý như tài khoản đang hoạt động |
| Người dùng có nhiều vai trò | Các vai trò đã gán được xác định đầy đủ |
| Môi trường được khởi tạo hoặc cập nhật lại | Hồ sơ và dấu vết đăng nhập hiện có không bị đặt lại hoặc nhân đôi |

## Ngoài phạm vi

- Tạo tài khoản mới, đăng ký người dùng và quy trình cấp quyền tự phục vụ.
- Đổi thuật toán xác minh mật khẩu hoặc đặt lại mật khẩu.
- Chuyển kết nối ứng dụng và triển khai nền tảng xác thực mới.
- Quản lý cấu hình hệ thống, phòng ban và chi nhánh; xem tài liệu [quản trị cấu hình, phòng ban và chi nhánh](15-systemdb-configuration-departments-branches.md).

## Truy vết và nguồn tham khảo

- [Đặc tả chuyển cơ sở dữ liệu xác thực](../../specs/000052-migrate-systemdb-postgres/spec.md): mục tiêu, vai trò, kịch bản và quy tắc bảo toàn hồ sơ đăng nhập.
