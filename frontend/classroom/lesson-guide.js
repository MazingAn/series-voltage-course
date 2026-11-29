import { createDigitalHuman } from '../components/digital-human/index.js';

// These headings describe the trigger, so even the list of lines can be used
// without looking up an answer. Later groups stay folded until requested.
const sections={
  lesson:[
    ['认识两端',[['specimen','观察实物'],['trace-left','沿乙的左引脚找接点'],['trace-right','沿乙的右引脚找接点'],['locate','自己找甲的两端']]],
    ['接表与测量',[['wire','拖动表笔'],['read','读表盘'],['measure-b','换到乙'],['measure-total','测整体']]],
    ['比较两组实验',[['decision','判断第一组证据'],['contrast','换一只电阻'],['compare','比较实测值'],['recap','分压规律']]],
    ['断路与挑战',[['fault-normal','乙完好时'],['fault-broken','乙内部断开'],['fault-healthy','改测完好的甲'],['fault-explain','解释两段电压'],['challenge','进入挑战']]]
  ],
  reaction:[
    ['找接点与接表',[['ends-ok','找到了甲的两端'],['ends-wide','选的范围太大'],['ends-other','选到了另一只电阻'],['wires-ok','表笔接对了'],['same-node','两支表笔在同一点'],['reversed','表笔方向相反'],['span','测量范围有误'],['drop-miss','线头没有落在接点']]],
    ['读数与实验判断',[['enter-number','还需要一个数值'],['range','超出表的量程'],['read-retry','重新读表'],['read-ok','读数确认'],['evidence-retry','回看证据'],['evidence-ok','判断有依据'],['fault-loop','一处断开与全回路的电流']]],
    ['四关挑战',[['predict-retry','修正预测'],['predict-ok','预测与实测一致'],['path-retry','重新辨认串联'],['fault-retry','重新定位断路'],['win','完成四关']]]
  ]
};
const states={idle:'实验搭档',lesson:'正在讲解',success:'✓ 做对了',retry:'↺ 再试一次',input:'等你填写',victory:'★ 四关通关'};
const preciseStates={'ends-ok':'✓ 接点正确','wires-ok':'✓ 接表正确','read-ok':'✓ 读数正确','predict-ok':'✓ 预测准确',
  'ends-wide':'↺ 检查范围','ends-other':'↺ 检查范围','reversed':'↺ 检查方向','same-node':'↺ 检查接点','drop-miss':'↺ 重新拖动','range':'↺ 查看量程'};
const $=id=>document.getElementById(id);
export function createLessonGuide(catalog, pauseLesson) {
  const dock=$('guide-dock'), voice=$('guide-voice');
  const presenter=createDigitalHuman($('guide-portrait'),{label:'数字实验员小知'});
  const dialog=$('script-dialog'), list=$('script-lines'), mute=$('guide-mute');
  const media=[$('teacher-voice'),$('specimen-film'),$('fault-film'),voice];
  const lines=new Map();
  for(const groups of Object.values(sections)) for(const [,rows] of groups) for(const [id,label] of rows) {
    const trace=id==='trace-left'||id==='trace-right';
    const clip=catalog[trace?'trace':id];
    if(!clip) throw new Error('缺少向导配音 '+id);
    lines.set(id,{label,clip,src:clip.src,text:id==='trace-right'?clip.rightText:clip.text,
      start:id==='trace-right'?clip.split:0,end:id==='trace-left'?clip.split:Infinity});
  }
  let muted=false, generation=0, playing=null, pending=null, lastTeacher=null;
  let followed=null, track=null, pageKey='', lastLine='', previewButton=null;
  const pref='physicalteach.series-voltage.guide-muted';
  try { muted=localStorage.getItem(pref)==='1'; } catch { /* Local storage is optional. */ }
  function follow(element,clip) {
    if(element===followed && clip===track) return;
    followed=element;track=clip;
    if(element) presenter.follow(element,clip);
    else presenter.stop();
  }
  dock.dataset.speaking='false';
  presenter.element.addEventListener('digitalhumanchange',()=>{dock.dataset.speaking=String(presenter.getState().speaking);});
  function show(kind,text,label=states[kind]) {
    dock.dataset.kind=kind;
    $('guide-state').textContent=label;
    if(text!==lastLine) { $('guide-line').textContent=text; lastLine=text; }
  }
  function syncVolume() {
    media.forEach(m=>{m.muted=muted;});
    mute.setAttribute('aria-pressed',String(!muted));
    mute.title=muted?'开启向导语音':'关闭向导语音';
  }
  syncVolume();
  function stopVoice() {
    generation++; pending=null; playing=null;
    if(previewButton) {previewButton.textContent='试听';previewButton.setAttribute('aria-label','试听：'+lines.get(previewButton.dataset.line).label);previewButton.setAttribute('aria-pressed','false');previewButton=null;}
    voice.pause(); voice.muted=muted;
    if(followed===voice) follow(null,null);
  }
  function interrupt() { stopVoice(); pauseLesson(); }
  function finishVoice() {
    const next=pending;
    stopVoice();
    if(next && !document.hidden) next();
  }
  voice.addEventListener('ended',()=>{if(playing && voice.ended) finishVoice();});
  voice.addEventListener('error',()=>{if(playing && voice.error) {
    if(previewButton) $('script-status').textContent='未能播放这句，可再次试听。';
    finishVoice();
  }});
  voice.addEventListener('timeupdate',()=>{if(playing && voice.currentTime>=playing.end) finishVoice();});
  async function speak(id,then,button=null) {
    stopVoice();
    const line=lines.get(id), ticket=generation;
    if(!line || document.hidden || (muted && !button)) {then?.();return;}
    playing=line; pending=then;
    if(button) {voice.muted=false;previewButton=button;button.textContent='停止';button.setAttribute('aria-label','停止试听：'+line.label);button.setAttribute('aria-pressed','true');}
    try {
      voice.src=line.src;
      follow(voice,line.clip);
      if(line.start) voice.currentTime=line.start;
      await voice.play();
    } catch {
      if(ticket!==generation) return;
      if(button) $('script-status').textContent='未能播放这句，可再次试听。';
      finishVoice();
    }
  }
  mute.addEventListener('click',()=>{
    muted=!muted; try {localStorage.setItem(pref,muted?'1':'0');} catch { /* In-memory preference. */ }
    syncVolume();
  });
  function stage(key) {
    if(key===pageKey) return;
    pageKey=key; stopVoice(); presenter.react('idle'); lastTeacher=null;
    const cue=key==='specimen'?'点「播放实物短片」，一起看看电阻的两根引脚。':$('cue').textContent;
    show('idle',cue);
  }
  function lessonState(id, audible, elapsed, element) {
    if(!playing) follow(element??null,catalog[id]??null);
    if(audible) {
      const key=id==='trace'?(elapsed<catalog.trace.split?'trace-left':'trace-right'):id;
      if(lastTeacher!==key || dock.dataset.kind!=='lesson') {
        lastTeacher=key;
        if(lines.has(key)) show('lesson',lines.get(key).text);
      }
    } else if(dock.dataset.kind==='lesson') {
      $('guide-state').textContent='实验搭档';lastTeacher=null;
    }
  }
  function react(kind,id,then) {
    const line=lines.get(id);
    if(!line) return;
    lastTeacher=null; show(kind,line.text,preciseStates[id]);
    if(!document.querySelector('dialog[open]')) speak(id,then);
    presenter.react(kind==='input'?'idle':kind);
  }
  function script(section,preferred=null) {
    stopVoice(); $('script-status').textContent='';
    for(const button of dialog.querySelectorAll('[data-lines]')) button.setAttribute('aria-pressed',String(button.dataset.lines===section));
    list.replaceChildren();
    const groups=sections[section];
    const chosen=groups.find(([,rows])=>rows.some(([id])=>id===preferred))??groups[0];
    for(const group of groups) {
      const [name,rows]=group, details=document.createElement('details'), title=document.createElement('summary'), ul=document.createElement('ul');
      details.open=group===chosen;title.textContent=name;details.append(title,ul);list.append(details);
      for(const [id,label] of rows) {
        const li=document.createElement('li'), copy=document.createElement('div'), lead=document.createElement('strong'), p=document.createElement('p'), button=document.createElement('button');
        lead.textContent=label;p.textContent=lines.get(id).text;copy.append(lead,p);
        button.type='button';button.className='script-listen';button.dataset.line=id;button.textContent='试听';
        button.setAttribute('aria-label','试听：'+label);button.setAttribute('aria-pressed','false');
        if(id===preferred) li.className='current-line';
        li.append(copy,button);ul.append(li);
      }
    }
    list.scrollTop=0;
  }
  $('guide-script').addEventListener('click',()=>{
    const recent=Array.from(lines).find(([,row])=>row.text===lastLine)?.[0];
    const section=['success','retry','victory'].includes(dock.dataset.kind)?'reaction':'lesson';
    interrupt();script(section,recent);dialog.showModal();
    const current=list.querySelector('.current-line');current?.scrollIntoView({block:'nearest'});
  });
  dialog.addEventListener('click',event=>{
    const tab=event.target.closest('[data-lines]');
    if(tab) {script(tab.dataset.lines);return;}
    const button=event.target.closest('[data-line]');
    if(!button) return;
    if(button===previewButton) {stopVoice();return;}
    $('script-status').textContent=muted?'仅试听这一句，课堂语音仍为静音。':'';
    speak(button.dataset.line,null,button);
  });
  function stopAudition() {stopVoice();syncVolume();}
  dialog.addEventListener('submit',stopAudition);
  dialog.addEventListener('cancel',stopAudition);
  dialog.addEventListener('close',stopAudition);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) stopVoice();
  });
  function score(active) {
    if(active) $('score-dialog').insertBefore(dock,$('score-list'));
    else $('guide-home').append(dock);
  }
  return {stage,react,lessonState,stopVoice,interrupt,score};
}
