#!/usr/bin/env node
// speckit-cli.js
// Cross-platform (Windows + Linux cloud container) CLI for Speckit feature path
// resolution, phase setup, and artifact validation delegation.
//
// Subcommands:
//   node scripts/speckit-cli.js paths [--feature <ref>] [--pin] [--update-shared] [--json]
//   node scripts/speckit-cli.js hooks --stage <stage> [--json]
//   node scripts/speckit-cli.js check-prereqs [--feature <ref>] [--stage <stage>] [--require-tasks] [--include-tasks] [--paths-only] [--json]
//   node scripts/speckit-cli.js setup-specify --short-name <slug> [--mode Compact|Full] [--feature <ref>] [--allow-duplicate] [--json]
//   node scripts/speckit-cli.js setup-plan [--feature <ref>] [--json]
//   node scripts/speckit-cli.js setup-tasks [--feature <ref>] [--json]
//   node scripts/speckit-cli.js validate [--feature <ref>] --stage <specify|plan|tasks|implement|converge> [--stamp] [--pre-close|--verify-closed] [--json]
//   node scripts/speckit-cli.js converge-state [--feature <ref>] [--save [--review-only]] [--json]
//   node scripts/speckit-cli.js archive --feature <ref> --reason <text> [--json]
//   node scripts/speckit-cli.js status [--all] [--ops] [--feature <ref>] [--json]

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const {
  countCheckboxes,
  scanChecklists,
  extractSection,
  getDocBizStatus,
  isDocBizPending,
  getBusinessHash,
  getPlanHash,
  getSpecBlockers,
  validateStage,
} = require('./validate-speckit-artifact');
const { parseArgs } = require('./speckit-args');
const { convergeState, listUncommittedRepos } = require('./speckit-converge-state');
const { parseTasks } = require('./speckit-task-list');
const { listFeatures, isoDate, getLastChanges, isStale, nextDecision, listOpsQueue, statusOf, isClosedStatus } = require('./speckit-status');

const REPO_ROOT = path.resolve(__dirname, '..');
const SPECIFY_DIR = path.join(REPO_ROOT, '.specify');
const SPECS_DIR = path.join(REPO_ROOT, 'specs');
const LOCAL_FEATURE_FILE = path.join(SPECIFY_DIR, 'feature.local.json');
const SHARED_FEATURE_FILE = path.join(SPECIFY_DIR, 'feature.json');
const EXTENSIONS_FILE = path.join(SPECIFY_DIR, 'extensions.yml');
const INIT_OPTIONS_FILE = path.join(SPECIFY_DIR, 'init-options.json');

function toPosixRelative(absPath) {
  return path.relative(REPO_ROOT, absPath).split(path.sep).join('/');
}

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function saveFeaturePointer(targetFile, absFeatureDir) {
  fs.mkdirSync(SPECIFY_DIR, { recursive: true });
  const rel = toPosixRelative(absFeatureDir);
  const current = readJsonSafe(targetFile);
  if (current && current.feature_directory === rel) return;
  fs.writeFileSync(targetFile, JSON.stringify({ feature_directory: rel }, null, 2) + '\n', 'utf8');
}

function matchFeatureRef(ref) {
  const trimmed = String(ref).trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return null;

  const directCandidate = path.isAbsolute(trimmed) ? trimmed : path.join(REPO_ROOT, trimmed);
  if (fs.existsSync(directCandidate) && fs.statSync(directCandidate).isDirectory()) {
    return path.resolve(directCandidate);
  }

  const inSpecsCandidate = path.join(SPECS_DIR, trimmed);
  if (fs.existsSync(inSpecsCandidate) && fs.statSync(inSpecsCandidate).isDirectory()) {
    return path.resolve(inSpecsCandidate);
  }

  if (!fs.existsSync(SPECS_DIR)) return null;
  const entries = fs
    .readdirSync(SPECS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  if (/^\d+$/.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    const matches = entries.filter((name) => {
      const m = name.match(/^(\d+)-/);
      return m && parseInt(m[1], 10) === num;
    });
    if (matches.length === 1) return path.join(SPECS_DIR, matches[0]);
  }

  const suffixMatches = entries.filter((name) => name === trimmed || name.endsWith(`-${trimmed}`));
  if (suffixMatches.length === 1) return path.join(SPECS_DIR, suffixMatches[0]);
  if (suffixMatches.length > 1) {
    throw new Error(`Ambiguous feature reference "${trimmed}": matches ${suffixMatches.join(', ')}. Pass full directory name.`);
  }

  return null;
}

function resolveFeaturePaths(options = {}) {
  let featureDir = null;
  let source = null;

  if (options.feature) {
    featureDir = matchFeatureRef(options.feature);
    if (!featureDir) {
      const candidate = path.isAbsolute(options.feature)
        ? options.feature
        : options.feature.startsWith('specs/') || options.feature.startsWith('specs\\')
          ? path.join(REPO_ROOT, options.feature)
          : path.join(SPECS_DIR, options.feature);
      featureDir = path.resolve(candidate);
    }
    source = 'arg';
  } else if (process.env.SPECIFY_FEATURE_DIRECTORY) {
    const raw = process.env.SPECIFY_FEATURE_DIRECTORY.trim();
    featureDir = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(REPO_ROOT, raw);
    source = 'env';
  } else {
    const localCfg = readJsonSafe(LOCAL_FEATURE_FILE);
    const sharedCfg = readJsonSafe(SHARED_FEATURE_FILE);
    const cfgDir = (localCfg && localCfg.feature_directory) || (sharedCfg && sharedCfg.feature_directory);
    if (cfgDir) {
      featureDir = path.isAbsolute(cfgDir) ? path.resolve(cfgDir) : path.resolve(REPO_ROOT, cfgDir);
      source = localCfg && localCfg.feature_directory ? 'feature.local.json' : 'feature.json';
    }
  }

  if (!featureDir) {
    throw new Error('Feature directory not found. Pass --feature <id>, set SPECIFY_FEATURE_DIRECTORY, or run /speckit-specify first.');
  }
  if (!fs.existsSync(featureDir)) {
    const open = listFeatures(SPECS_DIR).filter((f) => !f.closed).map((f) => f.feature);
    throw new Error(`Feature directory ${toPosixRelative(featureDir)} (from ${source}) does not exist. Pass --feature <id>. Open features: ${open.join(', ') || 'none'}.`);
  }

  // A stored pointer can outlive its feature; an explicit --feature or env var is a deliberate choice.
  if (options.rejectClosedPointer && source.startsWith('feature.')) {
    const specFile = path.join(featureDir, 'spec.md');
    const status = fs.existsSync(specFile) ? statusOf(fs.readFileSync(specFile, 'utf8')) : '';
    if (isClosedStatus(status)) {
      const open = listFeatures(SPECS_DIR).filter((f) => !f.closed).map((f) => f.feature);
      throw new Error(`Feature ${toPosixRelative(featureDir)} (from ${source}) is already "${status}". Pass --feature <id>. Open features: ${open.join(', ') || 'none'}.`);
    }
  }

  // The shared pointer comes with the clone and may name someone else's feature, so it only
  // decides when there is nothing to choose from.
  if (options.rejectClosedPointer && source === 'feature.json') {
    const open = listFeatures(SPECS_DIR).filter((f) => !f.closed).map((f) => f.feature);
    if (open.length > 1) {
      throw new Error(`No feature selected on this machine and ${open.length} features are open. Pass --feature <id>. Open features: ${open.join(', ')}.`);
    }
  }

  const pin = options.pin || (options.pinExplicit && source === 'arg');
  if (pin && fs.existsSync(path.join(featureDir, 'spec.md'))) saveFeaturePointer(LOCAL_FEATURE_FILE, featureDir);
  if (options.updateShared) saveFeaturePointer(SHARED_FEATURE_FILE, featureDir);

  const branch = process.env.SPECIFY_FEATURE || path.basename(featureDir);
  const contractsDir = path.join(featureDir, 'contracts');
  const checklistsDir = path.join(featureDir, 'checklists');
  const availableDocs = [];
  for (const docName of ['research.md', 'data-model.md', 'quickstart.md', 'repos.md']) {
    if (fs.existsSync(path.join(featureDir, docName))) availableDocs.push(docName);
  }
  if (fs.existsSync(contractsDir) && fs.readdirSync(contractsDir).length > 0) {
    availableDocs.push('contracts/');
  }
  if (options.includeTasks && fs.existsSync(path.join(featureDir, 'tasks.md'))) {
    availableDocs.push('tasks.md');
  }

  return {
    REPO_ROOT,
    BRANCH: branch,
    RESOLUTION_SOURCE: source,
    FEATURE_DIR: featureDir,
    FEATURE_REL: toPosixRelative(featureDir),
    FEATURE_SPEC: path.join(featureDir, 'spec.md'),
    IMPL_PLAN: path.join(featureDir, 'plan.md'),
    TASKS: path.join(featureDir, 'tasks.md'),
    REPOS_FILE: path.join(featureDir, 'repos.md'),
    CONTRACTS_DIR: contractsDir,
    CHECKLISTS_DIR: checklistsDir,
    AVAILABLE_DOCS: availableDocs,
  };
}

function resolveTemplate(templateName) {
  const candidates = [
    path.join(SPECIFY_DIR, 'templates', 'overrides', `${templateName}.md`),
    path.join(SPECIFY_DIR, 'templates', `${templateName}.md`),
  ];
  return candidates.find((c) => fs.existsSync(c)) || null;
}

const isCompactMode = (mode) => /^Compact\b/i.test(String(mode || '').trim());
const specModeOf = (specText) => (specText.match(/\*\*Chế độ Spec\*\*:\s*([^\r\n]+)/i) || [])[1]?.trim();

function unquoteYaml(val) {
  const s = String(val || '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

function parseHooksForKey(yamlText, hookKey) {
  const lines = yamlText.split(/\r?\n/);
  let inHooks = false;
  let hooksIndent = -1;
  let inKey = false;
  let keyIndent = -1;
  const items = [];
  let current = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const indent = rawLine.length - rawLine.trimStart().length;

    if (!inHooks) {
      if (/^hooks:\s*\{\s*\}\s*$/.test(trimmed)) return [];
      if (/^hooks:\s*$/.test(trimmed)) {
        inHooks = true;
        hooksIndent = indent;
      }
      continue;
    }

    if (indent <= hooksIndent) break;

    if (!inKey) {
      const km = trimmed.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (km && km[1] === hookKey) {
        if (km[2] === '[]' || km[2] === '{}') return [];
        inKey = true;
        keyIndent = indent;
      }
      continue;
    }

    if (indent <= keyIndent) break;

    if (trimmed.startsWith('- ')) {
      if (current) items.push(current);
      current = {};
      const rest = trimmed.slice(2).trim();
      const kv = rest.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (kv) current[kv[1]] = unquoteYaml(kv[2]);
    } else if (current) {
      const kv = trimmed.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (kv) current[kv[1]] = unquoteYaml(kv[2]);
    }
  }
  if (current) items.push(current);

  return items
    .filter((h) => {
      if (String(h.enabled || '').toLowerCase() === 'false') return false;
      const cond = String(h.condition || '').trim().toLowerCase();
      if (cond && cond !== 'null' && cond !== '~') return false;
      return Boolean(h.command);
    })
    .map((h) => ({
      extension: h.extension || 'unknown',
      command: h.command,
      slashCommand: `/${String(h.command).replace(/\./g, '-')}`,
      description: h.description || '',
      prompt: h.prompt || '',
      optional: String(h.optional || '').toLowerCase() !== 'false',
    }));
}

function loadExtensionHooks(stage) {
  if (!stage || !fs.existsSync(EXTENSIONS_FILE)) return { before: [], after: [] };
  try {
    const content = fs.readFileSync(EXTENSIONS_FILE, 'utf8');
    if (/^\s*hooks:\s*\{\s*\}\s*$/m.test(content)) return { before: [], after: [] };
    return {
      before: parseHooksForKey(content, `before_${stage}`),
      after: parseHooksForKey(content, `after_${stage}`),
    };
  } catch {
    return { before: [], after: [] };
  }
}

function getGitUserName() {
  try {
    const out = execFileSync('git', ['config', 'user.name'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return out || 'Chưa xác định';
  } catch {
    return 'Chưa xác định';
  }
}

function computeNextFeaturePrefix() {
  const initOpts = readJsonSafe(INIT_OPTIONS_FILE) || {};
  let numbering = initOpts.feature_numbering;
  let deprecatedWarning = null;
  if (!numbering && initOpts.branch_numbering) {
    numbering = initOpts.branch_numbering;
    deprecatedWarning = '`branch_numbering` in .specify/init-options.json is deprecated. Rename to `feature_numbering`.';
  }

  if (numbering === 'timestamp') {
    const now = new Date();
    const y = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const da = String(now.getDate()).padStart(2, '0');
    const h = String(now.getHours()).padStart(2, '0');
    const mi = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    return { prefix: `${y}${mo}${da}-${h}${mi}${s}`, deprecatedWarning };
  }

  let maxNum = 0;
  if (fs.existsSync(SPECS_DIR)) {
    for (const entry of fs.readdirSync(SPECS_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const m = entry.name.match(/^(\d+)-/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
  }
  return { prefix: String(maxNum + 1).padStart(6, '0'), deprecatedWarning };
}

function findShortNameMatches(shortName) {
  if (!fs.existsSync(SPECS_DIR)) return [];
  return fs
    .readdirSync(SPECS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.endsWith(`-${shortName}`))
    .map((e) => `specs/${e.name}`)
    .sort();
}

function outputResult(data, asJson) {
  if (asJson) {
    process.stdout.write(JSON.stringify(data) + '\n');
  } else {
    for (const [k, v] of Object.entries(data)) {
      process.stdout.write(`${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}\n`);
    }
  }
}

// Stops the command on gate errors; returns the warnings for the caller to report.
function enforceGate(paths, stage, options) {
  const res = validateStage(paths, stage, { allowLegacyDocBiz: true, ...options });
  if (!res.ok) throw new Error(res.errors.join('\nERROR: '));
  return res.warnings;
}

function scaffoldRequirements(reqFile, prefix, today, gitUser) {
  const template = resolveTemplate('requirements-template');
  if (!template) throw new Error('requirements-template.md not found under .specify/templates/.');
  const content = fs
    .readFileSync(template, 'utf8')
    .replace(/\[NNNNNN\]/g, prefix)
    .replace(/\[NGÀY\]/g, today)
    .replace(/\{\{GIT_USER_NAME\}\}/g, gitUser);
  fs.mkdirSync(path.dirname(reqFile), { recursive: true });
  fs.writeFileSync(reqFile, content, 'utf8');
}

function stampHash(file, name, hash) {
  const marker = `<!-- ${name}: ${hash} -->`;
  const text = fs.readFileSync(file, 'utf8');
  const pattern = new RegExp(`<!-- ${name}: [0-9a-f]+ -->`);
  fs.writeFileSync(file, pattern.test(text) ? text.replace(pattern, marker) : `${text.trimEnd()}\n\n${marker}\n`, 'utf8');
}

// Progress already recorded in tasks.md, so regenerating tasks cannot silently drop it.
function describeExistingTasks(tasksFile) {
  if (!fs.existsSync(tasksFile)) return null;
  const tasks = parseTasks(fs.readFileSync(tasksFile, 'utf8'));
  const lastNumber = Math.max(0, ...tasks.map((task) => Number(task.id.slice(1))));
  return { total: tasks.length, done: tasks.filter((task) => task.done).length, nextId: `T${String(lastNumber + 1).padStart(3, '0')}` };
}

// Returns the exit code, so tests can run commands without starting a process.
function main(argv) {
  try {
    const args = parseArgs(argv);
    const sub = args.command;
    const asJson = Boolean(args.json);

    if (sub === 'paths') {
      const paths = resolveFeaturePaths({
        feature: args.feature,
        pin: Boolean(args.pin),
        updateShared: Boolean(args['update-shared']),
        includeTasks: true,
      });
      outputResult(paths, asJson);
      return 0;
    }

    if (sub === 'status') {
      const only = args.feature ? path.basename(resolveFeaturePaths({ feature: args.feature }).FEATURE_DIR) : null;
      const pathsOf = (f) => resolveFeaturePaths({ feature: f.feature });
      const selected = listFeatures(SPECS_DIR).filter((f) => (only ? f.feature === only : args.all || !f.closed));
      if (args.ops) {
        const queue = selected.flatMap((f) => {
          const paths = pathsOf(f);
          const tasks = listOpsQueue(paths);
          return tasks.length > 0 ? [{ feature: f.feature, tasks, decision: nextDecision(paths) }] : [];
        });
        if (asJson) {
          outputResult({ OPS_QUEUE: queue }, true);
          return 0;
        }
        for (const f of queue) {
          console.log(`${f.feature}: ${f.tasks.length} [OPS]`);
          if (f.decision) console.log(`  tiếp: ${f.decision.next} — ${f.decision.reason}`);
          for (const t of f.tasks) {
            const state = [
              ...t.missing.map((id) => `thiếu ${id}`),
              ...t.waitsFor.map((id) => `chờ ${id}`),
            ];
            console.log(`  ${t.id} | ${t.ready ? 'đủ phụ thuộc task' : state.join(', ')}${t.unblocks.length > 0 ? ` | mở khóa ${t.unblocks.join(', ')}` : ''} | ${t.summary}`);
          }
        }
        return 0;
      }
      const changes = getLastChanges(REPO_ROOT);
      const features = selected.map((f) => {
        const lastChanged = changes.get(f.feature) || null;
        const decision = nextDecision(pathsOf(f));
        return { ...f, lastChanged, stale: !f.closed && isStale(lastChanged), next: decision?.next ?? null, decision };
      });
      if (asJson) {
        outputResult({ FEATURES: features }, true);
      } else {
        for (const f of features) {
          console.log(`${f.feature} | ${f.status} | ${f.done}/${f.total} task${f.openOps ? ` | ${f.openOps} [OPS] chờ chạy` : ''}${f.blockedByOps ? ` | ${f.blockedByOps} task code chờ [OPS]` : ''} | đổi cuối ${f.lastChanged || 'chưa xác định'}${f.stale ? ' (bị bỏ quên)' : ''}${f.decision ? ` | tiếp: ${f.next} — ${f.decision.reason}` : ''}`);
        }
      }
      return 0;
    }

    if (sub === 'hooks') {
      const stage = args.stage;
      if (!stage) throw new Error('Missing --stage <stage> for hooks subcommand.');
      outputResult({ STAGE: stage, HOOKS: loadExtensionHooks(stage) }, asJson);
      return 0;
    }

    if (sub === 'setup-specify') {
      const hooks = loadExtensionHooks('specify');
      const gitUser = getGitUserName();
      const today = isoDate(new Date());

      if (args.feature) {
        const paths = resolveFeaturePaths({ feature: args.feature, pin: true });
        if (!fs.existsSync(paths.FEATURE_SPEC)) {
          throw new Error(`spec.md not found in ${paths.FEATURE_DIR}. Remove --feature to create a new feature.`);
        }
        const reqPath = path.join(paths.CHECKLISTS_DIR, 'requirements.md');
        // Specs older than the checklist need one before setup-plan accepts them.
        if (!fs.existsSync(reqPath)) scaffoldRequirements(reqPath, (paths.BRANCH.match(/^\d+/) || [paths.BRANCH])[0], today, gitUser);
        outputResult(
          {
            STATUS: 'UPDATED_EXISTING',
            ACTIVE_FEATURE_DIRECTORY: paths.FEATURE_REL,
            BRANCH: paths.BRANCH,
            FEATURE_DIR: paths.FEATURE_DIR,
            FEATURE_SPEC: paths.FEATURE_SPEC,
            REQUIREMENTS_CHECKLIST: reqPath,
            REQUIREMENTS_EXISTS: true,
            GIT_USER_NAME: gitUser,
            TODAY: today,
            HOOKS: hooks,
          },
          asJson
        );
        return 0;
      }

      const rawSlug = String(args['short-name'] || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
      if (!rawSlug) {
        throw new Error('Missing --short-name <slug> (or --feature <existing-ref>) for setup-specify.');
      }

      if (!args['allow-duplicate']) {
        const matches = findShortNameMatches(rawSlug);
        if (matches.length > 0) {
          outputResult(
            {
              STATUS: 'DUPLICATE_FOUND',
              SHORT_NAME: rawSlug,
              MATCHES: matches,
              HOOKS: hooks,
            },
            asJson
          );
          return 0;
        }
      }

      const specMode = args.mode || null;
      const specTpl = resolveTemplate(isCompactMode(specMode) ? 'spec-template-compact' : 'spec-template');
      if (!specTpl) throw new Error('spec-template.md not found under .specify/templates/.');

      const { prefix, deprecatedWarning } = computeNextFeaturePrefix();
      const dirName = `${prefix}-${rawSlug}`;
      const featureDir = path.join(SPECS_DIR, dirName);
      const checklistsDir = path.join(featureDir, 'checklists');
      const specFile = path.join(featureDir, 'spec.md');
      const reqFile = path.join(checklistsDir, 'requirements.md');

      fs.mkdirSync(checklistsDir, { recursive: true });

      let specContent = fs
        .readFileSync(specTpl, 'utf8')
        .replace(/\[NNNNNN-ten-tinh-nang\]/g, dirName)
        .replace(/\[NGÀY\]/g, today)
        .replace(/\{\{GIT_USER_NAME\}\}/g, gitUser);
      if (specMode) {
        specContent = specContent.replace(/\[Full \/ Compact\]/g, specMode);
      }
      fs.writeFileSync(specFile, specContent, 'utf8');

      scaffoldRequirements(reqFile, prefix, today, gitUser);

      saveFeaturePointer(LOCAL_FEATURE_FILE, featureDir);

      outputResult(
        {
          STATUS: 'CREATED',
          ACTIVE_FEATURE_DIRECTORY: toPosixRelative(featureDir),
          BRANCH: dirName,
          FEATURE_DIR: featureDir,
          FEATURE_SPEC: specFile,
          REQUIREMENTS_CHECKLIST: reqFile,
          REQUIREMENTS_EXISTS: true,
          SPEC_MODE: specMode || '[Full / Compact]',
          GIT_USER_NAME: gitUser,
          TODAY: today,
          DEPRECATED_WARNING: deprecatedWarning,
          HOOKS: hooks,
        },
        asJson
      );
      return 0;
    }

    if (sub === 'check-prereqs') {
      const paths = resolveFeaturePaths({
        feature: args.feature,
        pin: Boolean(args.pin),
        pinExplicit: true,
        rejectClosedPointer: true,
        includeTasks: Boolean(args['include-tasks']),
      });
      const hooks = args.stage ? loadExtensionHooks(args.stage) : undefined;
      if (args['paths-only']) {
        const payload = {
          REPO_ROOT: paths.REPO_ROOT,
          RESOLUTION_SOURCE: paths.RESOLUTION_SOURCE,
          BRANCH: paths.BRANCH,
          FEATURE_DIR: paths.FEATURE_DIR,
          FEATURE_REL: paths.FEATURE_REL,
          FEATURE_SPEC: paths.FEATURE_SPEC,
          IMPL_PLAN: paths.IMPL_PLAN,
          TASKS: paths.TASKS,
          REPOS_FILE: paths.REPOS_FILE,
        };
        if (hooks) payload.HOOKS = hooks;
        outputResult(payload, asJson);
        return 0;
      }
      if (!fs.existsSync(paths.FEATURE_SPEC)) {
        throw new Error(`spec.md not found in ${paths.FEATURE_DIR}. Run /speckit-specify first.`);
      }
      if (!fs.existsSync(paths.IMPL_PLAN)) {
        throw new Error(`plan.md not found in ${paths.FEATURE_DIR}. Run /speckit-plan first.`);
      }
      // Implementation and convergence report task and plan errors together through their gates.
      if (args['require-tasks'] && !['implement', 'converge'].includes(args.stage) && !fs.existsSync(paths.TASKS)) {
        throw new Error(`tasks.md not found in ${paths.FEATURE_DIR}. Run /speckit-tasks first.`);
      }
      // Compact specs have no separate tasks step: implement generates tasks.md itself.
      const tasksMissing =
        args.stage === 'implement' &&
        !fs.existsSync(paths.TASKS) &&
        isCompactMode(specModeOf(fs.readFileSync(paths.FEATURE_SPEC, 'utf8')));
      let warnings = [];
      if (args.stage === 'implement' || args.stage === 'converge') {
        warnings = enforceGate(paths, args.stage, { allowMissingTasks: tasksMissing });
      }
      if (args.stage === 'analyze') {
        // Analysis is read-only and exists to report these errors, so it is not blocked by them.
        warnings = validateStage(paths, 'tasks', { allowLegacyDocBiz: true }).warnings;
      }
      const payload = {
        ACTIVE_FEATURE_DIRECTORY: paths.FEATURE_REL,
        RESOLUTION_SOURCE: paths.RESOLUTION_SOURCE,
        WARNINGS: warnings,
        TASKS_MISSING: tasksMissing,
        FEATURE_DIR: paths.FEATURE_DIR,
        FEATURE_SPEC: paths.FEATURE_SPEC,
        IMPL_PLAN: paths.IMPL_PLAN,
        TASKS: paths.TASKS,
        REPOS_FILE: paths.REPOS_FILE,
        AVAILABLE_DOCS: paths.AVAILABLE_DOCS,
        CHECKLISTS: scanChecklists(paths.CHECKLISTS_DIR),
      };
      if (hooks) payload.HOOKS = hooks;
      outputResult(payload, asJson);
      return 0;
    }

    if (sub === 'setup-plan') {
      const paths = resolveFeaturePaths({ feature: args.feature, pin: Boolean(args.pin), pinExplicit: true, rejectClosedPointer: true });
      if (!fs.existsSync(paths.FEATURE_SPEC)) {
        throw new Error(`spec.md not found in ${paths.FEATURE_DIR}. Run /speckit-specify first.`);
      }
      const specText = fs.readFileSync(paths.FEATURE_SPEC, 'utf8');
      const docBizStatus = getDocBizStatus(specText);
      if (isDocBizPending(docBizStatus)) {
        console.error(`ERROR: Documentation Impact Gate in spec.md §20 is "${docBizStatus}". Run /speckit-docbiz before /speckit-plan.`);
        return 2;
      }
      const blockers = getSpecBlockers(paths, specText);
      const specCheck = validateStage(paths, 'specify');
      // Re-planning an older spec only warns about rules added after it was written.
      const isReplan = fs.existsSync(paths.IMPL_PLAN);
      if (!isReplan) blockers.push(...specCheck.errors.filter((error) => !blockers.includes(error)));
      if (blockers.length > 0) throw new Error(blockers.join('\nERROR: '));
      fs.mkdirSync(paths.FEATURE_DIR, { recursive: true });
      const specMode = specModeOf(specText);
      let copiedTemplate = false;
      if (!fs.existsSync(paths.IMPL_PLAN)) {
        const tpl = resolveTemplate(isCompactMode(specMode) ? 'plan-template-compact' : 'plan-template');
        if (!tpl) throw new Error('plan-template.md not found under .specify/templates/.');
        fs.copyFileSync(tpl, paths.IMPL_PLAN);
        copiedTemplate = true;
      }
      outputResult(
        {
          ACTIVE_FEATURE_DIRECTORY: paths.FEATURE_REL,
          RESOLUTION_SOURCE: paths.RESOLUTION_SOURCE,
          WARNINGS: isReplan ? [...specCheck.errors, ...specCheck.warnings] : specCheck.warnings,
          FEATURE_SPEC: paths.FEATURE_SPEC,
          IMPL_PLAN: paths.IMPL_PLAN,
          SPECS_DIR: paths.FEATURE_DIR,
          REPOS_FILE: paths.REPOS_FILE,
          REPOS_EXISTS: fs.existsSync(paths.REPOS_FILE),
          SPEC_MODE: specMode || 'Full',
          DOCBIZ_STATUS: docBizStatus,
          COPIED_TEMPLATE: copiedTemplate,
          BRANCH: paths.BRANCH,
          HOOKS: loadExtensionHooks('plan'),
        },
        asJson
      );
      return 0;
    }

    if (sub === 'setup-tasks') {
      const paths = resolveFeaturePaths({ feature: args.feature, pin: Boolean(args.pin), pinExplicit: true, rejectClosedPointer: true });
      if (!fs.existsSync(paths.FEATURE_SPEC)) {
        throw new Error(`spec.md not found in ${paths.FEATURE_DIR}. Run /speckit-specify first.`);
      }
      if (!fs.existsSync(paths.IMPL_PLAN)) {
        throw new Error(`plan.md not found in ${paths.FEATURE_DIR}. Run /speckit-plan first.`);
      }
      const compact = isCompactMode(specModeOf(fs.readFileSync(paths.FEATURE_SPEC, 'utf8')));
      const tpl = resolveTemplate(compact ? 'tasks-template-compact' : 'tasks-template');
      if (!tpl) throw new Error('tasks-template.md not found under .specify/templates/.');
      const warnings = enforceGate(paths, 'plan', { requireCurrentPlan: true });
      const planText = fs.readFileSync(paths.IMPL_PLAN, 'utf8');
      const readinessSec = extractSection(planText, /^Checklist sẵn sàng cho/i);
      const readiness = readinessSec ? countCheckboxes(readinessSec) : { total: 0, completed: 0, incomplete: 0, incompleteItems: [] };
      outputResult(
        {
          ACTIVE_FEATURE_DIRECTORY: paths.FEATURE_REL,
          RESOLUTION_SOURCE: paths.RESOLUTION_SOURCE,
          FEATURE_DIR: paths.FEATURE_DIR,
          TASKS_TEMPLATE: tpl,
          EXISTING_TASKS: describeExistingTasks(paths.TASKS),
          AVAILABLE_DOCS: paths.AVAILABLE_DOCS,
          PLAN_READINESS: readiness,
          WARNINGS: warnings,
          HOOKS: loadExtensionHooks('tasks'),
        },
        asJson
      );
      return 0;
    }

    if (sub === 'archive') {
      // Both flags are explicit so that a stored pointer can never archive the wrong feature.
      if (!args.feature || !args.reason) throw new Error('archive needs --feature <ref> and --reason "<text>".');
      const paths = resolveFeaturePaths({ feature: args.feature });
      if (!fs.existsSync(paths.FEATURE_SPEC)) throw new Error(`spec.md not found in ${paths.FEATURE_DIR}.`);
      const specText = fs.readFileSync(paths.FEATURE_SPEC, 'utf8');
      const current = statusOf(specText);
      const alreadyClosed = isClosedStatus(current);
      const status = alreadyClosed ? current : `Lưu trữ — ${args.reason.trim().replace(/\s+/g, ' ')}, ${isoDate(new Date())}`;
      if (!alreadyClosed) {
        const statusLine = /^(\*\*Trạng thái\*\*:[ \t]*)[^\r\n]*?([ \t]*\r?)$/m;
        if (!statusLine.test(specText)) throw new Error('spec.md has no **Trạng thái** line in its header to update.');
        fs.writeFileSync(paths.FEATURE_SPEC, specText.replace(statusLine, (_, label, end) => `${label}${status}${end}`), 'utf8');
      }
      outputResult({ STATUS: alreadyClosed ? 'ALREADY_CLOSED' : 'ARCHIVED', ACTIVE_FEATURE_DIRECTORY: paths.FEATURE_REL, SPEC_STATUS: status }, asJson);
      return 0;
    }

    if (sub === 'converge-state') {
      const paths = resolveFeaturePaths({ feature: args.feature });
      outputResult(convergeState(paths, { save: Boolean(args.save), reviewOnly: Boolean(args['review-only']) }), asJson);
      return 0;
    }

    if (sub === 'validate') {
      const stage = args.stage || 'specify';
      const paths = resolveFeaturePaths({ feature: args.feature });
      const res = validateStage(paths, stage, {
        verifyClosed: Boolean(args['verify-closed']),
        preClose: Boolean(args['pre-close']),
      });
      if (args.stamp && stage === 'plan' && res.ok) {
        stampHash(paths.IMPL_PLAN, 'spec-business-hash', getBusinessHash(fs.readFileSync(paths.FEATURE_SPEC, 'utf8')));
        res.warnings = res.warnings.filter((w) => !w.includes('sau khi lập plan'));
      }
      if (args.stamp && stage === 'tasks' && res.ok) {
        stampHash(paths.TASKS, 'plan-hash', getPlanHash(fs.readFileSync(paths.IMPL_PLAN, 'utf8')));
        res.warnings = res.warnings.filter((w) => !w.includes('sau khi sinh tasks'));
      }
      if (args['verify-closed'] && res.ok) res.info.uncommittedRepos = listUncommittedRepos(paths);
      if (asJson) {
        process.stdout.write(JSON.stringify(res) + '\n');
      } else {
        console.log(`[speckit-validate] Feature: ${res.info.ACTIVE_FEATURE_DIRECTORY} | Stage: ${stage} | Result: ${res.ok ? 'PASS' : 'FAIL'}`);
        for (const e of res.errors) console.error(`  ERROR: ${e}`);
        for (const w of res.warnings) console.warn(`  WARN: ${w}`);
        for (const { repo, files } of res.info.uncommittedRepos || []) {
          console.log(`  UNCOMMITTED: ${repo} (${files === null ? 'chưa xác định' : `${files} file`})`);
        }
      }
      return res.ok ? 0 : 1;
    }

    console.error('Usage: node scripts/speckit-cli.js <status|paths|hooks|check-prereqs|setup-specify|setup-plan|setup-tasks|converge-state|validate|archive> [options]');
    return 1;
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    return 1;
  }
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}

module.exports = { main, resolveFeaturePaths, resolveTemplate, loadExtensionHooks, countCheckboxes, scanChecklists, validateStage };
