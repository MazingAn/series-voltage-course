import meterShell from './meter-shell.webp';
import { meterReading, dial } from './reading.js';

const NS = 'http://www.w3.org/2000/svg';
const mounts = new WeakMap();
const pendingGestures = new WeakMap();
const pendingTransfers = new WeakMap();
let instanceId = 0;

function polar(angle, radius) {
  const radians = angle * Math.PI / 180;
  return [dial.x + radius * Math.sin(radians), dial.y - radius * Math.cos(radians)];
}

function scaleMarkup(range, angle) {
  const ticks = [];
  for (let i = 0; i <= 30; i++) {
    const degrees = dial.start + dial.sweep * i / 30;
    const major = i % 10 === 0;
    const middle = i % 5 === 0;
    const [x1, y1] = polar(degrees, dial.radius);
    const [x2, y2] = polar(degrees, dial.radius - (major ? 13 : middle ? 10 : 6));
    ticks.push(`<line data-meter-tick="${i}" class="svb-tick" stroke-width="${major ? 2.25 : middle ? 1.7 : 1.15}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    if (major) {
      // Print numerals inside the sweep, clear of the leads above the glass.
      const [x, y] = polar(degrees, dial.radius - 25);
      const value = Number((range * i / 30).toPrecision(6));
      ticks.push(`<text class="svb-scale-number" x="${x}" y="${y}">${value}</text>`);
    }
  }
  const [startX, startY] = polar(dial.start, dial.radius);
  const [endX, endY] = polar(dial.start + dial.sweep, dial.radius);
  return `<path d="M${startX} ${startY} A${dial.radius} ${dial.radius} 0 0 1 ${endX} ${endY}" class="svb-scale-arc"/>
    ${ticks.join('')}
    <text x="240" y="224" class="svb-unit">V</text>
    <path d="M230 231h20m-20 4h5m3 0h5m3 0h4" stroke="#525954" stroke-width="1.1"/>
    <g data-meter-needle transform="rotate(${angle} ${dial.x} ${dial.y})">
      <path d="M239 272l.5-106h.7l1.3 106z" fill="#344542" opacity=".2" transform="translate(1.2 1)"/>
      <path d="M238.7 273l.9-107.5.6-.4 1.3 108z" fill="#ba4430"/>
    </g>
    <circle cx="240" cy="272" r="4.8" fill="#384548"/>
    <circle cx="240" cy="271.7" r="2.7" fill="#9eacaa"/>`;
}


function instrumentDefs(id) {
  return `<defs>
    <linearGradient id="${id}-red" x2=".18" y2="1"><stop stop-color="#db745c"/><stop offset="1" stop-color="#b54836"/></linearGradient>
    <linearGradient id="${id}-black" x2=".18" y2="1"><stop stop-color="#5e6d70"/><stop offset="1" stop-color="#354448"/></linearGradient>
    <linearGradient id="${id}-metal" x2=".18" y2="1"><stop stop-color="#e2e8e8"/><stop offset=".42" stop-color="#aab9ba"/><stop offset="1" stop-color="#75888b"/></linearGradient>
  </defs>`;
}

function probeTip(lead, node, terminals) {
  const side = lead === 'red' ? -1 : 1;
  return node ? { x: terminals[node].x + side * 2.5, y: terminals[node].y + 1 }
    : { x: lead === 'red' ? 89 : 391, y: lead === 'red' ? 168 : 180 };
}

function cablePath(lead, jack, tip) {
  const side = lead === 'red' ? -1 : 1;
  const edge = lead === 'red' ? 25 : 455;
  const endX = tip.x + side * 46;
  const endY = tip.y + 34;
  const lane = Math.min(245, Math.max(122, endY - 9));
  const bend = Math.sign(endX - edge) * Math.min(40, Math.abs(endX - edge) * .46);
  return `M${jack.x} ${jack.y} C${jack.x + side * 12} ${jack.y + 37} ${edge + side * 9} 322 ${edge} 246
    C${edge + side * 2} 195 ${edge} ${lane + 2} ${edge + bend} ${lane}
    C${edge + bend * 1.65} ${lane - 2} ${endX - side * 9} ${endY + 4} ${endX} ${endY}`;
}

function leadWire(lead, node, jack, id, terminals) {
  const tip = probeTip(lead, node, terminals);
  const side = lead === 'red' ? -1 : 1;
  const cable = cablePath(lead, jack, tip);
  return `<g class="svb-cable svb-${lead}" data-probe-wire="${lead}">
    <path class="svb-cable-edge" d="${cable}"/><path class="svb-cable-core" d="${cable}"/>
    <g data-probe-tip="${lead}" transform="translate(${tip.x} ${tip.y})">
      <g transform="scale(${side} 1) rotate(36.25)">
        <path data-tip-metal d="M0 0 5-1.3 20-1.8 20 1.7 5 1.4z" fill="url(#${id}-metal)" stroke="#657779" stroke-width=".55"/>
        <path d="M18-2.2 22-4.6 47-5.1 51-3.8 56-2.4V2.8L51 4.2 47 5.7 22 5.1 18 2.3z" class="svb-insulator" fill="url(#${id}-${lead})"/>
        <rect x="21.5" y="-7.7" width="4" height="15.6" rx="1.5" fill="url(#${id}-${lead})" class="svb-insulator"/>
        <path d="M28-3.4h16" stroke="${lead === 'red' ? '#eda191' : '#a2a79a'}" stroke-width="1.3" opacity=".8"/>
        <path d="M44-3.5v7.5m3-7.4v6.6m3-5.9v5" class="svb-grip-collar"/>
        <path d="M31 1h7${lead === 'red' ? 'm-3.5-3.5v7' : ''}" class="svb-grip-mark"/>
      </g>
    </g>
  </g>`;
}

function jackPosition(red, zoom) {
  return { x: 240 + (red ? -67 : 67) * zoom, y: 231 + (282 - 231) * zoom };
}

function meter(state, angle, id, zoom) {
  const sockets = [['red',173,'＋'], ['black',307,'−']].map(([lead,x,mark]) => `
    <g data-probe-socket="${lead}">
      <circle cx="${x}" cy="282" r="8.7" fill="#26383a" stroke="#94a4a0" stroke-width=".7"/>
      <circle cx="${x}" cy="282" r="6.6" fill="url(#${id}-${lead})"/>
      <circle cx="${x}" cy="282" r="3" fill="#283036"/>
      <text x="${x+(lead==='red'?15:-15)}" y="282" class="svb-socket-mark">${mark}</text>
    </g>`).join('');
  // The photograph is an unmarked shell. Only the live instrument supplies readings.
  const face = state.meterCovered
    ? `<rect x="111" y="138" width="258" height="121" rx="3.5" fill="#d3ddda"/>
       <text class="svb-cover-text" x="240" y="202">表盘已遮住</text>`
    : `<g transform="translate(0 -18)">${scaleMarkup(state.range,angle)}</g>`;
  return `<g class="svb-meter" transform="translate(240 231) scale(${zoom}) translate(-240 -231)">
    <image class="svb-meter-shell" x="96" y="117" width="288" height="201" preserveAspectRatio="none" href="${meterShell}"/>
    ${face}${sockets}<text x="240" y="283" class="svb-meter-label">直流电压表</text>
  </g>`;
}

function positionProbe({ wire, button, shaft }, lead, jack, tip) {
  const path = cablePath(lead, jack, tip);
  wire.querySelector('.svb-cable-core').setAttribute('d', path);
  wire.querySelector('.svb-cable-edge').setAttribute('d', path);
  wire.querySelector('[data-probe-tip]').setAttribute('transform', `translate(${tip.x} ${tip.y})`);
  if (!button || !shaft) return;
  button.style.left = (tip.x + (lead === 'red' ? -32 : 32)) / 4.8 + '%';
  button.style.top = (tip.y + 23) / 3.25 + '%';
  shaft.style.left = (tip.x + (lead === 'red' ? -22.5 : 22.5)) / 4.8 + '%';
  shaft.style.top = (tip.y + 16.5) / 3.25 + '%';
}

function enableProbes(figure, state, jacks, signal) {
  const stage = figure.querySelector('.svb-stage');
  const note = figure.querySelector('.svb-readout-state');
  const savedNote = note.textContent;
  const savedStatus = figure.dataset.meterStatus;
  const needle = stage.querySelector('[data-meter-needle]');
  const savedAngle = needle?.getAttribute('transform');
  const help = figure.querySelector('.svb-key-help');
  const probes = {};
  let drag = null;
  let candidate = null;

  function highlight(node) {
    candidate = node;
    for (const target of stage.querySelectorAll('[data-drop-node]')) {
      target.classList.toggle('is-target', target.dataset.dropNode === node);
    }
  }

  function paint(lead, tip) {
    positionProbe(probes[lead], lead, jacks[lead], tip);
  }

  function local(event, box) {
    return { x: (event.clientX - box.left) * 480 / box.width, y: (event.clientY - box.top) * 325 / box.height };
  }

  function update(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
    const { lead } = drag;
    if (!drag.moved) {
      drag.moved = true;
      stage.dataset.dragging = lead;
      state.onContactChange?.(figure, null, null);
      figure.dataset.meterStatus = state.meterCovered ? 'covered' : 'floating';
      needle?.setAttribute('transform', `rotate(${dial.start} ${dial.x} ${dial.y})`);
      figure.querySelector('[data-lead-state="' + lead + '"]').textContent = probes[lead].name + '移动中';
    }
    const box = stage.getBoundingClientRect();
    const point = local(event, box);
    const tip = { x: point.x + drag.offsetX, y: point.y + drag.offsetY };
    const scale = box.width / 480;
    let target = null;
    let nearest = 25;
    if (point.x >= 0 && point.x <= 480 && point.y >= 0 && point.y <= 325) {
      for (const [node, { x, y }] of Object.entries(state.terminals)) {
        const distance = scale * Math.min(Math.hypot(x - point.x, y - point.y), Math.hypot(x - tip.x, y - tip.y));
        if (distance < nearest) { nearest = distance; target = node; }
      }
    }
    highlight(target);
    paint(lead, target && nearest < 8 ? probeTip(lead, target, state.terminals) : tip);
    const label = target ? '松开，接到 ' + target + ' 点' : '拖向接点 ' + Object.keys(state.terminals).join('、');
    if (note.textContent !== label) note.textContent = label;
  }

  function finish(event, cancelled) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    if (!cancelled) update(event);
    const { lead, pointerId, moved, container } = drag;
    const target = candidate;
    drag = null;
    pendingGestures.delete(container);
    if (stage.hasPointerCapture(pointerId)) stage.releasePointerCapture(pointerId);
    window.removeEventListener('blur', cancelOnBlur);
    window.removeEventListener('keydown', cancelOnEscape);
    delete stage.dataset.dragging;
    state.onContactChange?.(figure, state.red, state.black);
    highlight(null);
    paint(lead, probeTip(lead, state[lead], state.terminals));
    figure.dataset.meterStatus = savedStatus;
    if (needle) needle.setAttribute('transform', savedAngle);
    figure.querySelector('[data-lead-state="' + lead + '"]').textContent = probes[lead].restLabel;
    note.textContent = savedNote;
    if (moved && !cancelled) {
      if (target) state.onConnect?.(lead, target);
      else state.onMiss?.(lead);
    }
  }

  function cancelOnBlur() { finish(null, true); }
  function cancelOnEscape(event) {
    if (event.key === 'Escape') { event.preventDefault(); finish(null, true); }
  }
  function begin(event, lead, point) {
    if (drag || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    highlight(null);
    const tip = probeTip(lead, state[lead], state.terminals);
    const container = figure.parentElement;
    drag = { lead, container, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      offsetX: tip.x - point.x, offsetY: tip.y - point.y, moved: false };
    pendingGestures.set(container, cancelOnBlur);
    stage.setPointerCapture(event.pointerId);
    window.addEventListener('blur', cancelOnBlur);
    window.addEventListener('keydown', cancelOnEscape);
  }
  stage.dataset.grabbable = 'true';
  // Native touch handling on the grip can suppress the first subsequent button
  // tap in Chromium. Only the two grab zones own their touch gesture.
  stage.addEventListener('touchstart', event => {
    if (event.target.closest('[data-lead], [data-probe-shaft]') && event.cancelable) event.preventDefault();
  }, { passive: false, signal });
  stage.addEventListener('pointerdown', event => {
    const handle = event.target.closest('[data-lead]');
    const tip = event.target.closest('[data-probe-shaft]');
    if (!handle && !tip) return;
    const point = local(event, stage.getBoundingClientRect());
    let lead = handle ? handle.dataset.lead : tip.dataset.probeShaft;
    if (tip && state.red && state.red === state.black) {
      // The tips meet from opposite sides of one socket. Resolve the overlap
      // geometrically so SVG paint order cannot steal the other probe.
      lead = point.x < state.terminals[state.red].x ? 'red' : 'black';
    }
    begin(event, lead, point);
  }, { signal });
  stage.addEventListener('contextmenu', event => {
    if (event.target.closest('[data-lead], [data-probe-shaft]')) event.preventDefault();
  }, { signal });
  stage.addEventListener('pointermove', update, { signal });
  stage.addEventListener('pointerup', event => finish(event, false), { signal });
  stage.addEventListener('pointercancel', event => finish(event, true), { signal });
  stage.addEventListener('lostpointercapture', event => finish(event, true), { signal });

  for (const lead of ['red', 'black']) {
    const name = lead === 'red' ? '红' : '黑';
    const wire = stage.querySelector('[data-probe-wire="' + lead + '"]');
    const restLabel = figure.querySelector('[data-lead-state="' + lead + '"]').textContent;
    const button = document.createElement('button');
    const shaft = document.createElement('span');
    shaft.className = 'svb-shaft-hit';
    shaft.dataset.probeShaft = lead;
    shaft.setAttribute('aria-hidden', 'true');
    button.type = 'button';
    button.className = 'svb-touch';
    button.dataset.lead = lead;
    button.setAttribute('aria-label', name + '线头，' + (state[lead] ? '已接 ' + state[lead] + ' 点' : '悬空'));
    button.setAttribute('aria-describedby', help.id);
    const nodes = Object.keys(state.terminals);
    const shortcuts = nodes.filter(node => /^[A-Za-z0-9]$/.test(node));
    button.setAttribute('aria-keyshortcuts', [...shortcuts, 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape'].join(' '));
    probes[lead] = { wire, button, shaft, name, restLabel };
    stage.append(shaft, button);
    paint(lead, probeTip(lead, state[lead], state.terminals));
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) figure.classList.add('svb-keyboard-help');
    }, { signal });
    button.addEventListener('blur', () => {
      if (!drag) { highlight(null); note.textContent = savedNote; }
    }, { signal });
    button.addEventListener('keydown', event => {
      if (drag || event.altKey || event.ctrlKey || event.metaKey) return;
      figure.classList.add('svb-keyboard-help');
      const key = event.key;
      const node = shortcuts.find(id => id.toLowerCase() === key.toLowerCase());
      if (node) {
        event.preventDefault();
        state.onConnect?.(lead, node);
      } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
        event.preventDefault();
        const current = nodes.indexOf(candidate ?? state[lead]);
        const next = current < 0 ? (key === 'ArrowRight' ? 0 : nodes.length - 1)
          : (current + (key === 'ArrowRight' ? 1 : -1) + nodes.length) % nodes.length;
        highlight(nodes[next]);
        note.textContent = name + '线头选中 ' + candidate + '，按回车接线';
      } else if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        if (candidate) state.onConnect?.(lead, candidate);
        else {
          highlight(state[lead] ?? nodes[0]);
          note.textContent = name + '线头选中 ' + candidate + '，用方向键调整或按回车接线';
        }
      } else if (key === 'Escape') {
        event.preventDefault();
        highlight(null);
        note.textContent = savedNote;
      }
    }, { signal });
  }
}

function ease(t) {
  const p = Math.max(0, Math.min(1, t));
  return p * p * (3 - 2 * p);
}

function runTransfer(container, figure, state, jacks, final) {
  const from = state.transitionFrom;
  const leads = ['red', 'black'];
  const moving = leads.filter(lead => from[lead] !== state[lead]);
  if (!moving.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    figure.dataset.benchTransition = 'complete';
    figure.dataset.transferPhase = 'complete';
    return;
  }
  const stage = figure.querySelector('.svb-stage');
  const needle = figure.querySelector('[data-meter-needle]');
  const note = figure.querySelector('.svb-readout-state');
  const origin = readoutFor(state, from.red, from.black);
  const tracks = moving.map((lead, index) => ({
    lead, name: lead === 'red' ? '红' : '黑', departure: 55 + index * 32, arrival: 465 + index * 32,
    start: probeTip(lead, from[lead], state.terminals), end: probeTip(lead, state[lead], state.terminals),
    label: figure.querySelector('[data-lead-state="' + lead + '"]'),
    wire: stage.querySelector('[data-probe-wire="' + lead + '"]'),
    button: stage.querySelector('[data-lead="' + lead + '"]'),
    shaft: stage.querySelector('[data-probe-shaft="' + lead + '"]')
  }));
  const lastContact = tracks.at(-1).arrival;
  const duration = 760;
  const startTime = performance.now();
  figure.dataset.benchTransition = 'running';
  stage.inert = true;
  let frame;
  function draw(elapsed) {
    const phase = elapsed < 55 ? 'origin' : elapsed < lastContact ? 'moving' : elapsed < duration ? 'settling' : 'complete';
    if (phase !== figure.dataset.transferPhase) {
      figure.dataset.transferPhase = phase;
      if (phase==='origin') state.onContactChange?.(figure, from.red, from.black);
      else if (phase==='moving') state.onContactChange?.(figure, null, null);
      else state.onContactChange?.(figure, state.red, state.black);
      figure.dataset.meterStatus = state.meterCovered ? 'covered'
        : phase === 'origin' ? origin.status : phase === 'moving' ? 'floating' : final.status;
      note.textContent = state.meterCovered ? final.message
        : phase === 'origin' ? origin.message : phase === 'moving' ? '正在移动表笔'
        : phase === 'settling' ? '表笔已接好，指针正在偏转' : final.message;
    }
    for (const track of tracks) {
      const { lead, start, end } = track;
      const t = ease((elapsed - track.departure) / (track.arrival - track.departure));
      const lift = t > 0 && t < 1 ? Math.sin(Math.PI * t) * (lead === 'red' ? 19 : 27) : 0;
      const tip = { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t + lift };
      positionProbe(track, lead, jacks[lead], tip);
      const node = t === 0 ? from[lead] : state[lead];
      const text = track.name + (t > 0 && t < 1 ? '移动中' : node ? '接 ' + node : '线头');
      if (track.label.textContent !== text) track.label.textContent = text;
    }
    if (needle) {
      const angle = elapsed < lastContact
        ? origin.angle + (dial.start - origin.angle) * ease((elapsed - 55) / 165)
        : dial.start + (final.angle - dial.start) * ease((elapsed - lastContact) / (duration - lastContact));
      needle.setAttribute('transform', `rotate(${angle} ${dial.x} ${dial.y})`);
    }
  }
  function tick(now) {
    if (!container.contains(figure)) { pendingTransfers.delete(container); return; }
    const elapsed = now - startTime;
    draw(elapsed);
    if (elapsed < duration) {
      frame = requestAnimationFrame(tick);
    } else {
      figure.dataset.benchTransition = 'complete';
      stage.inert = false;
      pendingTransfers.delete(container);
    }
  }
  draw(0);
  frame = requestAnimationFrame(tick);
  pendingTransfers.set(container, () => { cancelAnimationFrame(frame); pendingTransfers.delete(container); });
}


function readoutFor(state, red, black) {
  const voltage = red && black ? state.voltageBetween(red, black) : null;
  return meterReading({ red, black, voltage, range: state.range, covered: state.meterCovered, zeroMessage: state.zeroMessage });
}

function cancelInteractions(container) {
  pendingGestures.get(container)?.();
  pendingTransfers.get(container)?.();
  mounts.get(container)?.controller.abort();
}

export function disposeVoltmeter(container) {
  cancelInteractions(container);
  mounts.get(container)?.figure.remove();
  mounts.delete(container);
}

function defaultCircuit(terminals) {
  // Create SVG elements through the DOM so terminal names remain plain text.
  const group = document.createElementNS(NS, 'g');
  for (const [name, { x, y }] of Object.entries(terminals)) {
    const target = document.createElementNS(NS, 'g');
    target.dataset.dropNode = name;
    const ring = document.createElementNS(NS, 'circle');
    ring.setAttribute('class', 'svb-drop-ring');
    const socket = document.createElementNS(NS, 'circle');
    for (const circle of [ring, socket]) {
      circle.setAttribute('cx', x);
      circle.setAttribute('cy', y);
    }
    ring.setAttribute('r', '16');
    socket.setAttribute('r', '7');
    socket.setAttribute('fill', '#526664');
    const label = document.createElementNS(NS, 'text');
    label.setAttribute('x', x);
    label.setAttribute('y', y - 12);
    label.textContent = name;
    target.append(ring, socket, label);
    group.append(target);
  }
  return group;
}

export function renderVoltmeter(container, options) {
  const state = { range: 3, interactive: true, focusMeter: false, ...options };
  if (!state.terminals || !Object.keys(state.terminals).length || typeof state.voltageBetween !== 'function') {
    throw new TypeError('请提供接点坐标和两点间电压函数');
  }
  for (const [name, point] of Object.entries(state.terminals)) {
    if (!name || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) throw new TypeError('接点须有名称和有限坐标');
  }
  if (typeof state.red !== 'string' || !Object.hasOwn(state.terminals, state.red)) state.red = null;
  if (typeof state.black !== 'string' || !Object.hasOwn(state.terminals, state.black)) state.black = null;
  const readout = readoutFor(state, state.red, state.black);
  const { status, message, angle } = readout;
  const id = 'svb-' + (++instanceId);
  const zoom = state.focusMeter ? 1.09 : 1;
  const redJack = jackPosition(true, zoom);
  const blackJack = jackPosition(false, zoom);
  const previous = container.contains(document.activeElement) ? document.activeElement : null;
  const oldLead = previous?.dataset.lead;
  const figure = document.createElement('div');
  figure.className = 'sv-bench';
  figure.dataset.meterStatus = status;
  figure.dataset.meterCovered = String(Boolean(state.meterCovered));
  figure.dataset.benchTransition = 'idle';
  figure.dataset.transferPhase = 'idle';
  const stage = document.createElement('div');
  stage.className = 'svb-stage svb-physical-stage';
  const diagram = document.createElementNS(NS, 'svg');
  diagram.classList.add('svb-diagram');
  diagram.setAttribute('viewBox', '0 0 480 325');
  diagram.setAttribute('role', 'img');
  diagram.setAttribute('aria-label', state.description ?? `直流电压表，量程 ${state.range} 伏`);
  const red = leadWire('red', state.red, redJack, id, state.terminals);
  const black = leadWire('black', state.black, blackJack, id, state.terminals);
  diagram.innerHTML = instrumentDefs(id) + (state.renderCircuit?.(id) ?? '') + meter(state, angle, id, zoom) + black + red;
  if (!state.renderCircuit) diagram.insertBefore(defaultCircuit(state.terminals), diagram.querySelector('.svb-meter'));
  stage.append(diagram);
  const footer = document.createElement('div');
  footer.className = 'svb-footer';
  const terminals = document.createElement('span');
  terminals.className = 'svb-connections';
  for (const [lead, name] of [['red', '红'], ['black', '黑']]) {
    const connection = document.createElement('span');
    const swatch = document.createElement('i');
    swatch.className = 'svb-swatch ' + lead;
    const label = document.createElement('span');
    label.dataset.leadState = lead;
    label.textContent = name + (state[lead] ? '接 ' + state[lead] : '线头');
    connection.append(swatch, label);
    terminals.append(connection);
  }
  const note = document.createElement('span');
  note.className = 'svb-readout-state';
  note.setAttribute('role', 'status');
  note.textContent = message;
  footer.append(terminals, note);
  figure.append(stage, footer);
  state.onContactChange?.(figure, state.red, state.black);
  const controller = new AbortController();
  if (state.interactive) {
    // Keep the help row in place for this wiring step when the student switches to a mouse.
    if (mounts.get(container)?.figure.classList.contains('svb-keyboard-help')) figure.classList.add('svb-keyboard-help');
    const help = document.createElement('p');
    help.id = id + '-keyboard';
    help.className = 'svb-key-help';
    help.textContent = '用键盘时，按 Tab 移到线头，用左右键选点，回车接线，Esc 取消。单个字母或数字的接点也可用对应键直连。';
    figure.append(help);
    enableProbes(figure, state, { red: redJack, black: blackJack }, controller.signal);
  }
  cancelInteractions(container);
  container.replaceChildren(figure);
  mounts.set(container, { figure, controller });
  if (oldLead === 'red' || oldLead === 'black') stage.querySelector(`[data-lead="${oldLead}"]`)?.focus({ preventScroll: true });
  if (!state.meterCovered && Number.isFinite(state.previousVoltage) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const needle=diagram.querySelector('[data-meter-needle]');
    const sweep=document.createElementNS(NS,'animateTransform');
    sweep.setAttribute('attributeName','transform'); sweep.setAttribute('type','rotate');
    sweep.setAttribute('from',`${meterReading({ ...state, voltage: state.previousVoltage }).angle} ${dial.x} ${dial.y}`);
    sweep.setAttribute('to',`${angle} ${dial.x} ${dial.y}`); sweep.setAttribute('dur','0.4s');
    sweep.setAttribute('begin','indefinite'); needle.append(sweep); sweep.beginElement();
  }
  const from = state.transitionFrom;
  if (from && [from.red, from.black].every(node => node == null || Object.hasOwn(state.terminals, node))) {
    runTransfer(container, figure, state, { red: redJack, black: blackJack }, readout);
  }
  return { figure, stage };
}
