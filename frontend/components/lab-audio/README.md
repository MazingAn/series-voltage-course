# 实验操作与答题音效

`createLabAudio(toggle, options)` 把一个静音按钮接入 Web Audio，返回 `{ play, destroy }`。声音即时合成，随离线课件运行。按钮可为纯文字，或用内部 `span` 承载音效开关文字。

```js
import { createLabAudio } from './index.js';

const audio = createLabAudio(document.querySelector('#sound'), {
  preference: 'my-physics-lesson.sound'
});
// 学生确实合上开关后调用。
audio.play('close');
// 页面卸载时调用 audio.destroy()。
```

`close`、`open`、`contact`、`replace` 对应合闸、拉闸、表笔接触和更换器件，`right`、`wrong`、`win` 用于作答反馈。默认偏好键为 `physicalteach.lab-audio.sound`。选用独立键可以保留课程原有的静音选择。组件等待用户交互启用音频，支持销毁时释放监听和音频上下文。
