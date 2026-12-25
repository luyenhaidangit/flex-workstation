'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const secretGuard = require(path.join(REPO_ROOT, '.claude', 'hooks', 'secret-guard.js'));
const validateSkills = require(path.join(REPO_ROOT, 'scripts', 'validate-skills.js'));
const validateSpeckit = require(path.join(REPO_ROOT, 'scripts', 'validate-speckit-artifact.js'));

function runHook(relPath, payload) {
  const scriptPath = path.join(REPO_ROOT, relPath);
  return spawnSync(process.execPath, [scriptPath], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: REPO_ROOT },
  });
}

// ---------------------------------------------------------------------------
// 1. secret-guard.js
// ---------------------------------------------------------------------------
test('secret-guard detects real-looking secrets across supported patterns', () => {
  // Construct test fixtures dynamically so this test file itself never trips secret-guard on commit.
  const samples = [
    ['AWS access key', 'AKIA' + '1234567890ABCDEF'],
    ['private key block', '-----BEGIN ' + 'OPENSSH PRIVATE KEY-----'],
    ['GitHub token', 'ghp_' + 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6'],
    ['AI provider API key', 'sk-ant-' + 'api03-1234567890abcdefghij'],
    ['Google API key', 'AIza' + 'SyA1234567890abcdefghijklmnopqrstuv'],
    ['database URI with password', 'postgresql://' + 'appuser:S3cr3tPass@db.internal:5432/flex'],
    ['connection string password', 'Server=db.local;Database=flex;' + 'Password=Sup3rSecret!;'],
  ];

  for (const [expectedName, sample] of samples) {
    const hit = secretGuard.findSecret(sample);
    assert.ok(hit, `Expected detection for ${expectedName}`);
    assert.equal(hit.name, expectedName);
  }
});

test('secret-guard allows safe placeholders and normal prose', () => {
  const safe = [
    'postgresql://user:<PASSWORD>@localhost:5432/flex',
    'api_key = "YOUR_API_KEY_HERE_1234567890"',
    'Server=localhost;Password=changeme;',
    'Bearer EXAMPLE_TOKEN_12345678901234567890',
    'Regular markdown documentation without credentials.',
  ];
  for (const sample of safe) {
    assert.equal(secretGuard.findSecret(sample), null, `False positive on: ${sample}`);
  }
});

test('secret-guard parses git commit targets including -C and -a flags', () => {
  assert.equal(secretGuard.parseGitCommitCommand('git status', REPO_ROOT), null);

  const plain = secretGuard.parseGitCommitCommand('git commit -m "feat: add test"', REPO_ROOT);
  assert.equal(plain.targetDir, REPO_ROOT);
  assert.equal(plain.includesAll, false);

  const subRepo = secretGuard.parseGitCommitCommand('git -C flex-auth-service commit -am "fix: auth"', REPO_ROOT);
  assert.equal(subRepo.targetDir, path.resolve(REPO_ROOT, 'flex-auth-service'));
  assert.equal(subRepo.includesAll, true);
});

test('secret-guard CLI exits 2 on Write with secret and 0 on clean Write', () => {
  const blocked = runHook('.claude/hooks/secret-guard.js', {
    tool_name: 'Write',
    tool_input: {
      file_path: 'tmp.env',
      content: 'DATABASE_URL=postgres://' + 'admin:RealPass99@10.0.0.5:5432/prod',
    },
  });
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /secret-guard: blocking/);

  const clean = runHook('.claude/hooks/secret-guard.js', {
    tool_name: 'Write',
    tool_input: {
      file_path: 'tmp.md',
      content: 'Hello world',
    },
  });
  assert.equal(clean.status, 0);
});

// ---------------------------------------------------------------------------
// 2. prod-ssh-guard.js
// ---------------------------------------------------------------------------
test('prod-ssh-guard classifies non-prod, read-only, restart, chaining, and destructive commands', () => {
  const nonProd = runHook('.claude/hooks/prod-ssh-guard.js', {
    tool_name: 'Bash',
    tool_input: { command: 'git status' },
  });
  assert.equal(nonProd.status, 0);
  assert.equal(nonProd.stdout.trim(), '');

  // Mentioning both words without connecting must not trigger the guard.
  const mention = runHook('.claude/hooks/prod-ssh-guard.js', {
    tool_name: 'Bash',
    tool_input: { command: "grep -rn 'ssh' .agents/skills/flex-prod-troubleshooting" },
  });
  assert.equal(mention.status, 0);
  assert.equal(mention.stdout.trim(), '');

  const cases = [
    ["ssh -o BatchMode=yes flex-prod-api 'docker ps'", 'allow'],
    ["ssh flex-prod-api 'docker restart gateway'", 'ask'],
    ["ssh flex-prod-api 'docker ps && uptime'", 'ask'],
    ["ssh flex-prod-api 'rm -rf /tmp/foo'", 'deny'],
    ["wsl -d Ubuntu -- ssh flex-prod-api 'docker ps'", 'deny'],
    ["MSYS_NO_PATHCONV=1 ssh flex-prod-api 'docker ps'", 'deny'],
    ["ssh -o BatchMode=yes flex-prod-app 'kubectl get pods -A'", 'allow'],
    ["ssh flex-prod-app 'kubectl get endpoints'", 'allow'],
    ["ssh flex-prod-app 'kubectl logs nginx-abc --tail=50'", 'allow'],
    ["ssh flex-prod-app 'kubectl logs nginx-abc'", 'ask'],
    ["ssh flex-prod-app 'kubectl get secret -o yaml'", 'ask'],
    ["ssh flex-prod-app 'kubectl delete pod nginx-abc'", 'ask'],
    ["ssh flex-prod-app 'curl -m 8 -sS -o /dev/null http://127.0.0.1:30080/'", 'allow'],
    ["ssh flex-prod-app 'curl -m 8 http://evil.example.com/'", 'ask'],
  ];

  for (const [command, expectedDecision] of cases) {
    const res = runHook('.claude/hooks/prod-ssh-guard.js', {
      tool_name: 'Bash',
      tool_input: { command },
    });
    assert.equal(res.status, 0, `Hook should exit 0 with JSON decision for: ${command}`);
    const out = JSON.parse(res.stdout);
    assert.equal(out.hookSpecificOutput.permissionDecision, expectedDecision, `Command: ${command}`);
  }
});

// ---------------------------------------------------------------------------
// 3. skill-format-guard.js & validate-skills.js
// ---------------------------------------------------------------------------
test('skill-format-guard blocks mismatched skill name and allows valid SKILL.md', () => {
  const bad = runHook('.claude/hooks/skill-format-guard.js', {
    tool_name: 'Write',
    tool_input: {
      file_path: path.join(REPO_ROOT, '.agents', 'skills', 'flex-demo', 'SKILL.md'),
      content: '---\nname: wrong-name\ndescription: Use when testing.\n---\n# Demo\n',
    },
  });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /does not match the directory name/);

  const good = runHook('.claude/hooks/skill-format-guard.js', {
    tool_name: 'Write',
    tool_input: {
      file_path: path.join(REPO_ROOT, '.agents', 'skills', 'flex-demo', 'SKILL.md'),
      content: '---\nname: flex-demo\ndescription: Demo skill. Use when testing.\n---\n# Demo\n',
    },
  });
  assert.equal(good.status, 0);
});

test('validate-skills enforces line soft limit on flex-* and detects routing table drift', () => {
  const longBody = '---\nname: flex-long\ndescription: Use when testing.\n---\n' + 'line\n'.repeat(405);
  const res = validateSkills.checkSkill('flex-long', longBody, '`flex-long`');
  assert.equal(res.errors.length, 0);
  assert.ok(res.warnings.some((w) => w.includes('400-line')));

  const drift = validateSkills.checkRoutingTableDrift('| Task | `flex-ghost-skill` |\n', ['flex-context-engineering']);
  assert.equal(drift.length, 1);
  assert.match(drift[0], /flex-ghost-skill/);
});

test('validate-skills checks name format, XML in description, dead links and orphan resources', () => {
  const os = require('node:os');
  const bad = validateSkills.checkSkill('Flex_Bad', '---\nname: Flex_Bad\ndescription: Use when <b>x</b>.\n---\n', null);
  assert.ok(bad.errors.some((e) => e.includes('kebab-case')));
  assert.ok(bad.errors.some((e) => e.includes('XML')));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-files-'));
  try {
    fs.mkdirSync(path.join(dir, 'references'));
    fs.writeFileSync(path.join(dir, 'references', 'used.md'), 'x');
    fs.writeFileSync(path.join(dir, 'references', 'orphan.md'), 'x');
    const res = validateSkills.checkSkillFiles('flex-x', 'See `references/used.md` and `references/missing.md`.', dir, dir);
    assert.equal(res.errors.length, 1);
    assert.match(res.errors[0], /references\/missing\.md/);
    assert.equal(res.warnings.length, 1);
    assert.match(res.warnings[0], /references\/orphan\.md/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('routing-block-guard blocks file tools until the routing block was printed', () => {
  const os = require('node:os');
  const user = (text) => ({ type: 'user', message: { role: 'user', content: text } });
  const text = (t) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: t }] } });
  const run = (entries, extra = {}) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'routing-guard-'));
    const file = path.join(dir, 'transcript.jsonl');
    fs.writeFileSync(file, entries.map((e) => JSON.stringify(e)).join('\n'));
    try {
      return runHook('.claude/hooks/routing-block-guard.js', { transcript_path: file, tool_name: 'Read', ...extra });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };

  const blocked = run([user('xem file'), text('Tôi sẽ định tuyến trước')]);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /Kết quả định tuyến/);

  assert.equal(run([user('xem file'), text('Kết quả định tuyến\n- Primary: none')]).status, 0);
  assert.equal(run([user('việc cũ'), text('Kết quả định tuyến'), user('việc mới')]).status, 0);
  assert.equal(run([user('xem file')], { agent_id: 'sub-1' }).status, 0);
});

// ---------------------------------------------------------------------------
// 4. validate-speckit-artifact.js
// ---------------------------------------------------------------------------
test('validate-speckit-artifact parses checkboxes (ignoring code fences) and docBiz status', () => {
  const md = [
    '- [x] Done item',
    '- [ ] Open item',
    '```markdown',
    '- [ ] Ignored inside fence',
    '```',
  ].join('\n');
  const counts = validateSpeckit.countCheckboxes(md);
  assert.deepEqual({ total: counts.total, completed: counts.completed, incomplete: counts.incomplete }, { total: 2, completed: 1, incomplete: 1 });

  const spec = '## 20. Đánh giá tác động tài liệu nghiệp vụ\n- **Trạng thái**: CHƯA ĐÁNH GIÁ\n';
  assert.equal(validateSpeckit.getDocBizStatus(spec), 'CHƯA ĐÁNH GIÁ');
  assert.equal(validateSpeckit.isDocBizPending('CHƯA ĐÁNH GIÁ'), true);
  assert.equal(validateSpeckit.isDocBizPending('KHÔNG CẦN CẬP NHẬT'), false);
});

// ---------------------------------------------------------------------------
// 5. Repository JSON & hook wiring integrity
// ---------------------------------------------------------------------------
test('shared JSON configs are valid and all referenced Claude hooks exist on disk', () => {
  for (const rel of ['workstation.json', '.claude/settings.json', '.mcp.json']) {
    const raw = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.doesNotThrow(() => JSON.parse(raw), `${rel} must be valid JSON`);
  }

  const settings = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, '.claude', 'settings.json'), 'utf8'));
  const commands = [];
  for (const groups of Object.values(settings.hooks || {})) {
    for (const group of groups) {
      for (const hook of group.hooks || []) {
        if (hook.command) commands.push(hook.command);
      }
    }
  }

  const referencedHookFiles = commands
    .map((cmd) => cmd.match(/\$\{CLAUDE_PROJECT_DIR\}\/([^\s"']+)/))
    .filter(Boolean)
    .map((m) => m[1]);

  assert.ok(referencedHookFiles.includes('.claude/hooks/prod-ssh-guard.js'), 'prod-ssh-guard.js must be wired in settings.json');
  assert.ok(referencedHookFiles.includes('.claude/hooks/secret-guard.js'), 'secret-guard.js must be wired in settings.json');
  assert.ok(referencedHookFiles.includes('.claude/hooks/skill-format-guard.js'), 'skill-format-guard.js must be wired in settings.json');
  assert.ok(referencedHookFiles.includes('.claude/hooks/shell-script-guard.js'), 'shell-script-guard.js must be wired in settings.json');

  for (const rel of referencedHookFiles) {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, rel)), `Referenced hook missing: ${rel}`);
  }
});

// ---------------------------------------------------------------------------
// 6. Shell scripts & Git hooks executable mode (100755) + LF enforcement
// ---------------------------------------------------------------------------
test('tracked shell scripts and git hooks in workstation are executable (100755) and LF-only', () => {
  const lsRes = spawnSync('git', ['ls-files', '-s', '*.sh', '.githooks/*'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.equal(lsRes.status, 0, lsRes.stderr);
  const lines = lsRes.stdout.split(/\r?\n/).filter(Boolean);
  assert.ok(lines.length > 0, 'Expected at least one tracked shell script or git hook');

  for (const line of lines) {
    const match = line.match(/^(\d+)\s+[0-9a-f]+\s+\d+\t(.+)$/);
    assert.ok(match, `Unexpected git ls-files output: ${line}`);
    const [, mode, relFile] = match;
    assert.equal(mode, '100755', `${relFile} must be committed with mode 100755 so Linux can run it directly`);
    const raw = fs.readFileSync(path.join(REPO_ROOT, relFile));
    assert.equal(raw.includes(0x0d), false, `${relFile} must use LF line endings (no CR bytes)`);
  }
});

test('shell-script-guard normalizes BOM/CRLF in .sh files and ignores other files', () => {
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-guard-'));
  try {
    const script = path.join(dir, 'run.sh');
    fs.writeFileSync(script, Buffer.from('\ufeff#!/bin/sh\r\necho hi\r\n', 'utf8'));
    const res = runHook('.claude/hooks/shell-script-guard.js', {
      tool_name: 'Write',
      tool_input: { file_path: script },
    });
    assert.equal(res.status, 0, res.stderr);
    const out = fs.readFileSync(script);
    assert.equal(out.includes(0x0d), false, 'CR must be removed');
    assert.equal(out.toString('utf8'), '#!/bin/sh\necho hi\n');

    const doc = path.join(dir, 'notes.md');
    fs.writeFileSync(doc, Buffer.from('a\r\nb\r\n'));
    assert.equal(runHook('.claude/hooks/shell-script-guard.js', { tool_name: 'Write', tool_input: { file_path: doc } }).status, 0);
    assert.equal(fs.readFileSync(doc).includes(0x0d), true, 'non-.sh files must stay untouched');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('pre-commit hook auto-marks new .sh files 100755 on core.fileMode=false and blocks CRLF', () => {
  const os = require('node:os');
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-commit-sh-'));
  const hooksDir = path.join(REPO_ROOT, '.githooks');

  try {
    assert.equal(spawnSync('git', ['init'], { cwd: tmpRepo }).status, 0);
    assert.equal(spawnSync('git', ['config', 'user.email', 'test@flex.local'], { cwd: tmpRepo }).status, 0);
    assert.equal(spawnSync('git', ['config', 'user.name', 'Flex Test'], { cwd: tmpRepo }).status, 0);
    assert.equal(spawnSync('git', ['config', 'core.fileMode', 'false'], { cwd: tmpRepo }).status, 0);
    assert.equal(spawnSync('git', ['config', 'core.autocrlf', 'false'], { cwd: tmpRepo }).status, 0);
    assert.equal(spawnSync('git', ['config', 'core.hooksPath', hooksDir], { cwd: tmpRepo }).status, 0);

    // 1. Plain `git add` (simulating VS Code GUI stage on Windows) starts at 100644 -> commit upgrades to 100755
    fs.writeFileSync(path.join(tmpRepo, 'deploy.sh'), '#!/usr/bin/env bash\necho ok\n', 'utf8');
    assert.equal(spawnSync('git', ['add', 'deploy.sh'], { cwd: tmpRepo }).status, 0);

    const before = spawnSync('git', ['ls-files', '-s', 'deploy.sh'], { cwd: tmpRepo, encoding: 'utf8' });
    assert.match(before.stdout, /^100644\s+/);

    const commitOk = spawnSync('git', ['commit', '-m', 'add deploy.sh'], { cwd: tmpRepo, encoding: 'utf8' });
    assert.equal(commitOk.status, 0, commitOk.stderr);
    assert.match(commitOk.stderr, /Auto-marked executable \(100755\): deploy\.sh/);

    const committedTree = spawnSync('git', ['ls-tree', 'HEAD', 'deploy.sh'], { cwd: tmpRepo, encoding: 'utf8' });
    assert.match(committedTree.stdout, /^100755\s+blob\s+/);

    // 2. Staged CRLF shell script must block `git commit`
    fs.writeFileSync(path.join(tmpRepo, 'bad.sh'), Buffer.from('#!/bin/sh\r\necho crlf\r\n'));
    assert.equal(spawnSync('git', ['add', 'bad.sh'], { cwd: tmpRepo }).status, 0);

    const commitBlocked = spawnSync('git', ['commit', '-m', 'add crlf script'], { cwd: tmpRepo, encoding: 'utf8' });
    assert.notEqual(commitBlocked.status, 0);
    assert.match(commitBlocked.stderr, /CRLF line endings detected.*bad\.sh/);
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 7. speckit-cli.js gates, placeholder detection & feature pointer
// ---------------------------------------------------------------------------
function speckitSandbox(t) {
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'speckit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const rel of ['scripts/speckit-cli.js', 'scripts/validate-speckit-artifact.js', 'scripts/speckit-converge-state.js', '.specify/templates']) {
    fs.cpSync(path.join(REPO_ROOT, rel), path.join(dir, rel), { recursive: true });
  }
  const file = (...parts) => path.join(dir, ...parts);
  const cli = (...args) => spawnSync(process.execPath, [file('scripts', 'speckit-cli.js'), ...args], { cwd: dir, encoding: 'utf8' });
  const read = (rel) => fs.readFileSync(file(rel), 'utf8');
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
    fs.writeFileSync(file(rel), text);
  };
  return { dir, file, cli, read, write };
}

const specDoc = (docBiz = 'KHÔNG CẦN CẬP NHẬT', business = 'Luồng cũ') => [
  '# Đặc tả', '**Chế độ Spec**: Compact', '**Trạng thái**: Hoàn thành', '**Ngày reconcile cuối**: 2026-01-01 — không đổi',
  '## 7. Yêu cầu chức năng', business,
  '## 20. Đánh giá tác động tài liệu nghiệp vụ', `- **Trạng thái**: ${docBiz}`, '',
].join('\n');
const tasksDoc = '# Tasks\n\n## Phase 1\n\n- [x] T001 Sửa `a.js`\n';

function seedFeature(sb, name, { docBiz, tasks = true } = {}) {
  sb.write(`specs/${name}/spec.md`, specDoc(docBiz));
  sb.write(`specs/${name}/plan.md`, '# Plan\n');
  if (tasks) sb.write(`specs/${name}/tasks.md`, tasksDoc);
}

test('speckit-cli blocks tasks and implement while the documentation gate is stale', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a', { docBiz: 'CẦN ĐÁNH GIÁ LẠI' });
  for (const args of [['setup-tasks'], ['check-prereqs', '--stage', 'implement', '--require-tasks']]) {
    const res = sb.cli(...args, '--feature', '000001-a', '--json');
    assert.notEqual(res.status, 0, `${args.join(' ')} must fail`);
    assert.match(res.stderr, /CẦN ĐÁNH GIÁ LẠI/);
  }
});

test('speckit-cli only warns for legacy specs without the documentation gate section', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/spec.md', '# Đặc tả cũ\n');
  const res = sb.cli('setup-tasks', '--feature', '000001-a', '--json');
  assert.equal(res.status, 0, res.stderr);
  assert.match(JSON.parse(res.stdout).WARNINGS.join(), /§20/);
});

test('speckit-cli warns when business sections of spec.md changed after planning', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  fs.rmSync(sb.file('specs/000001-a/plan.md'));
  sb.write('specs/000001-a/plan.md', '# Plan đã điền\n');
  assert.equal(sb.cli('validate', '--feature', '000001-a', '--stage', 'plan', '--stamp').status, 0);
  const warnings =() => JSON.parse(sb.cli('setup-tasks', '--feature', '000001-a', '--json').stdout).WARNINGS.join();
  assert.doesNotMatch(warnings(), /sau khi lập plan/);
  sb.write('specs/000001-a/spec.md', specDoc(undefined, 'Luồng mới'));
  assert.match(warnings(), /sau khi lập plan/);
});

test('validate rejects unfilled template placeholders in spec.md and plan.md', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/checklists/requirements.md', '- [x] CHK001 `[Status: Pass]` ok\n');
  sb.write('specs/000001-a/spec.md', `${specDoc()}- **MT-001**: [Kết quả cụ thể thứ 2 — nếu có]\n`);
  sb.write('specs/000001-a/plan.md', '| DEC-001 | [Vấn đề kỹ thuật 1] |\n');
  assert.match(sb.cli('validate', '--feature', '000001-a', '--stage', 'specify').stderr, /Kết quả cụ thể thứ 2/);
  assert.match(sb.cli('validate', '--feature', '000001-a', '--stage', 'plan').stderr, /Vấn đề kỹ thuật 1/);
});

test('validate refuses to close a feature with an incomplete checklist and rejects unknown stages', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/checklists/requirements.md', '- [ ] CHK001 `[Status: Chưa kiểm]` x\n');
  const closed = sb.cli('validate', '--feature', '000001-a', '--stage', 'converge', '--verify-closed');
  assert.equal(closed.status, 1);
  assert.match(closed.stderr, /requirements\.md/);
  assert.equal(sb.cli('validate', '--feature', '000001-a', '--stage', 'foo').status, 1);
});

test('speckit-cli pins an explicit feature locally and never rewrites the shared pointer', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  seedFeature(sb, '000002-b');
  const local = () => JSON.parse(sb.read('.specify/feature.local.json')).feature_directory;

  assert.equal(sb.cli('setup-plan', '--feature', '000001-a').status, 0);
  assert.equal(local(), 'specs/000001-a');
  assert.equal(JSON.parse(sb.cli('setup-tasks', '--json').stdout).ACTIVE_FEATURE_DIRECTORY, 'specs/000001-a');

  assert.equal(sb.cli('setup-specify', '--feature', '999').status, 1);
  assert.equal(local(), 'specs/000001-a', 'a feature without spec.md must not be pinned');

  assert.equal(sb.cli('setup-specify', '--short-name', 'c', '--mode', 'Compact').status, 0);
  assert.equal(local(), 'specs/000003-c');
  assert.equal(sb.cli('setup-specify', '--feature', '000002-b').status, 0);
  assert.equal(local(), 'specs/000002-b');
  assert.equal(fs.existsSync(sb.file('.specify/feature.json')), false);
});

const gateSpec = (docBiz, extra = '') => `${specDoc(docBiz)}- **FR-001**: Một\n- **FR-002**: Hai\n${extra}`;

test('validate flags requirement IDs without tasks: warning at tasks, error at closeout', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/spec.md', gateSpec());
  sb.write('specs/000001-a/tasks.md', `${tasksDoc}\n| FR-001 | T001 |\n`);
  const open = sb.cli('validate', '--feature', '000001-a', '--stage', 'tasks');
  assert.equal(open.status, 0, open.stderr);
  assert.match(open.stderr, /WARN:.*FR-002/);
  const closed = sb.cli('validate', '--feature', '000001-a', '--stage', 'converge', '--pre-close');
  assert.equal(closed.status, 1);
  assert.match(closed.stderr, /ERROR:.*FR-002/);
});

test('validate --pre-close ignores header status but blocks a pending business doc update', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/spec.md', specDoc().replace('Hoàn thành', 'Đang triển khai'));
  assert.equal(sb.cli('validate', '--feature', '000001-a', '--stage', 'converge', '--pre-close').status, 0);
  sb.write('specs/000001-a/spec.md', specDoc('CẦN CẬP NHẬT'));
  assert.equal(sb.cli('setup-tasks', '--feature', '000001-a').status, 0, 'pending doc update must not block planning');
  assert.match(sb.cli('validate', '--feature', '000001-a', '--stage', 'converge', '--pre-close').stderr, /speckit-docbiz/);
});

test('validate reports waived and [OPS] tasks separately', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/tasks.md', '## Phase 1\n\n- [x] T001 a [Miễn: không có server, Đăng, 2026-01-01]\n- [ ] T002 [OPS] b\n- [x] T003 c\n');
  const res = JSON.parse(sb.cli('validate', '--feature', '000001-a', '--stage', 'tasks', '--json').stdout);
  assert.deepEqual(res.info.waivedTasks, ['T001']);
  assert.deepEqual(res.info.openOpsTasks, ['T002']);
  assert.equal(res.info.openCodeTasks, 0);
  assert.match(res.warnings.join(), /T001/);
});

test('business hash is stamped only by validate --stamp, and converge prereqs report drift', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  fs.rmSync(sb.file('specs/000001-a/plan.md'));
  sb.cli('setup-plan', '--feature', '000001-a');
  assert.doesNotMatch(sb.read('specs/000001-a/plan.md'), /spec-business-hash/);
  sb.write('specs/000001-a/plan.md', '# Plan đã điền\n');
  assert.equal(sb.cli('validate', '--feature', '000001-a', '--stage', 'plan', '--stamp').status, 0);
  sb.write('specs/000001-a/spec.md', specDoc(undefined, 'Luồng mới'));
  sb.cli('setup-plan', '--feature', '000001-a');
  const res = sb.cli('check-prereqs', '--feature', '000001-a', '--stage', 'converge', '--json');
  assert.match(JSON.parse(res.stdout).WARNINGS.join(), /sau khi lập plan/);
});

test('speckit-cli rejects a feature pointer to a missing directory', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/spec.md', specDoc().replace('Hoàn thành', 'Đang triển khai'));
  sb.write('.specify/feature.local.json', '{"feature_directory":"specs/000009-gone"}');
  const res = sb.cli('check-prereqs', '--paths-only', '--json');
  assert.equal(res.status, 1);
  assert.match(res.stderr, /000009-gone/);
  assert.match(res.stderr, /000001-a/);
});

test('status lists active features and hides closed ones unless --all', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  seedFeature(sb, '000002-b');
  sb.write('specs/000002-b/spec.md', specDoc().replace('Hoàn thành', 'Đang triển khai'));
  const names = (...a) => JSON.parse(sb.cli('status', '--json', ...a).stdout).FEATURES.map((f) => f.feature);
  assert.deepEqual(names(), ['000002-b']);
  assert.deepEqual(names('--all'), ['000001-a', '000002-b']);
});

test('setup-plan picks the compact template for Compact specs', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  fs.rmSync(sb.file('specs/000001-a/plan.md'));
  sb.cli('setup-plan', '--feature', '000001-a');
  assert.equal(sb.read('specs/000001-a/plan.md'), sb.read('.specify/templates/plan-template-compact.md'));
});

test('setup-specify and setup-tasks pick the compact templates for Compact specs', (t) => {
  const sb = speckitSandbox(t);
  sb.cli('setup-specify', '--short-name', 'a', '--mode', 'Compact');
  const template = sb.read('.specify/templates/spec-template-compact.md');
  assert.equal(sb.read('specs/000001-a/spec.md').split('\n').length, template.split('\n').length);
  sb.write('specs/000001-a/spec.md', specDoc());
  sb.write('specs/000001-a/plan.md', '# Plan\n');
  const res = sb.cli('setup-tasks', '--feature', '000001-a', '--json');
  assert.match(JSON.parse(res.stdout).TASKS_TEMPLATE, /tasks-template-compact\.md$/);
});

test('implement may start without tasks.md only for Compact specs', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a', { tasks: false });
  const args = ['check-prereqs', '--feature', '000001-a', '--stage', 'implement', '--require-tasks', '--json'];
  assert.equal(JSON.parse(sb.cli(...args).stdout).TASKS_MISSING, true);
  sb.write('specs/000001-a/spec.md', specDoc().replace('Compact', 'Full'));
  assert.notEqual(sb.cli(...args).status, 0);
});

test('converge-state ignores task ticks and docs but detects code changes', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('a.js', '1');
  assert.equal(spawnSync('git', ['init'], { cwd: sb.dir }).status, 0);
  const state = (...extra) => JSON.parse(sb.cli('converge-state', '--feature', '000001-a', '--json', ...extra).stdout);
  assert.equal(state().UNCHANGED, false);
  state('--save');
  sb.write('specs/000001-a/tasks.md', tasksDoc.replace('[x]', '[ ]'));
  sb.write('specs/000001-a/spec.md', specDoc('CÓ CẬP NHẬT'));
  sb.write('docs/business/a.md', 'doc');
  assert.equal(state().UNCHANGED, true);
  sb.write('a.js', '2');
  assert.equal(state().UNCHANGED, false);
});
