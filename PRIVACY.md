# 隐私说明

## 一句话

桌宠在本机运行，**不上传余额、账本、会话、密钥或使用数据**。没有账号体系，没有遥测，没有自动更新。

## 本机保存了什么

默认目录：`%APPDATA%\DSH-Whale-Pet`

| 数据 | 说明 |
|---|---|
| `credentials.bin` | API Key。用 Electron `safeStorage` 加密（Windows 下走 DPAPI），文件权限 `0600`。 |
| `.dshw-api.json` | 多厂商模型、额度、单价等配置。**只存凭据名**（如 `OPENROUTER_API_KEY`），不存密钥。 |
| `.dshw-usage.json` / `.dshw-usage-archive.json` | 本机余额观测账本与归档。 |
| `.dshw-bubble.json` / `.dshw-size.json` / `.dshw-turn.json` | 气泡、大小、每轮消耗等界面设置。 |
| `whale-roles/` / `whale-audio/` / `whale-bubble-imgs/` | 你导入的角色图、音效、泡泡图。 |
| `dsh-home.txt` | 你手动选择的 DSH 数据目录。 |
| `logs/main.log` | 运行日志。只记录启动、路由、窗口、错误等，不记录密钥和会话正文。 |

这些文件只在本机；删除整个目录即可清空（先退出桌宠）。

## 会联网吗

只在以下情况：

1. **查余额 / 额度**：向 DeepSeek 或你在「小鲸鱼记账」里配置的厂商接口发请求，请求里带对应 API Key。
2. **你主动点「检查更新」**：访问 npm / jsdelivr / unpkg 等公开源查询版本号。
3. **你点气泡里的链接**：用系统浏览器打开，不在应用内加载。

没有后台埋点、没有崩溃上报、没有自动更新检查。

## 和 DSH 的关系

- 只读 DSH 数据目录里的 `sessions/**/session.v*.jsonl.zstd` 和 `storages/session_projcache/`。
- 解析事件是为了算每轮消耗、读会话标题、识别「等待提问 / 授权」；这些都在本机完成。
- 不写 `sessions`，不改 DSH 配置，不发会话内容到网络。
- 首次启动可以从 DSH 的 `.credentials.yaml` 复制 key 到本机加密库；设置 `DSHW_NO_MIGRATE=1` 可完全关闭导入。

## 环境变量里的密钥

如果设置了 `DEEPSEEK_API_KEY`（或其它 `*_API_KEY`），应用会优先使用环境变量，**不会**把它复制进 `credentials.bin`。这意味着：

- 关掉终端 / 取消环境变量后，应用就读不到这个 key；
- 适合临时测试或便携使用；
- 不要在共享机器的全局环境变量里放长期 key。

## 删除数据

1. 托盘 → 退出。
2. 删除 `%APPDATA%\DSH-Whale-Pet`。
3. 如果设置过 `DSHPET_DATA_DIR`，删除那个目录。
4. DSH 自己的数据目录不会被删除；需要的话按 DSH 的方式清理。

## 第三方

- Electron / Chromium 的隐私行为见 [Electron 文档](https://www.electronjs.org/docs/latest/)；本项目没有启用崩溃上报或自动更新。
- 各厂商 API 的日志与保留策略由厂商决定，查询余额时只发送认证所需的请求头，不发送本机会话内容。
