# Kế hoạch triển khai: Triển khai từng dịch vụ Docker Compose

**Branch**: `000050-compose-service-deploy` | **Ngày**: 2026-12-05 | **Chế độ Spec**: Compact | **Đặc tả**: [spec.md](./spec.md)  
**Đầu vào**: [Đặc tả đã qua bước đánh giá tài liệu](./spec.md#20-đánh-giá-tác-động-tài-liệu-nghiệp-vụ) và [phạm vi repo](./repos.md).

## Tóm tắt

- Thêm job chạy tay `infra/compose-deploy` để triển khai từng service được cho phép của project `flex-platform` lên production. Jenkins chuyển yêu cầu qua SSH. Script trong repo chuẩn bị image, kiểm tra phụ thuộc, cập nhật service và xác nhận kết quả.
- Dùng một khóa trên host xuyên suốt mỗi giao dịch đụng checkout. Đưa các pipeline hiện có vào cùng cơ chế mà vẫn giữ các chế độ và tác dụng hiện tại.
- Đã đối chiếu source local `da1a54e`. Compose v2.38.1 render được bảy service của project chính, hai cách build web dùng cùng `REPO_REF` nhưng khác `BASE_PATH`, và các service hiện có chưa khai báo dependency Compose trực tiếp. Cấu hình local của lượt review thiếu `.env.nginx`. Kiểm tra production thuộc rollout.

## Phạm vi kỹ thuật

- **Trong phạm vi**: Job DSL và pipeline mới trong `flex-environment`, tích hợp các đường thao tác checkout, khai báo service đủ điều kiện, kiểm thử và mục vận hành trong `SETUP_SERVER.md`.
- **Ngoài phạm vi kỹ thuật**: Kubernetes, project `flex-secrets`, thêm `report-worker`, thay đổi workload ứng dụng, migration, thay toàn bộ stack và rollback tự động.

## Bối cảnh kỹ thuật

- **Ngôn ngữ / Framework**: Bash trên Ubuntu, Jenkins Declarative Pipeline và Job DSL bằng Groovy, Docker Compose v2. Dùng `jq` để lọc dữ liệu render và Docker inspect, `flock` và `timeout` để giới hạn giao dịch.
- **Service / Repo liên quan**: [`flex-environment` trong repos.md](./repos.md), project cố định `flex-platform`, nhánh triển khai `main`, hai env file `.env` và `.env.nginx`.
- **Convention skill áp dụng**: `flex-devops-engineering` cho Jenkins, launcher, Compose và rollout. Dùng convention trong `flex-environment/AGENTS.md`, `.claude/rules/jenkins.md` và `.claude/rules/shell.md`.
- **Lưu trữ & Phụ thuộc chính**: Docker Engine trên host, Jenkins build history, credential `host-ops-*` và registry theo cấu hình host. Giữ một tag rollback cục bộ cho từng service đã thay. Host preflight kiểm tra bí danh SSH, nhánh, quyền Docker, Compose, `jq`, `flock` và `timeout` theo phần liên quan. Tài liệu setup ghi cách bổ sung các công cụ còn thiếu.
- **Kiểm thử & Đơn vị deploy**: Kiểm thử Bash với fixture và bộ giả lập lệnh cho lỗi, Compose trên Docker host thử nghiệm cho luồng thật, Jenkins job cho đường gọi chính thức.
- **Mục tiêu hiệu năng & Ràng buộc**: Đề xuất chờ khóa tối đa 120 giây, chờ service tối đa 90 giây theo mẫu `restart.sh`, thời hạn giao dịch triển khai 20 phút và Jenkins 25 phút. Giới hạn phía host vẫn có hiệu lực khi SSH bị ngắt.

## Kiểm tra constitution

| Gate | Trạng thái ban đầu | Trạng thái sau design | Ghi chú / Dẫn chứng |
|---|---|---|---|
| Scope & Traceability Gate | Pass | Pass | Repo con chứa code, workstation chứa artifact. Các yêu cầu P1 có ánh xạ bên dưới. |
| Test & Security Gate | Pass | Pass | Fixture kiểm trường hợp sai quyền, đầu vào SSH và lỗi trước/sau khi thay. Launcher kiểm tra tham số trước mọi thao tác. |
| Compatibility & DB Placement (VI) | Pass | Pass | Giữ hợp đồng job đang có. Phạm vi không có DB/schema hoặc migration. |
| Observability & Complexity Gate | Pass | Pass | Dùng Docker inspect theo trường, giữ một phiên bản quay lui, không thêm hệ thống lưu trữ hay plugin Jenkins. |
| Specialist Skill Gate | Pass | Pass | Đã áp dụng `flex-devops-engineering` và mẫu launcher hiện có. |

## Câu hỏi kỹ thuật & Quyết định thiết kế

| Mã | Vấn đề / Quyết định | Lựa chọn | Lý do chọn | Phương án đã loại |
|---|---|---|---|---|
| DEC-001 | Ranh giới quyền và đích cố định | Tái sử dụng `host-bootstrap.sh` và credential `host-ops-*`, ghim host key. Cài launcher root-owned qua setup. Nhánh, checkout, project và env file do host quyết định. Đường Compose chạy bằng chủ clone có quyền Docker. | Tương thích với launcher trong `setup/05-init-host-ops.sh`. | SSH shell tự do hoặc nhận đích, file, lệnh từ Jenkins vì mở rộng quyền. |
| DEC-002 | Tuần tự hóa xuyên suốt nhiều job | Khóa `flock` trên host tại đường dẫn root-owned theo checkout chuẩn hóa. Gộp pull, thao tác và kiểm tra của mỗi job vào một yêu cầu SSH dưới một chủ sở hữu khóa. | Nginx, OpenBao sync, host-ops sync và host-bootstrap hiện chia bước pull và bước dùng checkout. | Chỉ dùng `disableConcurrentBuilds()` hoặc khóa từng lệnh vì các job vẫn xen giữa hai giai đoạn. |
| DEC-003 | Tên service động, quyền tường minh | So khớp `config --services` và đọc label `io.flex.deploy.modes` từ model đã render. Cho phép `portainer` ở chế độ pull và hai biến thể `chuyennguoidilam` ở chế độ build trong cấu hình ban đầu. Từ chối Nginx và Jenkins ngay cả khi có label. | Người bảo trì có thể đăng ký service qua Compose. Probe v2.38.1 cho thấy trường `x-*` bị lược khỏi JSON render. | Dropdown/allowlist theo tên trong Jenkins và điều kiện chỉ dựa vào việc tồn tại trong Compose. |
| DEC-004 | Image và phiên bản nguồn | Pull đúng ref có tag phiên bản hoặc digest. Với build, dùng override một service và tag riêng gồm biến thể, SHA nguồn, SHA deploy. Chạy `build` hoặc `pull` riêng rồi đối chiếu image ID sau khi lên. | Hai biến thể web có đầu vào build khác nhau. Override image của service qua `-f` đã được kiểm tra tĩnh với entry point có `include`. | Build lại trong `up`, dùng `latest` hoặc lấy đầu nhánh động sau khi chốt phiên bản. |
| DEC-005 | Phụ thuộc, readiness và quay lui | Kiểm tra điều kiện phụ thuộc trước khi chạy `up --no-deps`. Dùng `--wait`, lấy trạng thái và image ID thực tế. Giữ tag phiên bản trước khi thay. | Bảo đảm đúng phạm vi một service và phân biệt lỗi trước/sau khi áp dụng. | Cho Compose khởi động phụ thuộc hoặc rollback tự động khi có thể cần khôi phục cấu hình tương thích. |

Nguồn tham chiếu thiết kế gồm [Jenkins Pipeline Syntax](https://www.jenkins.io/doc/book/pipeline/syntax/), [Docker Compose config](https://docs.docker.com/reference/cli/docker/compose/config/), [Compose include và override](https://docs.docker.com/compose/how-tos/multiple-compose-files/include/), [điều kiện phụ thuộc Compose](https://docs.docker.com/compose/how-tos/startup-order/) và [Docker Compose up](https://docs.docker.com/reference/cli/docker/compose/up/).

## Thiết kế tổng quan

1. Job DSL tạo pipeline `infra/compose-deploy` với mô tả hiển thị trước khi chạy: “Triển khai một dịch vụ của Docker Compose project `flex-platform` lên production.” Pipeline giữ `disableConcurrentBuilds()`, dùng credential hiện có và chuyển hai giá trị đã kiểm tra tới launcher. Launcher chỉ nhận số lượng đối số đúng, tên khớp mẫu chữ/số an toàn có dấu gạch hoặc dấu chấm, và một chế độ định sẵn. Không chuyển chuỗi thô do người dùng nhập vào lệnh SSH hoặc Groovy shell.
2. Launcher root-owned lấy khóa theo checkout đã cài và áp dụng thời hạn phía host. Dùng cùng thao tác cập nhật Git không tương tác của launcher hiện có, chạy bằng chủ checkout. Với job Compose, xác nhận đang ở nhánh `main` theo dõi `origin/main`, kiểm tra thay đổi cục bộ đối với file được Git quản lý, pull fast-forward, rồi kiểm tra HEAD khớp nhánh từ xa sau pull. Bất kỳ lỗi nào ở đây chặn triển khai. Kiểm tra env file, project, tên service và quyền chế độ trên Compose đã render. Chỉ dùng các trường cần thiết của JSON, tránh in toàn bộ cấu hình.
3. Kiểm tra dependency qua `compose ps -a -q` và inspect đúng project/service. Map `service_started` sang running, `service_healthy` sang running và healthy, `service_completed_successfully` sang exited 0. Với `required: false`, báo cảnh báo khi không đạt. Service xin quyền triển khai với liên kết ngầm chưa được hỗ trợ, dependency ngoài Compose chưa có quy tắc readiness hoặc chạy dạng one-shot bị từ chối rõ lý do.
4. Với pull, yêu cầu image có tag cụ thể hoặc digest, pull riêng service bằng Compose và xác định image ID. Với build, yêu cầu `build` và image repo hợp lệ. Dùng SHA đầy đủ từ `REPO_REF` cho mẫu source từ xa của web, hoặc từ HEAD checkout đã xác minh nếu build context nằm trong repo. Từ chối nguồn động không xác định được. Render override tạm với quyền hạn chế, dùng cùng Compose args cho `build`, `up` và kiểm tra. Xóa override khi kết thúc.
5. Ghi container ID, image ID và trạng thái trước khi áp dụng. Giữ một tag rollback riêng cho image trước khi thay (bắt buộc nếu service đang có phiên bản cũ). Lưu digest nếu có. Dùng `up -d --no-deps --no-build --pull never --wait --wait-timeout 90` cho đúng service, không ép recreate. So sánh image ID của các container đích với image đã chuẩn bị và xác nhận trạng thái. Khi lỗi từ lúc gọi `up`, xem lại container thực tế để phân biệt giữ nguyên, đã đổi và chưa xác định được.
6. Gộp các giao dịch dùng checkout hiện có trong `jenkins/host-transaction.sh`. Các launcher gọi phần thực thi nội bộ trong vùng khóa, không gọi lại launcher đang tự khóa. Nginx giữ các chế độ `static`, `reload` và `recreate`, chuyển probe HTTP 200 hiện có về host qua cổng loopback 8404 để probe chạy trước khi nhả khóa. Nhánh recreate của `restart.sh` nhận cờ nội bộ bỏ pull lặp cho đúng đường gọi này. OpenBao sync và host-ops sync giữ payload hiện có sau pull. Với host-bootstrap, giữ lỗi pull là thất bại khi áp dụng swap, giữ kết quả `UNSTABLE` ở luồng chỉ kiểm tra, và đưa các thao tác đọc script từ clone vào cùng giao dịch. Các probe độc lập với checkout tiếp tục chạy riêng. Launcher đơn lẻ cũ vẫn dùng chung khóa cho lần gọi đó. Hướng dẫn vận hành yêu cầu thao tác tay đụng checkout phối hợp cùng khóa hoặc thực hiện khi các job đã dừng.
7. Job ghi rõ giai đoạn `lock`, `update`, `validate`, `prepare`, `apply` hoặc `verify`. Cùng cấu hình và cùng image không ép tạo lại container. Trước khi retry sau lỗi giai đoạn áp dụng, đối chiếu trạng thái và tag rollback đã ghi nhận. Giữ tag rollback nếu phiên bản đang chạy chưa được xác nhận healthy hoặc lượt mới không thay image.

## Traceability từ spec sang thiết kế kỹ thuật

| Spec ID | Ưu tiên | Hướng xử lý kỹ thuật | Module / Path dự kiến | API / Contract | Data / Entity | Kiểm thử |
|---|---|---|---|---|---|---|
| MVP-001/002, US-001, FR-001/002, BR-001/002 | P1 | Đích cố định, label theo chế độ, pull phiên bản đã khai báo | `infra.groovy`, `compose-deploy.Jenkinsfile`, `compose-deploy-host.sh` | `SERVICE`, `DEPLOY_MODE` | Đích, service, ref image | AC-001/002 |
| MVP-003, US-002, FR-003, BR-003 | P1 | FF-only, build từ SHA, tag theo biến thể và nguồn | `host-transaction.sh`, `compose-deploy-host.sh`, `docker-compose.app.yml` | `BUILD_ON_SERVER` | Commit deploy, commit nguồn, image ID | AC-003/004 |
| US-003, FR-004, NFR-001 | P1 | Kiểm tra dependency, cập nhật một service, chờ hữu hạn | `compose-deploy-host.sh` | Kết quả job | Container và trạng thái readiness | AC-002/006/007 |
| US-003, FR-005, NFR-002 | P1 | Một khóa theo checkout, trọn giao dịch | `05-init-host-ops.sh`, `host-transaction.sh`, các Jenkinsfile hạ tầng | Hành động SSH giới hạn | Checkout, lượt triển khai | AC-005, SC-003 |
| MVP-004, FR-006, SEC-001 | P1 | Ghi audit tối thiểu, kiểm tra quyền và giữ phiên bản quay lui | `compose-deploy.Jenkinsfile`, `compose-deploy-host.sh`, `05-init-host-ops.sh`, `SETUP_SERVER.md` | Console và trạng thái Jenkins | Lượt chạy, phiên bản trước/sau | AC-006, kiểm tra phân quyền và log |

## Phân tích tác động

| Khu vực | Tác động dự kiến | Tương thích ngược / Rủi ro | Cách kiểm tra |
|---|---|---|---|
| Database / Migration | Không áp dụng | Dữ liệu nằm trong volume hiện hữu | Xác nhận lệnh không đụng volume |
| API / Contract | Thêm giao diện Jenkins nội bộ | Giữ tên job và tham số cũ | Reseed trên Jenkins thử nghiệm |
| Permission / Security | Thêm lệnh cố định cho `flex-ops` | Đối số SSH, quyền launcher, repo script có đặc quyền | Từ chối đối số sai và chạy ngoài phạm vi, kiểm tra sudoers |
| Logging / Audit | Lịch sử build chứa kết quả và thông tin phiên bản | JSON render và env có thể chứa secret | Kiểm tra log bằng giá trị giả đánh dấu |
| UI / UX | Thêm job chạy tay `infra/compose-deploy` | Người dùng cần biết đích triển khai, cách chọn service và chế độ | Kiểm tra tên job, mô tả đích production, giá trị mặc định và kết quả lỗi |
| Job / Worker / Integration | Các job dùng checkout chờ nhau | Giao dịch quá hạn hoặc tiếp tục giữ khóa sau khi mất SSH | Test song song, timeout và chạy lại |

## API/Contract Detail

| Contract | Loại | Thay đổi | Backward compatible | Consumer bị ảnh hưởng |
|---|---|---|---|---|
| `infra/compose-deploy` | Jenkins nội bộ | `SERVICE` là String bắt buộc, `DEPLOY_MODE` là Choice với `PULL_IMAGE` mặc định và `BUILD_ON_SERVER` | Job mới | Người vận hành có quyền Build |
| Launcher giao dịch host | SSH nội bộ | Tập hành động cố định, tham số riêng theo từng hành động, đối số sai trả lỗi trước thao tác | Giữ tên và tham số Jenkins của các job cũ | Jenkins host ops |

Kết quả phân biệt thành công, lỗi trước áp dụng và lỗi sau khi bắt đầu áp dụng. Console ghi giai đoạn và phiên bản quan sát được. Không có API công khai.

## Permission Matrix

| Vai trò / Scope | Xem | Tạo | Sửa | Xóa | Duyệt/Xử lý | Điều kiện / Ghi chú |
|---|---|---|---|---|---|---|
| Người vận hành | Theo quyền Read | Không | Không | Không | Build nếu được cấp | Đích cố định, service phải có label tương ứng |
| Người bảo trì repo | Có | Theo quyền repo | Theo quyền repo | Theo quyền repo | Theo quy trình review | Khai báo chế độ service trong Compose |
| `flex-ops` | Log lệnh được phép | Không | Không | Không | Launcher qua sudoers | Không cấp shell root hoặc nhóm Docker |
| Chủ checkout | Cấu hình host và Docker | Theo quyền hiện có | Theo quyền hiện có | Theo quyền hiện có | Workflow Compose | Registry và Git dùng cấu hình host hiện có |

## Dữ liệu & Migration

Không áp dụng đối với database/schema. Đích, service, phiên bản và lượt chạy ánh xạ tới cấu hình host, model Compose, Docker image/container và Jenkins build history. Log ghi ref/digest nếu có, ID bất biến và actor từ nguyên nhân build Jenkins. Nếu phiên bản cũ đã tồn tại trước khi có lịch sử job, ghi commit cấu hình cũ là chưa xác định. Tag rollback cục bộ giữ một phiên bản trước trên host.

## Chiến lược kiểm thử

- **Unit test**: Test Bash bằng fixture cho xác thực tham số, nhánh Git, match service và chế độ, ba loại điều kiện dependency, thiếu health check và trạng thái sau apply. Xác nhận `pull`/build/validate lỗi không gọi `up`.
- **Integration / Contract test**: Dùng Compose fixture cách ly với một image pin và một service có build context local. So sánh `docker compose ps -a -q` rồi `docker inspect --format '{{.Image}}'` trước/sau, xác nhận service đối chứng giữ nguyên ID và kiểm tra tag rollback. Mô phỏng pull failure, build failure, dependency chưa sẵn sàng và health timeout sau khi tạo container.
- **Permission / Security test**: Thử tên chứa khoảng trắng, option hoặc ký tự shell, chế độ lạ, Nginx, Jenkins, service không có label, branch lệch hoặc checkout bẩn. Xác minh từ chối trước thao tác; kiểm tra host key sai và chuỗi secret giả không xuất hiện trong log.
- **E2E / Manual / Quickstart validation**: Trên host thử nghiệm cài launcher bằng `sudo bash setup/05-init-host-ops.sh --keep-key` nếu tài khoản và khóa đã có, rồi chạy `sudo bash setup/05-init-host-ops.sh --check`. Kiểm tra script bằng `bash -n` và `shellcheck` trên nhóm file Bash thay đổi, kiểm tra Compose bằng `docker compose --env-file .env --env-file .env.nginx -p flex-platform -f docker-compose.yml config --quiet`. Reseed Jenkins thử nghiệm rồi chạy job qua **Build with Parameters**: `portainer` với `PULL_IMAGE`, `chuyennguoidilam` với `BUILD_ON_SERVER` nếu môi trường thử nghiệm có cấu hình tương ứng. Đối chiếu image ID, readiness và container đối chứng. Chạy đan xen deploy với từng nhóm job dùng checkout, kiểm tra thứ tự lấy/nhả khóa và mô phỏng đứt SSH hoặc quá hạn để xác nhận tiến trình hết hạn và lượt sau lấy được khóa.
- **Regression test**: Kiểm tra Nginx static/reload/recreate vẫn probe HTTP 200, OpenBao sync vẫn dùng credential trên host, host-ops sync giữ check/apply, và host-bootstrap vẫn báo đúng khi pull lỗi theo chế độ swap. Đối chiếu `visudo -cf` trên file được setup sinh và giữ exit code của các launcher cũ.

## Tác động tài liệu nghiệp vụ

- **Kết quả Documentation Impact Gate (`spec.md` §20)**: KHÔNG CẦN CẬP NHẬT.
- **Tài liệu hiện hữu đã cập nhật**: Không áp dụng.
- **Cập nhật còn lại sau implementation**: Tài liệu vận hành `flex-environment/SETUP_SERVER.md`, khu vực Jenkins host ops. Bổ sung cài đặt launcher, mode, label, khóa dùng chung, xác minh sau deploy và rollback từng service.

## Cấu trúc project

### Artifacts của feature

`specs/000050-compose-service-deploy/` chứa `spec.md`, `plan.md`, `repos.md` và checklist. `tasks.md` được sinh ở bước tiếp theo. Nghiên cứu, contract, dữ liệu và quickstart nằm trong plan Compact này.

### Source code

```text
flex-environment/
├── docker-compose.app.yml
├── docker-compose.tools.yml
├── restart.sh
├── SETUP_SERVER.md
├── mounts/jenkins/jobs/infra.groovy
├── setup/05-init-host-ops.sh
└── jenkins/
    ├── compose-deploy.Jenkinsfile
    ├── compose-deploy-host.sh
    ├── host-transaction.sh
    ├── host-bootstrap.Jenkinsfile
    ├── host-bootstrap.sh
    ├── host-ops-sync.Jenkinsfile
    ├── nginx-deploy.Jenkinsfile
    ├── nginx-deploy-host.sh
    └── openbao-sync.Jenkinsfile
```

**Quyết định cấu trúc**: Dùng Job DSL và các script Jenkins hiện có làm điểm mở rộng. Đặt logic Compose và điều phối giao dịch tại host trong hai script riêng vì quyền và vòng đời khác nhau.

## Rollout & Rollback

- **Kế hoạch rollout & Feature flag/config**: Kiểm thử ở host thử nghiệm trước. Trong cửa sổ rollout được phê duyệt, chờ các job dùng checkout kết thúc và tạm dừng lịch tự động liên quan. Cập nhật clone, cài setup launcher/sudoers mới và chạy `--check` trước khi reseed hoặc kích hoạt pipeline mới. Kiểm tra một lượt chỉ đọc, khôi phục trigger và chỉ chạy triển khai service production khi có quyền. Thiếu launcher hoặc preflight thất bại thì dừng ở bước đó.
- **Rollback code/config**: Tắt job mới, đợi giao dịch đang chạy thoát. Revert commit feature và khôi phục launcher/sudoers cùng phiên bản với các pipeline cũ, rồi reseed. Không cần recreate Jenkins để cập nhật Job DSL.
- **Rollback dịch vụ & Điều kiện kích hoạt**: Khi image ID lệch, readiness timeout hoặc smoke test thất bại, dùng thông tin audit và tag đã giữ để xác minh phiên bản trước. Nếu cần, khôi phục cấu hình tương thích qua commit đã review. Chạy Compose override với tag rollback hoặc digest bằng đường vận hành đã phê duyệt, dưới cùng khóa, cập nhật đúng service và kiểm tra lại. Lần đầu triển khai có thể không có image cũ. Phạm vi không có rollback dữ liệu hoặc volume.

## Observability & Debug

- **Log / Metric / Trace cần có**: Thời điểm, build ID, người khởi tạo theo Jenkins, service, project, mode, giai đoạn, thời gian chờ khóa, SHA deploy, SHA nguồn khi build, image ID trước/sau, digest nếu biết và trạng thái container. Console ghi mã lỗi có thể phân biệt giai đoạn.
- **Dữ liệu KHÔNG ĐƯỢC log**: Credential SSH/registry, secret, giá trị env, JSON Compose đầy đủ hoặc build args có giá trị nhạy cảm. Chỉ in trường chuyên biệt của Docker inspect và tóm tắt lỗi đã giới hạn.
- **Cách kiểm tra sau release**: So khớp image ID của container đích, trạng thái container, probe sẵn sàng nếu có và trạng thái service đối chứng. Kiểm tra queue/lock từ Jenkins khi chạy xen một job khác.

## Theo dõi độ phức tạp

Không có vi phạm.

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi kỹ thuật và `repos.md` đã rõ, khớp MVP của `spec.md`.
- [x] Các quyết định chặn thiết kế đã được ghi trong bảng DEC.
- [x] Các yêu cầu quan trọng đã ánh xạ tới đường dẫn, contract, dữ liệu và kiểm thử.
- [x] Database và migration được ghi Không áp dụng.
- [x] Có chiến lược kiểm thử, rollout, rollback và danh mục cấm log.
- [x] Cây cấu trúc nêu các đường dẫn dự kiến trong repo thật.
- [x] Bảng constitution không còn blocker chưa được phê duyệt.
