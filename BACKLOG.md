# BACKLOG

Danh sách các vấn đề kỹ thuật / cải tiến **ảnh hưởng lớn** đã biết và **tạm hoãn thực hiện sau** (khác với `node scripts/speckit-cli.js status`, vốn chỉ liệt kê các spec Speckit đang chạy).

## Cách dùng

- Chỉ thêm mục khi vấn đề có bằng chứng cụ thể từ repo/review và đã quyết định hoãn vì phạm vi ảnh hưởng lớn.
- Giữ bảng tóm tắt ở trên để tra cứu nhanh, và viết mục chi tiết bên dưới theo ID (`TD-XXX`) để sau này đọc lại vẫn hiểu đủ ngữ cảnh, file liên quan và hướng làm.
- Khi bắt đầu làm, chuyển thành spec (nếu thuộc Spec Track) hoặc xóa mục khỏi file sau khi hoàn thành.

## Tổng quan

| ID | Mức độ | Repo ảnh hưởng | Vấn đề | Ngày ghi nhận |
| --- | --- | --- | --- | --- |
| `TD-001` | Cao | `flex-jenkins`, `flex-environment` | Tách job `database/flex-database-ci` khỏi Jenkins controller (`master`) sang build agent riêng (`database-ci-agent`) | 2026-12-24 |
| `TD-002` | Trung bình | `flex-jenkins` | Đặt `lock_timeout` khi chạy migration, trước khi có `uat`/`prod` | 2026-12-27 |
| `TD-003` | Trung bình | `flex-database` | Kiểm thử nâng cấp cần dữ liệu mẫu ở các bảng ngoài `roles` | 2026-12-27 |
| `TD-004` | Thấp | `flex-database`, `flex-jenkins` | Baseline hoặc image PostgreSQL dựng sẵn để rút ngắn kiểm thử migration | 2026-12-27 |

---

## Chi tiết

### `TD-001` — Tách `database/flex-database-ci` khỏi Jenkins controller (`master`)

- **Mức độ**: Cao
- **Repo ảnh hưởng**: `flex-jenkins`, `flex-environment`
- **Ngày ghi nhận**: 2026-12-24
- **Trạng thái**: Hoãn (đã phân tích, chưa triển khai)

#### Hiện trạng đã xác minh
- `flex-jenkins/pipelines/database/ci.Jenkinsfile` đang chạy với `agent { label 'master' }`.
- Pipeline thực hiện trực tiếp trên controller: `npm ci`, `npm test`, khởi tạo container PostgreSQL tạm, `docker build`, `docker push` (dùng `dockerhub-creds`) và chạy shell script lấy từ repo.
- Trạng thái CI và mốc triển khai đã chuyển sang repo `flex-database-state` (2026-12-25), nên `ci.sh` không còn đọc `$JENKINS_HOME` của controller.
- `flex-jenkins/pipelines/database/ci.sh` dùng `--network "container:$(hostname)"` để container PostgreSQL tạm lắng nghe `127.0.0.1:55432`.
- Trong `flex-environment`:
  - Toàn bộ công cụ (`node`, `npm`, `liquibase`, `postgresql-client`, `jq`, `kubectl`) hiện chỉ được cài trong `mounts/jenkins/Dockerfile` của controller.
  - `mounts/jenkins/var/jenkins_home/casc_configs/jenkins.yaml` chưa khai báo node agent hay credential kết nối agent nào.

#### Vì sao không sửa thẳng 1 dòng được & lý do hoãn
- Cần dựng hạ tầng agent mới trong `flex-environment` (Dockerfile, Compose service hoặc host/VM riêng, cấu hình JCasC, secret trong OpenBao).
- `--network "container:$(hostname)"` chỉ chạy được khi agent là sibling Docker container dùng chung Docker daemon; nếu chạy trên host/VM riêng phải đổi cách nối mạng.
- **Lưu ý bảo mật**: nếu agent vẫn nằm chung VPS và mount `/var/run/docker.sock`, chỉ cách ly được file `$JENKINS_HOME`/credential nội bộ của Jenkins, **không** cách ly được quyền root Docker trên host. Muốn cách ly thực sự cần VM/máy riêng hoặc DinD.

#### Hướng xử lý khi triển khai sau
1. **Bước 1 — Đổi cách kết nối PostgreSQL tạm** trong `ci.sh` nếu agent không phải sibling container (ví dụ `-p 127.0.0.1:55432:5432` hoặc mạng Docker riêng).
2. **Bước 2 — Dựng agent trong `flex-environment`**:
   - Tạo image/service agent cài tối thiểu công cụ CI cần thiết (`git`, `bash`, `node`/`npm`, `jq`, `docker` CLI).
   - Khai báo node label `database-ci-agent` trong `casc_configs/jenkins.yaml`, lưu credential kết nối trong OpenBao.
3. **Bước 3 — Chuyển job và xác minh**:
   - Đổi `ci.Jenkinsfile` sang `agent { label 'database-ci-agent' }`, chạy thử build thật và đối soát artifact `release/release.json` + `last-ci.json` + `flex-database-deploy` (`PREVIEW`).
   - PR đã được kiểm tra trên runner của GitHub (`specs/000055-standardize-database-cicd`), không cần agent riêng.

### `TD-002` — Đặt `lock_timeout` khi chạy migration

- **Mức độ**: Trung bình
- **Repo ảnh hưởng**: `flex-jenkins`
- **Ngày ghi nhận**: 2026-12-27
- **Trạng thái**: Hoãn (đã review, chưa triển khai)
- **Hiện trạng**: không tìm thấy `lock_timeout` trong `flex-database`, `flex-jenkins`, `flex-k8s`; migration chờ khóa không giới hạn sẽ làm truy vấn phía sau xếp hàng.
- **Làm khi**: trước khi có `uat`/`prod`.
- **Hướng xử lý**: truyền qua tham số `options` trên JDBC URL của Liquibase trong `flex-jenkins/pipelines/database/deploy.sh`; thử bằng cách giữ khóa một bảng ở database thử và xác nhận migration dừng đúng hạn.
- **Đánh đổi**: hết thời gian chờ thì deploy thất bại, có thể phải `RECONCILE` hoặc `RESUME`.

### `TD-003` — Dữ liệu mẫu ngoài `roles` cho kiểm thử nâng cấp

- **Mức độ**: Trung bình
- **Repo ảnh hưởng**: `flex-database`
- **Ngày ghi nhận**: 2026-12-27
- **Trạng thái**: Hoãn
- **Hiện trạng**: `scripts/postgres-workspace.js` chỉ chèn một dòng đánh dấu vào `roles` trước khi nâng cấp, nên không bắt được lỗi do dữ liệu cũ ở bảng khác.
- **Làm khi**: migration đầu tiên thêm `NOT NULL`, `UNIQUE` hoặc đổi kiểu cột trên bảng đã có.
- **Hướng xử lý**: PR đó thêm dữ liệu thử cho bảng bị tác động vào bước dựng bản cũ; ghi quy tắc vào `docs/conventions.md`.

### `TD-004` — Baseline hoặc image PostgreSQL dựng sẵn

- **Mức độ**: Thấp
- **Repo ảnh hưởng**: `flex-database`, `flex-jenkins`
- **Ngày ghi nhận**: 2026-12-27
- **Trạng thái**: Hoãn (chưa cần: mới có 3 changeset)
- **Hiện trạng**: mỗi lượt kiểm thử chạy lại toàn bộ changelog từ `1.0.0.0`; job PR `migration` giới hạn 15 phút.
- **Làm khi**: thời gian job tiến gần giới hạn 15 phút.
- **Hướng xử lý**: chụp baseline định kỳ, hoặc dựng sẵn image PostgreSQL đã chạy tới mốc đó; không sửa changeset đã triển khai.
