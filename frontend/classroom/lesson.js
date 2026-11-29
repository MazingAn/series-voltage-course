import { circuitMarkup, nodeX, renderBench, resistorInside } from './bench.js';
import { newGame, gameView, gameAct, gameResult } from './challenge-game.js';
import { meterVoltage } from './model.js';
import { disposeVoltmeter } from '../components/analog-voltmeter/index.js';
import { createLabAudio } from '../components/lab-audio/index.js';
import { createLessonMedia } from './lesson-media.js';
import { createLessonGuide } from './lesson-guide.js';

const $ = id => document.getElementById(id);
const sounds = createLabAudio($('sound'), { preference: 'physicalteach.series-voltage.sound' });
const playSound = sounds.play;
const catalog=JSON.parse($('media-catalog').textContent);
const guide=createLessonGuide(catalog,()=>teacher.pause());
const teacher=createLessonMedia(catalog,guide);
const storageKey = 'physicalteach.series-voltage.v1';
const gameNames = ['预测分压','推算总压','辨别电路','诊断断路'];
let verifyTimer;
const targets = [
  { pair:'AB', name:'甲电阻', short:'甲两端' },
  { pair:'BC', name:'乙电阻', short:'乙两端' },
  { pair:'AC', name:'两只电阻整体', short:'整体两端' }
];
const guesses = { equal:'两只仍会平分', more:'乙两端电压更大', less:'甲两端电压更大', unsure:'还拿不准，想测一测' };
const stepNames = ['认识两端','同阻测量','换阻再测','实验小结','认识断路','课后挑战'];
const faultSteps = ['normal','broken','healthy','check','explained'];
const faultCircuit = {r1:30, r2:60, supply:3, closed:true, cutaway:'乙', interactive:false, focusMeter:true};
function newFaultStudy() { return {step:'normal', retry:false}; }
function initial() {
  return { phase:'locate', game:null, faultStudy:newFaultStudy(), marked:[], group:0, target:0, decision:0, claim:0, records:[[],[]], red:null, black:null,
    closed:false, input:'', prediction:'', feedback:null };
}
function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (saved && ['locate','measure','decision','prediction','compare','recap','fault','transfer','complete','game'].includes(saved.phase)
      && [0,1].includes(saved.group) && targets[saved.target]
      && Array.isArray(saved.records) && saved.records.length===2 && saved.records.every(row=>Array.isArray(row) && row.length<=3 && row.every(Number.isFinite))) {
      if (!Array.isArray(saved.marked) && saved.phase==='measure' && saved.group===0 && saved.target===0 && !saved.records[0].length) return initial();
      const marked=Array.isArray(saved.marked)?[...new Set(saved.marked.filter(n=>Object.hasOwn(nodeX,n)))].slice(0,2):[];
      const resumed={ ...initial(), ...saved, marked };
      if (!faultSteps.includes(resumed.faultStudy?.step)) resumed.faultStudy=newFaultStudy();
      if (['transfer','complete'].includes(saved.phase)) { resumed.phase='game'; resumed.game=newGame(); }
      if (['recap','game','fault'].includes(resumed.phase) && !resumed.records.every(row=>row.length===3)) return initial();
      if (resumed.phase==='game' && !resumed.game) resumed.game=newGame();
      return resumed;
    }
  } catch { /* Classroom also works when browser storage is unavailable. */ }
  return initial();
}
let s = restore();
// Only a reload of this same entry resumes its precise screen. Opening the
// course (including an old challenge bookmark) always brings the teacher back.
const savedView=performance.getEntriesByType('navigation')[0]?.type==='reload' ? history.state?.seriesVoltageView : null;
const faultLink = new URL(location.href).searchParams.get('topic')==='open-circuit';
let guidePage=savedView==='experiment'?null:savedView==='example'?'example':savedView==='fault'||faultLink?'fault':'specimen';
let previewStudy=savedView==='fault' && faultSteps.includes(history.state?.faultPreview?.step) ? history.state.faultPreview : newFaultStudy();
function rememberView() {
  const url=new URL(location.href);
  url.searchParams.delete('mode');
  if (guidePage!=='fault') url.searchParams.delete('topic');
  const state={...history.state,seriesVoltageView:guidePage || 'experiment',faultPreview:guidePage==='fault'?previewStudy:null};
  try { history.replaceState(state,'',url); } catch {
    try { history.replaceState(state,''); } catch { /* Restricted offline viewer. */ }
  }
}
function persist() { try { sessionStorage.setItem(storageKey, JSON.stringify(s)); } catch { /* Keep this attempt in memory. */ } }
function pair() { return (s.red || '–') + (s.black || '–'); }
function hasRecord() { return s.records[s.group][s.target] !== undefined; }
function benchState() {
  return {r1:30, r2:s.group===0?30:60, supply:3, closed:s.closed, red:s.red, black:s.black, range:3,
    targetPair:s.phase==='measure'?expectedPair():null, targetLabel:'要测',
    interactive:!s.closed && s.phase==='measure' && !hasRecord(),
    switchLabel:s.phase==='measure' && s.red && s.black ? (s.closed ? '断开实验台开关' : '合上实验台开关') : '',
    focusMeter:s.phase==='measure' && s.closed && !hasRecord() };
}
function stageNumber() {
  if (s.phase==='locate') return 0;
  if (s.phase==='measure') return s.group===0?1:2;
  if (s.phase==='decision'||s.phase==='prediction') return 2;
  if (s.phase==='compare'||s.phase==='recap') return 3;
  return s.phase==='fault'?4:5;
}
function formatV(n) { return Number(n).toFixed(1)+' V'; }
function voltageInput(raw) {
  const str=String(raw).normalize('NFKC').trim().replace(/\s*(?:v|伏特|伏)$/i,'').trim();
  return /^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(str) ? Number(str) : NaN;
}
function near(x,y) { return Number.isFinite(x) && Math.abs(x-y)<0.0001; }
function notify(msg, warn=false) { s.feedback = {msg,warn}; }
function clearMsg() { s.feedback=null; }
function setGuide(title,purpose,cue) {
  $('task-title').textContent=title; $('purpose').textContent=purpose; $('cue').textContent=cue;
  emphasizeParts($('task-title'));
  emphasizeParts($('purpose'));
}
function emphasizeParts(element) {
  const tokens=element.textContent.split(/(甲|乙)/);
  if(tokens.length===1) return;
  element.replaceChildren(...tokens.map(text=>{
    if(text!=='甲' && text!=='乙') return text;
    const mark=document.createElement('strong');
    mark.dataset.part=text; mark.textContent=text;
    return mark;
  }));
}
function button(id,label,css='primary') { return '<button type="button" data-act="'+id+'" class="'+css+'">'+label+'</button>'; }
function choice(id,label) { return button(id,label,'choice'); }
function entry(id,label,submit) {
  const game=id==='verify', field=game?'game-answer':'answer';
  return `<form ${game?'data-game-form':'data-form'}="${id}"><label class="field-label" for="${field}">${label}</label>
    <div class="form-row"><span class="input-group"><input id="${field}" inputmode="decimal" autocomplete="off" maxlength="20"
      placeholder="输入数值" aria-required="true" aria-label="${label}，单位伏特" aria-describedby="cue feedback"><span aria-hidden="true">V</span></span>
    <button class="primary" type="submit">${submit}</button></div></form>`;
}
function restoreEntry(input,value,invalid) {
  if(!input) return;
  input.value=value??'';
  if(invalid) input.setAttribute('aria-invalid','true');
  emphasizeParts(input.form.querySelector('label'));
}
function readingHelp() {
  return '<details><summary>怎样读这块表？</summary><p>看 0 到 3 V 的刻度。两个相邻整数间有 10 小格，每小格代表 0.1 V。先找指针左边的整数，再往右数小格。</p></details>';
}
function openCircuit() { s.closed=false; }
function freshLeads() { openCircuit(); s.red=null; s.black=null; }
function expectedPair() { return targets[s.target].pair; }
function wiringHint() {
  const expected=expectedPair();
  if (!s.red || !s.black) return '还有一支表笔悬空。把它的线头拖到你要测的另一端。';
  if (s.red===s.black) return '两支表笔落在同一接点，只能测到同一点与自身的电压。沿导线找出元件的另一端。';
  if (pair()===expected.split('').reverse().join('')) return '两端找对了，指针却往零刻度左边偏。沿外电路从电源正极追过来，先遇到的一端应接红表笔。';
  const name=targets.find(t=>t.pair===pair() || t.pair===pair().split('').reverse().join(''));
  return '现在跨的是'+(name?.short || '另一段电路')+'。沿图找到本次要测的元件，检查它左右两端各在哪个点。';
}
function markedPair() { return [...s.marked].sort().join(''); }
function resumeLabel() {
  if (s.phase==='locate') return s.marked.length?'继续找甲的两端':'自己找甲的两端';
  if (s.phase==='game'||s.phase==='recap') return '回到实验小结';
  if (s.phase==='compare') return '继续比较两组读数';
  if (s.phase==='fault') return '继续断路实验';
  return '继续上次的实验';
}
function renderOpening() {
  disposeVoltmeter($('bench'));
  const example=guidePage==='example';
  $('phase').textContent=example?'老师示范 · 从引脚找到接点':'课前导入 · 认识实物';
  $('bench-title').textContent=example?'沿着乙的两根引脚看':'实物观察 · 白瓷电阻';
  $('circuit-state').textContent='';
  delete $('circuit-state').dataset.verdict;
  $('notes').hidden=true;
  $('feedback').textContent=''; $('feedback').className='';
  drawSteps(stepNames,0);
  if (!example) {
    setGuide('先看看电阻的两端','白色瓷体左右各伸出一根金属线，叫作引脚。测这只电阻两端的电压，要让电压表的两支表笔各接一端。',
      '甲和乙串联时会平分电压吗？先学会找两端，再动手测一测，看看换掉乙会怎样。');
    $('bench').replaceChildren($('specimen-template').content.cloneNode(true));
    $('action-content').innerHTML=button('show-example','看老师找乙的两端')+
      (s.phase!=='locate'||s.marked.length ? button('return-from-guide',resumeLabel(),'text-action'):'');
    return;
  }
  setGuide('看我找乙的两端','先找到乙。沿左引脚往左走，遇到 B。沿右引脚往右走，遇到 C。两段引线上都没有别的元件，所以电压表跨接 B、C 就能测乙。',
    s.phase==='locate'?'点 B 或 C 可以重看这一侧。接下来换你沿甲的两根引脚找接点。':'点 B 或 C 可以重看这一侧，也可以回到刚才的学习位置。');
  $('bench').innerHTML='<div class="ends-circuit teacher-diagram"><svg class="svb-diagram" viewBox="0 0 480 150" role="img" aria-label="示范测乙。沿乙的左引脚到 B，再沿右引脚到 C。">'+
    circuitMarkup({r1:30,r2:30,supply:3,closed:false},'example')+
    '<g class="teacher-trace"><path pathLength="1" d="M293 95H251"/><circle cx="240" cy="95" r="13"/><text x="265" y="129">左端接 B</text></g>'+
    '<g class="teacher-trace right"><path pathLength="1" d="M365 95H402"/><circle cx="414" cy="95" r="13"/><text x="401" y="129">右端接 C</text></g></svg></div>';
  const diagram=$('bench').querySelector('.teacher-diagram');
  for(const [side,node] of [['left','B'],['right','C']]) {
    const hotspot=document.createElement('button');
    hotspot.type='button'; hotspot.className='trace-hotspot'; hotspot.dataset.traceSide=side;
    hotspot.style.left=100*nodeX[node]/480+'%';
    hotspot.setAttribute('aria-label','重看乙到 '+node+' 的这一段'); diagram.append(hotspot);
  }
  $('action-content').innerHTML=button('return-from-guide',resumeLabel())+button('show-specimen','再看实物','text-action');
}
function locate() {
  const selected=markedPair();
  if (selected==='AB') {
    setGuide('这两个点之间只有甲','A 和 B 分别连着甲的两根引脚。每个接点与对应引脚之间只有理想导线，所以把表笔接在 A、B 两点就能测甲。',
      '接下来拿起电压表，把两支表笔分别拖到你选的两个位置。');
    return button('start-wiring','拿起电压表');
  }
  const cue=!selected?'在电路图中，点出只把甲夹在中间的两个圆形接点。先点哪边都可以。':
    selected.length===1?'已标出一处。回到甲的另一根引脚，沿线找到另一处接点。':
    selected==='AC'?'这段还包括乙。点一下想换掉的圆点，再从甲的引脚沿线找。':'这段只夹着乙。看甲从哪两处伸出引脚，换掉一个圆点再试。';
  setGuide('轮到你找甲的两端','刚才沿乙的引脚找到了 B 和 C。现在从甲的两根引脚分别向外走，到遇见的第一个圆形接点停下。',cue);
  return '';
}
function renderLocator() {
  disposeVoltmeter($('bench'));
  const fragment=$('locate-template').content.cloneNode(true);
  const diagram=fragment.querySelector('.svb-diagram'), points=fragment.querySelector('.ends-points');
  const selection=markedPair(), correct=selection==='AB';
  diagram.innerHTML=circuitMarkup({r1:30,r2:30,supply:3,closed:false},'ends')+
    '<path class="lead-trace" d="M103 95h13m70 0h13"/>';
  if (selection.length===2) {
    const x1=nodeX[selection[0]],x2=nodeX[selection[1]];
    diagram.insertAdjacentHTML('beforeend','<path d="M'+x1+' 111v10h'+(x2-x1)+'v-10" class="ends-span '+(correct?'matches':'')+'"/>');
  }
  for (const [name,x] of Object.entries(nodeX)) {
    const point=document.createElement('button');
    point.type='button';point.dataset.mark=name;point.style.left=(100*x/480)+'%';
    point.setAttribute('aria-label','标记接点 '+name);point.setAttribute('aria-pressed',String(s.marked.includes(name)));
    points.append(point);
  }
  const caption=fragment.querySelector('.ends-status');
  const spans={AB:'只夹着甲',BC:'只夹着乙',AC:'夹着甲和乙'};
  caption.textContent=selection.length===2?'你标出的范围：'+selection.split('').join(' ↔ ')+'，'+spans[selection]+'。':
    selection?'已标出 '+selection+'，还差一个接点。':'还没有标出接点。';
  const focused=document.activeElement?.dataset.mark;
  $('bench').replaceChildren(fragment);
  if (focused) $('bench').querySelector('[data-mark="'+focused+'"]')?.focus({preventScroll:true});
}
function measure() {
  const t=targets[s.target], g=s.group, row=s.records[g];
  const first=!g && !s.target;
  const label=(g?'异阻':'同阻')+' · 测'+t.short;
  if (hasRecord()) {
    const last=s.target===2;
    const next=last ? (g?'去比较两组证据':'检验平分猜想') : '准备测'+targets[s.target+1].short;
    setGuide('已记下'+t.short+'的电压', '本次测量接在 '+t.pair[0]+'、'+t.pair[1]+' 两点，记录为 '+formatV(row[s.target])+'。',
      last?'本组三项读数齐了。用它们判断接下来要做什么。':'断开开关后，可以换到下一对测点。');
    return button('next-reading','断开开关，'+next);
  }
  if (s.closed) {
    if (pair()!==expectedPair()) {
      setGuide('看看刚才实际测了哪里','这次想测'+t.short+'。'+wiringHint(), '先看表针和两条表线。断开开关，再把表笔移到要测的一段。');
      return button('reconnect','断开开关，调整表笔');
    }
    setGuide(label,first?'这块表从 0 到 3 V，每两个相邻整数之间有 10 小格，每小格是 0.1 V。':'从电压表上读出这次测量值，写进自己的记录。', first?'先找指针左边的整数，再向右数小格，填下你读到的电压。':'看指针指在哪个刻度，将读数填在下方。');
    return entry('record','填写'+t.short+'的读数（'+t.pair[0]+'—'+t.pair[1]+'）','记下读数') + readingHelp() + button('reconnect','断开开关，重新接表','text-action');
  }
  const purpose=first?'电压表测量两支表笔接触点之间的电压。从电源“＋”沿外电路走向甲，先遇到的一端接红表笔，另一端接黑表笔，这样通电后指针就会向右偏。':s.target===2?'测出整段电压，才有依据和刚才的两个分段读数比较。':g===1?'这次乙换成了 60 Ω。保留同样的测量方法，才好同第一组对照。':'用同一块表测乙，才能判断两只相同的电阻分到的电压是否相同。';
  const wired=!!(s.red && s.black);
  let cue='按住一支表笔的线头，拖到你选的圆点上松开，再拖另一支。';
  if (s.red || s.black) cue=wired?'确认接法后，按下实验台上的开关，看指针停在哪里。需要换点时可以再拖线头。':'再把悬空的那支表笔拖到你选的另一点。';
  setGuide(first?'用表笔测你找到的两端':label,purpose,cue);
  const tip=s.target===2?'把两只电阻一起看成一个元件，沿最外侧的两根引线找接点。':'从要测的电阻出发，沿两根引脚向外走，各找第一个接点。两点之间只应夹着这一只电阻。';
  return (wired?button('close','合上开关，查看指针'):'')+'<details><summary>我想再想想怎么选点</summary><p>'+tip+'</p></details>';
}
function decision() {
  if (s.decision===0) {
    setGuide('第一组足以证明总会平分吗？','两只 30 Ω 电阻各测得 '+formatV(s.records[0][0])+'，整体是 '+formatV(s.records[0][2])+'。','先判断：这组读数能排除“因为两只电阻相同才平分”吗？');
    return choice('proves','能。两只电阻串联就会平分。')+choice('ambiguous','还不能。两只电阻相同时，两种说法都讲得通。');
  }
  setGuide('怎样才能分清两种解释？','保持电源和接法，选择能让两种说法给出不同预测的一次改动。','电路已断开。选好改动，接着在同一个电路上检验。');
  return choice('swap','交换两只 30 Ω 电阻的位置')+choice('replace','保留甲，只把乙换成 60 Ω');
}
function predict() {
  setGuide('先留下你的预测','现在甲为 30 Ω，乙为 60 Ω。等测量完可以回来对照自己的想法。','你猜这次谁分到的电压更大？每种选择都能继续实验。');
  return Object.entries(guesses).map(([k,v])=>choice('guess-'+k,v)).join('');
}
function compare() {
  const [a,b,total]=s.records[1];
  if (s.claim===0) {
    setGuide('哪一组能检验“总会平分”？','你的预测是“'+guesses[s.prediction]+'”。异阻组实测：甲 '+formatV(a)+'，乙 '+formatV(b)+'。','根据自己的记录，选一句站得住的结论。');
    return choice('always','只要串联，甲和乙的电压就一定相等。')+choice('sometimes','同阻组平分了，异阻组给出了不平分的例子。')+choice('never','串联时，两只电阻一定不会平分。');
  }
  setGuide('两组都保留了哪条关系？','第二组的整体电压是 '+formatV(total)+'。看记录，换过乙之后，各段和整体之间还有什么相同的规律？','比较每一行的甲、乙和整体，选择两行都符合的说法。');
  return choice('sum','甲、乙两端电压之和等于整体电压。')+choice('each','每只电阻两端的电压都等于整体电压。')+choice('diff','两个分段电压之差等于整体电压。');
}
function renderNotes() {
  const rows=s.group===1?[0,1]:[0];
  $('record-count').textContent=s.records.flat().length+' / 6 次测量';
  $('records').innerHTML='<table><thead><tr><th scope="col">实验条件</th><th scope="col">甲两端</th><th scope="col">乙两端</th><th scope="col">整体两端</th></tr></thead><tbody>'+
    rows.map(g=>'<tr><th scope="row">'+(g?'30 Ω / 60 Ω':'30 Ω / 30 Ω')+'</th>'+targets.map((t,i)=>s.records[g][i]===undefined?'<td class="empty" aria-label="未测">—</td>':'<td><button type="button" class="record-link" data-replay="'+g+','+i+'" aria-label="回看'+(g?'异阻':'同阻')+'组'+t.short+' '+formatV(s.records[g][i])+'">'+formatV(s.records[g][i])+'</button></td>').join('')+'</tr>').join('')+'</tbody></table>'+
    (s.prediction?'<p class="evidence-note">换电阻前后对照 · 我的预测：'+guesses[s.prediction]+'</p>':'');
}
function drawSteps(names,n,terminal=false) {
  $('steps').innerHTML=names.map((name,i)=>'<li '+(i===n?'aria-current="step"':'')+' class="'+(i<n||terminal?'done':'')+'"><span class="dot">'+(i<n||terminal?'✓':i+1)+'</span>'+name+'</li>').join('');
}
function renderRecap() {
  disposeVoltmeter($('bench'));
  setGuide('串联时，电压一定平分吗？','两只相同电阻串联时，甲、乙分得一样多。只换了乙，两个读数就不同了。两次测量中，甲和乙的电压相加，都等于整段的电压。',
    s.faultStudy.step==='explained'?'接下来换一套电路，用学到的规律做四关挑战。':'两组实验里电流都能绕一圈。如果开关还合着，乙的内部却断开了，表会怎么变？');
  $('bench-title').textContent='用你的读数比较两组实验';
  $('circuit-state').textContent='';
  $('notes').hidden=true;
  $('bench').innerHTML='<div class="recap-chart">'+s.records.map(([a,b,total],i)=>
    '<div class="recap-row"><p><strong>甲 30 Ω · 乙 '+(i?60:30)+' Ω</strong><span>整体 '+formatV(total)+'</span></p>'+
    '<div class="recap-bar"><span data-part="甲" style="flex:'+a+'">甲 '+formatV(a)+'</span><span data-part="乙" style="flex:'+b+'">乙 '+formatV(b)+'</span></div></div>').join('')+'</div>';
  $('action-content').innerHTML=s.faultStudy.step==='explained'?button('start-game',s.game?'回到课后挑战':'开始课后挑战')+
    button('preview-fault','重看断路实验','text-action'):button('learn-fault',s.faultStudy.step==='normal'?'先看电阻怎样断路':'继续断路实验');
}
function renderFaultStudy(withMotion) {
  const preview=guidePage==='fault', study=preview?previewStudy:s.faultStudy;
  const step=study.step, broken=step!=='normal', acrossB=step==='normal'||step==='broken';
  const circuit={...faultCircuit, openPart:broken?'乙':null, red:acrossB?'B':'A', black:acrossB?'C':'B'};
  const before=formatV(meterVoltage({...faultCircuit,red:'B',black:'C'}));
  const gap=formatV(meterVoltage({...faultCircuit,openPart:'乙',red:'B',black:'C'}));
  const intact=formatV(meterVoltage({...faultCircuit,openPart:'乙',red:'A',black:'B'}));
  const titles={normal:'先看乙内部的通路',broken:'乙里面断开了',healthy:'再测完好的甲',check:'没有电流，能找到断点吗？',explained:'用两段电压定位断路'};
  const purposes={
    normal:'甲、乙串联，开关已经闭合。看乙的放大图，里面的导电部分从左到右连着，电流能经过甲和乙，再回到电源。',
    broken:'乙的导电部分中间出现了缺口，这就叫电阻内部断路。开关依然闭合，但电流绕不完一圈，甲和乙中都没有电流。',
    healthy:`刚才跨接乙的断口，电压表读作 ${gap}。现在把表笔移到完好的甲两端，看看同一条回路里，这一段的电压是多少。`,
    check:`甲完好，但没有电流经过，A、B 间的电压为 ${intact}。B 经甲连向电源正极，C 连着负极，所以乙的断口两端仍有 ${gap}。`,
    explained:`在这条串联电路里，电源正常、开关闭合、只有一只电阻断路。用理想电压表测量，完好的甲两端为 ${intact}，断开的乙两端等于电源电压。`
  };
  const cues={normal:`表笔跨在乙的 B、C 两端，读数是 ${before}。保持表笔和开关不动，只改变乙的内部连接。`,
    broken:'表笔还在 B、C。看断口两端有没有电压，再换到甲作比较。',
    healthy:'等表针停稳，比较甲与刚才乙的读数。',check:'有同学说：“甲里也没有电流，说明甲也断了。”你同意吗？',
    explained:'换一个电路时，先看题目给的故障条件，再比较两段各自的电压。'};
  setGuide(titles[step],purposes[step],cues[step]);
  const part=$('fault-detail');
  const currentMa=meterVoltage({...circuit,red:'A',black:'B'}) / circuit.r1 * 1000;
  part.hidden=false;
  const attention=broken?'<g fill="none" stroke="#bc5e27" stroke-width="1"><circle cx="-7" cy="-2" r="2.7"/><circle cx="6" cy="2" r="2.7"/></g>':'';
  $('fault-drawing').innerHTML='<svg viewBox="-34 -8 68 16" role="img" aria-label="'+(broken?'导电部分中间有缺口':'导电部分连续')+'">'+resistorInside(broken)+attention+'</svg>';
  $('fault-state').textContent=broken?'中间断开':'两端连通';
  $('fault-current').textContent='主回路电流（模拟值） '+Number(currentMa.toFixed(1))+' mA';
  $('phase').textContent='概念实验 · 认识断路';
  $('bench-title').textContent='断路对照实验';
  $('notes').hidden=true;
  $('circuit-state').textContent='开关始终闭合'; delete $('circuit-state').dataset.verdict;
  if (preview) drawSteps(['看通路','看断口','测完好段','解释读数'],Math.min(faultSteps.indexOf(step),3));
  else drawSteps(stepNames,4);
  renderBench($('bench'),{...circuit, showBreak:withMotion && step==='broken', transitionFrom:withMotion && step==='healthy'?{red:'B',black:'C'}:undefined});
  const controls={normal:button('fault-break','模拟乙内部断开'), broken:button('fault-measure','把表笔移到甲（A—B）'),
    healthy:button('fault-compare','比较两段读数'),check:choice('fault-both','同意。哪个电阻没有电流，哪个就断了。')+choice('fault-one','不同意。一处断开，整条串联回路都没有电流。'),
    explained:preview?button('fault-exit',faultReturnLabel()):button('start-game',s.game?'回到课后挑战':'开始课后挑战')};
  $('action-content').innerHTML=controls[step]+(broken?button('fault-replay','重看正常电路','text-action'):'');
  $('feedback').className=study.retry?'feedback-line warn':'';
  $('feedback').textContent=study.retry?'只把乙断开，甲里面的导电部分仍然连着。再沿回路走一圈，看看电流能不能回到电源。':'';
}
function faultReturnLabel() {
  if (new URL(location.href).searchParams.get('topic')==='open-circuit') return '回到整节课';
  if(s.phase==='fault') return '回到断路小结';
  return s.phase==='game'?'回到第四关':'回到实验小结';
}
function mediaCue() {
  if(guidePage==='fault'||(!guidePage && s.phase==='fault')) {
    const step=(guidePage==='fault'?previewStudy:s.faultStudy).step;
    return {normal:'fault-normal',broken:'fault-broken',healthy:'fault-healthy',explained:'fault-explain'}[step];
  }
  if(guidePage) return guidePage==='example'?'trace':'specimen';
  if(s.phase==='locate') return markedPair()==='AB'?null:'locate';
  if(s.phase==='measure' && hasRecord() && s.closed && s.target===0) return 'measure-b';
  if(s.phase==='measure' && !hasRecord()) {
    if(s.closed) return pair()===expectedPair() && !s.group && !s.target?'read':null;
    if(s.target===1 && teacher.cue==='measure-b') return 'measure-b';
    if(s.target===2) return 'measure-total';
    if(!s.group && (!s.red || !s.black)) return 'wire';
  }
  if(s.phase==='decision' && !s.decision) return 'decision';
  if(s.phase==='compare' && !s.claim) return 'compare';
  if(s.phase==='prediction') return 'contrast';
  if(s.phase==='recap') return 'recap';
  if(s.phase==='game' && s.game.stage===0 && s.game.slot==='answer' && !s.game.measured) return 'challenge';
  return null;
}
function render(withMotion=false, response=null) {
  renderTask(withMotion);
  const view=guidePage==='specimen'?'specimen':[guidePage,s.phase,s.group,s.target,s.decision,s.claim,
    markedPair(),pair(),s.closed,hasRecord(),(guidePage==='fault'?previewStudy:s.faultStudy).step,
    s.phase==='game' && [s.game.round,s.game.variant,s.game.stage,s.game.slot].join('/')].join('|');
  guide.stage(view);
  const follow=teacher.select(mediaCue(),Boolean(response));
  if(response) {
    const [kind,id]=response;
    if(kind!=='input') playSound(kind==='success'?'right':kind==='victory'?'win':'wrong');
    guide.react(kind,id,follow);
  }
}
function renderTask(withMotion) {
  clearTimeout(verifyTimer);
  if (!guidePage && s.phase==='game' && s.game.stage===3 && s.game.slot!=='passed' && s.faultStudy.step!=='explained') s.phase='fault';
  const studyingFault=guidePage==='fault'||(!guidePage && s.phase==='fault');
  const gaming=!guidePage && s.phase==='game';
  $('fault-detail').hidden=true;
  document.body.classList.toggle('gaming',gaming);
  $('lesson-name').textContent=gaming?'串联电压挑战':'串联电压一定平分吗？';
  if (studyingFault) {
    $('mode-link').hidden=false;
    $('mode-link').textContent=guidePage==='fault'?faultReturnLabel():'回到实验小结';
    renderFaultStudy(withMotion); if(!guidePage) persist(); return;
  }
  $('mode-link').hidden=!!guidePage;
  $('mode-link').textContent=gaming?'回看实验小结':'回看示范';
  if(guidePage) {renderOpening(); return;}
  if(gaming) { renderGame(withMotion); persist(); return; }
  const n=stageNumber();
  drawSteps(stepNames,n);
  const locating=s.phase==='locate';
  $('phase').textContent=locating?'跟着练 · 认识两端':'第 '+(n+1)+' 步 / 共 '+stepNames.length+' 步';
  delete $('circuit-state').dataset.verdict;
  $('circuit-state').textContent=locating?'':s.closed?'开关已闭合':'开关已断开';
  $('bench-title').textContent=locating?'在电路图上找出甲的两端':'仿真电路实验台';
  $('notes').hidden=locating;
  if (s.phase==='recap') {
    $('feedback').textContent=''; $('feedback').className='';
    renderRecap(); persist(); return;
  }
  const body={locate,measure,decision,prediction:predict,compare}[s.phase]();
  $('action-content').innerHTML=body;
  restoreEntry($('answer'),s.input,s.feedback?.warn);
  if(locating) renderLocator();
  else renderBench($('bench'),benchState(),onBench);
  renderNotes();
  const feedback=$('feedback');
  feedback.className=s.feedback?'feedback-line'+(s.feedback.warn?' warn':''):'';
  feedback.textContent=s.feedback?.msg || '';
  persist();
}
function onBench(type,value) {
  if(type==='switch' && benchState().switchLabel) {
    act(s.closed ? (hasRecord() ? 'next-reading' : 'reconnect') : 'close');
    return;
  }
  if(!benchState().interactive) return;
  clearMsg();
  let response=null;
  if(type==='miss') {
    notify('没有落到接点，表笔已回到原位。按住线头拖到圆点，圆点亮起后再松开。',true);
    response=['retry','drop-miss'];
  } else if(type==='connect' && ['red','black'].includes(value.lead) && Object.hasOwn(nodeX,value.node)) {
    if(s[value.lead]===value.node) return;
    playSound('contact');
    s[value.lead]=value.node;
    if(s.red===s.black) notify('两支表笔现在在同一点。要测跨过元件的电压，可以把其中一支拖到另一端。',true);
    if(s.red && s.black) {
      if(pair()===expectedPair()) response=['success','wires-ok'];
      else response=['retry',s.red===s.black?'same-node':pair().split('').reverse().join('')===expectedPair()?'reversed':'span'];
    }
  }
  render(false,response);
}
$('bench').addEventListener('click',e=>{
  const pin=e.target.closest('[data-film-side]');
  if(guidePage==='specimen' && pin) {teacher.showSide(pin.dataset.filmSide);return;}
  const hotspot=e.target.closest('[data-trace-side]');
  if(guidePage==='example' && hotspot) { teacher.showSide(hotspot.dataset.traceSide); return; }
  if (guidePage || s.phase!=='locate') return;
  const point=e.target.closest('[data-mark]');
  if (!point) return;
  clearMsg();
  const name=point.dataset.mark;
  if (s.marked.includes(name)) s.marked=s.marked.filter(n=>n!==name);
  else if(s.marked.length<2) s.marked.push(name);
  else { notify('已经标出两处。先点一下要取消的接点，再选新的接点。',true);render();return; }
  const selections={AB:['success','ends-ok'],AC:['retry','ends-wide'],BC:['retry','ends-other']};
  render(false,selections[markedPair()]);
});
function moveToTarget(i) {
  openCircuit(); s.input=''; s.target=i;
}
function record() {
  if(!s.closed||pair()!==expectedPair()||hasRecord()) return;
  const val=voltageInput(s.input), expected=meterVoltage(benchState());
  if (!Number.isFinite(val)) return notify('请先写下表盘上的数字，单位已经标为 V。',true);
  if (!near(val,expected)) return notify(val>3?'这块表的最大刻度是 3 V。请按 0 至 3 这排刻度重新读数。':'沿指针找到它指向的小格，先读左边的整数，再加上小格代表的电压。你填的数已保留。',true);
  s.records[s.group].push(val); s.input='';
  notify('已把这次测量写入下方记录表。');
}
function focusTaskTitle() {
  const title=$('task-title');
  title.focus({preventScroll:true});
  if(title.getBoundingClientRect().top<document.querySelector('.page').getBoundingClientRect().top) title.scrollIntoView({block:'start'});
}
function act(id) {
  const wasClosed=s.closed;
  const study=guidePage==='fault'?previewStudy:s.faultStudy;
  const stage=()=>[guidePage,s.phase,s.group,s.target,s.claim,s.decision,hasRecord(),guidePage==='fault'?previewStudy.step:s.faultStudy.step].join('/');
  const oldStage=stage();
  let response=null;
  if (!['show-example','show-specimen','return-from-guide'].includes(id)) clearMsg();
  switch (id) {
    case 'show-example': guidePage='example'; break;
    case 'show-specimen': guidePage='specimen'; break;
    case 'return-from-guide':
      guidePage=null;
      if (s.phase==='game') s.phase='recap';
      break;
    case 'review-recap': s.phase='recap'; break;
    case 'learn-fault': s.phase='fault'; break;
    case 'preview-fault': previewStudy=newFaultStudy(); guidePage='fault'; break;
    case 'fault-exit':
      if (guidePage==='fault') guidePage=new URL(location.href).searchParams.get('topic')==='open-circuit'?'specimen':null;
      else s.phase='recap';
      break;
    case 'fault-break': if(study.step==='normal') study.step='broken'; break;
    case 'fault-measure': if(study.step==='broken') study.step='healthy'; break;
    case 'fault-compare': if(study.step==='healthy') study.step='check'; break;
    case 'fault-both': if(study.step==='check') {study.retry=true;response=['retry','fault-loop'];} break;
    case 'fault-one': if(study.step==='check') {study.step='explained';study.retry=false;response=['success','evidence-ok'];} break;
    case 'fault-replay':
      if(!guidePage && study.step==='explained') {guidePage='fault';previewStudy=newFaultStudy();}
      else Object.assign(study,newFaultStudy());
      break;
    case 'start-game':
      if (!guidePage && ['fault','recap'].includes(s.phase) && s.faultStudy.step==='explained') { s.game??=newGame(); s.phase='game'; }
      break;
    case 'start-wiring':
      if (s.phase==='locate' && markedPair()==='AB') { s.phase='measure'; freshLeads(); }
      break;
    case 'close':
      if(!s.red || !s.black) notify(wiringHint(),true);
      else {s.closed=true; s.input='';}
      break;
    case 'reconnect': openCircuit(); s.input=''; break;
    case 'record': {
      const value=voltageInput(s.input);
      record();
      if(hasRecord()) response=['success','read-ok'];
      else if(s.feedback?.warn) response=!Number.isFinite(value)?['input','enter-number']:['retry',value>3?'range':'read-retry'];
      break;
    }
    case 'next-reading':
      openCircuit();
      if(s.target<2) moveToTarget(s.target+1);
      else {s.phase=s.group===0?'decision':'compare';s.input='';}
      break;
    case 'proves': notify('两只电阻本来就相同。“总会平分”和“这次因为相同才平分”都能解释这份记录。',true); break;
    case 'ambiguous': s.decision=1; break;
    case 'swap': notify('两个位置上还是 30 Ω。无论哪种解释正确，这次都会预期平分；还可以怎样改？',true); break;
    case 'replace': s.group=1; s.phase='prediction'; freshLeads(); playSound('replace'); break;
    case 'always': notify('看异阻组中甲、乙的两个读数。只要其中一组不相等，“一定”就站不住。',true); break;
    case 'never': notify('回看同阻组：那一次的两个分段读数相等。',true); break;
    case 'sometimes': s.claim=1; break;
    case 'each': case 'diff': notify('逐行将甲、乙两端的读数相加，再与同一行整体两端的读数对照。',true); break;
    case 'sum': s.phase='recap'; break;
    default:
      if(id.startsWith('guess-') && Object.hasOwn(guesses,id.slice(6))) {
        s.prediction=id.slice(6); s.phase='measure'; moveToTarget(0);
      }
  }
  if (s.closed!==wasClosed) playSound(s.closed ? 'close' : 'open');
  if(['proves','swap','always','never','each','diff'].includes(id)) response=['retry','evidence-retry'];
  if(['ambiguous','replace','sometimes','sum'].includes(id)) response=['success','evidence-ok'];
  render(id==='fault-measure'||id==='fault-break',response);
  if(response?.[0]==='retry') markRetry('act',id);
  if(id==='show-example') teacher.play(true);
  if (oldStage!==stage() || guidePage==='fault') rememberView();
  if (id==='fault-both' && study.retry) {
    $('action-content').querySelector('[data-act="fault-both"]')?.focus({preventScroll:true});
    $('feedback').scrollIntoView({block:'nearest'});
  }
  if (oldStage!==stage() || id==='reconnect') focusTaskTitle();
  else if(id==='record' && s.feedback?.warn) $('answer')?.focus({preventScroll:true});
}
$('records').addEventListener('click',e=>{
  const saved=e.target.closest('[data-replay]'); if(!saved) return;
  const [g,i]=saved.dataset.replay.split(',').map(Number), t=targets[i];
  $('replay-title').textContent='回看'+(g?'异阻':'同阻')+'组 · '+t.short;
  $('replay-caption').textContent='红接 '+t.pair[0]+'，黑接 '+t.pair[1]+'。你当时记下的是 '+formatV(s.records[g][i])+'。';
  renderBench($('replay-bench'),{r1:30,r2:g?60:30,supply:3,closed:true,red:t.pair[0],black:t.pair[1],interactive:false});
  guide.interrupt(); $('replay-dialog').showModal();
});
function resultList() {
  return gameResult(s.game).map((item,i)=>'<li><span>'+ (i+1) +' · '+item.name+'</span><strong>'+ (item.assisted?'修正后通过':'首次通过') +'</strong></li>').join('');
}
function openScore() {
  const independent=gameResult(s.game).filter(x=>!x.assisted).length;
  $('score-summary').textContent='已完成 4 关，其中 '+independent+' 关首次通过。';
  $('score-list').innerHTML=resultList();
  if (!$('score-dialog').open) { guide.score(true); $('score-dialog').showModal(); }
}
function renderGame(withMotion) {
  const g=s.game, view=gameView(g);
  drawSteps(gameNames,view.stage,view.finished);
  $('phase').textContent=view.finished?'本组挑战完成':'第 '+(view.stage+1)+' 关 / 共 4 关';
  $('notes').hidden=true;
  setGuide(view.title,view.purpose,view.cue);
  const bench=$('bench');
  if (view.finished) {
    $('bench-title').textContent='本组成绩';
    disposeVoltmeter(bench);
    bench.innerHTML='<ol class="game-scorelist">'+resultList()+'</ol>';
    $('action-content').innerHTML=button('score','查看通关结果')+' '+button('another-round','再挑战一组','secondary');
  } else {
    $('bench-title').textContent=view.bench?'题目实验台':'题图';
    if(view.bench) renderBench(bench,{...view.bench,interactive:false,switchLabel:'',transitionFrom:withMotion?view.transitionFrom:undefined});
    else {
      disposeVoltmeter(bench);
      bench.innerHTML='<div class="game-diagram">'+view.diagram+'</div>';
    }
    $('action-content').innerHTML=view.body+(view.entryLabel ? entry('verify',view.entryLabel,view.submitLabel)+(view.afterEntry||'') : '')+
      (g.stage===3?button('preview-fault','回看断路实验','text-action'):'');
    restoreEntry($('game-answer'),g.input,g.feedback?.warn);
  }
  const status=$('circuit-state');
  status.textContent=view.finished?'4 / 4':g.verdict==='right'?'✓ 答对了':g.verdict==='wrong'?'↺ 再试一次':view.bench?'自动接表':'';
  if(g.verdict) status.dataset.verdict=g.verdict;
  else delete status.dataset.verdict;
  const feedback=$('feedback');
  feedback.className=g.feedback?'feedback-line'+(g.feedback.warn?' warn':''):'';
  if (g.verdict) feedback.classList.add('verdict-'+g.verdict);
  feedback.textContent=(g.verdict==='right'?'✓　':g.verdict==='wrong'?'↺　':'')+(g.feedback?.msg || '');
  if(g.slot==='verifying' || g.slot==='reading-b') {
    const pending=g.slot;
    function whenSettled() {
      if(s.game!==g || s.phase!=='game' || g.slot!==pending) return;
      if(bench.querySelector('[data-bench-transition="running"]')) {
        verifyTimer=setTimeout(whenSettled,document.hidden?500:40);
        return;
      }
      runGame(pending==='verifying'?'finish-verify':'finish-read');
    }
    verifyTimer=setTimeout(whenSettled,800);
  }
}
function runGame(action,value) {
  if(s.phase!=='game') return;
  const g=s.game, old=gameView(g);
  gameAct(g,action,value);
  const next=gameView(g);
  let response=null;
  if(next.finished&&!old.finished) response=['victory','win'];
  else if(g.verdict==='right') response=['success',g.stage<2?'predict-ok':'evidence-ok'];
  else if(g.verdict==='wrong') response=['retry',g.stage<2?'predict-retry':g.stage===2?'path-retry':'fault-retry'];
  else if(action==='verify' && g.feedback?.warn) response=['input','enter-number'];
  render(true,response);
  if(g.verdict==='wrong') markRetry('game',action);
  if (next.finished&&!old.finished) openScore();
  else if (next.stage!==old.stage || action==='new-round') focusTaskTitle();
  else if(g.verdict==='wrong' && action==='finish-verify' && !document.querySelector('dialog[open]') && document.activeElement===document.body) {
    $('game-answer')?.focus({preventScroll:true});
  }
}
function markRetry(attribute,id) {
  const option=$('action-content').querySelector('[data-'+attribute+'="'+id+'"].choice');
  if(option) {option.classList.add('action-retry');option.focus({preventScroll:true});}
}
$('action-content').addEventListener('click',e=>{
  const control=e.target.closest('[data-act],[data-game]');
  if(!control) return;
  if(control.dataset.game) runGame(control.dataset.game);
  else if(control.dataset.act==='score') openScore();
  else if(control.dataset.act==='another-round') runGame('new-round');
  else act(control.dataset.act);
});
$('action-content').addEventListener('submit',e=>{
  e.preventDefault();
  const input=e.target.querySelector('input');
  const invalid=input && !Number.isFinite(voltageInput(input.value));
  if(e.target.dataset.gameForm) runGame(e.target.dataset.gameForm,$('game-answer')?.value);
  else act(e.target.dataset.form);
  if(invalid) $(input.id)?.focus();
});
$('action-content').addEventListener('input',e=>{
  if(e.target.id==='answer') s.input=e.target.value;
  else if(e.target.id==='game-answer') s.game.input=e.target.value;
  else return;
  e.target.removeAttribute('aria-invalid');
  persist();
});
$('mode-link').addEventListener('click',()=>act(guidePage==='fault'||s.phase==='fault'?'fault-exit':s.phase==='game'?'review-recap':'show-example'));
$('score-dialog').addEventListener('close',()=>{
  guide.score(false);
  if($('score-dialog').returnValue==='again') runGame('new-round');
  $('score-dialog').returnValue='';
});
$('reset').addEventListener('click',()=>{guide.interrupt();$('reset-dialog').showModal();});
$('reset-dialog').addEventListener('close',()=>{
  if($('reset-dialog').returnValue==='yes') {
    s=initial();guidePage='specimen';teacher.select(null);guide.stage('');persist();rememberView();
    render();document.querySelector('.page').scrollTop=0;
  }
  $('reset-dialog').returnValue='';
});
rememberView();
render();
