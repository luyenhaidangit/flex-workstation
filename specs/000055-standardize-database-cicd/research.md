# Research: Chuẩn hóa luồng CI/CD database

Ngày khảo sát: 2026-12-25. Mọi số đo lấy từ repo, log Jenkins và lệnh chỉ đọc trên server dev.

## Hiện trạng đã xác minh

| Điểm | Kết quả |
|---|---|
| Biến đích trong container Jenkins | `FLEX_DB_DEV_HOST`/`FLEX_DB_DEV_PORT` có giá trị; TEST, STAGING, PROD rỗng; `FLEX_DB_HOST` không tồn tại |
| Mốc dev cũ | `$JENKINS_HOME/flex-database/DEV-flex_core/last-success.json`: commit `c1f8eb2`, đích `host.docker.internal:30432/16387` |
| Lịch sử thật của `flex_core` | Mã băm trùng khớp `historyAfter` của mốc cũ (`a716990a…`); OID database là 16387 |
| Changelog từ `c1f8eb2` tới `HEAD` | Không đổi; `verification.sql` chỉ thêm một dòng |
| Thời gian CI #293 | npm + test 15s; validate 20s; preview 25s; kiểm thử PostgreSQL 329s (12 lượt Liquibase); build và push 30s |
| Một lượt `liquibase validate` offline | 28,6s mặc định; 13,9s với `-XX:TieredStopAtLevel=1 -XX:+UseSerialGC` (đo một lần mỗi cấu hình, lượt sau có thể hưởng cache đĩa) |
| Jenkins | 0 build job PR, không có agent ngoài `master` |
| Seed Job | Job bị bỏ khỏi DSL sẽ được `DISABLE`, không xóa lịch sử |
| `pg_control_system()` | Role `flex_core_migrator` gọi được |
| Công cụ sao lưu | `pg_dump` trong Jenkins là 17, server là 16.16 |

## Quyết định

### R1 — Đích theo môi trường
- **Decision**: `deploy.sh` đọc `FLEX_DB_<ENV>_HOST` và `FLEX_DB_<ENV>_PORT` với `<ENV>` là `DEV`, `UAT`, `PROD`. Khóa mật khẩu trong OpenBao: dev giữ `flex_core_db_password`; uat và prod dùng `flex_core_uat_db_password`, `flex_core_prod_db_password`. Thiếu host, port hoặc khóa thì dừng.
- **Rationale**: Dev đã có đúng biến này nên chỉ cần sửa `flex-jenkins`, không phải khởi động lại Jenkins.
- **Alternatives**: Đổi Compose sang `FLEX_DB_HOST` (loại: vẫn chung một đích).

### R2 — Phát hiện trùng đích
- **Decision**: Trước khi kết nối, so `host:port` với các môi trường đã cấu hình. Sau khi kết nối, so `systemIdentifier` của cụm và OID database với mốc của môi trường khác.
- **Rationale**: So chuỗi không phát hiện được hai tên trỏ về cùng máy; định danh cụm thì có.
- **Alternatives**: Chỉ so chuỗi (loại: bỏ sót bí danh).

### R3 — Khôi phục mốc dev
- **Decision**: Chạy `RECONCILE` trên dev với build CI mới; luồng hiện có xác minh lịch sử rồi ghi mốc. Trước đó đối chiếu `historyBefore` của `PREVIEW` với mốc cũ.
- **Rationale**: Mã băm đã khớp, không cần script chuyển đổi dùng một lần và không sửa tay JSON.
- **Alternatives**: Chép file cũ sang repo state (loại: khác định dạng môi trường và digest).

### R4 — Mốc phát hành cho kiểm tra PR
- **Decision**: Sau khi xác minh, `deploy.sh` đẩy tag bất biến `deployed/flex_core/<env>/<commit12>` lên `flex-database`. PR đối chiếu với mọi tag `deployed/flex_core/*`; không có tag nào thì báo lỗi. CI Jenkins đối chiếu hợp của tag và repo state; có tag của một môi trường mà thiếu mốc trong state thì báo lỗi.
- **Rationale**: PR không được cầm bí mật để đọc repo state riêng tư, trong khi tag đi kèm checkout. So với `origin/main` sẽ chặn cả việc thêm migration vào release chưa phát hành.
- **Alternatives**: Đưa Deploy Key vào workflow PR (loại: vi phạm SEC-003); so với `origin/main` (loại: chặn nhầm).

### R5 — Nơi chạy kiểm tra PR
- **Decision**: GitHub Actions trên runner của GitHub, sự kiện `pull_request`, quyền `contents: read`, không secret. Bỏ job `flex-database-pr` khỏi Job DSL và xóa `pr.Jenkinsfile`.
- **Rationale**: Runner tách khỏi hạ tầng Flex, kết quả hiện sẵn trên PR; job Jenkins chưa từng chạy và cần agent không có.
- **Alternatives**: Dựng agent riêng (loại: server chỉ 3,8 GiB RAM, cùng Docker socket nên không cô lập thật).

### R6 — Kiểm tra quy ước và thao tác mất dữ liệu
- **Decision**: Mở rộng `scripts/validate-structure.js`, tách phần đọc nội dung SQL sang `scripts/lint-migration.js`. Miễn trừ bằng comment `-- allow-destructive: <lý do>` trong đúng changeset. `releases/v1.0/` được miễn quy ước mới.
- **Rationale**: Tái sử dụng validator và test sẵn có, không thêm package.
- **Alternatives**: Liquibase policy checks (loại: cần bản thương mại); sqlfluff/squawk (loại: thêm công cụ cho vài quy tắc nhỏ).

### R7 — Phát hiện định nghĩa bị che bởi `IF NOT EXISTS`
- **Decision**: CI xuất schema chuẩn (`release/schema.sql`) từ database tạo mới, không gồm dữ liệu mẫu. Sau `UPDATE`/`RESUME`/`RECONCILE`, deploy xuất schema đích bằng cùng image PostgreSQL và so sánh; khác thì giữ trạng thái chờ đối soát.
- **Rationale**: Cho phép giữ quy định script chạy lại an toàn mà vẫn bắt được lệch.
- **Alternatives**: `liquibase diff` (loại: thêm JVM và database tham chiếu lúc deploy).

### R8 — Sao lưu
- **Decision**: Script `pipelines/database/backup.sh` dùng `pg_dump -Fc` trong đúng image `postgresImage` của gói; kiểm tra bằng cách khôi phục vào container PostgreSQL tạm rồi so số changeset. Lưu ở `$JENKINS_HOME/flex-database/backups/<env>/`, quyền `600`, giữ 5 bản, không archive lên Jenkins. Dừng nếu đĩa trống dưới 2 lần kích thước database cộng 1 GiB. Bắt buộc với uat/prod; dev bật bằng tham số `BACKUP`.
- **Rationale**: `pg_restore` 17 sinh lệnh mà server 16 không hiểu nên phải dùng client cùng phiên bản. Database hiện 8 MB, khôi phục thử rẻ.
- **Hạn chế**: Tách khỏi PVC PostgreSQL nhưng vẫn cùng ổ đĩa vật lý. Khi dựng prod thật cần thêm bản sao ngoài máy.

### R9 — Phê duyệt và thứ tự
- **Decision**: `UPDATE` trên uat/prod dừng ở bước `input`, ghi người phê duyệt. Mỗi lần xác minh ghi `databases/flex_core/<env>/verified/<digest>.json`; uat cần digest này ở dev, prod cần ở uat.
- **Rationale**: `last-success.json` chỉ giữ gói mới nhất nên không trả lời được "gói này đã qua dev chưa".
- **Hạn chế**: Jenkins cấp toàn quyền cho mọi tài khoản đăng nhập, gồm token GitHub Actions đang dùng để gọi CI. Phân quyền theo tài khoản cần plugin mới; ghi nhận là rủi ro, xử lý trước khi có prod.

### R10 — Giảm thời gian CI
- **Decision**: Thêm `JAVA_OPTS` như trên; bỏ các lượt `validate`/`update-sql` lặp vì `update` đã tự kiểm tra; tạo mới, chạy lại và ngữ cảnh chỉ chạy một lần, riêng nâng cấp chạy theo từng mốc. Dự kiến 12 lượt xuống 7 với một mốc.
- **Ước tính**: khoảng 10 lượt cả job × 14s + 45s khác ≈ 3–4 phút. Phải xác nhận bằng 5 build thật.
- **Alternatives**: Chạy song song (loại: 2 CPU, RAM thấp).

### R11 — Tài liệu chuẩn duy nhất
- **Decision**: `flex-database/docs/conventions.md`. `README.md`, `AGENTS.md`, `migration-guide.md` và tài liệu workstation chỉ trỏ về. `docs/ci-cd.md` thay bằng con trỏ tới `flex-jenkins/docs/database-deployment.md`.
- **Rationale**: Quy ước nằm cạnh mã được kiểm tra bởi chính quy ước đó.

## Sources
Mã nguồn: `flex-jenkins/pipelines/database/*`, `flex-jenkins/job-dsl/database.groovy`, `flex-database/scripts/*`, `flex-environment/docker-compose.infra.yml`, `flex-environment/mounts/jenkins/`. Log: Jenkins `flex-database-ci` #286–#293, `flex-database-deploy` #1–#7.
