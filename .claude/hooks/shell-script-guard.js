#!/usr/bin/env node
// shell-script-guard.js
// PostToolUse hook for Write/Edit on *.sh files (see .claude/settings.json).
// Right after an agent writes a shell script on Windows it normalizes the file so Linux can run it:
//   - strips a UTF-8 BOM and converts CRLF to LF (otherwise `/bin/bash^M: bad interpreter`);
//   - when the file is already tracked in Git with mode 100644, marks it 100755 in the index.
// New untracked scripts are upgraded to 100755 by .githooks/pre-commit at commit time.
//
// Contract: reads the PostToolUse JSON payload from stdin. Never blocks (always exits 0).

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function git(cwd, args) {
  return spawnSync('git', args, { cwd, encoding: 'utf8' });
}

function normalizeScript(filePath) {
  const buf = fs.readFileSync(filePath);
  let text = buf.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const normalized = text.replace(/\r\n?/g, '\n');
  if (normalized === buf.toString('utf8')) return false;
  fs.writeFileSync(filePath, normalized, 'utf8');
  return true;
}

function ensureTrackedExecutable(filePath) {
  const cwd = path.dirname(filePath);
  const ls = git(cwd, ['ls-files', '-s', '--', filePath]);
  if (ls.status !== 0 || !ls.stdout.startsWith('100644')) return false;
  return git(cwd, ['update-index', '--chmod=+x', '--', filePath]).status === 0;
}

function main() {
  let payload;
  try {
    payload = JSON.parse(readStdin());
  } catch {
    process.exit(0);
  }

  const filePath = payload && payload.tool_input && payload.tool_input.file_path;
  if (typeof filePath !== 'string' || !filePath.endsWith('.sh') || !fs.existsSync(filePath)) {
    process.exit(0);
  }

  try {
    const converted = normalizeScript(filePath);
    try {
      fs.chmodSync(filePath, 0o755);
    } catch {
      // Windows filesystems ignore chmod; the Git index mode below is what matters.
    }
    const marked = ensureTrackedExecutable(filePath);
    if (converted) console.error(`shell-script-guard: normalized to LF: ${filePath}`);
    if (marked) console.error(`shell-script-guard: marked 100755 in Git index: ${filePath}`);
  } catch {
    // Advisory hook: never fail the tool call because of a normalization problem.
  }
  process.exit(0);
}

main();
