# 素材来源与许可范围

本仓库的**代码**按 MIT 发布（见 [`LICENSE`](../LICENSE)）。`src/assets/`、`docs/banner.png`、`docs/screenshot.png` 里的**图片 / 动图 / 音效**不在 MIT 覆盖范围内，按 **as-is** 随项目分发，仅用于运行和展示本项目。

这样划分的原因：代码可以明确授权，而美术素材的来源和权利状态往往无法百分之百举证。与其给一个站不住的授权，不如如实标注范围，并承诺收到权利主张就处理。

## 许可范围

| 范围 | 许可 |
|---|---|
| `src/**/*.js`、`src/**/*.mjs`、`src/**/*.cjs`、`src/**/*.html`、`scripts/`、`test/`、文档 | **MIT** |
| `src/lib/index.js`、`src/lib/accounting.mjs`、`src/assets/whale-widget.js` | **MIT**，来自上游 DeepSeek-Balance-Whale-Widget；许可证见 [`licenses/DeepSeek-Balance-Whale-Widget-LICENSE.txt`](../licenses/DeepSeek-Balance-Whale-Widget-LICENSE.txt) |
| `src/assets/**`（图片 / 动图 / 音效） | **不适用 MIT**：原样提供，仅用于运行本项目；不授予再许可，也不声明为原创作品 |
| `src/build/icon.ico`、`src/build/icon.png` | **不适用 MIT**：由鲸鱼素材裁切 / 缩放而来，属于美术素材 |
| `docs/banner.png`、`docs/screenshot.png` | **不适用 MIT**：展示图，来源见下表 |

## 逐项来源

| 文件 | 来源 / 说明 |
|---|---|
| `DSniang1.png` | 默认鲸鱼本体（透明 cut-out）。AI 工具生成的图像，经人工挑选与裁切；生成工具与原始出处已不可考，文件内元数据已剥离。 |
| `DSniang02.png` | 备用整图（兼容旧版手动安装路径），与 `DSniang1.png` 同源。 |
| `src/build/icon.ico`、`icon.png` | 由鲸鱼素材裁切 / 缩放，用作托盘和安装包图标。 |
| `docs/banner.png` | README 顶部展示图，由上游维护者设计 / 排版（2026-09 清理版，已剥离内嵌元数据）；原文件为上游的 `DSH2.png`。 |
| `rua.gif`、`bubble-petpet.gif` | 内置动图素材。 |
| `bubble-money1.gif` | 余额预警默认内容配图。 |
| `Ya1.mp3` / `Ya2.mp3` | 内置「小黄鸭」按压 / 松开音效。 |
| `D1.mp3` / `D2.mp3` | 内置「音效 1」按压 / 松开音效。 |
| `minecraft-exp-orb.wav` | 任务结束音：Minecraft · 经验球。 |
| `task-end-a.wav` | 任务结束音预设 A。 |
| `cost-default.wav`、`ask-default.wav`、`approve-default.wav` | 每轮消耗 / 提问 / 授权提示音。 |
| `docs/screenshot.png` | 真实运行截图，裁掉了 Windows 任务栏；气泡内容为普通余额提醒，没有账号、密钥或会话内容。 |

## 元数据清理

随包素材在进入仓库前做了以下处理（脚本：[`scripts/strip-audio-metadata.mjs`](../scripts/strip-audio-metadata.mjs)）：

- **PNG**：只保留渲染必需的 `IHDR` / `sRGB` / `gAMA` / `pHYs` / `IDAT` / `IEND`，不含 `tEXt` / `zTXt` / `iTXt` / `eXIf`。
- **MP3**：去掉 ID3v2 头、ID3v1 尾，以及旧素材里可能带的编码器 / 来源字符串（例如 `Packed by Bilibili XCoder`、数字 ID）。
- **WAV**：只保留 `fmt ` / `data`，去掉 `LIST` / `bext` / `iXML` / `XMP` 等元数据块。

`npm run check:privacy` 会复查这些条件；新增素材后建议先跑一次清理脚本和隐私检查。

## 权利主张 / Takedown

如果你认为这里的素材侵犯了你的权利，请在本仓库开一条 issue，说明**文件名**和**依据**。核实后会立即替换或移除，不附加其它条件。也欢迎直接提供可自由再分发的替代素材。

## 上游与参考

- [MeteorNOX/DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)：挂件代码与大部分素材的来源（MIT 代码；素材按其仓库说明 as-is）。
- [momo-OwO-qwq/DeepSeek-Whale-Pet](https://github.com/momo-OwO-qwq/DeepSeek-Whale-Pet)：桌面版形态与 README 结构参考。
