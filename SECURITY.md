# 安全说明

## 支持范围

| 版本 | 支持 |
|---|---|
| 0.4.x | ✅ 当前版本 |
| < 0.4 | ❌ 不再维护 |

## 报告问题

请通过 GitHub 的 **Security → Report a vulnerability**（Security Advisories）私下报告，不要先开公开 issue。

报告里请包含：

- 受影响版本（`package.json` 的 `version` 或菜单底部版本）
- Windows 版本
- 复现步骤
- 影响范围（例如：能否读取本机文件、能否伪造余额、能否让应用发起任意请求）

**不要**在 issue、截图或日志里粘贴真实 API Key、`.credentials.yaml`、会话内容或账号信息。如果 key 已经泄露，先去对应平台撤销 / 轮换。

## 安全设计

- **凭据**：`credentials.bin` 用 Electron `safeStorage` 加密；配置文件只存凭据名；环境变量优先且不落盘。
- **网络**：HTTP 宿主只绑定 `127.0.0.1`；挂件路由带同源 / 回环校验。外部链接用系统浏览器打开，窗口内导航被拦截。
- **渲染进程**：`contextIsolation: true`、`nodeIntegration: false`；preload 只暴露桌宠需要的少量方法。
- **DSH 日志**：只读 tail，不执行日志内容；解压和 JSON 解析都在本机。
- **构建**：没有自动更新、没有远程代码加载；依赖锁定在 `package.json`（Electron 34.5.8、fzstd 0.1.x、electron-builder 25.x）。

## 已知边界

- 应用需要读取本机 DSH 数据目录才能提供「每轮消耗 / 提问提醒 / 对话名」。这是用户主动安装并运行的桌面程序，不是沙箱隔离的插件。
- 余额查询会把 API Key 发给对应厂商的官方接口；这是该功能的必要行为。
- 构建默认未签名；请从本仓库 Releases 下载，不要运行来路不明的二次打包版本。

## 依赖

第三方依赖和许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。升级依赖后请跑：

```bash
npm test
npm run check:privacy
```
