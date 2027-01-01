# Data model

Không có database hay schema. Bảng dưới là dữ liệu file và secret mà job đọc/ghi.

| Thực thể | Nơi lưu | Job làm gì | Ràng buộc |
| --- | --- | --- | --- |
| Danh sách khoá | `env/mounts/openbao/secrets.list` | Đọc | Mỗi dòng `<secret> <khoá>`; tên chỉ gồm ký tự an toàn, kiểm hết trước khi ghi |
| Danh sách reader | `env/mounts/openbao/readers.list` | Đọc | `<service> <secret>[,...] [uid:gid]`; dòng sai bị bỏ qua và job đỏ |
| Token đồng bộ | `/run/flex-secrets/openbao_sync/token` | Đọc, gia hạn | Do `bao-init.sh --setup` tạo |
| Token Jenkins | `/run/flex-secrets/jenkins_vault/casc_vault` | Đọc, gia hạn | Khoá `CASC_VAULT_TOKEN` |
| Token reader | `/run/flex-secrets/<service>_vault/vault` | Đọc, tạo, gia hạn | Xem `contracts/token-delivery.md` |
| Token k3s | Secret `external-secrets/openbao-reader` | So sánh, patch | Khoá `token` |

## Trạng thái token reader

| Hiện tại | Điều kiện | Tiếp theo |
| --- | --- | --- |
| Chưa có file | Có dòng trong danh sách | Cấp token, ghi file |
| Có file, token hợp lệ | — | Giữ nguyên, gia hạn |
| Có file, token hết hiệu lực | Không liên lạc lỗi | Cấp token mới, ghi đè |
| Có file, không kiểm tra được token | Lỗi kết nối | Giữ file, job đỏ |
