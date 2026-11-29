# 小知试播室

在这台 Windows 工作站双击 [启动小知.cmd](../../../backend/voice/启动小知.cmd)，即可打开[本机试播室](http://127.0.0.1:8138/)。独立压缩包解压后也可双击顶层的同名入口。写一句台词，选择讲解、肯定、提示或庆祝，再点“让小知说出来”。点击“试听课上原声”可以听到课件中实际使用的录音。

自定义台词使用原课程的 IndexTTS 教师声线，每次最多 240 字。首次生成需要等待，时间随句长和机器负载变化。同一台电脑会缓存已经合成的句子，换动作可以直接复播。试播期间可停止或编辑台词。直接打开 `dist/demo.html` 可以预览美术和试听内置录音。

本机合成依赖这台电脑已有的 WSL 与模型。启动路径、声线校验与缓存位置见[本机语音说明](../../../backend/voice/README.md)。离线课堂使用嵌入式录音，无需启动此服务。

## 在另一个页面使用小知

把 `dist/digital-human.js` 放在页面旁。五幅角色立绘已打包在这个文件里。宿主元素需要有可见的宽度和高度。以下示例适用于同源提供语音接口的网页。

```html
<div id="partner" style="width:240px;height:240px"></div>
<button id="line">请小知提示</button>
<script src="./digital-human.js"></script>
<script>
  const { createDigitalHuman, createLocalVoice } = PhysicalTeachDigitalHuman;
  const partner = createDigitalHuman(document.getElementById('partner'), {
    synthesize: createLocalVoice('/api/voice')
  });
  document.getElementById('line').onclick = () =>
    partner.speak({text:'沿着两根引脚看看，它们分别接在哪里？', gesture:'retry'});
</script>
```

| 调用 | 用途 |
| --- | --- |
| `speak({text, gesture})` | 用创建时提供的合成器播放台词；返回的 Promise 在播放完毕时给出 `ended`，被替换或停止时给出 `interrupted`。 |
| `speak({src, gesture})` | 播放已有音频。支持 URL 或 Blob。 |
| `react(gesture, {hold:true})` | 预览并保持一个姿势。省略第二个参数时，静默片刻后自动回到倾听。 |
| `follow(media)` | 跟随现有 audio 或 video 的实际播放状态。宿主控制播放器；播放时进入讲解姿势，答题反馈也可随时切换姿势。 |
| `stop()`、`setMuted(true)`、`dispose()` | 中止试播、控制组件静音、释放实例。外部播放器的音量由宿主控制。 |
| `getState()`、`digitalhumanchange` | 读取当前的 `speaking`、`gesture` 和实际可见的 `pose`。在实例的 `element` 上监听事件。 |

动作名为 `idle`（倾听）、`talk`（讲解）、`success`（肯定）、`retry`（提示）、`victory`（庆祝）。每个姿势使用一幅手绘风格精灵，切换时轻微入场，整句播放时保持表情。开启系统“减少动态效果”后直接换图。

前端可以使用自己的 `synthesize({text, signal})` 返回音频 Blob、URL 或含 `src` 的对象。多个实例的播放和动作分别管理，语音服务从宿主注入。

## 构建

在仓库根目录运行 `npm ci`，再运行 `npm run pack:character` 可构建组件并生成 `exports/小知数字人组件.zip`。在独立解压目录重新构建时，在 `frontend/components/digital-human/` 下运行 `npm install` 和 `npm run build`。构建会读取 [语音服务配置](../../../backend/voice/service.json)。

已安装 Python Playwright 和 Microsoft Edge 时，在组件目录运行 `python verify.py` 可检查角色、动作和播放中断。试播页同时需要 `dist/studio.webp`。角色源图和场景来自内置 ImageGen。实验室原画在 `example/studio.webp`，角色图集在 `xiaozhi/sprites/portraits.webp`。
