# Tasks: Chuyển lưu trữ và tra cứu log server test ra dịch vụ quản lý ngoài

**Đầu vào**: `spec.md`, `plan.md`, `repos.md` · **Chế độ Spec**: Compact

<!-- Tasks Compact: giữ dưới ~10.000 ký tự. Ghi ID yêu cầu ngay cuối mỗi task thay cho Traceability Matrix. Format: `- [ ] T### [P?] [US#?] [OPS?] Hành động + path/command *(FR-001, AC-001)*`. Xóa phase không dùng. -->

## Phase 1: Chuẩn bị

- [X] T001 [P] Khai báo 4 khoá `opensearch` (`host`, `port`, `username`, `password`) trong `flex-environment/mounts/openbao/secrets.list` *(SEC-001, MVP-003)*
- [X] T002 [P] Khai báo reader `fluent-bit opensearch` trong `flex-environment/mounts/openbao/readers.list` *(SEC-001, MVP-003)*

## Phase 2: User Story 1 - Tra cứu log tập trung ngoài server (P1)

**Independent Test**: Chạy `node --test flex-environment/scripts/opensearch/test-logging.test.mjs` và xác nhận parser, config Fluent Bit, entrypoint fail-closed và Compose đều đạt.

- [X] T003 [US1] Viết bộ kiểm thử tự động `flex-environment/scripts/opensearch/test-logging.test.mjs` kiểm chứng `secrets.list`/`readers.list`, `fluent-bit.conf`/`parsers.conf`, `docker-compose.monitoring.yml`/`docker-compose.yml`/`restart.sh`, luồng đọc OpenBao fail-closed của `entrypoint.sh` (mock HTTP server), luồng idempotent 2 lần của `init-policies.sh` (mock OpenSearch HTTP server kiểm chứng OCC `if_seq_no`/`if_primary_term`), và luật làm giàu/bỏ healthcheck/che bí mật trong `enrich_and_redact.lua` *(FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, BR-001, BR-002, BR-003, SEC-001, NFR-001, NFR-002)*
- [X] T004 [P] [US1] Tạo `flex-environment/mounts/fluent-bit/parsers.conf` định nghĩa parser `cri` và `docker` giữ mốc thời gian và định dạng chuẩn *(FR-002, BR-002)*
- [X] T005 [P] [US1] Tạo `flex-environment/mounts/fluent-bit/fluent-bit.conf` thu thập log k3s (`/var/log/containers/*.log`) và Compose (`/var/lib/docker/containers/*/*-json.log`), `Read_from_Head False`, `Path_Key filepath`, `storage.type filesystem`, filter Lua `enrich_and_redact.lua`, output `opensearch` (`Logstash_Format On`, `Logstash_Prefix flex-logs`, `Logstash_DateFormat %Y.%m.%d`, `Suppress_Type_Name On`, `Replace_Dots On`, `Tls On`, `Tls.Verify On`, `Retry_Limit 5`, `storage.total_limit_size 256M`), HTTP server nội bộ `127.0.0.1:2020` *(FR-001, FR-002, FR-004, FR-006, SEC-002, NFR-002, NFR-003)*
- [X] T006 [P] [US1] Tạo `flex-environment/mounts/fluent-bit/entrypoint.sh` (LF, `100755`) đọc `/run/secrets/fluent_bit_vault/vault` (hỗ trợ `VAULT_CONF_FILE`), gọi OpenBao fail-closed (`curl` hoặc fallback `/dev/tcp`, retry 6×5s, từ chối rỗng/`CHANGE_ME`, không in secret), export `OPENSEARCH_*` và `exec` Fluent Bit *(FR-001, SEC-001)*
- [X] T007 [US1] Cập nhật `flex-environment/docker-compose.monitoring.yml` (service `fluent-bit` dùng `cr.fluentbit.io/fluent/fluent-bit:3.2.10-debug`, `mem_limit: 96m`, `security_opt: no-new-privileges:true`, volume `fluent_bit_storage`, mount `:ro` log host, healthcheck `/api/v1/health`), thêm `- docker-compose.monitoring.yml` vào `flex-environment/docker-compose.yml`, và thêm target `monitoring` vào `flex-environment/restart.sh` *(FR-001, FR-006, NFR-001, NFR-002, MVP-001, MVP-004)*

## Phase 3: User Story 2 - Chính sách lưu trữ & tự dọn log tái lập được (P1)

**Independent Test**: Mock test `init-policies.sh` chạy hai lần liên tiếp: lần 1 `PUT` tạo mới, lần 2 `GET` lấy `_seq_no`/`_primary_term` rồi `PUT` kèm OCC không lỗi `409`.

- [X] T008 [US2] Tạo `flex-environment/scripts/opensearch/init-policies.sh` (LF, `100755`) đọc kết nối từ `OPENSEARCH_*` (hỗ trợ `OPENSEARCH_BASE_URL`) hoặc OpenBao (`http://127.0.0.1:8200` qua `.secrets/fluent_bit_vault/vault`), Basic Auth qua `curl -K -`, tạo/cập nhật `_index_template/flex-logs-template` (`1 shard`, `0 replica`) và `_plugins/_ism/policies/flex-logs-retention-7d` (`min_index_age: 7d`, OCC `if_seq_no`/`if_primary_term` idempotent) *(FR-003, FR-004, AC-003, AC-004, BR-001, MVP-002, SC-004)*

## Phase 4: User Story 3 - Bảo vệ server và dữ liệu nhạy cảm (P1)

**Independent Test**: Test tự động xác minh mẫu Bearer/password/connection string bị che thành `[REDACTED]`, healthcheck 200 bị loại bỏ, log chính `fluent-bit` bị loại bỏ và metadata `service`/`source` được gắn đúng.

- [X] T009 [US3] Tạo `flex-environment/mounts/fluent-bit/scripts/enrich_and_redact.lua` làm giàu `service`/`container_name`/`source` từ `config.v2.json` (cache, bỏ log chính `fluent-bit`), đồng nhất `service`/`namespace`/`pod`/`container` cho k3s, nâng `level`/`message`, bỏ healthcheck thành công (`/health`, `/healthz`, `/health/ready`, `/stub_status`, `/readyz`, `/livez`), và che chuỗi nhạy cảm thành `[REDACTED]` *(FR-002, FR-005, FR-007, AC-005, BR-002, BR-003, MVP-003)*

## Phase 5: Hoàn thiện tài liệu vận hành & kiểm tra tĩnh

- [X] T010 Cập nhật lệnh và bảng vai trò trong `flex-environment/AGENTS.md` và `flex-environment/README.md` (`bash restart.sh monitoring`, `bash scripts/opensearch/init-policies.sh`, mô tả `docker-compose.monitoring.yml`), chạy `git -C flex-environment add --chmod=+x` cho 3 file `.sh` xác nhận `100755`, và chạy toàn bộ `Validation Commands` *(SC-004)*

## Phase Vận hành

- [ ] T011 [OPS] Trên server dev sau khi push `flex-environment` lên `main`, chạy job Jenkins `common/openbao-sync` (hoặc `sudo bash scripts/openbao/openbao-sync.sh`), điền 4 khoá thật (`host`, `port`, `username`, `password`) vào `flex/opensearch` trên UI OpenBao; khuyến nghị tạo user ghi riêng và bật IP Filter trên Aiven Console. Bằng chứng: job xanh, `flex/opensearch` đủ 4 khoá thật và tồn tại `.secrets/fluent_bit_vault/vault` *(SEC-001, SEC-002, SEC-003)*
- [ ] T012 [OPS] Trên server dev trong `flex-environment`, chạy `docker compose --env-file .env --env-file .env.nginx config --quiet` và `bash scripts/opensearch/init-policies.sh` hai lần liên tiếp (truyền `OPENSEARCH_USERNAME`/`OPENSEARCH_PASSWORD` tài khoản admin nếu đã tách user shipper) (phụ thuộc T011). Bằng chứng: compose hợp lệ, cả hai lần exit 0 không lỗi `409`, `_index_template/flex-logs-template` có `1 shard`/`0 replica` và `_plugins/_ism/policies/flex-logs-retention-7d` có `min_index_age: 7d` *(AC-003, AC-004, FR-003, FR-004, SC-004)*
- [ ] T013 [OPS] Trên server dev trong `flex-environment`, chạy `bash restart.sh monitoring`, kiểm `docker ps` (`healthy`) và `docker stats --no-stream` cho `fluent-bit`, và kiểm tra OpenSearch Dashboards (phụ thuộc T012). Bằng chứng: container `healthy`, RAM < 100 MiB, log k3s và Compose xuất hiện trong `flex-logs-YYYY.MM.DD` trong < 60s và lọc được theo `service`/`level`/`@timestamp` *(AC-001, AC-002, NFR-001, NFR-003, SC-001)*
- [ ] T014 [OPS] Trên server dev, sinh log thử chứa chuỗi nhạy cảm mẫu và mô phỏng gián đoạn kết nối tới OpenSearch (phụ thuộc T013). Bằng chứng: chuỗi nhạy cảm hiển thị `[REDACTED]` trên Dashboards, ứng dụng không ảnh hưởng, RAM/buffer không vượt `96m`/`256M`, và sau 7 ngày `_cat/indices` ổn định dưới 20 shard và dưới 20 GB *(AC-005, AC-006, FR-005, FR-006, NFR-002, SC-002, SC-003)*

## Yêu cầu hoãn

- Không có

## Validation Commands

- **Tests**: `node --test flex-environment/scripts/opensearch/test-logging.test.mjs`
- **Shell syntax**: `"C:\Program Files\Git\bin\bash.exe" -n flex-environment/mounts/fluent-bit/entrypoint.sh flex-environment/scripts/opensearch/init-policies.sh flex-environment/restart.sh` (trên Linux dùng `bash -n`)
- **Executable mode**: `git -C flex-environment ls-files -s mounts/fluent-bit/entrypoint.sh scripts/opensearch/init-policies.sh restart.sh` (tất cả `100755`)

<!-- plan-hash: b85370202c79 -->

## Phase 6: Convergence

- [X] T015 CRITICAL Thêm `Health_Check On` vào `[SERVICE]` của `flex-environment/mounts/fluent-bit/fluent-bit.conf` (để `/api/v1/health` trả `200 OK` thay vì `404`), thêm header `Host: 127.0.0.1` vào `healthcheck` của `flex-environment/docker-compose.monitoring.yml` và thêm assert trong `flex-environment/scripts/opensearch/test-logging.test.mjs` per plan: DEC-002, FR-001, flex-devops-engineering (missing)
- [X] T016 Mở rộng `redact_string` trong `flex-environment/mounts/fluent-bit/scripts/enrich_and_redact.lua` để che khoá ghép (`db_password`, `jwt_secret_key`, `admin_password`, `client_secret`, ...), `Authorization: Basic <base64>`, ký tự `+`/`/`/`=` của `Bearer` token và header `X-Api-Key`/`api-key`, kèm assert trong `flex-environment/scripts/opensearch/test-logging.test.mjs` per FR-005, AC-005, SEC-002 (partial)
- [X] T017 Hạ `storage.max_chunks_up` xuống `16` và xoá `Mem_Buf_Limit 10MB` thừa (bị bỏ qua dưới `storage.type filesystem`) trong `flex-environment/mounts/fluent-bit/fluent-bit.conf` để giữ RAM ổn định dưới `mem_limit: 96m` khi OpenSearch gián đoạn per NFR-001, FR-006, AC-006, plan: DEC-005 (partial)
- [X] T018 Sửa `is_healthy_probe` và `load_compose_meta` trong `flex-environment/mounts/fluent-bit/scripts/enrich_and_redact.lua`: kiểm biên path sau `/health`, giữ log lỗi `4xx`/`5xx` ở cuối dòng hoặc dạng `statusCode`/`status_code`, và ép `"Name": "/([^"]+)"` khi đọc `config.v2.json` tránh khớp nhầm tên volume trong `MountPoints` per FR-002, FR-007, BR-002, BR-003 (partial)
- [X] T019 Bổ sung test trong `flex-environment/scripts/opensearch/test-logging.test.mjs` phủ nhánh fallback `/dev/tcp` của `flex-environment/mounts/fluent-bit/entrypoint.sh` (khi không có `curl`) và nhánh `load_from_openbao()` + fail-closed `CHANGE_ME` của `flex-environment/scripts/opensearch/init-policies.sh` per Constitution Test Gate, plan: Kiểm chứng (partial)
- [X] T020 Cập nhật ghi chú `monitoring` tại dòng 14 của `flex-environment/AGENTS.md`, thêm kiểm tra tiền tố `http://` rõ ràng trong nhánh `/dev/tcp` của `flex-environment/mounts/fluent-bit/entrypoint.sh`, và đối chiếu mô tả `DEC-004` (`Path_Key filepath` + Lua thay vì `Tag_Regex`) trong `specs/000061-offload-server-logging/plan.md` per Constitution §4, plan: DEC-004 (contradicts)
