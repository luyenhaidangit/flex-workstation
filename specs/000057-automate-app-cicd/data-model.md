# Data model

Không có bảng mới. Trạng thái phát hành nằm trong Git và cụm.

| Thực thể | Nơi lưu | Trường | Quy tắc |
|---|---|---|---|
| Bản phát hành | Docker Hub | `luyenhaidangit/<app>:sha-<12 ký tự commit>` | Không ghi đè; tag đã có thì bỏ qua build |
| Phiên bản mong muốn | `flex-k8s/manifests/<app>/deployment.yaml` | `image`; annotation `flex.io/release-seq` trên Deployment | Chỉ `deploy.yml` sửa |
| Lần triển khai | Lịch sử Git và Actions của `flex-k8s` | app, tag cũ, tag mới, nguồn, người kích hoạt, kết quả | Commit nêu đủ các trường |
| Bí mật | OpenBao `flex/auth-service`, `flex/notification` | Xem [secret-contract](contracts/secret-contract.md) | Không lưu giá trị nơi khác ngoài Secret trong cụm |

`release-seq` là số thứ tự lần chạy workflow phát hành của repo ứng dụng. Triển khai từ CI với số nhỏ hơn số đang ghi thì bỏ qua. Quay lại có chủ đích không đổi số này.

## Quyền role `flex_auth_app` trên `flex_core`

- `CONNECT` database, `USAGE` schema `public`; không sở hữu đối tượng nào.
- `SELECT, INSERT, UPDATE, DELETE` trên bảng nghiệp vụ; `USAGE, SELECT` trên sequence.
- Quyền mặc định áp cho bảng và sequence mới do `flex_core_migrator` tạo.
- Không có quyền trên `databasechangelog`, `databasechangeloglock`; không có quyền tạo, sửa cấu trúc.
