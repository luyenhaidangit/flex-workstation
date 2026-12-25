#!/usr/bin/env node
// disable-unset-mcp.js
// Tắt trên máy này các server trong .mcp.json còn thiếu biến môi trường, để phiên Claude không báo lỗi kết nối.
// Ghi vào .claude/settings.local.json (gitignore), giữ nguyên các thiết lập khác; có hiệu lực từ lần nạp MCP kế tiếp.
// Muốn bật lại: đặt biến môi trường rồi xóa tên server khỏi `disabledMcpjsonServers`.

'use strict';

const fs = require('fs');
const path = require('path');

function unsetServers(mcp, env) {
  return Object.entries(mcp.mcpServers || {})
    .filter(([, server]) => [...JSON.stringify(server).matchAll(/\$\{(\w+)\}/g)].some(([, name]) => !env[name]))
    .map(([name]) => name);
}

function main(root, env) {
  const mcpFile = path.join(root, '.mcp.json');
  if (!fs.existsSync(mcpFile)) return;
  const off = unsetServers(JSON.parse(fs.readFileSync(mcpFile, 'utf8')), env);

  const file = path.join(root, '.claude', 'settings.local.json');
  // A broken local file must fail loudly instead of being overwritten.
  const cfg = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const current = cfg.disabledMcpjsonServers || [];
  const added = off.filter((name) => !current.includes(name));
  if (added.length === 0) return;

  cfg.disabledMcpjsonServers = [...current, ...added];
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
  console.log(`Đã tắt MCP thiếu biến môi trường: ${added.join(', ')}`);
}

if (require.main === module) main(path.resolve(__dirname, '..'), process.env);

module.exports = { main, unsetServers };
