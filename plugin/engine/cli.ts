#!/usr/bin/env node
// The same tools from a shell, for setup, for subagents, and for hosts without MCP.
//   node cli.ts status
//   node cli.ts init <library folder>
//   node cli.ts new audio/mixing --title "Mixing" --summary "…"
//   node cli.ts source add <file> --title "…" --authors "A; B" --year 2018 --key WKH
//   node cli.ts read WKH p.67-80        node cli.ts read WKH p.112 --view image
//   node cli.ts recall "how do I …" --topic audio/mixing --budget 10000
//   node cli.ts check --commit "ingest: …"        node cli.ts check --files "notes/R05.md; staging/skills"
//   node cli.ts move audio/mixing#gain-before-tone audio/mastering --dry-run
import { loadConfig, requireHome } from './config.ts';
import { initLibrary, scaffold } from './init.ts';
import { migrateLibrary } from './migrate.ts';
import { MOVE_USAGE, moveThings } from './move.ts';
import type { MoveRequest } from './move.ts';
import { runTool, TOOLS, withLock } from './tools.ts';
import { readText } from './util.ts';
import { loadLibrary } from './library.ts';
import { listQuestions, weighQuestions } from './questions.ts';
import { absenceGaps, weighAbsences } from './absence.ts';

function parse(argv: string[]): { positional: string[]; flags: Record<string, string | boolean> } {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2).replace(/-/g, '_');
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[key] = true;
      else {
        flags[key] = next;
        i++;
      }
    } else positional.push(arg);
  }
  return { positional, flags };
}

const HELP = `Know Fu command line. Commands:
  status                              setup, library contents, tools found
  init <folder>                       create a library and point the config at it
  new <domain>[/<topic>]              create a domain or topic page to fill in (--title, --summary)
  brief [topic]                       library overview, or one topic's frame and principles
  recall "<question>"                 answer material (--topic, --budget, --gists, --ideas)
  read <ref> [loc]                    a note, topic, domain page, source, or source text (--view image|layout|screen|filmstrip; --box "x,y,w,h" in percent crops a frame or a kept picture)
  connect <from> [to]                 how two ideas link
  source add <file> | source list     register a source (--title, --authors "A; B", --year, --kind, --id, --key, --family, --url, --max-cost, --topic, --terms "a; b")
  source keep <key> <loc>             keep a video frame ("12:34") or a PDF page ("p.112") as an exhibit (--box "x,y,w,h"), or a picture
                                      that came as its own file, at the place that discusses it (--file <image>, --name <short-name>)
  source info <link>                  what a video link points at, before adding it (source add takes a link too)
  source relink <folder>              point sources at their recordings in a folder, found by hash (--dry-run)
  check                               check the library (--commit "message" or --commit-file <file>, whose first line is the summary;
                                      --only "path; path" to commit just those; --errors-only, which counts the warnings it hides;
                                      --sources to list every source)
  check --files "path; path"          check just these files or folders and change nothing, from any session: each file's problems
                                      and word count, and one line for the rest of the library. Paths from the library's top or full
                                      paths. Reader notes and drafts outside the library get their citations and quotations checked;
                                      a draft laid out as <topic>/principles/<id>.md, <topic>/notes/<name>.md or <topic>/TOPIC.md
                                      gets the page rules too, and a link to a page not written yet is a note. Takes --errors-only
  inbox --title "…" --body "…"        save something to the inbox
  pin [topic]                         pin a topic to a project (--project, --remove)
  move <from> <to> [<from> <to> …]    move or rename a note, a principle (domain/topic#id) or a topic as one change, with every link, pin and
                                      "principles" entry kept (--dry-run, --create, --fold, --plan <file>, --commit "message" or
                                      --commit-file <file>; "move" alone explains)
  questions [scope]                   every open question in a topic, a domain or the whole library, with the principles each names
  questions --weigh [scope]           the open questions to weigh at the end of an ingest, each with the pages that might now answer part
                                      of it, then the absence lines (a page saying a source leaves something out) written in that time or
                                      about a teacher who gained a source, each with the pages that share most of its words (--since
                                      <commit>: the commit before the ingest began, default the work not yet committed; --only "path; path":
                                      just this session's pages)
  questions --gaps <family> [scope]   every absence line about one teacher, with its page and line, for the next reader's dispatch
                                      (a family as the source pages write it, or one of its source keys; a topic or domain to keep to)
  migrate                             move a library from before 0.12 to principle files and notes (--dry-run)`;

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { positional, flags } = parse(rest);
  const text = (key: string) => (typeof flags[key] === 'string' ? (flags[key] as string) : undefined);
  const out = async (name: string, args: Record<string, unknown>) => {
    const result = await runTool(name, args);
    console.log(result.text);
  };
  switch (command) {
    case undefined:
    case 'help':
    case '--help':
      console.log(HELP);
      return;
    case 'init':
      if (!positional[0]) throw new Error('init needs the library folder.');
      console.log(initLibrary(positional[0], { noConfig: flags.no_config === true }));
      return;
    case 'new': {
      const config = loadConfig();
      requireHome(config, 'Creating a domain or topic');
      console.log(scaffold(config.library, positional[0] ?? '', text('title'), text('summary')));
      return;
    }
    case 'status':
      return out('kf_status', {});
    case 'brief':
      return out('kf_brief', { topic: positional[0] });
    case 'recall':
      return out('kf_recall', {
        query: positional.length > 1 ? positional : positional[0],
        topic: text('topic'),
        budget: text('budget') ? Number(text('budget')) : undefined,
        load: flags.gists ? 'gists' : undefined,
        ideas: flags.ideas === true,
      });
    case 'read':
    case 'text':
      return out('kf_read', { ref: positional[0], loc: positional[1], view: text('view'), box: text('box') });
    case 'connect':
      return out('kf_connect', { from: positional[0], to: positional[1] });
    case 'source':
      return out('kf_source', {
        action: positional[0] ?? 'list',
        file: positional[0] === 'keep' ? text('file') : positional[1],
        name: text('name'),
        ref: positional[0] === 'keep' ? positional[1] : undefined,
        loc: positional[0] === 'keep' ? positional[2] : undefined,
        box: text('box'),
        topic: text('topic'),
        terms: text('terms')
          ?.split(';')
          .map(a => a.trim())
          .filter(Boolean),
        title: text('title'),
        authors: text('authors')
          ?.split(';')
          .map(a => a.trim())
          .filter(Boolean),
        year: text('year'),
        kind: text('kind'),
        id: text('id'),
        key: text('key'),
        family: text('family'),
        url: text('url'),
        max_cost: text('max_cost') ? Number(text('max_cost')) : undefined,
        dry_run: flags.dry_run === true ? true : undefined,
      });
    case 'check': {
      if (text('commit') && text('commit_file')) throw new Error('check takes --commit or --commit-file, not both.');
      if (flags.files !== undefined && (text('commit') || text('commit_file') || flags.only !== undefined))
        throw new Error('check --files only reads. To commit named pages, use --commit with --only "path; path".');
      if (flags.files === true) throw new Error('check --files needs the files: --files "path; path".');
      return out('kf_check', {
        commit: text('commit_file') ? readText(text('commit_file')!) : text('commit'),
        only: (text('files') ?? text('only'))
          ?.split(';')
          .map(a => a.trim())
          .filter(Boolean),
        warnings: flags.errors_only ? false : undefined,
        sources: flags.sources === true ? true : undefined,
      });
    }
    case 'questions': {
      // A shell command and not a tool, as move is: a tool's description is in context for every chat.
      const config = loadConfig();
      const lib = loadLibrary(config.library);
      if (flags.gaps !== undefined) {
        // "--gaps venn ceramics/wood-firing": the family as the flag's value, and a topic or domain to keep to.
        const family = text('gaps') ?? positional[0];
        if (!family) throw new Error('questions --gaps needs a family, as the source pages write it, or one of its source keys: --gaps venn.');
        console.log(absenceGaps(lib, family, text('gaps') ? positional[0] : positional[1]));
        return;
      }
      // "--weigh ai-agents" reads the scope as the flag's value, so either place is taken.
      const scope = positional[0] ?? (typeof flags.weigh === 'string' ? flags.weigh : undefined);
      const only = text('only')
        ?.split(';')
        .map(a => a.trim())
        .filter(Boolean);
      // Weighing brings the vectors and the search index up to date, files every check writes too, so it takes the lock.
      if (flags.weigh === undefined) console.log(listQuestions(lib, scope));
      else
        console.log(
          await withLock(config, 'weighing open questions and absence lines', async () => {
            const questions = await weighQuestions(lib, config, { since: text('since'), scope, only });
            return `${questions}\n\n${weighAbsences(lib, { since: text('since'), scope, only })}`;
          }),
        );
      return;
    }
    case 'inbox':
      return out('kf_inbox',{ title: text('title'), body: text('body'), topic: text('topic') });
    case 'pin':
      return out('kf_pin', { topic: positional[0], project: text('project'), remove: flags.remove === true });
    case 'move': {
      // Read apart from the other commands: here a flag such as --create takes no value, wherever it stands.
      const requests: MoveRequest[] = [];
      const names: string[] = [];
      const given: Record<string, string | true> = {};
      for (let i = 0; i < rest.length; i++) {
        const key = rest[i].startsWith('--') ? rest[i].slice(2).replace(/-/g, '_') : '';
        if (!key) names.push(rest[i]);
        else if (key === 'plan' || key === 'commit' || key === 'commit_file') given[key] = rest[++i] ?? '';
        else given[key] = true;
      }
      const unknown = Object.keys(given).filter(k => !['dry_run', 'create', 'fold', 'plan', 'commit', 'commit_file', 'help'].includes(k));
      if (unknown.length) throw new Error(`move doesn't take --${unknown[0].replace(/_/g, '-')}.\n\n${MOVE_USAGE}`);
      if (given.help || (!names.length && !given.plan)) {
        console.log(MOVE_USAGE);
        return;
      }
      if (typeof given.plan === 'string')
        for (const line of readText(given.plan).split('\n')) {
          const [from, to, more] = line.trim().split(/\s+/);
          if (!from || line.trim().startsWith('#')) continue;
          if (!to || more) throw new Error(`${given.plan}: each line is "from to"; got "${line.trim()}".`);
          requests.push({ from, to });
        }
      if (names.length % 2) throw new Error(`move takes pairs, "from to"; "${names.at(-1)}" has no destination.\n\n${MOVE_USAGE}`);
      for (let i = 0; i < names.length; i += 2) requests.push({ from: names[i], to: names[i + 1] });
      const config = loadConfig();
      requireHome(config, 'Moving or renaming');
      if (typeof given.commit === 'string' && typeof given.commit_file === 'string') throw new Error(`move takes --commit or --commit-file, not both.\n\n${MOVE_USAGE}`);
      const message = typeof given.commit_file === 'string' ? readText(given.commit_file) : typeof given.commit === 'string' ? given.commit : undefined;
      const options = { dryRun: given.dry_run === true, create: given.create === true, fold: given.fold === true, message };
      // A preview writes nothing, so it doesn't wait on the lock another session may hold.
      const moved = options.dryRun ? moveThings(config, requests, options) : await withLock(config, 'moving', () => moveThings(config, requests, options));
      console.log(moved.text);
      return;
    }
    case 'migrate': {
      const config = loadConfig();
      requireHome(config, 'Migrating the library');
      console.log(migrateLibrary(config.library, { dryRun: flags.dry_run === true }));
      return;
    }
    case 'tools':
      console.log(TOOLS.map(t => `${t.name}: ${t.description}`).join('\n\n'));
      return;
    default:
      throw new Error(`Unknown command "${command}".\n\n${HELP}`);
  }
}

main().catch(error => {
  console.error(error?.code ? `${error.code}: ${error.message}` : (error?.message ?? error));
  process.exitCode = 1;
});
