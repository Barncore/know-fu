// The nine tools, defined once and served two ways: over MCP (mcp.ts) and from a shell (cli.ts).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkLibrary, commitLibrary, formatReport, sourceCounts } from './check.ts';
import { checkFiles } from './checkfiles.ts';
import { openRuns, runLine } from './runs.ts';
import { configPath, isHome, loadConfig, pinsFor, projectDir, requireHome, saveConfig } from './config.ts';
import type { Config } from './config.ts';
import { embedderLabel, embedderOf, semanticSearch, syncVectors } from './embed.ts';
import { findPoppler, findTesseract, findTool } from './extract.ts';
import { findYtdlp, isLink, linkInfo } from './links.ts';
import { formatFrontmatter, asText } from './frontmatter.ts';
import { loadLibrary, topicByPath } from './library.ts';
import { brief, connect, read, recall } from './recall.ts';
import { syncIndex } from './search.ts';
import { questionChanges, questionNotice } from './questions.ts';
import { absenceTally, dueLines } from './due.ts';
import { abandonSource, embedLine, findSource, finishSource, keepExhibit, prepareSource, relinkSources } from './sources.ts';
import { exists, fail, readJson, samePath, slugify, today, writeText } from './util.ts';

export type ToolResult = { text: string; image?: string; images?: string[] };
export type Tool = { name: string; description: string; inputSchema: Record<string, unknown>; run: (args: Record<string, any>) => Promise<ToolResult> | ToolResult };

const ENGINE_DIR = import.meta.dirname;
export const GUIDES_DIR = path.join(ENGINE_DIR, '..', 'skills', 'know-fu', 'references');

export function version(): string {
  try {
    return readJson(path.join(ENGINE_DIR, '..', '.claude-plugin', 'plugin.json')).version;
  } catch {
    return 'unknown';
  }
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const semver = (a: string, b: string) => {
  const [x, y] = [SEMVER.exec(a)!, SEMVER.exec(b)!];
  return Number(x[1]) - Number(y[1]) || Number(x[2]) - Number(y[2]) || Number(x[3]) - Number(y[3]);
};

/**
 * One line when a newer Know Fu is installed than the one this session runs, or nothing. Claude Code keeps each
 * installed version as a folder named by its number, side by side, and marks one it has retired with .orphaned_at;
 * a session keeps the engine it started with. One run's writers checked with 0.17.2 while 0.17.3 shipped mid-run,
 * and nobody knew until the owner pasted the release note in. Any other layout (Codex, a source checkout) prints nothing.
 */
export function newerEngine(root = path.join(ENGINE_DIR, '..'), running = version()): string {
  const own = path.basename(root);
  if (!SEMVER.test(own)) return '';
  const current = SEMVER.test(running) ? running : own;
  const parent = path.dirname(root);
  let names: string[];
  try {
    names = fs.readdirSync(parent);
  } catch {
    return '';
  }
  const newest = names
    .filter(n => SEMVER.test(n) && semver(n, current) > 0 && exists(path.join(parent, n, 'engine', 'cli.ts')) && !exists(path.join(parent, n, '.orphaned_at')))
    .sort(semver)
    .at(-1);
  if (!newest) return '';
  const cli = path.join(parent, newest, 'engine', 'cli.ts').replace(/\\/g, '/');
  return `A newer Know Fu is installed: ${newest}, and this session runs ${current}. Use it from a shell with node "${cli}" <command>; the tools here stay on ${current} until the session restarts.`;
}

/**
 * One writer at a time. Two agents can share a library because only one of them holds this while it changes files.
 * `wait` is for work that has already been paid for, such as a finished transcription: it waits that many seconds
 * for a short holder (a check, a kept exhibit, another registration moving in) instead of failing at once.
 */
export async function withLock<T>(config: Config, what: string, work: () => Promise<T> | T, wait = 0): Promise<T> {
  const lock = path.join(config.library, '.knowfu', 'write.lock');
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  const until = Date.now() + wait * 1000;
  for (;;) {
    // The holder can let go between any two of these calls, so a lock that has gone missing means try again.
    const held = fs.statSync(lock, { throwIfNoEntry: false });
    if (held) {
      if (Date.now() - held.mtimeMs < 30 * 60 * 1000) {
        if (Date.now() < until) {
          await new Promise(r => setTimeout(r, 500));
          continue;
        }
        let holder = '';
        try {
          holder = fs.readFileSync(lock, 'utf8').trim();
        } catch {
          continue;
        }
        fail('BUSY', `Another session is changing the library (${holder}). Wait for it to finish, or delete ${lock} if that session is gone.`);
      }
      fs.rmSync(lock, { force: true });
    }
    try {
      fs.writeFileSync(lock, `${what}, started ${new Date().toISOString()} from ${projectDir()}`, { flag: 'wx' });
      break;
    } catch (error: any) {
      // Another writer took it between the look and the write.
      if (error?.code !== 'EEXIST') throw error;
    }
  }
  try {
    return await work();
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

function tryTool(find: () => string): string {
  try {
    return find();
  } catch {
    return 'not found';
  }
}

/** Library paths as a caller gives them, a file or a folder each, written the way the checker names files. */
function pathsOf(value: unknown): string[] | undefined {
  const given = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  const paths = given
    .map(v =>
      String(v)
        .trim()
        .replace(/\\/g, '/')
        .replace(/^\.\//, '')
        .replace(/\/+$/, ''),
    )
    .filter(Boolean);
  for (const p of paths) if (path.isAbsolute(p) || /^[a-z]:/i.test(p) || p.split('/').includes('..')) fail('INVALID', `"${p}" isn't a path inside the library. Name files and folders from the library's top, like knowledge/audio/mixing.`);
  return paths.length ? paths : undefined;
}

function status(): string {
  const newer = newerEngine();
  const out = [`Know Fu ${version()}`, ...(newer ? [newer] : []), `Config: ${configPath()}`];
  let config: Config;
  try {
    config = loadConfig();
  } catch (error: any) {
    return [...out, '', `Not set up: ${error.message}`].join('\n');
  }
  const project = projectDir();
  out.push(`Library: ${config.library}${exists(config.library) ? '' : '  (this folder does not exist)'}`);
  out.push(`This session: ${project} (${isHome(config) ? 'the home session: it can ingest and edit' : 'reads the library; saves items to its inbox'})`);
  const pins = pinsFor(config);
  if (pins.length) out.push(`Pinned here: ${pins.join(', ')}`);
  out.push(`Use: ${config.deliberate_use === false ? 'open in every chat' : 'deliberate (tools open after /know-fu, or in a pinned project)'}`);
  if (!exists(config.library)) return out.join('\n');
  const lib = loadLibrary(config.library);
  const report = checkLibrary(config.library);
  out.push('', `${lib.domains.length} domains, ${lib.topics.length} topics, ${report.stats.notes} notes, ${lib.sources.length} sources, ${lib.ideas.length} ideas, ${lib.inbox.length} inbox items.`);
  for (const t of report.stats.topics) out.push(`- ${t.path}: ${t.principles} principles, ${t.notes} notes`);
  // Counted, not named: a library holds hundreds of sources and every session starts here.
  if (report.stats.sources.length) out.push(`- sources: ${sourceCounts(report.stats.sources)} (kf_brief maps them by teacher and topic)`);
  out.push(report.errors.length ? `Check: ${report.errors.length} errors, ${report.warnings.length} warnings. Run kf_check to see them.` : `Check: no errors, ${report.warnings.length} warnings.`);
  const git = spawnSync('git', ['status', '--porcelain'], { cwd: config.library, encoding: 'utf8' });
  if (git.status === 0) {
    const dirty = git.stdout.split('\n').filter(Boolean).length;
    const last = spawnSync('git', ['log', '-1', '--format=%h %cs %s'], { cwd: config.library, encoding: 'utf8' }).stdout.trim();
    out.push(`History: ${last || 'no commits yet'}${dirty ? `; ${dirty} uncommitted ${dirty === 1 ? 'change' : 'changes'}` : ''}`);
  } else out.push('History: the library is not a git repository yet (kf_check with commit creates one).');
  // Read from the cards each time and stored nowhere: a run that stopped is named here until its card is closed.
  const runs = openRuns(config, report.errors.map(e => e.file));
  if (runs.length) out.push(`Open ${runs.length === 1 ? 'run' : 'runs'}, each with a card to read before resuming it:`, ...runs.map(runLine));
  out.push(
    '',
    'Tools on this machine:',
    `- PDF text and page images (Poppler): ${tryTool(() => findPoppler(config))}`,
    `- EPUB, DOCX, HTML (pandoc): ${tryTool(() => findTool(config, 'pandoc'))}`,
    `- audio and video (ffmpeg): ${tryTool(() => findTool(config, 'ffmpeg'))}`,
    `- video links (yt-dlp): ${tryTool(() => findYtdlp(config))}`,
    `- scanned PDF pages (Tesseract OCR): ${findTesseract(config) ?? 'not found, or without its language data (scanned pages stay unread)'}`,
    `- semantic search: ${embedderOf(config) ? embedderLabel(embedderOf(config)!) : 'off (keyword search only; add "embedder" to the config to turn it on)'}`,
    `- transcription API: ${config.transcription?.endpoint ? `${config.transcription.model} at ${new URL(config.transcription.endpoint).host}` : 'not configured (transcript files still work)'}`,
  );
  return out.join('\n');
}

function saveInbox(config: Config, args: Record<string, any>): string {
  const title = String(args.title ?? '').trim();
  const body = String(args.body ?? '').trim();
  if (!title || !body) fail('INVALID', 'An inbox item needs a title and a body.');
  const file = path.join(config.library, 'inbox', `${today()}-${slugify(title).slice(0, 50) || 'item'}.md`);
  if (exists(file)) fail('EXISTS', `An item with that title was already saved today (${file}). Give this one a different title.`);
  writeText(file, formatFrontmatter({ type: 'inbox', title, date: today(), from: projectDir(), topic: args.topic ? String(args.topic) : undefined }) + '\n' + body + '\n');
  return `Saved to the library's inbox: ${file}. It becomes part of the library when a home session weaves it into a note or an idea.`;
}

function pin(config: Config, args: Record<string, any>): string {
  const project = path.resolve(String(args.project ?? projectDir()));
  const lib = loadLibrary(config.library);
  if (args.topic === undefined && !args.remove) {
    const all = Object.entries(config.pins ?? {});
    return all.length ? all.map(([folder, topics]) => `${folder}: ${topics.join(', ')}`).join('\n') : 'Nothing is pinned.';
  }
  const topic = topicByPath(lib, String(args.topic ?? ''));
  if (!topic && !args.remove) fail('NOT_FOUND', `No topic "${args.topic}". Topics: ${lib.topics.map(t => t.path).join(', ') || 'none yet'}.`);
  let after: string[] = [];
  saveConfig(raw => {
    raw.pins = raw.pins ?? {};
    const key = Object.keys(raw.pins).find(k => samePath(k, project)) ?? project;
    const current: string[] = raw.pins[key] ?? [];
    after = args.remove ? (topic ? current.filter(t => t !== topic.path) : []) : [...new Set([...current, topic!.path])];
    if (after.length) raw.pins[key] = after;
    else delete raw.pins[key];
  });
  return after.length
    ? `${project} now has ${after.join(', ')} pinned. New sessions there start with ${after.length === 1 ? "that topic's" : "those topics'"} principles in context, and Know Fu's tools are open without invoking the skill.`
    : `${project} has nothing pinned now.`;
}

const str = (description: string) => ({ type: 'string', description });

export const TOOLS: Tool[] = [
  {
    name: 'kf_status',
    description: "Know Fu's setup on this machine: the library path, what it holds, whether this session can edit it, and which extraction tools are available.",
    inputSchema: { type: 'object', properties: {} },
    run: () => ({ text: status() }),
  },
  {
    name: 'kf_brief',
    description: 'Orientation. With no topic: the domains and topics the library holds, and a map of its sources by teacher and topic. With a topic path (like "audio/mixing"): that topic\'s frame and principles, the page to hold in mind while working in the subject.',
    inputSchema: { type: 'object', properties: { topic: str('A topic path such as "audio/mixing". Omit for the library overview.') } },
    run: args => ({ text: brief(loadLibrary(loadConfig().library), args.topic ? String(args.topic) : undefined) }),
  },
  {
    name: 'kf_recall',
    description:
      'Answer material for a specific question: the principles in play, the best-matching notes in full, anything that disputes or qualifies them, and where the original sources speak to it. Split a compound question into sub-questions and pass them as a list.',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: { description: 'The question in plain words, or a list of sub-questions.', anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
        topic: str('Limit to one topic path.'),
        budget: { type: 'number', description: 'Approximate tokens to return. Default 10000; lower it for a quick lookup, raise it for broad synthesis.' },
        load: { type: 'string', enum: ['notes', 'gists'], description: '"gists" returns one line per matching note, to choose from before loading any.' },
        seen: { type: 'array', items: { type: 'string' }, description: 'Note names already in context, so they are not loaded again.' },
        ideas: { type: 'boolean', description: 'Also list matching ideas on file. Use when inventing.' },
      },
    },
    run: async args => {
      const config = loadConfig();
      const lib = loadLibrary(config.library);
      const queries = (Array.isArray(args.query) ? args.query : [args.query]).map((q: unknown) => String(q ?? '').trim()).filter(Boolean);
      let semantic = null;
      let warning = '';
      if (queries.length && embedderOf(config)) {
        try {
          semantic = await semanticSearch(lib, config, queries);
        } catch (error: any) {
          // Keyword search still answers when the embedder is down; say so, since the ranking is then words only.
          warning = `\n(Semantic search was unavailable for this call: ${error.message})`;
        }
      }
      return { text: recall(lib, args as any, semantic) + warning };
    },
  },
  {
    name: 'kf_read',
    description:
      'One thing in full. ref is a note name, a topic path, "domain/topic#principle-id" (that principle in full; a note or principle comes with any pictures it shows), a source key or id, an idea name, a domain name (the page of that domain, which says what holds across its topics; a note, topic, source or idea of the same name opens instead), "index", or "guide:ingest", "guide:video", "guide:format", "guide:use". With a source and loc ("p.67-80", "s.3", "12:30-20:00") it returns the original text; add view "image" for a page image or the video frame at that second, "layout" for a table-preserving reading of a PDF page. For a video: view "filmstrip" (loc a sheet number, or none to list them) shows the moments the screen changed, and view "screen" shows the settled picture for the sentence spoken at loc.',
    inputSchema: {
      type: 'object',
      required: ['ref'],
      properties: {
        ref: str('What to read.'),
        loc: str('For a source: pages, sections, a time or a time range.'),
        view: { type: 'string', enum: ['text', 'image', 'layout', 'screen', 'filmstrip'] },
        box: str('With view "image" on a video or a kept picture: a crop at full resolution, "x,y,w,h" in percent (left, top, width, height).'),
      },
    },
    run: args => {
      const config = loadConfig();
      const result = read(loadLibrary(config.library), config, args as any, GUIDES_DIR);
      return { text: result.text, image: result.image, images: result.images };
    },
  },
  {
    name: 'kf_connect',
    description: 'How two ideas connect: chains of recorded links between them, each hop with its verb and reason. With only "from", what that idea links to. Names can be note names, principle ids, or plain words.',
    inputSchema: { type: 'object', required: ['from'], properties: { from: str('A note, principle or phrase.'), to: str('A second note, principle or phrase.') } },
    run: args => ({ text: connect(loadLibrary(loadConfig().library), String(args.from ?? ''), args.to ? String(args.to) : undefined) }),
  },
  {
    name: 'kf_source',
    description:
      'Home session only. action "add" registers a file (PDF, text, Markdown, .srt/.vtt, EPUB/DOCX/HTML, audio or video) as a source: copies a document into the library and records where an audio or video file is on the drive, extracts its text into citable pages, sections or time units, and writes sources/<id>/source.md to fill in. action "list" shows every source. action "keep" (ref, loc, optional box) keeps a video frame or a PDF page as an exhibit the write-up can rely on or show; with file, a picture that came with the source as its own image file, kept at the place that discusses it. action "relink" (file = a folder) finds recordings in that folder by their hash and points their sources at them: for a recording that moved, or one copied into the library before 0.12.4, whose copy it then deletes. Set dry_run to see what it would do. file can be a video link, fetched with yt-dlp; action "info" shows what a link points at before you add it.',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['add', 'list', 'keep', 'info', 'relink'] },
        dry_run: { type: 'boolean', description: 'For "relink": list what would change, and change nothing.' },
        ref: str('For "keep": the source key.'),
        loc: str('For "keep": the moment, like "12:34", or the page, like "p.112". With file: the one place that discusses the picture, like "s.3".'),
        box: str('For "keep": a crop, "x,y,w,h" in percent.'),
        file: str('Full path of the file to add, or a video link. For "keep": an image file to keep at loc. For "relink": the folder the recordings are in.'),
        name: str('For "keep" with file: a short name for the picture. The file\'s own name when omitted.'),
        title: str("The source's title."),
        authors: { type: 'array', items: { type: 'string' } },
        year: str('Year published.'),
        kind: { type: 'string', enum: ['book', 'paper', 'article', 'video', 'audio', 'course', 'transcript', 'notes', 'other'] },
        id: str('Folder name for the source, lower-case words joined by hyphens. Derived from author and title when omitted.'),
        key: str('Short citation key, capitals and digits, such as WKH. Derived from the title when omitted.'),
        family: str("Sources that share an origin share a family and count once as support. Use \"owner\" for the owner's own notes. Defaults to the first author, so one teacher's lessons count once, or to the source's own id when no author is given."),
        url: str('Where the source lives online, if anywhere.'),
        max_cost: { type: 'number', description: 'For audio and video: the most the owner has approved spending on transcription, in the configured currency.' },
        topic: str('For audio and video: the topic it belongs to, like "audio/mixing". Its vocabulary goes to the transcriber as key terms.'),
        terms: { type: 'array', items: { type: 'string' }, description: 'For audio and video: names and terms of art the recording uses, for the transcriber.' },
      },
    },
    run: async args => {
      const config = loadConfig();
      if (args.action === 'list') {
        const lib = loadLibrary(config.library);
        return { text: lib.sources.length ? lib.sources.map(s => `${s.key} · ${s.id} · ${asText(s.fm.title)} (${asText(s.fm.kind)}; ${asText(s.fm.units)}; ${asText(s.fm.words)} words; ${asText(s.fm.status)})`).join('\n') : 'No sources yet.' };
      }
      if (args.action === 'info') {
        if (!isLink(String(args.file ?? ''))) fail('INVALID', 'action "info" needs file: a video link.');
        const info = linkInfo(config, String(args.file).trim());
        const minutes = info.duration / 60;
        const rate = config.transcription?.cost_per_minute;
        return {
          text: [
            `${info.title}`,
            `By ${info.uploader || 'unknown'}${info.date ? `, ${info.date.slice(0, 4)}-${info.date.slice(4, 6)}-${info.date.slice(6, 8)}` : ''}. ${Math.floor(minutes)} min ${Math.round(info.duration % 60)} s, up to ${info.height || '?'}p. Captions on the page: ${info.captions === 'own' ? "the uploader's own" : info.captions === 'automatic' ? 'automatic only' : 'none'}.`,
            `Transcribing it would cost about ${rate !== undefined ? `${(minutes * rate).toFixed(2)} ${config.transcription?.currency ?? 'USD'}` : 'an unknown amount (set transcription.cost_per_minute)'}.`,
            info.url,
            '',
            'Description from the page (names and terms in it are worth passing as "terms" when you add the link):',
            info.description.slice(0, 2500) || '(none)',
          ].join('\n'),
        };
      }
      if (args.action === 'keep') {
        requireHome(config, 'Keeping an exhibit');
        if (!args.ref || !args.loc) fail('INVALID', 'action "keep" needs ref (the source key) and loc (the moment, like "12:34", the page, like "p.112", or with file the place that discusses the picture, like "s.3").');
        const source = findSource(loadLibrary(config.library), String(args.ref));
        const picture = args.file ? { file: String(args.file), name: args.name ? String(args.name) : undefined } : undefined;
        const kept = await withLock(config, 'keeping an exhibit', async () => keepExhibit(config, source, String(args.loc), args.box ? String(args.box) : undefined, picture));
        if (picture) {
          // The record is headed by the whole picture's file name, which a crop's name starts with.
          const stem = path.basename(kept).replace(/(?:-c\d+(?:-\d+)*)?\.\w+$/, '');
          const heading = fs.readdirSync(path.dirname(kept)).find(f => f.startsWith(`${stem}.`)) ?? path.basename(kept);
          return {
            text: [
              `Kept ${path.basename(picture.file)} as an exhibit of ${source.key} at ${String(args.loc).trim()}: ${kept}${args.box ? ' (the crop, and the whole picture it was cut from beside it)' : ''}${path.extname(heading).toLowerCase() === path.extname(picture.file).toLowerCase() ? '' : `\nThe file is a ${path.extname(heading).slice(1).toUpperCase()} inside, whatever its name says, so the kept copy is named ${path.extname(heading)}.`}`,
              `Write its record under "## Exhibits" in ${path.join(source.dir, 'source.md')}, as a "### ${heading} <what it shows>" heading with four lines under it: "- **Shows:**" what the picture is, "- **Marks:**" its labels and values as data with how each was read, "- **Said:**" what the source says about it, with the place, and "- **Supports:**" links to what rests on it. kf_read with ref "${source.key}", loc "${String(args.loc).trim()}" and view "image" returns it; add box for a region at full resolution.`,
              `If the picture explains what words can't, show it in the note or principle where it makes the point, with this line (put what it shows in the brackets):`,
              embedLine(source, kept),
            ].join('\n'),
            image: kept,
          };
        }
        const page = /^p\./.test(String(args.loc).trim());
        return {
          text: [
            `Kept ${source.key} ${args.loc} as an exhibit: ${kept}${args.box ? ` (the crop, and the whole ${page ? 'page' : 'frame'} it was cut from beside it)` : ''}`,
            `Write its record under "## Exhibits" in ${path.join(source.dir, 'source.md')}, as a "### ${args.loc} <what it shows>" heading (the format guide has the fields).${page ? '' : ' kf_read with view "image" at this time now returns the kept copy.'}`,
            `If the picture explains what words can't, show it in the note or principle where it makes the point, with this line (put what it shows in the brackets):`,
            embedLine(source, kept),
          ].join('\n'),
          image: kept,
        };
      }
      if (args.action === 'relink') {
        requireHome(config, 'Relinking sources');
        if (!args.file) fail('INVALID', 'action "relink" needs file: the folder the recordings are in now.');
        const dryRun = args.dry_run === true;
        let committed = '';
        const done = await withLock(config, 'relinking sources', async () => {
          const result = relinkSources(config, String(args.file), { dryRun });
          if (!dryRun && result.relinked.length)
            committed = commitLibrary(
              config.library,
              `source: relinked ${result.relinked.length} ${result.relinked.length === 1 ? 'recording' : 'recordings'} to ${path.resolve(String(args.file))}`,
              result.relinked.map(r => `sources/${r.id}/source.md`),
            );
          return result;
        });
        const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(2)} GB`;
        const freed = done.relinked.reduce((sum, r) => sum + r.freed, 0);
        return {
          text: [
            `${dryRun ? 'Would relink' : 'Relinked'} ${done.relinked.length} ${done.relinked.length === 1 ? 'source' : 'sources'} from ${done.scanned} recordings in the folder${freed ? `, ${dryRun ? 'freeing' : 'freed'} ${gb(freed)} of copies in the library` : ''}.`,
            ...done.relinked.map(r => `- ${r.key} (${r.id}): ${r.to}${r.freed ? (dryRun ? ' (library copy would be deleted)' : ' (library copy deleted)') : ''}`),
            ...(done.missing.length ? [`Not found in that folder: ${done.missing.join(', ')}. Their source pages are unchanged.`] : []),
            ...(committed ? [`Library ${committed}.`] : []),
          ].join('\n'),
        };
      }
      requireHome(config, 'Adding a source');
      if (!args.file) fail('INVALID', 'action "add" needs file: the full path of the source.');
      let committed = '';
      // Extraction takes minutes for a recording and writes only under .knowfu, so it runs without the lock.
      const prepared = await prepareSource(config, args as any);
      let added: ReturnType<typeof finishSource>;
      try {
        added = await withLock(
          config,
          'adding a source',
          () => {
            const result = finishSource(config, prepared);
            // Registration gets its own commit, of the source's folder alone, so a chapter being written elsewhere in the
            // library is never committed under this message.
            committed = commitLibrary(config.library, `source: registered ${result.key} (${result.id})`, [`sources/${result.id}`]);
            return result;
          },
          120,
        );
      } catch (error) {
        abandonSource(prepared);
        throw error;
      }
      const lines = [
        `Added ${added.key} · ${added.id}: ${added.units} ${added.unit_kind === 'page' ? 'pages' : added.unit_kind === 'section' ? 'sections' : 'time units'}, ${added.words} words, extracted with ${added.extractor}. The original was ${added.original}.`,
        `Folder: ${added.folder}`,
        `Text: ${added.text_file} (one "===== locator =====" line before each unit; read spans with kf_read ref "${added.key}" loc "…")`,
        `Cite as ${added.cite_as}.`,
      ];
      if (added.blank) lines.push(`${added.blank} units have no text.`);
      if (added.worth_viewing.length)
        lines.push(
          `${added.worth_viewing.length} units have a figure or table caption, number-heavy text, sparse or damaged text, or text read by OCR, so their plain text may not carry everything. Each is flagged on its marker line when you read it (for example "(figure)"). Look at the ones that matter with kf_read view "image".`,
        );
      if (added.sheets) lines.push(`The screen changed and settled at ${added.frames} moments, laid out on ${added.sheets} filmstrip ${added.sheets === 1 ? 'sheet' : 'sheets'}: kf_read ref "${added.key}" view "filmstrip".`);
      lines.push(
        ...added.notes,
        `Registration ${committed}. A copied original, page images, frames and exhibits stay out of git; they sit in the source's folder.`,
        `Next: read it and compile it, following the ingest guide (kf_read ref "guide:ingest")${added.kind === 'video' ? ' and, for a recording with a screen, the video guide (kf_read ref "guide:video")' : ''}.`,
      );
      return { text: lines.join('\n') };
    },
  },
  {
    name: 'kf_check',
    description:
      'Checks the whole library: frontmatter, links, citations, quotations against the source text, principles and their evidence, source maps and sizes. Rebuilds generated parts (topic and principle lists, index, search). With commit set to a message and no errors, records the change in log.md and commits it to git. With only and no commit, checks just those, changing nothing.',
    inputSchema: {
      type: 'object',
      properties: {
        commit: str('A message, such as "ingest: The Wood Kiln Handbook". Its first line goes in log.md, and lines after a blank line become the commit\'s body. Home session only.'),
        only: {
          type: 'array',
          items: { type: 'string' },
          description:
            "With commit: the paths to commit, when another session has unfinished pages; errors outside them don't stop it. Without commit: what to check; full paths reach notes and drafts outside the library.",
        },
        warnings: { type: 'boolean', description: 'Set false to list errors only.' },
        sources: { type: 'boolean', description: 'Set true to list every source, not just unfinished ones.' },
      },
    },
    run: async args => {
      const config = loadConfig();
      const home = isHome(config) || process.env.KNOW_FU_WRITE_ANYWHERE === '1';
      const newer = newerEngine();
      const files = args.commit ? [] : (Array.isArray(args.only) ? args.only : args.only ? [args.only] : []).map(String).filter(f => f.trim());
      // Named files without a commit: read-only, so no lock, nothing rebuilt and no index or vector sync.
      if (files.length) return { text: checkFiles(config.library, files, { warnings: args.warnings !== false }) + (newer ? `\n\n${newer}` : '') };
      if (args.commit) requireHome(config, 'Committing');
      const only = pathsOf(args.only);
      const work = async () => {
        const report = checkLibrary(config.library, { fix: home });
        let embedded = '';
        let questions = '';
        if (home) {
          const lib = loadLibrary(config.library);
          // Read without the network: what this change does to open questions, so the step that weighs them
          // isn't forgotten after a compaction drops the guide. Only what the change itself wrote is asked about.
          // Absence lines the change writes go on the same line, since the same command weighs them.
          try {
            let absences = { lines: 0, pages: 0 };
            try {
              absences = absenceTally(lib, only);
            } catch {}
            const notice = questionNotice(lib, only, absences);
            if (notice.line) questions = `\n${notice.line}`;
            for (const q of notice.unlinked)
              report.warnings.push({ level: 'warn', code: 'question', file: q.file, message: `the open question "${q.text.length > 90 ? q.text.slice(0, 87) + '…' : q.text}" names no principle or note. Say which it bears on with a link, so new evidence there brings it back to be weighed.` });
          } catch {}
          // The other steps a lead drops after a compaction, read from the same change: each line only when its step
          // looks undone, and the two judged over a finished stretch of work only with a commit.
          try {
            const due = dueLines(lib, { only, commit: !!args.commit, absences: false });
            if (due.length) questions += `\n${due.join('\n')}`;
          } catch {}
          syncIndex(lib);
          try {
            const synced = await syncVectors(lib, config);
            if (synced) embedded = `\n- semantic search: ${synced.total} principles, notes and topics embedded${synced.embedded ? ` (${synced.embedded} new or changed)` : ''}`;
          } catch (error: any) {
            embedded = `\n- semantic search: not updated (${error.message})`;
          }
        }
        let text = formatReport(report, { warnings: args.warnings !== false, sources: args.sources === true }) + embedded + questions + (newer ? `\n\n${newer}` : '');
        if (!args.commit) return { text };
        // A commit that names its files answers for those files. What another session is still writing can't stop it.
        const stopping = only ? report.errors.filter(e => only.some(o => e.file === o || e.file.startsWith(o + '/'))) : report.errors;
        if (stopping.length) {
          text += only
            ? `\n\nNot committed: ${stopping.length === 1 ? '1 error is' : `${stopping.length} errors are`} in what you named. Fix ${stopping.length === 1 ? 'it' : 'them'} first.`
            : '\n\nNot committed: fix the errors first. If every one is in a page another session is still writing, commit your own pages alone: kf_check with commit and only, the files or folders that are yours.';
          return { text };
        }
        // A closed question leaves the page, so the commit that removes it says so, by its opening words.
        let changes = '';
        try {
          changes = questionChanges(loadLibrary(config.library), only);
        } catch {}
        const message = String(args.commit).trimEnd();
        const result = commitLibrary(config.library, changes ? `${message}\n\n${changes}` : message, only);
        text += `\n\n${result}.`;
        if (changes && result.startsWith('committed')) text += `\n${changes}`;
        if (only && result.startsWith('committed')) {
          const left = spawnSync('git', ['status', '--porcelain'], { cwd: config.library, encoding: 'utf8' }).stdout.split('\n').filter(Boolean).length;
          const elsewhere = report.errors.length;
          if (left || elsewhere)
            text += ` Left as they were: ${[left && `${left} other changed ${left === 1 ? 'file' : 'files'}, uncommitted`, elsewhere && `${elsewhere} ${elsewhere === 1 ? 'error' : 'errors'} outside what you named`].filter(Boolean).join(', and ')}.`;
        }
        return { text };
      };
      return home ? withLock(config, 'checking', work) : work();
    },
  },
  {
    name: 'kf_inbox',
    description: "Save something worth keeping from any project into the library's inbox: a result, a correction, an idea, a worked answer. A home session later weaves it into a note or an idea.",
    inputSchema: { type: 'object', required: ['title', 'body'], properties: { title: str('A short title.'), body: str('The text, in Markdown. Say where it came from and what it rests on.'), topic: str('The topic it belongs to, if known.') } },
    run: args => ({ text: saveInbox(loadConfig(), args) }),
  },
  {
    name: 'kf_pin',
    description: 'Pin a topic to a project folder, so sessions there start with its principles in context and can use Know Fu without invoking the skill. With no topic, lists pins. Only on the owner\'s request.',
    inputSchema: { type: 'object', properties: { topic: str('A topic path.'), project: str('The project folder. Defaults to this session\'s.'), remove: { type: 'boolean', description: 'Unpin the topic, or everything for the project when no topic is given.' } } },
    run: args => ({ text: pin(loadConfig(), args) }),
  },
];

export async function runTool(name: string, args: Record<string, any>): Promise<ToolResult> {
  const tool = TOOLS.find(t => t.name === name);
  if (!tool) fail('NOT_FOUND', `No tool named ${name}.`);
  return tool.run(args ?? {});
}
