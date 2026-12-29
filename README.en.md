# ToolGate · 工具闸门

**Hide the tools you don’t need this turn. Keep MCP connected.**

Editing local code in DeepSeek Harness (DSH)? Hide GitHub and browser tools for the task. Their hideable definitions stay out of the next prompt. Restore them when you need them, without reconnecting MCP.

[Marketplace](https://awesome-dsh-plugin.com/p/jidekaixin2dian/dsh-toolgate/) · [Published package](https://www.npmjs.com/package/@jidekaixin2dian/dsh-toolgate) · [Changelog](CHANGELOG.md) · [中文](README.md)

## Install

Requires **DSH 0.2.1-rc.2 or newer and Node.js 24 or newer**.

- **Desktop:** Find **dsh-toolgate** by **jidekaixin2dian** in the in-app marketplace. Install, update or uninstall from there and restart when prompted.
- **Web / CLI:** Stop the relevant session first, then install in the `web` profile. Run the same command in the same profile to update or switch a local install to npm.

```powershell
dsh plugin --profile web add @jidekaixin2dian/dsh-toolgate --registry=https://registry.npmjs.org
```

Offline packages are available in [GitHub Releases](https://github.com/jidekaixin2dian/dsh-toolgate/releases/latest). Existing GitHub installs can still check for updates.

## Open Settings → ToolGate

### Plan a smaller tool budget

1. Pick a loaded session or leave the scope on global defaults.
2. Choose **按目标精简** and enter a token target for definitions and the Skill catalog. The suggestions only count savings that are still available.
3. Review the selected groups and keep any tools you need for this task. The preview shows the remaining gap if the target is out of reach. Apply to change the next request.
4. Use **撤销上次修改** to undo the most recent budget edit. Changing scope, reopening the panel or a competing budget edit clears that undo.

Combine search terms such as `github issue`, sort by cost or remaining savings, or filter for hidden entries. Search covers every tool even when the list is paginated.

### Servers and Skills

**MCP servers** · Add, edit, enable, disable or remove stdio and streamable-http servers. Routine edits leave unrelated configuration in place and back up the previous file. Existing arguments, URLs, environment values and header values stay hidden until you explicitly supply replacements. If another window updates the configuration, cancel the current edit and refresh.

**Skills** · Opens on the session selected in Budget. If a local Skill is missing on Web, select its loaded session in the workspace picker. Project and user Skills with the same name keep separate settings. Eligible local Skills move to `.trash`. Shared, bundled and virtual sources remain in place.

## Change only this session

Pick a loaded session from the budget selector. Group changes take effect on the next model request. Use the reset button to return to the global defaults. Individual tool switches follow the global settings. Closing the session or reloading the plugin clears its override.

The model can use the same controls.

```text
toolgate action=status
toolgate action=session disabled=["mcp:github"]
toolgate action=reset
```

Set `allowSessionOverride: false` to turn off session overrides and make the model tool read-only.

<details>
<summary>Groups, presets and token estimates</summary>

- `mcp` covers current and future MCP servers. Clear it before restoring one `mcp:<server>`. Ungrouped tools stay in Core. Core cannot be hidden as a group, but unprotected tools can be switched off individually.
- Full, Standard and Lite leave the Skill group available and preserve individual tool switches. Subagents, goals, web tools and computer use have separate controls.
- In the global view, select up to eight unprotected Core tools to make a group. You can also accept suggested prefixes or edit `rules` in `toolgate.json`.
- The global view uses one reference tool list and the startup workspace catalog. Select a session for its own estimate. Definition and description length approximate the token cost. Billing and latency depend on the model service. PTC only counts direct tools.
- Tools retained by the host stay out of projected savings. When the host provides dispatch guards, ToolGate still blocks calls to hidden tools. The host controls permissions.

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
