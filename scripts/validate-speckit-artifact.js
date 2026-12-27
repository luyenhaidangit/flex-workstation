#!/usr/bin/env node
// validate-speckit-artifact.js
// Pure deterministic validation rules for Speckit feature artifacts
// (spec.md, plan.md, tasks.md, checklists/*.md, repos.md).

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parseTasks, analyzeTaskDependencies } = require('./speckit-task-list');

const STAGES = ['specify', 'plan', 'tasks', 'implement', 'converge'];
const TASK_SOFT_LIMIT = 40;
const COMPACT_SOFT_LIMITS = { spec: 10000, plan: 14000, tasks: 10000 };
const COMPACT_MAX_EDIT_REPOS = 2;
const DESIGN_SPEC_SECTIONS = Array.from({ length: 17 }, (_, i) => i + 1);
const REQUIRED_REVIEW_IDS = Array.from({ length: 6 }, (_, i) => `CHK00${i + 1}`);
// Bracket tokens in templates that are real syntax, not placeholders to fill in.
const TEMPLATE_SYNTAX = /^\[(.{0,2}|US\d+|US#\??|OPS|Blocker|Medium|(NEEDS CLARIFICATION|CẦN LÀM RÕ).*)\]$/;

function stripCodeFences(markdown) {
  return markdown.replace(/```[\s\S]*?```/g, '');
}

function stripChecklistSection(markdown) {
  const lines = markdown.split(/\r?\n/);
  const out = [];
  let skipping = false;
  for (const line of lines) {
    if (/^##\s+Checklist chất lượng trước khi implement\b/i.test(line)) {
      skipping = true;
      continue;
    }
    if (skipping && /^##\s+/.test(line)) {
      skipping = false;
    }
    if (!skipping) out.push(line);
  }
  return out.join('\n');
}

function extractFilePaths(text) {
  const found = new Set();
  for (const m of text.matchAll(/`([^`\s]+\.[a-z0-9]{1,8})`/gi)) {
    found.add(m[1].replace(/\\/g, '/'));
  }
  const withoutBackticks = text.replace(/`[^`]*`/g, ' ');
  for (const m of withoutBackticks.matchAll(/(?:^|[\s(,])(?!(?:https?|ftp):\/\/)([A-Za-z0-9_.\-]+(?:\/[A-Za-z0-9_.\-]+)+\.[a-zA-Z0-9]{1,8})\b/g)) {
    found.add(m[1].replace(/\\/g, '/'));
  }
  return Array.from(found);
}

function countCheckboxes(markdown) {
  const cleaned = stripCodeFences(markdown);
  let total = 0;
  let completed = 0;
  let incomplete = 0;
  const incompleteItems = [];
  for (const line of cleaned.split(/\r?\n/)) {
    const m = line.match(/^\s*-\s*\[([ xX])\]\s*(.+)$/);
    if (!m) continue;
    total++;
    if (m[1].toLowerCase() === 'x') {
      completed++;
    } else {
      incomplete++;
      incompleteItems.push(m[2].trim());
    }
  }
  return { total, completed, incomplete, incompleteItems };
}

function requirementsReviewIssues(prose, counts) {
  if (counts.total === 0) return ['không có mục kiểm tra'];
  const criteria = extractSection(prose, /^Tiêu chí cần phán đoán$/i);
  // Older checklists have their own sections and retain their reviewed items.
  if (criteria === null && !/^\*\*Tổng số item\*\*:[ \t]*6\b/m.test(prose)) return [];
  const items = [...(criteria || '').matchAll(/^\s*-\s*\[([ xX])\]\s+(CHK\d+)\b([^\r\n]*)/gm)];
  return REQUIRED_REVIEW_IDS.flatMap((id) => {
    const matches = items.filter((item) => item[2] === id);
    if (matches.length !== 1) return [matches.length === 0 ? `thiếu ${id}` : `trùng ${id}`];
    const [, tick, , text] = matches[0];
    const states = [...text.matchAll(/\[Status:\s*([^\]]+)\]/gi)];
    const expected = tick === ' '
      ? /^(Fail|Chưa kiểm)$/i
      : /^(Pass|Không áp dụng|Fail \(ngoại lệ đã phê duyệt\))$/i;
    return states.length === 1 && expected.test(states[0][1].trim()) ? [] : [`${id} có Status không khớp checkbox`];
  });
}

function scanChecklists(checklistsDir) {
  if (!fs.existsSync(checklistsDir)) return [];
  const files = fs.readdirSync(checklistsDir).filter((f) => f.endsWith('.md')).sort();
  return files.map((file) => {
    const content = fs.readFileSync(path.join(checklistsDir, file), 'utf8');
    const prose = stripCodeFences(content).replace(/<!--[\s\S]*?-->/g, '');
    const counts = countCheckboxes(prose);
    const uninspectedCount = (prose.match(/\[Status:\s*Chưa kiểm\]/gi) || []).length;
    const metadata = extractSection(prose, /^Metadata$/i) || '';
    const roles = [...metadata.matchAll(/^\*\*Vai trò\*\*:[ \t]*([^\r\n]*)/gim)];
    const reviewIssues = file === 'requirements.md' ? requirementsReviewIssues(prose, counts) : [];
    return {
      file,
      total: counts.total,
      completed: counts.completed,
      incomplete: counts.incomplete,
      uninspectedCount,
      reviewIssues,
      openIds: counts.incompleteItems.map((item) => (item.match(/\bCHK\d+\b/) || [])[0]).filter(Boolean),
      advisory: file !== 'requirements.md' && roles.length === 1 && /^Tham khảo$/i.test(roles[0][1].trim()),
      status: counts.incomplete === 0 && uninspectedCount === 0 && reviewIssues.length === 0 ? 'PASS' : 'FAIL',
    };
  });
}

function extractSection(markdown, headingRegex) {
  const lines = markdown.split(/\r?\n/);
  let startIdx = -1;
  let level = 2;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(#{2,3})\s+(.+)$/);
    if (m && headingRegex.test(m[2].trim())) {
      startIdx = i + 1;
      level = m[1].length;
      break;
    }
  }
  if (startIdx < 0) return null;
  const collected = [];
  for (let i = startIdx; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,3})\s+/);
    if (m && m[1].length <= level) break;
    collected.push(lines[i]);
  }
  return collected.join('\n');
}

function getDocBizStatus(specText) {
  const sec20 = extractSection(specText, /^20\.\s*Đánh giá tác động tài liệu nghiệp vụ/i);
  if (!sec20) return 'MISSING';
  const m = sec20.match(/\*\*Trạng thái\*\*:\s*([^\r\n]+)/i);
  return m ? m[1].trim() : 'MISSING';
}

function isDocBizPending(status) {
  return /^(CHƯA ĐÁNH GIÁ|CẦN ĐÁNH GIÁ LẠI|MISSING)$/i.test(String(status || '').trim());
}

function getKnownChildRepos(repoRoot) {
  const wsFile = path.join(repoRoot, 'workstation.json');
  if (!fs.existsSync(wsFile)) return [];
  try {
    const ws = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
    if (!ws || !ws.repositories || !Array.isArray(ws.repositories.items)) return [];
    return ws.repositories.items.map((item) => item.name).filter(Boolean);
  } catch {
    return [];
  }
}

const findReferencedRepos = (repoRoot, text) => getKnownChildRepos(repoRoot).filter((repo) => text.includes(repo));

// Child repo -> scope group, read from the table that flex-repo-scope writes to repos.md.
function getRepoScope(paths) {
  const scope = new Map();
  if (!fs.existsSync(paths.REPOS_FILE)) return scope;
  const known = getKnownChildRepos(paths.REPO_ROOT);
  for (const line of fs.readFileSync(paths.REPOS_FILE, 'utf8').split(/\r?\n/)) {
    const cells = line.split('|').map((cell) => cell.replace(/[`*]/g, '').trim());
    const group = cells.find((cell) => /^(Edit|Read|Skip)$/.test(cell));
    if (!group) continue;
    for (const name of known) if (cells.includes(name)) scope.set(name, group);
  }
  return scope;
}

const getEditRepos = (paths) => [...getRepoScope(paths)].filter(([, group]) => group === 'Edit').map(([name]) => name).sort();

function stripNonContent(markdown) {
  return stripCodeFences(markdown.replace(/<!--[\s\S]*?-->/g, '')).replace(/`[^`\n]*`/g, '');
}

function findUnfilledPlaceholders(text, repoRoot, templateName) {
  const template = ['overrides', '.']
    .map((dir) => path.join(repoRoot, '.specify', 'templates', dir, `${templateName}.md`))
    .find((file) => fs.existsSync(file));
  if (!template) return [];
  const tokens = stripNonContent(fs.readFileSync(template, 'utf8')).match(/\[[^[\]\n]+\](?!\()/g) || [];
  const content = stripNonContent(text);
  return [...new Set(tokens)].filter((token) => !TEMPLATE_SYNTAX.test(token) && content.includes(token));
}

// Fingerprint of the spec sections that invalidate a plan when they change.
function getBusinessHash(specText) {
  const sections = DESIGN_SPEC_SECTIONS
    .map((n) => extractSection(specText, new RegExp(`^${n}\\.`)) || '')
    .map((section) => section.replace(/\s+/g, ' ').trim());
  return crypto.createHash('sha1').update(JSON.stringify(sections)).digest('hex').slice(0, 12);
}

// Fingerprint of the plan content that invalidates tasks.md when it changes. Ticks and
// stamps are progress, not design.
function getPlanHash(planText) {
  const content = planText.replace(/<!-- spec-business-hash: [0-9a-f]+ -->/g, '').replace(/\[[xX]\]/g, '[ ]');
  return crypto.createHash('sha1').update(content.replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 12);
}

// Commands sit in inline code, which the generic placeholder check skips on purpose.
const hasUnfilledCommand = (text) => /`\[command thật[^\]`]*\]`/.test(text);

// Requirement IDs declared in spec.md that tasks.md never mentions (deferred IDs
// count as mentioned when tasks.md lists them under "Yêu cầu hoãn").
function findUncoveredIds(specText, tasksText) {
  const declared = stripCodeFences(specText).matchAll(/\*\*((?:MVP|FR|BR|SEC|NFR|SC)-\d{3})\*\*/g);
  return [...new Set([...declared].map((m) => m[1]))].filter((id) => !new RegExp(`\\b${id}\\b`).test(tasksText));
}

// Open clarification markers. A marker without a question counts only outside inline
// code, where it would be a mention of the syntax.
function findOpenQuestions(specText) {
  const text = stripCodeFences(specText).replace(/<!--[\s\S]*?-->/g, '');
  return [
    ...(text.match(/\[(NEEDS CLARIFICATION|CẦN LÀM RÕ):\s*(?!\.\.\.)[^\]]+\]/gi) || []),
    ...(text.replace(/`[^`\n]*`/g, '').match(/\[(NEEDS CLARIFICATION|CẦN LÀM RÕ)\s*:?\s*\]/gi) || []),
  ];
}

function getChecklistBlockers(checklists) {
  const requirements = checklists.find((c) => c.file === 'requirements.md');
  if (!requirements || requirements.status === 'PASS') return [];
  const ids = requirements.openIds.length > 0 ? ` (${requirements.openIds.join(', ')})` : '';
  const review = requirements.reviewIssues.length > 0 ? ` ${requirements.reviewIssues.join(', ')}.` : '';
  return [
    `checklists/requirements.md còn ${requirements.incomplete} mục chưa đạt${ids}, ${requirements.uninspectedCount} mục chưa kiểm.${review} Chạy /speckit-clarify nếu do câu hỏi mở, /speckit-specify để sửa spec, hoặc ghi ngoại lệ được phê duyệt.`,
  ];
}

function openQuestionErrors(questions) {
  return questions.length > 0
    ? [`spec.md còn ${questions.length} câu hỏi chưa làm rõ: ${questions.join('; ')}. Chạy /speckit-clarify.`]
    : [];
}

// Reasons a spec is not ready for planning. Specs without a requirements checklist
// predate it and are not blocked here.
function getSpecBlockers(paths, specText) {
  return [...openQuestionErrors(findOpenQuestions(specText)), ...getChecklistBlockers(scanChecklists(paths.CHECKLISTS_DIR))];
}

function validateStage(paths, stage, options = {}) {
  const errors = [];
  const warnings = [];
  const info = { ACTIVE_FEATURE_DIRECTORY: paths.FEATURE_REL, stage };
  const checkPlaceholders = (label, text, templateName) => {
    for (const token of findUnfilledPlaceholders(text, paths.REPO_ROOT, templateName)) {
      const message = `${label} still contains unfilled template placeholder: ${token}`;
      if (!errors.some((e) => e.endsWith(token))) errors.push(message);
    }
  };

  if (!STAGES.includes(stage)) {
    errors.push(`Unknown stage "${stage}". Use one of: ${STAGES.join(', ')}.`);
    return { ok: false, errors, warnings, info };
  }

  if (!fs.existsSync(paths.FEATURE_SPEC)) {
    errors.push(`spec.md not found at ${paths.FEATURE_SPEC}. Run /speckit-specify first.`);
    return { ok: false, errors, warnings, info };
  }

  const specText = fs.readFileSync(paths.FEATURE_SPEC, 'utf8');
  const cleanedSpec = stripCodeFences(specText);
  const docBizStatus = getDocBizStatus(specText);
  info.docBizStatus = docBizStatus;
  const questions = findOpenQuestions(specText);
  errors.push(...openQuestionErrors(questions));
  const checklists = scanChecklists(paths.CHECKLISTS_DIR);
  const requirementsBlockers = getChecklistBlockers(checklists);
  const requirementsSink = stage === 'converge' && !options.preClose && !options.verifyClosed ? warnings : errors;
  requirementsSink.push(...requirementsBlockers);

  const trackMatch = specText.match(/\*\*Chế độ Spec\*\*:\s*([^\r\n]+)/i);
  info.specMode = trackMatch ? trackMatch[1].trim() : 'Full';

  const warnIfOversized = (kind, text) => {
    if (/^Compact\b/i.test(info.specMode) && text.length > COMPACT_SOFT_LIMITS[kind]) {
      warnings.push(`${kind}.md is ${text.length} characters; a Compact ${kind}.md should stay under ${COMPACT_SOFT_LIMITS[kind]}.`);
    }
  };

  if (stage === 'specify') {
    for (const token of [
      '[TÊN TÍNH NĂNG]',
      '[NNNNNN-ten-tinh-nang]',
      '[NGÀY]',
      '[Full / Compact]',
      '{{GIT_USER_NAME}}',
      '[Tóm tắt mong muốn người dùng trong 1-2 câu]',
    ]) {
      if (cleanedSpec.includes(token)) {
        errors.push(`spec.md still contains unfilled template token: ${token}`);
      }
    }
    checkPlaceholders('spec.md', specText, 'spec-template');
    checkPlaceholders('spec.md', specText, 'spec-template-compact');
    warnIfOversized('spec', specText);
    if (isDocBizPending(docBizStatus)) {
      errors.push(`spec.md §20 is "${docBizStatus}". Record CẦN CẬP NHẬT or KHÔNG CẦN CẬP NHẬT with its evidence.`);
    }
    if (!/^(Full|Compact)\b/i.test(info.specMode)) {
      warnings.push(`spec.md **Chế độ Spec** should be "Compact" or "Full" (found "${info.specMode}").`);
    }
    info.openClarifications = questions.length;
    if (questions.length > 3) {
      warnings.push(`spec.md has ${questions.length} clarification markers (limit is 3).`);
    }
    const missingSections = Array.from({ length: 20 }, (_, i) => i + 1).filter(
      (n) => !new RegExp(`^## ${n}\\.`, 'm').test(cleanedSpec)
    );
    if (missingSections.length > 0) {
      errors.push(`spec.md is missing section(s): ${missingSections.map((n) => `§${n}`).join(', ')}.`);
    }
    const untraced = (extractSection(cleanedSpec, /^7\./) || '')
      .split(/\r?\n/)
      .filter((line) => /^\s*-\s*\*\*FR-\d+\*\*/.test(line) && !/\b(US|AC)-\d+/.test(line));
    if (untraced.length > 0) {
      warnings.push(`${untraced.length} FR in spec.md §7 without a US/AC reference.`);
    }
    const reqChecklist = path.join(paths.CHECKLISTS_DIR, 'requirements.md');
    if (!fs.existsSync(reqChecklist)) {
      errors.push('Missing mandatory checklists/requirements.md.');
    }
    info.suggestedNextStep = questions.length > 0 ? '/speckit-clarify' : errors.length > 0 ? '/speckit-specify' : '/speckit-plan';
  }

  if (stage === 'plan' || stage === 'tasks' || stage === 'implement' || stage === 'converge') {
    if (isDocBizPending(docBizStatus)) {
      // Specs written before §20 existed only get a warning from the command gates.
      const sink = options.allowLegacyDocBiz && docBizStatus === 'MISSING' ? warnings : errors;
      sink.push(`Documentation Impact Gate in spec.md §20 is "${docBizStatus}". Run /speckit-docbiz before planning or downstream steps.`);
    }
    if (!fs.existsSync(paths.IMPL_PLAN)) {
      errors.push(`plan.md not found at ${paths.IMPL_PLAN}. Run /speckit-plan first.`);
      return { ok: errors.length === 0, errors, warnings, info };
    }
    const planText = fs.readFileSync(paths.IMPL_PLAN, 'utf8');
    const planMode = planText.match(/\*\*Chế độ Spec\*\*:\s*(Compact|Full)\b/i)?.[1];
    if (planMode && planMode.toLowerCase() !== info.specMode.toLowerCase()) {
      info.planModeChanged = true;
      errors.push('Chế độ Spec đã đổi so với plan.md. Chạy /speckit-plan để cập nhật thiết kế và artifact theo chế độ mới.');
    }
    const planned = planText.match(/<!-- spec-business-hash: ([0-9a-f]+) -->/);
    if (planned && planned[1] !== getBusinessHash(specText)) {
      info.specChangedAfterPlan = true;
      // Pre-close already checked the plan before the final spec reconciliation.
      const sink = (stage === 'plan' && !options.requireCurrentPlan) || options.verifyClosed ? warnings : errors;
      sink.push('Dấu vân tay spec.md §1–§17 đã đổi sau khi lập plan hoặc được tạo theo định dạng cũ. Chạy /speckit-plan để đối chiếu và xác nhận lại thiết kế.');
    }
    checkPlaceholders('plan.md', planText, 'plan-template');
    checkPlaceholders('plan.md', planText, 'plan-template-compact');
    warnIfOversized('plan', planText);
    const cleanedPlan = stripCodeFences(planText);
    for (const token of ['[TÍNH NĂNG]', '[NNNNNN-ten-tinh-nang]', '[NGÀY]', '[Full / Compact]']) {
      if (cleanedPlan.includes(token)) {
        errors.push(`plan.md still contains unfilled placeholder: ${token}`);
      }
    }
    if (hasUnfilledCommand(planText)) {
      errors.push('plan.md still contains an unfilled `[command thật]`. Replace it with the real validation command.');
    }
    if (planText.includes('# [XÓA NẾU KHÔNG DÙNG]')) {
      errors.push('plan.md still contains sample directory tree marker "# [XÓA NẾU KHÔNG DÙNG]". Replace with real project paths.');
    }
    if (/^Full\b/i.test(info.specMode)) {
      const available = new Set(paths.AVAILABLE_DOCS || []);
      const missingFullDocs = ['research.md', 'quickstart.md'].filter((doc) => !available.has(doc));
      if (missingFullDocs.length > 0) {
        warnings.push(`Spec mode is "Full" but Phase 0/1 artifact(s) are missing: ${missingFullDocs.join(', ')}. Generate them or switch **Chế độ Spec** to "Compact" if single-repo/simple.`);
      }
    }
    const referencedRepos = findReferencedRepos(paths.REPO_ROOT, planText);
    if (referencedRepos.length > 0 && !fs.existsSync(paths.REPOS_FILE)) {
      warnings.push(`plan.md references child repo(s) (${referencedRepos.join(', ')}) but ${paths.FEATURE_REL}/repos.md is missing. Run flex-repo-scope to record Edit/Read/Skip scope.`);
    }
    const editRepos = getEditRepos(paths);
    if (/^Compact\b/i.test(info.specMode) && editRepos.length > COMPACT_MAX_EDIT_REPOS) {
      info.compactScopeExceeded = true;
      errors.push(`Spec mode is "Compact" but repos.md marks ${editRepos.length} repos as Edit (${editRepos.join(', ')}); the limit is ${COMPACT_MAX_EDIT_REPOS}. Chạy /speckit-specify để chuyển sang Full hoặc tách phạm vi.`);
    }
    const readinessSec = extractSection(planText, /^Checklist sẵn sàng cho/i);
    if (readinessSec) {
      info.planReadiness = countCheckboxes(readinessSec);
    }
  }

  if (stage === 'implement' || stage === 'converge') {
    info.checklists = checklists;
    info.blockingChecklists = info.checklists.filter((c) => !c.advisory && c.status !== 'PASS');
    for (const c of info.blockingChecklists.filter((checklist) => checklist.file !== 'requirements.md')) {
      const details = `checklists/${c.file} còn ${c.incomplete} mục mở và ${c.uninspectedCount} mục chưa kiểm${c.openIds.length ? ` (${c.openIds.join(', ')})` : ''}.`;
      (stage === 'implement' || options.verifyClosed || options.preClose ? errors : warnings)
        .push(`${details} Xử lý checklist trước khi ${stage === 'implement' ? 'triển khai' : 'đóng feature'}.`);
    }
  }

  if (stage === 'tasks' || (stage === 'implement' && !options.allowMissingTasks) || stage === 'converge') {
    if (!fs.existsSync(paths.TASKS)) {
      errors.push(`tasks.md not found at ${paths.TASKS}. Run /speckit-tasks first.`);
      return { ok: errors.length === 0, errors, warnings, info };
    }
    const tasksText = fs.readFileSync(paths.TASKS, 'utf8');
    const bodyWithoutQualityChecklist = stripChecklistSection(stripCodeFences(tasksText)).replace(/`[^`]*`/g, '');
    for (const token of ['## Example Phases Only', 'TXXX', '[FeatureName]', '[Entity]', '[UseCaseName]']) {
      if (bodyWithoutQualityChecklist.includes(token)) {
        errors.push(`tasks.md still contains template/example placeholder: ${token}`);
      }
    }

    checkPlaceholders('tasks.md', stripChecklistSection(tasksText), 'tasks-template');
    checkPlaceholders('tasks.md', stripChecklistSection(tasksText), 'tasks-template-compact');
    if (stage === 'tasks') warnIfOversized('tasks', tasksText);
    const validationCommands = extractSection(tasksText, /^Validation Commands\b/i);
    if (!validationCommands || !validationCommands.replace(/<!--[\s\S]*?-->|^\s*-{3,}\s*$/gm, '').trim()) {
      errors.push('tasks.md has no "## Validation Commands". List the real commands, or "Không áp dụng — <lý do>".');
    } else if (hasUnfilledCommand(validationCommands)) {
      errors.push('tasks.md "Validation Commands" still contains an unfilled `[command thật]`.');
    }
    const tasksStamp = tasksText.match(/<!-- plan-hash: ([0-9a-f]+) -->/);
    if (tasksStamp && tasksStamp[1] !== getPlanHash(fs.readFileSync(paths.IMPL_PLAN, 'utf8'))) {
      info.planChangedAfterTasks = true;
      const sink = stage === 'tasks' ? warnings : errors;
      sink.push('plan.md đã đổi sau khi sinh tasks. Chạy /speckit-tasks để đối chiếu và cập nhật, giữ tiến độ đã ghi.');
    }

    const cleanedTasks = stripChecklistSection(stripCodeFences(tasksText));
    const taskLines = cleanedTasks.split(/\r?\n/).filter((l) => /^\s*-\s*\[[ xX]\]\s+T\d{3,}\b/.test(l));
    const seenIds = new Set();
    const parallelFilesByPhase = new Map();
    let currentPhase = 'root';
    for (const line of cleanedTasks.split(/\r?\n/)) {
      const phaseMatch = line.match(/^##\s+(.+)$/);
      if (phaseMatch) {
        currentPhase = phaseMatch[1].trim();
        continue;
      }
      const tm = line.match(/^\s*-\s*\[([ xX])\]\s+(T\d{3,})\b(.*)$/);
      if (!tm) continue;
      const id = tm[2];
      const rest = tm[3];
      if (seenIds.has(id)) {
        errors.push(`Duplicate task ID in tasks.md: ${id}`);
      }
      seenIds.add(id);

      if (/\[P\]/.test(rest)) {
        const pathMatches = extractFilePaths(rest);
        for (const cleanP of pathMatches) {
          const key = `${currentPhase}::${cleanP}`;
          if (parallelFilesByPhase.has(key)) {
            warnings.push(`Parallel [P] conflict in "${currentPhase}": ${parallelFilesByPhase.get(key)} and ${id} both touch ${cleanP}`);
          } else {
            parallelFilesByPhase.set(key, id);
          }
        }
      }
    }
    info.taskCounts = countCheckboxes(cleanedTasks);
    info.totalNumberedTasks = taskLines.length;
    const tasks = parseTasks(cleanedTasks);
    const idsOf = (matches) => tasks.filter(matches).map((task) => task.id);
    info.waivedTasks = idsOf((task) => task.waived);
    info.openOpsTasks = idsOf((task) => !task.done && task.ops);
    info.openCodeTasks = idsOf((task) => !task.done && !task.ops).length;
    const dependencies = analyzeTaskDependencies(tasks);
    errors.push(...dependencies.errors);
    info.blockedByOps = dependencies.blockedByOps;
    info.readyCode = dependencies.readyCode;
    info.readyOps = dependencies.readyOps;
    info.readyOpsPrerequisites = dependencies.readyOpsPrerequisites;
    info.opsWithoutEvidence = idsOf((task) => task.done && task.ops && !task.waived &&
      !/\[Bằng chứng:[ \t]*[^\s,\]][^\]\r\n]*,[ \t]*\d{4}-\d{2}-\d{2}[ \t]*\]/i.test(task.text));
    const malformedWaivers = idsOf((task) => task.malformedWaiver);
    if (malformedWaivers.length > 0) {
      errors.push(`Malformed waiver on ${malformedWaivers.join(', ')}. Use [Miễn: <lý do>, <người duyệt>, <YYYY-MM-DD>], and only on the user's decision.`);
    }
    if (info.blockedByOps.length > 0) {
      warnings.push(`Code task(s) waiting for an [OPS] task: ${info.blockedByOps.join(', ')}. Move the dependent edit into the [OPS] task, or run "status --ops" to see what unblocks them.`);
    }
    if (info.waivedTasks.length > 0) {
      warnings.push(`${info.waivedTasks.length} task(s) closed by waiver, not verified: ${info.waivedTasks.join(', ')}.`);
    }
    if (taskLines.length > TASK_SOFT_LIMIT && stage === 'tasks') {
      warnings.push(`tasks.md has ${taskLines.length} tasks (over ${TASK_SOFT_LIMIT}). Consider splitting the feature, or run /speckit-implement per user story.`);
    }
    const uncovered = findUncoveredIds(specText, tasksText);
    const reportUncovered = (ids, sink) => {
      if (ids.length > 0) {
        sink.push(`Requirement ID(s) in spec.md with no task in tasks.md: ${ids.join(', ')}. Add tasks or list them under "Yêu cầu hoãn".`);
      }
    };
    // SC can be a post-launch KPI with no buildable work, so it never blocks closing.
    reportUncovered(uncovered.filter((id) => id.startsWith('SC-')), warnings);
    reportUncovered(uncovered.filter((id) => !id.startsWith('SC-')), options.preClose || options.verifyClosed ? errors : warnings);
  }

  if (stage === 'converge' && (options.verifyClosed || options.preClose)) {
    if (info.opsWithoutEvidence.length > 0) {
      const sink = options.preClose ? errors : warnings;
      sink.push(`Task [OPS] thiếu bằng chứng theo định dạng hiện tại: ${info.opsWithoutEvidence.join(', ')}. Ghi [Bằng chứng: <kết quả>, <YYYY-MM-DD>] vào dòng task hoặc ghi ngoại lệ đã duyệt.`);
    }
    if (info.taskCounts && info.taskCounts.incomplete > 0) {
      errors.push(`Cannot close feature: ${info.taskCounts.incomplete} task(s) remain unchecked in tasks.md.`);
    }
    if (/^CẦN CẬP NHẬT$/i.test(docBizStatus)) {
      errors.push('Cannot close feature: business documentation is still pending (§20 "CẦN CẬP NHẬT"). Run /speckit-docbiz.');
    }
    if (options.preClose) return { ok: errors.length === 0, errors, warnings, info };
    const statusMatch = specText.match(/\*\*Trạng thái\*\*:\s*([^\r\n]+)/);
    const reconcileMatch = specText.match(/\*\*Ngày reconcile cuối\*\*:\s*([^\r\n]+)/);
    const statusVal = statusMatch ? statusMatch[1].trim() : '';
    const reconcileVal = reconcileMatch ? reconcileMatch[1].trim() : '';
    if (statusVal !== 'Hoàn thành') {
      errors.push(`spec.md **Trạng thái** must be "Hoàn thành" after convergence closeout (found "${statusVal || 'missing'}").`);
    }
    if (reconcileVal && reconcileVal !== 'Chưa reconcile' && !/kiểm thử:\s*pass\b/i.test(reconcileVal)) {
      errors.push('spec.md **Ngày reconcile cuối** must end with "; kiểm thử: pass", recorded after the Validation Commands passed.');
    }
    if (!reconcileVal || reconcileVal === 'Chưa reconcile') {
      errors.push(`spec.md **Ngày reconcile cuối** must record reconciliation date & result (found "${reconcileVal || 'missing'}").`);
    }
  }

  return { ok: errors.length === 0, errors, warnings, info };
}

module.exports = {
  stripCodeFences,
  stripChecklistSection,
  extractFilePaths,
  countCheckboxes,
  scanChecklists,
  extractSection,
  getDocBizStatus,
  isDocBizPending,
  getBusinessHash,
  getPlanHash,
  getSpecBlockers,
  findOpenQuestions,
  findReferencedRepos,
  getRepoScope,
  getEditRepos,
  validateStage,
};
