# Phạm vi repo: 000061-offload-server-logging

Cập nhật: 2026-12-31

| Repo | Nhóm | Lý do |
| --- | --- | --- |
| `flex-environment` | Edit | Sở hữu stack monitoring dùng chung (`docker-compose.monitoring.yml`), quy trình đồng bộ bí mật OpenBao (`mounts/openbao/secrets.list`, `readers.list`) và `restart.sh`. Một container Fluent Bit duy nhất trên host đọc đồng thời cả log pod k3s và log Docker Compose để giữ RAM < 100 MiB (`NFR-001`) và tránh lặp cấu hình lọc/che bí mật. |
| `flex-k8s` | Read | Đối chiếu bố cục pod/namespace và cách ứng dụng k3s xuất log chuẩn ra `/var/log/containers/*.log` → `/var/log/pods/`; không cần sửa manifest hay tạo thêm DaemonSet/ESO. |
| `flex-auth-service` | Skip | Hướng A thu thập log ở tầng hạ tầng, không sửa mã nguồn ứng dụng. |
| `flex-api-gateway` | Skip | Hướng A thu thập log ở tầng hạ tầng, không sửa mã nguồn ứng dụng. |
| `flex-microfrontend` | Skip | Không liên quan tới việc thu thập và đẩy log server. |
| `flex-agent-service` | Skip | Hướng A thu thập log ở tầng hạ tầng, không sửa mã nguồn ứng dụng. |
| `flex-database` | Skip | Không có thay đổi schema hay DB migration. |
| `flex-exchange-service` | Skip | Hướng A thu thập log ở tầng hạ tầng, không sửa mã nguồn ứng dụng. |
| `flex-jenkins` | Skip | Tái sử dụng job `common/openbao-sync` sẵn có, không sửa Job DSL hay pipeline. |
| `flex-database-state` | Skip | Không liên quan tới CI/CD database. |

## Giả định

- Server dev hiện tại là 1 node Ubuntu duy nhất (3,8 GiB RAM, không swap) chạy đồng thời k3s và Docker Compose; nếu sau này tách k3s sang nhiều node thì mới cần chuyển phần thu thập log k3s sang DaemonSet trong `flex-k8s`.
- Chỉ sửa 1 repo (`flex-environment`), không có DB migration và không có breaking public contract — giữ `Chế độ Spec: Compact`.
