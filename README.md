# 干饭 · DeepSeek 鲸鱼桌宠

![干饭 · DeepSeek 鲸鱼桌宠](docs/banner.png)

![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4)
![Electron](https://img.shields.io/badge/Electron-34.5.8-47848F)
![License](https://img.shields.io/badge/license-MIT-blue)

一句话转人工：把网页版的小鲸鱼挂件做成了独立的 Electron 桌面应用。该有的功能都有，已修复bug有多显示屏显示等


一只常驻桌面的透明小鲸鱼：实时看 **DeepSeek 余额**、**今日已用** 和 **每轮花费**，能拖、能点、会说话。独立 Electron 应用，不依赖浏览器；装了 DSH（DeepSeek Harness）时还会读取本机会话日志，把每轮消耗、提问 / 授权提醒和对话名接进来。

默认名字叫「干饭」。想换名字只改 [`src/branding.js`](src/branding.js) 一行即可；`repo` 已指向本仓库，关于面板的「仓库 / 更新日志」会跟过去。


![桌宠与余额气泡](docs/screenshot.png)

## 功能

### 余额与记账

- 💰 **余额**：60 秒自动刷新，点击鲸鱼手动刷新；数字变化有滚动动画；网络抖动时沿用最近一次余额，不弹错误。
- 📊 **今日已用**：余额下降按观测累计为消费，充值 / 赠金单独记录、不冲掉已有消费；逐轮明细保留 90 天，逐日归档保留 365 天。
- 🧾 **余额校正**：余额异常增加时提示「待核对余额调整」，可手动校正到实际到账金额。
- ⛰️ **峰谷定价**：工作日高峰 9:00–12:00、14:00–18:00（北京时间），其余空闲；周末全天谷价。
- 📒 **用量记录**：今日、近 7 天、全部记录；模型占比条；按日期展开明细，支持模型名搜索。

### 和 DSH 联动（可选）

- 💬 **每轮消耗**：读取 DSH 本地会话日志里的真实 usage（input / cache / output / reasoning tokens），每轮结束弹出消耗泡泡；开关、自动关闭秒数、提示内容都可改。
- ⏳ **提问 / 授权提醒**：DSH 需要你回答或批准时响一声并在气泡里提示（默认关闭，打开后与任务结束音共用音效库）。
- 🏷️ **对话名**：泡泡模块可以直接显示当前 DSH 会话标题，可设置保留长度。
- 🔒 **只读**：只 tail 本机 `session.v*.jsonl.zstd`，不写 DSH 目录、不联网、不需要 token；DSH 没运行时保持最后一次状态。

| 能力 | 不装 DSH | 装了 DSH |
|---|---|---|
| 余额 / 今日已用 / 记账 | ✅ | ✅ |
| 多厂商余额 / 额度 | ✅ | ✅ |
| 每轮消耗 | ❌ | ✅ |
| 提问 / 授权提醒 | ❌ | ✅ |
| 对话名 | ❌ | ✅ |

### 桌面交互

- 🖱️ **透明置顶**：一个覆盖所有显示器的透明窗口，鲸鱼可以跨屏拖动；窗口只在鲸鱼和面板上接收点击，其余区域鼠标穿透。
- 🧲 **贴边吸附 / 翻转**：四边吸附区可自定义；贴左时整体水平镜像，气泡文字保持正向。
- 🧸 **Q 弹按压**：按住鲸鱼有玩偶压缩效果，松手回弹。
- 🚫 **隐藏菜单按钮**：隐藏后电脑端右键鲸鱼、触屏长按约 1.5 秒唤出菜单。
- 🖥️ **托盘与热键**：显示 / 隐藏、重置位置、打开数据目录、选择 DSH 数据目录、开机启动、退出；`Ctrl+Alt+Shift+H` 显示 / 隐藏，`Ctrl+Alt+Shift+R` 重置位置，`Ctrl+Alt+Shift+Q` 退出。
- 🔂 **单实例**：重复启动只会唤起已运行的桌宠。

### 气泡与外观

- 💬 **点击序列**：第一次点击显示「首次点击泡」，再点进入「再次点击」队列；队列可增删排序，也能两泡并列做 A/B 加权选择。
- ⏳ **手动气泡常驻**：桌面版手动点击弹出的气泡默认不自动消失，点鲸鱼收起；消耗 / 提醒泡仍可单独设置自动关闭秒数。
- 🧩 **模块化内容**：文本、链接、随机语句、图片 / 动图、随机图片、总余额、赠金、充值余额、今日已用、峰谷时段、对话名。
- 🎨 **逐模块样式**：字体、字号、加粗 / 斜体 / 下划线、纯色或跑马灯渐变、底色；文本支持悬浮快捷编辑。
- 🖐️ **拖拽排版**：模块可并入某行、拆行、整行排序；每行最多 6 个模块、泡泡最多 6 行。
- 🖼️ **泡泡框 / 角色 / 图库**：内置多款泡泡框，也可上传 PNG / GIF；支持自定义鲸鱼角色和泡泡图片库。
- 🔊 **音效**：按压 / 松开、任务结束、每轮消耗、提问、授权各自独立开关和音量；可导入音频片段、可视化裁剪、试听。
- 🔔 **提醒**：余额预警、今日预算，内容可编辑，支持自动关闭秒数。

### 多厂商余额

- 🧩 **30+ 厂商模板**：DeepSeek、OpenRouter、Kimi / Moonshot、阶跃星辰、Novita、智谱 GLM Coding Plan、MiniMax Coding、OpenCode Go、OpenAI 兼容中转站等。
- 💰 **余额 / 额度**：按模板的接口和 JSON 字段路径读取；额度可手动填，也可按 DSH 会话 token 自动累计。
- 🔑 **密钥不落配置文件**：只存凭据名（如 `OPENROUTER_API_KEY`），密钥走本机加密凭据库；支持用同名环境变量覆盖。
- 📈 **无余额接口的厂商**：余额显示「—」，今日已用按本机会话事件估算；不会假装有数据。
- 💻 **Codex 本地统计（可选）**：读 `$CODEX_HOME/sessions`（默认 `~/.codex/sessions`）的 token 用量，把 Codex 当数据源；不联网、不需要 key。属于上游的部分接口适配，遇到异常请附版本和日志。

## 快速开始

### 直接下载

到 [Releases](../../releases) 下载 `GanFan-Whale-Pet-*-Setup.exe` 或 `*-Portable.exe`。当前构建是 **Windows 10 / 11 x64**，未签名，首次运行可能出现 SmartScreen 提示。

### 从源码运行

需要 Node.js 20+：

```bash
npm install
npm start
```

首次启动后：

1. 右键鲸鱼 → **小鲸鱼记账** → **模型** → **DeepSeek（内置）** → **密钥 / 接口**，填入 `DEEPSEEK_API_KEY`。
2. 或者启动前设置环境变量 `DEEPSEEK_API_KEY`（环境变量优先，且不会写入磁盘）。
3. 如果 DSH 数据目录没有自动找到：托盘 → **DSH 数据目录…**，选择包含 `sessions` 和 `storages` 的文件夹，重启桌宠。

> 独立版不读取 DSH 的账号登录态。DeepSeek 余额请用 API Key 或环境变量；其它厂商同理，用各自的 key。

## 使用

| 操作 | 效果 |
|---|---|
| 单击鲸鱼 | 打开气泡；再点推进点击序列，点鲸鱼可收起 |
| 按住拖动 | 移动鲸鱼，松手停在当前位置 |
| 右键鲸鱼 | 打开主菜单（隐藏菜单按钮后仍可用） |
| 菜单 → 小鲸鱼记账 | 账本、模型、余额校正、密钥 / 接口 |
| 菜单 → 音效与提示 | 按压音效、每轮消耗、提问、授权四组设置 |
| 托盘图标 | 显示 / 隐藏、重置位置、数据目录、DSH 目录、开机启动、退出 |
| `Ctrl+Alt+Shift+H` | 显示 / 隐藏桌宠 |
| `Ctrl+Alt+Shift+R` | 重置桌宠位置 |
| `Ctrl+Alt+Shift+Q` | 退出 |

## 数据与隐私

默认数据目录：`%APPDATA%\DSH-Whale-Pet`（沿用旧目录名，升级不丢设置）。

| 文件 / 目录 | 用途 |
|---|---|
| `credentials.bin` | API Key，经 Electron `safeStorage` 加密（Windows 下为 DPAPI） |
| `dsh-home.txt` | 手动选择的 DSH 数据目录 |
| `.dshw-api.json` | 多厂商模型与额度配置，**只存凭据名，不存密钥** |
| `.dshw-usage.json` | 本机用量账本 |
| `whale-roles/`、`whale-audio/`、`whale-bubble-imgs/` | 自定义角色、音效、泡泡图 |
| `logs/main.log` | 本地运行日志，不包含密钥 |

- **不上传任何数据，没有遥测。** 只有查询余额 / 额度、你主动点「检查更新」或打开外部链接时才联网。
- **DSH 日志只读。** 不会修改 `sessions`，也不会把会话内容发出去。
- **密钥优先取环境变量**，不会把环境变量里的 key 复制进 `credentials.bin`。
- 详细说明见 [PRIVACY.md](PRIVACY.md) 和 [SECURITY.md](SECURITY.md)。
- 提交前可以跑 `npm run check:privacy`，它会扫描个人路径、邮箱、API Key 和音频 / 图片元数据。

常用环境变量：

| 变量 | 作用 |
|---|---|
| `DEEPSEEK_API_KEY` | DeepSeek 余额密钥（也支持其它 `*_API_KEY`） |
| `DSHW_DSH_HOME` | 显式指定 DSH 数据目录，优先级最高 |
| `DSH_HOME` | DSH 官方数据目录变量 |
| `DSHW_NO_MIGRATE=1` | 不从 DSH 目录导入旧配置 / 凭据 |
| `DSHPET_DATA_DIR` | 使用独立数据目录（便携 / 测试） |
| `DSHPET_GPU=0` | 关闭硬件加速（透明窗口合成异常时用） |
| `DSHPET_TEST=1` | 不透明测试窗口，不覆盖桌面 |
| `DSHPET_NO_DSH=1` | 关闭 DSH 日志桥（截图 / 测试用） |

## 开发

```bash
npm install
npm start             # 透明桌面窗口
npm run start:test    # 不透明测试窗口，方便调试
npm test              # 单元测试 + 宿主层冒烟测试
npm run check:privacy # 隐私 / 元数据检查
npm run screenshot    # 重新生成 docs/screenshot.png
npm run dist:win      # 打包 Windows 安装包和便携版
```

> 如果机器上还开着旧版独立桌宠，先退出它再运行源码版：两者使用同一个单实例锁，第二个实例会直接退出。

### 目录结构

```text
src/
├── main.cjs            Electron 主进程：窗口、托盘、热键、多显示器、凭据
├── preload.cjs         contextBridge，只暴露桌宠需要的 IPC
├── overlay.js         鼠标穿透判定：只有鲸鱼 / 面板接收点击
├── index.html         承载层 + 品牌文案替换
├── branding.js        桌宠名字与仓库地址（改名只改这里）
├── host-shim.mjs      在本机回环端口上跑挂件宿主，复用上游插件
├── dsh-log-bridge.mjs 只读 tail DSH 会话日志，喂给挂件
├── lib/
│   ├── index.js       上游 DSH 挂件宿主（v0.4.2 + 桌面端小改）
│   ├── accounting.mjs 记账内核
│   └── dsh-homes.mjs  DSH 数据目录探测
├── assets/            鲸鱼图片、音效、前端挂件 whale-widget.js
└── build/             图标
scripts/               隐私检查、音频元数据清理、截图、测试启动
test/                  Node 内置测试
docs/                  架构、打包、素材说明、截图
```

`src/lib/index.js` 和 `src/assets/whale-widget.js` 来自
[MeteorNOX/DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)（MIT），
桌面版只做了必要改动：余额缓存时间、气泡不自动消失、点击鲸鱼收起 / 推进、跨屏翻转、关于面板仓库链接走 `branding.js`。
上游改动请优先提给上游；这里只维护桌面壳。

### 架构

主进程用 **一个透明窗口** 覆盖所有显示器的并集，渲染进程通过本机 HTTP（默认 `127.0.0.1:47821`，占用时随机端口）加载挂件；`overlay.js` 逐帧判断光标下是否有可交互元素，再调用 `setIgnoreMouseEvents` 切换点击穿透。DSH 日志桥每秒 tail 最新的 `session.v*.jsonl.zstd`，用 `fzstd` 解压，按 `seq` 去重后把 `session/event` 喂给未修改的挂件处理器。

更细的调用链、坐标换算和数据流见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 打包

```bash
npm run dist:win
```

输出在 `release/`：

- `GanFan-Whale-Pet-<version>-Setup.exe`（NSIS，可选安装目录）
- `GanFan-Whale-Pet-<version>-Portable.exe`（免安装）

打包配置在 `package.json` 的 `build` 字段。版本号需要同时改：

1. `package.json` 的 `version`
2. `src/lib/index.js` 的 `BUILD_VERSION`（以及关于面板 / 路由里的 `version: '…'` 字面量）

更完整的签名、版本和发布说明见 [docs/PACKAGING.md](docs/PACKAGING.md)。

## 已知限制

- **Windows 10 / 11 x64** 实测通过；Linux / macOS 未测试。
- 混合 DPI 多屏下，为了让一个窗口覆盖所有屏幕，渲染固定为 100%，鲸鱼会比在高 DPI 屏上略小；挂件自带大小滑块可补偿。
- DSH 联动依赖本地日志格式（`session.v2/v3/v4`）；DSH 大版本改动后可能需要更新 `dsh-log-bridge.mjs`，读不到时会自动降级为「只有余额 / 记账」。
- 不是所有厂商都提供「用 API key 查余额」的接口，这一类模板会显示「—」，今日已用按会话事件估算。
- 没有自动更新；升级请重新下载 Release。
- 构建未签名，SmartScreen 可能提示。

## 致谢

- [MeteorNOX/DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)：余额小鲸鱼挂件的宿主与前端，本项目的核心。
- [momo-OwO-qwq/DeepSeek-Whale-Pet](https://github.com/momo-OwO-qwq/DeepSeek-Whale-Pet)：README 结构与桌面版产品形态参考。
- [fzstd](https://github.com/101arrowz/fzstd)：DSH 会话日志解压。
- [Electron](https://www.electronjs.org/)：桌面运行时。

## 许可证

**代码**（`src/` 下的 JS / HTML / 脚本、文档、测试）按 [MIT](LICENSE) 发布。

**美术与音频素材**（`src/assets/` 下的图片 / 动图 / 音频、`src/build/icon.*`、`docs/banner.png`、`docs/screenshot.png`，不含 `src/assets/whale-widget.js` 代码）**不在 MIT 覆盖范围内**，按 as-is 随项目分发，仅用于运行 / 展示本项目；不授予再许可，也不声明为原创作品。来源、元数据清理和 takedown 流程见 [docs/ASSETS.md](docs/ASSETS.md)。

「DeepSeek」相关名称与商标归其权利人所有；本项目为社区作品，与 DeepSeek 官方无隶属关系。
