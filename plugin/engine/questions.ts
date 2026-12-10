// Open questions, read fresh from the topic pages each time, and the pages that might now answer part of each.
//
// Nothing is stored per question: no id, no date, no status. A question is open by being listed under "## Open
// questions", git says when its line was written, and the principle it names says what it bears on. The engine's
// job is to shorten the search for what might answer it. Whether anything does is the reading agent's call.
//
// Measured on 9 December 2026 against 11 questions a session found partly answered by hand: most answers had
// landed in other topics, the question's own wording searched by meaning put the answering page among its 8
// nearest for 7 of 9 such cases, and no similarity score separated "answers part of it" from "is about the same
// thing". So the list is bounded by what is new, never by a score.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Config } from './config.ts';
import { nearestPages } from './embed.ts';
import { asList, asText, parseFrontmatter } from './frontmatter.ts';
import { CITE, WIKILINK, backing, isRetired, parseEvidenceHead, resolveLink, section, sourceByKey, sourceLabel, splitRestated, splitSections } from './library.ts';
import type { Library, Note, Principle, Topic } from './library.ts';
import { search } from './search.ts';
import { exists, fail, readText } from './util.ts';

/** How many of a question's nearest pages are weighed. 8 showed 10 of the 11 hand-found answers, 5 showed 9. */
export const NEAREST = 8;

export type Question = { topic: Topic; text: string; principles: Principle[]; notes: Note[] };

const UNCOMMITTED = /^0+$/;
export const rel = (lib: Library, file: string) => path.relative(lib.root, file).replace(/\\/g, '/');
export const under = (file: string, paths: string[]) => paths.some(p => file === p || file.startsWith(p.replace(/\/+$/, '') + '/'));

/** A topic path, a domain, or nothing for the whole library. */
function inScope(topic: Topic, scope?: string): boolean {
  if (!scope) return true;
  const s = scope.replace(/\/+$/, '');
  return topic.path === s || topic.domain === s;
}

/** Every bullet under "## Open questions", with the principles and notes it links. */
export function openQuestions(lib: Library, scope?: string): Question[] {
  const out: Question[] = [];
  for (const topic of lib.topics) {
    if (!inScope(topic, scope)) continue;
    const block = section(topic.sections, 'Open questions');
    if (!block) continue;
    for (const line of block.raw.split('\n')) {
      const m = /^\s*[-*]\s+(.+)$/.exec(line);
      if (!m) continue;
      const text = m[1].trim();
      const principles: Principle[] = [];
      const notes: Note[] = [];
      for (const link of text.matchAll(new RegExp(WIKILINK.source, 'g'))) {
        const target = resolveLink(lib, link[1] ?? '', link[2] ?? '', topic.path);
        if (target?.type === 'principle' && !principles.includes(target.principle)) principles.push(target.principle);
        if (target?.type === 'note' && !notes.includes(target.note)) notes.push(target.note);
      }
      out.push({ topic, text, principles, notes });
    }
  }
  return out;
}

/** The words to search with: links and citations say where a question sits, not what it asks. */
const queryOf = (q: Question) =>
  q.text
    .replace(new RegExp(WIKILINK.source, 'g'), ' ')
    .replace(new RegExp(CITE.source, 'g'), ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function git(root: string, args: string[]): { ok: boolean; out: string } {
  const run = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  return { ok: run.status === 0, out: run.stdout ?? '' };
}

/** The commit that last wrote each line of a file, by the line's text; all zeros for a line not committed yet. */
function blameOf(root: string, file: string, cache: Map<string, Map<string, string>>): Map<string, string> {
  if (cache.has(file)) return cache.get(file)!;
  const byText = new Map<string, string>();
  const run = git(root, ['blame', '--line-porcelain', '--', file]);
  let commit = '';
  for (const line of run.out.split('\n')) {
    const m = /^([0-9a-f]{40}) \d+ \d+/.exec(line);
    if (m) commit = m[1];
    else if (line.startsWith('\t')) byText.set(line.slice(1).replace(/^\s*[-*]\s+/, '').trim(), commit);
  }
  cache.set(file, byText);
  return byText;
}

/**
 * The sources a principle or a note rests on, read from its text: a principle's evidence headings and the sources
 * it lists as restating them, a note's `sources`. Null when there was no such file.
 */
export function keysIn(text: string | null, isNote: boolean): Set<string> | null {
  if (text === null) return null;
  if (isNote) return new Set(asList(parseFrontmatter(text).fm.sources));
  const keys = new Set<string>();
  const block = section(splitSections(text.replace(/\r\n?/g, '\n'), 1), 'Evidence');
  for (const entry of block ? splitSections(block.raw, block.line + 1, 3) : []) {
    const key = parseEvidenceHead(entry.title).key;
    if (key) keys.add(key);
    for (const restated of splitRestated(entry.text).restated) keys.add(restated);
  }
  return keys;
}

type Gain = { fresh: boolean; keys: string[] };

/** What a page holds now that it didn't at `base`: a new page, or sources it didn't rest on then. */
function gainedSince(lib: Library, file: string, base: string, cache: Map<string, Gain>): Gain {
  const id = `${base}:${file}`;
  if (cache.has(id)) return cache.get(id)!;
  const isNote = /\/notes\//.test(file);
  const then = git(lib.root, ['show', `${base}:${rel(lib, file)}`]);
  const before = keysIn(then.ok ? then.out : null, isNote);
  const now = keysIn(exists(file) ? readText(file) : null, isNote) ?? new Set<string>();
  const gain: Gain = before === null ? { fresh: true, keys: [] } : { fresh: false, keys: [...now].filter(k => !before.has(k)) };
  cache.set(id, gain);
  return gain;
}

type Page = { ref: string; file: string; title: string; about: string; principle?: Principle };

function pageOf(lib: Library, ref: string): Page | null {
  if (ref.includes('#')) {
    const [topicPath, id] = ref.split('#');
    const principle = lib.topics.find(t => t.path === topicPath)?.principles.find(p => p.id === id);
    return principle ? { ref, file: principle.file, title: principle.title, about: `${principle.summary} (${principle.support}; ${backing(lib, principle)})`, principle } : null;
  }
  const note = lib.notes.find(n => n.slug === ref && !isRetired(n));
  return note ? { ref, file: note.file, title: asText(note.fm.title) || ref, about: asText(note.fm.summary) } : null;
}

/** The first sentence of what a source brings to a principle, so a line can be ruled out without opening it. */
function entryOpening(principle: Principle, key: string): string {
  const entry = principle.evidence.find(e => e.key === key) ?? principle.evidence.find(e => e.restated.includes(key));
  const prose = (entry?.prose ?? '').replace(/\s+/g, ' ').trim();
  const first = /^(.{20,}?[.!?])(\s|$)/.exec(prose)?.[1] ?? prose;
  return first.length > 260 ? first.slice(0, 257) + '…' : first;
}

export type WeighOptions = { since?: string; scope?: string; only?: string[]; fetcher?: typeof fetch };

/**
 * The pairs to judge: a question, and a page that might now answer part of it. A pair is listed when the principle
 * the question names has gained a source since `since` (or since the question was written, if later); when a page
 * among its nearest by meaning is new or has gained a source in that time; or, for a question written since
 * `since`, its nearest pages whatever their age, since it was written without them in view. `only` keeps the
 * list to the pages and questions a session wrote, when another session's work is in the same library.
 */
export async function weighQuestions(lib: Library, config: Config, options: WeighOptions = {}): Promise<string> {
  const sinceRef = options.since ?? 'HEAD';
  const since = git(lib.root, ['rev-parse', '--verify', `${sinceRef}^{commit}`]).out.trim();
  if (!since) fail('INVALID', `"${sinceRef}" isn't a commit in the library's history. Give the commit from before the ingest began, or leave since out for the work not yet committed.`);
  const questions = openQuestions(lib, options.scope);
  const mine = (file: string) => !options.only?.length || under(rel(lib, file), options.only);
  const blames = new Map<string, Map<string, string>>();
  const gains = new Map<string, Gain>();
  const ancestry = new Map<string, boolean>();
  const before = (commit: string) => {
    if (!ancestry.has(commit)) ancestry.set(commit, git(lib.root, ['merge-base', '--is-ancestor', commit, since]).ok);
    return ancestry.get(commit)!;
  };

  // Nearest pages by meaning, or by words where no embedder is set up.
  const queries = questions.map(queryOf);
  const extra = 12;
  let ranked = await nearestPages(lib, config, queries, NEAREST + extra, options.fetcher).catch(() => null);
  const byWords = !ranked;
  if (!ranked) ranked = queries.map(query => search(lib, query, { tiers: ['principle', 'note'], limit: NEAREST + extra }).map(hit => ({ ref: hit.ref, sim: hit.score })));

  const printed = new Set<string>();
  // A page's title is its claim, and on a replay it was enough to pick the true pairs out; a summary on every line
  // doubled the list. A page that needs a closer look is opened.
  const describe = (page: Page) => {
    if (printed.has(page.ref)) return `${page.ref} (above)`;
    printed.add(page.ref);
    return `${page.ref}: ${page.title}`;
  };
  const shownEntries = new Set<string>();
  const out: string[] = [];
  const counts = { named: 0, near: 0, first: 0, questions: 0 };
  let lastTopic = '';
  questions.forEach((q, i) => {
    const commit = blameOf(lib.root, q.topic.file, blames).get(q.text) ?? '0';
    const committed = !UNCOMMITTED.test(commit);
    const born = !committed || !before(commit);
    const base = born && committed ? commit : since;
    const firstLook = born && mine(q.topic.file);
    const lines: string[] = [];
    for (const p of q.principles) {
      if (!mine(p.file)) continue;
      const gain = gainedSince(lib, p.file, base, gains);
      if (gain.fresh || !gain.keys.length) continue;
      for (const key of gain.keys) {
        const source = sourceByKey(lib, key);
        lines.push(`  - names ${p.id}, which gained ${source ? sourceLabel(source) : key}: ${entryOpening(p, key)}`);
        counts.named++;
      }
    }
    const skip = new Set([...q.principles.map(p => `${p.topic}#${p.id}`), ...q.notes.map(n => n.slug)]);
    const near = ranked![i]
      .map(r => pageOf(lib, r.ref))
      .filter((page): page is Page => !!page && !skip.has(page.ref))
      .slice(0, NEAREST);
    // A first look takes in the question's own topic too. Leaving it out was tried: it halved these pairs and lost two
    // of eleven known answers, and questions were found answered by pages already on their own topic when asked.
    for (const page of near) {
      const gain = mine(page.file) ? gainedSince(lib, page.file, base, gains) : { fresh: false, keys: [] };
      if (gain.fresh || gain.keys.length) {
        lines.push(`  - near, ${gain.fresh ? 'new' : `gained ${gain.keys.join(', ')}`}: ${describe(page)}`);
        // What the source brought, as a named principle's line gives it: a fresh reader ruled most pairs out on it.
        for (const key of page.principle ? gain.keys : []) {
          if (shownEntries.has(`${page.ref}|${key}`)) continue;
          shownEntries.add(`${page.ref}|${key}`);
          lines.push(`    - ${key}: ${entryOpening(page.principle!, key)}`);
        }
        counts.near++;
      } else if (firstLook) {
        lines.push(`  - near, first look: ${describe(page)}`);
        counts.first++;
      }
    }
    if (!lines.length) return;
    counts.questions++;
    if (q.topic.path !== lastTopic) out.push('', `## ${q.topic.path}`);
    lastTopic = q.topic.path;
    out.push(`- ${q.text}`, ...lines);
  });
  const span = sinceRef === 'HEAD' ? 'the work not yet committed' : `what changed since ${sinceRef} (${since.slice(0, 7)})`;
  if (!counts.questions) return `No open question${options.scope ? ` in ${options.scope}` : ''} has new evidence on or near it in ${span}, and none was written in it.`;
  return [
    `Open questions to weigh against ${span}${options.scope ? `, in ${options.scope}` : ''}: ${counts.questions} of ${questions.length} questions, ${counts.named} named, ${counts.near} near and ${counts.first} first-look pairs${byWords ? ' (nearest by words: no embedder is set up)' : ''}.`,
    'For each pair, leave the question, narrow it or close it, as the ingest guide says under "Open questions against new evidence". Most pairs are left alone.',
    'Key: "names P, which gained S" means the principle the question names has a new source, with the opening of what it brought. "near" is one of the pages nearest the question in meaning: "new" if it was written since, "gained S" if it has a new source since, "first look" if the question is new and the page is older than it, unchanged since. A page listed again is marked (above).',
    ...out,
  ].join('\n');
}

/** Every open question in the scope, grouped by topic, each with the principles it names as the topic page shows them. */
export function listQuestions(lib: Library, scope?: string): string {
  const questions = openQuestions(lib, scope);
  if (!questions.length) return `No open questions${scope ? ` in ${scope}` : ''}.`;
  const out: string[] = [`${questions.length} open ${questions.length === 1 ? 'question' : 'questions'}${scope ? ` in ${scope}` : ''}, on ${new Set(questions.map(q => q.topic.path)).size} topic pages.`];
  let lastTopic = '';
  for (const q of questions) {
    if (q.topic.path !== lastTopic) out.push('', `## ${q.topic.path}`);
    lastTopic = q.topic.path;
    out.push(`- ${q.text}`);
    for (const p of q.principles) out.push(`  - bears on ${p.topic === q.topic.path ? '' : p.topic}#${p.id}: ${p.support}; ${backing(lib, p)}`);
    if (!q.principles.length && !q.notes.length) out.push('  - names no principle or note');
  }
  return out.join('\n');
}

/** Files that differ from the last commit, staged or not, and files git doesn't track yet, from the library root. */
export function changedFiles(root: string): string[] {
  const tracked = git(root, ['diff', '--name-only', '-z', 'HEAD']).out.split('\0');
  const untracked = git(root, ['ls-files', '--others', '--exclude-standard', '-z']).out.split('\0');
  return [...new Set([...tracked, ...untracked].filter(Boolean))];
}

export type QuestionNotice = { line: string; unlinked: { file: string; text: string }[] };

/**
 * What a check says about questions in the work not yet committed, without the network: how many questions name a
 * principle that gained a source in it, and how many it wrote. Written questions that name nothing they bear on
 * come back apart, since a question with no link is never brought back by new evidence on its principle.
 *
 * `absences` counts the absence lines the change writes (due.ts). The weigh list takes both, so one line points at
 * it: a second line naming the same command on nearly every ingest commit would be read as noise.
 */
export function questionNotice(lib: Library, only?: string[], absences: { lines: number; pages: number } = { lines: 0, pages: 0 }): QuestionNotice {
  const changed = changedFiles(lib.root).filter(f => !only?.length || under(f, only));
  if (!changed.length) return { line: '', unlinked: [] };
  const touched = new Set(changed);
  const blames = new Map<string, Map<string, string>>();
  const gains = new Map<string, Gain>();
  let named = 0;
  let written = 0;
  const unlinked: { file: string; text: string }[] = [];
  for (const q of openQuestions(lib)) {
    const topicFile = rel(lib, q.topic.file);
    if (touched.has(topicFile) && UNCOMMITTED.test(blameOf(lib.root, q.topic.file, blames).get(q.text) ?? '0')) {
      written++;
      if (!q.principles.length && !q.notes.length) unlinked.push({ file: topicFile, text: q.text });
      continue;
    }
    if (q.principles.some(p => touched.has(rel(lib, p.file)) && gainedSince(lib, p.file, 'HEAD', gains).keys.length)) named++;
  }
  if (!named && !written && !absences.lines) return { line: '', unlinked };
  const parts = [
    named && `gives new evidence to principles that ${named} open ${named === 1 ? 'question names' : 'questions name'}`,
    written && `writes ${written} ${written === 1 ? 'question' : 'questions'}`,
    absences.lines && `writes ${absences.lines} absence ${absences.lines === 1 ? 'line' : 'lines'} (a sentence saying a source leaves something out) on ${absences.pages} ${absences.pages === 1 ? 'page' : 'pages'}`,
  ].filter(Boolean);
  const label = named || written ? (absences.lines ? 'open questions and absence lines' : 'open questions') : 'absence lines';
  const what = named || written ? 'the pages that might now answer part of it, near ones included' : 'the pages that might show the source does say it';
  return { line: `- ${label}: this change ${parts.join(', and ')}. Before the ingest's last commit, \`cli.ts questions --weigh\` lists each with ${what}.`, unlinked };
}

/** One topic page's open questions, from its text. */
function questionsIn(text: string): string[] {
  const block = section(splitSections(text.replace(/\r\n?/g, '\n'), 1), 'Open questions');
  return block ? block.raw.split('\n').flatMap(l => /^\s*[-*]\s+(.+)$/.exec(l)?.[1].trim() ?? []) : [];
}

/** A question's own text: a link gives the words it shows, if any, and a citation gives none. */
const ownText = (text: string) =>
  text
    .replace(/\[\[[^\]|\n]*(?:\|([^\]\n]*))?\]\]/g, (_, shown) => ` ${shown ?? ''} `)
    .replace(new RegExp(CITE.source, 'g'), ' ')
    .trim();
const wordsIn = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** What a question opens with, as words: its bold title when it has one, else its first sentence. */
function openingOf(text: string): string[] {
  const plain = ownText(text);
  return wordsIn(/^\*\*(.+?)\*\*/.exec(plain)?.[1] ?? /^.*?[.?!](?=\s|$)/.exec(plain)?.[0] ?? plain);
}

/**
 * How surely `now` is `was` asked again, and 0 when nothing says it is. Either one keeps at least four fifths of
 * the other's words (a question given a link or a settle clause keeps all of them), or both open with the same
 * three words or more. A shorter opening, such as a one-word title two questions share, proves nothing.
 */
function askedAgain(was: string, now: string): number {
  const a = new Set(wordsIn(ownText(was)));
  const b = new Set(wordsIn(ownText(now)));
  const fewer = Math.min(a.size, b.size);
  const kept = fewer >= 4 ? [...a].filter(w => b.has(w)).length / fewer : 0;
  const opening = openingOf(was);
  const sameOpening = opening.length >= 3 && opening.join(' ') === openingOf(now).join(' ');
  return sameOpening || kept >= 0.8 ? kept + (sameOpening ? 1 : 0) : 0;
}

/**
 * What a commit does to the open questions on the topic pages it takes: how many it adds, rewords and removes, and
 * each removed one by its opening words, so a closed question is on record in the history. A rewording is told
 * from a removal by what it keeps: its words or its opening (a question given a link or a settle clause still says
 * what it said), or failing that a link (a narrowed question still names what it bears on). Links alone listed 23
 * questions as removed in one December commit that had only given each the link it lacked.
 */
export function questionChanges(lib: Library, only?: string[]): string {
  const pages = changedFiles(lib.root).filter(f => /^knowledge\/[^/]+\/[^/]+\/TOPIC\.md$/.test(f) && (!only?.length || under(f, only)));
  let added = 0;
  let reworded = 0;
  const removed: string[] = [];
  const links = (text: string) => new Set([...text.matchAll(new RegExp(WIKILINK.source, 'g'))].map(m => m[0]));
  for (const page of pages) {
    const then = git(lib.root, ['show', `HEAD:${page}`]);
    const was = then.ok ? questionsIn(then.out) : [];
    const file = path.join(lib.root, page);
    const now = exists(file) ? questionsIn(fs.readFileSync(file, 'utf8')) : [];
    const gone = was.filter(q => !now.includes(q));
    const fresh = now.filter(q => !was.includes(q));
    const unmatched = [...fresh];
    // Words first, the surest pair first: two questions on one principle share a link, two under one title share an
    // opening, and only one of each pair is this question asked again.
    const pairs = gone
      .flatMap(q => unmatched.map(n => ({ q, n, sure: askedAgain(q, n) })))
      .filter(p => p.sure > 0)
      .sort((x, y) => y.sure - x.sure);
    const matched = new Set<string>();
    for (const p of pairs) {
      if (matched.has(p.q) || !unmatched.includes(p.n)) continue;
      matched.add(p.q);
      unmatched.splice(unmatched.indexOf(p.n), 1);
      reworded++;
    }
    for (const q of gone.filter(q => !matched.has(q))) {
      const kept = links(q);
      const match = unmatched.findIndex(n => [...links(n)].some(l => kept.has(l)));
      if (match >= 0) {
        unmatched.splice(match, 1);
        reworded++;
      } else removed.push(`- ${page.split('/').slice(1, 3).join('/')}: ${q.length > 140 ? q.slice(0, 137) + '…' : q}`);
    }
    added += unmatched.length;
  }
  if (!added && !reworded && !removed.length) return '';
  const counted = [added && `${added} added`, reworded && `${reworded} reworded`, removed.length && `${removed.length} removed`].filter(Boolean).join(', ');
  return [`Open questions: ${counted}.`, ...(removed.length ? ['Removed:', ...removed] : [])].join('\n');
}
