#!/usr/bin/env node
// validate-skills.js
// Checks flex-* skills under .agents/skills/ against the house style documented
// in .agents/skills/flex-skill-creator/references/flex-workspace-spec.md.
//
// Usage:
//   node scripts/validate-skills.js              # validate every skill
//   node scripts/validate-skills.js <skill-name> # validate one skill
//
// Exit code: 1 if any skill has an ERROR-level issue, 0 otherwise (warnings
// never fail the run — this mirrors the "observed house style, not a rigid
// spec" stance in flex-workspace-spec.md).

'use strict';

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const SKILLS_DIR = path.join(REPO_ROOT, '.agents', 'skills');
const ROUTING_TABLE_FILE = path.join(SKILLS_DIR, 'flex-using-agent-skills', 'SKILL.md');

// Meta/routing skills whose real shape doesn't fit the house section set —
// documented exemptions, not silent ones. Add an entry here (with a reason)
// the same way a skill's own SKILL.md would call out a deviation.
const SECTION_EXEMPT_SKILLS = {
  'flex-skill-creator': 'meta-skill for creating other skills; uses its own lifecycle-shaped sections',
  'flex-using-agent-skills': 'routing skill; uses a routing-table shape instead of the engineering-skill sections',
};

const REQUIRED_SECTIONS = ['## Overview', '## When to Use', '## Common Rationalizations', '## Red Flags', '## Verification'];
const USE_WHEN_PATTERN = /\buse (when|during|before|after)\b/i;
const DESCRIPTION_SOFT_LIMIT = 1024;
const LINE_SOFT_LIMIT = 400;
const NAME_MAX_LENGTH = 64;
const KEBAB_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const XML_TAG_PATTERN = /<\/?[a-zA-Z][^>]*>/;
// agents/ holds harness metadata (e.g. openai.yaml), so it is link-checked but not orphan-checked.
const RESOURCE_DIRS = ['references', 'scripts', 'assets'];
const RESOURCE_PATH_PATTERN = /(?<![\w./-])(references|scripts|assets|agents)\/[A-Za-z0-9_./-]*[A-Za-z0-9_]\.[A-Za-z0-9]+/g;

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fm = match[1];
  const nameMatch = fm.match(/^name:\s*(.*)$/m);
  const descMatch = fm.match(/^description:\s*(.*)$/m);
  // description may be a plain one-liner or start a folded/quoted block —
  // for the length/content checks we only need the raw remainder of fm
  // after "description:", which covers both cases well enough to check for
  // a "Use when" clause and to measure rough length.
  const descRestMatch = fm.match(/^description:\s*([\s\S]*)$/m);
  return {
    name: nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, '') : null,
    descriptionFirstLine: descMatch ? descMatch[1].trim() : null,
    descriptionFull: descRestMatch ? descRestMatch[1].trim() : null,
  };
}

/**
 * Validate one skill's SKILL.md content against the house style.
 * @param {string} dirName - the skill's directory name (source of truth for `name:`)
 * @param {string} content - the full SKILL.md text (current or proposed)
 * @param {string} [routingTableText] - flex-using-agent-skills/SKILL.md content, for the routing check
 * @returns {{errors: string[], warnings: string[]}}
 */
function checkSkill(dirName, content, routingTableText) {
  const errors = [];
  const warnings = [];
  const isHouseStyle = dirName.startsWith('flex-');
  const isSpeckitSkill = dirName.startsWith('speckit-');
  const lineCount = content.split(/\r?\n/).length;

  if ((isHouseStyle || isSpeckitSkill) && lineCount > LINE_SOFT_LIMIT) {
    warnings.push(`SKILL.md is ${lineCount} lines, above the ~${LINE_SOFT_LIMIT}-line progressive-disclosure guideline.`);
  }

  const fm = parseFrontmatter(content);
  if (!fm) {
    errors.push('Missing or malformed YAML frontmatter (expected a --- name/description block at the top of the file).');
    return { errors, warnings };
  }

  if (!fm.name) {
    errors.push('Frontmatter is missing a `name:` field.');
  } else if (fm.name !== dirName) {
    errors.push(`\`name:\` frontmatter ("${fm.name}") does not match the directory name ("${dirName}").`);
  } else if (!KEBAB_NAME_PATTERN.test(fm.name) || fm.name.length > NAME_MAX_LENGTH) {
    errors.push(`\`name:\` ("${fm.name}") must be lowercase kebab-case (letters, digits, hyphens) and at most ${NAME_MAX_LENGTH} characters.`);
  }

  if (!fm.descriptionFull) {
    errors.push('Frontmatter is missing a `description:` field.');
  } else {
    if (XML_TAG_PATTERN.test(fm.descriptionFull)) {
      errors.push('`description:` must not contain XML/HTML tags — it is injected into the system prompt.');
    }
    if (isHouseStyle && !USE_WHEN_PATTERN.test(fm.descriptionFull)) {
      warnings.push('`description:` has no literal "Use when/during/before/after ..." clause (house style for flex-* skills).');
    }
    if (fm.descriptionFull.length > DESCRIPTION_SOFT_LIMIT) {
      warnings.push(`\`description:\` is ${fm.descriptionFull.length} characters, above the ${DESCRIPTION_SOFT_LIMIT}-character range observed across this repo's flex-* skills.`);
    }
  }

  if (isHouseStyle && !SECTION_EXEMPT_SKILLS[dirName]) {
    const missing = REQUIRED_SECTIONS.filter((h) => !content.includes(h));
    if (missing.length > 0) {
      warnings.push(`Missing house section(s): ${missing.join(', ')} (or an equivalent heading serving the same purpose — see flex-workspace-spec.md).`);
    }
  }

  if ((isHouseStyle || isSpeckitSkill) && dirName !== 'flex-using-agent-skills' && routingTableText) {
    const inRoutingTable = routingTableText.includes(`\`${dirName}\``);
    if (!inRoutingTable) {
      warnings.push(`Not found in flex-using-agent-skills's routing table — the skill may be invisible under this workspace's mandatory routing rule.`);
    }
  }

  if (isSpeckitSkill) {
    if (!content.includes('HARD STOP')) {
      errors.push('Speckit skill is missing mandatory `HARD STOP` gate instruction.');
    }
    if (dirName !== 'speckit-constitution' && !content.includes('ACTIVE_FEATURE_DIRECTORY')) {
      warnings.push('Feature-scoped Speckit skill should report `ACTIVE_FEATURE_DIRECTORY` in its Completion Report.');
    }
  }

  return { errors, warnings };
}

function listFilesRecursive(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFilesRecursive(full));
    else out.push(full);
  }
  return out;
}

/**
 * Filesystem-level checks for one skill: dead links from SKILL.md to bundled
 * resources and orphan files in references/scripts/assets/agents. A path counts
 * as dead only if it resolves neither inside the skill directory nor from the
 * repo root (SKILL.md legitimately mentions root commands like
 * `scripts/validate-skills.js`).
 * @param {string} dirName
 * @param {string} content - SKILL.md text
 * @param {string} [skillDir] - defaults to the skill's directory under SKILLS_DIR
 * @param {string} [repoRoot]
 * @returns {{errors: string[], warnings: string[]}}
 */
function checkSkillFiles(dirName, content, skillDir = path.join(SKILLS_DIR, dirName), repoRoot = REPO_ROOT) {
  const errors = [];
  const warnings = [];
  const referenced = new Set();

  for (const m of content.matchAll(RESOURCE_PATH_PATTERN)) {
    const rel = m[0];
    referenced.add(rel);
    if (!fs.existsSync(path.join(skillDir, rel)) && !fs.existsSync(path.join(repoRoot, rel))) {
      errors.push(`Dead link: SKILL.md references \`${rel}\`, which exists neither in the skill directory nor at the repo root.`);
    }
  }

  const bodyText = content;
  for (const sub of RESOURCE_DIRS) {
    const subDir = path.join(skillDir, sub);
    if (!fs.existsSync(subDir)) continue;
    for (const file of listFilesRecursive(subDir)) {
      const rel = path.relative(skillDir, file).split(path.sep).join('/');
      if (!bodyText.includes(rel)) {
        warnings.push(`Orphan resource: \`${rel}\` is never referenced from SKILL.md (state when to read or run it, or delete it).`);
      }
    }
  }
  return { errors, warnings };
}

const STANDALONE_CELL_PATTERN = /^`([a-z][a-z0-9]*(?:-[a-z0-9]+)+)`$/;

/**
 * Cross-check flex-using-agent-skills's routing table against the actual
 * catalog: every skill name that appears as its own table cell (the "Primary
 * skill" / lifecycle column — not a skill name mentioned inline in prose,
 * like the `flex-microfrontend` *repo* referenced as an example artifact)
 * must still exist as a directory under .agents/skills/, so a rename or
 * deletion that skips flex-skill-creator's "Consolidating or retiring a
 * skill" step gets caught instead of silently going stale.
 * @param {string} routingTableText
 * @param {string[]} existingDirs
 * @returns {string[]} warnings
 */
function checkRoutingTableDrift(routingTableText, existingDirs) {
  if (!routingTableText) return [];
  const existingSet = new Set(existingDirs);
  const mentioned = new Set();
  for (const line of routingTableText.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) continue;
    for (const cell of line.split('|')) {
      const m = cell.trim().match(STANDALONE_CELL_PATTERN);
      if (m) mentioned.add(m[1]);
    }
  }
  const warnings = [];
  for (const name of mentioned) {
    if (!existingSet.has(name)) {
      warnings.push(`Routing table references \`${name}\` as a standalone skill cell, but it is not an installed skill directory under .agents/skills/ — stale or misspelled reference.`);
    }
  }
  return warnings;
}

function listSkillDirs() {
  return fs
    .readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

function main() {
  const only = process.argv[2];
  const allDirs = listSkillDirs();
  const dirs = only ? [only] : allDirs;
  const routingTableText = fs.existsSync(ROUTING_TABLE_FILE) ? fs.readFileSync(ROUTING_TABLE_FILE, 'utf8') : null;

  let hadError = false;
  let hadWarning = false;

  for (const dirName of dirs) {
    const skillFile = path.join(SKILLS_DIR, dirName, 'SKILL.md');
    if (!fs.existsSync(skillFile)) {
      console.error(`[${dirName}] SKILL.md not found at ${skillFile}`);
      hadError = true;
      continue;
    }
    const content = fs.readFileSync(skillFile, 'utf8');
    const { errors, warnings } = checkSkill(dirName, content, routingTableText);
    const fileChecks = checkSkillFiles(dirName, content);
    errors.push(...fileChecks.errors);
    warnings.push(...fileChecks.warnings);

    if (errors.length === 0 && warnings.length === 0) {
      console.log(`[${dirName}] OK`);
      continue;
    }
    for (const e of errors) {
      console.error(`[${dirName}] ERROR: ${e}`);
      hadError = true;
    }
    for (const w of warnings) {
      console.warn(`[${dirName}] WARN: ${w}`);
      hadWarning = true;
    }
  }

  for (const w of checkRoutingTableDrift(routingTableText, allDirs)) {
    console.warn(`[routing-table] WARN: ${w}`);
    hadWarning = true;
  }

  if (!hadError && !hadWarning) {
    console.log('\nAll skills pass.');
  } else {
    console.log(`\n${hadError ? 'FAILED' : 'Passed with warnings'} — errors block, warnings are advisory (see flex-workspace-spec.md).`);
  }

  process.exit(hadError ? 1 : 0);
}

if (require.main === module) {
  main();
}

module.exports = { checkSkill, checkSkillFiles,checkRoutingTableDrift, parseFrontmatter, listSkillDirs, SECTION_EXEMPT_SKILLS, SKILLS_DIR, ROUTING_TABLE_FILE };
