# 贡献指南

欢迎提 issue 和 PR。这个项目是「桌面壳 + 上游挂件」，改动前先看一下边界。

## 开发环境

- Windows 10 / 11 x64
- Node.js 20+
- 不需要安装 DSH 也能开发余额 / 记账功能；DSH 联动功能需要本机有 DSH 数据目录

```bash
npm install
npm start
npm run start:test   # 不透明测试窗口
```

## 提交前

```bash
npm test
npm run check:privacy
```

`check:privacy` 会扫描：

- Windows / macOS / Linux 的个人路径
- 邮箱地址
- `sk-*`、GitHub token、AWS key、Slack token、私钥
- 不该提交的运行时文件（`credentials.bin`、`.credentials.yaml`、`.dshw-*`、`dsh-home.txt`）
- PNG 文本块、MP3 ID3、WAV 元数据块

如果新增了截图，请确认没有账号、余额数字、会话名、路径或 key。

## 代码风格

- 2 空格缩进，LF 换行，UTF-8。
- 现有代码里有中文注释和英文注释，跟随所在文件即可。
- 新增用户可见文案用中文；代码标识符用英文。
- 不引入前端框架；挂件是单文件原生 JS，桌面壳是 Electron 原生 API。
- 新增依赖前先说明理由；运行时依赖尽量少。

## 改哪里

| 想改 | 位置 |
|---|---|
| 桌宠名字 / 仓库链接 | `src/branding.js` |
| 窗口、托盘、热键、多屏 | `src/main.cjs` |
| 点击穿透 | `src/overlay.js` |
| 品牌文案替换、承载页 | `src/index.html` |
| 宿主 / 路由 | `src/host-shim.mjs` |
| DSH 日志桥 | `src/dsh-log-bridge.mjs` |
| DSH 目录探测 | `src/lib/dsh-homes.mjs` |
| 余额 / 记账 / 气泡 / 音效 | `src/lib/index.js`、`src/assets/whale-widget.js` |

`src/lib/index.js` 和 `src/assets/whale-widget.js` 来自上游
[MeteorNOX/DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)。
如果是通用功能（余额、记账、气泡、音效、多厂商），请优先提给上游；本仓库只收桌面端必要的适配（窗口、点击穿透、跨屏、日志桥、托盘）。

## PR

- 一个 PR 只做一件事；附上复现步骤或截图。
- 改 UI 的 PR 请附测试窗口截图（`npm run start:test`），不要用真实余额 / 会话名。
- 改 DSH 日志解析的 PR 请说明测试过的 DSH 版本和日志格式（`session.v2/v3/v4`）。
- 不要提交 `node_modules/`、`release/` 或其它构建产物；素材变更请说明来源与许可。

## 安全

发现安全问题不要开公开 issue，按 [SECURITY.md](SECURITY.md) 私下报告。
