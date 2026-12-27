// speckit-status.js
// Read-only overview of features: progress, next command and the queue of [OPS] tasks.

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { parseTasks, analyzeTaskDependencies } = require('./speckit-task-list');
const { convergeState, listChangedFiles } = require('./speckit-converge-state');
const { getDocBizStatus, isDocBizPending, findOpenQuestions, getSpecBlockers, validateStage } = require('./validate-speckit-artifact');

const SUMMARY_LENGTH = 160;
const STALE_AFTER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
const statusOf = (specText) => (specText.match(/\*\*Trạng thái\*\*:\s*([^\r\n]+)/) || [])[1]?.trim() || 'Chưa ghi';
const isClosedStatus = (status) => /^(Hoàn thành|Lưu trữ|Đã thay thế)/.test(status);

function listFeatures(specsDir) {
  if (!fs.existsSync(specsDir)) return [];
  return fs
    .readdirSync(specsDir)
    .filter((name) => fs.existsSync(path.join(specsDir, name, 'spec.md')))
    .sort()
    .map((feature) => {
      const status = statusOf(read(path.join(specsDir, feature, 'spec.md')));
      const tasks = parseTasks(read(path.join(specsDir, feature, 'tasks.md')));
      return {
        feature,
        status,
        done: tasks.filter((t) => t.done).length,
        total: tasks.length,
        openOps: tasks.filter((t) => !t.done && t.ops).length,
        blockedByOps: analyzeTaskDependencies(tasks).blockedByOps.length,
        closed: isClosedStatus(status),
      };
    });
}

function isoDate(date) {
  return [String(date.getFullYear()), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

// Feature directory -> date of its last change: the last commit, or the newest edited
// file when something is uncommitted. A shallow clone dates every file to its first
// visible commit, so only uncommitted changes count there.
function getLastChanges(repoRoot) {
  const dates = new Map();
  const git = (...args) =>
    execFileSync('git', ['-c', 'core.quotepath=off', ...args], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  const featureOf = (file) => (file.match(/^specs\/([^/]+)\//) || [])[1];
  try {
    if (git('rev-parse', '--is-shallow-repository').trim() !== 'true') {
      let day = null;
      for (const line of git('log', '--format=@%cs', '--name-only', '--', 'specs').split('\n')) {
        if (line.startsWith('@')) day = line.slice(1);
        else if (featureOf(line) && !dates.has(featureOf(line))) dates.set(featureOf(line), day);
      }
    }
    for (const file of listChangedFiles(repoRoot, 'specs')) {
      const stat = featureOf(file) && fs.lstatSync(path.join(repoRoot, file), { throwIfNoEntry: false });
      if (!stat) continue;
      const edited = isoDate(stat.mtime);
      if (edited > (dates.get(featureOf(file)) || '')) dates.set(featureOf(file), edited);
    }
  } catch {
    // Without git or commits the remaining dates stay unknown.
  }
  return dates;
}

function isStale(lastChanged, today = isoDate(new Date())) {
  return Boolean(lastChanged) && (Date.parse(today) - Date.parse(lastChanged)) / DAY_MS > STALE_AFTER_DAYS;
}

function nextDecision(paths) {
  const spec = read(paths.FEATURE_SPEC);
  if (isClosedStatus(statusOf(spec))) return null;
  const docBiz = getDocBizStatus(spec);
  const action = (next, code, reason) => ({ next, code, reason });

  // What setup-plan refuses, on a first plan and on a re-plan alike.
  const beforePlanning = () => {
    if (findOpenQuestions(spec).length > 0) return action('/speckit-clarify', 'OPEN_QUESTIONS', 'Spec còn câu hỏi nghiệp vụ.');
    if (isDocBizPending(docBiz)) return action('/speckit-docbiz', 'DOC_ASSESSMENT', 'Cần đánh giá tác động tài liệu nghiệp vụ.');
    return getSpecBlockers(paths, spec).length > 0 ? action('/speckit-specify', 'SPEC_BLOCKED', 'Cần xử lý checklist yêu cầu.') : null;
  };

  if (!fs.existsSync(paths.IMPL_PLAN)) {
    const blocker = beforePlanning();
    if (blocker) return blocker;
    return validateStage(paths, 'specify').ok
      ? action('/speckit-plan', 'PLAN_MISSING', 'Spec đủ điều kiện lập kế hoạch.')
      : action('/speckit-specify', 'SPEC_INVALID', 'Spec chưa qua kiểm tra đầu vào.');
  }
  if (findOpenQuestions(spec).length > 0 || (isDocBizPending(docBiz) && docBiz !== 'MISSING')) return beforePlanning();
  const tasksMissing = !fs.existsSync(paths.TASKS);
  const plan = validateStage(paths, 'plan', { allowLegacyDocBiz: true, requireCurrentPlan: true });
  if (!plan.ok) {
    const blocker = beforePlanning();
    if (blocker) return blocker;
  }
  if (plan.info.compactScopeExceeded) return action('/speckit-specify', 'COMPACT_SCOPE_EXCEEDED', 'Phạm vi Compact vượt hai repo Edit. Chuyển Full hoặc tách feature.');
  if (plan.info.planModeChanged) return action('/speckit-plan', 'SPEC_MODE_CHANGED', 'Chế độ Spec đã đổi. Cần lập lại kế hoạch theo chế độ mới.');
  if (plan.info.specChangedAfterPlan) return action('/speckit-plan', 'SPEC_CHANGED', 'Dấu vân tay spec khác plan hoặc dùng định dạng cũ. Cần đối chiếu lại thiết kế.');
  if (!plan.ok) return action('/speckit-plan', 'PLAN_INVALID', 'Kế hoạch chưa qua kiểm tra.');

  const gate = validateStage(paths, 'implement', { allowLegacyDocBiz: true, allowMissingTasks: tasksMissing });
  const info = gate.info;
  if (info.blockingChecklists.length > 0) {
    const files = info.blockingChecklists.map((c) => c.file).join(', ');
    return action('xử lý checklist', 'CHECKLIST_BLOCKED', `Cần xử lý các mục bắt buộc trong ${files}.`);
  }
  if (info.planChangedAfterTasks) return action('/speckit-tasks', 'PLAN_CHANGED', 'Kế hoạch đã thay đổi sau khi sinh task.');
  if (!gate.ok) return action('/speckit-tasks', 'TASKS_INVALID', 'Danh sách task chưa qua kiểm tra.');
  if (tasksMissing) {
    return /^Compact\b/i.test(info.specMode)
      ? action('/speckit-implement', 'COMPACT_TASKS_MISSING', 'Lệnh triển khai sẽ sinh task cho Compact.')
      : action('/speckit-tasks', 'TASKS_MISSING', 'Cần lập danh sách task cho Full.');
  }

  if (info.readyCode.length > 0) {
    return { ...action('/speckit-implement', 'CODE_PENDING', `Có ${info.readyCode.length} task code đủ phụ thuộc.`), taskIds: info.readyCode };
  }
  const opsIds = info.openOpsTasks.join(', ');
  if (info.blockedByOps.length > 0) {
    if (info.readyOpsPrerequisites.length === 0) return action('/speckit-tasks', 'OPS_DEPENDENCY_BLOCKED', 'Chưa có task vận hành đủ phụ thuộc để mở khóa code. Kiểm tra lại thứ tự và vòng phụ thuộc.');
    return { ...action('chạy [OPS]', 'OPS_UNBLOCKS_CODE', `Thực hiện ${info.readyOpsPrerequisites.join(', ')} để mở khóa code: ${info.blockedByOps.join(', ')}.`), opsIds: info.readyOpsPrerequisites };
  }
  if (/^CẦN CẬP NHẬT$/i.test(docBiz)) return action('/speckit-docbiz', 'DOC_UPDATE', 'Cần cập nhật tài liệu theo hành vi đã triển khai.');
  if (info.openOpsTasks.length > 0) {
    if (info.readyOps.length === 0) return action('/speckit-tasks', 'OPS_DEPENDENCY_BLOCKED', 'Chưa có task vận hành đủ phụ thuộc. Kiểm tra lại thứ tự và vòng phụ thuộc.');
    return convergeState(paths).REVIEWED
      ? { ...action('chạy [OPS]', 'OPS_PENDING', `Code đã qua review. Thực hiện và ghi bằng chứng cho: ${info.readyOps.join(', ')}.`), opsIds: info.readyOps }
      : action('/speckit-converge', 'REVIEW_BEFORE_OPS', `Rà code và kiểm thử trước khi chạy [OPS]: ${opsIds}.`);
  }
  if (info.opsWithoutEvidence.length > 0) {
    return action('bổ sung bằng chứng [OPS]', 'OPS_EVIDENCE_MISSING', `Cần kết quả và ngày xác minh của ${info.opsWithoutEvidence.join(', ')}.`);
  }
  return action('/speckit-converge', 'CLOSEOUT_REVIEW', 'Đối chiếu hành vi và xác nhận đủ điều kiện đóng feature.');
}

function summarize(text) {
  const plain = text.replace(/\[(OPS|P|US\d+)\]\s*/g, '').trim();
  return plain.length > SUMMARY_LENGTH ? `${plain.slice(0, SUMMARY_LENGTH)}…` : plain;
}

// Open [OPS] tasks of one feature, with what each one waits for and unblocks.
function listOpsQueue(paths) {
  const tasks = parseTasks(read(paths.TASKS));
  const open = tasks.filter((t) => !t.done);
  const { readyOps } = analyzeTaskDependencies(tasks);
  const byId = new Map(tasks.map((task) => [task.id, task]));
  return open
    .filter((t) => t.ops)
    .map((t) => ({
      id: t.id,
      ready: readyOps.includes(t.id),
      missing: t.deps.filter((id) => !byId.has(id)),
      waitsFor: t.deps.filter((id) => byId.get(id)?.done === false),
      unblocks: open.filter((o) => o.deps.includes(t.id)).map((o) => o.id),
      summary: summarize(t.text),
    }));
}

module.exports = { listFeatures, isoDate, getLastChanges, isStale, nextDecision, listOpsQueue, statusOf, isClosedStatus };
