# Changelog

## 0.4.2 — 2026-12-02

首个公开整理版。

### 新增

- 独立 Electron 桌面壳：透明置顶、跨显示器单窗口、点击穿透、托盘、全局热键、单实例、开机启动。
- 复用上游 DSH 挂件（v0.4.2）：余额、今日已用、峰谷定价、用量记录、气泡系统、角色 / 音效 / 图库、多厂商余额。
- DSH 本地会话日志桥：每轮消耗、提问 / 授权提醒、对话名；只读、不联网。
- DSH 数据目录自动探测（环境变量、常见目录、appData 扫描），托盘可手动选择并记住。
- `src/branding.js`：桌宠名字与仓库链接集中配置。
- 环境变量 API Key 优先，且不写入磁盘。
- `npm run check:privacy`：扫描个人路径、邮箱、密钥和素材元数据。
- 清理随包 MP3 的 ID3 标签（旧素材含编码器 / 来源字符串）。
- README、架构、打包、素材、隐私、安全、贡献文档。

### 变更

- 数据目录继续使用 `%APPDATA%\DSH-Whale-Pet`，升级不丢设置。
- Electron 固定为 34.5.8。
- 关于面板的「仓库 / 更新日志」改为读取 `branding.js` 的 `repo`，留空回退上游仓库。

### 安全

- 凭据继续用 `safeStorage` 加密；配置文件只存凭据名。
- HTTP 宿主只绑定 `127.0.0.1`；外部链接走系统浏览器。
- 新增隐私检查，CI 每次 push / PR 都会跑。

### 说明

- 基于 [MeteorNOX/DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget) v0.4.2。
- Windows 10 / 11 x64 实测；Linux / macOS 未测试。
