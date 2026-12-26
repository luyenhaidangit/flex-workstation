# Research

## DEC-001 — Nơi lưu bản phát hành
- **Decision**: `flex-database-state/releases/<version>/{release.json,schema.sql}`, chỉ ghi thêm.
- **Rationale**: Deploy không còn phụ thuộc lịch sử build và `copyArtifacts`; state repo đã có helper ghi/đẩy.
- **Alternatives**: Jenkins artifact tra theo tên (mất khi xóa build); image registry (phải đổi cách đóng gói).

## DEC-002 — Định danh và trùng phiên bản
- **Decision**: `<releaseVersion>-<7 ký tự đầu commit database>`. Nội dung = (`imageDigest`, `schemaHash`, `postgresImage`). Trùng nội dung thì dùng lại bản cũ; khác nội dung thì `-r2`, `-r3`.
- **Rationale**: Đúng quyết định ở Clarifications; `ciBuild`, `pipelineCommit` không làm đổi nội dung áp dụng.

## DEC-003 — Danh sách cho dropdown
- **Decision**: CI ghi `$JENKINS_HOME/flex-database/artifacts.txt` (20 bản mới nhất theo `createdAt`, suy ra từ `releases/`) ở mọi lần chạy đạt, kể cả khi thoát sớm. Script Active Choices chỉ đọc file này.
- **Rationale**: State repo vẫn là nguồn sự thật; mở form không clone Git, không cần khóa SSH; mất volume thì lần CI sau dựng lại.
- **Alternatives**: Script tự `git clone` hoặc gọi GitHub API (chậm, đưa credential vào script tham số).

## DEC-004 — Script Active Choices và Script Approval
- **Decision**: Script nhỏ chạy ngoài sandbox, duyệt một lần ở In-process Script Approval (`[OPS]`, duyệt lại khi sửa script). Script dự phòng trả một mục báo lỗi và pipeline từ chối mục này; khi implement thấy Job DSL tạo cả hai script ngoài sandbox nên phải duyệt cả hai, chưa duyệt thì danh sách rỗng.
- **Rationale**: Đọc file bằng `java.io.File` bị sandbox chặn (hành vi của `script-security`, chưa kiểm trên Jenkins này).
- **Kiểm chứng khi implement**: cú pháp `activeChoiceParam` và tùy chọn sandbox xem tại Job DSL API viewer sau khi cài plugin.

## DEC-005 — Truyền phiên bản khi trigger tự động
- **Decision**: Thêm tham số chuỗi `PINNED_VERSION` (mặc định rỗng). CI truyền phiên bản qua tham số này; pipeline dùng `PINNED_VERSION` nếu có, ngược lại `ARTIFACT_VERSION`.
- **Rationale**: Tài liệu plugin ghi tham số Active Choices chưa hỗ trợ trigger bằng script/API (JENKINS-28735); tham số chuỗi cho kết quả tất định.
- **Alternatives**: Truyền thẳng `ARTIFACT_VERSION` (không bảo đảm; nếu bị thay bằng mặc định thì có thể triển khai nhầm bản).

## DEC-006 — Khai báo tham số deploy
- **Decision**: Chỉ trong Job DSL; bỏ khối `parameters` khỏi `deploy.Jenkinsfile`.
- **Rủi ro cần kiểm**: Declarative có thể xóa property do Jenkinsfile cũ đặt ở lần chạy đầu; rollout chạy lại Seed Job sau lần chạy đó và kiểm tra form.

## DEC-007 — Khóa xác minh và thứ tự gói sửa
- **Decision**: Đánh dấu `verified/<version>.json` (thay cho theo digest). Gói sửa phải có commit là hậu duệ của commit đang chờ (`git merge-base --is-ancestor`).
- **Rationale**: Hai bản `-rN` có thể cùng image digest nhưng khác PostgreSQL/schema; số build không còn là khóa.

## DEC-008 — Plugin
- `uno-choice:2.8.12`, MIT, yêu cầu core 2.504.3 (đang dùng 2.568.2), phụ thuộc `script-security` >= 1385 (đang có 1436); các cảnh báo bảo mật đã liệt kê đều không còn hiệu lực với bản này.
- **Fallback nếu không cài được**: `ARTIFACT_VERSION` thành tham số chuỗi; rỗng thì dev lấy bản mới nhất, uat/prod bị từ chối.

## Sources
- https://plugins.jenkins.io/api/plugin/uno-choice
- https://plugins.jenkins.io/uno-choice/
- https://github.com/jenkinsci/active-choices-plugin
