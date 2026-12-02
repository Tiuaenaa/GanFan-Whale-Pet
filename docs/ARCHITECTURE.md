# 架构说明

这个项目把「DSH 的余额小鲸鱼挂件」装进一个独立的 Electron 桌面壳里。挂件本身几乎不改，桌面壳负责窗口、点击穿透、托盘、凭据和本地日志桥。

## 一张图

```mermaid
flowchart LR
  subgraph DSH[本机 DSH 数据目录（只读）]
    LOG[sessions/**/session.v*.jsonl.zstd]
  end

  LOG -->|每秒 tail + fzstd 解压| BRIDGE[dsh-log-bridge.mjs]
  BRIDGE -->|session/event| HOST[host-shim.mjs]
  HOST -->|加载并调用| WIDGET[lib/index.js]
  HOST -->|注册 HTTP 路由| ROUTES[127.0.0.1:47821]
  RENDERER[assets/whale-widget.js] -->|fetch 余额 / 配置 / 上传| ROUTES
  ROUTES -->|页面 / 脚本 / 图片 / 音频| RENDERER
  MAIN[main.cjs] -->|BrowserWindow| RENDERER
  MAIN -->|contextBridge| PRELOAD[preload.cjs]
  MAIN -->|setIgnoreMouseEvents| OVERLAY[overlay.js]
  TRAY[Tray / 热键] --> MAIN
  CREDS[credentials.bin] --> MAIN
  MAIN -->|credentials.resolve/set| HOST
```

## 进程与职责

### `src/main.cjs`（主进程）

- **单实例**：`app.requestSingleInstanceLock()`；第二次启动只唤起已有窗口。
- **数据目录**：固定为 `%APPDATA%\DSH-Whale-Pet`，可用 `DSHPET_DATA_DIR` 覆盖（测试 / 便携）。
- **窗口**：一个无边框、透明、置顶、跳过任务栏的 `BrowserWindow`，覆盖所有显示器工作区的并集。
- **点击穿透**：默认 `setIgnoreMouseEvents(true, { forward: true })`，由渲染进程的 `overlay.js` 判断光标下是否有可交互元素，再通过 IPC 切换。
- **托盘**：显示 / 隐藏、重新加载、重置位置、打开数据目录、选择 DSH 数据目录、开机启动、退出。
- **热键**：`Ctrl+Alt+Shift+H`（显示 / 隐藏）、`R`（重置位置）、`Q`（退出）。
- **凭据**：`CredentialStore` 用 Electron `safeStorage` 加密保存到 `credentials.bin`；环境变量中的同名 key 优先且不落盘。
- **迁移**：首次启动可从 DSH 数据目录复制 `.dshw-*` / `whale-*` 配置和 `.credentials.yaml` 里的凭据（`DSHW_NO_MIGRATE=1` 可关闭）。

### `src/host-shim.mjs`（本机宿主）

上游挂件是一个 Cordis 插件，正常跑在 DSH 的 Web 宿主里。`host-shim` 只实现它真正用到的几个服务：

- `ctx.webServer.register(route)`：把插件的 26 条路由挂到一个 `http.createServer` 上。
- `ctx.webServer.tapIndex(fn)`：把 `whale-widget.js` 注入 `index.html`。
- `ctx.credentials.resolve/set/delete`：接到主进程的加密凭据库。
- `ctx.connection` / `ctx.get(...)`：返回 `null`。因此独立版**没有 DSH 账号登录态**，余额走 API Key。
- `ctx.on(...)` / `ctx.effect(...)` / `ctx.inject(...)`：最小实现，保证插件生命周期不报错。

进入 `startHost()` 后会先把 `process.env.DSH_HOME` 指向本应用数据目录，这样挂件自己的 `.dshw-*` 文件写到桌宠目录，而不是 DSH 目录；真实的 DSH 数据目录会单独传给日志桥。

HTTP 只监听 `127.0.0.1`。默认端口 `47821`，被占用时换随机端口；固定端口是为了让挂件的 `localStorage`（位置、角色、上次序列）在重启后仍然有效。

### `src/dsh-log-bridge.mjs`（只读日志桥）

DSH 把会话事件持久化为：

```text
<DSH_HOME>/sessions/<project>/<session-id>/session.v4.jsonl.zstd
```

每一行是一个 JSON 事件，整个文件由多个 zstd frame 拼接。桥的做法：

1. 每秒在候选 DSH 数据目录里找最新的 `session-*.json` 投影缓存（排除子会话）。
2. 找到对应的 `session.v*.jsonl.zstd`，整文件解压并解析。
3. 用 `seq` 去重；如果是「进行中的 turn」，从最后一个 `turn/start` 开始重放，保证消耗从第一条消息算起。
4. 之后每秒读取新增字节，用流式 `fzstd.Decompress` 解压，按行 parse，再 `emit('session/event', session, ev)` 给挂件。
5. 会话切换 / 日志轮转时重新 attach；DSH 不运行时保持最后状态。

桥只读文件，不写 `sessions`，不发网络请求。

### `src/overlay.js`（点击穿透判定）

透明窗口覆盖整个桌面，如果整窗接收鼠标，桌面就没法用了。`overlay.js`：

- 监听 `mousemove`、主进程 120ms 一次的 OS 光标轮询（解决启动时指针已经停在鲸鱼上的情况）。
- 用 `document.elementsFromPoint()` 判断光标下是否有 `pointer-events != none` 的元素。
- 有面板 / 菜单打开时整窗接收点击；否则只有鲸鱼、气泡、菜单区域接收。
- 离开可交互区域有 350ms 宽限，避免拖动时闪烁。
- 首次显示时把鲸鱼夹回真实显示器（窗口覆盖的是所有屏幕的并集，下面可能有一块「空洞」）。

### 多显示器坐标

`desktopLayout()`：

1. 取每个显示器的 `workArea`（DIP），乘以该屏 `scaleFactor` 得到物理像素矩形。
2. 求所有物理矩形的并集。
3. 以主屏缩放 `S` 为基准，把并集除以 `S` 得到窗口的 DIP bounds。
4. 主进程另外启动 `force-device-scale-factor=1`，让窗口 DIP 尺寸等于物理像素，从而一个窗口能覆盖混合 DPI 的多屏。

`startCursorWatch()` 把 OS 的物理光标坐标换算成窗口内 CSS 坐标：

```text
cssX = (physicalX * nearestDisplayScale - unionPhysicalLeft) / targetScale
```

`overlay.js` 拿到 `css: true` 的坐标就直接用，否则退回 `screenX/screenY` 差值。

## 数据流

### 余额

1. 渲染进程 `fetch('/dsh-whale/balance.json')`。
2. 宿主插件优先 `credentials.resolve('DEEPSEEK_API_KEY')`；没有就尝试 DSH 账号服务（独立版为 `null`）。
3. 成功则返回余额、今日已用、峰谷状态、版本号；失败时返回错误文案，但保留最近一次余额。
4. 前端每 60 秒刷新一次；点击鲸鱼也会触发刷新。

### 每轮消耗

1. DSH 写入 `turn/start`、消息、`turn/end` 等事件。
2. 日志桥把事件转成挂件认识的 `session/event`。
3. 挂件用模型的真实 usage 和内置价目表算金额，弹消耗泡。
4. 金额同时写入本机账本（`.dshw-usage.json`）。

### 凭据

1. 首次启动：`migrateCredentials()` 从 DSH `.credentials.yaml` 的 `refs:` 读取字面量 key，写入 `credentials.bin`（`safeStorage` 加密）。
2. 运行中：挂件通过 `ctx.credentials.set()` 写入；配置文件只记 `keyRef`。
3. 环境变量同名 key 优先；`resolve()` 直接返回环境变量，不写盘。

## 安全边界

- HTTP 只绑定 `127.0.0.1`，且挂件自带回环 / 同源校验；`connection.requestRejection` 不存在时会打一条警告，但写接口仍受插件校验保护。
- 渲染进程 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: false`（需要 preload 的 IPC）；只暴露 `setIgnore` / `hide` / `quit` / `state` / `layout` / `onCursor`。
- 外部链接走 `shell.openExternal`，窗口内导航被拦截，只允许 `http://127.0.0.1:<port>/`。
- 凭据文件权限 `0600`；没有密钥的日志。
- DSH 日志桥只读，不执行日志内容，不把会话文本发给任何服务。
