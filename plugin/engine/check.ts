// The checker. Agents write the library as free prose; this holds its structure together:
// links and citations that resolve, quoted words that are really in the source, principles that
// say why they hold, where they break and what they rest on, and sources whose maps cover every page.
// It also keeps the derived things in step: the list of principles on each topic page, the list of
// notes in each principle file, and the library index.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { asList, asText, requoteFrontmatter } from './frontmatter.ts';
import {
  CITE,
  CONNECTION_VERBS,
  STANCES,
  SUPPORT_KINDS,
  backing,
  evidenceKeys,
  familyOf,
  imageFiles,
  parseEvidenceHead,
  sourceName,
  notePrinciple,
  notePrinciples,
  notesUnder,
  originalPath,
  isRetired,
  loadLibrary,
  resolveLink,
  resolveLoc,
  section,
  sourceByKey,
  sourceState,
  splitSections,
  topicSourceKeys,
  unitLabel,
  unitText,
  withoutCode,
  keyRanges,
  STATES,
  STATE_WORDS,
} from './library.ts';
import type { Note, Doc, Library, Principle, Source, SourceState, Topic } from './library.ts';
import { SOURCE_KINDS, framesLooked, keptExhibits, keptPages, keptPictures, screenTrack, strayExhibits } from './sources.ts';
import { countWords, exists, formatTime, isSlug, parseTime, readText, slugify, squash, today, tokens, writeText } from './util.ts';

/**
 * `ahead` marks a link, or a note's principles entry, that names a page the library doesn't have. A check of the
 * whole library counts it as an error; a check of one writer's files reports it as a note, because writers link
 * ahead to pages a plan has named and another writer is still writing.
 */
export type Issue = { level: 'error' | 'warn' | 'note'; code: string; file: string; line?: number; message: string; ahead?: boolean };

/** A principle's id is its file name. A link names it through slugify, which stops at this many characters. */
export const ID_MAX = 80;

export const NOTE_KINDS = ['mechanism', 'method', 'case', 'reference', 'debate', 'definition'];
export const BASES = ['source', 'synthesis', 'owner'];
export const IDEA_STATUSES = ['candidate', 'testing', 'passed', 'failed', 'parked'];

type Shape = { required: string[]; optional: string[]; lists: string[]; enums: Record<string, string[]> };

const SHAPES: Record<string, Shape> = {
  note: {
    required: ['type', 'title', 'summary', 'kind', 'principles', 'sources', 'basis', 'updated'],
    optional: ['keywords', 'status', 'retired_reason'],
    lists: ['principles', 'sources', 'keywords'],
    enums: { kind: NOTE_KINDS, basis: BASES, status: ['active', 'retired'] },
  },
  principle: {
    required: ['type', 'title', 'summary', 'support', 'updated'],
    optional: ['keywords'],
    lists: ['keywords'],
    enums: { support: SUPPORT_KINDS },
  },
  topic: { required: ['type', 'title', 'summary', 'updated'], optional: ['keywords'], lists: ['keywords'], enums: {} },
  domain: { required: ['type', 'title', 'summary'], optional: ['updated'], lists: [], enums: {} },
  source: {
    required: ['type', 'title', 'key', 'kind', 'family', 'added', 'status'],
    optional: ['authors', 'year', 'url', 'original', 'sha256', 'extractor', 'units', 'words', 'note'],
    lists: ['authors'],
    enums: { kind: SOURCE_KINDS, status: ['registered', 'compiled', 'retired'] },
  },
  idea: {
    required: ['type', 'title', 'summary', 'status', 'premises', 'updated'],
    optional: ['topics'],
    lists: ['premises', 'topics'],
    enums: { status: IDEA_STATUSES },
  },
  inbox: { required: ['type', 'title', 'date'], optional: ['from', 'topic'], lists: [], enums: {} },
};

const LIMITS = { noteMin: 80, noteMax: 2000, noteMaxLong: 4000, summaryMax: 60, topicTokens: 5000, principlesMax: 40 };

export type Report = {
  errors: Issue[];
  warnings: Issue[];
  fixed: string[];
  stats: {
    topics: { path: string; principles: number; notes: number; words: number; tokens: number }[];
    sources: { id: string; key: string; status: string; state: SourceState; source_words: number; mapped_words: number; unmapped: string; principles: number; notes: number }[];
    notes: number;
    ideas: number;
    inbox: number;
  };
};

function frontmatterIssues(doc: Doc, type: string, add: (i: Omit<Issue, 'file'>) => void) {
  for (const message of doc.fmErrors) add({ level: 'error', code: 'frontmatter', message });
  if (!doc.hasFm) return add({ level: 'error', code: 'frontmatter', line: 1, message: `no frontmatter block; a ${type} file starts with --- and its fields` });
  const shape = SHAPES[type];
  const declared = asText(doc.fm.type);
  if (declared !== type) add({ level: 'error', code: 'frontmatter', message: `type is "${declared || '(missing)'}" but a file here is a ${type}` });
  for (const key of shape.required) if (!(key in doc.fm)) add({ level: 'error', code: 'frontmatter', message: `missing "${key}"` });
  // A page made with "new" starts with a placeholder summary, and a summary is what a reader chooses by.
  if (/^TODO\b/.test(asText(doc.fm.summary))) add({ level: 'error', code: 'frontmatter', message: 'the summary is still the placeholder; write one line on what this covers' });
  for (const key of Object.keys(doc.fm))
    if (!shape.required.includes(key) && !shape.optional.includes(key))
      add({ level: 'error', code: 'frontmatter', message: `unknown field "${key}"; a ${type} takes ${[...shape.required, ...shape.optional].join(', ')}` });
  for (const [key, allowed] of Object.entries(shape.enums)) {
    const value = asText(doc.fm[key]);
    if (key in doc.fm && !allowed.includes(value)) add({ level: 'error', code: 'frontmatter', message: `${key} is "${value}"; use one of ${allowed.join(', ')}` });
  }
  for (const key of shape.required) {
    if (shape.lists.includes(key)) continue;
    if (key in doc.fm && !asText(doc.fm[key]).trim()) add({ level: 'error', code: 'frontmatter', message: `"${key}" is empty` });
  }
  for (const key of ['updated', 'added', 'date'])
    if (key in doc.fm && !/^\d{4}-\d{2}-\d{2}$/.test(asText(doc.fm[key]))) add({ level: 'error', code: 'frontmatter', message: `${key} is a date like ${today()}; got "${asText(doc.fm[key])}"` });
}

/** Text around a cited unit: the units it names plus one either side, since a sentence can run over a page break. */
function nearText(source: Source, from: number, to: number): string {
  const parts: string[] = [];
  for (let i = Math.max(0, from - 1); i <= Math.min(source.units.length - 1, to + 1); i++) {
    // A transcript line starts with the time it was spoken. That mark isn't part of what was said, and left in
    // it would sit between two sentences and fail any quotation that runs across them.
    const text = unitText(source, i);
    parts.push(source.units[i].kind === 'time' ? text.replace(/^\[\d{1,2}:\d{2}(?::\d{2})?\]\s*/gm, '') : text);
  }
  return squash(parts.join('\n'));
}

/**
 * A recording's unit runs about two minutes, so a quotation found in the cited unit or one either side can still be
 * minutes from the moment its citation names. Each transcript line is a sentence that starts with the time it was
 * spoken, so the citation is held to the quoted sentences, give or take one: a quotation across three sentences may
 * be cited at any of them. Returns null when it is, else the time of the sentence the words start in, or '' if
 * that can't be told. On 5 December 2026 two quotes sitting before the wrong one of two neighbouring citations were
 * found this way, after passing the checker and a fresh reader.
 */
function misplacedQuote(source: Source, range: [number, number], loc: string, parts: string[]): string | null {
  const lines: { t: number; text: string }[] = [];
  for (let i = Math.max(0, range[0] - 1); i <= Math.min(source.units.length - 1, range[1] + 1); i++)
    for (const raw of unitText(source, i).split('\n')) {
      const m = /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.*)$/.exec(raw);
      if (m) lines.push({ t: parseTime(m[1])!, text: m[2] });
      else if (lines.length && raw.trim()) lines[lines.length - 1].text += '\n' + raw;
    }
  if (!lines.length) return null;
  // The words of every line run together, with where each line starts, so a quotation can cross from one to the next.
  const starts: number[] = [];
  let all = '';
  for (const l of lines) {
    starts.push(all.length);
    all += squash(l.text);
  }
  const lineOf = (offset: number) => starts.findLastIndex(s => s <= offset);
  const [from, to] = loc.split('-').map(t => parseTime(t)!);
  const at = (t: number) => Math.max(0, lines.findLastIndex(l => l.t <= t));
  const [c0, c1] = [at(from), at(to ?? from)];
  let nearest: { t: number; d: number } | null = null;
  for (let p = all.indexOf(parts[0]); p >= 0; p = all.indexOf(parts[0], p + 1)) {
    let end = p + parts[0].length;
    for (const part of parts.slice(1)) {
      const q = all.indexOf(part, end);
      if (q < 0) break;
      end = q + part.length;
    }
    const [s, e] = [lineOf(p), lineOf(end - 1)];
    if (s - 1 <= c1 && e + 1 >= c0) return null;
    const d = Math.abs(lines[s].t - from);
    if (!nearest || d < nearest.d) nearest = { t: lines[s].t, d };
  }
  return nearest ? formatTime(nearest.t) : '';
}

/** `lasting` is for knowledge pages: what they cite on a screen should be a kept frame, so a later reader can open it. */
function citationIssues(lib: Library, doc: Doc, add: (i: Omit<Issue, 'file'>) => void, lasting = false): Set<string> {
  const used = new Set<string>();
  for (const cite of doc.cites) {
    if (cite.screen) {
      // What a screen showed can't be checked against a transcript. What can be checked is that someone looked.
      const source = sourceByKey(lib, cite.key);
      if (!source) {
        add({ level: 'error', code: 'citation', line: cite.line, message: `[${cite.key} ${cite.loc} screen] cites a source key that isn't in the library` });
        continue;
      }
      used.add(cite.key);
      const at = parseTime(cite.loc);
      if (at === null) add({ level: 'error', code: 'citation', line: cite.line, message: `[${cite.key} ${cite.loc} screen] needs one moment, like [${cite.key} 12:36 screen]` });
      else if (!framesLooked(source).some(t => Math.abs(t - at) <= 1))
        add({ level: 'error', code: 'citation', line: cite.line, message: `[${cite.key} ${cite.loc} screen] cites the screen at a moment no frame was opened. Open it with kf_read view "image" or "screen" and cite the time of the frame you read.` });
      else if (lasting && !keptExhibits(source).some(t => Math.abs(t - at) <= 1))
        add({ level: 'warn', code: 'exhibit', line: cite.line, message: `[${cite.key} ${cite.loc} screen] rests on a frame that isn't kept. Keep it with kf_source action "keep", so a later reader can open what this cites.` });
      continue;
    }
    const source = sourceByKey(lib, cite.key);
    if (!source) {
      add({ level: 'error', code: 'citation', line: cite.line, message: `[${cite.key} ${cite.loc}] cites a source key that isn't in the library (keys: ${lib.sources.map(s => s.key).join(', ') || 'none'})` });
      continue;
    }
    used.add(cite.key);
    const range = resolveLoc(source, cite.loc);
    if (!range) {
      const first = source.units[0];
      const last = source.units.at(-1);
      add({ level: 'error', code: 'citation', line: cite.line, message: `[${cite.key} ${cite.loc}] names nothing in ${source.id}, which runs ${first ? unitLabel(first) : '?'} to ${last ? unitLabel(last) : '?'}` });
      continue;
    }
    if (cite.quote) {
      const haystack = nearText(source, range[0], range[1]);
      const parts = cite.quote
        .split(/\.\.\.|…|\[[^\]]*\]/)
        .map(squash)
        .filter(p => p.length >= 8);
      const missing = parts.find(p => !haystack.includes(p));
      if (missing !== undefined)
        add({
          level: 'error',
          code: 'quote',
          line: cite.line,
          message: `the words quoted before [${cite.key} ${cite.loc}] aren't in that part of the source. Quote the source's exact words, mark cuts with …, or drop the quotation marks and paraphrase. Quoted: "${cite.quote.slice(0, 90)}${cite.quote.length > 90 ? '…' : ''}"`,
        });
      else if (parts.length && source.units[range[0]].kind === 'time') {
        const said = misplacedQuote(source, range, cite.loc, parts);
        if (said !== null) {
          // When the citation stands for a passage, a range from its start to the quoted words keeps both.
          const [from, to] = cite.loc.split('-');
          const span = !said ? '' : parseTime(said)! > parseTime(to ?? from)! ? `${from}-${said}` : parseTime(said)! < parseTime(from)! ? `${said}-${to ?? from}` : '';
          add({
            level: 'error',
            code: 'quote',
            line: cite.line,
            message: `the words quoted before [${cite.key} ${cite.loc}] are ${said ? `said at ${said}` : 'said elsewhere'}, more than a sentence from the moment cited, so the citation sends a reader to other words. Cite the sentence they start in${said ? `, [${cite.key} ${said}]` : ''}${span ? `, or a range that takes in both if the citation stands for the whole passage, [${cite.key} ${span}]` : ''}. Quoted: "${cite.quote.slice(0, 90)}${cite.quote.length > 90 ? '…' : ''}"`,
          });
        }
      }
    }
  }
  return used;
}

function linkIssues(lib: Library, doc: Doc, fromTopic: string | undefined, zone: 'knowledge' | 'source' | 'idea', add: (i: Omit<Issue, 'file'>) => void) {
  for (const link of doc.links) {
    const target = resolveLink(lib, link.to, link.anchor, fromTopic);
    const shown = `[[${link.to}${link.anchor ? '#' + link.anchor : ''}]]`;
    if (!target) {
      add({ level: 'error', code: 'link', line: link.line, ahead: true, message: `${shown} points at nothing. Link a note by its file name, a topic as domain/topic, a principle as domain/topic#principle-id, a source by its id.` });
      continue;
    }
    if (target.type === 'idea' && zone !== 'idea')
      add({ level: 'error', code: 'idea-as-evidence', line: link.line, message: `${shown} is an idea. Knowledge never rests on an idea; remove the link, or if the idea has been borne out, write what was learned as a note with its own evidence.` });
    if (target.type === 'note' && isRetired(target.note) && zone === 'knowledge')
      add({ level: 'warn', code: 'retired-link', line: link.line, message: `${shown} is retired (${asText(target.note.fm.retired_reason) || 'no reason given'})` });
    if (link.verb !== 'mentions' && !CONNECTION_VERBS.includes(link.verb))
      add({ level: 'warn', code: 'connection-verb', line: link.line, message: `"${link.verb}" isn't a connection verb. Start each Connections line with one of: ${CONNECTION_VERBS.join(', ')}.` });
  }
  imageIssues(lib, doc, add);
}

/**
 * A picture in a page is a kept exhibit, linked by a relative path from the page's folder, so it shows in Obsidian,
 * an editor's preview and on GitHub alike. The frames and pages folders are caches that can be cleared, and a frame's
 * file name repeats from one video to the next, which is why "![[…]]" (found by file name, in Obsidian only) is refused.
 */
function imageIssues(lib: Library, doc: Doc, add: (i: Omit<Issue, 'file'>) => void) {
  const how = 'Keep it with kf_source action "keep" and paste the line that action gives.';
  for (const image of doc.images ?? []) {
    const shown = image.wiki ? `![[${image.to}]]` : `![…](${image.to})`;
    if (image.wiki) {
      add({ level: 'error', code: 'image', line: image.line, message: `${shown} shows only in Obsidian, and a frame's file name repeats across sources. Write it as a Markdown image with a relative path, ![what it shows](../../../../sources/<id>/exhibits/<file>). ${how}` });
      continue;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(image.to) || path.isAbsolute(image.to)) {
      add({ level: 'error', code: 'image', line: image.line, message: `${shown} isn't a path inside the library. A picture here is a kept exhibit, linked by a path relative to this page. ${how}` });
      continue;
    }
    const file = imageFiles({ ...doc, images: [image] })[0];
    const rel = path.relative(lib.root, file).replace(/\\/g, '/');
    const place = /^sources\/[^/]+\/(exhibits|frames|pages)\/[^/]+$/.exec(rel)?.[1];
    if (place !== 'exhibits') {
      add({ level: 'error', code: 'image', line: image.line, message: place ? `${shown} is in ${place}/, a cache that can be cleared. ${how}` : `${shown} isn't a kept exhibit. A picture in the library is a frame or page kept in a source's exhibits folder. ${how}` });
      continue;
    }
    if (!exists(file)) {
      add({ level: 'error', code: 'image', line: image.line, message: `${shown} points at nothing: there is no ${rel}. ${how}` });
      continue;
    }
    if (countWords(image.alt) < 3) add({ level: 'warn', code: 'image', line: image.line, message: `the picture ${path.basename(file)} has no description. Say in the brackets what it shows: a reader working from the text sees only that.` });
  }
}

/**
 * Words in double quotes read as a source's own words, and only a quotation with a citation right after it can be
 * checked. A longer quotation with no citation before its sentence ends is a paraphrase in quote marks, or a
 * quotation nobody can find.
 */
function looseQuotes(doc: Doc, add: (i: Omit<Issue, 'file'>) => void) {
  const cite = new RegExp(CITE.source);
  withoutCode(doc.body)
    .split('\n')
    .forEach((line, i) => {
      // Every quotation on the line is matched, short ones too, so an opening mark is never paired with the wrong close.
      for (const m of line.matchAll(/["“]([^"“”\n]{1,600})["”]/g)) {
        if (countWords(m[1]) < 5) continue;
        const rest = line.slice((m.index ?? 0) + m[0].length);
        const stop = rest.search(/[.!?](\s|$)/);
        if (!cite.test(stop < 0 ? rest : rest.slice(0, stop)))
          add({ level: 'warn', code: 'quote', line: doc.bodyLine + i, message: `"${m[1].slice(0, 60)}${m[1].length > 60 ? '…' : ''}" is in quote marks with no citation after it. If these are a source's exact words, cite where it says them, like [KEY 12:34]. If they are your wording, drop the quote marks.` });
      }
    });
}

/** A principle file: what it says, why, where it stops, how well its logic holds, and what each source brings to it. */
function principleIssues(lib: Library, p: Principle, keys: Map<string, string>, add: (i: Omit<Issue, 'file'>) => void) {
  frontmatterIssues(p, 'principle', add);
  if (!isSlug(p.id)) add({ level: 'error', code: 'name', message: `"${p.id}" isn't a valid name: use lower-case words joined by hyphens` });
  // On 8 December 2026 an ingest found this at commit time, and renamed one id in 82 places across 29 files.
  else if (p.id.length > ID_MAX)
    add({
      level: 'error',
      code: 'name',
      message: `the id runs ${p.id.length} characters. A link reads only the first ${ID_MAX} characters of an id, so a longer one never resolves as a link: [[${p.topic}#${p.id}]] points at nothing. Shorten the file name to ${ID_MAX} characters or fewer; "node <plugin>/engine/cli.ts move" renames a principle with every link to it.`,
    });
  linkIssues(lib, p, p.topic, 'knowledge', add);
  const cited = citationIssues(lib, p, add, true);
  looseQuotes(p, add);
  if (countWords(p.statement) < 6) add({ level: 'error', code: 'principle', message: 'no statement: say the principle in a sentence or two at the top of the file, before the "- **Why:**" line' });
  if (!p.why) add({ level: 'error', code: 'principle', message: 'no "- **Why:**" line saying what makes it true' });
  if (!p.breaks) add({ level: 'error', code: 'principle', message: 'no "- **Breaks when:**" line. A principle with no boundary is a slogan; say where it stops holding.' });
  const todo = p.body.split('\n').findIndex(l => /\bTODO:/.test(l));
  if (todo >= 0) add({ level: 'error', code: 'principle', line: p.bodyLine + todo, message: 'a TODO placeholder is still here. Open the sources this principle rests on and write the line it stands for.' });
  if (!p.merit)
    add({ level: 'error', code: 'principle', message: 'no "- **Merit:**" line. Weigh the reasoning in a sentence or two: does the "because" follow from what the sources show, what is the strongest objection, and where is the support thin?' });
  if (countWords(p.summary) > LIMITS.summaryMax) add({ level: 'warn', code: 'summary', message: `the summary runs ${countWords(p.summary)} words; it is the principle's line on the topic page, so keep it under ${LIMITS.summaryMax}` });
  if (!p.evidence.length) add({ level: 'error', code: 'evidence', message: 'no "## Evidence" section. Give each source that bears on this principle an entry headed like "### KEY: states it", saying what it brings and where.' });
  // A source stands in one place per principle: an entry of its own, or a citation under another entry's "Restated in".
  const entered = new Map<string, 'entry' | 'restated'>();
  const place = (key: string, as: 'entry' | 'restated', line: number) => {
    const earlier = entered.get(key);
    if (earlier === 'entry' && as === 'entry') add({ level: 'error', code: 'evidence', line, message: `two evidence entries for ${key}. A source has one entry per principle; add to the one that is there.` });
    else if (earlier)
      add({
        level: 'error',
        code: 'evidence',
        line,
        message:
          earlier === as
            ? `${key} is listed under "Restated in" twice. Keep it under the entry it restates.`
            : `${key} has its own entry and is also listed under "Restated in". A source stands in one place per principle: keep the entry if it brings something the principle didn't have, or the citation if it only says the same.`,
      });
    else entered.set(key, as);
  };
  for (const entry of p.evidence) {
    const where = { line: entry.line };
    const own = /^(owner|synthesis)$/i.test(entry.key);
    place(entry.key, 'entry', entry.line);
    if (own) {
      if (entry.restated.length) add({ level: 'error', code: 'evidence', ...where, message: `"Restated in" belongs under a source's entry, and this one is ${entry.key}'s. Put each citation under the entry of the source it restates.` });
      continue;
    }
    if (!keys.has(entry.key)) {
      add({ level: 'error', code: 'evidence', ...where, message: `the evidence entry "${entry.key}" isn't a source key in the library (keys: ${[...keys.keys()].join(', ') || 'none'}). Head each entry with a source key, or with "Owner" or "Synthesis".` });
      continue;
    }
    if (!entry.stance)
      add({ level: 'error', code: 'evidence', ...where, message: `the entry for ${entry.key} doesn't say how the source stands. Head it "### ${entry.key}: states it", or with ${STANCES.slice(1).join(', ')} in place of states.` });
    if (!entry.cited.includes(entry.key)) add({ level: 'error', code: 'evidence', ...where, message: `the entry for ${entry.key} cites nothing from it. Say what the source brings and where, like [${entry.key} p.12].` });
    if (countWords(entry.prose) < 8) add({ level: 'warn', code: 'evidence', ...where, message: `the entry for ${entry.key} is nearly empty. Say what this source adds: its reasoning, its cases, or where it draws the limit.` });
    const host = sourceByKey(lib, entry.key)!;
    for (const key of entry.restated) {
      if (key === entry.key) continue;
      place(key, 'restated', entry.line);
      // An unknown key is already reported where it is cited.
      const source = sourceByKey(lib, key);
      if (source && familyOf(source) !== familyOf(host))
        add({
          level: 'error',
          code: 'evidence',
          ...where,
          message: `${key} is listed under "Restated in" in the entry for ${entry.key}, but the two don't share a family (${familyOf(source)}, ${familyOf(host)}). A separate source is a second observation, and the topic page counts it: give ${key} its own entry. One line and its citation is enough.`,
        });
    }
  }
  for (const key of cited) if (!entered.has(key)) add({ level: 'warn', code: 'evidence', message: `the text cites ${key}, but "## Evidence" has no entry for it and no entry lists it under "Restated in"` });
}

function ranges(indexes: number[], source: Source): string {
  const out: string[] = [];
  for (let i = 0; i < indexes.length; i++) {
    let j = i;
    while (j + 1 < indexes.length && indexes[j + 1] === indexes[j] + 1) j++;
    const a = source.units[indexes[i]];
    const b = source.units[indexes[j]];
    out.push(i === j ? unitLabel(a) : a.kind === 'time' ? `${unitLabel(a).split('-')[0]}-${unitLabel(b).split('-')[1]}` : `${a.loc}-${b.n}`);
    i = j;
  }
  return out.join(', ');
}

export function checkLibrary(root: string, options: { fix?: boolean } = {}): Report {
  const fixed: string[] = options.fix ? applyFixes(root) : [];
  const { issues, stats } = collectIssues(loadLibrary(root));
  return { errors: issues.filter(i => i.level === 'error'), warnings: issues.filter(i => i.level === 'warn'), fixed, stats };
}

/** Every rule, over a library already in memory. Reads files (source text, frame folders) and writes nothing. */
export function collectIssues(lib: Library): { issues: Issue[]; stats: Report['stats'] } {
  const issues: Issue[] = [];
  const adder = (file: string) => (i: Omit<Issue, 'file'>) => issues.push({ file, ...i });

  for (const message of lib.stray) issues.push({ level: 'error', code: 'structure', file: message.split(' ')[0], message });

  // One namespace for everything a bare [[link]] can name.
  const names = new Map<string, string>();
  for (const [slug, rel] of [...lib.notes.map(a => [a.slug, a.rel]), ...lib.ideas.map(i => [i.slug, i.rel]), ...lib.sources.map(s => [s.id, s.rel])] as [string, string][]) {
    if (!isSlug(slug)) issues.push({ level: 'error', code: 'name', file: rel, message: `"${slug}" isn't a valid name: use lower-case words joined by hyphens` });
    const earlier = names.get(slug);
    if (earlier) issues.push({ level: 'error', code: 'duplicate', file: rel, message: `the name "${slug}" is also used by ${earlier}; every note, idea and source needs its own` });
    else names.set(slug, rel);
  }
  const keys = new Map<string, string>();
  for (const s of lib.sources) {
    if (keys.has(s.key)) issues.push({ level: 'error', code: 'duplicate', file: s.rel, message: `citation key ${s.key} is also used by ${keys.get(s.key)}` });
    keys.set(s.key, s.rel);
  }

  for (const domain of lib.domains) frontmatterIssues(domain, 'domain', adder(domain.rel));

  // ---- topics ----
  for (const topic of lib.topics) {
    const add = adder(topic.rel);
    frontmatterIssues(topic, 'topic', add);
    linkIssues(lib, topic, topic.path, 'knowledge', add);
    citationIssues(lib, topic, add, true);
    const notes = lib.notes.filter(a => a.topic === topic.path && !isRetired(a));
    const frame = section(topic.sections, 'Frame');
    if (!frame?.text) add({ level: 'error', code: 'topic', message: `${frame ? 'the "## Frame" section is empty' : 'no "## Frame" section'}: write a few paragraphs on how this subject hangs together` });
    if (!topic.principles.length) add({ level: notes.length ? 'error' : 'warn', code: 'topic', message: 'no principles yet: each one is a file in this topic\'s principles/ folder' });
    if (topic.principles.length > LIMITS.principlesMax)
      add({ level: 'warn', code: 'topic-size', message: `${topic.principles.length} principles. Near ${LIMITS.principlesMax} a topic usually holds two or three subjects: look for groups of principles that link to each other more than to the rest, and split the topic along them. "node <plugin>/engine/cli.ts move" carries principles and notes to another topic with every link kept.` });
    const size = topicTokens(lib, topic);
    if (size > LIMITS.topicTokens) add({ level: 'warn', code: 'topic-size', message: `about ${size} tokens. The topic page is meant to be read whole; move detail into notes or split the topic.` });
    for (const p of topic.principles) principleIssues(lib, p, keys, adder(p.rel));
    if (notes.length >= 6 && topic.principles.length < 3)
      add({ level: 'warn', code: 'topic', message: `${notes.length} notes under ${topic.principles.length} principles. What ideas do these notes share?` });
  }

  // ---- notes ----
  const byTitle: { words: Set<string>; note: Note }[] = [];
  for (const note of lib.notes) {
    const add = adder(note.rel);
    frontmatterIssues(note, 'note', add);
    const topic = lib.topics.find(t => t.path === note.topic);
    linkIssues(lib, note, note.topic, 'knowledge', add);
    const cited = citationIssues(lib, note, add, true);
    looseQuotes(note, add);
    const listed = new Set(asList(note.fm.sources));
    for (const key of listed) if (!keys.has(key)) add({ level: 'error', code: 'sources', message: `sources lists "${key}", which isn't a source key in the library` });
    for (const key of cited) if (!listed.has(key)) add({ level: 'error', code: 'sources', message: `the text cites ${key} but "sources" doesn't list it; add ${key} to sources` });
    for (const key of listed) if (keys.has(key) && !cited.has(key)) add({ level: 'warn', code: 'sources', message: `sources lists ${key} but nothing in the text cites it with a locator like [${key} p.12]` });
    const basis = asText(note.fm.basis);
    if (basis === 'source' && cited.size === 0) add({ level: 'error', code: 'citation', message: 'basis is "source" but the text cites nothing. Cite where each specific comes from, like [KEY p.12].' });
    if (isRetired(note)) continue;
    for (const p of notePrinciples(note)) {
      const ref = p.includes('#') ? p.split('#')[0] : note.topic;
      const home = lib.topics.find(t => t.path === ref);
      // The same reading a move uses to carry this entry to a new address, so the two can't come apart.
      if (!notePrinciple(lib, note, p))
        add({ level: 'error', code: 'principle', ahead: true, message: `principles lists "${p}", but ${ref} has no principle with that id${home ? ` (it has: ${home.principles.map(x => x.id).join(', ') || 'none'})` : ''}` });
    }
    if (!notePrinciples(note).length && topic) add({ level: 'warn', code: 'orphan', message: 'this note names no principle. Which principle is it a case of? If none fits, the topic may be missing one.' });
    const summary = asText(note.fm.summary);
    if (countWords(summary) > LIMITS.summaryMax) add({ level: 'warn', code: 'summary', message: `the summary runs ${countWords(summary)} words; a reader decides from it whether to open the note, so keep it under ${LIMITS.summaryMax}` });
    if (note.words < LIMITS.noteMin) add({ level: 'warn', code: 'size', message: `${note.words} words. Too thin to stand alone: fold it into the note it belongs with.` });
    // The number asks where the idea's boundary is. It never asks for fewer words: the explanation is what a note is for.
    // A procedure with its decision points, or one worked case, is a single idea that runs long, so it gets more room.
    const long = ['method', 'case'].includes(asText(note.fm.kind));
    const max = long ? LIMITS.noteMaxLong : LIMITS.noteMax;
    if (note.words > max)
      add({
        level: 'warn',
        code: 'size',
        message: `${note.words} words. Past ${max.toLocaleString('en')} ${long ? `even a ${asText(note.fm.kind)} usually holds more than one` : 'a note usually holds more than one idea'}: split it into notes a reader would look up separately, each keeping its full explanation. Cutting is right only for text that isn't explanation: a point made twice, background any capable model knows, the source's story retold. Never shorten the reasoning, steps, numbers, exceptions or cases to get under the number.`,
      });
    const words = new Set(
      asText(note.fm.title)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(w => w.length > 3),
    );
    for (const other of byTitle) {
      const shared = [...words].filter(w => other.words.has(w)).length;
      const union = new Set([...words, ...other.words]).size;
      if (union >= 4 && shared / union >= 0.7) add({ level: 'warn', code: 'duplicate', message: `the title is close to ${other.note.slug}'s. One idea is held once: merge them, or make the titles say what differs.` });
    }
    byTitle.push({ words, note });
  }

  // ---- sources ----
  const sourceStats: Report['stats']['sources'] = [];
  for (const source of lib.sources) {
    const add = adder(source.rel);
    frontmatterIssues(source, 'source', add);
    linkIssues(lib, source, undefined, 'source', add);
    citationIssues(lib, source, add);
    if (!source.units.length) add({ level: 'error', code: 'source', message: 'no extracted text (units.json is missing or empty)' });
    // A recording stays on the owner's drive, so moving or renaming it breaks the link without anything in the library changing.
    const original = originalPath(source);
    if (original && !exists(original)) add({ level: 'warn', code: 'original', message: `the original file isn't at ${original}, so its pages or frames can't be viewed. If it moved, kf_source action "relink" with file set to its new folder finds it by its hash.` });
    const status = asText(source.fm.status);
    const citing = lib.notes.filter(a => !isRetired(a) && asList(a.fm.sources).includes(source.key));
    const resting = lib.topics.flatMap(t => t.principles).filter(p => evidenceKeys(p).includes(source.key));
    // What has been read so far is what the map covers. A long source ingested over several sessions is
    // measured against that, never against pages nobody has read yet.
    const covered = new Set<number>();
    for (const entry of source.map) {
      if (entry.from < 0) add({ level: 'error', code: 'map', line: entry.line, message: `the heading "${entry.title}" needs a range the source has at its end, like [${source.units[0] ? unitLabel(source.units[0]).split('-')[0] : 'p.1'}-…]` });
      else for (let i = entry.from; i <= entry.to; i++) covered.add(i);

    }
    const mappedWords = covered.size ? [...covered].reduce((sum, i) => sum + source.units[i].words, 0) : source.sourceWords;

    const gaps = source.units.map((u, i) => (covered.has(i) || u.flags.includes('blank') ? -1 : i)).filter(i => i >= 0);
    sourceStats.push({
      id: source.id,
      key: source.key,
      status,
      state: sourceState(source),
      source_words: source.sourceWords,
      mapped_words: covered.size ? mappedWords : 0,
      unmapped: covered.size && gaps.length ? ranges(gaps, source) : '',
      principles: resting.length,
      notes: citing.length,
    });
    // A recording with a screen: each map entry says which frames the reader opened, and the folder shows which were.
    // A reader that skips the picture writes fluently from the words alone, and nothing else would show it.
    const track = screenTrack(source);
    if (track) {
      const looked = framesLooked(source);
      for (const entry of source.map) {
        if (entry.from < 0) continue;
        // Units begin and end with speech; the picture before the first word and after the last belongs to the ends.
        const from = entry.from === 0 ? 0 : source.units[entry.from].n;
        const to = entry.to === source.units.length - 1 ? Infinity : (source.units[entry.to].end ?? Infinity);
        const changes = track.candidates.filter(c => c.t >= from && c.t < to).length;
        const line = /^\s*[-*]\s+\*\*Frames:\*\*(.*)$/m.exec(entry.text);
        if (!line) {
          if (changes >= 3)
            add({ level: 'warn', code: 'frames', line: entry.line, message: `the screen changed ${changes} times during "${entry.title}" and its map entry has no "- **Frames:**" line. List the frames you opened (like 12:36, 13:02), or write "none" and why.` });
          continue;
        }
        // "none: …" gives a reason, and a note in brackets explains a frame; neither is a list of frames.
        const listed = /^\s*none\b/i.test(line[1]) ? '' : line[1].replace(/\([^)]*\)/g, ' ');
        for (const m of listed.matchAll(/\b(\d{1,2}(?::\d{2}){1,2})\b/g)) {
          const at = parseTime(m[1]);
          if (at !== null && !looked.some(t => Math.abs(t - at) <= 1))
            add({ level: 'warn', code: 'frames', line: entry.line, message: `the map entry "${entry.title}" lists a frame at ${m[1]}, but no frame near that time was opened. Open it with kf_read view "image" or "screen", or take it off the line.` });
        }
      }
    }
    // Kept frames, kept pages and pictures kept from their own files each have a record under "## Exhibits", headed
    // by the moment, the page or the picture's file name.
    const kept = keptExhibits(source);
    const pages = keptPages(source);
    const pictures = keptPictures(source);
    const block = section(source.sections, 'Exhibits');
    const recorded: number[] = [];
    const recordedPages: number[] = [];
    const recordedPictures: string[] = [];
    for (const exhibit of block ? splitSections(block.raw, block.line + 1, 3) : []) {
      const first = exhibit.title.split(/\s+/)[0] ?? '';
      const page = /^p\.(\d+)$/.exec(first);
      const picture = /\.(png|jpe?g|webp|gif)$/i.test(first);
      const at = page || picture ? null : parseTime(first);
      if (picture) {
        recordedPictures.push(first);
        if (!pictures.some(p => p.file === first))
          add({ level: 'error', code: 'exhibit', line: exhibit.line, message: `the exhibit "${exhibit.title}" has no kept picture named ${first}. Keep it with kf_source action "keep", ref "${source.key}", loc (the place that discusses it) and file, and head the record with the file name that reply gives.` });
      } else if (page) {
        recordedPages.push(Number(page[1]));
        if (!pages.includes(Number(page[1])))
          add({ level: 'error', code: 'exhibit', line: exhibit.line, message: `the exhibit "${exhibit.title}" has no kept page. Keep it with kf_source action "keep", ref "${source.key}", loc "${first}".` });
      } else if (at === null) {
        add({ level: 'error', code: 'exhibit', line: exhibit.line, message: `the exhibit heading "${exhibit.title}" starts with no time, page or picture file. Write it as "### 12:36 What the frame shows", "### p.112 What the figure shows", or for a picture kept from its own file "### s0003-its-name.png What it shows".` });
        continue;
      } else {
        recorded.push(at);
        if (!kept.some(t => Math.abs(t - at) < 1))
          add({ level: 'error', code: 'exhibit', line: exhibit.line, message: `the exhibit "${exhibit.title}" has no kept frame. Keep it with kf_source action "keep", ref "${source.key}", loc "${formatTime(at)}".` });
      }
      if (countWords(exhibit.text) < 15) add({ level: 'warn', code: 'exhibit', line: exhibit.line, message: `the record under "${exhibit.title}" is nearly empty. Say what it shows, so a reader who never opens it still has its content.` });
    }
    // A moment may have several kept files (the frame and its crops). One record covers the moment, so ask once.
    for (const t of [...new Set(kept.map(Math.floor))])
      if (!recorded.some(at => Math.abs(t - at) < 1)) add({ level: 'warn', code: 'exhibit', message: `a frame at ${formatTime(t)} was kept as an exhibit, but "## Exhibits" has no "### ${formatTime(t)} …" record for it` });
    for (const p of [...new Set(pages)])
      if (!recordedPages.includes(p)) add({ level: 'warn', code: 'exhibit', message: `page ${p} was kept as an exhibit, but "## Exhibits" has no "### p.${p} …" record for it` });
    for (const p of pictures)
      if (!recordedPictures.includes(p.file)) add({ level: 'warn', code: 'exhibit', message: `the picture ${p.file} was kept as an exhibit at ${p.loc}, but "## Exhibits" has no "### ${p.file} …" record for it` });
    // A file put in the folder by hand shows in a note like any exhibit, and nothing says where in the source it belongs.
    for (const f of strayExhibits(source))
      add({ level: 'warn', code: 'exhibit', message: `exhibits/${f} wasn't kept with kf_source action "keep", so nothing ties it to a place in this source. Keep the picture with ref "${source.key}", loc and file, point what shows it at the kept copy, and delete this one.` });

    if (status !== 'compiled') continue;
    const todo = source.body.split('\n').findIndex(l => l.trim().startsWith('TODO:'));
    if (todo >= 0) add({ level: 'error', code: 'source', line: source.bodyLine + todo, message: 'a TODO placeholder is still here; a compiled source has its About, Map and What it changed written' });
    if (!source.map.length) add({ level: 'error', code: 'map', message: 'no map: under "## Map", one "### Title [p.A-B]" heading per stretch of the source, each with a line saying what it covers' });
    if (source.map.length && gaps.length) add({ level: 'error', code: 'map', message: `no map entry covers ${ranges(gaps, source)}. Every part of a source is read and mapped, even when the entry says "nothing worth keeping here". A source read only in part keeps status "registered".` });
    if (!citing.length && !resting.length) add({ level: 'warn', code: 'source', message: 'compiled, but no principle has an evidence entry for it and no note lists it as a source. If it added nothing, say so under "What it changed".' });
  }

  // ---- ideas ----
  for (const idea of lib.ideas) {
    const add = adder(idea.rel);
    frontmatterIssues(idea, 'idea', add);
    linkIssues(lib, idea, undefined, 'idea', add);
    citationIssues(lib, idea, add);
    for (const premise of asList(idea.fm.premises)) {
      const [to, anchor = ''] = premise.split('#');
      const target = resolveLink(lib, to, anchor);
      if (!target || target.type === 'idea') add({ level: 'error', code: 'idea', message: `premise "${premise}" isn't a note or principle in the library. An idea rests on knowledge, named by note file name or domain/topic#principle-id.` });
    }
  }
  for (const item of lib.inbox) frontmatterIssues(item, 'inbox', adder(item.rel));

  const topicStats = lib.topics.map(t => {
    const notes = lib.notes.filter(a => a.topic === t.path && !isRetired(a));
    return { path: t.path, principles: t.principles.length, notes: notes.length, words: notes.reduce((s, a) => s + a.words, 0), tokens: topicTokens(lib, t) };
  });
  return { issues, stats: { topics: topicStats, sources: sourceStats, notes: lib.notes.filter(a => !isRetired(a)).length, ideas: lib.ideas.length, inbox: lib.inbox.length } };
}

/** The rules a file outside the library's pages can be held to: its citations resolve, and its quotations are there. */
export function looseIssues(lib: Library, doc: Doc): Issue[] {
  const issues: Issue[] = [];
  citationIssues(lib, doc, i => issues.push({ file: doc.rel, ...i }));
  return issues;
}

// ---- the derived parts ----

/**
 * Writes each evidence heading as "### Name (KEY): states it", taking the name from the source's own page. A key
 * alone tells the owner nothing once the library holds thirty sources, and two keys can be one person.
 */
export function nameEvidence(text: string, lib: Library): string {
  let inside = false;
  return text
    .split('\n')
    .map(line => {
      if (line.startsWith('## ')) inside = /^##\s+evidence\s*$/i.test(line);
      if (!inside || !line.startsWith('### ')) return line;
      const head = parseEvidenceHead(line.slice(4).trim());
      const source = sourceByKey(lib, head.key);
      return source ? `### ${sourceName(source)} (${source.key})${head.rest ? ': ' + head.rest : ''}` : line;
    })
    .join('\n');
}

/** The sources a topic rests on, by key, so any citation on its pages can be read without opening another file. */
export function sourceKeys(lib: Library, topic: Topic): string[] {
  const used = topicSourceKeys(lib, topic);
  return lib.sources
    .filter(s => used.has(s.key))
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(s => {
      const authors = asList(s.fm.authors).join(', ');
      const facts = [asText(s.fm.kind), asText(s.fm.year)].filter(Boolean).join(', ');
      return `- ${s.key}: ${authors ? authors + ', ' : ''}"${asText(s.fm.title)}"${facts ? ` (${facts})` : ''}`;
    });
}

const GENERATED = "<!-- Generated by Know Fu from the files around it. Don't edit: it's rebuilt on every check. -->";
const GENERATED_LIST = '<!-- Generated by Know Fu from the files in principles/ and notes/. Put the lines in the order a reader should meet them; everything else here is rebuilt on every check. -->';

/**
 * Replaces everything under a "## Title" heading, or removes the section when `content` is null.
 * A missing section is added after the "## after" section, or at the end.
 */
export function setSection(text: string, title: string, content: string[] | null, after?: string, marker = GENERATED): string {
  const lines = text.replace(/\s+$/, '').split('\n');
  const heads: { at: number; title: string }[] = [];
  let fenced = false;
  lines.forEach((line, i) => {
    if (/^(```|~~~)/.test(line.trim())) fenced = !fenced;
    if (!fenced && line.startsWith('## ')) heads.push({ at: i, title: line.slice(3).trim().toLowerCase() });
  });
  const endOf = (index: number) => heads[index + 1]?.at ?? lines.length;
  const made = content ? [`## ${title}`, '', marker, '', ...content, ''] : [];
  const found = heads.findIndex(h => h.title === title.toLowerCase());
  if (found >= 0) lines.splice(heads[found].at, endOf(found) - heads[found].at, ...made);
  else if (content) {
    const anchor = after ? heads.findIndex(h => h.title === after.toLowerCase()) : -1;
    if (anchor >= 0) lines.splice(endOf(anchor), 0, ...made);
    else lines.push('', ...made);
  }
  return lines.join('\n').replace(/\s+$/, '') + '\n';
}

/** A topic page as it reads once its generated parts are rebuilt. */
function topicPage(lib: Library, topic: Topic, text: string): string {
  const keys = sourceKeys(lib, topic);
  return setSection(setSection(text, 'Principles', principleList(lib, topic), 'Frame', GENERATED_LIST), 'Source keys', keys.length ? keys : null);
}

/**
 * A topic page's size as a reader will meet it: with its generated list of principles and its source keys, which a
 * read-only check doesn't write and a draft hasn't got yet. The staged ai-agents/skills page was about 3,100 tokens
 * as written and 5,093 once moved in and its list generated (8 December 2026).
 */
function topicTokens(lib: Library, topic: Topic): number {
  return tokens(topic.legacy ? topic.body : topicPage(lib, topic, topic.body));
}

function writeIfChanged(file: string, text: string): boolean {
  if (exists(file) && readText(file) === text) return false;
  writeText(file, text);
  return true;
}

// A note's title, not its summary: one note sits under several principles, and its summary copied into each made
// principle files heavy to load (a grader measured it). The summary is one kf_read away.
const noteLine = (a: Note) => `- [[${a.slug}]] (${asText(a.fm.kind)}): ${asText(a.fm.title)}`;
const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** The topic page's list of principles: a line each, in the order the page already had. */
export function principleList(lib: Library, topic: Topic): string[] {
  const out = topic.principles.map(p => {
    const notes = notesUnder(lib, p).length;
    const summary = p.summary.replace(/\s+/g, ' ').trim();
    return `- [${p.title}](principles/${p.id}.md): ${summary}${/[.!?]$/.test(summary) ? '' : '.'} (${p.support || 'support not stated'}; ${backing(lib, p)}; ${count(notes, 'note')})`;
  });
  if (!out.length) out.push('None yet.');
  const placed = new Set(topic.principles.flatMap(p => notesUnder(lib, p).map(n => n.slug)));
  const rest = lib.notes.filter(n => n.topic === topic.path && !isRetired(n) && !placed.has(n.slug));
  if (rest.length) out.push('', '**Notes under no principle yet:**', '', ...rest.map(noteLine));
  return out;
}


export function libraryIndex(lib: Library): string {
  const out = [GENERATED, '', '# Library index', ''];
  for (const domain of lib.domains) {
    out.push(`## ${asText(domain.fm.title) || domain.name}`, '', asText(domain.fm.summary), '');
    for (const t of lib.topics.filter(t => t.domain === domain.name)) {
      const notes = lib.notes.filter(a => a.topic === t.path && !isRetired(a));
      const sources = new Set(notes.flatMap(a => asList(a.fm.sources)));
      out.push(`- [${asText(t.fm.title) || t.slug}](knowledge/${t.path}/TOPIC.md) \`${t.path}\`: ${asText(t.fm.summary)} (${t.principles.length} principles, ${notes.length} notes, ${sources.size} ${sources.size === 1 ? 'source' : 'sources'})`);
    }
    out.push('');
  }
  out.push('## Sources', '');
  for (const s of lib.sources)
    out.push(`- ${s.key} · [${asText(s.fm.title)}](sources/${s.id}/source.md) (${asText(s.fm.kind)}${asText(s.fm.year) ? ', ' + asText(s.fm.year) : ''}; ${asText(s.fm.units) || s.units.length + ' units'}; ${asText(s.fm.status)})`);
  if (!lib.sources.length) out.push('None yet.');
  if (lib.ideas.length) out.push('', '## Ideas', '', ...lib.ideas.map(i => `- [[${i.slug}]] (${asText(i.fm.status)}): ${asText(i.fm.summary)}`));
  out.push('');
  return out.join('\n');
}

export function applyFixes(root: string): string[] {
  const fixed: string[] = [];
  let lib = loadLibrary(root);
  // Frontmatter first: a value this engine reads whole and YAML refuses gets its quotes. The values read the same
  // afterwards, so the library loaded above still stands.
  const pages = [...lib.domains, ...lib.topics.filter(t => !t.legacy), ...lib.topics.flatMap(t => t.principles), ...lib.notes, ...lib.sources, ...lib.ideas, ...lib.inbox];
  for (const page of pages) {
    if (writeIfChanged(page.file, requoteFrontmatter(readText(page.file)))) fixed.push(`${page.rel}: frontmatter values quoted, so any YAML reader takes the block`);
  }
  for (const topic of lib.topics) {
    // A topic page from before 0.12 holds its principles as written text. Nothing here may overwrite that.
    if (topic.legacy) continue;
    if (writeIfChanged(topic.file, topicPage(lib, topic, readText(topic.file)))) fixed.push(`${topic.rel}: the list of principles rebuilt`);
    for (const p of topic.principles) {
      const notes = notesUnder(lib, p).sort((a, b) => a.slug.localeCompare(b.slug));
      if (writeIfChanged(p.file, setSection(nameEvidence(readText(p.file), lib), 'Notes', notes.length ? notes.map(noteLine) : null))) fixed.push(`${p.rel}: its generated parts rebuilt`);
    }
  }
  lib = loadLibrary(root);
  if (writeIfChanged(path.join(root, 'INDEX.md'), libraryIndex(lib))) fixed.push('INDEX.md rebuilt');
  return fixed;
}

// ---- committing ----

function git(root: string, args: string[], input?: string) {
  return spawnSync('git', args, { cwd: root, encoding: 'utf8', ...(input === undefined ? {} : { input }) });
}

/**
 * Records a change in log.md and commits it. A check's commit takes the whole library, because what it commits is
 * what the checker just passed. A tool that changes files on its own (registration, relink) passes `only`, the paths
 * it wrote, so a chapter still being written elsewhere in the library isn't committed under its message: on 4
 * December 2026 a background registration committed a whole unchecked chapter as "source: registered". A check
 * passes `only` too when a session names its own pages, because another session's are unfinished.
 *
 * The message's first line is the summary, and the only part the log keeps. Lines after it are the commit's body.
 * A commit git refuses leaves no line in the log.
 */
export function commitLibrary(root: string, message: string, only?: string[], actor = (process.env.KB_ACTOR ?? '').trim().toLowerCase()): string {
  // Every agent commits under the owner's git identity, so the log line and the commit say which agent it was.
  const by = /^[a-z][a-z0-9-]{0,20}$/.test(actor) ? actor : '';
  const [first, ...rest] = message.replace(/\r\n?/g, '\n').trim().split('\n');
  const subject = first.replace(/\s+/g, ' ').trim();
  const body = rest.join('\n').trim();
  let fresh = false;
  if (!exists(path.join(root, '.git'))) {
    const init = git(root, ['init', '-q']);
    if (init.status !== 0) return `not committed: git init failed (${(init.stderr || '').trim() || 'is git installed?'})`;
    fresh = true;
  } else if (git(root, ['rev-parse', '--verify', '-q', 'HEAD']).status !== 0) fresh = true; // initialised, never committed
  const touched = ['log.md'];
  // A library opened in Obsidian gets an .obsidian folder, at its root or in whichever folder was opened, whose layout
  // file changes with every click. It isn't the library. The line matches the folder at any depth.
  const ignore = path.join(root, '.gitignore');
  if (exists(ignore) && !readText(ignore).split(/\r?\n/).includes('.obsidian/')) {
    fs.appendFileSync(ignore, '.obsidian/\n');
    touched.push('.gitignore');
  }
  const line = `- ${today()} ${by ? `[${by}] ` : ''}${subject}\n`;
  const log = path.join(root, 'log.md');
  const logged = exists(log) ? fs.readFileSync(log) : null;
  fs.appendFileSync(log, logged ? line : `# Library log\n\nOne line per change, oldest first.\n\n${line}`);
  // A library's first commit takes everything in it, whoever makes it.
  const paths = only && !fresh ? [...only, ...touched] : null;
  // A long list of paths goes to git on its input. A command line holds about 32,000 characters on Windows, and a
  // move that rewrites links in a few hundred files names more than that. Short lists go as they always did.
  const long = paths !== null && paths.join(' ').length > 8000;
  const named = !paths ? [] : long ? ['--pathspec-from-file=-', '--pathspec-file-nul'] : ['--', ...paths];
  const list = long ? paths!.join('\0') : undefined;
  git(root, ['add', '-A', ...named], list);
  const commit = git(root, ['commit', '-q', '-m', subject, ...(body ? ['-m', body] : []), ...(by ? ['-m', `Written by: ${by}`] : []), ...(paths ? ['--only', ...named] : [])], list);
  if (commit.status !== 0) {
    const text = `${commit.stdout ?? ''}${commit.stderr ?? ''}`.trim() || String(commit.error?.message ?? '');
    if (/nothing to commit|no changes added/i.test(text)) return 'nothing to commit';
    // The log says what was committed, so a refused commit takes its line back.
    if (logged) fs.writeFileSync(log, logged);
    else fs.rmSync(log, { force: true });
    git(root, ['reset', '-q', '--', 'log.md']);
    return `not committed: ${text.slice(0, 300)}`;
  }
  return `committed ${git(root, ['rev-parse', '--short', 'HEAD']).stdout.trim()}`;
}

type SourceStat = Report['stats']['sources'][number];

/**
 * How far along the library's sources are, in a line: how many are compiled, mapped, part-way or untouched. With
 * `named`, the unfinished ones are named by key, since no topic page may list them yet and a count alone would
 * leave a session to guess which of its sources still wait.
 */
export function sourceCounts(sources: { key: string; state: SourceState }[], named = false): string {
  return STATES.map(state => {
    const group = sources.filter(s => s.state === state);
    if (!group.length) return '';
    const keys = named && state !== 'compiled' && state !== 'retired' ? ` (${keyRanges(group.map(s => s.key)).join(', ')})` : '';
    return `${group.length} ${STATE_WORDS[state]}${keys}`;
  })
    .filter(Boolean)
    .join(', ');
}

/**
 * The line a check with warnings turned off ends with: how many it didn't list, by kind. One course ingest checked with
 * --errors-only from its first hour and met 62 over-long summaries at the end, all at once.
 */
export function hiddenWarnings(warnings: Issue[]): string {
  const kinds = new Map<string, number>();
  for (const w of warnings) kinds.set(w.code, (kinds.get(w.code) ?? 0) + 1);
  const byKind = [...kinds].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([code, n]) => `${n} ${code}`);
  return `${count(warnings.length, 'warning')} not listed (${byKind.join(', ')}). Check with warnings on (without --errors-only) to read them.`;
}

export function formatReport(report: Report, options: { warnings?: boolean; sources?: boolean } = {}): string {
  const out: string[] = [];
  const show = (issue: Issue) => `- ${issue.file}${issue.line ? ':' + issue.line : ''} [${issue.code}] ${issue.message}`;
  out.push(report.errors.length ? `${report.errors.length} ${report.errors.length === 1 ? 'error' : 'errors'} to fix:` : 'No errors.');
  out.push(...report.errors.map(show));
  if (options.warnings !== false && report.warnings.length) out.push('', `${report.warnings.length} ${report.warnings.length === 1 ? 'warning' : 'warnings'} (judgment calls; fix or leave with a reason):`, ...report.warnings.map(show));
  else if (report.warnings.length) out.push('', hiddenWarnings(report.warnings));
  if (report.fixed.length) out.push('', 'Brought in step:', ...report.fixed.map(f => `- ${f}`));
  out.push('', 'Library:');
  for (const t of report.stats.topics) out.push(`- ${t.path}: ${t.principles} principles, ${t.notes} notes (${t.words} words), topic page about ${t.tokens} tokens`);
  const line = (s: SourceStat) =>
    s.mapped_words
      ? `- ${s.key} ${s.id} [${s.status}]: ${s.mapped_words} of ${s.source_words} words mapped${s.unmapped ? ` (not yet: ${s.unmapped})` : ''}; evidence for ${count(s.principles, 'principle')}, cited by ${count(s.notes, 'note')}`
      : `- ${s.key} ${s.id} [${s.status}]: ${s.source_words} words, not mapped yet; evidence for ${count(s.principles, 'principle')}, cited by ${count(s.notes, 'note')}`;
  const sources = report.stats.sources;
  if (options.sources) out.push(...sources.map(line));
  else if (sources.length) {
    // A library holds hundreds of sources, and a check used to print every one on every run. What a session needs
    // from a check is which sources are unfinished, by key, and for the one it is part-way through, the pages its
    // map doesn't cover yet. The library overview maps every source.
    out.push(`- ${count(sources.length, 'source')}: ${sourceCounts(sources, true)}. Set sources to list each one.`);
    out.push(...sources.filter(s => s.state === 'part').map(line));
  }
  if (report.stats.inbox) out.push(`- inbox: ${report.stats.inbox} ${report.stats.inbox === 1 ? 'item' : 'items'} waiting to be woven in`);
  return out.join('\n');
}

// Kept here so the checker stays the one place that knows what a well-formed name is.
export const nameFor = (title: string) => slugify(title);
