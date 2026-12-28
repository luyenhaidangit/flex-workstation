# Hợp đồng phát hành

Mở rộng `specs/000057-automate-app-cicd/contracts/release-contract.md`; phần không nêu ở đây giữ nguyên.

## `app-build.yml`

| Đầu vào mới | Mặc định | Ý nghĩa |
|---|---|---|
| `check_image` | `false` | `true`: kiểm tra nội dung image trước khi push; có vi phạm thì dừng |

`app` nhận thêm `flex-agent-service`. Ba repo đang gọi không phải sửa.

## `scripts/release/check-image.sh <image>`

| Mã thoát | Ý nghĩa |
|---|---|
| 0 | Không có vi phạm |
| 1 | Có vi phạm; mỗi dòng `VI PHẠM: <file> > <tên khóa>`, không in giá trị |
| 2 | Sai tham số hoặc không đọc được image |

## `deploy.yml` và `verify.sh`

- Danh sách ứng dụng thêm `flex-agent-service`.
- Secret `RELEASE_CHECK_PASSWORD` của repo `flex-k8s` bắt buộc khi `app=flex-agent-service`; thiếu thì dừng ở bước kiểm tra đầu vào, chưa ghi tag.
- Với `flex-agent-service`, sau khi đúng phiên bản 5 lần liên tiếp: đăng nhập `release-check`, gọi `GET /api/v1/agents` kèm token, cần HTTP 200. Không đạt 6 lần liên tiếp thì thoát mã 11. Token và mật khẩu không được in ra.
- Ba ứng dụng còn lại kiểm tra như cũ.

## Endpoint của `flex-agent-service`

| Endpoint | Đăng nhập | Kết quả |
|---|---|---|
| `GET /api/v1/agents/version` | Không | `{"version":"sha-<12 ký tự>"}` |
| `GET /health` | Không | 200; không kiểm tra database, chỉ dùng trong cụm |
| `GET /api/channels/instagram/connections` | **Có (đổi)** | 401 khi chưa đăng nhập |

Mọi endpoint khác cần đăng nhập, trừ `/`, `GET /api/channels/facebook/callback`, `GET /api/channels/instagram/callback` và `/api/webhooks/instagram`.
