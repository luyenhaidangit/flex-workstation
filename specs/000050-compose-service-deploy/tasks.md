---
description: "Danh sách công việc triển khai từng dịch vụ Docker Compose"
---

# Tasks: Triển khai từng dịch vụ Docker Compose

**Đầu vào**: [spec.md](./spec.md), [plan.md](./plan.md), [repos.md](./repos.md).  
**Chế độ Spec**: Compact.  
**Test Gate**: Viết các kiểm thử hành vi trước phần triển khai tương ứng. Các kiểm tra tích hợp cần Jenkins hoặc máy chủ Docker chạy trên môi trường thử nghiệm.

## Format

- Task có ID tuần tự, đường dẫn cụ thể và kết quả kiểm chứng được. Đường dẫn bắt đầu bằng `flex-environment/` thuộc repo con.
- `[P]` đánh dấu các task khác file và có thể thực hiện đồng thời khi đã đủ điều kiện. `[US1]`, `[US2]`, `[US3]` tương ứng với US-001, US-002, US-003.

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Kiểm tra nhánh làm việc và preflight của môi trường thử nghiệm theo `flex-environment/SETUP_SERVER.md`. Chạy `git status --short --branch`, `docker compose version`, `command -v bash jq flock timeout shellcheck`; kiểm tra máy thử nghiệm có hai env file phù hợp và xác nhận Docker context trước mọi test tạo container.

## Phase 2: Foundational (Blocking Prerequisites)

- [X] T002 [P] Viết kiểm thử Bash trong `flex-environment/jenkins/tests/host-transaction.test.sh` cho hai giao dịch cạnh tranh cùng checkout, chờ khóa quá hạn, lỗi pull và kết thúc bất thường. Dùng clone tạm và lệnh giả để xác minh khóa giữ từ trước pull đến hết verify, sau đó được nhả.
- [X] T003 [P] Viết kiểm thử giao diện SSH trong `flex-environment/jenkins/tests/host-bootstrap.test.sh` bằng SSH giả. Kiểm tra credential host key, từ chối tên có khoảng trắng, tiền tố option hoặc ký tự shell, sai số lượng đối số, sai mode và log không in giá trị bí mật giả.
- [X] T004 [P] Viết kiểm thử chung trong `flex-environment/jenkins/tests/compose-deploy.test.sh` cho cấu hình lỗi, service không khớp chính xác, mode thiếu quyền, Nginx/Jenkins bị từ chối, ba điều kiện dependency, dependency tùy chọn và các dạng liên kết không hỗ trợ. Xác minh các ca bị chặn không gọi `up`.
- [X] T005 Tạo `flex-environment/jenkins/host-transaction.sh` với một khóa `flock` root-owned theo checkout chuẩn hóa, chờ khóa tối đa 120 giây và giao dịch Compose tối đa 20 phút. Tái sử dụng pull không tương tác bằng chủ checkout, kiểm tra riêng cho triển khai Compose rằng nhánh, upstream, trạng thái file theo dõi và HEAD sau `git pull --ff-only` khớp `origin/main`. Định tuyến các hành động cố định và kiểm tra kết thúc tiến trình trước khi nhả khóa (phụ thuộc T002).
- [X] T006 Cập nhật phần sinh launcher, sudoers và `--check` của `flex-environment/setup/05-init-host-ops.sh` để cài đường dẫn checkout, khóa root-owned và launcher có kiểm tra tham số. Giữ điều kiện gọi cũ. Cho thao tác Compose chạy bằng chủ checkout với HOME đã cấu hình. Kiểm thử output sudoers bằng `visudo -cf` và xác nhận tài khoản `flex-ops` giữ quyền giới hạn (phụ thuộc T005).
- [X] T007 Thêm nhánh gọi giao dịch SSH vào `flex-environment/jenkins/host-bootstrap.sh`. Dùng `host_ssh` và credential hiện có, chỉ chuyển hành động, service và mode đã xác thực, phân biệt lỗi kết nối với lỗi host từ launcher (phụ thuộc T003, T006).
- [X] T008 Tạo nền chung trong `flex-environment/jenkins/compose-deploy-host.sh`. Kiểm tra `.env`, `.env.nginx`, project `flex-platform`, model đã render, tên service khớp `config --services` và label `io.flex.deploy.modes`. Từ chối Nginx, Jenkins, workload one-shot và liên kết chưa được hỗ trợ. Kiểm tra dependency cùng project theo running, healthy hoặc exited 0, cảnh báo nếu chỉ là dependency tùy chọn. Xử lý JSON bằng `jq` và chỉ in các trường đã chọn (phụ thuộc T004, T005).
- [X] T009 Hoàn thiện đường áp dụng chung trong `flex-environment/jenkins/compose-deploy-host.sh`. Nhận image đã chuẩn bị kèm ID kỳ vọng, chạy `up -d --no-deps --no-build --pull never --wait --wait-timeout 90` cho đúng service, giữ hành vi chạy lặp không ép recreate và xác minh ID, trạng thái thực tế của container đích. Ghi giai đoạn, commit cấu hình, ref, ID và trạng thái trước/sau theo phần dữ liệu đã xác định được (phụ thuộc T008).

**Checkpoint**: Hai chế độ dùng cùng cơ chế duyệt cấu hình, kiểm tra điều kiện, khóa checkout, áp dụng và xác nhận image.

## Phase 3: User Story 1 - Triển khai từ image có sẵn (Priority: P1) MVP

**Goal**: Người vận hành nhập tên service và dùng chế độ pull mặc định để áp dụng đúng image đã khai báo.  
**Independent Test**: Trên fixture có image ghim phiên bản, chạy `infra/compose-deploy` với `SERVICE=portainer` hoặc service tương đương được phép. So khớp image ID và trạng thái của service đích, so ID của container đối chứng trước/sau và xác nhận pull lỗi không thay container.

### Kiểm thử / Xác minh cho User Story 1

- [X] T010 [US1] Viết trước các ca pull trong `flex-environment/jenkins/tests/compose-deploy.test.sh`: tag cụ thể hoặc digest hợp lệ, tag thiếu hoặc `latest`, lỗi pull, sai image thực tế, chạy lặp và giữ nguyên service đối chứng. Xác minh lỗi cấu hình, dependency hoặc Git chặn áp dụng cùng với T002 và T004 (phụ thuộc T004).

### Triển khai cho User Story 1

- [X] T011 [P] [US1] Tạo `flex-environment/jenkins/compose-deploy.Jenkinsfile` với `SERVICE` bắt buộc, `DEPLOY_MODE` mặc định `PULL_IMAGE` và lựa chọn `BUILD_ON_SERVER`, `disableConcurrentBuilds()` và timeout 25 phút. Gọi đường SSH đã giới hạn, giữ kết quả lỗi từ host và ghi nguyên nhân/actor của lượt Jenkins qua metadata build (phụ thuộc T007).
- [X] T012 [P] [US1] Đăng ký `portainer` với quyền `PULL_IMAGE` trong `flex-environment/docker-compose.tools.yml`. Kiểm tra Compose render label đúng chế độ.
- [X] T013 [US1] Cài nhánh `PULL_IMAGE` trong `flex-environment/jenkins/compose-deploy-host.sh`. Đọc đúng ref từ cấu hình đã render, từ chối ref thiếu version, pull riêng service, ghi digest nếu có và trao image ID cho đường áp dụng chung. Khi pull thất bại, thoát trước `up` (phụ thuộc T009, T010).
- [X] T014 [US1] Đăng ký `infra/compose-deploy` trong `flex-environment/mounts/jenkins/jobs/infra.groovy` bằng SCM và script path của pipeline mới. Mô tả ghi “Triển khai một dịch vụ của Docker Compose project `flex-platform` lên production.” cùng mode mặc định, phạm vi, điều kiện và credential theo quy ước Job DSL (phụ thuộc T011).
- [X] T015 [US1] Reseed Jenkins thử nghiệm từ `flex-environment/mounts/jenkins/jobs/infra.groovy` và chạy kiểm tra độc lập US1 qua **Build with Parameters**. Kiểm tra tên, mô tả, giá trị mặc định và lỗi SSH hoặc thiếu quyền trên host thật của môi trường thử nghiệm vì fixture không kiểm chứng được credential wiring (phụ thuộc T012, T013, T014).

**Definition of Done (US1)**: AC-001 và AC-002 đạt. Chỉ container service đã chọn được thay khi cần, log chỉ ra bước lỗi và phiên bản chạy.

## Phase 4: User Story 2 - Build image trên máy chủ (Priority: P1)

**Goal**: Build đúng commit nguồn đã xác định và triển khai đúng image vừa tạo cho từng biến thể.  
**Independent Test**: Trên fixture build, xác minh nguồn cùng repo dùng HEAD đã chốt và nguồn web dùng `REPO_REF` đầy đủ. Build hai biến thể cùng SHA nhưng khác `BASE_PATH`, đối chiếu tag và image ID của container sau khi áp dụng. Dịch vụ thiếu build, thiếu SHA hoặc build lỗi dừng trước `up`.

### Kiểm thử / Xác minh cho User Story 2

- [X] T016 [US2] Viết trước các ca build trong `flex-environment/jenkins/tests/compose-deploy.test.sh`: context cùng repo, `REPO_REF` đầy đủ, biến thể cùng nguồn khác cấu hình, nguồn động, thiếu build, build lỗi, dọn override và giữ image ID khi chạy `up` (phụ thuộc T010).

### Triển khai cho User Story 2

- [X] T017 [P] [US2] Khai báo chế độ `BUILD_ON_SERVER` cho `chuyennguoidilam` và `chuyennguoidilam-root` trong `flex-environment/docker-compose.app.yml`. Kiểm tra `REPO_REF` ghim và giá trị `BASE_PATH` riêng vẫn đúng khi render.
- [X] T018 [US2] Cài nhánh `BUILD_ON_SERVER` trong `flex-environment/jenkins/compose-deploy-host.sh`. Kiểm tra build context và repo image, chốt SHA từ `REPO_REF` hoặc HEAD đã xác minh, tạo tag theo biến thể/cấu hình và SHA nguồn cùng SHA deploy. Dùng override tạm có quyền hạn chế nhất quán khi build, up và verify, dọn override khi kết thúc. Báo commit nguồn và image ID thực tế. Dừng trước `up` khi không chuẩn bị được image (phụ thuộc T013, T016).
- [X] T019 [US2] Chạy **Build with Parameters** ở chế độ build trên Jenkins thử nghiệm theo `flex-environment/jenkins/compose-deploy.Jenkinsfile`. Ghi hai tag, nguồn và ID container thực tế. Dùng một fixture context local để kiểm tra đường build theo HEAD và một fixture bị thiếu SHA để xác nhận container không đổi (phụ thuộc T015, T017, T018).

**Definition of Done (US2)**: AC-003 và AC-004 đạt. Hai biến thể được phân biệt, phiên bản nguồn truy vết được và lỗi build giữ nguyên container đang chạy.

## Phase 5: User Story 3 - Chạy đồng thời và xử lý lỗi sau khi khởi động (Priority: P1)

**Goal**: Các job dùng checkout tuần tự hóa trọn giao dịch. Người vận hành nhận được trạng thái thực tế và điểm quay lui khi readiness không đạt.  
**Independent Test**: Giữ một lượt deploy đang verify và khởi chạy lần lượt Nginx, OpenBao sync, host-ops sync và host-bootstrap trên môi trường thử nghiệm. Đối chiếu thời điểm lấy/nhả khóa. Gây health timeout sau khi container được tạo lại rồi kiểm tra trạng thái thất bại và tag cũ.

### Kiểm thử / Xác minh cho User Story 3

- [X] T020 [P] [US3] Bổ sung ca health chuyển healthy, health timeout sau khi đổi container, service chưa từng triển khai và retry lỗi vào `flex-environment/jenkins/tests/compose-deploy.test.sh` trước khi bổ sung rollback. Xác minh kết quả phản ánh chính xác container đã thay, giữ tag phù hợp và không ghi commit cũ suy đoán (phụ thuộc T016).
- [X] T021 [P] [US3] Bổ sung ca kiểm thử giao dịch Nginx static/reload/recreate, OpenBao sync, host-ops check/apply và host-bootstrap vào `flex-environment/jenkins/tests/host-transaction.test.sh`. Mô phỏng pull lỗi ở chế độ swap check/apply và mất SSH. Kiểm tra mọi action dùng clone giữ khóa tới bước kiểm tra tương ứng, không khóa lồng hoặc pull lặp (phụ thuộc T002, T005).

### Triển khai cho User Story 3

- [X] T022 [US3] Mở rộng `flex-environment/jenkins/compose-deploy-host.sh` để giữ một tag rollback cho phiên bản trước khi áp dụng, giữ tag tốt khi chạy lặp hoặc retry sau lỗi, dừng trước khi thay nếu không lưu được image trước. Sau lỗi `up` hoặc verify, inspect lại container, phân biệt đã thay, giữ nguyên hoặc chưa rõ, và ghi định danh/quy trình quay lui bằng metadata đã xác minh (phụ thuộc T018, T020).
- [X] T023 [US3] Bổ sung cờ bỏ pull ở đúng nhánh recreate Nginx trong `flex-environment/restart.sh` để giao dịch đã khóa gọi lại logic hiện có. Kiểm tra các lời gọi mặc định giữ hành vi trước đó (phụ thuộc T021).
- [X] T024 [US3] Gộp pull, apply và kiểm tra Nginx trong `flex-environment/jenkins/host-transaction.sh`. Giữ chế độ static chỉ cập nhật Git, probe HTTP 200 qua loopback khi còn khóa, chuyển lệnh recreate qua cờ bỏ pull trong `flex-environment/jenkins/nginx-deploy-host.sh` và đổi `flex-environment/jenkins/nginx-deploy.Jenkinsfile` sang một lời gọi giao dịch (phụ thuộc T005, T007, T021, T023).
- [X] T025 [US3] Gộp pull và đồng bộ OpenBao trong `flex-environment/jenkins/host-transaction.sh`, cập nhật `flex-environment/jenkins/openbao-sync.Jenkinsfile` dùng giao dịch mới. Giữ trigger, ngữ nghĩa lỗi và việc đọc secret trên host (phụ thuộc T024 vì cùng sửa dispatcher).
- [X] T026 [US3] Gộp pull và check/apply host-ops trong `flex-environment/jenkins/host-transaction.sh`, cập nhật `flex-environment/jenkins/host-ops-sync.Jenkinsfile`. Xác nhận chế độ check chỉ đọc và apply giữ SSH key hiện có (phụ thuộc T025 vì cùng sửa dispatcher).
- [X] T027 [US3] Gộp pull và các thao tác dùng script từ checkout của host-bootstrap trong `flex-environment/jenkins/host-transaction.sh` và cập nhật `flex-environment/jenkins/host-bootstrap.Jenkinsfile`. Giữ probe độc lập, lỗi pull chặn apply swap và đánh dấu `UNSTABLE` ở chế độ chỉ kiểm tra (phụ thuộc T026 vì cùng sửa dispatcher).
- [X] T028 [US3] Chạy kiểm tra độc lập US3 qua `flex-environment/jenkins/tests/host-transaction.test.sh` rồi trên Jenkins thử nghiệm với từng nhóm job dùng clone. Xác minh thứ tự khóa, hành vi quá hạn, healthy/timeout, service đối chứng, và khôi phục một service fixture bằng tag rollback dưới cùng khóa. Docker runtime và hành vi khi mất SSH cần thử ngoài mock (phụ thuộc T019, T022, T027).

**Definition of Done (US3)**: AC-005, AC-006 và AC-007 đạt. Kiểm tra xen kẽ tất cả job liên quan xác nhận không có giai đoạn dùng checkout chồng lấn và log đủ để quay lui service đã thay.

## Final Phase: Polish & Cross-Cutting Concerns

- [X] T029 Cập nhật `flex-environment/SETUP_SERVER.md`, khu vực Jenkins host ops, đúng hạng mục đã nêu trong plan. Ghi tên job/mode, label đăng ký, luồng cài/rà launcher và quyền, thứ tự dừng trigger rồi reseed, phối hợp khóa khi chạy tay, cách xác minh, bước quay lui service và khôi phục đồng bộ phiên bản launcher/pipeline. Nêu rõ công cụ cần cài nếu host preflight báo thiếu (phụ thuộc T028).
- [X] T030 Chạy `bash -n` và `shellcheck` trên các script Bash thay đổi trong `flex-environment/jenkins/`, `flex-environment/setup/05-init-host-ops.sh` và `flex-environment/restart.sh`. Chạy đủ ba bộ kiểm thử, `visudo -cf` trên file sudoers do setup tạo và Compose `config --quiet` với env fixture (phụ thuộc T028).
- [X] T031 Diễn tập trên host/Jenkins thử nghiệm theo mục Jenkins host ops của `flex-environment/SETUP_SERVER.md`: tạm dừng trigger và đợi job đang chạy, cài launcher rồi xác nhận `--check`, reseed và chạy kiểm tra smoke. Diễn tập disable job, khôi phục launcher/pipeline cùng phiên bản và rollback service fixture. Dùng log Jenkins để ghi kết quả, rà secret giả và giới hạn quyền. Triển khai production là bước vận hành riêng theo phê duyệt đã nêu trong plan (phụ thuộc T029, T030).

## Validation Commands

Chạy từ root của `flex-environment` trong môi trường Linux thử nghiệm.

- **Cú pháp**: `bash -n jenkins/compose-deploy-host.sh`, `bash -n jenkins/host-transaction.sh`, `bash -n setup/05-init-host-ops.sh`. Lặp với các file Bash chỉnh sửa còn lại, sau đó chạy `shellcheck` trên cùng danh sách.
- **Kiểm thử hành vi**: `bash jenkins/tests/host-transaction.test.sh`, `bash jenkins/tests/host-bootstrap.test.sh`, `bash jenkins/tests/compose-deploy.test.sh`.
- **Compose / launcher**: `docker compose --env-file .env --env-file .env.nginx -p flex-platform -f docker-compose.yml config --quiet`, `sudo bash setup/05-init-host-ops.sh --check`.
- **Smoke**: Reseed Jenkins thử nghiệm. Mở `infra/compose-deploy`, chạy cả hai chế độ và đối chiếu `docker compose ps -a -q` cùng `docker inspect --format '{{.Image}}'` trên container đích. Kiểm tra build history ghi commit, trạng thái và dữ liệu quay lui phù hợp với từng ca.

## Traceability Matrix

| Nguồn | Task bao phủ |
|---|---|
| MVP-001, MVP-002 / Giao diện Jenkins / US-001 / AC-001 | T008, T009, T010, T011, T012, T013, T014, T015 |
| MVP-003 / AC-002 | T002, T003, T004, T005, T006, T007, T008, T010, T013 |
| US-002 / AC-003 / AC-004 | T016, T017, T018, T019 |
| US-003 / AC-005 / SC-003 | T002, T005, T006, T021, T024, T025, T026, T027, T028 |
| US-003 / AC-006 / AC-007 / SC-004 | T009, T020, T022, T028 |
| MVP-004 / FR-006 | T009, T011, T013, T018, T020, T022, T028, T029, T031 |
| FR-001 / BR-001 / BR-002 | T003, T004, T005, T006, T007, T008, T011, T012, T014, T017 |
| FR-002 / SC-002 | T004, T010, T013, T016, T018 |
| FR-003 / BR-003 | T002, T005, T016, T017, T018, T019 |
| FR-004 / SC-001 | T004, T008, T009, T010, T015, T019, T020, T022, T028 |
| FR-005 / NFR-002 / Hợp đồng SSH nội bộ | T002, T003, T005, T006, T007, T021, T024, T025, T026, T027, T028 |
| SEC-001 | T003, T004, T006, T007, T008, T011, T015, T030, T031 |
| NFR-001 | T002, T005, T009, T011, T020, T021, T028 |
| Đích, service đủ điều kiện, phiên bản và lượt triển khai | T005, T008, T009, T011, T012, T013, T017, T018, T022 |
| Rollout, rollback và hướng dẫn vận hành | T020, T022, T028, T029, T030, T031 |

## Dependencies & Parallel Opportunities

- **Thứ tự phase**: Setup → Foundational → US1 → US2 → US3 → Hoàn thiện. US2 và US3 tái sử dụng và mở rộng `compose-deploy-host.sh`. Các phần sửa file này chạy tuần tự.
- **Nền tảng**: T002, T003 và T004 dùng các file kiểm thử riêng. Sau T006, T007 có thể chạy song song với T008 vì mỗi task sửa một script khác nhau. T009 nối tiếp T008.
- **US1**: T011 và T012 có thể chạy song song. T013 chờ kiểm thử T010 và sửa một file riêng. T014 cần Jenkinsfile của T011. T015 xác minh tích hợp sau khi cả ba nhánh đã xong.
- **US2**: T017 có thể thực hiện sớm. T018 chờ kiểm thử T016 rồi mới sửa script. T019 kiểm tra cả hai phần đã tích hợp.
- **US3**: T020 và T021 có thể viết cùng lúc. Sau các kiểm thử tương ứng, T022 và T023 có thể thực hiện độc lập trên hai file khác nhau. T024 → T025 → T026 → T027 vì sửa chung dispatcher. T028 chờ cả đường rollback và đường khóa.
- **MVP để kiểm chứng sớm**: US1 trên môi trường thử nghiệm. Phạm vi phát hành của đặc tả gồm cả ba story P1, hoàn tất kiểm tra hồi quy và diễn tập rollout trước khi chạy production.

## Checklist chất lượng trước khi implement

- [x] Chỉ có ba user story từ đặc tả và không còn token mẫu.
- [x] Task có ID tuần tự và đường dẫn hoặc lệnh xác minh cụ thể.
- [x] Các nhóm song song sửa file riêng. Các thay đổi dùng chung dispatcher hoặc script Compose có phụ thuộc rõ.
- [x] Mỗi user story có kiểm tra độc lập, điều kiện hoàn tất và task kiểm thử tương ứng rủi ro.
- [x] Ma trận bao phủ từng acceptance criterion, yêu cầu chức năng, quyền hạn, ràng buộc thời gian, hợp đồng và diễn tập vận hành.

## Phase 6: Convergence

- [X] T032 Đảm bảo context build cùng repo trong `flex-environment/jenkins/compose-deploy-host.sh` phản ánh đúng commit deploy đã chốt, kể cả file chưa theo dõi hoặc bị ignore có thể lọt vào context. Bổ sung kiểm thử có file ngoài commit và xác minh image không chứa thay đổi ngoài SHA được ghi nhận theo FR-003, BR-003 (partial).
- [X] T033 Ràng buộc và xác minh cơ chế build source ngoài repo trong `flex-environment/jenkins/compose-deploy-host.sh` để commit `REPO_REF` được ghi log thực sự là commit dùng build. Bổ sung kiểm thử Dockerfile bỏ qua hoặc dùng sai ref và bảo đảm job dừng trước khi thay container theo FR-003, US-002/AC-003 (partial).

## Phase 7: Convergence

- [X] T034 Kiểm tra Dockerfile của cả build cùng repo và build nguồn ngoài trong `flex-environment/jenkins/compose-deploy-host.sh`, bảo đảm Dockerfile thực tế nằm trong snapshot của commit deploy. Bổ sung kiểm thử đường dẫn tuyệt đối, đường dẫn `../`, symlink và Dockerfile bị sửa ngoài commit, xác nhận từ chối trước khi thay container theo FR-003, BR-003, T032 (partial).
