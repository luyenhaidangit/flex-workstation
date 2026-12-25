# Jenkins Job Descriptions

Read when writing or editing the description of an operator-facing Jenkins job.

For operator-facing infrastructure jobs, make the description scannable before
**Build with Parameters**. Verify parameter names and defaults, validation, side
effects, and dependencies against the Job DSL and pipeline or called scripts.
Write a short summary followed by these sections, using short, action-led bullets:

1. **Summary** — name the source and target in one sentence.
2. **CÁCH CHẠY** — state the trigger, actual default and its effects, then name the
   exact parameter or value that enables writes. Describe a dry-run only if supported.
3. **KẾT QUẢ** — state the effects, what blocks execution or writes, and which
   follow-up actions operators handle separately.
4. **YÊU CẦU** — list upstream jobs, required roles or policies, and Jenkins
   Credential IDs. Keep credential values out of descriptions.

Use Safe HTML when the configured Markup Formatter supports it. Use `<p>`, `<b>`,
`<code>`, `<ul>`, `<li>`, and `<hr>` to mark headings, lists, and technical identifiers.
With Plain Text, use blank lines, short headings, and bullets. For seed-managed jobs,
edit `description` in the Job DSL so reseeding preserves it. Use a multiline Groovy
string with `.stripIndent().trim()`.

Example Safe HTML description for `k8s-secret-sync`. Verify job-specific details
against the source before applying the example.

```html
<p>Đồng bộ <b>4 mật khẩu PostgreSQL</b> từ OpenBao (<code>flex/postgres</code>) sang Secret <code>postgres-secret</code> trên <b>k3s</b>.</p>
<hr>
<p><b>Cách chạy</b></p>
<ul>
  <li><b>Mặc định (Dry-run)</b> — Kiểm tra từng key và báo <code>chưa có</code>, <code>khớp</code> hoặc <code>lệch</code>. Không ghi dữ liệu.</li>
  <li><b>Bật <code>APPLY</code></b> — Tạo hoặc cập nhật Secret trên k3s.</li>
</ul>
<p><b>Kết quả</b></p>
<ul>
  <li><b>Chặn ghi</b> nếu giá trị rỗng hoặc chứa <code>CHANGE_ME</code>.</li>
  <li><b>Thực hiện riêng</b> việc khởi động lại Pod hoặc đổi mật khẩu PostgreSQL qua <code>postgres-bootstrap</code> khi cần.</li>
</ul>
<p><b>Yêu cầu</b></p>
<ul>
  <li>Chạy <code>common/openbao-sync</code> (thư mục <b>Tools</b>) trước để khởi tạo OpenBao Reader <code>k8s-sync</code>.</li>
  <li>Kiểm tra Jenkins Credential <code>k3s-secret-sync-kubeconfig</code>.</li>
</ul>
```
