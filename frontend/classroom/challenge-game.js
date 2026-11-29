import { topologyDiagram, faultDiagram } from './challenge-diagrams.js';
import { meterVoltage } from './model.js';

const names = ['预测乙的电压', '求整体电压', '辨认串联', '找出断路'];
// Integer tenths keep the table, ideal circuit and marking on the same scale.
const missingPart = [[17, 28], [8, 22], [21, 15], [14, 26]];
const missingTotal = [[9, 16], [15, 12], [11, 19], [17, 8]];
const faultySupply = [3, 4.5, 2.5, 6];
const points = {
  a: { red:'A', black:'B' },
  b: { red:'B', black:'C' },
  total: { red:'A', black:'C' }
};
const volts = n => n.toFixed(1) + ' V';
const button = (id, label, css='choice') =>
  `<button type="button" data-game="${id}" class="${css}">${label}</button>`;

function resetItem(g) {
  g.slot = ['answer','read-a','choose','choose'][g.stage];
  g.input = '';
  g.measured = false;
  g.transitionFrom = null;
  g.feedback = null;
  g.verdict = null;
}

export function newGame(round=0) {
  const index = Number.isSafeInteger(round) && round >= 0 ? round % 4 : 0;
  const g = {
    stage:0, round:index, variant:index,
    attempts:names.map(() => ({first:{}, assisted:false, passed:false}))
  };
  resetItem(g);
  return g;
}

function readings(g) {
  const [a,b] = (g.stage===0 ? missingPart : missingTotal)[g.variant];
  return {a:a/10, b:b/10, total:(a+b)/10, r1:a, r2:b};
}

function benchFor(g, data, pair) {
  return {
    r1:data.r1, r2:data.r2, supply:data.total, ...points[pair], closed:true,
    range:3, interactive:false, maskResistance:true, maskSupply:g.stage===1,
    focusMeter:true
  };
}

function readNumber(raw) {
  const text = String(raw ?? '').normalize('NFKC').trim().replace(/\s*(?:V|伏特|伏)$/i,'').trim();
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
}

function mark(g, field, value, right, message, passed=false) {
  const attempt = g.attempts[g.stage];
  if (!Object.hasOwn(attempt.first,field)) attempt.first[field] = value;
  if (!right) attempt.assisted = true;
  if (right && passed) {
    attempt.passed = true;
    g.slot = 'passed';
  }
  g.verdict = right ? 'right' : 'wrong';
  g.feedback = {msg:message, warn:!right};
}

function numericView(g) {
  const d = readings(g);
  const predict = g.stage===0;
  const checking = g.slot==='verifying';
  const showingCheck = checking || g.measured;
  const pair = showingCheck ? (predict ? 'b' : 'total') : (g.slot==='read-a' || predict ? 'a' : 'b');
  const recordedB = g.slot!=='read-a' && g.slot!=='reading-b';
  const note = predict ? '' : `<p class="evidence-note">测量记录　<strong data-part="甲">甲 A—B</strong> ${volts(d.a)}${recordedB ? '　<strong data-part="乙">乙 B—C</strong> '+volts(d.b) : ''}</p>`;
  const v = {bench:benchFor(g,d,pair), transitionFrom:g.transitionFrom ? points[g.transitionFrom] : null};
  const nextMeasure = !predict && !recordedB;
  v.bench.targetPair = predict || nextMeasure ? 'BC' : 'AC';
  v.bench.targetLabel = checking || g.slot==='reading-b' ? '换到' : nextMeasure ? '接着测' : '待求';
  if (g.slot==='read-a') return {...v, title:'电源的标数盖住了', purpose:'先读甲（A—B）两端的表盘，再测乙（B—C）。',
    cue:'测完两段，再预测整段电压。', body:note+button('read-b','测乙两端','primary')};
  if (g.slot==='reading-b') return {...v, title:'正在测乙两端', purpose:'电压表从甲移到乙，甲的读数留在记录里。',
    cue:'等指针稳定，再用两次记录预测整体电压。', body:note};
  if (checking) return {...v, title:predict?'正在测乙两端':'正在测整体两端',
    purpose:'你的预测已经锁定，观察表笔和指针。', cue:'稍等片刻，读数稳定后会显示核对结果。', body:note};
  if (g.slot==='passed') return {...v, title:predict?'乙的读数与预测相符':'整段的读数与预测相符',
    purpose:predict ? `整体 ${volts(d.total)}，甲 ${volts(d.a)}，乙 ${volts(d.b)}。`
      : `甲 ${volts(d.a)}，乙 ${volts(d.b)}，整段 ${volts(d.total)}。`,
    cue:'这道题已核对，可以进入下一关。', body:note+button('next','下一关','primary')};
  return {...v, title:predict?'预测乙两端的电压':'预测两只电阻的整体电压',
    purpose:predict ? (showingCheck?'表笔现在接在乙（B—C）两端。结合原来甲的读数和电源标数，修正预测。':'甲、乙串联。先从表盘读出甲（A—B）的电压，再用图上的电源标数推算乙（B—C）的电压。')
      : (showingCheck?'仪表现在跨接整体（A—C）。对照两次分段记录，修正预测。':'甲（A—B）和乙（B—C）都测过了。根据这两次读数，预测整体（A—C）的电压。'),
    cue:showingCheck?'对照实测值修改答案，再提交核对。':predict?'填好后点验证，观察表笔从甲移到乙。':'填好后点验证，观察表笔跨接 A 和 C。',
    entryLabel:predict?'填写乙两端的电压（B—C）':'填写整体电压（A—C）',
    submitLabel:showingCheck?'核对修正值':'提交预测并验证', body:note,
    afterEntry:showingCheck ? button('retry-case','换一道同型题','secondary') : ''};
}

function topologyView(g) {
  const leftSeries = g.variant%2===0;
  const diagram = '<div class="challenge-pair">'+[leftSeries,!leftSeries].map((series,index)=>
    `<figure><figcaption>图${index===0?'一':'二'}</figcaption>${topologyDiagram(!series)}</figure>`).join('')+'</div>';
  if (g.slot==='passed') return {diagram,title:'已经找到串联的依据',purpose:'从电源出发，沿同一条没有分支的通路依次经过两只电阻，再回到电源。',cue:'下一关用电压记录找故障。',body:button('next','下一关','primary')};
  if (g.slot==='reason') return {diagram,title:'这张图为什么是串联？',purpose:'沿刚才选中的那张图追踪导线，选一条能够判断接法的依据。',
    cue:'只选能够区分这两种接法的依据。',body:button('looks','两只电阻画得很靠近。')+button('path','电流只有一条通路，依次经过两只电阻。')+button('one-source','图中只有一个电源。')};
  return {diagram,title:'哪张图把甲和乙串联起来？',purpose:'两张图各有一个电源和两只电阻，导线的走法不同。',
    cue:'先选图，再说明你根据什么作判断。',body:button('map-1','图一')+button('map-2','图二')};
}

function faultData(g) {
  const fault = g.variant%2===0?'甲':'乙';
  const circuit = {supply:faultySupply[g.variant], r1:30, r2:60, closed:true, openPart:fault};
  const read = segment => meterVoltage({...circuit,...points[segment]});
  return {total:read('total'), first:read('a'), second:read('b'), fault};
}

function faultView(g) {
  const d = faultData(g);
  const diagram = faultDiagram(d);
  const conditions = '开关已合闸，电源正常，导线完好，电压表正常并按理想表处理。两只串联电阻中，只有一只内部断路。';
  if (g.slot==='passed') return {diagram,title:'四关已完成',purpose:`本题中，${d.fault}两端承受全部电源电压，另一只两端为零。`,cue:'可以换一套数据再做。',body:button('new-round','再做一套','primary')};
  if (g.slot==='reason') return {diagram,title:'哪条测量证据能定位断路？',purpose:conditions,
    cue:'选能区分甲断路和乙断路的那条。',body:button('source-ok','两只电阻整体两端有电压。')+
      button('drops',`${d.fault}两端等于整体电压，另一只两端是 0 V。`)+button('two-add','两个分段电压之和等于整体电压。')};
  return {diagram,title:'根据三次测量找出断路处',purpose:conditions,cue:'读图中的三个电压，先判断哪只电阻断路。',body:button('fault-a','甲断路')+button('fault-b','乙断路')};
}

export function gameView(g) {
  const details = g.stage<2 ? numericView(g) : g.stage===2 ? topologyView(g) : faultView(g);
  return {diagram:'',bench:null,transitionFrom:null,stage:g.stage,finished:g.stage===3 && g.slot==='passed',...details};
}

export function gameResult(g) {
  return names.map((name,index) => ({name,assisted:g.attempts[index].assisted}));
}

export function gameAct(g,id,value) {
  g.verdict = null;
  g.transitionFrom = null;
  if (id==='new-round' && g.stage===3 && g.slot==='passed') return Object.assign(g,newGame(g.round+1));
  if (id==='next' && g.slot==='passed' && g.stage<3) {
    g.stage++; g.variant=g.round; resetItem(g); return g;
  }
  if (id==='retry-case' && g.stage<2 && g.slot==='answer' && g.measured) {
    g.variant=(g.variant+1)%4; resetItem(g); return g;
  }
  if (id==='read-b' && g.stage===1 && g.slot==='read-a') {
    g.slot='reading-b'; g.transitionFrom='a'; g.feedback=null; return g;
  }
  if (id==='finish-read' && g.stage===1 && g.slot==='reading-b') {
    g.slot='answer';
    g.feedback={msg:'已换到乙两端，两次测量都留在记录里。',warn:false};
    return g;
  }
  if (g.stage<2 && g.slot==='answer') {
    if (id==='input') { g.input=String(value??''); return g; }
    if (id!=='verify') return g;
    if (value!==undefined) g.input=String(value??'');
    if (!Number.isFinite(readNumber(g.input))) {
      g.feedback={msg:'请填写一个电压数值，例如 0.5。',warn:true};
      return g;
    }
    g.feedback=null;
    if (!g.measured) g.transitionFrom=g.stage===0?'a':'b';
    g.slot='verifying'; return g;
  }
  if (g.slot==='verifying' && id==='finish-verify') {
    const d=readings(g), correct=g.stage===0?d.b:d.total;
    const submitted=readNumber(g.input);
    const right=Math.abs(submitted-correct)<1e-8;
    g.measured=true; g.slot='answer';
    const comparison=`你填了 ${submitted} V，${g.stage===0?'乙两端':'整体两端'}实测 ${volts(correct)}。`;
    const hint=g.stage===0 ? `原来甲是 ${volts(d.a)}，看看你的预测和甲合起来是否等于电源标数。`
      : '重新检查甲和乙的记录，看看两段合起来是多少。';
    const msg=right ? `预测与表盘一致，读数为 ${volts(correct)}。` : comparison+hint;
    mark(g,'value',g.input,right,msg,true);
    return g;
  }
  if (g.stage===2 && g.slot==='choose' && ['map-1','map-2'].includes(id)) {
    const right=(id==='map-1')===(g.variant%2===0);
    mark(g,'choice',id,right,right?'选对了电路图。再指出结构依据。':'看看有没有分支能让电流只经过其中一只电阻。');
    if (right) g.slot='reason';
  } else if (g.stage===2 && g.slot==='reason' && ['path','looks','one-source'].includes(id)) {
    const right=id==='path';
    mark(g,'reason',id,right,right?'沿唯一通路依次经过两只电阻，判断成立。':'两张图都可以这样画。沿线检查，从电源出发有没有岔路。',true);
  } else if (g.stage===3 && g.slot==='choose' && ['fault-a','fault-b'].includes(id)) {
    const right=(id==='fault-a')===(faultData(g).fault==='甲');
    mark(g,'choice',id,right,right?'判断正确。再选出能定位的测量证据。':'完好的电阻中没有电流时，两端电压为零。把两处分段读数再比较一次。');
    if (right) g.slot='reason';
  } else if (g.stage===3 && g.slot==='reason' && ['source-ok','drops','two-add'].includes(id)) {
    const right=id==='drops';
    mark(g,'reason',id,right,right?'这组三次测量把断路定位到了这只电阻。':'即使是另一只电阻断路，这句话也能成立。请比较两只电阻各自的读数。',true);
  }
  return g;
}
