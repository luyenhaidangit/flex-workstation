// speckit-status.js
// Read-only overview of features: progress, next command and the queue of [OPS] tasks.

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { parseTasks, findOpsBlocked } = require('./speckit-task-list');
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
        blockedByOps: findOpsBlocked(tasks).length,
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

function nextStep(paths) {
  const spec = read(paths.FEATURE_SPEC);
  if (isClosedStatus(statusOf(spec))) return null;
  const docBiz = getDocBizStatus(spec);

  // What setup-plan refuses, on a first plan and on a re-plan alike.
  const beforePlanning = () => {
    if (findOpenQuestions(spec).length > 0) return '/speckit-clarify';
    if (isDocBizPending(docBiz)) return '/speckit-docbiz';
    return getSpecBlockers(paths, spec).length > 0 ? '/speckit-specify' : null;
  };

  if (!fs.existsSync(paths.IMPL_PLAN)) {
    const blocker = beforePlanning();
    if (blocker) return blocker;
    return validateStage(paths, 'specify').ok ? '/speckit-plan' : '/speckit-specify';
  }
  // Suggest what the next command's gate would ask for, not what the existing files imply.
  const failsGate = (stage) => !validateStage(paths, stage, { allowLegacyDocBiz: true }).ok;
  if (isDocBizPending(docBiz) && docBiz !== 'MISSING') return '/speckit-docbiz';
  if (failsGate('plan')) return beforePlanning() || '/speckit-plan';
  if (!fs.existsSync(paths.TASKS)) {
    return /\*\*Chế độ Spec\*\*:\s*Compact\b/i.test(spec) ? '/speckit-implement' : '/speckit-tasks';
  }

  if (failsGate('tasks')) return '/speckit-tasks';

  const tasks = parseTasks(read(paths.TASKS));
  const blocked = findOpsBlocked(tasks);
  const openCode = tasks.filter((t) => !t.done && !t.ops);
  if (openCode.length > blocked.length) return '/speckit-implement';
  if (blocked.length > 0) return 'chạy [OPS]';
  // Documents come first so that one converge pass can both review the code and close.
  if (/^CẦN CẬP NHẬT$/i.test(docBiz)) return '/speckit-docbiz';
  // Review the code before running [OPS] tasks, unless converge already passed on this exact code.
  if (tasks.some((t) => !t.done) && convergeState(paths).UNCHANGED) return 'chạy [OPS]';
  return '/speckit-converge';
}

function summarize(text) {
  const plain = text.replace(/\[(OPS|P|US\d+)\]\s*/g, '').trim();
  return plain.length > SUMMARY_LENGTH ? `${plain.slice(0, SUMMARY_LENGTH)}…` : plain;
}

// Open [OPS] tasks of one feature, with what each one waits for and unblocks.
function listOpsQueue(paths) {
  const tasks = parseTasks(read(paths.TASKS));
  const open = tasks.filter((t) => !t.done);
  return open
    .filter((t) => t.ops)
    .map((t) => ({
      id: t.id,
      waitsFor: t.deps.filter((id) => open.some((o) => o.id === id)),
      unblocks: open.filter((o) => o.deps.includes(t.id)).map((o) => o.id),
      summary: summarize(t.text),
    }));
}

module.exports = { listFeatures, isoDate, getLastChanges, isStale, nextStep, listOpsQueue, statusOf, isClosedStatus };
