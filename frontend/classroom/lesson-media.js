// The media clock only controls presentation. Seeking never operates the circuit
// or changes a student's selections, measurements, or challenge results.
export function createLessonMedia(clips, guide) {
  const $=id=>document.getElementById(id);
  const film=$('specimen-film'), cutaway=$('fault-film'), voice=$('teacher-voice'), bar=$('lesson-player');
  const seek=$('media-seek'), toggle=$('media-toggle'), time=$('media-time');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let id=null, active=null, following=false, started=false, frame=0, ticket=0, pendingSeek=null, delivering=false;
  const stamp=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
  const progress=(t,start,end)=>Math.min(1,Math.max(0,(t-start)/(end-start)));

  function draw() {
    if(!active) return;
    const clip=clips[id], t=pendingSeek??active.currentTime;
    const duration=Number.isFinite(active.duration)?active.duration:clip.duration;
    seek.max=duration; seek.value=t;
    const spokenTime=stamp(t)+'，共 '+stamp(duration);
    if(seek.getAttribute('aria-valuetext')!==spokenTime) seek.setAttribute('aria-valuetext',spokenTime);
    const display=stamp(t)+' / '+stamp(duration);
    if(time.textContent!==display) time.textContent=display;
    const playing=!active.paused && !active.ended;
    guide.lessonState(id,playing && delivering && !active.seeking,t,active);
    const icon=playing?'Ⅱ':'▶';
    const label=playing?'暂停讲解':active.ended?'重新播放':started?'继续讲解':id==='specimen'?'播放实物短片':active===cutaway?'播放实验演示':'播放讲解';
    if($('media-icon').textContent!==icon) $('media-icon').textContent=icon;
    if($('media-label').textContent!==label) $('media-label').textContent=label;
    if(id==='trace') {
      const split=clip.split;
      for(const [index,trace] of [...document.querySelectorAll('.teacher-trace')].entries()) {
        const line=index?progress(t,split+.18,split+(duration-split)*.41):progress(t,split*.29,split*.80);
        trace.style.setProperty('--traced',reduced.matches?Number(line>.05):line);
        trace.style.setProperty('--endpoint',Number(line>.85));
      }
    }
    // In the fault demonstration, all highlighted objects belong to the
    // student's current circuit, even if they rewind the explanation.
    let focus='';
    if(started) {
      if(id==='fault-normal') focus=t<2.6?'inside':t<4.1?'switch':t<5.55?'inside':t<7.6?'probes':t<8.9?'current':'dial';
      if(id==='fault-broken') focus=t<3.95?'inside':t<5.65?'current':t<7.62?'probes':'dial';
      if(id==='fault-healthy') focus=t<2.55?'probes':'dial';
      if(id==='read') focus='dial';
      if(id==='wire') focus='probes';
    }
    if(document.body.dataset.teachingFocus!==focus) document.body.dataset.teachingFocus=focus;
    film.hidden=!(id==='specimen' && started && !active.ended && !reduced.matches);
    cutaway.hidden=!(active===cutaway && started && !active.ended && !reduced.matches);
  }
  function tick() {
    draw();
    if(active && !active.paused && !active.ended) frame=requestAnimationFrame(tick);
  }
  function pause() {
    following=false; ticket++;
    active?.pause(); cancelAnimationFrame(frame); draw();
  }
  function setTime(value) {
    if (!active) return;
    pendingSeek=value;
    if(active.readyState>=1) {active.currentTime=value; pendingSeek=null;}
    draw();
  }
  async function play(rewind=false) {
    if(!active) return;
    guide.stopVoice();
    const current=active, attempt=++ticket;
    following=true; started=true; $('media-message').textContent='';
    if(current.error) current.load();
    if(rewind || current.ended) setTime(0);
    try { await current.play(); }
    catch(error) {
      if(attempt!==ticket || error.name==='AbortError') return;
      following=false; started=false;
      $('media-message').textContent=error.name==='NotAllowedError'?'点播放按钮开始听讲解。':'这段讲解暂时无法播放，可以继续操作或点播放重试。';
      draw();
    }
  }
  for(const media of [film,cutaway,voice]) {
    media.addEventListener('playing',()=>{if(media===active) {delivering=true;cancelAnimationFrame(frame);tick();}});
    media.addEventListener('waiting',()=>{if(media===active) {delivering=false;draw();}});
    for(const type of ['timeupdate','pause','ended','seeked']) media.addEventListener(type,()=>{if(media===active) draw();});
    media.addEventListener('loadedmetadata',()=>{
      if(media!==active) return;
      if(pendingSeek!==null) setTime(pendingSeek);
      draw();
    });
    media.addEventListener('error',()=>{
      if(media!==active || !media.error) return;
      following=false; started=false; draw();
      $('media-message').textContent='这段讲解暂时无法播放，可以继续操作或点播放重试。';
    });
  }
  toggle.addEventListener('click',()=>active?.paused?play():pause());
  $('media-replay').addEventListener('click',()=>play(true));
  seek.addEventListener('input',()=>{started=true;setTime(Number(seek.value));});
  document.addEventListener('visibilitychange',()=>{if(document.hidden && active && !active.paused) pause();});
  reduced.addEventListener('change',draw);
  function select(next,defer=false) {
    const key=Object.hasOwn(clips,next)?next:null;
    if(key===id) {
      if(defer) { ticket++;active?.pause();cancelAnimationFrame(frame); }
      draw();return;
    }
    ticket++; cancelAnimationFrame(frame);
    if(active) active.pause();
    guide.lessonState(null,false,0);
    active=null; id=key; started=false; pendingSeek=null; delivering=false;
    document.body.dataset.teachingFocus=''; film.hidden=true; cutaway.hidden=true;
    $('media-message').textContent=''; bar.hidden=!key;
    if(!key) return;
    active=key==='specimen'?film:['fault-normal','fault-broken'].includes(key)?cutaway:voice;
    active.src=clips[key].src;
    active.load(); draw();
    if(following && !document.hidden) {
      if(defer) {
        const sequence=ticket;
        return ()=>{if(sequence===ticket && id===key && following && !document.hidden) play();};
      }
      play();
    }
  }
  function showSide(side) {
    if(id!=='trace' && id!=='specimen') return;
    const position=id==='trace'?(side==='right'?clips.trace.split:0):(side==='right'?3.82:1.72);
    setTime(position);
    play();
  }
  return {select, play, pause, showSide, get cue() {return id;}};
}
