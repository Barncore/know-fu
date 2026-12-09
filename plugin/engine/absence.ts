// Absence lines: sentences in a principle or a note saying that a source or a teacher leaves something out.
//
// "He never sizes it", "no lesson gives a stop", "every case was chosen after the fact". Such a sentence is a claim
// about everything a teacher said, and it is checked only by reading all of it. In December 2026 checkers who did
// that judged 282 of 949 such sentences in the owner's library wrong or partly wrong, most of them refuted by another
// lesson of the same teacher that the writer of the page never had in hand. The engine finds the sentences and the
// pages that might refute each; whether one does is the reading agent's call.
//
// The detector is a list of patterns, measured on 10 December 2026: it found 247 of the 281 sentences the checkers
// flagged, on the line they flagged, and a random 40 of its matches in the library held 30 absence lines. Its misses
// are sentences with no word of absence in them ("All his cases are on the 1-hour"), which no pattern can tell from a
// description. A pattern that matched many sentences and added few of the flagged ones was taken out.
import fs from 'node:fs';
import { asList } from './frontmatter.ts';
import { CITE, evidenceKeys, familyOf, isRetired, keyRanges, sourceByKey, sourceName, withoutCode } from './library.ts';
import type { Doc, Library, Source } from './library.ts';
import { git, under } from './questions.ts';
import { search } from './search.ts';
import { exists, fail } from './util.ts';

export type Absence = { file: string; rel: string; line: number; sentence: string };

// The verbs a teacher leaves undone in an absence line: says, defines, sizes, shows. Verbs that as often describe the
// market or the teacher's own practice ("price never returned", "he doesn't use a stop", "never tested", "a pack
// never opened") are left out.
const DONE =
  'say|says|said|define|defines|defined|give|gives|gave|given|show|shows|showed|shown|state|states|stated|size|sizes|sized|measure|measures|measured|count|counts|counted|mention|mentions|mentioned|name|names|named|fix|fixes|fixed|specify|specifies|specified|explain|explains|explained|reconcile|reconciles|reconciled|settle|settles|settled|quantify|quantifies|quantified|address|addresses|addressed|weigh|weighs|weighed|answer|answers|answered|list|lists|listed|spell|spells|spelled|draw|draws|drew|drawn|set|sets|tell|tells|told|offer|offers|offered|discuss|discusses|discussed|clarify|clarifies|clarified|distinguish|distinguishes|distinguished|separate|separates|separated|compare|compares|compared|price|prices|priced|cover|covers|covered|report|reports|reported|present|presents|presented|restate|restates|restated|print|prints|printed|put|puts|treat|treats|treated|rule|rules|ruled|cite|cites|cited|mark|marks|marked|label|labels|labelled|record|records|recorded|provide|provides|provided|connect|connects|connected|link|links|linked|tie|ties|tied|relate|relates|related|re-?reads?|speaks?|spoken|contradicts?|contradicted|withdraws?|withdrew|withdrawn|revises?|revised';

// What a teacher leaves out: a number, a rule, a stop. These follow any "no".
const GAP =
  'numbers?|thresholds?|measures?|measurements?|sizes?|baselines?|definitions?|rules?|tests?|tolerances?|counts?|data|stops?|targets?|triggers?|results?|cases?|examples?|minimums?|minima|maximums?|limits?|mechanisms?|figures?|samples?|buffers?|distances?|statistics?|reasons?|outcomes?|rulings?|weights?|timeframes?|mentions?|evidence|failures?|failed|multiples?|ratios?|percentages?|criteri(?:on|a)|order types?|entries|entry|invalidation|way|method|procedure|guidance|instructions?|track record|backtest|probabilit(?:y|ies)|odds|win rate|hit rate|frequency|tally|cutoff|cut-off|lookback|parameters?|labels?|spreads?|intervals?|ablation|variance|error bars?|replication|seeds?|repeats?';
// Nouns that are a gap after "gives no" and as often a description after "with no" ("a move with no key level").
const GIVEN_GAP = `${GAP}|levels?|prices?|ranges?|times?|dates?|records?|references?|windows?|filters?|charts?|live|replays?|answers?|values?|lengths?|durations?|depths?|speeds?|widths?|heights?|periods?|conditions?|settings?|inputs?|stud(?:y|ies)|lists?|losers?|caps?|floors?|ceilings?|bounds?`;

const PATTERNS: RegExp[] = [
  // "never says", "is never defined", "never sized".
  new RegExp(`\\bnever\\s+(?:(?:really|once|quite|actually|explicitly|directly|clearly|fully|again|himself|herself|themselves|in)\\s+)?(?:${DONE})\\b`, 'i'),
  // "never a count", mid-sentence only: "Never a range" opening a sentence is a teacher's rule.
  /(?<=\S\s+)never\s+(?:a|an|any|one|in\s+(?:one|a|any|words|numbers))\b/i,
  // "doesn't say", "did not define", "does not show which".
  new RegExp(`\\b(?:doesn['’]t|does not|don['’]t|do not|didn['’]t|did not)\\s+(?:\\w+\\s+)?(?:${DONE})\\b`, 'i'),
  // "not stated", "isn't defined", "not a stated rule".
  /\b(?:not|nowhere|never)\s+(?:(?:clearly|explicitly|directly|really|ever|once|yet|separately|further|precisely)\s+)?(?:given|stated|defined|sized|measured|said|specified|shown|explained|counted|tested|named|fixed|settled|quantified|answered|addressed|mentioned|spelled out|spelt out|drawn|listed|covered|reconciled|discussed|priced|ruled|made explicit|put in numbers|numbered)\b/i,
  /n['’]t\s+(?:(?:clearly|explicitly|directly|really|ever|once|yet|separately|further|precisely)\s+)?(?:given|stated|defined|sized|measured|said|specified|shown|explained|counted|tested|named|fixed|settled|quantified|answered|addressed|mentioned|spelled out|drawn|listed|covered|reconciled|discussed)\b/i,
  /\bnot\s+(?:a|an)\s+(?:stated|given|defined|fixed|measured|counted|tested)\b/i,
  // "nothing measures it", "neither lesson says", "none of the sessions shows".
  new RegExp(`\\b(?:nothing|nobody|no one|none\\s+of\\s+(?:the|his|her|their|its|these|those)|neither)\\s+(?:[\\w'-]+\\s+){0,3}?(?:${DONE})\\b`, 'i'),
  // "he says nothing about", "but he shows none".
  new RegExp(`\\b(?:${DONE})\\s+(?:nothing|none)\\b`, 'i'),
  // "rests on one schematic", "shown on one drawn diagram".
  /\b(?:rests?|resting|support is|supported|shown|shows? (?:it|this|that|the \w+)|assertion|asserted)\s+(?:only\s+)?on\s+(?:one|two|three|a single|a handful)\b/i,
  // "undefined", "unsized", "left unsaid".
  /\b(?:undefined|unsized|unstated|unanswered|unmeasured|unspecified|unquantified|unsaid|unexplained|unsettled|unshown|unnamed|uncounted|unpriced|unreconciled|unaddressed)\b/i,
  // "gives no level", "names no stop".
  new RegExp(`\\b(?:gives?|gave|states?|stated|shows?|showed|offers?|offered|sets?|names?|named|draws?|provides?|provided|lists?|says|said|reports?|reported|prints?|printed|defines?|mentions?|records?|cites?|specifies)\\s+no\\s+(?:[\\w'-]+\\s+){0,3}?(?:${GIVEN_GAP})\\b`, 'i'),
  // "has no number", "with no threshold", "there is no stopping rule", "No tolerance is given", "**Stop:** no rule".
  new RegExp(`(?:\\b(?:has|have|had|with|without|carries|carry|gets?|adds?|added|holds?|brings?|leaves?|left|puts?|comes? with|and|there (?:is|are|was|were))\\s+|^|[.;:!?(,]\\s*|\\*\\*\\s*|^\\s*[-*]\\s+)no\\s+(?:[\\w'-]+\\s+){0,3}?(?:${GAP})\\b`, 'i'),
  // "leaves it open", "left to the trader", "stays open", "the question is open".
  /\b(?:leaves?|left|leaving)\b[^.;,]{0,60}?\b(?:open|unsaid|unanswered|out|to the (?:trader|reader|plan|discretion)|undecided|aside)\b/i,
  /\b(?:stays?|remains?|is|are|still)\s+(?:an?\s+)?(?:open|unanswered|unclear|unknown|unresolved)\b/i,
  // "missing for a backtest", "absent from", "omits". A bare "lacks" or "is missing" is as often about the subject.
  /\b(?:missing for|absent from|omits?|omitted|skips? over|leaves? out|left out)\b/i,
  // "without saying", "without giving".
  /\bwithout\s+(?:saying|stating|giving|showing|naming|defining|explaining|weighing|sizing|measuring|counting|any\s+(?:number|rule|threshold|data|count|measure|test|case|stop|target))\b/i,
  // Cases picked after the fact: the source shows no case it didn't choose.
  /\b(?:chosen|picked|selected)\b[^.;]{0,40}?\b(?:after|in hindsight|once)\b|\bhand-?picked\b|\bafter the fact\b|\bin hindsight\b|\bcherry-?picked\b/i,
  // "by example only", "only drawn", "shown only on".
  /\b(?:by|in|through)\s+examples?\s+only\b|\bonly\s+(?:by|through|in)\s+examples?\b|\bonly\s+(?:drawn|asserted|implied|shown|stated|named|pointed at|sketched)\b|\b(?:shown|given|stated|drawn|named)\s+only\b/i,
  // "his one graded case", "the only losing trade": one of a kind says there is no other.
  /\b(?:the|his|her|their|its)\s+(?:only|one|single|sole)\s+(?:[\w'-]+\s+){0,3}?(?:case|example|number|threshold|rule|test|trade|failure|loss|losing|weight|measure|live|real|stated|fixed|graded|worked|answer|limit|exception|minimum|figure|chart|replay|statistic|count|source|lesson|data|mention|definition|filter|instance)\b/i,
  // "every case shown worked".
  /\b(?:every|each|all)\s+(?:[\w'-]+\s+){0,3}?(?:case|cases|example|examples|chart|charts|trade|trades)\b[^.;]{0,60}?\b(?:worked|won|winners?|succeeded|chosen|picked|played out)\b/i,
];

/**
 * A line with the words inside quotation marks, links and citations blanked to the same length. A source's own
 * words ("does not record this fact") are not the page saying what the source leaves out, and a sentence that ends
 * inside a quotation doesn't end the page's sentence.
 */
function masked(line: string): string {
  return line
    .replace(/"[^"\n]*"|“[^”\n]*”/g, m => {
      // A quotation that ends a sentence keeps its full stop, so the page's next sentence starts after it.
      const end = /[.!?…]$/.test(m.slice(0, -1)) ? 1 : 0;
      return m[0] + 'q'.repeat(Math.max(0, m.length - 2 - end)) + m.slice(m.length - 1 - end);
    })
    .replace(/\[\[[^\]\n]*\]\]/g, m => ' '.repeat(m.length))
    .replace(/\[[A-Z][A-Z0-9]{1,11} [^\]\n]+\]/g, m => ' '.repeat(m.length));
}

/** Sentences of one line, each with its masked twin: split where a sentence ends and the next begins with a capital. */
function split(line: string): { sentence: string; mask: string }[] {
  const mask = masked(line);
  const out: { sentence: string; mask: string }[] = [];
  const boundary = /(?<=[.!?…]["”’)]?)\s+(?=["“(\[*_]?[A-Z0-9])/g;
  let start = 0;
  for (const m of mask.matchAll(boundary)) {
    out.push({ sentence: line.slice(start, m.index), mask: mask.slice(start, m.index) });
    start = m.index! + m[0].length;
  }
  out.push({ sentence: line.slice(start), mask: mask.slice(start) });
  return out.map(s => ({ sentence: s.sentence.trim(), mask: s.mask.trim() })).filter(s => s.sentence);
}

export const sentencesOf = (line: string): string[] => split(line).map(s => s.sentence);

// An instruction to the reader ("Do not read use as benefit") says nothing about a source.
const IMPERATIVE = /^(?:[-*]\s+|\d+\.\s+)?(?:\*\*[^*]{1,80}\*\*:?\s*)?(?:do not|don['’]t)\b/i;
const test = (mask: string) => !IMPERATIVE.test(mask) && PATTERNS.some(p => p.test(mask));

/** Which patterns a sentence matches, by index: for measuring the detector, not for deciding anything. */
export const patternsOf = (sentence: string): number[] => (IMPERATIVE.test(masked(sentence)) ? [] : PATTERNS.flatMap((p, i) => (p.test(masked(sentence)) ? [i] : [])));

/** Whether a sentence says that a source or a teacher leaves something out. */
export const isAbsence = (sentence: string): boolean => test(masked(sentence));

// "Would change if" and "In general terms" say what a finding would be, not what a source left out.
const HYPOTHETICAL = /^\s*[-*]\s+\*\*(?:would change if|in general terms):?\*\*/i;

/**
 * The absence sentences of one principle or note, by line, counted from 1 with the frontmatter. Of the frontmatter
 * only the summary is read, since the topic page shows it. Headings and the generated "## Notes" list are left
 * out. A connection's reason is read: "Both are unsized" there was a claim a checker found wrong.
 */
export function absencesIn(text: string): { line: number; sentence: string }[] {
  const lines = withoutCode(text.replace(/\r\n?/g, '\n')).split('\n');
  const out: { line: number; sentence: string }[] = [];
  const take = (line: string, n: number) => {
    for (const s of split(line)) if (test(s.mask)) out.push({ line: n, sentence: s.sentence.replace(/^[-*]\s+|^\d+\.\s+/, '') });
  };
  let i = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, j) => j > 0 && l.trim() === '---');
    if (end > 0) {
      for (let j = 1; j < end; j++) {
        const summary = /^summary:\s*(.*)$/.exec(lines[j]);
        if (summary) take(summary[1].replace(/^"(.*)"$/, '$1').replace(/\\"/g, '"'), j + 1);
      }
      i = end + 1;
    }
  }
  let skip = false;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (/^#{1,6}\s/.test(line)) {
      if (/^##\s/.test(line)) skip = /^##\s+notes\s*$/i.test(line);
      continue;
    }
    // A table row is data ("no reliable change"), not a sentence about a source.
    if (skip || !line.trim() || HYPOTHETICAL.test(line) || /^\s*\|/.test(line)) continue;
    take(line, i + 1);
  }
  return out;
}

/** Whether a library path is a principle file or a note, the pages absence lines are looked for in. */
export const isPage = (rel: string) => /^knowledge\/[^/]+\/[^/]+\/(principles|notes)\/[^/]+\.md$/.test(rel);

type Page = { doc: Doc; ref: string; topic: string; keys: Set<string> };

/** Every principle and note that isn't retired, with its ref and the source keys it cites or rests on. */
function pagesOf(lib: Library): Page[] {
  const out: Page[] = [];
  for (const topic of lib.topics)
    for (const p of topic.principles) out.push({ doc: p, ref: `${topic.path}#${p.id}`, topic: topic.path, keys: new Set([...p.cites.map(c => c.key), ...evidenceKeys(p)]) });
  for (const n of lib.notes) if (!isRetired(n)) out.push({ doc: n, ref: n.slug, topic: n.topic, keys: new Set([...n.cites.map(c => c.key), ...asList(n.fm.sources)]) });
  return out;
}

/** Every absence line in the library's principles and notes, read from the files as they stand. */
export function libraryAbsences(lib: Library): Absence[] {
  const out: Absence[] = [];
  for (const { doc } of pagesOf(lib)) if (exists(doc.file)) for (const a of absencesIn(fs.readFileSync(doc.file, 'utf8'))) out.push({ file: doc.file, rel: doc.rel, ...a });
  return out;
}

/** A family's sources, and the words that name its teacher in running text: the family and each first author. */
function teacher(lib: Library, family: string): { sources: Source[]; names: string[] } {
  const sources = lib.sources.filter(s => familyOf(s) === family);
  const names = [family.replace(/[-_]+/g, ' '), ...sources.map(sourceName)].map(n => n.toLowerCase().trim()).filter(n => n.length > 2);
  return { sources, names: [...new Set(names)] };
}

const familyOfKey = (lib: Library, key: string) => {
  const source = sourceByKey(lib, key);
  return source ? familyOf(source) : '';
};

/**
 * The teachers an absence line on a page is about. A page that cites one teacher speaks of that teacher throughout.
 * On a page that cites several, a line belongs to the teachers it names or cites; failing that, to the source whose
 * evidence entry it sits in; failing that, to the teacher the page cites most, since "he never says" in a Merit line
 * is said of the page's main teacher far more often than of a second one.
 */
function teachersOf(lib: Library, page: Page, lines: string[], at: number, names: Map<string, string[]>): string[] {
  const counts = new Map<string, number>();
  for (const c of page.doc.cites) {
    const f = familyOfKey(lib, c.key);
    if (f) counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  for (const k of page.keys) {
    const f = familyOfKey(lib, k);
    if (f && !counts.has(f)) counts.set(f, 0);
  }
  const families = [...counts.keys()];
  if (families.length <= 1) return families;
  const line = lines[at - 1] ?? '';
  const lower = line.toLowerCase();
  const named = families.filter(f => {
    if (!names.has(f)) names.set(f, teacher(lib, f).names);
    return names.get(f)!.some(n => lower.includes(n)) || [...line.matchAll(new RegExp(CITE.source, 'g'))].some(m => familyOfKey(lib, m[1]) === f);
  });
  if (named.length) return named;
  for (let i = at - 1; i >= 0; i--) {
    const head = /^###\s+.*\(([A-Z][A-Z0-9]{1,11})\)|^###\s+([A-Z][A-Z0-9]{1,11})\s*:/.exec(lines[i]);
    if (head) return [familyOfKey(lib, head[1] ?? head[2])].filter(Boolean);
    if (/^##\s/.test(lines[i])) break;
  }
  const most = Math.max(...counts.values());
  return families.filter(f => counts.get(f) === most);
}

/**
 * The words to search with: the sentence with each citation cut to its key, so pages citing the same lesson rank
 * higher, since another passage of that lesson is where an absence line most often turns out wrong.
 */
const queryOf = (sentence: string) =>
  sentence
    .replace(new RegExp(CITE.source, 'g'), ' $1 ')
    .replace(/\s+/g, ' ')
    .trim();

/** How many pages the word search lists beside each absence line, as for an open question. */
export const NEAR = 8;

/** The pages that share most of a line's words, its own page left out: where to look for what refutes it. */
function nearPages(lib: Library, sentence: string, own: string): string[] {
  return search(lib, queryOf(sentence), { tiers: ['principle', 'note'], limit: NEAR + 4 })
    .map(hit => hit.ref)
    .filter(ref => ref !== own)
    .slice(0, NEAR);
}


/** A teacher as a reader knows them: the first author of the family's first source, or the family itself. */
function labelOf(lib: Library, family: string): string {
  const first = lib.sources.find(s => familyOf(s) === family);
  return first ? sourceName(first) : family;
}

/** A long sentence cut for a list; the line number leads to the whole of it. */
const clip = (sentence: string) => (sentence.length > 240 ? sentence.slice(0, 237) + '…' : sentence);

export type AbsenceWeighOptions = { since?: string; scope?: string; only?: string[] };

/** Keys cited in the library's knowledge pages at a commit, read from git: one call, whatever the library's size. */
function keysCitedAt(root: string, commit: string): Set<string> {
  const run = git(root, ['grep', '-h', '-o', '-E', '\\[[A-Z][A-Z0-9]{1,11} [0-9ps]', commit, '--', 'knowledge']);
  return new Set(run.out.split('\n').flatMap(l => /^\[([A-Z][A-Z0-9]{1,11}) /.exec(l)?.[1] ?? []));
}

export type WeighedAbsence = Absence & { ref: string; fresh: boolean; teachers: string[]; near: string[] };

/**
 * The absence lines to weigh at the end of an ingest: each one written since `since` (default: the work not yet
 * committed), and each one about a teacher whose family gained a source in that time, since the new lesson may be
 * where the teacher says it. A family gains a source when a source of it is cited in a principle or a note for the
 * first time: sources are registered at the start of an ingest and cited days later. Beside each line, the pages the
 * word search ranks highest for it. Replayed on 256 lines checkers found wrong, a page citing the refuting moment was
 * among the 8 by words for 156, by meaning for 105, and among 8 random pages of the topic for 109.
 */
export function absencesToWeigh(lib: Library, options: AbsenceWeighOptions = {}): { since: string; gained: Map<string, string[]>; lines: WeighedAbsence[] } {
  const sinceRef = options.since ?? 'HEAD';
  const since = git(lib.root, ['rev-parse', '--verify', `${sinceRef}^{commit}`]).out.trim();
  if (!since) fail('INVALID', `"${sinceRef}" isn't a commit in the library's history. Give the commit from before the ingest began, or leave since out for the work not yet committed.`);
  const scope = options.scope?.replace(/\/+$/, '');
  const all = pagesOf(lib);
  const pages = all.filter(p => (!scope || p.topic === scope || p.topic.split('/')[0] === scope) && (!options.only?.length || under(p.doc.rel, options.only)));

  const before = keysCitedAt(lib.root, since);
  const gained = new Map<string, string[]>();
  for (const key of new Set(all.flatMap(p => p.doc.cites.map(c => c.key)))) {
    const f = familyOfKey(lib, key);
    if (f && !before.has(key)) gained.set(f, [...(gained.get(f) ?? []), key]);
  }

  // Only a file that differs from `since` can hold a line written since; the rest are read once, from disk.
  const changed = new Set(
    [...git(lib.root, ['diff', '--name-only', '-z', since]).out.split('\0'), ...git(lib.root, ['ls-files', '--others', '--exclude-standard', '-z']).out.split('\0')].filter(Boolean),
  );
  const names = new Map<string, string[]>();
  const lines: WeighedAbsence[] = [];
  for (const page of pages) {
    if (!exists(page.doc.file)) continue;
    const text = fs.readFileSync(page.doc.file, 'utf8');
    const found = absencesIn(text);
    if (!found.length) continue;
    const fileLines = text.replace(/\r\n?/g, '\n').split('\n');
    let old: Set<string> | null = null;
    if (changed.has(page.doc.rel)) {
      const then = git(lib.root, ['show', `${since}:${page.doc.rel}`]);
      old = new Set(then.ok ? then.out.replace(/\r\n?/g, '\n').split('\n').map(l => l.trim()) : []);
    }
    for (const a of found) {
      const fresh = !!old && !old.has(fileLines[a.line - 1].trim());
      const teachers = fresh ? [] : teachersOf(lib, page, fileLines, a.line, names).filter(f => gained.has(f));
      if (!fresh && !teachers.length) continue;
      lines.push({ file: page.doc.file, rel: page.doc.rel, ...a, ref: page.ref, fresh, teachers, near: nearPages(lib, a.sentence, page.ref) });
    }
  }
  return { since, gained, lines };
}

/**
 * The absence part of `questions --weigh`. Each page a line is listed beside is numbered once, in a key above the
 * lines: on one course ingest the same few dozen pages came back for most of its 300 lines, and writing each ref
 * out on every line doubled the list.
 */
export function weighAbsences(lib: Library, options: AbsenceWeighOptions = {}): string {
  const { since, gained, lines } = absencesToWeigh(lib, options);
  const sinceRef = options.since ?? 'HEAD';
  const span = sinceRef === 'HEAD' ? 'the work not yet committed' : `what changed since ${sinceRef} (${since.slice(0, 7)})`;
  const scope = options.scope?.replace(/\/+$/, '');
  if (!lines.length) return `No absence line was written in ${span}${scope ? `, in ${scope}` : ''}, and none is about a teacher who gained a source in it.`;
  const numbers = new Map<string, number>();
  for (const l of lines) for (const r of l.near) if (!numbers.has(r)) numbers.set(r, numbers.size + 1);
  const out: string[] = [];
  let last = '';
  for (const l of lines) {
    if (l.ref !== last) out.push('', `## ${l.rel}`);
    last = l.ref;
    const why = l.fresh ? 'written' : `${l.teachers.map(f => labelOf(lib, f)).join(', ')} gained a source`;
    out.push(`- ${l.line}, ${why}: ${clip(l.sentence)}`, `  near: ${l.near.map(r => numbers.get(r)).join(', ') || 'none'}`);
  }
  const written = lines.filter(l => l.fresh).length;
  const teachers = [...gained].map(([f, keys]) => `${labelOf(lib, f)} (${keyRanges(keys).join(', ')})`);
  return [
    `Absence lines to weigh against ${span}${scope ? `, in ${scope}` : ''}: ${written} written and ${lines.length - written} about a teacher who gained a source${teachers.length ? ` (${teachers.join('; ')})` : ''}, on ${new Set(lines.map(l => l.ref)).size} pages.`,
    `An absence line says a source leaves something out, and a later lesson of the same teacher is where it most often turns out wrong. Each line comes with its line number and the ${NEAR} principles and notes that share most of its words, its own page left out, by their numbers in the key below. For each, leave it, link the page that bears on it, or fix the line to what the sources say; the ingest guide's "The second source and after" says what to ask. The engine decides nothing.`,
    '',
    'Key:',
    ...[...numbers].map(([r, n]) => `${n} ${r}`),
    ...out,
  ].join('\n');
}

/**
 * The absence lines the library holds for one teacher, for the dispatch of the next reader of that teacher's
 * sources: each with its page and line, so a reader who meets the thing said can name the line it refutes.
 */
export function absenceGaps(lib: Library, family: string, scope?: string): string {
  const known = [...new Set(lib.sources.map(familyOf))];
  let match = known.find(f => f === family) ?? known.find(f => f.toLowerCase() === family.toLowerCase().trim().replace(/\s+/g, '-'));
  if (!match) {
    const source = sourceByKey(lib, family.trim());
    if (!source) fail('NOT_FOUND', `No family "${family}". Name a family as the source pages write it, or one of its source keys. Families with more than one source: ${known.filter(f => lib.sources.filter(s => familyOf(s) === f).length > 1).join(', ') || 'none'}.`);
    match = familyOf(source);
  }
  const names = new Map<string, string[]>();
  const out: string[] = [];
  let count = 0;
  const where = scope?.replace(/\/+$/, '');
  for (const page of pagesOf(lib)) {
    if (!exists(page.doc.file) || (where && page.topic !== where && page.topic.split('/')[0] !== where)) continue;
    const text = fs.readFileSync(page.doc.file, 'utf8');
    const fileLines = text.replace(/\r\n?/g, '\n').split('\n');
    const lines = absencesIn(text).filter(a => teachersOf(lib, page, fileLines, a.line, names).includes(match));
    if (!lines.length) continue;
    count += lines.length;
    out.push('', page.doc.rel, ...lines.map(a => `- ${a.line}: ${a.sentence}`));
  }
  const keys = keyRanges(lib.sources.filter(s => familyOf(s) === match).map(s => s.key)).join(', ');
  const label = `${labelOf(lib, match)} (${keys})`;
  if (!count) return `No absence line ${where ? `in ${where}` : 'in the library'} is about ${label}.`;
  return [
    `Absence lines about ${label}${where ? ` in ${where}` : ''}: ${count} on ${out.filter(l => l.startsWith('knowledge/')).length} pages. Each says the teacher leaves something out. A reader of this teacher's sources who meets the thing said names the page and line it refutes, with the citation.`,
    ...out,
  ].join('\n');
}
