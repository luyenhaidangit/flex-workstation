// speckit-converge-state.js
// Content fingerprint of a feature's intent and code, so speckit-converge can skip
// a full re-assessment when nothing changed since its last zero-gap pass.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { extractSection, findReferencedRepos, getRepoScope, getEditRepos } = require('./validate-speckit-artifact');

const STATE_FILE = 'converge-state.json';
// Speckit artifacts are hashed separately as intent; docs are written after convergence.
const WORKSTATION_EXCLUDES = /^(specs|docs)\//;

function hashRepo(hash, repoDir, includes = () => true) {
  const listed = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
    cwd: repoDir,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  for (const file of [...new Set(listed.split('\0'))].sort()) {
    if (!file || !includes(file)) continue;
    const full = path.join(repoDir, file);
    const stat = fs.lstatSync(full, { throwIfNoEntry: false });
    if (!stat || !stat.isFile()) continue;
    hash.update(`${file}\0${crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex')}\n`);
  }
}

function intentText(paths) {
  const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
  let spec = read(paths.FEATURE_SPEC);
  const docBiz = extractSection(spec, /^20\./);
  if (docBiz) spec = spec.replace(docBiz, '');
  spec = spec.replace(/^\*\*(Trạng thái|Ngày reconcile cuối)\*\*:.*$/gm, '');
  // Ticking or waiving a task, recording its evidence or stamping the file is not a change of intent.
  const tasks = read(paths.TASKS)
    .replace(/\[[xX]\]/g, '[ ]')
    .replace(/\s*(—\s*)?\[(Miễn|Bằng chứng):[^\]]*\]/g, '')
    .replace(/\s*<!-- plan-hash: [0-9a-f]+ -->\s*/g, '\n')
    .trimEnd();
  return [spec, read(paths.IMPL_PLAN), tasks].join('\0');
}

// A feature that edits child repos depends only on the workstation files its plan or
// tasks name, directly or through a folder. Without Edit repos, every file counts.
function workstationFilter(planAndTasks, editRepos) {
  const isCode = (file) => !WORKSTATION_EXCLUDES.test(file);
  if (editRepos.length === 0) return isCode;
  const isNamed = (file) => {
    const folders = file.split('/').slice(0, -1).map((_, i, parts) => `${parts.slice(0, i + 1).join('/')}/`);
    return [file, ...folders].some((name) => planAndTasks.includes(name));
  };
  return (file) => isCode(file) && isNamed(file);
}

// Returns null when the code in scope is unknown or not available locally: the caller
// must re-assess.
function getFingerprint(paths) {
  const planAndTasks = [paths.IMPL_PLAN, paths.TASKS].map((file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')).join('\n');
  if (getRepoScope(paths).size === 0 && findReferencedRepos(paths.REPO_ROOT, planAndTasks).length > 0) return null;
  const editRepos = getEditRepos(paths);
  const hash = crypto.createHash('sha1').update(intentText(paths));
  try {
    hashRepo(hash, paths.REPO_ROOT, workstationFilter(planAndTasks, editRepos));
    for (const name of editRepos) {
      const repoDir = path.join(paths.REPO_ROOT, name);
      if (!fs.existsSync(path.join(repoDir, '.git'))) return null;
      hash.update(`repo:${name}\n`);
      hashRepo(hash, repoDir);
    }
  } catch {
    return null;
  }
  return hash.digest('hex');
}

function convergeState(paths, { save = false } = {}) {
  const stateFile = path.join(paths.FEATURE_DIR, STATE_FILE);
  const fingerprint = getFingerprint(paths);
  let saved = null;
  if (fs.existsSync(stateFile)) {
    try {
      saved = JSON.parse(fs.readFileSync(stateFile, 'utf8')).fingerprint;
    } catch {
      saved = null;
    }
  }
  if (save && fingerprint) fs.writeFileSync(stateFile, JSON.stringify({ fingerprint }) + '\n', 'utf8');
  return { UNCHANGED: Boolean(fingerprint) && fingerprint === saved, SAVED: Boolean(save && fingerprint) };
}

module.exports = { convergeState };
