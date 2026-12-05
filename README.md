# 工具闸门 · ToolGate

**关掉这轮用不到的工具，MCP 不用断线。**

在 DeepSeek Harness（DSH）里，改一段本地代码时，可以先收起 GitHub 和浏览器工具。下一轮不再带上能隐藏的工具定义；需要时打开，同一条 MCP 连接还能继续用。

[插件市场](https://awesome-dsh-plugin.com/p/jidekaixin2dian/dsh-toolgate/) · [npm 0.2.8](https://www.npmjs.com/package/@jidekaixin2dian/dsh-toolgate/v/0.2.8) · [更新记录](CHANGELOG.md) · [English](README.en.md)

## 安装

需要 **DSH 0.2.1-rc.2 或以上、Node.js 24 或以上**。

- **Desktop**：在应用内插件市场搜 **dsh-toolgate**，认准作者 **jidekaixin2dian**。安装、更新和卸载都在应用里操作，按提示重启。
- **Web / CLI**：先停止对应会话，再为 `web` profile 安装。更新或把旧的本地安装切到 npm 时，使用同一 profile 重跑命令。

```powershell
dsh plugin --profile web add @jidekaixin2dian/dsh-toolgate --registry=https://registry.npmjs.org
```

离线包在 [GitHub Releases](https://github.com/jidekaixin2dian/dsh-toolgate/releases/latest)。已有 GitHub 源的安装仍可检查更新。

## 打开「设置 → 工具闸门」

**预算** · 按组或逐个隐藏工具，看下一轮能少带多少定义。「关闭全部 MCP」和「关闭最大组」保留你之前关掉的组。

**MCP 服务器** · 在这里增删、编辑和启停 stdio 或 streamable-http 服务器。普通编辑保留其他配置和注释，写入前备份；密钥默认保留，页面不显示原值。

**Skills** · 选工作区再搜索、创建或停用 Skill。符合条件的本地 Skill 可以移到 `.trash`，共享、内置和虚拟来源的文件不在这里删除。

> **0.2.8**：删除嵌套分组里的最后一个 MCP 只移除该条配置，保留同层其他插件。两个 DSH 实例分别改不同项，两次修改都会保存；改到同一项时会提示重开后再改。[完整改动](CHANGELOG.md#028--2026-12-05)

## 只改当前会话

在 DSH 会话中让模型调用 ToolGate。先看当前状态，再隐藏一组；用完恢复全局设置：

```text
toolgate action=status
toolgate action=session disabled=["mcp:github"]
toolgate action=reset
```

设置页改的是全局预算。会话覆盖只调整当前会话的隐藏组，逐工具设置仍用全局值。配置 `allowSessionOverride: false` 后，模型只能查看状态。

<details>
<summary>分组、预设与 token 估算</summary>

- `mcp` 匹配全部 MCP；`mcp:<server>` 匹配一台。未归组的工具留在「核心工具」，不能整组关闭，非保护工具仍可逐个隐藏。
- 预设有完整、标准和精简三种，不会关闭 Skill 目录。未归组的工具共享同一前缀时，页面可建议建组；也可在 `toolgate.json` 中配置 `rules`。
- 每组显示前 80 个工具的明细，统计覆盖整组。token 按定义和描述长度估算，不等于账单或提速。PTC 只统计直接工具，不会把间接工具的开关列为无效。
- 一些会话作用域的工具仍会出现在模型列表里，调用时由闸门拦下。隐藏工具是上下文管理，不是权限隔离。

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
