# Phạm vi repo: 000062-jenkins-openbao-sync

Cập nhật: 2027-01-01

| Repo | Nhóm | Lý do |
| --- | --- | --- |
| `flex-jenkins` | Edit | Sở hữu job `common/openbao-sync`, Jenkinsfile, host runner. |
| `flex-environment` | Edit | Sở hữu compose của Jenkins, script và launcher trên host, danh sách khoá và reader. |
| `flex-k8s` | Edit | Sở hữu RBAC của ServiceAccount `jenkins-secret-sync` trong cụm. |
| Các repo còn lại | Skip | Không chứa job, cấu hình server hay quyền k3s liên quan. |

## Giả định

- `jenkins/host-bootstrap.sh` và `jenkins/k8s-secret-sync.sh` trong `flex-environment` là bản cũ; chỉ gỡ nhánh `openbao-run`, không dọn phần khác.
