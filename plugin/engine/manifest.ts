// Registering many sources from one list: a course's lessons, a reading list's papers. Before 0.21 four ingest threads
// each wrote their own script to do this, and one long course needed five runs of it.
import path from 'node:path';
import type { Config } from './config.ts';
import { asText } from './frontmatter.ts';
import { isLink } from './links.ts';
import { loadLibrary, originalPath } from './library.ts';
import { isMedia } from './extract.ts';
import { exists, fail, fileSha, readText, samePath } from './util.ts';

/** What one source add takes, as a manifest entry gives it. */
export type ManifestEntry = {
  file: string;
  title?: string;
  authors?: string[];
  year?: string;
  kind?: string;
  id?: string;
  key?: string;
  family?: string;
  url?: string;
  max_cost?: number;
  topic?: string;
  terms?: string[];
};

const FIELDS = ['file', 'title', 'authors', 'year', 'kind', 'id', 'key', 'family', 'url', 'max_cost', 'topic', 'terms'];

export const MANIFEST_USAGE = `source add --manifest <file.json> registers the sources a JSON file lists, one after another:

  {
    "defaults": { "authors": ["Mara Venn"], "family": "mara-venn", "kind": "video", "terms": ["cone 9", "reduction"] },
    "sources": [
      { "file": "D:/Kiln course/01 Heat work.mp4", "title": "Kiln course 01: Heat work", "id": "venn-kiln-01-heat-work", "key": "KC01", "max_cost": 0.06 },
      { "file": "D:/Kiln course/02 Reduction.mp4", "title": "Kiln course 02: Reduction", "key": "KC02", "max_cost": 0.05, "terms": ["body reduction"] }
    ]
  }

Each entry takes what source add takes: file (a path, relative to the manifest's folder or full, or a video link), title,
authors, year, kind, id, key, family, url, max_cost, topic and terms. "defaults" fills what an entry leaves out, and its
terms are added to each entry's. A bare list of entries works too. Other fields are ignored and named once.

A recording needs its cost cap: max_cost on the entry, in "defaults", or --max-cost <amount> for every entry that has
none. Each entry is capped on its own, as a single source add is.

  --dry-run          list each entry, whether the library already holds it, and the caps; register nothing
  <key or id> …      after the file: register only these entries

An entry the library already holds (the same recording on the drive, link or file) is skipped, so running the same
manifest again carries on where the last run stopped. The run stops at the first SPEND_LIMIT, the transcription
provider refusing payment, because every later recording would be refused the same way.`;

/** Reads a manifest: its entries with "defaults" applied, and the field names it ignored. */
export function readManifest(file: string): { entries: ManifestEntry[]; ignored: string[] } {
  const full = path.resolve(file);
  if (!exists(full)) fail('NOT_FOUND', `No manifest at ${full}.\n\n${MANIFEST_USAGE}`);
  let raw: any;
  try {
    raw = JSON.parse(readText(full));
  } catch (error: any) {
    fail('INVALID', `${full} isn't valid JSON: ${error.message}\n\n${MANIFEST_USAGE}`);
  }
  const list: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.sources) ? raw.sources : fail('INVALID', `${full} has no "sources" list.\n\n${MANIFEST_USAGE}`);
  const defaults = Array.isArray(raw) ? {} : (raw.defaults ?? {});
  const ignored = new Set<string>();
  const listOf = (v: unknown): string[] | undefined =>
    v === undefined || v === null
      ? undefined
      : (Array.isArray(v) ? v.map(String) : String(v).split(';'))
          .map(s => s.trim())
          .filter(Boolean);
  const entries = list.map((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail('INVALID', `Entry ${i + 1} of ${full} isn't an object.`);
    for (const k of [...Object.keys(defaults), ...Object.keys(item)]) if (!FIELDS.includes(k)) ignored.add(k);
    const merged = { ...defaults, ...item };
    if (!merged.file) fail('INVALID', `Entry ${i + 1} of ${full} has no "file".`);
    const given = String(merged.file).trim();
    const terms = [...new Set([...(listOf(defaults.terms) ?? []), ...(listOf(item.terms) ?? [])])];
    const entry: ManifestEntry = { file: isLink(given) ? given : path.resolve(path.dirname(full), given) };
    for (const k of ['title', 'year', 'kind', 'id', 'key', 'family', 'url', 'topic'] as const) if (merged[k] !== undefined && merged[k] !== null && merged[k] !== '') entry[k] = String(merged[k]);
    const authors = listOf(merged.authors);
    if (authors) entry.authors = authors;
    if (terms.length) entry.terms = terms;
    if (merged.max_cost !== undefined) {
      const cap = Number(merged.max_cost);
      if (!Number.isFinite(cap) || cap < 0) fail('INVALID', `Entry ${i + 1} of ${full} has max_cost "${merged.max_cost}"; it is an amount, like 0.05.`);
      entry.max_cost = cap;
    }
    return entry;
  });
  return { entries, ignored: [...ignored] };
}

const label = (e: ManifestEntry) => e.key ?? e.id ?? (isLink(e.file) ? e.file : path.basename(e.file));

/**
 * The source a library already holds for an entry: by the link, by the recording's place on the drive, or by the
 * file's hash. A document is copied in, so its place says nothing and it is hashed, which is quick. A recording is
 * hashed only when the entry's id or key is taken, since hashing a long video takes seconds and source add hashes it
 * anyway before spending anything.
 */
function held(lib: ReturnType<typeof loadLibrary>, entry: ManifestEntry) {
  if (isLink(entry.file)) return lib.sources.find(s => asText(s.fm.url) === entry.file.trim());
  const placed = lib.sources.find(s => {
    const recorded = originalPath(s);
    return !!recorded && path.isAbsolute(asText(s.fm.original)) && samePath(recorded, entry.file);
  });
  if (placed || !exists(entry.file)) return placed;
  const named = lib.sources.some(s => s.id === entry.id || s.key === entry.key?.toUpperCase());
  if (isMedia(entry.file) && !named) return undefined;
  const sha = fileSha(entry.file);
  return lib.sources.find(s => asText(s.fm.sha256) === sha);
}

/**
 * Codes that would fail every later entry the same way, so the run stops at the first. A missing transcription
 * setting isn't one: it fails each recording before anything is spent, and the documents in the list still register.
 */
const STOPS = ['SPEND_LIMIT', 'NOT_HOME'];

export type ManifestRun = {
  maxCost?: number;
  only?: string[];
  dryRun?: boolean;
  /** Registers one entry and returns what source add prints. */
  add: (entry: ManifestEntry) => Promise<string>;
  /** Called with each entry's report as it finishes, so a long run shows its progress. */
  print?: (text: string) => void;
};

/** Registers a manifest's entries one at a time and returns the summary. */
export async function addManifest(config: Config, file: string, run: ManifestRun): Promise<string> {
  const { entries: all, ignored } = readManifest(file);
  const only = (run.only ?? []).map(s => s.trim().toLowerCase()).filter(Boolean);
  const entries = only.length ? all.filter(e => [e.key, e.id].some(v => v && only.includes(v.toLowerCase()))) : all;
  const unmatched = only.filter(o => !all.some(e => [e.key, e.id].some(v => v?.toLowerCase() === o)));
  if (unmatched.length) fail('NOT_FOUND', `The manifest has no entry with key or id ${unmatched.join(', ')}.`);
  const print = run.print ?? (() => {});
  const capOf = (e: ManifestEntry) => e.max_cost ?? run.maxCost;
  const registered: string[] = [];
  const skipped: string[] = [];
  const failed: string[] = [];
  let stopped = '';
  let left: string[] = [];
  // Read once, and again after each registration: on a library of 345 sources a read takes half a second.
  let lib = loadLibrary(config.library);
  for (let i = 0; i < entries.length; i++) {
    const entry = { ...entries[i], ...(capOf(entries[i]) !== undefined ? { max_cost: capOf(entries[i]) } : {}) };
    const name = label(entry);
    const head = `[${i + 1}/${entries.length}] ${name}`;
    const had = held(lib, entry);
    if (had) {
      skipped.push(name);
      print(`${head}: already in the library as ${had.key} (${had.id}).`);
      continue;
    }
    if (run.dryRun) {
      print(`${head}: would register ${entry.file}${entry.max_cost !== undefined ? `, capped at ${entry.max_cost}` : ''}.`);
      continue;
    }
    try {
      const text = await run.add(entry);
      registered.push(name);
      print(`${head}\n${text}\n`);
      lib = loadLibrary(config.library);
    } catch (error: any) {
      const message = `${error?.code ? `${error.code}: ` : ''}${error?.message ?? error}`;
      // The hash or the link matched a source already registered: the entry is done, under a path the page doesn't record.
      if (error?.code === 'EXISTS' && /^This (exact file|link) is already in the library/.test(error?.message ?? '')) {
        skipped.push(name);
        print(`${head}: ${error.message}`);
        continue;
      }
      failed.push(`${name}: ${message}`);
      print(`${head}: failed. ${message}`);
      if (STOPS.includes(error?.code)) {
        stopped = `${name}, on ${error.code}`;
        left = entries.slice(i + 1).map(label);
        break;
      }
    }
  }
  const caps = entries.filter(e => !skipped.includes(label(e))).map(capOf).filter((c): c is number => c !== undefined);
  const out = [
    run.dryRun
      ? `Manifest ${path.resolve(file)}: ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}, ${skipped.length} already in the library, ${entries.length - skipped.length} to register${caps.length ? `, caps adding up to ${caps.reduce((a, b) => a + b, 0).toFixed(3)}` : ''}. Nothing was registered.`
      : `Manifest ${path.resolve(file)}: ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}. Registered ${registered.length}, already in the library ${skipped.length}, failed ${failed.length}${left.length ? `, not tried ${left.length}` : ''}.`,
    ...failed.map(f => `- ${f}`),
  ];
  if (stopped) out.push(`Stopped at ${stopped}. Not tried: ${left.join(', ') || 'none'}. Once it is fixed, run the same command again: entries already registered are skipped.`);
  else if (failed.length && !run.dryRun) out.push('Run the same command again once these are fixed: entries already registered are skipped.');
  if (ignored.length) out.push(`Ignored fields: ${ignored.join(', ')}.`);
  return out.join('\n');
}
