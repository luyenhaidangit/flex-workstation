// speckit-task-list.js
// Parses the numbered tasks of a Speckit tasks.md and the links between code and [OPS] tasks.

'use strict';

const WAIVER = /\[Miễn:|Ngoại lệ đã phê duyệt/i;
const VALID_WAIVER = /\[Miễn:\s*[^\s,\]][^\]]*,\s*[^\s,\]][^,\]]*,\s*\d{4}-\d{2}-\d{2}\s*\]/i;

function parseDependencies(text) {
  const ids = new Set();
  for (const m of text.matchAll(/phụ thuộc((?:[\s,;]|và|T\d{3,})+)/gi)) {
    for (const id of m[1].match(/T\d{3,}/g) || []) ids.add(id);
  }
  return [...ids];
}

function parseTasks(markdown) {
  const tasks = [];
  for (const line of markdown.replace(/```[\s\S]*?```/g, '').split(/\r?\n/)) {
    const m = line.match(/^\s*-\s*\[([ xX])\]\s+(T\d{3,})\b(.*)$/);
    if (!m) continue;
    const text = m[3].trim();
    tasks.push({
      id: m[2],
      done: m[1] !== ' ',
      ops: text.includes('[OPS]'),
      waived: WAIVER.test(text),
      malformedWaiver: /\[Miễn/i.test(text) && !VALID_WAIVER.test(text),
      deps: parseDependencies(text),
      text,
    });
  }
  return tasks;
}

// IDs of open code tasks that cannot start until an open [OPS] task has run,
// directly or through other open tasks.
function findOpsBlocked(tasks) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const waitsForOps = (task, seen) =>
    task.deps.some((id) => {
      const dep = byId.get(id);
      if (!dep || dep.done || seen.has(id)) return false;
      return dep.ops || waitsForOps(dep, new Set(seen).add(id));
    });
  return tasks.filter((task) => !task.done && !task.ops && waitsForOps(task, new Set([task.id]))).map((task) => task.id);
}

module.exports = { parseTasks, findOpsBlocked };
