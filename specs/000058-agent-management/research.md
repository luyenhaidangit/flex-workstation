# Research: Hoàn thiện quản lý AI Agent

Căn cứ là code và cấu hình đọc ngày 2026-12-28 trong các repo ở [repos.md](./repos.md). Không cần package mới cho code sản phẩm.

## Hiện trạng đáng chú ý

- `Agent` chỉ có tên, mô tả, trạng thái. Trang cấu hình đã có ô chỉ dẫn và ảnh nhưng không gửi lên.
- API nhận `status` khi tạo và sửa, nên client đặt được trạng thái bất kỳ.
- `UnitOfWork` nhận diện trùng tên qua `ix_agents_name`, trong khi script cũ tạo `uq_agents_name`. Hai yêu cầu tạo trùng tên cùng lúc sẽ trả lỗi 500 thay vì báo trùng. Trang Facebook cũng lệch tương tự (`ix_facebook_page_connections_facebook_page_id` và `idx_facebook_page_connections_page`).
- `ChatService` và các kênh không đọc trạng thái Agent, đúng với phần ngoài phạm vi của spec.
- Project test bị xóa ở commit `912ef67` (2026-09-05).

## TQ-001 — Database đích

- **Bằng chứng mâu thuẫn**: `core/architecture/system-map.md` ghi `agentdb` riêng (2026-08-01). `flex-database/docs/database-catalog.md` ghi `flex_core` là database dùng chung duy nhất; `old_data/agentdb` là "Tham khảo, chưa xác nhận đích"; pipeline trong `flex-jenkins` chỉ triển khai `flex_core`.
- **Decision**: `flex_core`, người dùng chốt ngày 2026-12-28. Release mới `1.0.0.2`, vì `1.0.0.1` đã có tag triển khai trên dev.
- **Rationale**: dùng được pipeline, kiểm tra và quy ước hiện có.
- **Alternatives considered**: `databases/agentdb` riêng — phải sửa pipeline hoặc chạy migration tay.
- **Hệ quả**: service chỉ có một `AppDbContext`, nên phải đưa đủ bảy bảng nó đang ánh xạ (cộng bảng ảnh mới là tám) sang `flex_core`, không chỉ bảng Agent. Không đưa `agent_channels` và `agent_channel_providers` vì chưa được ánh xạ.

## TQ-002 — Lưu ảnh đại diện

- **Decision**: bảng `agent_avatars` trong `flex_core`, quan hệ 1-1 với `agents`. Ảnh gửi kèm yêu cầu tạo hoặc sửa dưới dạng base64 và lưu trong cùng transaction. Đọc ảnh qua endpoint riêng.
- **Rationale**: ảnh tối đa 2 MB, số Agent nhỏ; lưu một lần nên không có tình huống Agent đã tạo mà ảnh lỗi. Tách bảng để danh sách không tải nội dung ảnh. Base64 của 2 MB khoảng 2,7 MB, dưới giới hạn 50 MB của Nginx và 30 MB mặc định của Kestrel.
- **Alternatives considered**: MinIO — thêm SDK, bucket, secret và xử lý lệch giữa hai nơi lưu. Endpoint tải ảnh riêng — có trạng thái lưu nửa chừng. Data URL trong danh sách — phản hồi quá lớn.

## TQ-003 — Hiển thị ảnh cần đăng nhập

- **Decision**: component `app-agent-avatar` tải ảnh qua `HttpClient` để có token, tạo object URL và thu hồi khi hủy. `avatarUpdatedAt` cho biết có ảnh hay không và khi nào phải tải lại.
- **Rationale**: thẻ `<img>` không gửi được bearer token; SEC-001 yêu cầu đăng nhập.
- **Alternatives considered**: endpoint ảnh công khai — vi phạm SEC-001. Token trên URL — lộ token vào log.

## TQ-004 — Vòng đời trạng thái

- **Decision**: giữ mã `inactive`, `active`, `suspended`, ứng với "Chưa phát hành", "Đã phát hành", "Ngừng hoạt động". Quy tắc chuyển nằm trong thực thể `Agent`; mỗi thao tác có endpoint riêng. Tạo và sửa không nhận trạng thái nữa.
- **Rationale**: không đổi dữ liệu và giữ một nơi duy nhất quyết định chuyển trạng thái.
- **Alternatives considered**: giữ `status` trong yêu cầu sửa — chính là nguyên nhân lưu làm đổi trạng thái.

## TQ-005 — Xóa khi trạng thái vừa đổi

- **Decision**: `Status` là concurrency token của EF Core. Lệnh ghi sau khi trạng thái đã đổi sẽ không khớp dòng nào và được trả thành 409 kèm trạng thái hiện tại.
- **Rationale**: chặn được tình huống AC-017 mà không cần cột mới hay khóa. Hai người chỉ sửa nội dung thì lần lưu sau vẫn được giữ, đúng §6 của spec.
- **Alternatives considered**: `xmin` — từ chối cả lần sửa nội dung sau, trái spec. Chỉ kiểm tra trước khi xóa — còn khe hở.

## TQ-006 — An toàn nội dung chỉ dẫn

- **Decision**: lưu HTML do CKEditor sinh. Chỉ hiển thị qua CKEditor, kể cả chế độ xem; không dùng `innerHTML` hay bỏ qua bộ lọc của Angular. Giới hạn 10.000 ký tự tính trên chuỗi HTML đã lưu. Nội dung rỗng sau khi bỏ thẻ được coi là thiếu.
- **Rationale**: CKEditor chỉ dựng những thành phần có trong schema của nó. Cách này không cần thêm thư viện làm sạch HTML.
- **Alternatives considered**: thêm HtmlSanitizer — chưa cần khi chưa có nơi nào hiển thị HTML thô. Nơi mới hiển thị nội dung này phải đánh giá lại.

## TQ-007 — Bộ test backend

- **Decision**: dựng lại `tests/Flex.Agent.Tests` chỉ cho quản lý Agent, dùng xUnit và EF Core InMemory như project cũ. Người dùng chốt ngày 2026-12-28.
- **Giới hạn**: InMemory không kiểm unique index. Trùng tên đồng thời được kiểm trên PostgreSQL theo [quickstart.md](./quickstart.md).

## TQ-008 — Chặn rời trang khi chưa lưu

- **Decision**: guard `canDeactivate` cho các route của trang chi tiết, dùng lại modal xác nhận đang có; thêm `beforeunload` cho việc đóng tab.
- **Rationale**: nút Hủy đã hỏi xác nhận nhưng menu và nút quay lại thì chưa.
