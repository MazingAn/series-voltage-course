import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../../', import.meta.url);
const course = new URL('course/', root);
const classroom = new URL('frontend/classroom/', root);
const output = new URL('dist/', root);
async function embeddedMedia() {
  const {clips}=JSON.parse(await readFile(new URL('voice/manifest.json',course),'utf8'));
  const catalog={};
  async function recording(path,mime) {
    const bytes=await readFile(new URL(path,course));
    return {src:'data:'+mime+';base64,'+bytes.toString('base64')};
  }
  for (const clip of clips) {
    if (clip.id==='trace-right') continue;
    let id=clip.id, path='voice/'+id+'.mp3', mime='audio/mpeg';
    const item={duration:clip.duration,text:clip.text};
    if(['specimen','fault-normal','fault-broken'].includes(id)) { path='media/'+id+'.mp4'; mime='video/mp4'; }
    if(id==='fault-healthy') {path='media/fault-healthy.m4a'; mime='audio/mp4'; item.duration-=3.32; item.text=clip.text.slice(clip.text.indexOf('现在'));}
    if(id==='trace-left') {
      id='trace'; path='media/trace.m4a'; mime='audio/mp4';
      item.split=clip.duration;
      const right=clips.find(c=>c.id==='trace-right');
      item.duration+=right.duration; item.rightText=right.text;
    }
    catalog[id]={...item,...await recording(path,mime)};
  }
  const reactions=JSON.parse(await readFile(new URL('guide-voice/manifest.json',course),'utf8'));
  for(const {id,text,duration,file:name} of reactions.clips) {
    catalog[id]={text,duration,...await recording('guide-voice/'+name,'audio/mpeg')};
  }
  return JSON.stringify(catalog);
}
const [page, specimen, bundle] = await Promise.all([
  readFile(new URL('lesson-template.html', classroom), 'utf8'),
  readFile(new URL('resistor-study.webp', course)),
  build({
    entryPoints: [fileURLToPath(new URL('lesson.js', classroom))],
    bundle: true,
    write: false,
    format: 'iife',
    minify: true,
    legalComments: 'inline',
    loader: {'.webp':'dataurl'},
    target: 'es2022',
    charset: 'utf8'
  })
]);
const media=await embeddedMedia();
const [notice,license]=await Promise.all(['voice/NOTICE.txt','voice/MODEL-LICENSE.txt'].map(name=>readFile(new URL(name,course),'utf8')));
const stylesheet = /<link rel="stylesheet" href="([^"]+)">/g;
const styles = new Map(await Promise.all(Array.from(page.matchAll(stylesheet), async ([, href]) =>
  [href, await readFile(new URL(href, classroom), 'utf8')])));
const html = page.replace('<script type="application/json" id="media-catalog">{}</script>',
  () => '<script type="application/json" id="media-catalog">'+media+'</script>')
  .replace('</body>',()=>'<script type="text/plain" id="recording-notice">'+(notice+'\n'+license).replace(/<\/script/gi,'<\\/script')+'</script>\n</body>')
  .replace(stylesheet, (_, href) => '<style>'+styles.get(href)+'</style>')
  .replace('src="../../course/resistor-study.webp"', () => 'src="data:image/webp;base64,'+specimen.toString('base64')+'"')
  .replace('<script type="module" src="./lesson.js"></script>', () =>
    '<script>'+bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')+'</script>');
await mkdir(output, {recursive: true});
for(const name of ['串联电压一定平分吗.html','index.html']) {
  const staging=new URL(name+'.'+process.pid+'.tmp',output);
  await writeFile(staging,html,'utf8');
  await rename(staging,new URL(name,output));
}
