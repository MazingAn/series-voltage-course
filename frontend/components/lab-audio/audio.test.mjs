import test from 'node:test';
import assert from 'node:assert/strict';
import { createLabAudio } from './index.js';

test('muting survives remount and disposing stops sounds and document listeners', async () => {
  let played = 0, closed = 0, opened = 0;
  class Audio {
    constructor() { opened++; }
    sampleRate = 8000;
    state = 'running';
    createGain() { return { gain: {}, connect() {}, disconnect() {} }; }
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
    createBufferSource() { return { playbackRate: {}, connect() {}, start() { played++; } }; }
    async close() { closed++; }
  }
  const store = new Map();
  const doc = new EventTarget();
  doc.defaultView = { AudioContext: Audio, AbortController, localStorage: {
    getItem: key => store.get(key), setItem: (key, value) => store.set(key, value)
  }};
  const button = new EventTarget();
  button.ownerDocument = doc;
  button.setAttribute = () => {};
  button.querySelector = () => null;
  const audio = createLabAudio(button, { preference: 'test.sound' });
  assert.equal(opened, 0);
  await audio.play('contact');
  await audio.play('win');
  assert.equal(played, 2);
  button.dispatchEvent(new Event('click'));
  assert.equal(store.get('test.sound'), 'muted');
  await audio.play('contact');
  audio.destroy();
  audio.destroy();
  button.dispatchEvent(new Event('click'));
  doc.dispatchEvent(new Event('keydown'));
  await audio.play('right');
  assert.deepEqual([opened, played, closed], [1, 2, 1]);
  assert.equal(store.get('test.sound'), 'muted');
  const remount = createLabAudio(button, { preference: 'test.sound' });
  assert.equal(button.textContent, '音效关');
  button.dispatchEvent(new Event('click'));
  await remount.play('close');
  assert.equal(played, 3);
  remount.destroy();
});
