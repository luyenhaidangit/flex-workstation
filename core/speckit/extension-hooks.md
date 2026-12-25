# Extension hooks

Cách skill `speckit-*` xử lý `HOOKS` khi `.specify/extensions.yml` có khai báo hook. Hiện file đó để `hooks: {}` nên không skill nào cần đọc tài liệu này.

`speckit-cli.js` đọc `extensions.yml` và trả `HOOKS: { before: [...], after: [...] }`; không đọc lại YAML. Với từng hook, ở thời điểm skill quy định:

- `optional: true`: hiển thị `slashCommand`, `description`, `prompt` cho người dùng tự chọn.
- `optional: false`: in `EXECUTE_COMMAND: <command>`, gọi lệnh đó (`/<slashCommand>` hoặc `$speckit-...`) và chờ xong mới tiếp tục.
