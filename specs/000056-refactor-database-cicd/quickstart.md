# Quickstart kiểm chứng

## Cục bộ (trong `flex-jenkins`)
```bash
bash -n pipelines/database/*.sh
bash tests/database-state-git.test.sh
bash tests/database-deploy.test.sh
```
Đạt: cả hai test in `OK`/thoát 0.

## Trên Jenkins thật (`[OPS]`, theo Rollout trong plan.md)
1. Mở form deploy: dropdown có bản mới nhất được chọn, không có mục báo lỗi (SC-001).
2. CI đạt với bản mới: dev tự chạy đúng phiên bản đó, không chờ duyệt (AC-004).
3. Chạy lại CI không đổi nội dung khi bản đó đã xác minh ở dev: không có lượt deploy mới, `releases/` không đổi (AC-002, AC-005).
4. `PINNED_VERSION=0.0.0-0000000`: bị từ chối, log không có lệnh kết nối database (AC-003).
5. uat: chỉ kiểm được khi database uat đã cấp phát; trước đó AC-007..009 kiểm bằng test và bằng `MODE=RECONCILE` trên dev (vẫn cần duyệt).
