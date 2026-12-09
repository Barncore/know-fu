# Working on Know Fu

Start with `docs/NORTH_STAR.md` before you change the architecture, ingestion or retrieval. It holds what the product is for, the theory behind the design, and every decision the owner has made. `plugin/docs/architecture.md` explains how the system works today, and `docs/REBUILD.md` records why 0.6 replaced the earlier design and what has been shown to work. A plan is never evidence that something works.

## The shape of the repository

| Path | What it holds |
|---|---|
| `plugin/` | Everything a host installs: the engine, the skill and its guides, the hooks, the launcher, the docs |
| `plugin/engine/` | The engine. TypeScript that Node runs directly, with no build step |
| `plugin/skills/know-fu/` | `SKILL.md` and the four guides an agent follows: `ingest.md`, `video.md`, `format.md`, `use.md` |
| `plugin/scripts/` | `launch.mjs` (starts the MCP server), `gate.mjs` (deliberate use), `session.mjs` (pinned topics) |
| `test/` | Tests, with an invented fixture library built in a temp folder |
| `scripts/` | `install-codex.mjs`, `check-release.mjs`, and `run-report.mjs`, which measures one Claude Code session's spend, compactions and rereads from its transcripts |
| `docs/` | Intent and the rebuild record |

The owner's library is never in this repository. It is a separate folder named in `~/.know-fu/config.json`.

A working checkout also holds large ignored folders, such as `node_modules`, test libraries and media, and a recursive search from the root can run for minutes and print files that aren't the project's. Search tracked files with `git grep`, or point a search at `plugin test scripts docs`.

## Installing

Follow `plugin/docs/setup.md`. Ask the owner where the library should live before creating it, and keep choices they already made.

## Changing the engine

The Markdown files are the library, and `plugin/skills/know-fu/references/format.md` is the contract for them. The checker (`engine/check.ts`) enforces that contract, so a format change is a change to the guide, the checker and a test together. Code does extraction, search and checking, and the agent does the reading and writing.

A dependency (a command-line tool, a package, a local or hosted model) is welcome when a test shows it improves ingestion, retrieval or checking. The owner decided this on 23 November 2026, and the north star records it. Make each one optional: find it at runtime and say what is missing, the way `findTool` does for FFmpeg, so a clean clone still runs without it. Record what it bought in the change log, with the measurement.

Before a change removes or replaces something the engine can do, list what it will no longer do and get the owner's yes. The 0.6 rebuild dropped the 0.5 video tools and OCR without listing them, and the owner found out two weeks later.

Type stripping only removes types. Use `import type` for types, write `.ts` in import paths, and avoid enums, namespaces and parameter properties.

Three rules hold on every read path, including any you add: retired notes are never returned, a note that disputes or qualifies a loaded note is always named whatever the budget, and nothing outside `ideas/` is presented as resting on an idea.

Anything mechanical that an agent keeps getting wrong belongs in the checker, not in louder prose in a guide. Anything the checker can't judge (is this a retelling, is this principle a slogan, does this argument hold) belongs in the guide as a question, with one example. Don't turn such a judgment into a number: the 35% retelling warning and 0.5's evidence levels both taught agents to aim at the number.

## Changing the guides

The guides are read by an agent with none of your context, every time it ingests. State what must be true at the end and why, and keep steps only where their order matters. Before adding a sentence, ask whether the agent would do that anyway. `SKILL.md` stays under about 900 words, because a host keeps only the first 5,000 tokens of a skill after a long conversation is compacted.

Test a guide change the way it will be used: give a fresh agent the skill and a real source, and read what it produced and where it stumbled. The 0.6 guides were tested this way, and the findings are in `docs/REBUILD.md`.

## Before you commit

Run `npm run hooks` once in a new clone: it points git at `.githooks/`, whose hooks refuse any commit, commit message or push (tags included) that names a source the owner ingested. `scripts/private-names.mjs` builds that list from the library's own sources each time: every source is private unless `~/.know-fu/public-sources.txt` marks it public, and `~/.know-fu/private-terms.txt` adds short forms the sources don't spell out. Use an invented example instead of a real source, and never bypass the hooks with `--no-verify` (the push hook checks those commits anyway). Run `npm test`. Run `npm run check:release -- --staged`, which looks through the staged files for private paths, credential patterns, broken links and the same names, refuses while the hooks are off, and makes sure the change log came along. Then look at what you're about to push yourself: the repository is public.

A change under `plugin/` bumps the version in `package.json` and both plugin manifests, because hosts key their installed copy by version. Every finished change to behaviour, format, setup or guides gets a dated entry in `CHANGELOG.md` and a matching doc update, or an explicit "Documentation impact: none" with the reason. Things learned the hard way go in `LESSONS.md`.

Docs and tool text call each thing by one name: domain, topic, principle, note, source, idea, inbox item, unit, home session. Before 0.12 a note was called an account; dated records keep the old word. Two words for one thing teach the owner and the agents two things.

## Branches

`main` is the only standing branch. Commit work on `main` and leave it unpushed until the owner says to push: a push makes the work the official public version, and the owner's installed copy updates from it. When a push carries a new version, tag `main` as `v<version>` and push the tag. Tags are how the owner goes back to an earlier version, so a pushed tag stays where it is. Commits use the repository's configured identity.

A change that will take days, and that the owner shouldn't run until it's finished, gets a temporary branch off `main`. Tell the owner when you open it, merge it back with a merge commit so its commits stay in the history, and delete it once merged. Until 7 December 2026 a second standing branch, `staging`, took work before `main`. The owner dropped it because every release reached `main` within the hour, and the tags already cover going back.

`records-engine-0.5` holds the 0.5 engine as it was on 20 October 2026. Don't merge it anywhere.

## What never goes in the repository

The owner's library, sources, credentials, the machine-local `.mcp.json` that the Codex install writes, conversation exports, and anything naming a private path or a source the owner ingested. The root `.gitignore` admits only release-owned paths.

## Influences aren't dependencies

`plugin/docs/lineage.md` separates what the code runs on from where ideas came from. Before copying code from any project named there, record its provenance, licence and tests in that file and the change log.
