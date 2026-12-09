// Registering a source: keep or point at the original, extract its text into citable units, and write the
// source page the agent fills in as it reads.
import fs from 'node:fs';
import path from 'node:path';
import type { Config } from './config.ts';
import { assemble, captionCues, chunkPlan, extract, findTool, isMedia, isVideo, pdfPageExhibit, pdfPageImage, pdfText, timeUnits } from './extract.ts';
import { download, isLink, linkInfo } from './links.ts';
import type { Runner } from './links.ts';
import { repeatNote, repeatShares } from './repeats.ts';
import { cropPicture, frameImage, frameSecond, loadTrack, mapScreen, parseBox, screenFor } from './frames.ts';
import { formatFrontmatter, asList, asText } from './frontmatter.ts';
import { isRetired, loadLibrary, originalPath, resolveLoc, section, splitSections, unitText, unitLabel } from './library.ts';
import type { Library, Source } from './library.ts';
import { countWords, exists, fail, fileSha, formatTime, isInside, isSlug, parseTime, readText, slugify, today, writeJson, writeText } from './util.ts';

export type AddOptions = {
  file: string;
  title?: string;
  id?: string;
  key?: string;
  kind?: string;
  authors?: string[];
  year?: string;
  /** Sources that share an origin (a book and its author's talk on the same material) share a family, and count once as support. */
  family?: string;
  url?: string;
  max_cost?: number;
  /** For a recording: the topic it belongs to. The topic's vocabulary is sent to the transcriber as key terms. */
  topic?: string;
  /** For a recording: names and terms of art it uses, sent to the transcriber as key terms. */
  terms?: string[];
  fetcher?: typeof fetch;
  /** Stands in for yt-dlp in tests. */
  ytdlp?: Runner;
};

/**
 * The words a topic uses in its own way: the terms under its Vocabulary heading, and the keywords on the topic and
 * its notes. A transcriber told these terms hears them (measured on one trading lesson: three of four jargon errors
 * in a chunk were fixed), so each recording added to a topic is transcribed better than the one before.
 */
export function topicTerms(lib: Library, topicPath: string): string[] {
  const topic = lib.topics.find(t => t.path === topicPath.replace(/^\/+|\/+$/g, ''));
  if (!topic) fail('NOT_FOUND', `No topic "${topicPath}". Topics: ${lib.topics.map(t => t.path).join(', ') || 'none yet'}. Leave topic out for a recording on a new subject, and pass its terms in "terms".`);
  const vocabulary = [...(section(topic.sections, 'Vocabulary')?.raw ?? '').matchAll(/^\s*[-*]\s+\*\*(.+?)\*\*/gm)].flatMap(m => m[1].replace(/[:.]\s*$/, '').split(/\s+\/\s+/));
  const keywords = [topic, ...lib.notes.filter(a => a.topic === topic.path && !isRetired(a))].flatMap(doc => asList(doc.fm.keywords));
  return [...vocabulary, ...keywords];
}

const SKIP = new Set(['a', 'an', 'the', 'of', 'and', 'to', 'in', 'for', 'with', 'on', 'by', 'at', 'from']);

function deriveKey(title: string, taken: Set<string>): string {
  const words = title
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(w => w && !SKIP.has(w.toLowerCase()));
  let base = words
    .slice(0, 5)
    .map(w => w[0].toUpperCase())
    .join('');
  if (base.length < 2) base = (words[0] ?? 'SRC').slice(0, 3).toUpperCase().padEnd(2, 'X');
  if (!/^[A-Z]/.test(base)) base = 'S' + base;
  let key = base;
  for (let n = 2; taken.has(key); n++) key = `${base}${n}`;
  return key;
}

export const SOURCE_KINDS = ['book', 'paper', 'article', 'video', 'audio', 'course', 'transcript', 'notes', 'other'];

/**
 * A registration in progress holds a reservation for its id, for its file's hash and, for a link, for the video, so
 * a second registration of the same thing stops at once instead of transcribing (and paying for) it again. Each is
 * a file under .knowfu/adding that names the process holding it, so one left by a process that died is cleared.
 */
function reserve(config: Config, name: string, what: string): () => void {
  const dir = path.join(config.library, '.knowfu', 'adding');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.reserved`);
  for (let attempt = 0; ; attempt++) {
    try {
      fs.writeFileSync(file, JSON.stringify({ pid: process.pid, started: new Date().toISOString(), what }), { flag: 'wx' });
      return () => fs.rmSync(file, { force: true });
    } catch (error: any) {
      if (error?.code !== 'EEXIST') throw error;
      if (attempt < 2 && stale(file)) {
        fs.rmSync(file, { force: true });
        continue;
      }
      let started = 'a moment ago';
      try {
        started = JSON.parse(readText(file)).started ?? started;
      } catch {}
      fail('EXISTS', `${what} is already being added, by a registration that started ${started}. Wait for it to finish. If no registration is running, delete ${file} and add it again.`);
    }
  }
}

/** Longer than any registration runs. A process id can be reused, so a live process alone doesn't prove a reservation is held. */
const RESERVATION_HOURS = 6;

/**
 * A reservation whose process has gone, or that is older than any registration runs, is left over. One that can't be
 * read yet is being written: the file exists a moment before its contents do.
 */
function stale(file: string): boolean {
  let holder: { pid?: number; started?: string };
  try {
    holder = JSON.parse(readText(file));
  } catch {
    const made = fs.statSync(file, { throwIfNoEntry: false });
    return !made || Date.now() - made.mtimeMs > 60_000;
  }
  const started = Date.parse(holder.started ?? '');
  if (!holder.pid || !Number.isFinite(started)) return true;
  return !alive(holder.pid) || Date.now() - started > RESERVATION_HOURS * 3_600_000;
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error: any) {
    return error?.code === 'EPERM';
  }
}

/** What finishSource needs: the extraction, built in a folder outside sources/, and the facts the source page records. */
export type Prepared = {
  options: AddOptions;
  staging: string;
  id: string;
  title: string;
  kind: string;
  file: string;
  sha: string;
  copied: boolean;
  units: ReturnType<typeof assemble>['units'];
  extracted: Awaited<ReturnType<typeof extract>>;
  frames: number;
  sheets: number;
  fetched: { dir: string; captions?: string } | null;
  release: () => void;
};

/** Registers a source: prepareSource, then finishSource. A caller that shares the library holds its write lock for finishSource only. */
export async function addSource(config: Config, options: AddOptions) {
  return finishSource(config, await prepareSource(config, options));
}

/**
 * The slow part of registering: fetching a link, transcribing, mapping a video's screen, extracting a document. It
 * writes only into .knowfu, so it runs without the library's write lock, and other work (a check, keeping an
 * exhibit, another registration) goes on meanwhile. Before 0.15 the lock was held throughout, a minute or more
 * per recording, and parallel registrations failed with BUSY.
 */
export async function prepareSource(config: Config, options: AddOptions): Promise<Prepared> {
  const releases: (() => void)[] = [];
  const release = () => releases.splice(0).forEach(r => r());
  try {
    return await prepare(config, options, releases, release);
  } catch (error) {
    release();
    throw error;
  }
}

async function prepare(config: Config, options: AddOptions, releases: (() => void)[], release: () => void): Promise<Prepared> {
  const lib = loadLibrary(config.library);
  // A link is fetched first, and from there on it is a file like any other.
  let fetched: { dir: string; captions?: string } | null = null;
  if (isLink(options.file)) {
    const link = options.file.trim();
    const info = linkInfo(config, link, options.ytdlp);
    const had = lib.sources.find(s => [link, info.url].includes(asText(s.fm.url)));
    if (had) fail('EXISTS', `This link is already in the library as ${had.id} (${had.key}).`);
    releases.push(reserve(config, `link-${slugify(info.id) || 'video'}`, `The video at ${info.url}`));
    // Ask about the money before fetching anything, from the length the page reports.
    const t = config.transcription;
    if (!t?.endpoint || !t.model) fail('NOT_CONFIGURED', 'A video link is transcribed after it is fetched, and no transcription API is set. Add a "transcription" block to ~/.know-fu/config.json (the setup guide has a worked example).');
    const cost = (chunkPlan(info.duration).reduce((sum, c) => sum + (c.end - c.start), 0) / 60) * (t.cost_per_minute ?? 0);
    if (options.max_cost === undefined || cost > options.max_cost)
      fail(
        'SPEND_NOT_APPROVED',
        `"${info.title}" runs ${formatTime(info.duration)}. Transcribing it is estimated at ${t.cost_per_minute !== undefined ? `${cost.toFixed(2)} ${t.currency ?? 'USD'}` : 'an unknown cost (set transcription.cost_per_minute)'} with ${t.model}. Ask the owner, then call again with max_cost set to the amount they approve. Nothing has been downloaded.`,
      );
    const downloads = path.join(config.library, '.knowfu', 'downloads', slugify(info.id) || 'video');
    const got = download(config, info, downloads, findTool(config, 'ffmpeg'), options.ytdlp);
    fetched = { dir: downloads, captions: got.captions };
    // A channel name isn't a surname, so a fetched video's folder is named from its title alone.
    const named = slugify((options.title ?? info.title).split(/[:—–(|]/)[0]).split('-').slice(0, 7).join('-');
    options = { ...options, file: got.file, id: options.id ?? (named || undefined), title: options.title ?? info.title, authors: options.authors ?? (info.uploader ? [info.uploader] : undefined), year: options.year ?? (info.date.slice(0, 4) || undefined), url: options.url ?? info.url };
  }
  const file = path.resolve(options.file);
  if (!exists(file) || !fs.statSync(file).isFile()) fail('NOT_FOUND', `No file at ${file}.`);
  const title = (options.title ?? path.basename(file, path.extname(file)).replace(/[._]+/g, ' ')).trim();
  const surname = options.authors?.[0]?.trim().split(/\s+/).at(-1) ?? '';
  // The folder name comes from the author and the title up to any subtitle, so it stays short enough to type in a link.
  const id = options.id ? options.id : slugify(`${surname} ${title.split(/[:—–(]/)[0]}`).split('-').slice(0, 7).join('-');
  if (!isSlug(id)) fail('INVALID', `A source id is lower-case words joined by hyphens; got "${id}".`);
  const sha = fileSha(file);
  // Checked now so a mistake costs nothing, and again in finishSource, where it counts.
  settled(lib, { id, sha, key: options.key });
  const kind = options.kind ?? (isMedia(file) ? (isVideo(file) ? 'video' : 'audio') : /\.(srt|vtt)$/i.test(file) ? 'transcript' : 'book');
  if (!SOURCE_KINDS.includes(kind)) fail('INVALID', `kind is one of ${SOURCE_KINDS.join(', ')}; got "${kind}".`);
  releases.push(reserve(config, `id-${id}`, `A source named "${id}"`));
  releases.push(reserve(config, `sha-${sha.slice(0, 16)}`, `This file (${path.basename(file)})`));

  // Built outside sources/ and moved in at the end, so a failed extraction never leaves half a source behind, and a
  // check that runs meanwhile sees nothing unfinished.
  const staging = path.join(config.library, '.knowfu', 'adding', id);
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  releases.push(() => fs.rmSync(staging, { recursive: true, force: true }));
  // The caller's own terms go first: if a provider takes only so many, those are the ones named for this recording.
  const terms = isMedia(file) ? [...(options.terms ?? []), ...(options.topic ? topicTerms(lib, options.topic) : [])] : [];
  const extracted = await extract(config, file, { workDir: path.join(config.library, '.knowfu', 'transcribe', sha.slice(0, 16)), maxCost: options.max_cost, fetcher: options.fetcher, terms });
  if (!extracted.units.length) fail('EXTRACTION_FAILED', `No text came out of ${file}.`);
  const { text, units } = assemble(extracted);
  if (!isMedia(file)) {
    // Only the document is copied in. Pictures it names stay beside the file the owner gave, so say they exist.
    const named = namedPictures(file, text);
    if (named.length)
      extracted.notes.push(
        `The text names ${named.length} picture ${named.length === 1 ? 'file' : 'files'} beside it (${named.slice(0, 6).join(', ')}${named.length > 6 ? ', …' : ''}), which stay where they are. Open the ones the text leans on, and keep each one a claim relies on with kf_source action "keep": ref, loc (the place that discusses it) and file (its full path).`,
      );
  }
  // A source that repeats one the library holds is said to at once, before anyone reads it. Within the family only:
  // a repeat comes from the same origin, and a family of 98 sources is compared in about a tenth of a second. A
  // recording is compared after it is transcribed, so this saves the reading and not the transcription.
  const family = familyOf(options, id);
  const repeated = repeatNote(repeatShares(text, lib.sources.filter(s => asText(s.fm.family) === family)), family);
  if (repeated) extracted.notes.push(repeated);
  writeText(path.join(staging, 'text.txt'), text);
  writeJson(path.join(staging, 'units.json'), units);
  // A recording on the owner's drive stays where it is: the library records where, and the hash proves which
  // file it was. Copying it doubled the space every video took. A document is small and its folder is often
  // cleared after ingest, so it is copied. A fetched video has no other home, so it is kept.
  const copied = !!fetched || !isMedia(file);
  if (copied) {
    fs.mkdirSync(path.join(staging, 'original'), { recursive: true });
    fs.copyFileSync(file, path.join(staging, 'original', path.basename(file)));
  }
  if (fetched?.captions) {
    // The page's own captions are a second hearing of the same words, made by someone else's model or by a person.
    const cues = captionCues(readText(fetched.captions));
    if (cues.length) {
      writeText(path.join(staging, 'captions.txt'), assemble(timeUnits(cues, 'page captions')).text);
      extracted.notes.push("The page's own captions are saved beside the transcript as captions.txt. Where a word in the transcript is in doubt, read the same minute there.");
    }
  }
  let frames = 0;
  let sheets = 0;
  if (isVideo(file)) {
    try {
      const track = mapScreen(config, file, path.join(staging, 'frames'));
      frames = track.candidates.length;
      sheets = track.sheets.length;
    } catch (error: any) {
      // The transcript is still worth having when the picture can't be mapped; frames can be asked for by time.
      extracted.notes.push(`The screen map wasn't made (${String(error?.message ?? error).slice(0, 200)}), so there are no filmstrips for this recording.`);
    }
  }
  return { options, staging, id, title, kind, file, sha, copied, units, extracted, frames, sheets, fetched, release };
}

/**
 * Picture files a document's text names that are really on the drive beside it: a Markdown image, a path in
 * backticks, or a bare path. Returned as the text wrote them.
 */
export function namedPictures(file: string, text: string): string[] {
  const ext = '\\.(?:png|jpe?g|webp|gif)';
  const forms = [new RegExp('\\]\\(\\s*<?([^)>\\n]+?' + ext + ')>?(?:\\s+"[^"\\n]*")?\\s*\\)', 'gi'), new RegExp('`([^`\\n]+?' + ext + ')`', 'gi'), new RegExp('(?<![\\w/\\\\.-])([\\w./\\\\-]+' + ext + ')(?![\\w-])', 'gi')];
  // Keyed by the file each resolves to, so one picture named two ways is listed once.
  const found = new Map<string, string>();
  for (const form of forms)
    for (const m of text.matchAll(form)) {
      const named = m[1].trim();
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(named)) continue;
      let to = named;
      try {
        to = decodeURI(named);
      } catch {}
      const full = path.resolve(path.dirname(file), to);
      if (!found.has(full) && exists(full) && fs.statSync(full).isFile()) found.set(full, named);
    }
  return [...found.values()];
}

/** One teacher's lessons share an origin, so by default they share a family and count once as support. */
function familyOf(options: AddOptions, id: string): string {
  return options.family ?? (slugify(options.authors?.[0] ?? '') || id);
}

/** Refuses an id, a file or a key the library already holds. */
function settled(lib: Library, want: { id: string; sha: string; key?: string }) {
  const taken = new Set([...lib.notes.map(a => a.slug), ...lib.ideas.map(i => i.slug), ...lib.sources.map(s => s.id)]);
  if (taken.has(want.id)) fail('EXISTS', `"${want.id}" is already used in this library. Pass a different id, or see the existing source with kf_read.`);
  const same = lib.sources.find(s => asText(s.fm.sha256) === want.sha);
  if (same) fail('EXISTS', `This exact file is already in the library as ${same.id} (${same.key}).`);
  // No key, or an empty one, means the key is derived from the title when the source moves in.
  if (!want.key) return;
  const key = want.key.toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,11}$/.test(key)) fail('INVALID', `A citation key is 2 to 12 capitals and digits starting with a letter; got "${want.key}".`);
  if (lib.sources.some(s => s.key === key)) fail('EXISTS', `The citation key ${key} is already used by another source. Pass a different key.`);
}

/** Drops a prepared source that won't be finished. A transcription stays saved, so registering it again costs nothing. */
export function abandonSource(prepared: Prepared) {
  prepared.release();
}

/**
 * Moves a prepared source into the library: settles its key against the library as it is now (a registration that
 * finished meanwhile may have taken the one this title derives), writes its page and moves its folder in. Fast,
 * so a caller that shares the library holds the write lock for this part only.
 */
export function finishSource(config: Config, prepared: Prepared) {
  const { options, staging, id, title, kind, file, sha, copied, units, extracted, frames, sheets, fetched } = prepared;
  try {
    const lib = loadLibrary(config.library);
    settled(lib, { id, sha, key: options.key });
    const key = options.key ? options.key.toUpperCase() : deriveKey(title, new Set(lib.sources.map(s => s.key)));
    const dir = path.join(config.library, 'sources', id);
    const words = units.reduce((sum, u) => sum + u.words, 0);
    const noun = units[0].kind === 'page' ? 'pages' : units[0].kind === 'section' ? 'sections' : 'time units';
    const flagged = (flag: string) => units.filter(u => u.flags.includes(flag)).map(u => u.loc);
    const visual = units.filter(u => u.flags.some(f => ['sparse', 'glyphs', 'figure', 'numeric', 'ocr'].includes(f))).map(u => u.loc);
    const fm = formatFrontmatter({
      type: 'source',
      title,
      key,
      kind,
      authors: options.authors ?? [],
      year: options.year,
      family: familyOf(options, id),
      url: options.url,
      added: today(),
      status: 'registered',
      original: copied ? `original/${path.basename(file)}` : file,
      sha256: sha,
      extractor: extracted.extractor,
      units: `${units.length} ${noun}`,
      words: String(words),
    });
    const range = units[0].kind === 'time' ? `${unitLabel(units[0]).split('-')[0]}-${unitLabel(units.at(-1)!).split('-')[1]}` : `${units[0].loc}-${units.at(-1)!.n}`;
    const body = [
      `# ${title}`,
      '',
      '## About',
      '',
      'TODO: one short paragraph. Who made this, what it sets out to do, and how far to trust it (what kind of evidence it rests on).',
      '',
      '## Map',
      '',
      `TODO: one "### Part or chapter title [${units[0].kind === 'page' ? 'p.A-B' : units[0].kind === 'section' ? 's.A-B' : 'mm:ss-mm:ss'}]" heading per stretch of the source, in order, covering ${range}. Under each, one line saying what the stretch covers, so a later session can find where the source deals with something.`,
      '',
      '## What it changed',
      '',
      'TODO: after compiling. Which principles it added, strengthened, sharpened, qualified or disputed, which notes are new and which were revised, and what it leaves open.',
      '',
    ].join('\n');
    writeText(path.join(staging, 'source.md'), fm + '\n' + body);
    // A version before 0.15 built a source beside its own folder, and one that stopped left that behind. Cleared
    // here, under the write lock, because a 0.14 registration holds the lock for as long as its folder exists.
    fs.rmSync(path.join(config.library, 'sources', id + '.adding'), { recursive: true, force: true });
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    fs.renameSync(staging, dir);
    if (fetched) fs.rmSync(fetched.dir, { recursive: true, force: true });
    prepared.release();
    return {
      id,
      key,
      kind,
      folder: dir,
      units: units.length,
      unit_kind: units[0].kind,
      words,
      extractor: extracted.extractor,
      original: copied ? 'copied into the library' : `left in place at ${file}`,
      frames,
      sheets,
      blank: flagged('blank').length,
      worth_viewing: visual,
      notes: extracted.notes,
      text_file: path.join(dir, 'text.txt'),
      cite_as: `[${key} ${units[0].loc}]`,
    };
  } catch (error) {
    prepared.release();
    throw error;
  }
}

export function findSource(lib: Library, ref: string): Source {
  const source = lib.sources.find(s => s.id === ref) ?? lib.sources.find(s => s.key === ref.toUpperCase());
  if (!source) fail('NOT_FOUND', `No source "${ref}". Sources: ${lib.sources.map(s => `${s.key} (${s.id})`).join(', ') || 'none yet'}.`);
  return source;
}

/** Source text for a locator ("p.67-70", "s.3", "12:30-15:00"), with a marker line before each unit. */
export function readUnits(source: Source, loc: string, maxChars = 24000): string {
  const range = resolveLoc(source, loc, { pastEnd: true });
  if (!range) {
    const first = source.units[0];
    const last = source.units.at(-1);
    fail('NOT_FOUND', `${source.key} has no "${loc}". It runs from ${first ? unitLabel(first) : '?'} to ${last ? unitLabel(last) : '?'} (${source.units.length} units).`);
  }
  const [from, to] = range;
  const parts: string[] = [];
  // A range asked past the last line gets what there is, and says so, so the reader doesn't ask again for more.
  const asked = /-(\d{1,2}:\d{2}(?::\d{2})?)$/.exec(loc)?.[1];
  const closing = source.units[to];
  const endsAt = closing.end ?? closing.n;
  const short = asked !== undefined && closing.kind === 'time' && to === source.units.length - 1 && parseTime(asked)! > endsAt;
  let size = 0;
  let end = from;
  // One call returns about 6,000 tokens at most, which also fits under a shell's inline output limit.
  // A longer span comes back in pieces, each saying where to continue.
  for (let i = from; i <= to; i++) {
    const unit = source.units[i];
    const flags = unit.flags.filter(f => !f.startsWith('title:'));
    const part = `===== ${source.key} ${unitLabel(unit)}${flags.length ? `  (${flags.join(', ')})` : ''} =====\n${unitText(source, i)}`;
    if (parts.length && size + part.length > maxChars) break;
    parts.push(part);
    size += part.length;
    end = i;
  }
  if (end < to) {
    const next = source.units[end + 1];
    const last = source.units[to];
    const rest = next.kind === 'time' ? `${unitLabel(next).split('-')[0]}-${unitLabel(last).split('-')[1]}` : `${next.loc}-${last.n}`;
    parts.push(`(stopped at ${unitLabel(source.units[end])} to keep this reply readable; continue with loc "${rest}")`);
  }
  if (short && end === to) parts.push(`(${source.key} ends at ${formatTime(endsAt)}, before the ${asked} asked for: this is all of it.)`);
  // A reader of the text is told which pictures are kept for it: nobody asks for a picture they don't know is there.
  const pictures = picturesAt(source, from, end);
  if (pictures.length) parts.push(`(Pictures kept for this stretch: ${pictures.map(p => `${p.file} at ${p.loc}`).join('; ')}. kf_read with view "image" and that loc shows them.)`);
  return parts.join('\n\n');
}

function originalFile(source: Source): string {
  const file = originalPath(source);
  if (!file || !exists(file))
    fail('NOT_FOUND', `The original file for ${source.key} isn't at ${file || '(not recorded)'}. If it moved, kf_source action "relink" with file set to the folder it is in now finds it by its hash.`);
  return file;
}

export type Relinked = { key: string; id: string; from: string; to: string; freed: number };

/**
 * Points sources at their recordings in a folder on the owner's drive, found by the hash each source page records.
 * It mends a source whose recording moved, and it frees a recording copied into the library before 0.12.4: once
 * the outside file is proven to hold the same bytes, the copy is deleted. Documents stay copied.
 */
export function relinkSources(config: Config, folder: string, options: { dryRun?: boolean } = {}): { relinked: Relinked[]; missing: string[]; scanned: number } {
  const root = path.resolve(folder);
  if (!exists(root) || !fs.statSync(root).isDirectory()) fail('NOT_FOUND', `No folder at ${root}.`);
  const lib = loadLibrary(config.library);
  const wanted = lib.sources.filter(s => {
    const file = originalPath(s);
    if (!file || !asText(s.fm.sha256) || !isMedia(file) || asText(s.fm.url)) return false;
    return !exists(file) || isInside(file, s.dir);
  });
  // Hashing every file under a big folder takes minutes, so a file is hashed only when its size matches a wanted one.
  const sizes = new Map<number, Source[]>();
  for (const s of wanted) {
    const file = originalPath(s);
    const size = exists(file) ? fs.statSync(file).size : -1;
    sizes.set(size, [...(sizes.get(size) ?? []), s]);
  }
  const bySha = new Map(wanted.map(s => [asText(s.fm.sha256), s]));
  const found = new Map<Source, string>();
  let scanned = 0;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!isInside(full, config.library)) walk(full);
        continue;
      }
      if (!entry.isFile() || !isMedia(full)) continue;
      scanned++;
      const size = fs.statSync(full).size;
      // A source whose recording is gone has no size to match on, so its candidates are hashed too.
      if (!sizes.has(size) && !sizes.has(-1)) continue;
      const source = bySha.get(fileSha(full));
      if (source && !found.has(source)) found.set(source, full);
    }
  };
  walk(root);
  const relinked: Relinked[] = [];
  for (const [source, to] of found) {
    const from = originalPath(source);
    const copy = exists(from) && isInside(from, source.dir);
    const freed = copy ? fs.statSync(from).size : 0;
    relinked.push({ key: source.key, id: source.id, from, to, freed });
    if (options.dryRun) continue;
    const page = path.join(source.dir, 'source.md');
    const text = readText(page);
    const line = /^original:.*$/m;
    writeText(page, text.replace(line, `original: ${JSON.stringify(to)}`));
    if (copy) {
      fs.rmSync(from);
      const dir = path.dirname(from);
      if (exists(dir) && !fs.readdirSync(dir).length) fs.rmdirSync(dir);
    }
  }
  return { relinked, missing: wanted.filter(s => !found.has(s)).map(s => `${s.key} (${s.id})`), scanned };
}

export type View = 'image' | 'layout' | 'screen' | 'filmstrip';
export type Viewed = { text?: string; paths?: string[] };

const framesDir = (source: Source) => path.join(source.dir, 'frames');
const exhibitsDir = (source: Source) => path.join(source.dir, 'exhibits');

/** A frame the owner's library kept is served from where it was kept, so it outlives the video file. */
function frameFor(config: Config, source: Source, file: string, seconds: number, box?: [number, number, number, number]): string {
  if (!box && exists(exhibitsDir(source))) {
    const kept = fs.readdirSync(exhibitsDir(source)).find(f => !/-c[\d-]+\.jpg$/.test(f) && frameSecond(f) === Math.round(seconds * 10) / 10);
    if (kept) return path.join(exhibitsDir(source), kept);
  }
  return frameImage(config, file, seconds, framesDir(source), box);
}

/** The transcript line that holds a moment: its text, the time it starts and the time the next line starts. */
function sentenceAt(source: Source, seconds: number): { from: number; to: number; text: string } {
  const lines: { at: number; text: string }[] = [];
  source.units.forEach((unit, i) => {
    if (unit.kind !== 'time') return;
    for (const line of unitText(source, i).split('\n')) {
      const m = /^\[(\d{1,2}(?::\d{2}){1,2})\]\s*(.*)$/.exec(line);
      const at = m ? parseTime(m[1]) : null;
      if (m && at !== null) lines.push({ at, text: m[2] });
    }
  });
  if (!lines.length) return { from: seconds, to: seconds + 10, text: '' };
  let i = lines.findLastIndex(l => l.at <= seconds);
  if (i < 0) i = 0;
  // The text carries when a sentence starts, not when it ends. Speech runs near two and a half words a second,
  // and a drawing often lands a moment after the words, so the sentence's stretch is its length plus three seconds,
  // and never past the start of the next one. A silence afterwards belongs to no sentence.
  const spoken = countWords(lines[i].text) / 2.5 + 3;
  return { from: lines[i].at, to: Math.min(lines[i + 1]?.at ?? Infinity, lines[i].at + spoken), text: lines[i].text };
}

/**
 * A page image, a layout-preserving text reading of a page, or what a video showed: for when the plain text
 * isn't enough. For a video: "image" is one frame at the second named (with `box`, a crop from the original
 * frame); "screen" is the settled picture for the sentence at that time; "filmstrip" is a sheet of the moments
 * the screen changed.
 */
export function viewUnit(config: Config, source: Source, loc: string | undefined, view: View, box?: string): Viewed {
  const recorded = originalPath(source);
  if (view === 'image' && !/\.pdf$/i.test(recorded) && !isVideo(recorded)) {
    // A source with no pages or frames of its own can still hold pictures kept from their own files.
    const range = resolveLoc(source, loc ?? '');
    const kept = range ? picturesAt(source, range[0], range[1]) : [];
    const which = kept.length === 1 ? 'the picture' : `the ${kept.length} pictures`;
    if (kept.length && box) {
      // A dense chart misreads at full size, so a region can be cut at the picture's own resolution. It goes in the
      // frames folder, a cache, as a video's crops do; a crop a page shows is kept with action "keep".
      const cut = parseBox(box);
      const crop = (p: KeptPicture) => cropPicture(config, path.join(exhibitsDir(source), p.file), path.join(framesDir(source), `${p.file.replace(/\.\w+$/, '')}-c${cut.map(v => Math.round(v * 10)).join('-')}.png`), cut);
      fs.mkdirSync(framesDir(source), { recursive: true });
      return { text: `${source.key} ${loc}: the region ${cut.join(',')} (percent: left, top, width, height) of ${which} kept there (${kept.map(p => p.file).join(', ')}), cut at full resolution`, paths: kept.map(crop) };
    }
    if (kept.length) return { text: `${source.key} ${loc}: ${which} kept there (${kept.map(p => p.file).join(', ')}). Add box "x,y,w,h" in percent for a region at full resolution.`, paths: kept.map(p => path.join(exhibitsDir(source), p.file)) };
    const all = keptPictures(source);
    fail('NOT_FOUND', `${source.key} is ${path.extname(recorded) || 'a file'} with no page images or frames, and no picture is kept at "${loc ?? ''}". ${all.length ? `Pictures are kept at ${[...new Set(all.map(p => p.loc))].join(', ')}.` : 'It has no kept pictures.'}`);
  }
  const file = originalFile(source);
  const isPdf = /\.pdf$/i.test(file);
  if (isPdf) {
    const m = /^p\.(\d+)$/.exec(loc ?? '');
    if (!m) fail('INVALID', `Name one page, like "p.112"; got "${loc ?? ''}".`);
    const page = Number(m[1]);
    if (!source.units.some(u => u.kind === 'page' && u.n === page)) fail('NOT_FOUND', `${source.key} has no page ${page}.`);
    if (view === 'layout') return { text: pdfText(config, file, { layout: true, first: page, last: page }).join('\n') };
    return { text: `${source.key} p.${page}`, paths: [pdfPageImage(config, file, page, path.join(source.dir, 'pages'))] };
  }
  if (!isVideo(file)) fail('UNSUPPORTED', `${source.key} is ${path.extname(file) || 'a file'} with no page images or frames to view.`);
  const track = loadTrack(framesDir(source));
  if (view === 'filmstrip') {
    if (!track?.sheets.length) fail('NOT_FOUND', `${source.key} has no filmstrips. Ask for a frame by time with view "image", or the screen for a sentence with view "screen".`);
    const span = (s: { times: number[] }) => `${formatTime(s.times[0])}-${formatTime(s.times.at(-1)!)}`;
    if (!loc)
      return {
        text: [`${source.key}: ${track.candidates.length} moments where the screen changed and settled, on ${track.sheets.length} sheets. loc "1" to "${track.sheets.length}" returns one sheet with the time of each thumbnail.`, ...track.sheets.map((s, i) => `- sheet ${i + 1}: ${span(s)} (${s.times.length} frames)`)].join('\n'),
        // A short recording's sheets come back together; a long one's are asked for by number, so they don't all load at once.
        paths: track.sheets.length <= 6 ? track.sheets.map(s => path.join(framesDir(source), s.file)) : undefined,
      };
    const asTime = parseTime(loc);
    const index = /^\d+$/.test(loc) ? Number(loc) - 1 : asTime === null ? -1 : Math.max(0, track.sheets.findLastIndex(s => s.times[0] <= asTime));
    const sheet = track.sheets[index];
    if (!sheet) fail('NOT_FOUND', `${source.key} has sheets 1 to ${track.sheets.length}; got "${loc}".`);
    const rows: string[] = [];
    for (let i = 0; i < sheet.times.length; i += 4) rows.push(sheet.times.slice(i, i + 4).map(formatTime).join('  '));
    return {
      text: `${source.key} filmstrip ${index + 1} of ${track.sheets.length}, ${span(sheet)}. Thumbnails left to right, top to bottom${track.stamped ? ', each with its time burned in' : ''}:\n${rows.join('\n')}\nThese are small: open one at reading size with view "image" and its time, or view "screen" for the sentence spoken then.`,
      paths: [path.join(framesDir(source), sheet.file)],
    };
  }
  const seconds = parseTime(loc ?? '');
  if (seconds === null) fail('INVALID', `Name a moment, like "12:34"; got "${loc ?? ''}".`);
  if (view === 'screen') {
    const said = sentenceAt(source, seconds);
    if (!track) return { text: `${source.key} ${formatTime(seconds)} (no screen map, so this is the frame at that second)\n"${said.text}"`, paths: [frameFor(config, source, file, seconds)] };
    const shot = screenFor(track, said.from, said.to);
    const times = shot.before === undefined ? [shot.after] : [shot.before, shot.after];
    return {
      text:
        `${source.key} [${formatTime(said.from)}] "${said.text}"\n` +
        (shot.before === undefined ? `The screen held still through this sentence. Frame at ${formatTime(shot.after)}.` : `The screen changed as this was said. First frame: ${formatTime(shot.before)}, before. Second frame: ${formatTime(shot.after)}, settled after.`),
      paths: times.map(t => frameFor(config, source, file, t)),
    };
  }
  const cut = box ? parseBox(box) : undefined;
  return { text: `${source.key} ${formatTime(seconds)}${cut ? `, the region ${cut.join(',')} (percent: left, top, width, height), cut from the original frame` : ''}`, paths: [frameFor(config, source, file, seconds, cut)] };
}

/**
 * Keeps a frame the write-up relies on: a copy in the source's exhibits folder, which is never cleared. The frames
 * folder is a cache, and a video file stays on the owner's drive outside the library, so a kept frame is the only
 * picture sure to be there later.
 */
export function keepExhibit(config: Config, source: Source, loc: string, box?: string, picture?: { file: string; name?: string }): string {
  const cut = box ? parseBox(box) : undefined;
  let target: string;
  // A picture kept from its own file needs no original: the file is the picture.
  const file = picture ? '' : originalFile(source);
  if (picture) {
    target = keepPicture(config, source, loc, picture.file, picture.name, cut);
  } else if (/\.pdf$/i.test(file)) {
    // A figure on a page is kept so a note can show it; the page cache can be cleared, an exhibit never is.
    const m = /^p\.(\d+)$/.exec(loc.trim());
    if (!m) fail('INVALID', `Name the page to keep, like "p.112"; got "${loc}".`);
    const page = Number(m[1]);
    if (!source.units.some(u => u.kind === 'page' && u.n === page)) fail('NOT_FOUND', `${source.key} has no page ${page}.`);
    const whole = pdfPageExhibit(config, file, page, exhibitsDir(source));
    target = cut ? pdfPageExhibit(config, file, page, exhibitsDir(source), cut) : whole;
  } else {
    if (!isVideo(file)) fail('UNSUPPORTED', `${source.key} is ${path.extname(file) || 'a file'} with no pages or frames to keep.`);
    const seconds = parseTime(loc);
    if (seconds === null) fail('INVALID', `Name the moment to keep, like "12:34"; got "${loc}".`);
    fs.mkdirSync(exhibitsDir(source), { recursive: true });
    const keep = (made: string) => {
      const to = path.join(exhibitsDir(source), path.basename(made));
      if (!exists(to)) fs.copyFileSync(made, to);
      return to;
    };
    // A crop is kept with the frame it was cut from, so the detail can always be seen in its place.
    const whole = keep(frameImage(config, file, seconds, framesDir(source)));
    target = cut ? keep(frameImage(config, file, seconds, framesDir(source), cut)) : whole;
  }
  // A library made before exhibits existed doesn't leave them out of git yet.
  const ignore = path.join(config.library, '.gitignore');
  const line = 'sources/*/exhibits/';
  if (exists(ignore) && !fs.readFileSync(ignore, 'utf8').split(/\r?\n/).includes(line)) fs.appendFileSync(ignore, `${line}\n`);
  return target;
}

/** One record under a source page's "## Exhibits": what its heading names, and the crop its "- **Crop:**" line gives. */
export type ExhibitRecord = { heading: string; line: number; time?: number; page?: number; picture?: string; box?: string };

/**
 * The exhibit records a source page holds. A heading starts with what it records: a moment ("12:36"), a page
 * ("p.112") or a picture kept from its own file ("s0003-name.png"), as the checker reads it. A record may carry a
 * "- **Crop:** x,y,w,h" line, the region of the frame that shows the point; by 10 December agents had written one
 * under 512 of the owner's 1,468 records, never two, so the crop is kept with the frame.
 */
export function exhibitRecords(source: Source): ExhibitRecord[] {
  const block = section(source.sections, 'Exhibits');
  if (!block) return [];
  return splitSections(block.raw, block.line + 1, 3).map(record => {
    const first = record.title.split(/\s+/)[0] ?? '';
    const crop = /^\s*[-*]\s+\*\*Crop:\*\*\s*(\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?)/m.exec(record.raw)?.[1].replace(/\s+/g, '');
    const out: ExhibitRecord = { heading: record.title, line: record.line, ...(crop ? { box: crop } : {}) };
    const page = /^p\.(\d+)$/.exec(first);
    if (page) return { ...out, page: Number(page[1]) };
    if (PICTURE_EXT.test(first)) return { ...out, picture: first };
    const at = parseTime(first);
    return at === null ? out : { ...out, time: at };
  });
}

export type RecordKept = { record: ExhibitRecord; outcome: 'kept' | 'already kept' | 'problem'; detail: string };

/**
 * Keeps every frame, page and picture crop the exhibit records on a source page name, so a writer who has written the
 * records needs one call and not one per record. A frame or page already kept is left as it is and its video or PDF
 * isn't opened, so a second run after the original has moved still reports the source in full.
 */
export function keepRecords(config: Config, source: Source): RecordKept[] {
  const out: RecordKept[] = [];
  const has = (name: string) => exists(path.join(exhibitsDir(source), name));
  for (const record of exhibitRecords(source)) {
    try {
      const cut = record.box ? parseBox(record.box) : undefined;
      const crop = cut ? `-c${cut.map(v => Math.round(v * 10)).join('-')}` : '';
      if (record.picture) {
        // A picture kept from its own file was kept before its record could be headed with its name. What may be
        // missing is the crop the record asks for, cut from the kept copy.
        if (!has(record.picture)) {
          out.push({ record, outcome: 'problem', detail: `no kept picture named ${record.picture}. Keep it again with source keep ${source.key} <loc> --file <its image file>, which gives the name to head the record with.` });
          continue;
        }
        const target = record.picture.replace(/\.\w+$/, '') + crop + '.png';
        if (!cut || has(target)) {
          out.push({ record, outcome: 'already kept', detail: cut ? target : record.picture });
          continue;
        }
        cropPicture(config, path.join(exhibitsDir(source), record.picture), path.join(exhibitsDir(source), target), cut);
        out.push({ record, outcome: 'kept', detail: target });
        continue;
      }
      if (record.page === undefined && record.time === undefined) {
        out.push({ record, outcome: 'problem', detail: 'the heading starts with no time, page or picture file, so there is nothing to keep. Write it as "### 12:36 What the frame shows" or "### p.112 What the figure shows".' });
        continue;
      }
      const stem = record.page !== undefined ? `p${String(record.page).padStart(4, '0')}` : `t${String(Math.round(record.time! * 10)).padStart(7, '0')}`;
      const ext = record.page !== undefined ? '.png' : '.jpg';
      const target = stem + crop + ext;
      if (has(stem + ext) && has(target)) {
        out.push({ record, outcome: 'already kept', detail: target });
        continue;
      }
      const loc = record.page !== undefined ? `p.${record.page}` : formatTime(record.time!);
      const kept = keepExhibit(config, source, loc, record.box);
      out.push({ record, outcome: 'kept', detail: path.basename(kept) });
    } catch (error: any) {
      out.push({ record, outcome: 'problem', detail: `${error?.code ? `${error.code}: ` : ''}${error?.message ?? error}` });
    }
  }
  return out;
}

/** The picture formats a Markdown viewer shows and a model can be sent. */
const PICTURE_EXT = /\.(png|jpe?g|webp|gif)$/i;
/** How a crop's name ends: "-c" and its box in tenths of a percent. A frame's and a page's crops end the same way. */
const CROP = /(?:^|-)c\d+(?:-\d+)*$/;
/** A picture kept from a file: the place it belongs to (p0012, s0003 or t0007540), then its own short name. */
const PICTURE_NAME = /^([pst])(\d+)-([a-z0-9]+(?:-[a-z0-9]+)*)\.(?:png|jpe?g|webp|gif)$/;

/**
 * What a picture file is, read from its first bytes and given as the extension it should carry, or '' when it is
 * none of the formats. A file's name can't be trusted for this: on the owner's first set of charts kept this way,
 * 20 of 25 were named .webp and were PNG or JPEG inside, and a picture sent to a model under the wrong type is refused.
 */
function pictureKind(file: string): string {
  const head = Buffer.alloc(12);
  const fd = fs.openSync(file, 'r');
  try {
    fs.readSync(fd, head, 0, 12, 0);
  } finally {
    fs.closeSync(fd);
  }
  const starts = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return '.png';
  if (starts(0xff, 0xd8, 0xff)) return '.jpg';
  if (head.toString('latin1', 0, 4) === 'GIF8') return '.gif';
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') return '.webp';
  return '';
}

/**
 * Keeps a picture that came with a source as its own file: a chart beside a Markdown file, a figure saved out of a
 * web page. It is copied as it is, under a name that starts with the place in the source that discusses it, so the
 * picture can always be traced to a source and a place the way a kept frame or page can.
 */
function keepPicture(config: Config, source: Source, loc: string, file: string, name: string | undefined, cut?: [number, number, number, number]): string {
  const from = path.resolve(file);
  if (!exists(from) || !fs.statSync(from).isFile()) fail('NOT_FOUND', `No file at ${from}.`);
  const kind = pictureKind(from);
  if (!kind) fail('UNSUPPORTED', `${path.basename(from)} isn't a PNG, JPEG, WebP or GIF, going by its first bytes. A picture kept from a file is one of those.`);
  // The kept copy is named for what the file is, so a viewer and a model are told the right type.
  const named = path.extname(from).toLowerCase();
  const ext = named === kind || (kind === '.jpg' && named === '.jpeg') ? named : kind;
  const place = loc.trim();
  const range = place.includes('-') ? null : resolveLoc(source, place);
  if (!range) {
    const first = source.units[0];
    fail('INVALID', `Name the one place in ${source.key} that discusses this picture, like "${first?.kind === 'time' ? formatTime(first.n) : (first?.loc ?? 's.1')}"; got "${loc}". ${source.key} runs from ${first ? unitLabel(first) : '?'} to ${source.units.length ? unitLabel(source.units.at(-1)!) : '?'}.`);
  }
  const unit = source.units[range[0]];
  // A time keeps the second that was named, as a kept frame does, and not the start of the two-minute unit it falls in.
  const stem = unit.kind === 'time' ? `t${String(Math.round(parseTime(place)! * 10)).padStart(7, '0')}` : `${unit.kind === 'page' ? 'p' : 's'}${String(unit.n).padStart(4, '0')}`;
  const short = slugify(name ?? path.basename(from, path.extname(from)));
  if (!short) fail('INVALID', `Give the picture a short name in "name", like "weekly-range-chart": nothing usable is left of "${name ?? path.basename(from)}".`);
  if (CROP.test(short)) fail('INVALID', `The name "${short}" ends the way a crop's file name does ("c" and digits). Pass another in "name".`);
  const dir = exhibitsDir(source);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `${stem}-${short}${ext}`);
  if (!exists(target)) fs.copyFileSync(from, target);
  else if (fileSha(target) !== fileSha(from)) fail('EXISTS', `${source.key} already keeps a different picture as ${path.basename(target)}. Pass another "name".`);
  // A crop is kept with the picture it was cut from, so the detail can always be seen in its place.
  return cut ? cropPicture(config, target, path.join(dir, `${stem}-${short}-c${cut.map(v => Math.round(v * 10)).join('-')}.png`), cut) : target;
}

export type KeptPicture = { file: string; loc: string; crops: string[] };

/** Pictures kept from their own files, each with the place its name carries and any crops cut from it. */
export function keptPictures(source: Source): KeptPicture[] {
  if (!exists(exhibitsDir(source))) return [];
  const files = fs.readdirSync(exhibitsDir(source));
  const out: KeptPicture[] = [];
  for (const file of files) {
    const m = PICTURE_NAME.exec(file);
    if (!m || CROP.test(m[3])) continue;
    const n = Number(m[2]);
    const stem = file.slice(0, file.length - path.extname(file).length);
    out.push({ file, loc: m[1] === 't' ? formatTime(n / 10) : `${m[1]}.${n}`, crops: files.filter(f => f.startsWith(`${stem}-c`) && CROP.test(f.slice(stem.length + 1, -4)) && f.endsWith('.png')) });
  }
  return out;
}

/** Files in the exhibits folder that no keep made: nothing says where in the source they belong. */
export function strayExhibits(source: Source): string[] {
  if (!exists(exhibitsDir(source))) return [];
  const pictures = keptPictures(source);
  const known = new Set(pictures.flatMap(p => [p.file, ...p.crops]));
  return fs.readdirSync(exhibitsDir(source)).filter(f => PICTURE_EXT.test(f) && !known.has(f) && frameSecond(f) === null && !/^p\d{4,}(?:-c[\d-]+)?\.png$/.test(f));
}

/** The kept pictures that belong to a stretch of the source, by unit index. */
function picturesAt(source: Source, from: number, to: number): KeptPicture[] {
  return keptPictures(source).filter(p => {
    const at = resolveLoc(source, p.loc);
    return !!at && at[0] >= from && at[0] <= to;
  });
}

/**
 * The line that shows a kept exhibit in a note or a principle. Both sit four folders below the library root, so one
 * relative path serves either, and a relative Markdown image renders in Obsidian, in an editor's preview and on GitHub.
 */
export function embedLine(source: Source, exhibit: string): string {
  return `![what it shows, in a sentence](../../../../sources/${source.id}/exhibits/${path.basename(exhibit)})`;
}

/** Pages of a document kept as exhibits. */
export function keptPages(source: Source): number[] {
  if (!exists(exhibitsDir(source))) return [];
  return fs
    .readdirSync(exhibitsDir(source))
    .map(f => /^p(\d{4,})(?:-c[\d-]+)?\.png$/.exec(f))
    .filter((m): m is RegExpExecArray => !!m)
    .map(m => Number(m[1]));
}

/** Seconds of every frame that was opened or kept for a source: what a reader actually looked at. */
export function framesLooked(source: Source): number[] {
  const out: number[] = [];
  for (const dir of [framesDir(source), exhibitsDir(source)]) {
    if (!exists(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const at = frameSecond(f);
      if (at !== null) out.push(at);
    }
  }
  return out;
}

export function keptExhibits(source: Source): number[] {
  if (!exists(exhibitsDir(source))) return [];
  return fs.readdirSync(exhibitsDir(source)).map(frameSecond).filter((t): t is number => t !== null);
}

export function screenTrack(source: Source) {
  return loadTrack(framesDir(source));
}
