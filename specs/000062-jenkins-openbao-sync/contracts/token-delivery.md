# Contract giao token (giữ nguyên)

## File reader: `.secrets/<service với - đổi thành _>_vault/vault`
```text
<SERVICE_VIẾT_HOA>_VAULT_URL=http://openbao:8200
<SERVICE_VIẾT_HOA>_VAULT_TOKEN=<token>
```
Thư mục mode 700, file mode 600; chủ sở hữu theo cột `uid:gid` của `readers.list`.

Consumer: `code-server`, `fluent-bit`, job `common/k8s-secret-sync`, job `common/openbao-sync`.

## Kubernetes Secret `external-secrets/openbao-reader`
`type: Opaque`, `data.token` là token reader `external-secrets` mã hoá base64. Consumer: `ClusterSecretStore` trong `flex-k8s/manifests/flex-secret-store/`.
