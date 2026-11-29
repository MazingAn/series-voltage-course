const wire = '#324b50';
const copper = '#98532f';

function diagram(height, description, drawing) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 292 ${height}"
    role="img" aria-label="${description}" class="challenge-circuit"
    font-family="Microsoft YaHei,PingFang SC,sans-serif" text-anchor="middle">
    <g aria-hidden="true" fill="none" stroke="${wire}" stroke-width="2.5"
      stroke-linejoin="round" stroke-linecap="round">${drawing}</g>
  </svg>`;
}

function label(x, y, value, color = wire, size = 16) {
  const part=value==='甲'||value==='乙' ? ` data-part="${value}"` : '';
  return `<text${part} x="${x}" y="${y}" fill="${color}" stroke="none" font-weight="600" font-size="${size}">${value}</text>`;
}

function resistor(x, y, width, height, name) {
  return `<rect data-part="${name}" class="part-body" x="${x}" y="${y}" width="${width}" height="${height}" fill="#f7faf8"/>`;
}

function cell(y) {
  return `<path d="M139 ${y - 11}v22 M152 ${y - 6}v12"/>
    ${label(125, y + 22, '+', copper)}${label(166, y + 22, '−')}`;
}

export function topologyDiagram(parallel) {
  if (parallel) {
    return diagram(143, '左侧导线连电源正极，从左侧接点沿上方折线经过甲到右侧接点，沿下方折线经过乙也到该接点。右侧导线连电源负极。', `
      <path d="M139 113H32V72 M152 113H260V72
        M32 72V48H66V31H108 M156 31H226V47H260V72
        M32 72H64V88H137 M185 88H224V72H260"/>
      ${resistor(108, 23, 48, 16,'甲')}${resistor(137, 80, 48, 16,'乙')}
      ${label(132, 19, '甲')}${label(161, 73, '乙')}
      <circle cx="32" cy="72" r="3.5" fill="${wire}"/><circle cx="260" cy="72" r="3.5" fill="${wire}"/>
      ${cell(113)}`);
  }
  return diagram(143, '从电源正极沿左侧折线向上，经过上边的甲。导线再向右弯折，沿右边经过乙，随后沿底边接回电源负极。', `
    <path d="M139 113H32V65H62V31H98 M146 31H223V49H251V59 M251 97V113H152"/>
    ${resistor(98, 23, 48, 16,'甲')}${resistor(243, 59, 16, 38,'乙')}
    ${label(122, 19, '甲')}${label(225, 84, '乙')}
    ${cell(113)}`);
}

function voltage(value) {
  const volts = Number(value);
  return Number.isFinite(volts) && value != null && value !== '' ? `${volts} V` : '—';
}

export function faultDiagram({ total, first, second }) {
  const acrossBoth = voltage(total);
  const acrossFirst = voltage(first);
  const acrossSecond = voltage(second);
  return diagram(183, `教学电路的接线顺序为电源正极、甲、乙、已合闸的开关 S、电源负极。题给三次测量记录，甲两端 ${acrossFirst}，乙两端 ${acrossSecond}，甲、乙整体两端 ${acrossBoth}。`, `
    ${label(146, 17, '题给测量记录', copper, 14)}
    <g transform="translate(0 19)">
    <path d="M139 129H30V57H63 M108 57H184 M229 57H262V129H228V125 M201 129H152"/>
    <path d="M201 129L232 124.4" stroke-width="3"/>
    <g fill="#fffef9" stroke-width="2">
      <circle cx="201" cy="129" r="2.8"/><circle cx="228" cy="125" r="2.8"/>
    </g>
    ${label(225, 151, 'S 已合闸', wire, 14)}
    ${resistor(63, 49, 45, 16,'甲')}${resistor(184, 49, 45, 16,'乙')}
    ${label(85.5, 63, '甲', wire, 15)}${label(206.5, 63, '乙', wire, 15)}
    <g stroke="${copper}" stroke-width="1.3" stroke-dasharray="3 3">
      <path d="M30 40v-9h113v9 M149 40v-9h113v9 M30 75v9h232v-9"/>
    </g>
    <circle cx="30" cy="57" r="3" fill="${wire}"/>
    <circle cx="146" cy="57" r="3" fill="${wire}"/>
    <circle cx="262" cy="57" r="3" fill="${wire}"/>
    ${label(18,61,'A',wire,13)}${label(146,72,'B',wire,13)}${label(275,61,'C',wire,13)}
    ${label(86, 24, acrossFirst, copper)}${label(206, 24, acrossSecond, copper)}
    ${label(146, 106, `总电压 ${acrossBoth}`, copper)}
    ${cell(129)}</g>`);
}
