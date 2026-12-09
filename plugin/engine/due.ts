// What is due before a commit: lines on the check's reply about the change in front of it.
//
// A lead drops a step most often when the guide that asks for it was read before a compaction and not since: in the
// December 2026 ingests the domain page, the pictures and the reread of a principle that gained a second teacher were
// each left undone across whole runs. The check's reply is read at the moment the step is due, so each step that can
// be seen in the change gets one line there. A line never blocks, and it prints only when its step looks undone in
// this change: a line that fires when nothing is wrong teaches the reader to skip all of them. Each condition was
// replayed over the owner's library history before it shipped (CHANGELOG, 0.20.0).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { absencesIn, isPage } from './absence.ts';
import { asText } from './frontmatter.ts';
import { evidenceKeys, familyOf, sourceByKey, sourceName, topicSourceKeys, WIKILINK } from './library.ts';
import type { Doc, Library, Principle, Source } from './library.ts';
import { changedFiles, git, keysIn, under } from './questions.ts';
import { keptExhibits, keptPages, keptPictures } from './sources.ts';
import { exists, parseTime } from './util.ts';

/** Files as the last commit has them, by library path; null for a file the commit doesn't hold. */
export type Head = (rel: string) => string | null;

/**
 * A reader of the last commit's files that fetches the ones named in one call to git, since an ingest's commit can
 * change hundreds of pages and a call each costs tens of milliseconds on Windows. A path not named is fetched alone.
 */
export function headReader(root: string, rels: string[]): Head {
  const known = new Map<string, string | null>();
  const wanted = [...new Set(rels)].filter(r => !/[\n\r]/.test(r));
  if (wanted.length) {
    const run = spawnSync('git', ['cat-file', '--batch'], { cwd: root, input: wanted.map(r => `HEAD:${r}`).join('\n') + '\n', maxBuffer: 1 << 30 });
    const out: Buffer = run.status === 0 ? run.stdout : Buffer.alloc(0);
    let at = 0;
    for (const rel of wanted) {
      const eol = out.indexOf(0x0a, at);
      if (eol < 0) break;
      const head = out.subarray(at, eol).toString('utf8');
      at = eol + 1;
      const blob = /^[0-9a-f]+ blob (\d+)$/.exec(head);
      if (!blob) {
        known.set(rel, null);
        continue;
      }
      const size = Number(blob[1]);
      known.set(rel, out.subarray(at, at + size).toString('utf8').replace(/\r\n?/g, '\n'));
      at += size + 1;
    }
  }
  return rel => {
    if (!known.has(rel)) {
      const run = git(root, ['show', `HEAD:${rel}`]);
      known.set(rel, run.ok ? run.out.replace(/\r\n?/g, '\n') : null);
    }
    return known.get(rel)!;
  };
}

const familiesOf = (lib: Library, keys: Iterable<string>) => new Set([...keys].map(k => sourceByKey(lib, k)).filter((s): s is Source => !!s).map(familyOf));

/**
 * A teacher, for the domain page: a family of more than one source. A paper's authors are a family of one, and the
 * owner's ai-agents page, built from a reading list of 119 papers, names none of them and shouldn't.
 */
const isTeacher = (lib: Library, family: string) => family !== 'owner' && lib.sources.filter(s => familyOf(s) === family).length > 1;

export type DomainGap = { domain: string; page: string; topics: string[]; teachers: { family: string; name: string; topics: string[] }[] };

/**
 * Domains whose page this change leaves behind: the change adds a topic, or brings a teacher's first source into a
 * topic, and neither touches the domain's DOMAIN.md nor finds the topic or the teacher already named there.
 */
export function domainGaps(lib: Library, changed: string[], head: Head = headReader(lib.root, changed)): DomainGap[] {
  const gaps = new Map<string, DomainGap>();
  const gap = (domain: string) => {
    if (!gaps.has(domain)) gaps.set(domain, { domain, page: `knowledge/${domain}/DOMAIN.md`, topics: [], teachers: [] });
    return gaps.get(domain)!;
  };
  for (const topic of lib.topics) {
    const dir = `knowledge/${topic.path}`;
    const touched = changed.filter(f => under(f, [dir]));
    if (!touched.length) continue;
    // New to the domain: no topic page at the last commit, or a page and nothing under it. Registering a course's
    // lessons once committed five empty topics, and the ingest that filled them days later is where they arrived.
    const pages = [...topic.principles, ...lib.notes.filter(n => n.topic === topic.path)];
    const fresh = head(`${dir}/TOPIC.md`) === null || (pages.length > 0 && pages.every(p => touched.includes(p.rel) && head(p.rel) === null));
    if (fresh) gap(topic.domain).topics.push(topic.path);
    // The teachers the topic rested on at the last commit: each changed page as it was, each other page as it is.
    const before = new Set<string>();
    if (!fresh)
      for (const page of pages) {
        const text = touched.includes(page.rel) ? head(page.rel) : fs.readFileSync(page.file, 'utf8');
        for (const f of familiesOf(lib, keysIn(text, /\/notes\//.test(page.rel)) ?? [])) before.add(f);
      }
    for (const f of familiesOf(lib, topicSourceKeys(lib, topic))) {
      if (before.has(f) || !isTeacher(lib, f)) continue;
      const g = gap(topic.domain);
      const known = g.teachers.find(t => t.family === f);
      if (known) known.topics.push(topic.path);
      else g.teachers.push({ family: f, name: sourceName(lib.sources.find(s => familyOf(s) === f)!), topics: [topic.path] });
    }
  }
  const out: DomainGap[] = [];
  for (const g of gaps.values()) {
    if (changed.includes(g.page)) continue;
    const domain = lib.domains.find(d => d.name === g.domain);
    const text = domain && exists(domain.file) ? fs.readFileSync(domain.file, 'utf8') : '';
    const lower = text.toLowerCase();
    const links = new Set([...text.matchAll(new RegExp(WIKILINK.source, 'g'))].map(m => (m[1] ?? '').trim()));
    const named = (topicPath: string) => {
      const topic = lib.topics.find(t => t.path === topicPath);
      return links.has(topicPath) || links.has(topicPath.split('/')[1]) || lower.includes(topicPath) || (!!topic && lower.includes(asText(topic.fm.title).toLowerCase()));
    };
    const topics = g.topics.filter(t => !named(t));
    const teachers = g.teachers.filter(t => {
      const words = [t.family.replace(/[-_]+/g, ' '), ...lib.sources.filter(s => familyOf(s) === t.family).map(sourceName)].map(w => w.toLowerCase());
      return !words.some(w => w.length > 2 && lower.includes(w));
    });
    if (topics.length || teachers.length) out.push({ ...g, topics, teachers });
  }
  return out;
}

/** The absence lines on the lines this change writes or rewrites, in principles and notes. */
export function changedAbsences(lib: Library, changed: string[], head: Head = headReader(lib.root, changed)): { rel: string; line: number; sentence: string }[] {
  const out: { rel: string; line: number; sentence: string }[] = [];
  for (const rel of changed) {
    if (!isPage(rel)) continue;
    const file = path.join(lib.root, rel);
    if (!exists(file)) continue;
    const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
    const old = new Set((head(rel) ?? '').split('\n').map(l => l.trim()));
    const lines = text.split('\n');
    for (const a of absencesIn(text)) if (!old.has(lines[a.line - 1].trim())) out.push({ rel, ...a });
  }
  return out;
}

/** Whether a citation names a moment, a page or a place that the source keeps as an exhibit. */
function citesKept(source: Source, loc: string, cache: Map<string, { times: number[]; pages: number[]; places: string[] }>): boolean {
  if (!cache.has(source.key)) cache.set(source.key, { times: keptExhibits(source), pages: keptPages(source), places: keptPictures(source).map(p => p.loc) });
  const kept = cache.get(source.key)!;
  const [a, b] = loc.split('-');
  const from = parseTime(a);
  if (from !== null) {
    const to = b ? (parseTime(b) ?? from) : from;
    return kept.times.some(t => t >= from - 1 && t <= to + 1) || kept.places.some(p => {
      const at = parseTime(p);
      return at !== null && at >= from - 1 && at <= to + 1;
    });
  }
  const numbered = /^(p|s)\.(\d+)(?:-(\d+))?$/.exec(loc);
  if (!numbered) return false;
  const [lo, hi] = [Number(numbered[2]), Number(numbered[3] ?? numbered[2])];
  if (numbered[1] === 'p' && kept.pages.some(p => p >= lo && p <= hi)) return true;
  return kept.places.some(p => {
    const m = /^(p|s)\.(\d+)$/.exec(p);
    return !!m && m[1] === numbered[1] && Number(m[2]) >= lo && Number(m[2]) <= hi;
  });
}

export type PictureGap = { pages: string[]; kept: number };

/**
 * The pages this change writes cite kept frames, pages or pictures, and none of them shows one. Asked of the change
 * as a whole: a change that shows one picture has weighed the rule, and the guide leaves which to show to judgment.
 */
export function pictureGap(lib: Library, changed: string[]): PictureGap | null {
  const docs: Doc[] = [...lib.topics.flatMap(t => t.principles), ...lib.notes].filter(d => changed.includes(d.rel));
  if (!docs.length || docs.some(d => d.images.length)) return null;
  const cache = new Map<string, { times: number[]; pages: number[]; places: string[] }>();
  const pages: string[] = [];
  const kept = new Set<string>();
  for (const doc of docs) {
    let cites = false;
    for (const c of doc.cites) {
      const source = sourceByKey(lib, c.key);
      if (source && citesKept(source, c.loc, cache)) {
        cites = true;
        kept.add(`${c.key} ${c.loc}`);
      }
    }
    if (cites) pages.push(doc.rel);
  }
  return pages.length ? { pages, kept: kept.size } : null;
}

/** A principle file's text above "## Evidence", without the date it was last updated: what a reread would change. */
function aboveEvidence(text: string): string {
  const cut = text.search(/^## Evidence\s*$/m);
  return (cut < 0 ? text : text.slice(0, cut))
    .replace(/^updated:.*$/m, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Principles this change gives their first evidence from another teacher while leaving every line above
 * "## Evidence" as it was, the date aside. A second teacher is when a principle's statement, Why, Breaks when and
 * Merit are most likely to be wrong for want of a reread.
 */
export function unreadTeachers(lib: Library, changed: string[], head: Head = headReader(lib.root, changed)): { principle: Principle; families: string[] }[] {
  const out: { principle: Principle; families: string[] }[] = [];
  for (const topic of lib.topics)
    for (const p of topic.principles) {
      if (!changed.includes(p.rel)) continue;
      const then = head(p.rel);
      if (then === null) continue;
      const before = familiesOf(lib, keysIn(then, false) ?? []);
      if (!before.size) continue;
      // A teacher, as for the domain page: a fifth paper implying an ai-agents principle is not the second voice the
      // reread is for, and its four replayed cases were never followed by a rewrite.
      const gained = [...familiesOf(lib, evidenceKeys(p))].filter(f => !before.has(f) && isTeacher(lib, f));
      if (!gained.length) continue;
      if (aboveEvidence(then) === aboveEvidence(fs.readFileSync(p.file, 'utf8').replace(/\r\n?/g, '\n'))) out.push({ principle: p, families: gained });
    }
  return out;
}

const list = (items: string[], max = 6) => (items.length <= max ? items.join(', ') : `${items.slice(0, max).join(', ')} and ${items.length - max} more`);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** How many absence lines the uncommitted change writes, and on how many pages, for the check's open-questions line. */
export function absenceTally(lib: Library, only?: string[]): { lines: number; pages: number } {
  const changed = changedFiles(lib.root).filter(f => (!only?.length || under(f, only)) && isPage(f));
  const found = changed.length ? changedAbsences(lib, changed) : [];
  return { lines: found.length, pages: new Set(found.map(a => a.rel)).size };
}

/**
 * The lines a check prints about what is due, for the uncommitted change (only `only`'s paths, when given). The
 * domain page and absence lines print on every check; pictures and the reread of a new teacher's principles print
 * with a commit only, since both are judged over a finished stretch of work.
 */
export function dueLines(lib: Library, options: { only?: string[]; commit?: boolean; absences?: boolean } = {}): string[] {
  const changed = changedFiles(lib.root).filter(f => !options.only?.length || under(f, options.only));
  if (!changed.some(f => f.startsWith('knowledge/'))) return [];
  const topics = new Set(changed.flatMap(f => /^knowledge\/[^/]+\/[^/]+\//.exec(f)?.[0] ?? []).map(dir => `${dir}TOPIC.md`));
  const head = headReader(lib.root, [...changed, ...topics]);
  const out: string[] = [];
  for (const g of domainGaps(lib, changed, head)) {
    const parts = [
      g.topics.length && `${g.topics.length === 1 ? 'the topic' : 'the topics'} ${list(g.topics)}`,
      g.teachers.length && `${list(g.teachers.map(t => `${t.name} (first source in ${list(t.topics, 3)})`))}`,
    ].filter(Boolean);
    out.push(`- domain page: this change brings ${parts.join(', and ')} into ${g.domain}, and ${g.page} doesn't name ${g.topics.length + g.teachers.length === 1 ? 'it' : 'them'}. Before the ingest's last commit, say there what each new topic answers and who each new teacher is.`);
  }
  const absences = options.absences === false ? [] : changedAbsences(lib, changed, head);
  if (absences.length)
    out.push(
      `- absence lines: this change writes ${plural(absences.length, 'sentence', 'sentences')} saying a source leaves something out, on ${plural(new Set(absences.map(a => a.rel)).size, 'page', 'pages')}. Before the ingest's last commit, \`cli.ts questions --weigh\` lists each with the pages that might show the source does say it.`,
    );
  if (!options.commit) return out;
  const pictures = pictureGap(lib, changed);
  if (pictures)
    out.push(
      `- pictures: ${plural(pictures.pages.length, 'page', 'pages')} in this commit ${pictures.pages.length === 1 ? 'cites' : 'cite'} ${plural(pictures.kept, 'kept exhibit', 'kept exhibits')} and none of the pages shows a picture. Where one explains what words can't, show it with the line kf_source "keep" gives; the format guide's "Pictures" says how.`,
    );
  const unread = unreadTeachers(lib, changed, head);
  if (unread.length) {
    const names = unread.map(u => `${u.principle.topic}#${u.principle.id}`);
    out.push(
      `- new teacher: ${plural(unread.length, 'principle', 'principles')} took first evidence from another teacher and kept every line above Evidence as it was: ${names.join(', ')}. Read each again with both teachers in hand, as the ingest guide's "The second source and after" asks, and rewrite what would change.`,
    );
  }
  return out;
}
