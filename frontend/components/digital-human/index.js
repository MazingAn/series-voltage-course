import portraits from './xiaozhi/sprites/portraits.webp';

const poses = ['idle', 'talk', 'success', 'retry', 'victory'];
const labels = {idle:'倾听', talk:'讲解', success:'肯定', retry:'提示', victory:'庆祝'};

function mount(host, label) {
  const doc = host.ownerDocument;
  const element = doc.createElement('div');
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', label);
  const shadow = element.attachShadow({mode:'open'});
  const style = doc.createElement('style');
  style.textContent = `
    :host { display:grid; width:100%; height:100%; container-type:size; place-items:end center; pointer-events:none; }
    .frame { width:min(100cqw,100cqh); aspect-ratio:1; background-repeat:no-repeat; background-size:500% 100%; }
    @media (prefers-reduced-motion:no-preference) {
      .arrive { animation:arrive 230ms cubic-bezier(.2,.75,.22,1); }
      @keyframes arrive { from { transform:translateY(3px) scale(.985); opacity:.82; } to { transform:none; opacity:1; } }
    }`;
  const frame = doc.createElement('div');
  frame.className = 'frame';
  frame.style.backgroundImage = 'url("' + portraits + '")';
  shadow.append(style, frame);
  host.append(element);
  return {element, frame};
}

/** An adapter for a local voice service returning audio bytes. */
export function createLocalVoice(endpoint = '/api/voice') {
  return async ({text, signal}) => {
    const response = await fetch(endpoint, {method:'POST', signal,
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({text})});
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || '本机配音服务未能合成这句台词。');
    }
    if (!response.headers.get('content-type')?.startsWith('audio/')) {
      throw new Error('此地址未连接小知的本机配音服务。');
    }
    return response.blob();
  };
}

export function createDigitalHuman(host, {synthesize, label='小知'} = {}) {
  const doc = host.ownerDocument, win = doc.defaultView;
  const {element, frame} = mount(host, label);
  const lifetime = new win.AbortController();
  const motion = win.matchMedia('(prefers-reduced-motion: reduce)');
  let binding = null, job = null, gesture = 'idle', timer = 0;
  let held = false, muted = false, disposed = false;

  function getState() {
    const media = binding?.media;
    const silent = muted || Boolean(media?.muted) || media?.volume === 0;
    const speaking = Boolean(binding?.playing && !doc.hidden && !silent && !media.paused && !media.ended);
    const pose = gesture === 'idle' && speaking ? 'talk' : gesture;
    return {renderer:'sprite', gesture, pose, speaking, muted:silent, reducedMotion:motion.matches, disposed};
  }

  function refresh() {
    if (disposed) return;
    const state = getState(), oldPose = element.dataset.pose;
    let changed = false;
    for (const key of ['renderer','gesture','pose','speaking','muted','reducedMotion']) {
      if (element.dataset[key] !== String(state[key])) {
        element.dataset[key] = String(state[key]);
        changed = true;
      }
    }
    if (oldPose !== state.pose) {
      frame.style.backgroundPosition = (poses.indexOf(state.pose) * 25) + '% bottom';
      element.setAttribute('aria-label', label + '，' + labels[state.pose]);
      if (oldPose && !motion.matches) {
        frame.classList.remove('arrive');
        void frame.offsetWidth;
        frame.classList.add('arrive');
      }
    }
    if (changed) element.dispatchEvent(new win.CustomEvent('digitalhumanchange', {bubbles:true, detail:state}));
  }

  function scheduleRest() {
    win.clearTimeout(timer);
    if (!held && gesture !== 'idle' && !binding?.playing && !job)
      timer = win.setTimeout(() => react('idle'), gesture === 'victory' ? 3200 : 2100);
  }
  function react(kind='idle', {hold=false} = {}) {
    if (disposed) return;
    gesture = poses.includes(kind) ? kind : 'idle';
    held = hold;
    scheduleRest();
    refresh();
  }
  function detach() {
    binding?.events.abort();
    binding = null;
  }
  function bind(media) {
    const events = new win.AbortController();
    const current = binding = {media, events, playing:!media.paused && media.readyState >= 3};
    const sync = event => {
      if (event.type === 'playing' || event.type === 'seeked') current.playing = !media.paused && media.readyState >= 3;
      else if (event.type !== 'volumechange') current.playing = false;
      scheduleRest();
      refresh();
    };
    for (const name of ['playing','seeked','seeking','pause','waiting','ended','error','abort','emptied','volumechange'])
      media.addEventListener(name, sync, {signal:events.signal});
    refresh();
  }
  function finish(status, error) {
    const current = job;
    job = null;
    detach();
    if (current) {
      current.controller.abort();
      if (current.audio) {
        current.audio.pause();
        current.audio.removeAttribute('src');
        current.audio.load();
      }
      if (current.objectUrl) win.URL.revokeObjectURL(current.objectUrl);
      if (error) current.reject(error);
      else current.resolve(status);
    }
    scheduleRest();
    refresh();
  }
  function stop() { finish('interrupted'); react('idle'); }
  function follow(media) {
    if (disposed) throw new Error('小知已释放');
    if (media == null) { stop(); return; }
    if (!(media instanceof win.HTMLMediaElement)) throw new TypeError('需要 audio 或 video 元素');
    if (!job && binding?.media === media) return;
    stop();
    bind(media);
  }
  function speak({text='', src, gesture:kind='idle'} = {}) {
    if (disposed) return Promise.reject(new Error('小知已释放'));
    if (!src && (!text.trim() || typeof synthesize !== 'function'))
      return Promise.reject(new Error('请提供音源，或提供台词并接入合成服务'));
    stop();
    return new Promise((resolve, reject) => {
      const current = job = {resolve, reject, controller:new win.AbortController(), audio:null, objectUrl:''};
      react(kind);
      const launch = async () => {
        const source = src || await synthesize({text, signal:current.controller.signal});
        if (job !== current) return;
        let url = typeof source === 'string' || source instanceof win.Blob ? source : source?.src;
        if (url instanceof win.Blob) url = current.objectUrl = win.URL.createObjectURL(url);
        if (typeof url !== 'string' || !url) throw new TypeError('语音源需要可播放的 URL 或 Blob');
        const audio = current.audio = doc.createElement('audio');
        audio.muted = muted;
        bind(audio);
        const options = {signal:current.controller.signal};
        audio.addEventListener('ended', () => { if (job === current) finish('ended'); }, options);
        audio.addEventListener('error', () => {
          if (job === current) finish(null, new Error('这段语音未能播放。'));
        }, options);
        audio.src = url;
        await audio.play();
      };
      launch().catch(error => { if (job === current) finish(null, error); });
    });
  }
  function setMuted(value) {
    muted = Boolean(value);
    if (job?.audio) job.audio.muted = muted;
    refresh();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    lifetime.abort();
    finish('interrupted');
    win.clearTimeout(timer);
    element.remove();
  }
  doc.addEventListener('visibilitychange', refresh, {signal:lifetime.signal});
  motion.addEventListener('change', refresh, {signal:lifetime.signal});
  refresh();
  return {element, speak, follow, react, stop, setMuted, getState, dispose};
}
