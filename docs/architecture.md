# Toolgate 代码地图

`lib/index.js` 连接宿主生命周期、模型工具和认证 HTTP 路由。设置页使用同源 HTTP，模型使用 toolgate 工具，两种入口调用同一组设置命令。

| 文件 | 职责 |
|---|---|
| `gate-commands.js` | 设置隐藏组、具体工具、具名预设和用户规则；统一保存成功后的审计与限制失效 |
| `settings-store.js` | 读取/迁移/原子保存 toolgate.json；磁盘字段保持原格式，内存区分 disabledGroups、disabledToolNames、userRules |
| `groups.js` | 分组、保护工具与隐藏判定；core 是未匹配规则的分组，保护名单独立判断 |
| `group-report.js` | 从传入的 schema、Skill 目录和设置快照生成报表，不读取文件或宿主服务 |
| `agent-gate.js` | 按 Agent 保存限制前后的定义、限制清理函数和仍可见的工具，处理工具注册变化和会话销毁 |
| `index.js` | 会话覆盖、版本校验、计时器、模型调用拦截与路由 |
| `mcp-config.js` / `config-files.js` | 宿主补丁合成、YAML 精确编辑和多文件保存 |
| `skills-runtime.js` / `skills-config.js` | 按来源身份覆盖 Skill；本地目录创建与回收 |
| `host-paths.js` | 从宿主取得 profile、home 和选中工作区，统一可选服务读取 |
| `client.js` | 设置页展示和请求；不直接写文件 |

## 一次请求的工具预算

`agent-gate.js` 从 Agent 视图取定义。旧宿主用 `tools.schemas(agent)`，新宿主用 `tools.getAll(agent)`。读根注册表会漏掉预设提供的工具。每个会话各自执行 `restrict()`。若宿主拒绝某些名称，只从该会话本次请求中剔除这些名称并重试。成功后再读可见定义，仍然可见的项只计调用拦截。新宿主直接挂载的 `cua_run_code` 预先排除在可省量之外。

全局预算以一份较完整的会话定义和启动目录的 Skill 为参考。全局逐工具规则则会核对所有已载入会话的定义。选择具体会话后，定义、限制、工作区和 Skill 都以该会话为准。工具定义按序列化长度估算，只有存在 `skill` 工具时才加上可供模型调用的 Skill 名称和描述。预估以每 3.4 个字符约一个 token 计算。

全局和会话分别缓存报表。工具注册变化、设置替换、可移除范围或目录统计变化会触发重算。客户端在 `status` 请求附带 `knownReport`，命中后只接收版本、会话列表和错误等状态。会话切换时丢弃过期请求，页面隐藏时暂停轮询。

## 写入与恢复

`expectedRevision` 只用于控制写入，和报表缓存分开。提交前核对全局和会话版本，异步读取 Skill 后再核对本次写入的版本。若期间有其他修改，服务端返回 409，页面取消撤销并加载最新状态。MCP 表单单独比较两份补丁的版本。参数与 URL 只在用户明确替换时写回。

Skill 列表按摘要比对来源，停用规则绑定名称、提供方、路径、来源和项目根目录。全局覆盖的优先级紧挨原来源，避免停用用户级 Skill 时覆盖同名项目。新版 Web 由预设发现本地文件，Agent 的覆盖只匹配父级目录中来源一致的本地项。写操作和来源刷新串行执行，回收后如保存失败，原路径空闲时才还原。

设置命令先保存候选值，成功后更新共享设置对象。Skill provider 持有同一设置对象，其来源身份和失败恢复仍由 skills-runtime 管理。运行资源不写进 toolgate.json。

具名 preset 是 lite/standard/full。全局命令保存到原配置。预算页从宿主已载入的 Agent 会话中选择目标，并与模型工具共享同一个会话覆盖。覆盖只包含隐藏分组，随 Agent 销毁或插件重载清除。restrict 控制模型看见的 schema，guard 检查实际调用，二者使用相同隐藏判定。

按锁文件安装开发依赖后，`npm test` 同时覆盖纯函数与插件入口。真实宿主与浏览器运行方法见 [开发与验证](development.md)。
