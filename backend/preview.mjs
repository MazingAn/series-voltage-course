import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function createPreviewServer({
  lessonFile = new URL('../dist/index.html', import.meta.url),
  courseFile = new URL('../course/course.json', import.meta.url)
} = {}) {
  const json = 'application/json; charset=utf-8';
  const lesson = { file: lessonFile, type: 'text/html; charset=utf-8' };
  const routes = new Map([
    ['/', lesson],
    ['/index.html', lesson],
    ['/串联电压一定平分吗.html', lesson],
    ['/api/course', { file: courseFile, type: json }],
    ['/api/health', { body: Buffer.from(JSON.stringify({status: 'ok'})), type: json }]
  ]);

  return createServer(async (request, response) => {
    let path;
    try {
      path = decodeURIComponent(request.url.split('?', 1)[0]);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const route = routes.get(path);
    if (!route) {
      response.writeHead(404).end();
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, {Allow: 'GET, HEAD'}).end();
      return;
    }
    try {
      let body = route.body;
      if (route.file && request.method === 'GET') body = await readFile(route.file);
      const size = body ? body.byteLength : (await stat(route.file)).size;
      response.writeHead(200, {
        'Content-Type': route.type,
        'Content-Length': size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      }).end(request.method === 'GET' ? body : undefined);
    } catch {
      const message = route === lesson ? '请在项目根目录运行 npm run build 生成课件。' : '读取课程清单失败。';
      response.writeHead(503, {'Content-Type': 'text/plain; charset=utf-8'}).end(message);
    }
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const server = createPreviewServer();
  server.listen(Number(process.argv[2] ?? 8137), '127.0.0.1', () => {
    console.log('串联电压实验课 http://127.0.0.1:' + server.address().port + '/');
  });
}
