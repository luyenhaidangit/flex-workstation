# Hợp đồng phát hành

## Workflow dùng chung `flex-k8s/.github/workflows/app-build.yml` (`workflow_call`)

| Đầu vào | Ý nghĩa |
|---|---|
| `app` | `flex-auth-service`, `flex-api-gateway` hoặc `flex-microfrontend` |
| `stack` | `dotnet` hoặc `angular` |
| `publish` | `false`: test và thử build. `true`: thêm push image và gọi triển khai |

Secret chỉ truyền khi phát hành: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `DEPLOY_DISPATCH_TOKEN`.

Mỗi repo ứng dụng có hai workflow: `pr.yml` (`pull_request`, `publish: false`, không truyền secret) và `release.yml` (`push` vào `main`, bỏ qua `**.md` và `docs/**`, `publish: true`).

## Workflow `flex-k8s/.github/workflows/deploy.yml` (`workflow_dispatch`)

| Đầu vào | Quy tắc |
|---|---|
| `app` | Một trong ba ứng dụng |
| `tag` | `^sha-[0-9a-f]{12}$`, phải có trên Docker Hub |
| `source` | `ci` hoặc `manual` (mặc định, dùng để quay lại) |
| `seq` | Bắt buộc với `ci`; nhỏ hơn số đang ghi thì bỏ qua |

Mỗi ứng dụng một nhóm `concurrency`, không hủy lượt đang chạy hoặc đang chờ. Kết quả: thành công, bỏ qua, đã quay về bản cũ (báo lỗi), thất bại (báo lỗi).

## Endpoint phiên bản

Ẩn danh, chỉ đọc, trả `{"version":"sha-<12 ký tự>"}`:

| Ứng dụng | Đường dẫn |
|---|---|
| FE | `GET /version.json` |
| Gateway | `GET /api/version` |
| Auth | `GET /api/auth/version` (Gateway thêm route ẩn danh) |

## Kiểm tra sau triển khai

Trong 3 phút, ở `https://flex.luyenhaidangit.pro`:

1. Endpoint phiên bản trả đúng tag 5 lần liên tiếp.
2. `POST /api/auth/login` với tài khoản không tồn tại trả HTTP 400 và mã `INVALID_CREDENTIALS`. Kết quả này chứng minh Gateway, Auth và database đều phản hồi.

Đúng phiên bản mà đăng nhập hỏng 6 lần liên tiếp thì kết luận lỗi ngay. Không đạt thì trả lại bản đang chạy trước đó (không có thì tag cũ trong Git); phát hiện và quay về nằm trong 5 phút (NFR-003). Endpoint phiên bản có phản hồi trước khi triển khai: ghi "đã quay về bản cũ". Không phản hồi: ghi "thất bại, chưa có bản tốt".
