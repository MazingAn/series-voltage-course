import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'acorn';

const defaultManifest = fileURLToPath(new URL('../../course/course.json', import.meta.url));
const defaultClassroom = fileURLToPath(new URL('../../frontend/classroom/', import.meta.url));
const voiceManifests = {narration: 'voice/manifest.json', feedback: 'guide-voice/manifest.json'};
const readJson = async path => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));

function requiredText(value, field) {
  assert(typeof value === 'string' && value.trim(), field + ' 需要非空文本');
}

function uniqueIds(rows, field) {
  assert(Array.isArray(rows) && rows.length > 0, field + ' 需要非空列表');
  const ids = new Set();
  for (const row of rows) {
    assert(typeof row.id === 'string' && /^[a-z][a-z0-9-]*$/.test(row.id), field + ' 含无效 id');
    assert(!ids.has(row.id), field + ' 重复 id：' + row.id);
    ids.add(row.id);
  }
  return ids;
}

function references(values, known, field) {
  assert(Array.isArray(values), field + ' 需要引用列表');
  assert.equal(new Set(values).size, values.length, field + ' 含重复引用');
  for (const id of values) assert(known.has(id), field + ' 找不到 ' + id);
}

// Read the existing classroom tables as data. This accepts no calls or expressions.
function staticValue(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'ArrayExpression') return node.elements.map(staticValue);
  if (node?.type === 'ObjectExpression') {
    return Object.fromEntries(node.properties.map(prop => {
      assert(prop.type === 'Property' && !prop.computed && prop.key.type === 'Identifier');
      return [prop.key.name, staticValue(prop.value)];
    }));
  }
  throw new Error('样课步骤、挑战及台词分组需使用静态声明，请检查适配器与课堂源码。');
}

async function classroomTable(directory, filename, name) {
  const source = await readFile(resolve(directory, filename), 'utf8');
  const module = parse(source, {ecmaVersion: 'latest', sourceType: 'module'});
  const tables = module.body.filter(item => item.type === 'VariableDeclaration');
  const table = tables.flatMap(item => item.declarations).find(item => item.id.name === name);
  assert(table, filename + ' 找不到 ' + name);
  return staticValue(table.init);
}

async function recordings(directory, relative, courseId) {
  const source = resolve(directory, relative);
  const manifest = await readJson(source);
  assert.equal(manifest.lesson, courseId, relative + ' 的 lesson 与课程 id 不符');
  const clips = uniqueIds(manifest.clips, relative);
  for (const clip of manifest.clips) {
    const label = relative + '#' + clip.id;
    requiredText(clip.text, label + '.text');
    assert(Number.isFinite(clip.duration) && clip.duration > 0, label + ' 的时长无效');
    assert(typeof clip.file === 'string' && /^[a-zA-Z0-9_-]+\.mp3$/.test(clip.file), label + ' 的文件名无效');
    if (relative === voiceManifests.narration) {
      // The classroom builder reads these source recordings by cue ID.
      assert.equal(clip.file, clip.id + '.mp3', label + ' 文件名与构建器使用的 id 不符');
    }
    const bytes = await readFile(resolve(dirname(source), clip.file));
    assert(bytes.length > 0 && bytes.length === clip.bytes, label + ' 的文件长度不符');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), clip.sha256, label + ' 的 SHA-256 不符');
  }
  return clips;
}

export async function checkCourse(manifestPath = defaultManifest, classroomDir = defaultClassroom) {
  const course = await readJson(manifestPath);
  const directory = dirname(manifestPath);
  assert.equal(course.schemaVersion, 1, '无法读取该 schemaVersion');
  assert.equal(course.adapter, 'series-voltage-v1', '未知课程适配器');
  assert.deepEqual(course.voiceManifests, voiceManifests, '配音入口须与样课离线构建器一致');
  uniqueIds([course], 'course');
  requiredText(course.title, 'title');
  const objectives = uniqueIds(course.objectives, 'objectives');
  uniqueIds(course.steps, 'steps');
  const challenges = uniqueIds(course.challenges, 'challenges');
  for (const goal of course.objectives) requiredText(goal.outcome, goal.id + '.outcome');
  for (const row of [...course.steps, ...course.challenges]) {
    requiredText(row.title, row.id + '.title');
    requiredText(row.evidence, row.id + '.evidence');
    references(row.objectiveIds, objectives, row.id + '.objectiveIds');
    assert(row.objectiveIds.length > 0, row.id + ' 需要学习目标');
  }
  assert.deepEqual(new Set(course.steps.flatMap(step => step.objectiveIds)), objectives, '存在未安排教学步骤的目标');
  for (const step of course.steps) references(step.challengeIds ?? [], challenges, step.id + '.challengeIds');
  assert.deepEqual(course.steps.flatMap(step => step.challengeIds ?? []), [...challenges], '挑战引用需按实际发生顺序覆盖各关');

  const [template, steps, games, sections, narration, feedback] = await Promise.all([
    readFile(resolve(classroomDir, 'lesson-template.html'), 'utf8'),
    classroomTable(classroomDir, 'lesson.js', 'stepNames'),
    classroomTable(classroomDir, 'challenge-game.js', 'names'),
    classroomTable(classroomDir, 'lesson-guide.js', 'sections'),
    recordings(directory, course.voiceManifests.narration, course.id),
    recordings(directory, course.voiceManifests.feedback, course.id)
  ]);
  assert.equal(template.match(/<h1\b[^>]*\bid=["']lesson-name["'][^>]*>([^<]*)<\/h1>/i)?.[1].trim(),
    course.title, '课程标题与学生页不一致');
  assert.deepEqual(course.steps.map(step => step.title), steps, '步骤标题或顺序与课堂不一致');
  assert.deepEqual(course.challenges.map(game => game.title), games, '挑战标题或顺序与成绩单不一致');
  assert.equal(new Set([...narration, ...feedback]).size, narration.size + feedback.size, '讲解与反馈 id 冲突');
  for (const [kind, ids, groups] of [['narration', narration, sections.lesson], ['feedback', feedback, sections.reaction]]) {
    for (const step of course.steps) references(step[kind], ids, step.id + '.' + kind);
    assert.deepEqual(new Set(course.steps.flatMap(step => step[kind])), ids, kind + ' 存在未分配的台词');
    const script = groups.flatMap(([, rows]) => rows.map(([id]) => id));
    references(script, ids, kind + ' 台词本');
    assert.deepEqual(new Set(script), ids, kind + ' 台词本与成品录音清单不一致');
  }
  return {id: course.id, steps: steps.length, challenges: games.length, narration: narration.size, feedback: feedback.size};
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const [manifestPath, classroomDir] = process.argv.slice(2).map(path => resolve(path));
    const summary = await checkCourse(manifestPath, classroomDir);
    console.log('%s 清单通过：%d 个步骤，%d 关挑战，%d 句讲解，%d 句反馈。',
      summary.id, summary.steps, summary.challenges, summary.narration, summary.feedback);
  } catch (error) {
    console.error('课程清单校验失败：' + error.message);
    process.exitCode = 1;
  }
}
