# 工具闸门 · ToolGate

**关掉这轮用不到的工具，MCP 不用断线。**

在 DeepSeek Harness（DSH）里，改一段本地代码时，可以先收起 GitHub 和浏览器工具。下一轮不再带上能隐藏的工具定义；需要时打开，同一条 MCP 连接还能继续用。

[插件市场](https://awesome-dsh-plugin.com/p/jidekaixin2dian/dsh-toolgate/) · [npm 已发布版本](https://www.npmjs.com/package/@jidekaixin2dian/dsh-toolgate) · [更新记录](CHANGELOG.md) · [English](README.en.md)

## 安装

需要 **DSH 0.2.1-rc.2 或以上、Node.js 24 或以上**。

- **Desktop**：在应用内插件市场搜 **dsh-toolgate**，认准作者 **jidekaixin2dian**。安装、更新和卸载都在应用里操作，按提示重启。
- **Web / CLI**：先停止对应会话，再为 `web` profile 安装。更新或把旧的本地安装切到 npm 时，使用同一 profile 重跑命令。

```powershell
dsh plugin --profile web add @jidekaixin2dian/dsh-toolgate --registry=https://registry.npmjs.org
```

离线包在 [GitHub Releases](https://github.com/jidekaixin2dian/dsh-toolgate/releases/latest)。已有 GitHub 源的安装仍可检查更新。

## 打开「设置 → 工具闸门」

### 按目标精简

1. 在「预算范围」选一个已载入的会话，或保留「全局默认」。
2. 点击「按目标精简」，输入希望留给工具定义和 Skill 目录的 token 数。页面按还能节省的数量推荐分组，已经隐藏的工具不重复计算。
3. 检查勾选项，保留这次任务会用到的组。即使全部勾选仍达不到目标，也能看到还差多少。点击「应用」后从下一轮生效。
4. 想退回上一步时，点「撤销上次修改」。切换范围、重开页面或另一处改了预算，旧的撤销操作会失效。

按空格组合搜索词，例如 `github issue`。可以按占用量或可节省量排序，也可以只看已隐藏的项。工具列表分批显示，搜索会查完整列表。

### 管理服务和 Skill

**MCP 服务器** · 在这里增删、编辑和启停 stdio 或 streamable-http 服务器。写入前自动备份。已有参数、URL、环境变量值和请求头值默认隐藏，勾选替换后才能修改。别处改过配置时，先取消编辑并刷新。

**Skills** · 打开时沿用预算页选中的会话。新版 Web 可能只在会话里加载本地 Skill，找不到时先切换「Skill 工作区」。同名的项目和用户 Skill 按来源分别管理。符合条件的本地 Skill 可以移到 `.trash`，共享、内置和虚拟来源的文件不在这里删除。

## 只改当前会话

在「预算范围」中选择已载入的会话。调整隐藏分组后，下一次模型请求开始生效。「恢复全局默认」会清除本会话的改动。逐工具开关沿用全局设置。会话关闭或插件重载后会丢弃这份覆盖。

也可以让模型调用同一套开关。

```text
toolgate action=status
toolgate action=session disabled=["mcp:github"]
toolgate action=reset
```

配置 `allowSessionOverride: false` 可关闭会话覆盖，同时将模型工具设为只读。

<details>
<summary>分组、预设与 token 估算</summary>

- `mcp` 匹配现有及后续加载的全部 MCP。先解除统一隐藏，才能单独恢复 `mcp:<server>`。未归组的工具留在「核心工具」，不能整组关闭，非保护工具仍可逐个隐藏。
- 完整、标准和精简预设保留 Skill 目录，不会改动逐工具开关。子智能体、目标管理、网页检索和电脑操作可以单独调整。
- 全局视图下，展开「自定义分组」可选最多 8 个未受保护的核心工具建组。还可以采纳同前缀建议，或在 `toolgate.json` 配置 `rules`。
- 全局预算参考已载入会话中的一份工具列表和启动工作区的 Skill，查看具体会话能得到更贴近该次请求的数字。token 按定义和描述长度估算，实际计费和响应时间以模型服务为准。PTC 只统计直接工具。
- 标为「宿主保留定义」的工具仍会出现在列表里，不计入节省量。宿主启用调用拦截时，闸门会拦下这些隐藏工具的调用。工具闸门只管理上下文，权限仍由宿主控制。

</details>

<details>
<summary>配置、备份与卸载</summary>

- MCP 管理写入当前 profile 或全局配置；有启动覆盖时，到原配置文件修改。备份在 `DSH_HOME/backups/toolgate/`，保留最近 20 份，可能包含原始密钥，请勿公开。
- 操作记录在 `DSH_HOME/toolgate-audit.jsonl`。管理页面用宿主认证；MCP 配置是否热重载由宿主决定。
- Web / CLI 卸载：停止对应会话，执行 `dsh plugin --profile web remove @jidekaixin2dian/dsh-toolgate`，再重启。
- **下载统计**：[npm 3,634 次](https://api.npmjs.org/downloads/point/2026-10-28:2026-12-04/@jidekaixin2dian%2Fdsh-toolgate)（2026-10-28 至 12-04，UTC）；[GitHub 安装包 541 次](https://api.github.com/repos/jidekaixin2dian/dsh-toolgate/releases?per_page=100)（2026-12-05 查询，累计 `.tgz` 下载）。两渠道合计 4,175 次，统计的是下载次数，不是独立用户数。

</details>

[开发与验证](docs/development.md) · [安全说明](SECURITY.md) · [反馈问题](https://github.com/jidekaixin2dian/dsh-toolgate/issues)

MIT · 独立社区插件，与 DeepSeek 官方无隶属关系。
