# 小知本机语音

在这台 Windows 工作站上双击同目录的 [启动小知.cmd](启动小知.cmd)，即可打开[小知试播页](http://127.0.0.1:8138/)。使用独立组件包时，先完整解压，再双击包顶层的同名入口。模型就绪后，输入台词、选择动作，再点播放。再次打开启动入口会复用已运行的服务。

首句需要现场合成。实测“抬头看，窗外有一朵白云。”用时 34 秒，生成 2.81 秒语音，再次提交同一句即可从缓存播放。用时随台词长度和机器负载变化。每次最多 240 字。合成请求依次处理，同时提交的相同台词只生成一次。中途停止试听时，正在运行的合成可以完成并写入缓存。

## 本机环境

服务监听 `127.0.0.1:8138`，使用 WSL 用户服务 `series-voltage-xiaozhi`，提供 [前端构建目录](../../frontend/components/digital-human/dist/) 中的试播页。端口、服务名和 IndexTTS 代码目录在 [service.json](service.json) 中配置。调整端口后重新构建前端并重启服务。

这台工作站的 Ubuntu WSL 中已安装 IndexTTS 和 FFmpeg。推理使用 `/home/andy/apps/index-tts/.venv`、参考录音 `/home/andy/apps/index-tts/examples/voice_09.wav` 和权重 `E:\AI\models\IndexTTS-2.5`。服务启动时按 [课程声线清单](teacher-01.json) 核对参考音频与配置的 SHA-256、模型文件元数据指纹及推理代码指纹。语速、参考韵律、随机种子、CPU 推理及单声道 24 kHz MP3 编码沿用课程设置。台词和音频均在本机处理。

独立包使用同一目录结构，带有试播页、原声、前端源码、语音服务和声线清单。现场合成复用上述工作站环境及 WSL 中的 `~/.cache/physicalteach-xiaozhi/audio`。在其他电脑上可直接打开包中的 `frontend/components/digital-human/dist/demo.html` 试听内置原声。

## 运行与排查

在 PowerShell 中查看状态、读取服务日志或结束服务，可以分别运行以下命令。停止后双击启动入口即可再次使用。

```powershell
Invoke-RestMethod http://127.0.0.1:8138/api/voice/status
wsl -d Ubuntu -- journalctl --user -u series-voltage-xiaozhi -n 40 --no-pager
wsl -d Ubuntu -- systemctl --user stop series-voltage-xiaozhi
```

组件发出同源 `POST /api/voice`，请求头为 `Content-Type: application/json`，请求体为 `{"text":"抬头看，窗外有一朵白云。"}`。成功响应为 `audio/mpeg`，响应头 `X-Voice-Cache` 标记首次生成（`miss`）、合并并发请求（`shared`）或使用缓存（`hit`）。失败响应为含中文 `error` 字段的 JSON。状态接口在 `state` 字段返回 `loading`、`ready` 或 `error`。
