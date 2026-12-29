# Security

Management HTTP requests use the running DSH Connection service's authentication and Host/Origin checks. The route declares `auth: 'required'`, and the handler then takes whatever admission seam the host exposes, newest first: an admitted Peer handed to the handler (DSH 0.2.3+), `connection.admit()` (0.2.3+), or `connection.requestRejection()` (0.2.1–0.2.2). Missing authentication support closes the endpoint with 503. A public plugin header is an additional request marker, never a credential.

MCP management responses omit nonempty arguments and URLs, along with environment and header values. Leave their replacement controls unchecked to retain existing values. The command, server name, paths and key names remain visible. Keep credentials out of those fields. Configuration edits preserve unrelated nodes and create recoverable copies under `DSH_HOME/backups/toolgate/` before writing. These backups contain original configuration, including secrets; keep them private. After a successful write only the 20 most recent backup copies are retained; failed writes keep their recovery copy. Management operations are logged to `DSH_HOME/toolgate-audit.jsonl`, rotated past 1 MiB. Treat this local log as private.

Only selected local `.dsh/skills/<name>/SKILL.md` directory bundles can be moved to `.trash`. Shared `.agents`, bundled, custom and virtual provider sources remain read-only. Directory links cannot redirect deletion or trash outside the selected root.

Tool hiding controls context exposure, not a security sandbox or a process boundary. Session overrides can restore groups, scoped tools may remain visible, and MCP processes continue running. The plugin config option `allowSessionOverride: false` makes the model tool read-only (status only) so prompt-injected turns cannot reconfigure tool visibility; the authenticated settings page still owns the global gate.

For security reports use GitHub private vulnerability reporting when available. Do not put real credentials, cookies, launch URLs, configuration backups or private conversation contents in public issues or PRs.

Release 0.1.1's uploaded archive contains the scoped client startup fix, but its
Git tag predates that change. Use 0.1.2 or later for matching source and archive.
Release integrity checks reject version drift, missing files and differences
between archive content and tagged source (apart from checkout line endings).
