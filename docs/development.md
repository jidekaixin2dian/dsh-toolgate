# 开发与验证

先读 [代码地图](architecture.md) 定位职责。开发依赖已锁定插件入口测试使用的宿主包，用户安装包不附带第二套 DSH。

```sh
npm ci --ignore-scripts --legacy-peer-deps
npm test
npm run bench:budget
npm run setup:host
npm run test:host
npm run pack:check
```

需要 Git 与 pnpm（锁定宿主使用 11.28.5）。宿主源码和临时 DSH_HOME 均位于 `work/`，不使用正式 profile 或 API Key。`TOOLGATE_HOST` 可指向同一固定 commit 的已有干净 checkout。

单元回归覆盖 YAML 精确编辑、复杂参数、真实补丁顺序、写入失败回滚、来源和路径检查。宿主套件使用真实 Cordis/tools/skills、HTTP 服务器和 Cookie 认证。默认宿主为 DSH 0.2.2-rc.5，设置 `TOOLGATE_HOST_VERSION=0.2.3-alpha.4` 可复测预览宿主。设置 `TOOLGATE_BROWSER=1` 时运行 React 设置页的浏览器操作，覆盖预算范围切换、恢复全局、MCP 和 Skill。Windows 使用 Edge，Linux 先运行 `npx --no-install playwright install --with-deps chromium`。

### 基准与 Web 升级回归

`npm run bench:budget -- 2000` 用合成工具和 100 个 Skill 请求插件的状态接口，完整响应和无变化轮询各预热 5 次、采样 50 次。输出中位数、P95 和响应体字节数。比较旧版时用同一脚本、Node 和依赖。此测试不包含浏览器、网络、模型或首次冷启动。

完整 Web 回归另需可运行的 DSH CLI 和浏览器。已用 Node 24.22.3、DSH 0.4.0-rc.1 和 Edge 验证。先运行 `npm run pack:check`，再指定 CLI 的 `lib/bin.js`。如需验证覆盖安装，设置 `TOOLGATE_PREVIOUS` 指向上一版的本地安装包。

```powershell
$env:TOOLGATE_CLI = 'C:\path\to\node_modules\@deepseek-ai\dsh\lib\bin.js'
npm run test:web
```

脚本只在新建的 `work/web-*` 内安装，Web 和模拟模型监听本机。它比较精简前后及恢复后的工具名和工具定义字节数，再检查 MCP 掩码、Skill 停启后的请求内容和主题切换。只分享必要截图和 `receipt.json`，不要打包整个测试目录。

[GitHub](https://github.com/jidekaixin2dian/dsh-toolgate) · [Releases](https://github.com/jidekaixin2dian/dsh-toolgate/releases) · MIT


## 发布校验

发布时自动核对标签版本、包内文件与标签源码，并校验 GitHub 下载摘要。手动复核使用 Actions 中的 **Release integrity**，填入已发布标签；历史标签与附件保持原样。


---

## English

```sh
npm ci --ignore-scripts --legacy-peer-deps
npm test
npm run bench:budget
npm run setup:host
npm run test:host
npm run pack:check
```

Git and pnpm are required; the pinned host uses pnpm 11.28.5. Host source and temporary DSH_HOME data stay under `work/`, without production profiles or API keys. `TOOLGATE_HOST` can select an existing clean checkout at the exact pinned commit.

Unit regressions cover precise YAML changes, complex arguments, patch precedence, failed-write rollback and path/source identity. The host suite uses real Cordis/tools/skills, HTTP and cookie authentication. It defaults to DSH 0.2.2-rc.5. Set `TOOLGATE_HOST_VERSION=0.2.3-alpha.4` for the preview host. With `TOOLGATE_BROWSER=1` the browser tests exercise budget scope selection, reset, MCP and Skills in Edge on Windows or Chromium on Linux (`npx --no-install playwright install --with-deps chromium`).

[GitHub](https://github.com/jidekaixin2dian/dsh-toolgate) · [Releases](https://github.com/jidekaixin2dian/dsh-toolgate/releases) · MIT


### Benchmark and Web upgrade

`npm run bench:budget -- 2000` measures warm route handling and response bytes with synthetic tools and 100 Skills. Each sample set has five warmups and 50 timed calls. Use the same script, Node version and dependencies for both revisions. Browser, network, model and cold-start time are outside the measurement.

After `npm run pack:check`, set `TOOLGATE_CLI` to the DSH CLI's `lib/bin.js`. Optionally set `TOOLGATE_PREVIOUS` to a previous local archive. Run `npm run test:web` with a compatible Node and browser. The isolated profile under `work/web-*` uses a loopback model. Share only selected screenshots and the summary receipt.

## Release verification

Published releases are checked for tag/version consistency, archive files matching tagged source, and the GitHub download digest. Run **Release integrity** in Actions with a published tag to recheck it. Historical tags and assets remain unchanged.


## npm 发布

仅在已获发布授权后操作。新 tag 必须位于 main，完整 CI 成功，GitHub Release 归档与 tag 一致；然后从相同 tag 调度 `npm-publish.yml` 并填入相同版本 tag，直接发布校验后的 GitHub 归档。首次创建 npm 包需要浏览器登录与 2FA；包建立后配置该仓库的 Trusted Publisher（仅 `npm-publish.yml`），后续发布不保存长期 token。更新检测与一键安装由市场/官方安装器完成，插件不另写自更新器。
