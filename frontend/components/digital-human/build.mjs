import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const file = name => new URL(name, import.meta.url);
const [template, sampleJson, audio, voiceNotice, modelLicense, serviceJson] = await Promise.all([
  readFile(file('example/demo.html'), 'utf8'),
  readFile(file('example/teacher.json'), 'utf8'),
  readFile(file('example/teacher.mp3')),
  readFile(file('example/NOTICE.txt'), 'utf8'),
  readFile(file('example/MODEL-LICENSE.txt'), 'utf8'),
  readFile(file('../../../backend/voice/service.json'), 'utf8')
]);
const sample = JSON.parse(sampleJson.replace(/^\uFEFF/,''));
if (createHash('sha256').update(audio).digest('hex') !== sample.sha256) throw new Error('课内样音校验失败');
const clip = {text:sample.text, src:'data:audio/mpeg;base64,' + audio.toString('base64')};
await mkdir(file('dist/'), {recursive:true});
await build({
  entryPoints:[fileURLToPath(file('index.js'))], outfile:fileURLToPath(file('dist/digital-human.js')),
  bundle:true, format:'iife', globalName:'PhysicalTeachDigitalHuman', charset:'utf8',
  minify:true, target:'es2022', loader:{'.webp':'dataurl'}
});
const demo = template.replace('{VOICE_PORT}', String(JSON.parse(serviceJson).port))
  .replace('"{EXAMPLE_AUDIO}"', () => JSON.stringify(clip))
  .replace('<!-- audio-notice -->', () => '<script type="text/plain" id="audio-notice">'+voiceNotice+'\n'+modelLicense+'</script>');
await Promise.all([
  writeFile(file('dist/demo.html'), demo, 'utf8'),
  copyFile(file('example/studio.webp'), file('dist/studio.webp'))
]);
