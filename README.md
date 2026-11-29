# 串联电压一定平分吗？

这是一节可以独立运行的初三物理实验课。学生先从实物认出电阻的两端，自己拖表笔、合闸、读数，比较两组实验，再通过断路诊断和四关挑战检验结论。小知的角色立绘、37 句课堂配音、实验视频、仪器和题图都在本仓库。

**直接试学**：下载或克隆仓库后，用浏览器打开[学生离线课件](dist/串联电压一定平分吗.html)。

从[初一至高三物理与化学课程大纲](docs/初一至高三物理与化学课程大纲.md)可以按年级查找知识单元、实验和学习目标。本课对应初三物理的串联电路与电压测量。

**继续开发**：从[前后端架构](docs/课程制作平台架构.md)、[单课制作指南](docs/单课制作指南.md)和[课程制作规范](docs/课程制作规范.md)开始。

## 运行与验收

在仓库根目录使用 Node.js 24 或更高版本：

```sh
npm ci
npm run build
npm test
npm start
```

学生预览默认在 [127.0.0.1:8137](http://127.0.0.1:8137/)。`npm start -- 0` 会使用空闲端口并打印地址。打开浏览器本地文件时，课上的所有实验、配音、交互和评分照常运行。

| 要做的事 | 入口 |
| --- | --- |
| 修改课程目标、证据和录音对应关系 | [course/course.json](course/course.json)，运行 `npm run check:course` |
| 修改教学顺序、课堂交互或题目 | [frontend/classroom](frontend/classroom/) |
| 复用仪表、求解器、音效和漫画角色 | [frontend/components](frontend/components/) |
| 重制媒体、检查清单、生成离线 HTML | [backend/authoring](backend/authoring/) |
| 输入任意台词，用课上声线试播 | 在有本地模型环境的 Windows 工作站双击 [启动小知.cmd](backend/voice/启动小知.cmd)。[环境与声音服务说明](backend/voice/README.md) |
| 复现学生实操验收 | 安装 Python Playwright 并准备 Microsoft Edge 后运行 `npm run test:classroom`。[验收脚本](tests/verify-class.py) |
| 导出可复用的小知 | `npm run pack:character` 需要 Python 3。[独立组件包](exports/小知数字人组件.zip) |

## 目录

```text
course/                 教学清单、实物原图、原始录音和成品媒体
frontend/classroom/     学生课堂、实验和挑战的交互逻辑
frontend/components/    可跨课复用的实验器材、音效、物理模型和小知
backend/preview.mjs     学生课件预览与只读课程接口
backend/authoring/      校验、试录、重制、构建与组件导出
backend/voice/          本机 IndexTTS 教师声线服务和启动入口
tests/                  浏览器学生流程回归
dist/                   可打开或静态托管的完整课件
exports/                可解压复用的小知组件
docs/                   制作规范、指南及前后端架构
.agents/skills/         本课使用的项目级制作 Skill
```

重新生成新台词需要作者工作站的 IndexTTS 模型、推理环境和参考音频。模型权重由工作站统一管理。学生使用的配音已经生成并随课交付，两套录音清单分别记录讲解和反馈的来源、时长及哈希。[讲解清单](course/voice/manifest.json) · [反馈清单](course/guide-voice/manifest.json) · [配音许可](course/voice/MODEL-LICENSE.txt)
