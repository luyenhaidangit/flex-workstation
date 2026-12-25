// speckit-converge-state.js
// Content fingerprint of a feature's intent and code, so speckit-converge can skip
// a full re-assessment when nothing changed since its last zero-gap pass.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { extractSection } = require('./validate-speckit-artifact');

const STATE_FILE = 'converge-state.json';
// Speckit artifacts are hashed separately as intent; docs are written after convergence.
const WORKSTATION_EXCLUDES = /^(specs|docs)\//;

function editRepoDirs(paths) {
  if (!fs.existsSync(paths.REPOS_FILE)) return [];
  const wsFile = path.join(paths.REPO_ROOT, 'workstation.json');
  if (!fs.existsSync(wsFile)) return [];
  const known = JSON.parse(fs.readFileSync(wsFile, 'utf8')).repositories.items.map((item) => item.name);
  const names = new Set();
  for (const line of fs.readFileSync(paths.REPOS_FILE, 'utf8').split(/\r?\n/)) {
    const cells = line.split('|').map((cell) => cell.replace(/[`*]/g, '').trim());
    if (!cells.includes('Edit')) continue;
    for (const name of known) if (cells.includes(name)) names.add(name);
  }
  return [...names].sort();
}

function hashRepo(hash, repoDir, excludes) {
  const listed = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
    cwd: repoDir,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  for (const file of [...new Set(listed.split('\0'))].sort()) {
    if (!file || (excludes && excludes.test(file))) continue;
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
  // Ticking or waiving a task is not a change of intent.
  const tasks = read(paths.TASKS).replace(/\[[xX]\]/g, '[ ]').replace(/\s*(—\s*)?\[Miễn:[^\]]*\]/g, '');
  return [spec, read(paths.IMPL_PLAN), tasks].join('\0');
}

// Returns null when an Edit repo is not available locally: the caller must re-assess.
function getFingerprint(paths) {
  const hash = crypto.createHash('sha1').update(intentText(paths));
  try {
    hashRepo(hash, paths.REPO_ROOT, WORKSTATION_EXCLUDES);
    for (const name of editRepoDirs(paths)) {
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
