# Quickstart kiểm chứng

Điều kiện: OpenBao đã unseal, `bao-init.sh --setup` đã chạy, chọn lúc không có build đang chạy, đã sao lưu volume `jenkins_data`. Không in token ra màn hình.

| # | Làm | Kỳ vọng |
| --- | --- | --- |
| 1 | Sync Argo CD app `flex`, rồi `kubectl -n external-secrets get secret openbao-reader -o jsonpath='{.data.token}' \| wc -c` | Khác 0 (AC-013). Bằng 0 thì dừng, xem Rollback |
| 2 | `kubectl auth can-i patch secret/openbao-reader -n external-secrets --as=system:serviceaccount:default:jenkins-secret-sync` | `yes`; lệnh tương tự với secret khác hoặc `create secrets` trả `no` (SEC-003) |
| 3 | Recreate Jenkins sau khi có mount; ghi lại `sha256sum` các file `.secrets/*_vault/vault` | Jenkins lên, `/run/flex-secrets/openbao_sync/token` đọc được |
| 4 | Build `common/openbao-sync` mới | Xanh, dưới 5 phút, log không có token hay giá trị; `sha256sum` ở bước 3 không đổi (AC-004, AC-013) |
| 5 | Build lại | Không cấp token mới, Secret k3s `không đổi` (AC-009) |
| 6 | Thêm một khoá thử vào `secrets.list`, push | Job tự chạy, khoá có giá trị `CHANGE_ME` (AC-001) |
| 7 | Build `common/k8s-secret-sync` với `APPLY` tắt | Đọc được OpenBao từ đường dẫn mới |
| 8 | Restart `fluent-bit` (nếu đang triển khai); xem `ClusterSecretStore` (`code-server` đã gỡ ngày 2027-01-01) | Các consumer còn lại đọc được secret (SC-003) |
| 9 | Sau khi gỡ đường cũ: `sudo bash setup/init-host-ops.sh --check`; chạy `infra/nginx-deploy` mode `static` | Đạt; không còn launcher `flex-openbao-sync` (AC-014) |

Các case lỗi (sealed, cụm từ chối, dòng reader sai) kiểm bằng `flex-jenkins/tests/openbao-sync.test.sh` với `curl` và `kubectl` giả; không seal OpenBao thật để thử.

## Rollback
- Trước khi gỡ đường cũ: `git revert` commit ở `flex-jenkins`; job trở lại chạy qua SSH.
- Sau khi gỡ: revert commit gỡ ở `flex-environment`, chạy `infra/jenkins-host-access`, rồi revert `flex-jenkins`.
- Bước 1 làm trống Secret: chạy `common/openbao-sync` cũ để ghi lại.
