// speckit-args.js
// Command-line contract of speckit-cli.js: which flags each subcommand accepts.
// A misspelled flag must fail instead of silently skipping the check it asked for.

'use strict';

const STAGES = ['specify', 'clarify', 'checklist', 'plan', 'tasks', 'analyze', 'taskstoissues', 'implement', 'converge', 'constitution'];
const MODES = ['Compact', 'Full'];

const VALUE_FLAGS = new Set(['feature', 'stage', 'short-name', 'mode', 'reason']);
const COMMAND_FLAGS = {
  paths: ['feature', 'pin', 'update-shared', 'json'],
  hooks: ['stage', 'json'],
  'check-prereqs': ['feature', 'stage', 'require-tasks', 'include-tasks', 'paths-only', 'pin', 'json'],
  'setup-specify': ['short-name', 'mode', 'feature', 'allow-duplicate', 'json'],
  'setup-plan': ['feature', 'pin', 'json'],
  'setup-tasks': ['feature', 'pin', 'json'],
  validate: ['feature', 'stage', 'stamp', 'pre-close', 'verify-closed', 'json'],
  'converge-state': ['feature', 'save', 'review-only', 'json'],
  archive: ['feature', 'reason', 'json'],
  status: ['all', 'ops', 'feature', 'json'],
};

const oneOf = (flag, value, allowed) => {
  const match = allowed.find((item) => item.toLowerCase() === value.toLowerCase());
  if (!match) throw new Error(`Invalid --${flag} "${value}". Use one of: ${allowed.join(', ')}.`);
  return match;
};

// Returns { command, ...flags }. An unknown command is left for the caller to report.
function parseArgs(argv) {
  const [command, ...rest] = argv;
  const allowed = COMMAND_FLAGS[command];
  const args = { command };
  if (!allowed) return args;

  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i].startsWith('--') ? rest[i].slice(2) : null;
    if (!flag || !allowed.includes(flag)) {
      throw new Error(`Unknown argument "${rest[i]}" for "${command}". Valid flags: ${allowed.map((name) => `--${name}`).join(', ')}.`);
    }
    if (!VALUE_FLAGS.has(flag)) {
      args[flag] = true;
      continue;
    }
    const value = rest[++i];
    if (!value || !value.trim() || value.startsWith('--')) throw new Error(`Missing value for --${flag}.`);
    args[flag] = value;
  }

  if (args.mode) args.mode = oneOf('mode', args.mode, MODES);
  if (args.stage) args.stage = oneOf('stage', args.stage, STAGES);
  if ((args['pre-close'] || args['verify-closed']) && args.stage !== 'converge') {
    throw new Error('--pre-close and --verify-closed need --stage converge.');
  }
  if (args['review-only'] && !args.save) throw new Error('--review-only needs --save.');
  return args;
}

module.exports = { parseArgs };
