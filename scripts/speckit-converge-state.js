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
const FEATURE_DESIGN_FILES = new Set(['research.md', 'data-model.md', 'quickstart.md', 'repos.md', 'rollback.md']);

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
  const featurePrefix = `${paths.FEATURE_REL}/`;
  const isScopedCode = workstationFilter(planAndTasks, editRepos);
  try {
    hashRepo(hash, paths.REPO_ROOT, (file) => {
      if (isScopedCode(file)) return true;
      if (!file.startsWith(featurePrefix)) return false;
      const artifact = file.slice(featurePrefix.length);
      return FEATURE_DESIGN_FILES.has(artifact) || artifact.startsWith('contracts/');
    });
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

function convergeState(paths, { save = false, reviewOnly = false } = {}) {
  const stateFile = path.join(paths.FEATURE_DIR, STATE_FILE);
  const fingerprint = getFingerprint(paths);
  let saved = null;
  if (fs.existsSync(stateFile)) {
    try {
      saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    } catch {
      saved = null;
    }
  }
  const reviewed = Boolean(fingerprint) && fingerprint === saved?.fingerprint;
  if (save && fingerprint) fs.writeFileSync(stateFile, JSON.stringify({ fingerprint, reviewOnly }) + '\n', 'utf8');
  return { UNCHANGED: reviewed && !saved.reviewOnly, REVIEWED: reviewed, SAVED: Boolean(save && fingerprint) };
}

// Uncommitted files, relative to the repo root. NUL-separated output keeps names with
// spaces unquoted; a rename is followed by its old name, which is skipped.
function listChangedFiles(repoDir, ...pathspec) {
  const entries = execFileSync('git', ['status', '--porcelain', '-z', '--untracked-files=all', '--', ...pathspec], {
    cwd: repoDir,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  }).split('\0');
  const files = [];
  for (let i = 0; i < entries.length; i++) {
    if (!entries[i]) continue;
    files.push(entries[i].slice(3));
    if (/[RC]/.test(entries[i].slice(0, 2))) i++;
  }
  return files;
}

// Repos in scope with uncommitted files, for the closing report. `files: null` means the
// repo is not available locally, or that repos.md does not say whether it was edited.
function listUncommittedRepos(paths) {
  const planAndTasks = [paths.IMPL_PLAN, paths.TASKS].map((file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')).join('\n');
  const editRepos = getEditRepos(paths);
  const isInScope = workstationFilter(planAndTasks, editRepos);
  const spec = fs.existsSync(paths.FEATURE_SPEC) ? fs.readFileSync(paths.FEATURE_SPEC, 'utf8') : '';
  const documents = `${planAndTasks}\n${extractSection(spec, /^20\./) || ''}`;
  const isDelivered = (file) =>
    file.startsWith(`${paths.FEATURE_REL}/`) || isInScope(file) || (file.startsWith('docs/') && documents.includes(file));
  const unscopedRepos = getRepoScope(paths).size === 0 ? findReferencedRepos(paths.REPO_ROOT, planAndTasks) : [];
  const countChanges = (repoDir, includes = () => true) => {
    if (!fs.existsSync(path.join(repoDir, '.git'))) return null;
    try {
      return listChangedFiles(repoDir).filter(includes).length;
    } catch {
      return null;
    }
  };
  return [
    { repo: 'workstation', files: countChanges(paths.REPO_ROOT, isDelivered) },
    ...editRepos.map((name) => ({ repo: name, files: countChanges(path.join(paths.REPO_ROOT, name)) })),
    ...unscopedRepos.map((name) => ({ repo: name, files: null })),
  ].filter((entry) => entry.files !== 0);
}

module.exports = { convergeState, listChangedFiles, listUncommittedRepos };
