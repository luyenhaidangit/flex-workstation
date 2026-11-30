# Contract: đăng nhập qua cổng API (000046)

Không thêm endpoint mới. Feature này cố định hành vi và chính sách đăng nhập của các endpoint hiện có khi đi qua cổng API.

## Điểm vào

Trình duyệt chỉ gọi một địa chỉ cùng origin với giao diện web, đường dẫn bắt đầu bằng `/api/`. Nginx trong k8s chuyển tới gateway; gateway chuyển tới auth.

## Route ở gateway

| Route | Đường dẫn | Chính sách | Cluster đích |
| --- | --- | --- | --- |
| `auth-login` | `/api/auth/login` | `anonymous` | `auth-service` |
| `auth-api` | `/api/auth/{**catch-all}` | `default` (cần người dùng đã xác thực) | `auth-service` |

Route `auth-login` phải được so khớp trước `auth-api` (đường dẫn cụ thể thắng đường dẫn catch-all). Các route `agent-*` không thay đổi.

## Endpoint của auth

| Phương thức, đường dẫn | Xác thực | Kết quả thành công | Lỗi chính |
| --- | --- | --- | --- |
| `POST /api/auth/login` | Không | Phiên làm việc (token có hạn) | 400 thông tin sai hoặc thiếu, thông báo chung không tiết lộ sai tên hay sai mật khẩu |
| `POST /api/auth/logout` | Bearer | Kết thúc phiên ở phía giao diện | 401 khi thiếu hoặc sai token |
| `GET /api/auth/me` | Bearer | Thông tin người dùng hiện tại | 401 khi thiếu hoặc sai token |

Body và định dạng phản hồi giữ nguyên hiện trạng (`Result` của `flex-auth-service`); không đổi trường nào.

## Mã trạng thái do gateway trả

| Tình huống | Mã |
| --- | --- |
| Không có token hoặc token hết hạn/không hợp lệ tới route cần đăng nhập | 401, không chuyển tiếp tới auth |
| Auth không có đích khả dụng | 503 |
| Auth quá thời gian chờ (4 giây) | 504 |
| Lỗi truyền tải khác | 502 |

## Health

| Dịch vụ | Endpoint | Dùng cho |
| --- | --- | --- |
| Auth | `GET /health` (công khai, trả 200) | startup, readiness, liveness của k8s; health check chủ động của YARP |
| Gateway | `GET /health/live`, `GET /health/ready` | liveness và readiness của k8s |
| FE | `GET /healthz` của container nginx | readiness và liveness của k8s |
| Nginx k8s | `GET /healthz` | đã có |

## Tương thích

Không phá vỡ: `login` vẫn công khai; chỉ các đường dẫn khác dưới `/api/auth/` bắt đầu bị cổng chặn khi thiếu token, vốn đã bị auth từ chối. Consumer duy nhất là giao diện web `flex-microfrontend`.
