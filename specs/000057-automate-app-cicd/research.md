# Research: Tự động hóa CI/CD cho các ứng dụng Flex

## Hiện trạng đã kiểm chứng (2026-12-27)

- Server dev: 3,8 GB RAM, còn khoảng 1,3 GB; Jenkins chiếm 654 MB. k3s `v1.37.2`, Argo CD `v3.5.7` (tắt notifications).
- Argo CD Application `flex` bao cả `manifests/`, đồng bộ bằng tay.
- Pod gọi `https://bao.luyenhaidangit.pro.` (có dấu chấm cuối) trả 200. Bỏ dấu chấm thì phân giải nhầm sang `bkcloud.vn` và hết thời gian chờ (sự cố L1 đã biết), nên pod cần `ndots: 1`.
- Cổng SMTP 587 và 465 của Gmail mở từ server.
- Image trên Docker Hub ở chế độ công khai. `flex-k8s`, `flex-auth-service` là repo công khai; `flex-api-gateway`, `flex-microfrontend` trả 404 khi truy cập ẩn danh, tức là riêng tư.
- Test hiện có: Auth có một project unit test; Gateway không có; FE có 139 file spec, chưa biết có chạy đạt không.
- `flex_core` chỉ có role `flex_core_migrator` (chủ sở hữu bảng).
- Đăng nhập sai trả HTTP 400 với mã `INVALID_CREDENTIALS` (`ExceptionHandlingMiddleware.cs`).

## R1 — Nơi build

- **Quyết định**: GitHub Actions, máy của GitHub.
- **Lý do**: build Angular cần tới 4 GB, vượt RAM server (NFR-004). Kết quả hiện ngay trên PR. `flex-database` đã dùng mẫu này cho PR.
- **Loại**: Jenkins trên server (thiếu RAM, còn vướng `TD-001`); máy build riêng (thêm chi phí).
- **Đánh đổi**: hai repo riêng tư dùng hạn mức phút miễn phí của GitHub.

## R2 — Đưa bí mật vào cụm

- **Quyết định**: External Secrets Operator (ESO), chart `3.0.0`, provider Vault trỏ OpenBao, KV v2, token chỉ đọc.
- **Lý do**: cách làm phổ biến với Kubernetes, khai báo trong Git, tự cập nhật định kỳ. Bảng hỗ trợ của ESO 3.0 ghi Kubernetes 1.37. Giấy phép Apache-2.0.
- **Rủi ro**: provider OpenBao được ESO xếp mức alpha và chỉ ghi nhận thử với OpenBao 2.2.0; hệ thống dùng 2.4.0. Phải thử trước (spike) rồi mới làm tiếp.
- **Phương án dự phòng**: chạy `k8s-secret-sync` của Jenkins theo lịch và mở rộng cho Secret ứng dụng.
- **Loại**: chép tay bằng `set-secret.sh` (chính là vấn đề cần bỏ); Sealed Secrets (thêm nguồn bí mật thứ hai ngoài OpenBao).

## R3 — Chặn giá trị `CHANGE_ME`

- **Quyết định**: template của ExternalSecret dùng hàm có sẵn `index` (ví dụ `index .jwt_secret_key 31`) để bắt buộc độ dài tối thiểu: 32 ký tự cho khóa ký, 12 cho mật khẩu, 10 cho khóa `notification`. `CHANGE_ME` dài 9 ký tự nên luôn bị từ chối.
- **Lý do**: ESO đã bỏ hàm `fail`. `index` báo lỗi khi chuỗi ngắn và thông báo không chứa giá trị. `slice` không dùng được vì ESO nạp hàm cùng tên của Sprig, chỉ nhận danh sách.
- **Đã thử (2026-12-27, T039)**: ESO `3.0.0` với OpenBao `2.4.0` tạm trên k3s dev. `CHANGE_ME` và 31 ký tự bị từ chối, 32 ký tự được nhận; template lỗi hoặc store sai địa chỉ thì `Ready=False` và Secret cũ giữ nguyên; Secret có sẵn được nhận quản lý; token chỉ đọc bị từ chối ngoài phạm vi; log không chứa giá trị; ESO dùng khoảng 40 MB.

## R4 — Token để ESO đọc OpenBao

- **Quyết định**: thêm reader `external-secrets` vào `readers.list`; `openbao-sync` tự ghi token vào Secret `openbao-reader` trong k3s.
- **Lý do**: tận dụng cơ chế tạo, gia hạn token đang có; job đã chạy trên host bằng root nên không cần bước tay.
- **Loại**: Kubernetes auth của OpenBao (cần root token để bật và mở đường mạng từ OpenBao tới API k3s).

## R5 — Ứng dụng nhận bí mật mới

- **Quyết định**: ESO tự cập nhật Secret; người vận hành bấm **Restart** trên Deployment ở giao diện Argo CD. Không cài Reloader.
- **Lý do**: Pod nạp bí mật qua biến môi trường nên phải khởi động lại. Bí mật hiếm khi đổi; chủ động giúp nhập nhiều khóa rồi khởi động lại một lần, đổi khóa ký cho hai ứng dụng cùng lúc, và bớt một thành phần có quyền sửa Deployment.
- **Lần đầu**: Pod đang chờ Secret tự chạy khi Secret xuất hiện, không cần khởi động lại.
- **Loại**: Stakater Reloader (người dùng chọn bỏ ngày 2026-12-27).
- **Đánh đổi**: quên khởi động lại thì ứng dụng dùng giá trị cũ tới lần khởi động sau.
- **Cần thử**: thao tác Restart không làm `flex-apps` báo lệch.

## R6 — Triển khai và quay về bản cũ

- **Quyết định**: workflow `deploy.yml` trong `flex-k8s` ghi tag vào manifest, Argo CD tự đồng bộ, workflow kiểm tra qua URL công khai và trả lại tag cũ khi không đạt.
- **Lý do**: phiên bản mong muốn luôn nằm trong Git; không cần cấp quyền vào cụm cho GitHub. Với 1 replica, chiến lược mặc định (`maxUnavailable` 25% làm tròn xuống 0) giữ Pod cũ tới khi Pod mới sẵn sàng.
- **Loại**: Argo Rollouts (thêm thành phần cho một replica); gọi API Argo CD (thêm token, vướng kế hoạch giới hạn IP của `/argocd`); Argo CD Image Updater (không kiểm tra và không tự quay về).
- `selfHeal` tắt: Argo CD chỉ báo lệch, không tự ghi đè, đúng FR-010 và BR-006.

## R7 — Ứng dụng gọi triển khai

- **Quyết định**: repo ứng dụng gọi `workflow_dispatch` của `flex-k8s` bằng fine-grained token chỉ trên repo này.
- **Lý do**: token chỉ kích hoạt được quy trình đã kiểm tra đầu vào, không sửa được manifest. Mọi lượt triển khai và quay lại đi qua một chỗ.
- **Cần thử**: quyền tối thiểu dự kiến là `Actions: Read and write`; tài liệu đã đọc không ghi rõ.
- **Loại**: deploy key có quyền ghi `flex-k8s` (sửa được mọi manifest).

## R8 — Tài khoản database của Auth

- **Quyết định**: CronJob 2 phút một lần tạo role `flex_auth_app`, đồng bộ mật khẩu và quyền. Pod Auth có init container chờ đăng nhập được database rồi mới khởi động.
- **Lý do**: một cơ chế phủ cả lần đầu và khi đổi mật khẩu. Auth không cần mật khẩu quản trị. Init container cũng bảo đảm bước tạo admin đầu tiên không bị lỡ vì thiếu database.
- **Loại**: changeset Liquibase (`flex_core_migrator` không có quyền tạo role); hook của Argo CD (không chạy khi chỉ đổi mật khẩu).

## R9 — Thông báo

- **Quyết định**: phát hành lỗi do GitHub gửi mail cho người kích hoạt; lỗi đồng bộ bí mật và ứng dụng hỏng do Argo CD notifications gửi qua SMTP. Argo CD chỉ thay biến bí mật trong cấu hình `service.*`, không thay ở phần người nhận, nên `install-argocd.sh` đọc `recipient` từ Secret rồi gắn vào Application thay vì ghi vào repo công khai.
- **Cần thử**: gửi email thật; thiết lập nhận mail của tài khoản GitHub.

## Nguồn

- ESO: https://github.com/external-secrets/external-secrets/releases, https://external-secrets.io/latest/introduction/stability-support/, https://external-secrets.io/latest/provider/openbao/, https://external-secrets.io/latest/guides/templating/, https://external-secrets.io/latest/guides/ownership-deletion-policy/
- Argo CD: https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/, https://argo-cd.readthedocs.io/en/stable/operator-manual/notifications/services/email/
- GitHub: https://docs.github.com/en/rest/actions/workflows, https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs
