#!/usr/bin/env node
// prod-ssh-guard.js
// PreToolUse hook for Bash|PowerShell. Classifies commands that ssh into a
// `flex-prod-*` alias directly from the Windows host (see .agents/skills/flex-prod-troubleshooting).
//   read-only diagnostics -> allow, restart -> ask, destructive -> deny, anything else -> ask.
// Commands that do not target a flex-prod-* alias are left untouched (exit 0, no output).
// Defense in depth only: the real boundary must be a least-privilege user on the server.

'use strict';

const fs = require('fs');

// Matches `ssh [options] flex-prod-<alias>` only, so commands that merely mention both
// words (grep, git, editing this repo) are not mistaken for a prod connection.
const TARGET = /\bssh(?:\.exe)?\s+(?:-\w+(?:\s+[^\s-]\S*)?\s+)*(?:[\w.-]+@)?flex-prod-[\w-]+/;
// File transfer to or from a prod alias (`alias:path`) always needs confirmation.
const TRANSFER = /\b(?:scp|rsync|sftp)(?:\.exe)?\s[^\n;|&]*\bflex-prod-[\w-]+:/;
const LOCAL = /^\s*ssh(?:\.exe)?\s+(?:-o\s+\S+\s+)*(?:[\w.-]+@)?(flex-prod-[\w-]+)\s+(.+?)\s*$/s;
const CHAINING = /[;&|`<>\n\r]|\$\(/;
const SENSITIVE = /\.env\b|\.pem\b|id_(?:rsa|ed25519)|\/etc\/(?:shadow|passwd)|secret|password|token/i;

const DENY = [
  /\brm\b|\bmkfs|\bdd\b|\bshutdown\b|\breboot\b|\bpoweroff\b|\bhalt\b|\bkill(?:all)?\b|\bchmod\b|\bchown\b|\bsudo\b/,
  /\bdocker\s+(?:compose\s+)?(?:down|rm|rmi|prune|kill|stop|volume|system)\b/,
  /\bsystemctl\s+(?:stop|disable|mask)\b/,
  /--vacuum|--follow|\s-f\b/,
];

const ALLOW = [
  /^docker\s+(?:ps|images|version|info|top\s+\S+|stats\s+--no-stream(?:\s+\S+)*)(?:\s+-{1,2}[\w-]+(?:[= ]\S+)?)*$/,
  /^docker\s+(?:compose\s+)?logs\s+(?:--tail[= ]\d+\s+|--since[= ]\S+\s+|-t\s+)*\S+$/,
  /^docker\s+compose\s+ps(?:\s+-a)?$/,
  /^systemctl\s+(?:status|is-active|is-enabled|show|list-units)(?:\s+--no-pager|\s+-n\s*\d+|\s+\S+)*$/,
  /^journalctl\s+(?:-u\s+\S+|-n\s*\d+|--since[= ]\S+|--until[= ]\S+|-p\s+\S+|--no-pager)(?:\s+(?:-u\s+\S+|-n\s*\d+|--since[= ]\S+|--until[= ]\S+|-p\s+\S+|--no-pager))*$/,
  /^(?:tail|head)\s+(?:-n\s*\d+\s+|-\d+\s+)?\/var\/log\/[\w./-]+$/,
  /^grep\s+(?:-[ivcE]+\s+)*(?:'[^']*'|"[^"]*"|\S+)\s+\/var\/log\/[\w./-]+$/,
  /^(?:df(?:\s+-h)?|free(?:\s+-m|\s+-h)?|uptime|hostname|date|uname(?:\s+-a)?|nproc|ss\s+-[tlnp]+|ps\s+aux|top\s+-bn1)$/,
  // k3s: list/inspect only. Secrets are caught earlier by SENSITIVE; `get -o yaml` is not allowed.
  /^kubectl\s+get\s+[\w./,-]+(?:\s+[\w.-]+)?(?:\s+(?:-A|--all-namespaces|-n\s+\S+|-o\s+(?:wide|name)))*$/,
  /^kubectl\s+describe\s+(?:pods?|nodes?|svc|services?|deploy(?:ments?)?)\s+[\w.-]+(?:\s+-n\s+\S+)?$/,
  /^kubectl\s+logs\s+(?=.*--tail[= ]\d+)[\w.-]+(?:\s+(?:--tail[= ]\d+|--since[= ]\S+|-n\s+\S+|-c\s+\S+|--previous))*$/,
  // Local reachability probe only (e.g. NodePort from the server itself), bounded by -m.
  /^curl\s+(?=.*(?:-m\s*\d+|--max-time[= ]\d+))(?:-m\s*\d+\s+|--max-time[= ]\d+\s+|-sS?\s+|-I\s+|-o\s+\/dev\/null\s+|-w\s+(?:'[^']*'|"[^"]*")\s+|-H\s+(?:'[^']*'|"[^"]*")\s+)*https?:\/\/(?:127\.0\.0\.1|localhost):\d+\S*$/,
];

const RESTART = [
  /^docker\s+restart\s+\S+$/,
  /^docker\s+compose\s+restart(?:\s+\S+)?$/,
  /^systemctl\s+restart\s+\S+$/,
];

// Returns null when the command does not connect to a flex-prod-* alias.
function classify(command) {
  const result = (decision, reason) => ({ decision, reason });
  if (!TARGET.test(command)) {
    return TRANSFER.test(command) ? result('ask', 'chép file với server, cần người dùng xác nhận.') : null;
  }

  const match = LOCAL.exec(command);
  if (!match) {
    return result('deny', 'dùng đúng dạng `ssh [-o opt] flex-prod-<alias> \'<lệnh>\'`.');
  }

  let remote = match[2];
  const quoted = /^(['"])(.*)\1$/s.exec(remote);
  if (quoted) remote = quoted[2];
  remote = remote.trim();

  if (CHAINING.test(remote)) return result('ask', 'lệnh remote chứa ký tự nối/redirect, cần người dùng xác nhận.');
  if (DENY.some((re) => re.test(remote))) return result('deny', `lệnh bị chặn trên server: ${remote}`);
  if (SENSITIVE.test(remote)) return result('ask', 'lệnh có thể đọc secret, cần người dùng xác nhận.');
  if (RESTART.some((re) => re.test(remote))) return result('ask', `restart service trên server: ${remote}`);
  if (ALLOW.some((re) => re.test(remote))) return result('allow', `lệnh chẩn đoán read-only: ${remote}`);
  return result('ask', `lệnh chưa nằm trong allowlist read-only: ${remote}`);
}

function main() {
  let payload;
  try {
    payload = JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    process.exit(0);
  }

  const verdict = classify((payload.tool_input && payload.tool_input.command) || '');
  if (!verdict) process.exit(0);
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: verdict.decision,
      permissionDecisionReason: `prod-ssh-guard: ${verdict.reason}`,
    },
  }));
}

if (require.main === module) main();

module.exports = { classify };
