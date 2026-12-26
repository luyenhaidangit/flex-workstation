# Contract: job database

## `database/flex-database-deploy` (khai báo trong Job DSL)

| Tham số | Loại | Mặc định | Ghi chú |
|---|---|---|---|
| `ENVIRONMENT` | choice | `dev` | `dev`, `uat`, `prod` |
| `ARTIFACT_VERSION` | Active Choices, một lựa chọn | bản mới nhất | Thay `CI_BUILD` |
| `PINNED_VERSION` | string | rỗng | Trigger tự động dùng; người vận hành chỉ nhập khi cần bản cũ ngoài danh sách 20 bản. Có giá trị thì được ưu tiên |
| `MODE` | choice | `UPDATE` | `UPDATE`, `PREVIEW`, `RECONCILE`, `RESUME` |
| `BACKUP` | boolean | false | Như cũ |

Stage: Lấy bản phát hành → Xem trước → Phê duyệt (timeout 15 phút) → Áp dụng và xác minh.
Phê duyệt: `RECONCILE`, `RESUME` mọi môi trường; `UPDATE` ở uat, prod. Thông báo nêu môi trường và phiên bản.

## `database/flex-database-ci`
- Tham số không đổi. Bỏ `copyArtifactPermission`.
- Khi bản **chưa được xác minh ở `dev`** và nội dung artifact của commit đang build còn khớp đỉnh `main` (kể cả lượt thoát sớm): ghi `release/artifact-version.txt`, rồi stage "Triển khai dev" gọi deploy (`wait: false`) với `ENVIRONMENT=dev`, `MODE=UPDATE`, `PINNED_VERSION=<version>`, `BACKUP=false`.
- Đặt tên build (`currentBuild.displayName`) theo phiên bản khi lượt đó phát hành hoặc gọi deploy; số build vẫn giữ để tra log.

## Breaking change
`CI_BUILD` bị bỏ. Consumer duy nhất là người vận hành.
