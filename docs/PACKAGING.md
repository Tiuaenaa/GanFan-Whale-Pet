# 打包与发布

## 环境

- Windows 10 / 11 x64
- Node.js 20+
- 首次 `npm install` 会下载 Electron 34.5.8（约 100 MB）

## 开发运行

```bash
npm install
npm start
```

透明窗口会覆盖桌面；调试时用不透明测试窗口：

```bash
npm run start:test
```

测试窗口固定 760×700，不置顶、不点击穿透。关闭窗口会隐藏到托盘；用 `Ctrl+C` 或托盘 → 退出结束进程。

## 打包

```bash
npm run dist:win
```

输出目录 `release/`：

```text
release/
├── GanFan-Whale-Pet-0.4.2-Setup.exe
├── GanFan-Whale-Pet-0.4.2-Setup.exe.blockmap
├── GanFan-Whale-Pet-0.4.2-Portable.exe
└── win-unpacked/
```

- `Setup.exe`：NSIS 安装包，可选安装目录，创建桌面 / 开始菜单快捷方式。
- `Portable.exe`：免安装单文件。
- `win-unpacked/`：解包目录，排错用。

只解包不生成安装包：

```bash
npm run pack
```

## 版本号

版本号有多个来源，发版时一起改：

1. `package.json` → `version`
2. `src/lib/index.js` → `const BUILD_VERSION = '0.4.2'`
3. `src/lib/index.js` 里关于面板 / 路由返回的 `version: '0.4.2'` 字面量（可以搜 `version: '0.4.2'`）

`package.json` 的版本决定安装包文件名、`app.getVersion()` 和托盘「关于」里的外壳版本；`BUILD_VERSION` 决定挂件菜单底部显示的版本。两边不一致会让用户困惑。

## 图标

- `src/build/icon.ico`：Windows 安装包、exe、托盘
- `src/build/icon.png`：备用 PNG

替换图标时保持文件名不变；ICO 建议包含 16 / 24 / 32 / 48 / 64 / 128 / 256 多尺寸。

## 代码签名

默认不签名。未签名 exe 在 Windows 上可能触发 SmartScreen「未知发布者」。

如果要签名，在 `package.json` 的 `build.win` 里加：

```json
"certificateFile": "path/to/cert.pfx",
"certificatePassword": "环境变量或 CI secret",
"signingHashAlgorithms": ["sha256"]
```

不要把证书和密码提交进仓库。GitHub Actions 用 Secrets 注入。

## 发布到 GitHub

1. 改版本号，提交。
2. 打 tag：`git tag v0.4.2 && git push origin v0.4.2`。
3. `.github/workflows/release.yml` 会在 `windows-latest` 上安装依赖、打包，并把 `release/*.exe` 上传到对应 Release。
4. 到 Releases 页面补更新说明。

工作流使用 `GITHUB_TOKEN`，不需要额外配置；`build.publish` 为 `null`，不会自动往 npm 或其它地方发布。

## 常见问题

### `npm install` 卡在 Electron 下载

设置镜像后重试：

```bash
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
npm install
```

CI 里只需要跑测试时可以设置 `ELECTRON_SKIP_BINARY_DOWNLOAD=1`，跳过约 100 MB 的运行时下载。

### 透明窗口黑底 / 花屏

先试 `DSHPET_GPU=0 npm start` 关闭硬件加速。如果正常，说明是显卡驱动合成透明窗口的问题，可以在快捷方式里固定加这个环境变量。

### 打包后托盘图标空白

确认 `src/build/icon.ico` 被打进 asar，并且 `main.cjs` 里的 `path.join(APP_DIR, 'build', 'icon.ico')` 没有被改掉。`APP_DIR` 是 `src/`，打包后位于 `resources/app.asar/src/`。

### 安装后数据在哪

`%APPDATA%\DSH-Whale-Pet`。卸载程序不会自动删除这个目录；需要彻底清理时手动删除。
