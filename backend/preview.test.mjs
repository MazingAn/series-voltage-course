import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createPreviewServer } from './preview.mjs';

test('课程预览按白名单提供只读课件和 API', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'series-voltage-preview-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const lessonFile = join(dir, 'index.html');
  const courseFile = join(dir, 'course.json');
  const lesson = '<h1>串联电压一定平分吗？</h1>';
  const course = '{"id":"series-voltage","title":"串联电压一定平分吗？"}';
  await Promise.all([writeFile(lessonFile, lesson), writeFile(courseFile, course)]);
  const server = createPreviewServer({lessonFile, courseFile});
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;

  for (const [path, type, content] of [
    ['/', 'text/html', lesson],
    ['/index.html', 'text/html', lesson],
    ['/串联电压一定平分吗.html?preview=1', 'text/html', lesson],
    ['/api/course', 'application/json', course],
    ['/api/health', 'application/json', '{"status":"ok"}']
  ]) {
    for (const method of ['GET', 'HEAD']) {
      const response = await fetch(base + path, {method});
      assert.equal(response.status, 200, method + ' ' + path);
      assert.equal(response.headers.get('Content-Type'), type + '; charset=utf-8');
      assert.equal(response.headers.get('Content-Length'), String(Buffer.byteLength(content)));
      assert.equal(await response.text(), method === 'GET' ? content : '');
    }
  }

  const refused = await fetch(base + '/api/course', {method: 'PUT', body: '{}'});
  assert.equal(refused.status, 405);
  assert.equal(refused.headers.get('Allow'), 'GET, HEAD');
  assert.equal(await (await fetch(base + '/api/course')).text(), course);
  for (const path of ['/backend/preview.mjs', '/course/course.json', '/api/%2e%2e%2fpackage.json']) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  assert.equal((await fetch(base + '/%ff')).status, 400);
  await rm(lessonFile);
  assert.equal((await fetch(base)).status, 503);
  assert.equal((await fetch(base + '/api/course')).status, 200);
});
