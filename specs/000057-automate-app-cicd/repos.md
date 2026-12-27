# Phạm vi repo

| Nhóm | Repo | Lý do |
|---|---|---|
| Edit | `flex-k8s` | Workflow dùng chung và workflow triển khai, Application Argo CD, ExternalSecret, tài khoản database của Auth |
| Edit | `flex-environment` | Khóa OpenBao mới, reader cho cụm, tự ghi token reader vào k3s |
| Edit | `flex-auth-service` | Workflow, endpoint phiên bản, bỏ `Jenkinsfile` |
| Edit | `flex-api-gateway` | Workflow, endpoint phiên bản, route phiên bản của Auth, bỏ `Jenkinsfile` |
| Edit | `flex-microfrontend` | Workflow, `version.json` |
| Edit | `flex-jenkins` | Gỡ hai job build ứng dụng đã được thay thế |
| Read | `flex-database` | Đối chiếu bảng và chủ sở hữu của `flex_core` |
| Skip | `flex-agent-service`, `flex-exchange-service`, `flex-database-state` | Ngoài phạm vi v1 |
