# Remote AI Web

[打开网页版](https://codex.onepiper.cloud/web/) · [下载桌面端](https://github.com/piperhex/remoteai/releases) · [连接电脑](https://github.com/piperhex/remoteai/blob/master/docs/mobile-chat.md)

网页版支持手机和桌面浏览器。需要继续电脑上的任务时，先在桌面端打开 Agent Hub 并完成登录。
保持电脑在线，在浏览器中登录同一个云端账号，选择要连接的电脑。

## 本地开发

使用 Node.js 22 和 npm，先启动 [Go 后端](https://github.com/piperhex/remoteai-admin)，再在 Web 仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

默认地址为 `http://127.0.0.1:1422/web/`。开发服务器将 API 和 WebSocket 请求转发到
`http://127.0.0.1:8080`，可通过 `VITE_DEV_API_URL` 修改后端地址。

编辑 `src/` 下的源文件。独立构建会使用 `vendor/` 中的依赖生成 `.workspace/`，
请依次运行开发、测试和构建命令，避免同时写入该目录。不要手动修改生成文件。

## 构建与测试

| 命令 | 用途 |
| --- | --- |
| `npm run check` | 检查依赖、翻译和类型，构建生产文件 |
| `npm test` | 运行工作区和应用测试 |
| `npm run build` | 将生产文件输出到 `dist/` |
| `npm run test:chat:e2e` | 检查聊天连接、收发与重连 |
| `npm run test:management:e2e` | 检查账号和设置页面 |

浏览器测试使用 Playwright 自带的 Chromium，首次运行前执行 `npx playwright install chromium`。
在专用 Android 模拟器上测试软键盘时，先完成 Chrome 初始化，再运行以下命令。

```powershell
$env:ANDROID_SERIAL = 'emulator-5580'
$env:ANDROID_CHAT_DISPOSABLE = '1'
adb -s $env:ANDROID_SERIAL reverse tcp:1422 tcp:1422
npm run test:chat:android
adb -s $env:ANDROID_SERIAL reverse --remove tcp:1422
```

更新共享依赖时，在 [Remote AI 主仓库](https://github.com/piperhex/remoteai)执行 `npm run export:web`，
检查 `vendor/source-lock.json` 中的提交和摘要，在 Web 仓库验证并推送后再更新主仓库引用。
`@remoteai/i18n` 和 [思维导图编辑器](https://github.com/piperhex/remoteai-mindmap/releases)使用锁文件指定的发布包。

## 部署

在 Web 仓库运行 `docker build -t codex-switch/web:local .`。发布时包含 `dist/version.json`。
默认资源路径为 `/web/`。使用独立域名根路径时设置 `VITE_WEB_BASE_PATH=/`，同步更新
`index.html` 中的规范网址、分享图和结构化数据网址。

生产环境使用 HTTPS。保留 `compose.yml` 中的 `web` 服务、镜像变量 `CODEX_WEB_IMAGE` 和网络
`ADMIN_GO_KONG_NETWORK`。Kong 通过 `codex-switch-web:80` 提供网页，同源 API 由 Go 后端处理。

按[部署指南](https://github.com/piperhex/remoteai-admin/blob/main/DEPLOYMENT.md)上传镜像并保留回滚版本。
以下命令在部署服务器的 **Remote AI 主仓库根目录** 运行。请将 `web` 替换为现有 Compose 项目名。

```sh
npm run deploy:web -- check --project-name web
npm run deploy:web -- up --project-name web
npm run deploy:web -- verify --project-name web
```

保留已有配置文件和覆盖文件。可通过 `--env-file` 指定环境文件，用 `--file` 追加覆盖文件。
回滚时恢复已验证的镜像引用，在同一项目和配置下执行 `up --force-recreate` 并重新验证。
检查公网页面、静态资源和 `version.json` 是否正常。
