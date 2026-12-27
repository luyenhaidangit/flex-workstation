// speckit-task-list.js
// Parses the numbered tasks of a Speckit tasks.md and the links between code and [OPS] tasks.

'use strict';

const WAIVER = /\[Miễn:|Ngoại lệ đã phê duyệt/i;
const VALID_WAIVER = /\[Miễn:\s*[^\s,\]][^\]]*,\s*[^\s,\]][^,\]]*,\s*\d{4}-\d{2}-\d{2}\s*\]/i;

function parseDependencies(text) {
  const ids = new Set();
  for (const m of text.matchAll(/phụ thuộc((?:[\s,;]|và|T\d{3,})+)/gi)) {
    for (const id of m[1].match(/T\d{3,}/gi) || []) ids.add(id.toUpperCase());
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

function analyzeTaskDependencies(tasks) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const errors = [];
  const visited = new Set();
  const active = new Set();
  function visit(id) {
    if (active.has(id)) {
      const stack = [...active];
      errors.push(`Vòng phụ thuộc trong tasks.md: ${[...stack.slice(stack.indexOf(id)), id].join(' → ')}.`);
      return;
    }
    if (visited.has(id)) return;
    active.add(id);
    for (const dep of byId.get(id).deps) {
      if (byId.has(dep)) visit(dep);
      else errors.push(`Task ${id} phụ thuộc ${dep}, nhưng tasks.md thiếu ${dep}.`);
    }
    active.delete(id);
    visited.add(id);
  }
  for (const id of byId.keys()) visit(id);

  const open = new Map(tasks.filter((task) => !task.done).map((task) => [task.id, task]));
  const ready = [...open.values()].filter((task) => task.deps.every((id) => byId.get(id)?.done));
  const readyCode = ready.filter((task) => !task.ops).map((task) => task.id);
  const readyOps = ready.filter((task) => task.ops).map((task) => task.id);
  const prerequisites = new Set();
  const blockedByOps = [];
  for (const task of open.values()) {
    if (task.ops) continue;
    const seen = new Set([task.id]);
    const pending = [...task.deps];
    let waitsForOps = false;
    while (pending.length > 0) {
      const id = pending.pop();
      const dep = open.get(id);
      if (!dep || seen.has(id)) continue;
      seen.add(id);
      if (dep.ops) {
        waitsForOps = true;
        prerequisites.add(id);
      }
      pending.push(...dep.deps);
    }
    if (waitsForOps) blockedByOps.push(task.id);
  }
  return { errors, blockedByOps, readyCode, readyOps, readyOpsPrerequisites: readyOps.filter((id) => prerequisites.has(id)) };
}

module.exports = { parseTasks, analyzeTaskDependencies };
