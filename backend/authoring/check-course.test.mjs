import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCourse } from './check-course.mjs';

const sample = fileURLToPath(new URL('../../course/', import.meta.url));
const classroom = fileURLToPath(new URL('../../frontend/classroom/', import.meta.url));

test('离线样课的清单能解析课堂结构与两套实际录音', async () => {
  assert.deepEqual(await checkCourse(), {
    id: 'series-voltage', steps: 6, challenges: 4, narration: 17, feedback: 20
  });
});

test('拒绝步骤或题序漂移、悬空反馈和被替换的音频', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'series-voltage-course-check-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  await Promise.all(['voice', 'guide-voice']
    .map(name => cp(join(sample, name), join(dir, name), {recursive: true})));
  const original = JSON.parse(await readFile(join(sample, 'course.json'), 'utf8'));
  const manifest = join(dir, 'course.json');
  for (const [field, expected] of [['steps', /步骤标题或顺序/], ['challenges', /挑战标题或顺序/]]) {
    const course = structuredClone(original);
    // Reorder in both authoring references so only the real classroom can expose the drift.
    [course[field][0], course[field][1]] = [course[field][1], course[field][0]];
    if (field === 'challenges') course.steps.at(-1).challengeIds = course.challenges.map(item => item.id);
    await writeFile(manifest, JSON.stringify(course));
    await assert.rejects(checkCourse(manifest), expected);
  }
  const course = structuredClone(original);
  course.steps[0].feedback.push('missing-line');
  await writeFile(manifest, JSON.stringify(course));
  await assert.rejects(checkCourse(manifest), /locate.feedback 找不到 missing-line/);

  await writeFile(manifest, JSON.stringify(original));
  const path = join(dir, 'guide-voice', 'ends-ok.mp3');
  const audio = await readFile(path);
  audio[0] ^= 1;
  await writeFile(path, audio);
  await assert.rejects(checkCourse(manifest), /ends-ok 的 SHA-256 不符/);
});

test('校验器读取指定的课堂源码', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'series-voltage-classroom-check-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  await Promise.all(['lesson.js', 'challenge-game.js', 'lesson-guide.js']
    .map(name => cp(join(classroom, name), join(dir, name))));
  await writeFile(join(dir, 'lesson-template.html'), '<h1 id="lesson-name">另一个课题</h1>');
  await assert.rejects(checkCourse(join(sample, 'course.json'), dir), /课程标题与学生页不一致/);
});
