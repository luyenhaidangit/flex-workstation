'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const validateSpeckit = require(path.join(REPO_ROOT, 'scripts', 'validate-speckit-artifact.js'));

// ---------------------------------------------------------------------------
// 1. validate-speckit-artifact.js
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
// 2. speckit-cli.js gates, placeholder detection & feature pointer
// ---------------------------------------------------------------------------
// Runs the sandbox CLI inside this process: starting node for every call dominated the suite.
function runInProcess(cliFile, args) {
  const captured = { stdout: '', stderr: '' };
  const original = { stdout: process.stdout.write, stderr: process.stderr.write };
  for (const name of ['stdout', 'stderr']) {
    process[name].write = (chunk) => {
      captured[name] += chunk;
      return true;
    };
  }
  try {
    const status = require(cliFile).main(args);
    return { status, ...captured };
  } finally {
    process.stdout.write = original.stdout;
    process.stderr.write = original.stderr;
  }
}

function speckitSandbox(t) {
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'speckit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const rel of ['scripts/speckit-cli.js', 'scripts/validate-speckit-artifact.js', 'scripts/speckit-converge-state.js', 'scripts/speckit-status.js', 'scripts/speckit-task-list.js', '.specify/templates']) {
    fs.cpSync(path.join(REPO_ROOT, rel), path.join(dir, rel), { recursive: true });
  }
  const file = (...parts) => path.join(dir, ...parts);
  const cli = (...args) => runInProcess(file('scripts', 'speckit-cli.js'), args);
  const read = (rel) => fs.readFileSync(file(rel), 'utf8');
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
    fs.writeFileSync(file(rel), text);
  };
  return { dir, file, cli, read, write };
}

const specDoc = (docBiz = 'KHÔNG CẦN CẬP NHẬT', business = 'Luồng cũ') => [
  '# Đặc tả', '**Chế độ Spec**: Compact', '**Trạng thái**: Hoàn thành', '**Ngày reconcile cuối**: 2026-01-01 — không đổi; kiểm thử: pass',
  '## 7. Yêu cầu chức năng', business,
  ...Array.from({ length: 19 }, (_, i) => i + 1).filter((n) => n !== 7).map((n) => `## ${n}. Mục ${n}`),
  '## 20. Đánh giá tác động tài liệu nghiệp vụ', `- **Trạng thái**: ${docBiz}`, '',
].join('\n');
const checklistDoc = '- [x] CHK001 `[Status: Pass]` ok\n';
const validationDoc = '\n## Validation Commands\n\n- `node --test`\n';
const tasksDoc = `# Tasks\n\n## Phase 1\n\n- [x] T001 Sửa \`a.js\`\n${validationDoc}`;

const openSpec = (docBiz) => specDoc(docBiz).replace('Hoàn thành', 'Đang triển khai');

function seedFeature(sb, name, { docBiz, tasks = true } = {}) {
  sb.write(`specs/${name}/spec.md`, specDoc(docBiz));
  sb.write(`specs/${name}/plan.md`, '# Plan\n');
  sb.write(`specs/${name}/checklists/requirements.md`, checklistDoc);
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

  sb.write('specs/000001-a/spec.md', openSpec());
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
  sb.write('specs/000001-a/tasks.md', '## Phase 1\n\n- [x] T001 a [Miễn: không có server, Đăng, 2026-01-01]\n- [ ] T002 [OPS] b\n- [x] T003 c\n' + validationDoc);
  const res = JSON.parse(sb.cli('validate', '--feature', '000001-a', '--stage', 'tasks', '--json').stdout);
  assert.equal(res.ok, true, res.errors.join());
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
  sb.write('specs/000001-a/tasks.md', tasksDoc.replace('`a.js`', '`a.js` — [Bằng chứng: build #12 pass, 2026-01-01]'));
  sb.cli('validate', '--feature', '000001-a', '--stage', 'tasks', '--stamp');
  assert.equal(state().UNCHANGED, true);
  sb.write('a.js', '2');
  assert.equal(state().UNCHANGED, false);
});

test('uncovered SC IDs only warn at closeout', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/spec.md', `${specDoc()}- **SC-001**: KPI\n`);
  const res = sb.cli('validate', '--feature', '000001-a', '--stage', 'converge', '--pre-close');
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stderr, /WARN:.*SC-001/);
});

test('setup-plan stops while the spec has open questions or a failing requirements checklist', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  const plan = () => sb.cli('setup-plan', '--feature', '000001-a');
  sb.write('specs/000001-a/checklists/requirements.md', '- [ ] CHK001 `[Blocker]` `[Status: Fail]` x\n');
  assert.match(plan().stderr, /requirements\.md còn 1 mục chưa đạt/);
  sb.write('specs/000001-a/checklists/requirements.md', '- [x] CHK001 `[Status: Fail (ngoại lệ đã phê duyệt)]` x\n');
  sb.write('specs/000001-a/spec.md', `${specDoc()}- [CẦN LÀM RÕ: ai được xem?]\n`);
  assert.match(plan().stderr, /ai được xem/);
  sb.write('specs/000001-a/spec.md', `${specDoc()}- [ĐÃ LÀM RÕ → Clarifications / Session 2026-01-01]\n`);
  assert.equal(plan().status, 0);
});

test('speckit-cli as a real process returns its exit code and streams', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a', { docBiz: 'CẦN ĐÁNH GIÁ LẠI' });
  const run = (...args) => spawnSync(process.execPath, [sb.file('scripts', 'speckit-cli.js'), ...args], { encoding: 'utf8' });
  assert.equal(run('setup-plan', '--feature', '000001-a').status, 2);
  assert.equal(run('validate', '--feature', '000001-a', '--stage', 'plan').status, 1);
  const ok = run('status', '--all', '--json');
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).FEATURES.length, 1);
});

const workstationDoc = (...names) => JSON.stringify({ repositories: { items: names.map((name) => ({ name })) } });
const reposDoc = (...names) => `| Repo | Nhóm |\n| --- | --- |\n${names.map((name) => `| \`${name}\` | Edit |`).join('\n')}\n`;

test('converge-state re-assesses when plan names a child repo but repos.md is missing', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('workstation.json', workstationDoc('flex-x'));
  sb.write('.gitignore', 'flex-x/\nconverge-state.json\n');
  sb.write('specs/000001-a/plan.md', 'Sửa `flex-x/a.js` và `scripts/tool.js`\n');
  sb.write('flex-x/a.js', '1');
  sb.write('scripts/tool.js', '1');
  sb.write('other.js', '1');
  for (const cwd of [sb.dir, sb.file('flex-x')]) assert.equal(spawnSync('git', ['init'], { cwd }).status, 0);
  const state = (...extra) => JSON.parse(sb.cli('converge-state', '--feature', '000001-a', '--json', ...extra).stdout);
  assert.deepEqual(state('--save'), { UNCHANGED: false, SAVED: false });

  sb.write('specs/000001-a/repos.md', reposDoc('flex-x'));
  assert.equal(state('--save').SAVED, true);
  sb.write('other.js', '2');
  assert.equal(state().UNCHANGED, true, 'a workstation file the plan does not name must not matter');
  sb.write('scripts/tool.js', '2');
  assert.equal(state().UNCHANGED, false, 'a workstation file the plan names must matter');
  sb.write('scripts/tool.js', '1');
  assert.equal(state().UNCHANGED, true);
  sb.write('flex-x/a.js', '2');
  assert.equal(state().UNCHANGED, false);
});

test('verify-closed requires recorded test evidence', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  const close = () => sb.cli('validate', '--feature', '000001-a', '--stage', 'converge', '--verify-closed');
  assert.equal(close().status, 0);
  sb.write('specs/000001-a/spec.md', specDoc().replace('; kiểm thử: pass', ''));
  assert.match(close().stderr, /kiểm thử: pass/);
});

test('validate rejects waivers without reason, approver and date', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  const check = (waiver) => {
    sb.write('specs/000001-a/tasks.md', `## Phase 1\n\n- [x] T001 a ${waiver}\n${validationDoc}`);
    return sb.cli('validate', '--feature', '000001-a', '--stage', 'tasks').status;
  };
  for (const bad of ['[Miễn: ]', '[Miễn]', '[Miễn: không có server]', '[Miễn: lý do, Đăng]', '[Miễn: <lý do>, <người duyệt>, <YYYY-MM-DD>]']) {
    assert.equal(check(bad), 1, bad);
  }
  assert.equal(check('[Miễn: chưa có server, chưa có token, Đăng, 2026-01-01]'), 0);
});

test('setup-plan enforces the specify rules on a first plan and only warns on a re-plan', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/spec.md', specDoc().replace('## 13. Mục 13\n', ''));
  const replan = sb.cli('setup-plan', '--feature', '000001-a', '--json');
  assert.equal(replan.status, 0, replan.stderr);
  assert.match(JSON.parse(replan.stdout).WARNINGS.join(), /§13/);
  fs.rmSync(sb.file('specs/000001-a/plan.md'));
  assert.match(sb.cli('setup-plan', '--feature', '000001-a').stderr, /§13/);

  sb.write('specs/000001-a/spec.md', `${specDoc()}- [CẦN LÀM RÕ]\n`);
  assert.match(sb.cli('setup-plan', '--feature', '000001-a').stderr, /1 câu hỏi/);
  sb.write('specs/000001-a/spec.md', `${specDoc()}- Không còn \`[CẦN LÀM RÕ]\`\n`);
  assert.equal(sb.cli('setup-plan', '--feature', '000001-a').status, 0);
});

test('setup-specify adds a missing requirements checklist to an older spec', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  fs.rmSync(sb.file('specs/000001-a/checklists'), { recursive: true });
  assert.equal(sb.cli('setup-specify', '--feature', '000001-a').status, 0);
  assert.match(sb.read('specs/000001-a/checklists/requirements.md'), /Chưa kiểm/);
  sb.write('specs/000001-a/checklists/requirements.md', checklistDoc);
  sb.cli('setup-specify', '--feature', '000001-a');
  assert.equal(sb.read('specs/000001-a/checklists/requirements.md'), checklistDoc, 'existing review history must be kept');
});

test('code tasks that wait for an [OPS] task are reported by validate and status', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('specs/000001-a/spec.md', openSpec());
  sb.write('specs/000001-a/tasks.md', [
    '## Phase 1', '',
    '- [x] T001 [OPS] xong', '- [ ] T002 [OPS] build image (phụ thuộc T001)', '- [ ] T003 đổi tag (phụ thuộc T002)',
    '- [ ] T004 sửa README (phụ thuộc T001 và T003)', '- [x] T005 [OPS] deploy', '',
  ].join('\n'));
  const res = JSON.parse(sb.cli('validate', '--feature', '000001-a', '--stage', 'tasks', '--json').stdout);
  assert.deepEqual(res.info.blockedByOps, ['T003', 'T004']);

  const next = () => JSON.parse(sb.cli('status', '--json').stdout).FEATURES[0].next;
  assert.equal(next(), 'chạy [OPS]');
  const [queue] = JSON.parse(sb.cli('status', '--ops', '--json').stdout).OPS_QUEUE;
  assert.deepEqual(queue.tasks.map(({ id, waitsFor, unblocks }) => ({ id, waitsFor, unblocks })), [{ id: 'T002', waitsFor: [], unblocks: ['T003'] }]);

  sb.write('specs/000001-a/tasks.md', '- [ ] T001 code\n- [ ] T002 [OPS] deploy (phụ thuộc T001)\n');
  assert.equal(next(), '/speckit-implement');
  sb.write('specs/000001-a/tasks.md', '- [x] T001 code\n- [ ] T002 [OPS] deploy (phụ thuộc T001)\n');
  assert.equal(next(), '/speckit-converge', 'review the code before running [OPS] tasks');
  sb.write('specs/000001-a/converge-state.json', '{"fingerprint":"cũ"}');
  assert.equal(next(), '/speckit-converge', 'a stale converge result does not count');
  assert.equal(spawnSync('git', ['init'], { cwd: sb.dir }).status, 0);
  sb.cli('converge-state', '--feature', '000001-a', '--save');
  assert.equal(next(), 'chạy [OPS]');
  sb.write('specs/000001-a/spec.md', openSpec('CẦN CẬP NHẬT'));
  assert.equal(next(), '/speckit-docbiz', 'documents are written before the closing converge');
});

test('validate rejects missing or unfilled validation commands', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  const check = (section) => {
    sb.write('specs/000001-a/tasks.md', `## Phase 1\n\n- [x] T001 a\n${section}`);
    return sb.cli('validate', '--feature', '000001-a', '--stage', 'tasks');
  };
  assert.match(check('').stderr, /Validation Commands/);
  assert.match(check('\n## Validation Commands\n\n---\n').stderr, /Validation Commands/);
  assert.match(check('\n## Validation Commands\n\n- **Tests**: `[command thật]`\n').stderr, /unfilled/);
  assert.match(check('\n## Validation Commands\n\n- `[command thật hoặc Không áp dụng]`\n').stderr, /unfilled/);
  assert.equal(check('\n## Validation Commands\n\nKhông áp dụng — chỉ sửa tài liệu\n').status, 0);
  assert.equal(check(validationDoc).status, 0);
  sb.write('specs/000001-a/plan.md', '- **Tự động**: `[command thật]`\n');
  assert.match(sb.cli('validate', '--feature', '000001-a', '--stage', 'plan').stderr, /plan\.md.*unfilled/);
});

test('tasks.md reports a plan that changed after it was stamped', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  const validate = (...extra) => sb.cli('validate', '--feature', '000001-a', '--stage', 'tasks', ...extra).stderr;
  assert.doesNotMatch(validate(), /sau khi sinh tasks/, 'tasks.md without a stamp stays silent');
  validate('--stamp');
  sb.cli('validate', '--feature', '000001-a', '--stage', 'plan', '--stamp');
  assert.doesNotMatch(validate(), /sau khi sinh tasks/, 'stamping the plan is not a design change');
  sb.write('specs/000001-a/plan.md', '# Plan\n\nThiết kế mới\n');
  assert.match(validate(), /sau khi sinh tasks/);
  const implement = sb.cli('check-prereqs', '--feature', '000001-a', '--stage', 'implement', '--json');
  assert.match(JSON.parse(implement.stdout).WARNINGS.join(), /sau khi sinh tasks/);
  assert.doesNotMatch(validate('--stamp'), /sau khi sinh tasks/);
  assert.equal(sb.read('specs/000001-a/tasks.md').match(/plan-hash/g).length, 1);
});

test('setup-tasks reports progress already recorded in tasks.md', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a', { tasks: false });
  const existing = () => JSON.parse(sb.cli('setup-tasks', '--feature', '000001-a', '--json').stdout).EXISTING_TASKS;
  assert.equal(existing(), null);
  sb.write('specs/000001-a/tasks.md', '- [x] T001 a\n- [ ] T007 b\n');
  assert.deepEqual(existing(), { total: 2, done: 1, nextId: 'T008' });
});

test('the shared pointer is refused when several features are open', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  seedFeature(sb, '000002-b');
  sb.write('.specify/feature.json', '{"feature_directory":"specs/000001-a"}');
  sb.write('specs/000001-a/spec.md', openSpec());
  assert.equal(sb.cli('setup-tasks').status, 0, 'a single open feature is unambiguous');
  sb.write('specs/000002-b/spec.md', openSpec());
  for (const args of [['setup-plan'], ['setup-tasks'], ['check-prereqs', '--paths-only']]) {
    const res = sb.cli(...args);
    assert.equal(res.status, 1, args.join(' '));
    assert.match(res.stderr, /000001-a, 000002-b/);
  }
  assert.equal(sb.cli('setup-tasks', '--feature', '000002-b').status, 0);
  assert.equal(JSON.parse(sb.cli('setup-tasks', '--json').stdout).ACTIVE_FEATURE_DIRECTORY, 'specs/000002-b', 'the pinned local pointer still works');
});

test('commands refuse a stored pointer to a closed feature unless it is named', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('.specify/feature.local.json', '{"feature_directory":"specs/000001-a"}');
  for (const args of [['setup-plan'], ['setup-tasks'], ['check-prereqs', '--paths-only']]) {
    assert.match(sb.cli(...args).stderr, /already "Hoàn thành"/, args.join(' '));
  }
  const named = sb.cli('check-prereqs', '--paths-only', '--feature', '000001-a', '--json');
  assert.equal(JSON.parse(named.stdout).RESOLUTION_SOURCE, 'arg');
});

test('validate warns when a Compact spec edits more than two repos', (t) => {
  const sb = speckitSandbox(t);
  seedFeature(sb, '000001-a');
  sb.write('workstation.json', workstationDoc('flex-x', 'flex-y', 'flex-z'));
  const warn = () => sb.cli('validate', '--feature', '000001-a', '--stage', 'plan').stderr;
  sb.write('specs/000001-a/repos.md', reposDoc('flex-x', 'flex-y'));
  assert.doesNotMatch(warn(), /marks/);
  sb.write('specs/000001-a/repos.md', reposDoc('flex-x', 'flex-y', 'flex-z'));
  assert.match(warn(), /marks 3 repos as Edit/);
});
