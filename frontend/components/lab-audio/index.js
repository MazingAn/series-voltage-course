// Short mechanical impacts. Each mode is [frequency in Hz, decay in seconds, amplitude].
// The switch body, its spring and the lighter probe tip resonate differently.
const sounds = {
  close: {
    strikes: [[0, .24], [.020, 1], [.030, .25]], noise: .78, tail: .17,
    modes: [[208, .024, .38], [584, .016, .28], [1530, .009, .19], [2890, .006, .1]]
  },
  open: {
    strikes: [[0, .9], [.012, .26], [.045, .38]], noise: .68, tail: .15,
    modes: [[325, .017, .22], [946, .022, .28], [2385, .012, .24]]
  },
  contact: {
    strikes: [[0, .64], [.007, .15]], noise: .47, tail: .09,
    modes: [[730, .009, .14], [1940, .014, .25], [3355, .009, .15]]
  },
  replace: {
    strikes: [[0, .60], [.039, .43]], noise: .48, tail: .14,
    modes: [[370, .020, .30], [1140, .015, .22], [2160, .011, .15]]
  }
};

function impactBuffer(context, sound) {
  const rate = context.sampleRate;
  const duration = sound.strikes.at(-1)[0] + sound.tail;
  const buffer = context.createBuffer(1, Math.ceil(duration * rate), rate);
  const samples = buffer.getChannelData(0);
  // Repeatable impact texture, with a fast noisy attack and a damped, inharmonic tail.
  let seed = 19731;
  for (const [offset, strength] of sound.strikes) {
    const start = Math.round(offset * rate);
    let previousNoise = 0;
    for (let i = start; i < samples.length; i++) {
      const t = (i - start) / rate;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      let value = (noise - previousNoise * .72) * sound.noise * Math.exp(-t / .0028);
      previousNoise = noise;
      for (const [hz, decay, gain] of sound.modes) {
        value += gain * Math.exp(-t / decay) * Math.sin(2 * Math.PI * hz * t);
      }
      samples[i] += strength * Math.min(1, t / .00075) * value * .48;
    }
  }
  return buffer;
}

const feedbackNotes = {
  right: [523.25, 783.99],
  wrong: [329.63, 261.63],
  win: [523.25, 659.25, 783.99, 1046.5]
};

function feedbackBuffer(context, name) {
  const notes = feedbackNotes[name];
  const spacing = name==='win' ? .11 : .10;
  const tail = name==='wrong' ? .12 : .23;
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(((notes.length-1)*spacing+tail)*rate), rate);
  const samples = buffer.getChannelData(0);
  notes.forEach((frequency, index) => {
    const start = Math.round(index*spacing*rate);
    for (let n=0; n<tail*rate && start+n<samples.length; n++) {
      const t=n/rate, phase=2*Math.PI*frequency*t;
      const envelope=Math.min(t/.011,1)*Math.exp(-t/(tail*.25))*Math.min(1,(tail-t)/.012);
      samples[start+n]+=.19*envelope*(Math.sin(phase)+.18*Math.sin(2*phase));
    }
  });
  return buffer;
}

export function createLabAudio(toggle, { preference = 'physicalteach.lab-audio.sound' } = {}) {
  const doc = toggle.ownerDocument;
  const view = doc.defaultView;
  const listeners = new view.AbortController();
  const label = toggle.querySelector('span') ?? toggle;
  let disposed = false;
  let enabled = true;
  try { enabled = view.localStorage.getItem(preference) !== 'muted'; } catch { /* Private/offline mode. */ }
  const Audio = view.AudioContext || view.webkitAudioContext;
  let context;
  let output;
  let generation = 0;
  const clips = new Map();

  function showState() {
    toggle.disabled = !Audio;
    toggle.setAttribute('aria-pressed', String(Boolean(Audio && enabled)));
    toggle.setAttribute('title', !Audio ? '当前浏览器无法播放操作音效' : enabled ? '关闭操作音效' : '开启操作音效');
    label.textContent = !Audio ? '音效不可用' : enabled ? '音效开' : '音效关';
  }
  function unlock() {
    if (disposed || !Audio || !enabled) return;
    if (!context) {
      try {
        context = new Audio({latencyHint:'interactive'});
        output = context.createGain();
        output.connect(context.destination);
      } catch { return; }
    }
    if (context.state !== 'running') return context.resume();
  }
  function prime() { try { unlock()?.catch(()=>{}); } catch { /* Visual controls remain available. */ } }
  // Mobile browsers can require activation on release; brief drags may not grant it.
  // Prime on the student's earlier tap/key, without making a sound.
  for (const type of ['click', 'keydown']) {
    doc.addEventListener(type, prime, { capture: true, signal: listeners.signal });
  }
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    generation++;
    if (output) output.gain.value = enabled ? 1 : 0;
    if (enabled) prime();
    try { view.localStorage.setItem(preference, enabled ? 'enabled' : 'muted'); } catch { /* In-memory preference. */ }
    showState();
  }, { signal: listeners.signal });
  showState();

  async function play(name) {
    if (disposed || !enabled || !Audio || (!Object.hasOwn(sounds, name) && !Object.hasOwn(feedbackNotes, name))) return;
    const ticket = generation;
    const gesture = performance.now();
    try {
      await unlock();
      // Do not replay stale clicks after a suspended tab or a change of preference.
      if (!enabled || generation !== ticket || context?.state !== 'running' || performance.now() - gesture > 250) return;
      if (!clips.has(name)) clips.set(name, feedbackNotes[name] ? feedbackBuffer(context,name) : impactBuffer(context,sounds[name]));
      const source = context.createBufferSource();
      source.buffer = clips.get(name);
      source.playbackRate.value = feedbackNotes[name] ? 1 : .98 + Math.random() * .04;
      source.connect(output);
      source.onended = () => source.disconnect();
      source.start();
    } catch { /* Experimental measurements also work without an audio device. */ }
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    generation++;
    listeners.abort();
    clips.clear();
    output?.disconnect();
    if (context && context.state !== 'closed') context.close().catch(() => {});
  }
  return { play, destroy };
}
