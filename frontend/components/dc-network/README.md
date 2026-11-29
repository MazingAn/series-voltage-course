# 直流电阻网络

`solveDc(nodeCount, source, branches)` 计算一个带内阻的直流电源接入线性电阻网络后的稳态电势、电流和功率。模块是纯 JavaScript，可在浏览器和 Node 中导入。

```js
import { solveDc } from './index.js';

const result = solveDc(3, { minus: 0, plus: 1, emf: 6, resistance: 1 }, [
  { id: 'upper', a: 1, b: 2, resistance: 2 },
  { id: 'lower', a: 2, b: 0, resistance: 3 }
]);
// result.voltage 为 [0, 5, 3] V，两支路均为 1 A。
```

节点编号从 0 开始，每个电阻均以 Ω 为单位且大于零，每条支路有唯一 ID。理想导线连到同一节点，断路支路从数组中移除。负极作为零电势，与电源隔离的节点电势为 `null`。支路电流正方向为 `a → b`。结果还包括 `sourceCurrent`、`sourcePower`、`internalPower`、`externalPower` 和功率平衡误差 `powerResidual`。

样课把串联的第一只电阻并入等效电源的内阻求中点电势，理想稳压源的端电压仍为标称值。电阻内部断开时的测量边界由[样课模型](../../classroom/model.js)处理。
