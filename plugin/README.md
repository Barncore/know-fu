# The Know Fu plugin

This folder is the whole product. A host (Claude Code or Codex) installs it as it is, and it runs with nothing else to install or build.

| Path | What it is |
|---|---|
| `skills/know-fu/SKILL.md` | The skill an agent follows, with the guides in `references/` (`ingest.md`, `format.md`, `video.md`, `use.md`) and, in `references/roles/`, the standing rules for an ingest's readers, writers and fresh readers |
| `agents/` | The same three roles as Claude Code agents (`kf-reader`, `kf-writer`, `kf-checker`), written from the role files by `scripts/sync-agents.mjs` in the repository |
| `engine/` | The engine: extraction, the checker, search and the nine `kf_*` tools. TypeScript that Node runs directly. `engine/cli.ts` is the command line |
| `scripts/launch.mjs` | Starts the MCP server for a chat |
| `scripts/gate.mjs`, `scripts/session.mjs`, `hooks/hooks.json` | Claude Code hooks: deliberate use, pinned topics at session start, and open run cards after a compaction |
| `.claude-plugin/`, `.codex-plugin/` | Each host's manifest |
| `docs/` | [Setup](docs/setup.md), [how it works](docs/architecture.md), [lineage](docs/lineage.md) |

In Claude Code (2.1.275 or later) it installs in one step:

```
/plugin install know-fu --marketplace Barncore/know-fu
```

Your library isn't here. It is a folder of your own, named in `~/.know-fu/config.json`. [Setup](docs/setup.md) creates it and covers Codex.
