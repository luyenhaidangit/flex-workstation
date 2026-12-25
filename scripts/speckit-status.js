// speckit-status.js
// Read-only overview of features: progress, next command and the queue of [OPS] tasks.

'use strict';

const fs = require('fs');
const path = require('path');
const { parseTasks, findOpsBlocked } = require('./speckit-task-list');
const { convergeState } = require('./speckit-converge-state');
const { getDocBizStatus, isDocBizPending, findOpenQuestions, validateStage } = require('./validate-speckit-artifact');

const SUMMARY_LENGTH = 160;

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

function nextStep(paths) {
  const spec = read(paths.FEATURE_SPEC);
  if (isClosedStatus(statusOf(spec))) return null;
  const docBiz = getDocBizStatus(spec);

  if (!fs.existsSync(paths.IMPL_PLAN)) {
    if (findOpenQuestions(spec).length > 0) return '/speckit-clarify';
    if (isDocBizPending(docBiz)) return '/speckit-docbiz';
    return validateStage(paths, 'specify').ok ? '/speckit-plan' : '/speckit-specify';
  }
  if (!fs.existsSync(paths.TASKS)) {
    return /\*\*Chế độ Spec\*\*:\s*Compact\b/i.test(spec) ? '/speckit-implement' : '/speckit-tasks';
  }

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

module.exports = { listFeatures, nextStep, listOpsQueue, statusOf, isClosedStatus };
