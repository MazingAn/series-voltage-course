import { renderVoltmeter } from '../components/analog-voltmeter/index.js';
import { meterVoltage } from './model.js';

export const nodeX = Object.freeze({ A: 66, B: 240, C: 414 });
const terminals = Object.fromEntries(Object.entries(nodeX).map(([name, x]) => [name, { x, y: 95 }]));

function definitions(id) {
  return `<defs>
    <linearGradient id="${id}-res" x2="0" y2="1"><stop stop-color="#fffef8"/><stop offset="1" stop-color="#e9ede7"/></linearGradient>
  </defs>`;
}

function resistor(x, name, value, hidden, id) {
  return `<g data-part="${name}">
    <rect class="part-body" x="${x - 35}" y="85" width="70" height="20" rx="2.2" fill="url(#${id}-res)" stroke="#484d43" stroke-width="2.3"/>
    <path d="M${x - 30} 88h58" stroke="#fffcee" stroke-width="1.7"/>
    <text x="${x}" y="96.6" class="svb-resistor">${hidden ? name : value + ' Ω'}</text>
    ${hidden ? '' : `<text x="${x}" y="74" class="svb-component">${name}</text>`}
  </g>`;
}

function portLabel(node,x) {
  const center=x+(node==='A'?15:node==='C'?-15:0);
  return `<g class="port-label"><rect x="${center-9}" y="62" width="18" height="19" rx="4"/>
    <text x="${center}" y="77">${node}</text></g>`;
}

function circuit(state, id) {
  const { closed, r1, r2, maskResistance, supply = 3 } = state;
  return `<g class="svb-circuit">
    <path class="svb-wire" d="M66 95V36Q66 31 71 31H104 M147 31H234 M246 31H409Q414 31 414 36V95H66"/>
    <path d="M234 15v32 M246 23v16" class="svb-source-plates"/>
    <text class="svb-polarity" x="220" y="25">+</text><text class="svb-polarity" x="258" y="25">−</text>
    ${state.maskSupply ? '' : `<text class="svb-source-label" x="265" y="53">${supply.toFixed(1)} V</text>`}
    <path class="svb-switch" d="M104 31L${closed ? '147 31' : '143 14'}"/>
    <circle class="svb-switch-post" cx="104" cy="31" r="4"/><circle class="svb-switch-post" cx="147" cy="31" r="4"/>
    <text class="svb-switch-label" x="125" y="53">${closed ? '已闭合' : '已断开'}</text>
    ${resistor(151, '甲', r1, maskResistance, id)}${resistor(329, '乙', r2, maskResistance, id)}
    ${Object.entries(nodeX).map(([node, x]) => `<g data-drop-node="${node}">
      <circle class="svb-drop-ring" cx="${x}" cy="95" r="16"/>
      <circle data-node="${node}" cx="${x}" cy="95" r="9.4" fill="#e2dbc2" stroke="#555946" stroke-width="2.2"/>
      <circle cx="${x}" cy="95" r="4.8" fill="#615c48" stroke="#f6efd9" stroke-width="1"/>
      ${portLabel(node,x)}
    </g>`).join('')}
  </g>`;
}

export function circuitMarkup(state, id) {
  return definitions(id) + circuit(state, id);
}

function hardwareDefs(id) {
  return `<defs>
    <linearGradient id="${id}-hardware-red" x2=".18" y2="1"><stop stop-color="#db745c"/><stop offset="1" stop-color="#b54836"/></linearGradient>
    <linearGradient id="${id}-hardware-black" x2=".18" y2="1"><stop stop-color="#5e6d70"/><stop offset="1" stop-color="#354448"/></linearGradient>
    <linearGradient id="${id}-hardware-metal" x2=".18" y2="1"><stop stop-color="#e2e8e8"/><stop offset=".42" stop-color="#aab9ba"/><stop offset="1" stop-color="#75888b"/></linearGradient>
    <linearGradient id="${id}-ceramic" x2="0" y2="1"><stop stop-color="#fdfdf7"/><stop offset=".66" stop-color="#f0f0e9"/><stop offset="1" stop-color="#d5d9d3"/></linearGradient>
    <filter id="${id}-cast" x="-35%" y="-40%" width="170%" height="200%"><feDropShadow dx="0" dy="1.7" stdDeviation="1.55" flood-color="#34494b" flood-opacity=".18"/></filter>
  </defs>`;
}

function bindingPost(x, y, node) {
  return `<g transform="translate(${x} ${y})">
    <circle r="8.4" fill="#e6ebea" stroke="#9aaaaa" stroke-width=".85"/>
    <circle data-node="${node}" r="5.6" fill="#a1adae" stroke="#fafbf6" stroke-width=".75"/>
    <circle r="3.4" fill="#324449"/><path d="M-1.7 2q1.8 1.2 3.4-.2" fill="none" stroke="#929c92" stroke-width=".7"/>
  </g>`;
}

export function resistorInside(broken) {
  const conductor=broken?'M-30 0h10l4-4 5 8 4-6 M6 2l4-6 5 8 5-4h10':'M-30 0h10l4-4 5 8 5-8 6 8 5-8 5 8 5-8 5 4h10';
  return `<path d="${conductor}" fill="none" stroke="#734517" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function mountedResistor(x, name, value, hidden, id, cutaway, broken) {
  return `<g data-part="${name}" transform="translate(${x} 95)">
    <rect x="-39" y="-4.3" width="78" height="9" rx="2" fill="url(#${id}-hardware-metal)"/>
    <rect class="part-body" x="-31" y="-9.6" width="62" height="19.2" rx="4" fill="url(#${id}-ceramic)" stroke="#b1bcb7" stroke-width=".85" filter="url(#${id}-cast)"/>
    <path d="M-25-6v12m50-12v12" fill="none" stroke="#c3cac3" stroke-width=".9"/>
    ${cutaway ? resistorInside(broken) : `<text x="0" y="1" class="svb-part-value">${hidden ? name : value + ' Ω'}</text>`}
    ${hidden ? '' : `<text class="svb-hardware-mark" x="0" y="-16.5">${name}</text>`}
  </g>`;
}

function knifeSwitch(closed, id) {
  return `<g class="svb-knife" data-switch-position="${closed ? 'closed' : 'open'}">
    <rect x="88" y="16" width="77" height="33" rx="7" fill="#e4e9e7" stroke="#abb8b7" stroke-width=".9" filter="url(#${id}-cast)"/>
    <rect x="96" y="23" width="60" height="18" rx="5" fill="#d0d9d7"/>
    <circle cx="105" cy="33" r="4.6" fill="#657a7a"/><circle cx="148" cy="33" r="4.6" fill="#667a79"/>
    <g transform="rotate(${closed ? 0 : -26} 105 33)">
      <path d="M105 33h43" stroke="#798c8e" stroke-linecap="round" stroke-width="5.5"/>
      <path d="M105 32h37" stroke="#dce4e3" stroke-linecap="round" stroke-width="1.6"/>
      <rect x="131" y="28.6" width="19" height="8.8" rx="3" fill="#e1764c" stroke="#a25438" stroke-width=".8"/>
    </g><circle cx="105" cy="33" r="2.8" fill="#a9b6b6"/>
    <text class="svb-switch-state" x="126" y="62">${closed ? '已闭合' : '已断开'}</text>
  </g>`;
}

function powerPack(state, id) {
  return `<g>
    <rect x="196" y="9" width="119" height="46" rx="7" fill="#f2f5f2" stroke="#aab9b7" stroke-width=".85" filter="url(#${id}-cast)"/>
    <text x="256" y="20" class="svb-pack-label">直流稳压电源</text>
    <rect x="228" y="24.5" width="56" height="20" rx="3.2" fill="#263f42"/>
    ${state.maskSupply ? `<g data-supply-cover><rect x="225" y="23" width="62" height="23" rx="3" fill="#99aaa8"/><path d="M234 35h44" stroke="#aebbb8" stroke-width="1"/></g>`
      : `<text x="256" y="39" class="svb-pack-number">${state.supply.toFixed(1)} V</text>`}
    ${[['red',209,'+',195],['black',302,'−',315]].map(([color,x,sign,edge])=>`<g>
      <path d="M${edge} 32H${x}" stroke="${color==='red'?'#bd5645':'#3a484c'}" stroke-width="3.6"/>
      <circle cx="${x}" cy="32" r="5.8" fill="url(#${id}-hardware-${color})"/><circle cx="${x}" cy="32" r="2.4" fill="#37464b"/>
      <text class="svb-pack-sign" x="${x}" y="49">${sign}</text></g>`).join('')}
  </g>`;
}

function physicalCircuit(state, id) {
  return `<g class="svb-physical-circuit">
    <rect x="26" y="3.5" width="428" height="115" rx="11" fill="#f3f6f4" stroke="#c4ceca" stroke-width=".8" filter="url(#${id}-cast)"/>
    <g fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path d="M105 33H80Q66 33 66 47V95 M148 33H209" stroke="#b95947" stroke-width="3.4"/>
      <path d="M302 32H400Q414 32 414 46V95" stroke="#435357" stroke-width="3.4"/>
      <path d="M66 95H114 M188 95H292 M366 95H414" stroke="#849390" stroke-width="2.9"/>
    </g>
    ${knifeSwitch(state.closed,id)}${powerPack(state,id)}
    <g class="range-marks" aria-hidden="true"></g>
    ${mountedResistor(151,'甲',state.r1,state.maskResistance,id,state.cutaway==='甲',state.openPart==='甲')}${mountedResistor(329,'乙',state.r2,state.maskResistance,id,state.cutaway==='乙',state.openPart==='乙')}
    ${Object.entries(nodeX).map(([node,x])=>`<g data-drop-node="${node}">
      <circle class="svb-drop-ring" cx="${x}" cy="95" r="16"/>
      ${bindingPost(x,95,node)}
      ${portLabel(node,x)}</g>`).join('')}
  </g>`;
}

const segmentNames = { AB:'甲', BC:'乙', AC:'整体' };

function showRanges(figure, state, red, black) {
  const connected = red && black ? [red,black].sort().join('') : '';
  const measured = Object.hasOwn(segmentNames,connected) ? connected : '';
  const target = state.targetPair;
  const ranges = [];
  if (measured) ranges.push({pair:measured, role:'connected', label:state.closed?'正在测':'表已接'});
  if (target && target !== measured) ranges.push({pair:target, role:'requested', label:state.targetLabel});
  const marks = figure.querySelector('.range-marks');
  // Leave an air gap at each end so a range cannot look like a wire bypassing the resistor.
  marks.innerHTML = ranges.map(({pair,role}) => {
    const [a,b] = [...pair].map(node=>nodeX[node]);
    const y = pair==='AC' ? 115 : 110;
    const radius = role==='requested' ? 14 : 10.7;
    return `<g data-span="${pair}" class="${role}"><path d="M${a+24} ${y}H${b-24}"/>
      <circle cx="${a}" cy="95" r="${radius}"/><circle cx="${b}" cy="95" r="${radius}"/></g>`;
  }).join('');
  let key = figure.querySelector('.span-key');
  if (!key) {
    key = document.createElement('div');
    key.className = 'span-key';
    figure.prepend(key);
  }
  key.innerHTML = ranges.map(({pair,role,label})=>
    `<span class="span-item ${role}" data-span="${pair}"><i aria-hidden="true"></i>${label} <strong>${segmentNames[pair]} · ${pair[0]}—${pair[1]}</strong></span>`).join('');
  key.hidden = !ranges.length;
}


export function renderBench(container, options, onAction) {
  const state = { range: 3, supply: 3, ...options };
  const voltageBetween = (red, black) => meterVoltage({ ...state, red, black });
  const sourceLabel = state.maskSupply ? '电源电压已遮住' : '电源 ' + state.supply.toFixed(1) + ' 伏';
  let description = `串联电路，${sourceLabel}，开关${state.closed ? '闭合' : '断开'}，A 和 B 之间是甲，B 和 C 之间是乙，电压表量程 ${state.range} 伏`;
  if (state.cutaway) {
    const voltage = voltageBetween(state.red, state.black);
    description += `。${state.cutaway}内部${state.openPart === state.cutaway ? '断开' : '连通'}，表笔接在${state.red}、${state.black}，${voltage === null ? '电压未定' : '读数 ' + voltage + ' 伏'}。`;
  }
  const switchWasFocused = container.contains(document.activeElement) && document.activeElement.hasAttribute('data-bench-switch');
  const { figure, stage } = renderVoltmeter(container, {
    terminals, voltageBetween, description,
    red: state.red, black: state.black, range: state.range,
    interactive: state.interactive ?? true, focusMeter: state.focusMeter, meterCovered: state.meterCovered,
    transitionFrom: state.transitionFrom,
    previousVoltage: state.showBreak ? meterVoltage({ ...state, openPart: null }) : undefined,
    renderCircuit: id => definitions(id) + hardwareDefs(id) + physicalCircuit(state, id),
    onContactChange: (element, red, black) => showRanges(element, state, red, black),
    zeroMessage: state.closed ? undefined : '开关已断开',
    onConnect: (lead, node) => onAction?.('connect', { lead, node }),
    onMiss: lead => onAction?.('miss', lead)
  });
  figure.dataset.supplyMasked = String(Boolean(state.maskSupply));
  if (state.switchLabel) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'svb-switch-hit';
    toggle.dataset.benchSwitch = '';
    toggle.setAttribute('aria-label', state.switchLabel);
    toggle.setAttribute('aria-pressed', String(Boolean(state.closed)));
    toggle.addEventListener('click', () => onAction?.('switch'));
    stage.insertBefore(toggle, stage.querySelector('[data-probe-shaft]'));
    if (switchWasFocused) toggle.focus({ preventScroll: true });
  }
}
