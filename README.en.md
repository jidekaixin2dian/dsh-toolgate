# ToolGate · 工具闸门

**Hide the tools you don’t need this turn. Keep MCP connected.**

Editing local code in DeepSeek Harness (DSH)? Hide GitHub and browser tools for the task. Their hideable definitions stay out of the next prompt. Restore them when you need them, without reconnecting MCP.

[Marketplace](https://awesome-dsh-plugin.com/p/jidekaixin2dian/dsh-toolgate/) · [npm 0.2.8](https://www.npmjs.com/package/@jidekaixin2dian/dsh-toolgate/v/0.2.8) · [Changelog](CHANGELOG.md) · [中文](README.md)

## Install

Requires **DSH 0.2.1-rc.2 or newer and Node.js 24 or newer**.

- **Desktop:** Find **dsh-toolgate** by **jidekaixin2dian** in the in-app marketplace. Install, update or uninstall from there and restart when prompted.
- **Web / CLI:** Stop the relevant session first, then install in the `web` profile. Run the same command in the same profile to update or switch a local install to npm.

```powershell
dsh plugin --profile web add @jidekaixin2dian/dsh-toolgate --registry=https://registry.npmjs.org
```

Offline packages are available in [GitHub Releases](https://github.com/jidekaixin2dian/dsh-toolgate/releases/latest). Existing GitHub installs can still check for updates.

## Open Settings → ToolGate

**Budget** · Hide tools individually or by group and see the estimated difference for the next prompt. The shortcuts for all MCP tools and the largest group keep your earlier selections.

**MCP servers** · Add, edit, enable, disable or remove stdio and streamable-http servers. Routine edits leave unrelated configuration in place and back up the previous file. Secret values are retained by default and never returned to the page.

**Skills** · Pick a workspace, then find, create or toggle skills. Eligible local skills move to `.trash`; shared, bundled and virtual sources aren’t deleted here.

> **0.2.8:** Removing the last MCP server from a nested group leaves its neighbors alone. When two DSH instances change different settings, both edits are saved. If they edit the same setting, ToolGate asks you to reopen DSH before trying again. [All changes](CHANGELOG.md#028--2026-12-05)

## Change only this session

Ask the model to call ToolGate. Check the current settings, hide an unneeded group, then restore the global settings when you're done:

```text
toolgate action=status
toolgate action=session disabled=["mcp:github"]
toolgate action=reset
```

The Settings page controls the global budget. Session overrides change which groups are hidden in that session; individual tool switches still use the global settings. Set `allowSessionOverride: false` to make the model tool read-only.

<details>
<summary>Groups, presets and token estimates</summary>

- `mcp` matches all MCP servers; `mcp:<server>` matches one. Ungrouped tools stay in Core. Core cannot be hidden as a group, but unprotected tools can be switched off individually.
- Full, Standard and Lite presets leave the Skill catalog on. ToolGate can suggest groups for matching name prefixes; custom `rules` go in `toolgate.json`.
- The first 80 tools per group are shown, but counts cover the whole group. Token estimates come from definition and description length, not billing or measured latency. PTC counts direct tools and keeps rules for indirect tools.
- Some session-scoped tools remain listed but are blocked at dispatch. Hiding tools helps with context budgeting; it is not a permission sandbox.

</details>

<details>
<summary>Configuration, backups and uninstall</summary>

- MCP management writes to the active profile or global configuration. Edit launch overrides at their source. The last 20 backups stay under `DSH_HOME/backups/toolgate/` and may contain secrets.
- Audit entries go to `DSH_HOME/toolgate-audit.jsonl`. Management uses DSH authentication. The host controls whether MCP configuration hot-reloads.
- To uninstall from Web / CLI, stop the session and run `dsh plugin --profile web remove @jidekaixin2dian/dsh-toolgate`, then restart.
- **Download snapshot:** [3,634 npm downloads](https://api.npmjs.org/downloads/point/2026-10-28:2026-12-04/@jidekaixin2dian%2Fdsh-toolgate) (Oct 28–Dec 4, 2026 UTC) and [541 GitHub release archive downloads](https://api.github.com/repos/jidekaixin2dian/dsh-toolgate/releases?per_page=100) (cumulative `.tgz` downloads as of Dec 5, 2026). The combined 4,175 counts downloads, not unique users.

</details>

[Development and verification](docs/development.md) · [Security](SECURITY.md) · [Issues](https://github.com/jidekaixin2dian/dsh-toolgate/issues)

MIT · Independent community plugin, not affiliated with DeepSeek.
