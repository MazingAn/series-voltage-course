# 指针电压表与表笔

这个组件绘制带 30 个分格的直流电压表，支持红黑表笔拖动、键盘接线、反接与超量程限位。接点的数量、名字、位置和电势由使用方提供。

构建入口为 `index.js`。同时引入 `style.css`，给打包器配置 WebP 资源加载。样课的 esbuild 配置使用 `.webp: dataurl`，离线 HTML 因而包含表壳。

```js
import { renderVoltmeter, disposeVoltmeter } from './index.js';
import './style.css';

const host = document.querySelector('#meter');
const terminals = { P: { x: 90, y: 65 }, N: { x: 390, y: 90 } };
const potential = { P: 4.5, N: 0 };
const leads = { red: null, black: null };

function draw() {
  renderVoltmeter(host, {
    terminals, ...leads, range: 6,
    voltageBetween: (red, black) => potential[red] - potential[black],
    onConnect(lead, node) {
      leads[lead] = node;
      draw();
    }
  });
}
draw();
// 页面卸载时调用 disposeVoltmeter(host)。
```

| 参数 | 用法 |
| --- | --- |
| `terminals` | 名称对应 `{ x, y }`。舞台为 480 × 325，表盘占下部，接点通常安排在上部。 |
| `voltageBetween(red, black)` | 提供红端电势减黑端电势，单位 V。两处之间的电压未定时返回 `null`。 |
| `red`、`black`、`range` | 初始接点可为 `null`。量程为正数，默认 3 V。 |
| `onConnect(lead, node)`、`onMiss(lead)` | 学生接线或拖空时通知使用方，`lead` 为 `red` 或 `black`。接线状态由使用方写回。Esc、失焦或取消拖动会还原。 |
| `interactive`、`focusMeter`、`meterCovered` | 分别控制表笔操作、仪表放大和遮住表盘。 |
| `description`、`zeroMessage` | 可设置读屏描述，或为已接好且测得 0 V 的状态提供说明。 |
| `transitionFrom: { red, black }`、`previousVoltage` | 演示自动换表笔或从前一次读数偏转。跟随系统减少动态效果设置。 |
| `renderCircuit(id)` | 可选，返回作者提供的可信 SVG 片段，绘制自己的电路。在各接点组上标记 `data-drop-node`，吸附按 `terminals` 中的坐标计算。省略时组件自行绘制接点。 |
| `onContactChange(figure, red, black)` | 在拖动和演示过程中同步区间等装饰。表笔离开接点时通知空值。 |

返回的 `{ figure, stage }` 可用于附加本课的图例或按钮。再次渲染会释放旧的拖动捕获、键盘监听和补间动画。移除整块仪器时调用 `disposeVoltmeter(host)`。

物理模型与学习状态分别由使用方维护。完整接入见[样课实验台](../../classroom/bench.js)。表壳为样课原有的 ImageGen 透明图。
