# Quy ước flex-workstation

| Phiên bản | Trạng thái | Phê chuẩn | Sửa đổi gần nhất | Chủ sở hữu |
|-----------|-----------|-----------|-------------------|------------|
| 1.6.2 | Active | 2026-07-05 | 2026-12-25 | Nhóm Flex |

Nguồn điều phối cao nhất cho spec, plan, task, review và AI tooling của Flex. File này là phần lõi mọi lệnh Speckit nạp. Lý do, cách kiểm tra, ngoại lệ và tiêu chuẩn chi tiết nằm ở [constitution-reference.md](constitution-reference.md) và có hiệu lực ngang file này; đọc phần tương ứng khi gate bên dưới chưa rõ, khi review PR, khi ghi ngoại lệ hoặc khi sửa constitution.

**PHẢI** / **KHÔNG ĐƯỢC**: bắt buộc, trừ khi có ngoại lệ được phê duyệt. **NÊN**: mặc định làm, bỏ qua phải có lý do. **CÓ THỂ**: tùy chọn.

## 4. Source of Truth và thứ tự ưu tiên artifact

Khi có mâu thuẫn giữa các artifact, thứ tự ưu tiên PHẢI là:

1. `constitution.md`
2. `spec.md`
3. `plan.md`
4. `tasks.md`
5. Code implementation

Thứ tự này áp dụng cho feature đang mở. Spec của feature đã `Hoàn thành` hoặc `Lưu trữ` là lịch sử: nguồn sự thật là code, test và `docs/business`; khi lệch thì tin code/test/docs và báo lệch.

**Quy định**:
- Nếu `plan.md` khác `spec.md`, PHẢI cập nhật `spec.md` hoặc ghi ngoại lệ được phê duyệt.
- Nếu `tasks.md` khác `plan.md`, PHẢI cập nhật `plan.md` trước khi code.
- Nếu code khác task/plan, PR PHẢI giải thích lý do thay đổi.
- AI/dev KHÔNG ĐƯỢC tự mở rộng hoặc thay đổi ý nghĩa nghiệp vụ đã được duyệt trong spec.

## 5. Nguyên tắc cốt lõi

- **I. Điều phối workspace**: code sản phẩm PHẢI nằm trong repo con khai báo ở `workstation.json`, không nằm trong workstation root. Chỉ sửa repo con khi yêu cầu nêu rõ repo đó. KHÔNG ĐƯỢC tạo submodule, subtree hoặc version link khi chưa có yêu cầu.
- **II. Spec trước code**: mọi tính năng PHẢI có spec nghiệp vụ trước khi code; spec mô tả WHY/WHAT, plan mô tả HOW. Ngoại lệ là `Light Track` (bug nhỏ đã có test, refactor không đổi hành vi) và hotfix khẩn cấp (điều kiện ở `constitution-reference.md` §5 II). Chỉ code khi `spec.md`, `plan.md`, `tasks.md` đầy đủ; với `Compact`, `speckit-implement` được tự sinh `tasks.md`. KHÔNG ĐƯỢC implement thứ không có trong spec hoặc task.
- **III. Không phụ thuộc agent**: skill và nguyên tắc dùng chung mọi runtime. KHÔNG ĐƯỢC hardcode key, token hoặc credential trong repo.
- **IV. Bootstrap tái lập**: máy mới PHẢI làm việc được chỉ bằng script và tài liệu onboarding.
- **V. Thay đổi phẫu thuật**: chỉ sửa đúng phần cần. KHÔNG ĐƯỢC thêm tính năng suy đoán, abstraction dùng một lần hoặc refactor không liên quan. Đổi hành vi Speckit PHẢI cập nhật `core/speckit/`.
- **VI. Vị trí database**: trước khi tạo migration/schema, `plan.md` PHẢI ghi database đích và repo chứa migration, kèm dẫn chứng từ `core/architecture/system-map.md` hoặc spec tiền lệ. Không có tiền lệ rõ hoặc tài liệu mâu thuẫn thì PHẢI ghi thành `TQ` và giải quyết trước khi sinh task; KHÔNG ĐƯỢC chọn theo thói quen.

## 6. Tiêu chuẩn artifact

- PHẢI giữ mọi section bắt buộc của template; mục không liên quan ghi `Không áp dụng — <lý do>`.
- PHẢI dùng tiếng Việt có dấu cho phần người đọc và ID traceable (`US`, `AC`, `FR`, `BR`, `SEC`, `NFR`, `SC`).
- KHÔNG ĐƯỢC sinh `tasks.md` khi còn `CẦN LÀM RÕ` chặn phạm vi, thiết kế, dữ liệu, permission, contract hoặc rollout.
- Task PHẢI có path hoặc command cụ thể và đầu ra kiểm tra được.

---

## 7. Cổng chất lượng

| Gate | Áp dụng tại | Điều kiện pass | Nếu fail |
|------|-------------|----------------|----------|
| Scope Gate | `spec.md` / `plan.md` | Scope khớp MVP và ngoài phạm vi | Cập nhật spec hoặc ghi rủi ro |
| Traceability Gate | `plan.md` / `tasks.md` | `US`/`FR`/`BR`/`SEC`/`NFR` P1/P2 có mapping sang thiết kế/test/task | Không sinh task |
| Test Gate | `plan.md` / `tasks.md` / PR | Có chiến lược test phù hợp rủi ro | Bổ sung test hoặc biện minh |
| Security Gate | `spec.md` / `plan.md` / PR | Quyền và dữ liệu nhạy cảm được xử lý rõ | Chặn review/release |
| Compatibility Gate | `plan.md` / release | Contract/data migration có phương án tương thích | Bổ sung rollout/rollback |
| Observability Gate | `plan.md` / release | Có log/trace/metric/check sau release | Bổ sung observability |
| Complexity Gate | `plan.md` / review | Độ phức tạp thêm vào có lý do và phương án đơn giản hơn đã được xem xét | Giảm scope/thiết kế hoặc ghi ngoại lệ |
| Specialist Skill Gate | `speckit-plan` / `speckit-implement` / final review | Đã route bằng `flex-using-agent-skills`; mọi skill Flex được chọn cho artifact liên quan đã được áp dụng | Không coi feature hoàn thành hoặc sẵn sàng PR |
| Release Gate | release | Rollout, rollback, migration/backfill, observability và smoke test đã rõ | Không release |

---

## 8. Definition of Done

Một feature chỉ được xem là hoàn thành khi:

- Scope khớp `spec.md`.
- Plan/tasks/code trace được tới yêu cầu liên quan.
- Test phù hợp rủi ro đã được thực hiện hoặc có biện minh được duyệt; kiểm chứng được miễn phải ghi `[Miễn: lý do, người duyệt, ngày]`.
- Mọi task `[OPS]` đã chạy hoặc được miễn; khi chỉ còn task `[OPS]` chưa chạy hoặc task code đang chờ chúng, feature mang trạng thái `Chờ vận hành`.
- Tài liệu nghiệp vụ có tác động đã được cập nhật sau implementation (`spec.md` §20 không còn `CẦN CẬP NHẬT`).
- Permission/security impact đã được xử lý.
- Contract/migration/rollback đã rõ nếu có.
- Observability và smoke check sau release đã sẵn sàng.
- Không còn ngoại lệ blocker chưa được phê duyệt.
- `/speckit-converge` hoặc `$speckit-converge` đạt trạng thái `converged`: không còn gap trong phạm vi đã specify, đã hoàn tất Final Specialist Review (route qua `flex-using-agent-skills` cho mọi artifact thay đổi), đã thực hiện Spec Reconciliation (`Ngày reconcile cuối`), cập nhật `Trạng thái: Hoàn thành` và pass kiểm tra tĩnh `node scripts/speckit-cli.js validate --stage converge --verify-closed`.

---

## Tra cứu

[constitution-reference.md](constitution-reference.md): chi tiết §2, §5, §6 và §9–§11. [constitution-history.md](constitution-history.md): lịch sử thay đổi (không nạp khi chạy lệnh Speckit).
