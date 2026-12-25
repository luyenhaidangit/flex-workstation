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
- `flex-jenkins/pipelines/database/ci.sh` và `ci.Jenkinsfile` phụ thuộc trực tiếp vào **`$JENKINS_HOME` của controller**:
  - Đọc `$JENKINS_HOME/flex-database/last-ci.json` để quyết định thoát sớm hoặc tái sử dụng image theo `artifactHash`.
  - Đọc `$JENKINS_HOME/flex-database/flex_core/last-success.json` (do `deploy.sh` ghi trên `master`) để lấy commit `baseline`.
  - Ghi atomic `$JENKINS_HOME/flex-database/last-ci.json` sau khi build xong.
- `flex-jenkins/pipelines/database/ci.sh` dùng `--network "container:$(hostname)"` để container PostgreSQL tạm lắng nghe `127.0.0.1:55432`.
- Trong `flex-environment`:
  - Toàn bộ công cụ (`node`, `npm`, `liquibase`, `postgresql-client`, `jq`, `kubectl`) hiện chỉ được cài trong `mounts/jenkins/Dockerfile` của controller.
  - `mounts/jenkins/var/jenkins_home/casc_configs/jenkins.yaml` chưa khai báo node agent hay credential kết nối agent nào.

#### Vì sao không sửa thẳng 1 dòng được & lý do hoãn
- Nếu chỉ đổi `agent { label 'master' }` → `agent { label 'database-ci-agent' }`, job sẽ lỗi ngay vì agent riêng **không** nhìn thấy `$JENKINS_HOME` của controller.
- Cần dựng hạ tầng agent mới trong `flex-environment` (Dockerfile, Compose service hoặc host/VM riêng, cấu hình JCasC, secret trong OpenBao).
- `--network "container:$(hostname)"` chỉ chạy được khi agent là sibling Docker container dùng chung Docker daemon; nếu chạy trên host/VM riêng phải đổi cách nối mạng.
- **Lưu ý bảo mật**: nếu agent vẫn nằm chung VPS và mount `/var/run/docker.sock`, chỉ cách ly được file `$JENKINS_HOME`/credential nội bộ của Jenkins, **không** cách ly được quyền root Docker trên host. Muốn cách ly thực sự cần VM/máy riêng hoặc DinD.

#### Hướng xử lý khi triển khai sau
1. **Bước 1 — Gỡ phụ thuộc `$JENKINS_HOME` trong `flex-jenkins`**:
   - Tách bước đọc/ghi `last-ci.json` và đọc `last-success.json` về controller (hoặc truyền dữ liệu qua `copyArtifacts` / `stash`–`unstash`).
   - Đổi cách kết nối PostgreSQL tạm trong `ci.sh` nếu agent không phải sibling container (ví dụ `-p 127.0.0.1:55432:5432` hoặc mạng Docker riêng).
2. **Bước 2 — Dựng agent trong `flex-environment`**:
   - Tạo image/service agent cài tối thiểu công cụ CI cần thiết (`git`, `bash`, `node`/`npm`, `jq`, `docker` CLI).
   - Khai báo node label `database-ci-agent` trong `casc_configs/jenkins.yaml`, lưu credential kết nối trong OpenBao.
3. **Bước 3 — Chuyển job và xác minh**:
   - Đổi `ci.Jenkinsfile` sang `agent { label 'database-ci-agent' }`, chạy thử build thật và đối soát artifact `release/release.json` + `last-ci.json` + `flex-database-deploy` (`PREVIEW`).
   - *(Ưu tiên bổ sung: nếu chỉ dựng được 1 agent cô lập, ưu tiên tách `database/flex-database-pr` trước vì PR có thể chứa code chưa review.)*
