# Data model (state repo)

```text
ci/last-ci.json                           # thêm artifactVersion, createdAt
releases/<version>/release.json           # mới, bất biến
releases/<version>/schema.sql             # mới, bất biến
databases/flex_core/<env>/last-success.json   # thêm artifactVersion
databases/flex_core/<env>/pending.json        # thêm artifactVersion
databases/flex_core/<env>/verified/<version>.json  # đổi khóa từ digest
```

## Bản phát hành
`release.json` giữ toàn bộ trường hiện có (`commit`, `imageRef`, `imageDigest`, `schemaHash`, `postgresImage`, `ciBuild`...), thêm `artifactVersion` và `createdAt` (UTC ISO-8601).

**Quy tắc kiểm tra khi deploy**: `artifactVersion` = tên đã chọn; `commit` bắt đầu bằng `shortSha`; `sha256(schema.sql)` = `schemaHash`; image pull theo digest khớp `imageDigest`.

**Phiên bản hợp lệ**: `^v?[0-9]+(\.[0-9]+)*-[a-f0-9]{7}(-r[0-9]+)?$`

## Tương thích
- File mốc cũ thiếu `artifactVersion` vẫn đọc được; không script nào bắt buộc trường này ở mốc cũ.
- `verified/<digest>.json` cũ giữ nguyên, không còn được dùng; uat/prod chưa có mốc nào.
- Không chuyển bản build 301/302 sang `releases/`.
