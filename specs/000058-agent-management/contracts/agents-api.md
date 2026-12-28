# Contract: Agents API

Mọi endpoint yêu cầu đăng nhập và đi qua route gateway có sẵn `/api/v1/agents/{**catch-all}`. Thành công trả `Result` như hiện tại; lỗi trả `{ code, message }`.

| Method | Path | Thay đổi | Thành công |
|---|---|---|---|
| GET | `/api/v1/agents` | Thêm `category`, `avatarUpdatedAt`; không có `instructions` | 200 |
| GET | `/api/v1/agents/{id}` | Thêm `category`, `instructions`, `avatarUpdatedAt` | 200 |
| POST | `/api/v1/agents` | Thêm trường; bỏ `status`; luôn tạo `inactive` | 201 |
| PUT | `/api/v1/agents/{id}` | Thêm trường; bỏ `status`; không đổi trạng thái | 200 |
| DELETE | `/api/v1/agents/{id}` | Chỉ xóa Agent `inactive` | 204 |
| GET | `/api/v1/agents/{id}/avatar` | Mới, trả nội dung ảnh | 200 |
| POST | `/api/v1/agents/{id}/publish` | Mới | 200, Agent sau thay đổi |
| POST | `/api/v1/agents/{id}/deactivate` | Mới | 200, Agent sau thay đổi |
| POST | `/api/v1/agents/{id}/reactivate` | Mới | 200, Agent sau thay đổi |

## Yêu cầu tạo và sửa

```json
{
  "name": "Trợ lý kế toán",
  "description": "Hỗ trợ tra cứu nghiệp vụ",
  "category": "finance_accounting",
  "instructions": "<p>Bạn là trợ lý kế toán.</p>",
  "avatarBase64": null,
  "publishLocations": []
}
```

- `avatarBase64` là nội dung base64, không có tiền tố `data:`. Bỏ trống hoặc `null` nghĩa là giữ ảnh hiện có.
- `publishLocations` giữ hành vi hiện tại.
- `status` nếu client cũ còn gửi sẽ bị bỏ qua.

## Phản hồi ảnh

`Content-Type` theo định dạng đã xác định, kèm `X-Content-Type-Options: nosniff` và `Cache-Control: private, no-cache`.

## Mã lỗi

| HTTP | Code | Khi nào |
|---|---|---|
| 400 | `AGENT_NAME_REQUIRED` | Thiếu tên (đã có) |
| 400 | `AGENT_CATEGORY_INVALID` | Thiếu hoặc sai nhóm |
| 400 | `AGENT_INSTRUCTIONS_REQUIRED` | Chỉ dẫn rỗng |
| 400 | `AGENT_AVATAR_INVALID` | Sai định dạng, quá 2 MB hoặc base64 hỏng |
| 400 | `AGENT_INCOMPLETE` | Phát hành hoặc kích hoạt lại khi thiếu nhóm hoặc chỉ dẫn |
| 404 | `AGENT_NOT_FOUND` | Không có Agent (đã có) |
| 404 | `AGENT_AVATAR_NOT_FOUND` | Agent dùng ảnh mặc định |
| 409 | `AGENT_NAME_DUPLICATE` | Trùng tên, kể cả tạo đồng thời |
| 409 | `AGENT_STATUS_CONFLICT` | Trạng thái hiện tại không cho phép thao tác; `message` nêu trạng thái đó |

Lỗi độ dài trường vẫn do model validation trả 400 như hiện tại.

## Tương thích

Đây là thay đổi phá vỡ với client cũ: `category` và `instructions` thành bắt buộc, `status` không còn tác dụng. Client duy nhất tìm thấy trong workspace là `flex-microfrontend`, nên hai repo phải phát hành cùng đợt.
