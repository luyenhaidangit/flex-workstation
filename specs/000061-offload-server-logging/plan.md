# Kế hoạch triển khai: Chuyển lưu trữ và tra cứu log server test ra dịch vụ quản lý ngoài

**Branch**: `000061-offload-server-logging` | **Ngày**: 2026-12-31 | **Chế độ Spec**: Compact | **Đặc tả**: [spec.md](./spec.md)

<!-- Plan Compact: sửa tối đa 2 repo, không đổi DB dùng chung, không breaking public contract. Giữ dưới ~14.000 ký tự: không chép lại nội dung spec.md, không thêm bảng cho phần không áp dụng. Research, entity và lệnh kiểm chứng ghi ngay tại đây, không sinh file rời. -->

## Phạm vi & Bối cảnh kỹ thuật

- **Hướng tiếp cận**: Chạy **1 container Fluent Bit** (`cr.fluentbit.io/fluent/fluent-bit:3.2.10-debug`, ghim phiên bản, `mem_limit: 96m`) trong `flex-environment/docker-compose.monitoring.yml` để thu thập song song log pod k3s (`/var/log/containers/*.log` + `/var/log/pods:ro`) và log Docker Compose (`/var/lib/docker/containers/*/*-json.log:ro`). Một bộ lọc Lua nhẹ làm giàu trường `service`/`source`, bỏ healthcheck và che bí mật trước khi đẩy sang Aiven for OpenSearch 3.6 theo chỉ mục chung `flex-logs-YYYY.MM.DD` (`1 shard`, `0 replica`). Thông tin kết nối lưu trong OpenBao (`flex/opensearch`) và nạp fail-closed lúc khởi động qua `entrypoint.sh` (mẫu `code-server`); chính sách chỉ mục và ISM xóa sau 7 ngày khởi tạo bằng `flex-environment/scripts/opensearch/init-policies.sh`.
- **Repo & Convention skill**: `Edit: flex-environment`, `Read: flex-k8s` (xem [repos.md](./repos.md)); áp dụng `flex-repo-scope` và `flex-devops-engineering` cùng `flex-environment/AGENTS.md` (`.claude/rules/openbao.md`, `.claude/rules/shell.md`).
- **Ngôn ngữ / Framework / Phụ thuộc**: Fluent Bit `3.2.10-debug` (Debian slim, plugin `opensearch` + LuaJIT tích hợp), Bash + `curl`, OpenBao KV v2 (`flex`), Aiven for OpenSearch 3.6 (HTTPS/TLS + Basic Auth).
- **Ngoài phạm vi kỹ thuật**: Không sửa `flex-k8s`, không gắn Serilog/OpenSearch SDK vào code `.NET`, không dựng Prometheus/Grafana/Loki, không mở cổng host hay route Nginx mới.

## Kiểm tra constitution

| Gate | Trạng thái | Dẫn chứng |
|------|------------|-----------|
| Scope & Traceability | Pass | Chỉ sửa 1 repo (`flex-environment`), không DB migration, không breaking contract (giữ `Compact`); mọi `FR-001`–`FR-007`, `BR-001`–`BR-003`, `SEC-001`–`SEC-003`, `NFR-001`–`NFR-003`, `SC-001`–`SC-004` có mapping bên dưới. |
| Test & Security | Pass | Có test tự động bằng `node --test` (mock OpenSearch chạy lặp idempotent 2 lần cho `init-policies.sh`, kiểm tra redact/healthcheck/config) và `bash -n`; 100% credential trong OpenBao (`secrets.list` + `readers.list`), không mount `docker.sock`, không in secret ra log. |
| Compatibility & DB Placement (VI) | Không áp dụng | Không tạo/sửa schema DB hay migration. |
| Specialist Skill | Pass | Đã route và áp dụng `flex-repo-scope` và `flex-devops-engineering`. |

## Quyết định thiết kế

| Mã | Quyết định | Lý do | Phương án đã loại |
|----|------------|-------|-------------------|
| DEC-001 | 1 container Fluent Bit trong `flex-environment/docker-compose.monitoring.yml` đọc cả k3s và Compose | Server chỉ có 1 node Ubuntu 3,8 GiB RAM, `flex-environment` sở hữu monitoring; tiết kiệm RAM (~25–45 MiB) và dùng chung 1 cấu hình lọc/che bí mật. | Chạy thêm DaemonSet ở `flex-k8s` (nhân đôi RAM, lặp config, thêm RBAC/ESO khi chưa multi-node). |
| DEC-002 | Dùng `cr.fluentbit.io/fluent/fluent-bit:3.2.10-debug` + `entrypoint.sh` đọc OpenBao fail-closed (không build custom Dockerfile) | `restart.sh` của `flex-environment` chỉ `pull && up -d`; bản `-debug` trên Debian slim có `/bin/bash`, cho phép đọc `http://openbao:8200/v1/flex/data/opensearch` (dùng `curl` hoặc fallback `/dev/tcp` thuần Bash) bằng `.secrets/fluent_bit_vault/vault`. Healthcheck qua `127.0.0.1:2020/api/v1/health`. | Distroless thuần (không có shell đọc OpenBao); custom Dockerfile (phải build/push image riêng). |
| DEC-003 | 1 chỉ mục chung theo ngày `flex-logs-YYYY.MM.DD` (`1 shard`, `0 replica`) + ISM `min_index_age: 7d` | Đáp ứng `BR-001` (xóa đúng 7 ngày) với ~7 data shard + ~3 system shard ≈ 10/20 shard (an toàn dưới trần 20 shard/20 GB). Bắt buộc bật `Suppress_Type_Name On` và `Replace_Dots On` cho OpenSearch 3.6. | Tách index theo ngày × từng service (vỡ trần 20 shard sau 4–5 ngày); index theo tuần với `min_index_age: 7d` (xóa nhầm log còn mới 1 ngày). |
| DEC-004 | Làm giàu metadata không cần `docker.sock` hay k8s API | Log k3s ở `/var/log/containers/<pod>_<ns>_<container>-<id>.log` có sẵn `namespace`/`pod`/`container` (bóc qua `Path_Key filepath` + Lua); log Compose ở `/var/lib/docker/containers/<id>/` có `config.v2.json` đọc qua bind mount `:ro`, Lua cache để gắn `service`, `container_name`, `source` và bỏ log chính `fluent-bit`. | Mount `/var/run/docker.sock` (dư đặc quyền root trên host). |
| DEC-005 | Chặn trần RAM và bộ đệm đĩa (`mem_limit: 96m`, `storage.total_limit_size 256M`, `Retry_Limit 5`) | Cô lập lỗi khi Aiven gián đoạn hoặc đầy 20 GB (`NFR-001`, `NFR-002`); lưu SQLite offset DB và filesystem buffer trong named volume `fluent_bit_storage` tránh đẩy trùng khi restart. | Memory-only buffer (mất log khi mạng chập chờn hoặc OOM khi backlog tăng). |
| DEC-006 | `scripts/opensearch/init-policies.sh` cập nhật ISM theo OCC (`if_seq_no`, `if_primary_term`) | OpenSearch `PUT _plugins/_ism/policies/<id>` trả `409 Conflict` nếu chạy lần 2 thiếu OCC; script `GET` trước (404 tạo mới, 200 lấy `_seq_no`/`_primary_term` rồi `PUT`) để đảm bảo `AC-003`. Ưu tiên biến `OPENSEARCH_*` (user admin hoặc mock test), nếu thiếu thì đọc OpenBao qua `http://127.0.0.1:8200` + `.secrets/fluent_bit_vault/vault`. | Chạy tay trên OpenSearch Dashboards Dev Tools (không tái lập được, vi phạm `FR-003`, `SC-004`). |

## Traceability

| Spec ID | Module / Path | Kiểm thử hoặc cách xác minh |
|---|---|---|
| FR-001, SC-001 | `flex-environment/docker-compose.monitoring.yml`, `docker-compose.yml`, `restart.sh`, `mounts/fluent-bit/fluent-bit.conf` | `test-logging.test.mjs` (config tĩnh) + `[OPS]` `bash restart.sh monitoring`, xác minh log k3s & Compose trên OpenSearch Dashboards |
| FR-002, BR-002 | `flex-environment/mounts/fluent-bit/parsers.conf`, `mounts/fluent-bit/scripts/enrich_and_redact.lua` | `test-logging.test.mjs` (bóc metadata k3s/Compose) + `[OPS]` lọc theo `service`, `level`, `@timestamp` |
| FR-003, SC-004 | `flex-environment/scripts/opensearch/init-policies.sh` | `test-logging.test.mjs` (mock HTTP server chạy 2 lần liên tiếp) + `[OPS]` chạy script 2 lần trên server |
| FR-004, BR-001, SC-003 | `flex-environment/scripts/opensearch/init-policies.sh`, `mounts/fluent-bit/fluent-bit.conf` | `test-logging.test.mjs` (kiểm `1 shard`, `0 replica`, `min_index_age: 7d`, `Suppress_Type_Name On`) + `[OPS]` kiểm tra template/ISM & `_cat/indices` |
| FR-005, AC-005 | `flex-environment/mounts/fluent-bit/scripts/enrich_and_redact.lua` | `test-logging.test.mjs` (mẫu token, password, connection string) + `[OPS]` đẩy log mẫu và kiểm tra `[REDACTED]` trên Dashboards |
| FR-006, NFR-002, SC-002 | `flex-environment/docker-compose.monitoring.yml`, `mounts/fluent-bit/fluent-bit.conf` | `test-logging.test.mjs` (kiểm `Retry_Limit`, `storage.total_limit_size`, `mem_limit`) + `[OPS]` mô phỏng sai host/port kiểm tra app & buffer |
| FR-007, BR-003 | `flex-environment/mounts/fluent-bit/scripts/enrich_and_redact.lua` | `test-logging.test.mjs` (lọc `/health`, `/healthz`, `/health/ready`, `/stub_status` không có lỗi) |
| SEC-001 | `flex-environment/mounts/openbao/secrets.list`, `readers.list`, `mounts/fluent-bit/entrypoint.sh` | `test-logging.test.mjs` (không hardcode secret) + `[OPS]` chạy `common/openbao-sync` & điền `flex/opensearch` ở UI OpenBao |
| SEC-002, SEC-003 | `flex-environment/mounts/fluent-bit/fluent-bit.conf`, `scripts/opensearch/init-policies.sh` | Kiểm `tls On`, `tls.verify On`; `[OPS]` khuyến nghị tạo user ghi riêng và bật IP Filter trên Aiven |
| NFR-001 | `flex-environment/docker-compose.monitoring.yml` | `[OPS]` `docker stats --no-stream` xác nhận RAM < 100 MiB (`mem_limit: 96m`) |
| NFR-003 | `flex-environment/mounts/fluent-bit/fluent-bit.conf` | `[OPS]` đo thời gian từ lúc ghi log đến khi thấy trên OpenSearch Dashboards (< 60s) |

## Thay đổi & Rủi ro

- **File tạo/sửa** (trong `flex-environment/`):
  - Sửa: `mounts/openbao/secrets.list` (thêm 4 khoá `opensearch`: `host`, `port`, `username`, `password`); `mounts/openbao/readers.list` (thêm `fluent-bit opensearch`); `docker-compose.monitoring.yml` (khai báo service `fluent-bit`, volume `fluent_bit_storage`, `mem_limit: 96m`, healthcheck `:2020/api/v1/health`, bind mount `:ro` log host + `.secrets/fluent_bit_vault`); `docker-compose.yml` (thêm `- docker-compose.monitoring.yml` vào `include:`); `restart.sh` (thêm target `monitoring` recreate riêng); `README.md` / `AGENTS.md` (cập nhật lệnh `restart.sh monitoring`, `init-policies.sh`).
  - Tạo: `mounts/fluent-bit/entrypoint.sh` (`100755`), `mounts/fluent-bit/fluent-bit.conf`, `mounts/fluent-bit/parsers.conf`, `mounts/fluent-bit/scripts/enrich_and_redact.lua`, `scripts/opensearch/init-policies.sh` (`100755`), `scripts/opensearch/test-logging.test.mjs`.
- **Contract, dữ liệu, phân quyền**: Không đổi API hay DB schema. Thêm secret `flex/opensearch` và policy chỉ-đọc `flex-reader-fluent-bit` trong OpenBao. Khuyến nghị tách user ghi trên Aiven (khi `init-policies.sh` chạy bằng user admin qua biến `OPENSEARCH_*`) và bật IP Filter cho IP VPS + IP quản trị (`SEC-002`, `SEC-003`).
- **Luồng lỗi & thao tác lặp**: `entrypoint.sh` retry đọc OpenBao 6 lần × 5s rồi thoát fail-closed (restart policy tự chạy lại khi OpenBao unseal); Fluent Bit đặt `Retry_Limit 5` và `storage.total_limit_size 256M`; `init-policies.sh` idempotent qua `GET` → `PUT` kèm `if_seq_no`/`if_primary_term`.
- **Rollout / Rollback**:
  - *Rollout*: (1) Push `flex-environment` → chạy job `common/openbao-sync` → điền 4 khoá thật của `flex/opensearch` trên UI OpenBao → (2) chạy `bash scripts/opensearch/init-policies.sh` (2 lần để xác minh idempotent) → (3) chạy `bash restart.sh monitoring` → xác minh healthcheck, `docker stats`, Dashboards.
  - *Rollback*: chạy `docker compose -f docker-compose.monitoring.yml down` (không đụng Nginx/Jenkins/OpenBao/k3s) và revert commit ở `flex-environment`.
- **Observability**: Healthcheck nội bộ `127.0.0.1:2020/api/v1/health` (không mở port host); cấm in `OPENSEARCH_PASSWORD` hoặc `FLUENT_BIT_VAULT_TOKEN` ra stdout/stderr.

## Kiểm chứng

- **Tự động** (local/CI, không cần Docker Desktop):
  - `node --test flex-environment/scripts/opensearch/test-logging.test.mjs` (mock OpenSearch chạy lặp 2 lần cho `init-policies.sh`, kiểm redact/healthcheck/config tĩnh)
  - `bash -n flex-environment/mounts/fluent-bit/entrypoint.sh flex-environment/scripts/opensearch/init-policies.sh flex-environment/restart.sh` (kèm `shellcheck` nếu cài)
  - `git ls-files -s` trong `flex-environment` xác nhận mode `100755` cho mọi file `.sh` tạo/sửa
- **Cần chạy trên server hoặc cần người dùng (task `[OPS]`)**:
  - `docker compose --env-file .env --env-file .env.nginx config --quiet` trên server dev
  - Chạy `common/openbao-sync` + điền 4 khoá thật vào `flex/opensearch` trên UI OpenBao (tùy chọn tạo user shipper riêng + bật IP Filter trên Aiven)
  - Chạy `bash scripts/opensearch/init-policies.sh` 2 lần liên tiếp xác minh idempotent (`AC-003`) và kiểm tra `_index_template/flex-logs-template`, `_plugins/_ism/policies/flex-logs-retention-7d` (`AC-004`)
  - Chạy `bash restart.sh monitoring`, kiểm `docker stats --no-stream` (< 100 MiB RAM, `NFR-001`), xác minh log k3s & Compose hiện trên Dashboards < 60s (`AC-001`, `AC-002`, `NFR-003`), xác minh log mẫu chứa token/password bị `[REDACTED]` (`AC-005`), và mô phỏng sai host/port kiểm tra app không ảnh hưởng + buffer bị chặn trần (`AC-006`)

## Tác động tài liệu nghiệp vụ

- **Kết quả §20 của spec.md**: KHÔNG CẦN CẬP NHẬT

## Checklist sẵn sàng cho `/speckit-tasks`

- [x] Phạm vi khớp MVP của `spec.md` và `repos.md` (nếu chạm repo con).
- [x] Không còn câu hỏi kỹ thuật chặn thiết kế.
- [x] Mỗi `US`/`FR`/`BR`/`SEC`/`NFR` quan trọng đã có path và cách kiểm chứng.

<!-- spec-business-hash: 9f836a067717 -->
