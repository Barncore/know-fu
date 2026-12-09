// A source page's "What it changed", drafted from the library and its git history: which principles the source
// added or stands in, which notes are new or revised, and which open questions were written in the topics it
// touched. The writer keeps the verdicts ("sharpened", "qualified"), because they are a reader's judgment; this
// lists the facts they rest on. Before 0.21 five ingest threads wrote their own script for this section.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { asList, asText } from './frontmatter.ts';
import { isRetired, section, splitSections } from './library.ts';
import type { Library, Principle, Source } from './library.ts';
import { git } from './questions.ts';
import { fail, readText, writeText } from './util.ts';

/** Files as a set of commits hold them, fetched in one call to git. Keyed "commit:library path"; null where the commit doesn't hold the file. */
function blobs(root: string, prefix: string, wanted: [string, string][]): Map<string, string | null> {
  const known = new Map<string, string | null>();
  const asked = wanted.filter(([, rel]) => !/[\n\r]/.test(rel));
  if (!asked.length) return known;
  const run = spawnSync('git', ['cat-file', '--batch'], { cwd: root, input: asked.map(([c, rel]) => `${c}:${prefix}${rel}`).join('\n') + '\n', maxBuffer: 1 << 30 });
  const out: Buffer = run.status === 0 ? run.stdout : Buffer.alloc(0);
  let at = 0;
  for (const [c, rel] of asked) {
    const eol = out.indexOf(0x0a, at);
    if (eol < 0) break;
    const head = out.subarray(at, eol).toString('utf8');
    at = eol + 1;
    const blob = /^[0-9a-f]+ blob (\d+)$/.exec(head);
    if (!blob) {
      known.set(`${c}:${rel}`, null);
      continue;
    }
    const size = Number(blob[1]);
    known.set(`${c}:${rel}`, out.subarray(at, at + size).toString('utf8').replace(/\r\n?/g, '\n'));
    at += size + 1;
  }
  return known;
}

type Standing = { link: string; rel: string; how: string; group: 'stands' | 'qualifies' | 'disputes' | 'cites' };
type Status = 'new' | 'gained' | 'had' | 'new-uncommitted';

/** How a principle holds a source: an entry of its own and its stance, a place under another entry's "Restated in", or citations only. */
function standing(p: Principle, key: string): Standing | null {
  const link = `[[${p.topic}#${p.id}]]`;
  const own = p.evidence.find(e => e.key === key);
  if (own) {
    const stance = own.stance || 'no stance';
    return { link, rel: p.rel, how: own.stance ? `${stance} it` : 'an entry with no stance', group: stance === 'qualifies' ? 'qualifies' : stance === 'disputes' ? 'disputes' : 'stands' };
  }
  const under = p.evidence.find(e => e.restated.includes(key));
  if (under) return { link, rel: p.rel, how: `restated under ${under.key}'s entry, which ${under.stance ? `${under.stance} it` : 'gives no stance'}`, group: under.stance === 'qualifies' ? 'qualifies' : under.stance === 'disputes' ? 'disputes' : 'stands' };
  if (p.cites.some(c => c.key === key)) return { link, rel: p.rel, how: 'cited, with no entry and on no "Restated in"', group: 'cites' };
  return null;
}

/**
 * The draft for one source. "New" and "revised" are measured against `since`, by default the commit that registered
 * the source, since registration commits the source's folder alone and everything after it is the source's ingest
 * (and any other work done meanwhile, which is why a page new since then is checked for whether it named this source
 * from its first commit).
 */
export function draftChanged(lib: Library, source: Source, options: { since?: string } = {}): string {
  const root = lib.root;
  const key = source.key;
  const names = new RegExp(`(?<![A-Za-z0-9])${key}(?![A-Za-z0-9])`);
  const principles = lib.topics.flatMap(t => t.principles).flatMap(p => {
    const s = standing(p, key);
    return s ? [{ p, s }] : [];
  });
  const notes = lib.notes.filter(n => !isRetired(n) && (asList(n.fm.sources).includes(key) || n.cites.some(c => c.key === key)));

  // The commit to measure from, and what each page was then and when it was first committed.
  const inGit = git(root, ['rev-parse', '--verify', '-q', 'HEAD']).ok;
  const prefix = inGit ? git(root, ['rev-parse', '--show-prefix']).out.trim() : '';
  let base = '';
  let baseSaid = '';
  if (inGit && options.since) {
    const r = git(root, ['rev-parse', '--verify', '-q', `${options.since}^{commit}`]);
    if (!r.ok) fail('NOT_FOUND', `No commit "${options.since}" in the library's history.`);
    base = r.out.trim();
    baseSaid = `${base.slice(0, 7)} (given with --since)`;
  } else if (inGit) {
    const added = git(root, ['log', '--diff-filter=A', '--format=%H', '--', `sources/${source.id}/source.md`]).out.trim().split('\n').filter(Boolean);
    base = added.at(-1) ?? git(root, ['rev-parse', 'HEAD']).out.trim();
    baseSaid = added.length ? `${base.slice(0, 7)}, the commit that registered ${key}` : `${base.slice(0, 7)}, the last commit (${key}'s registration isn't committed)`;
  }
  const rels = [...principles.map(x => x.p.rel), ...notes.map(n => n.rel)];
  const topics = [...new Set([...principles.map(x => x.p.topic), ...notes.map(n => n.topic)])];
  const topicRel = (t: string) => `knowledge/${t}/TOPIC.md`;
  const atBase = new Set<string>();
  const firstAdd = new Map<string, string>();
  let then = new Map<string, string | null>();
  if (base) {
    for (const f of git(root, ['ls-tree', '-r', '--name-only', base, '--', 'knowledge']).out.split('\n')) if (f) atBase.add(f);
    // Newest first, so the first commit seen for a path is the one that added it last.
    let commit = '';
    for (const line of git(root, ['log', '--relative', '--diff-filter=A', '--name-only', '--format=@%H', `${base}..HEAD`, '--', 'knowledge']).out.split('\n')) {
      if (line.startsWith('@')) commit = line.slice(1);
      else if (line && !firstAdd.has(line)) firstAdd.set(line, commit);
    }
    then = blobs(root, prefix, [...rels.filter(r => atBase.has(r)).map(r => [base, r] as [string, string]), ...rels.filter(r => firstAdd.has(r)).map(r => [firstAdd.get(r)!, r] as [string, string]), ...topics.map(t => [base, topicRel(t)] as [string, string])]);
  }
  const status = (rel: string): Status => {
    if (!base) return 'had';
    if (atBase.has(rel)) return names.test(then.get(`${base}:${rel}`) ?? '') ? 'had' : 'gained';
    const added = firstAdd.get(rel);
    if (!added) return 'new-uncommitted';
    return names.test(then.get(`${added}:${rel}`) ?? '') ? 'new' : 'gained';
  };
  const current = (rel: string) => readText(path.join(root, rel)).replace(/\r\n?/g, '\n');

  const out: string[] = [`${key} · ${source.id}${base ? `, measured from ${baseSaid}` : ' (the library has no git history, so nothing is marked new)'}`];
  const tagged = principles.map(x => ({ ...x, st: status(x.p.rel) }));
  out.push('', `Principles that hold it (${tagged.length}):`);
  const word: Record<Status, string> = { new: 'new', 'new-uncommitted': 'new, not committed yet', gained: 'gained it', had: 'already named it' };
  for (const x of tagged) out.push(`- ${word[x.st]}: ${x.s.link}, ${x.s.how}`);
  if (!tagged.length) out.push('- none');

  const noteStatus = notes.map(n => {
    const st = status(n.rel);
    const was = then.get(`${base}:${n.rel}`);
    const revised = st === 'gained' || (st === 'had' && base && was !== undefined && was !== null && was !== current(n.rel));
    return { n, st, revised };
  });
  out.push('', `Notes that cite it (${notes.length}):`);
  for (const x of noteStatus) out.push(`- ${x.st === 'new' || x.st === 'new-uncommitted' ? word[x.st] : x.revised ? 'revised' : 'unchanged'}: [[${x.n.slug}]] (${x.n.topic})`);
  if (!notes.length) out.push('- none');

  // Open questions in the topics it touched: those that cite it, and those written since the base that name a page
  // listed above. Every question written since would name a whole course's when its lessons were registered together.
  const questions: string[] = [];
  const named = (line: string) =>
    principles.some(x => line.includes(`#${x.p.id}]]`) || line.includes(`#${x.p.id}|`)) || notes.some(n => line.includes(`[[${n.slug}]]`) || line.includes(`[[${n.slug}|`));
  for (const t of topics) {
    const topic = lib.topics.find(x => x.path === t);
    const block = topic && section(topic.sections, 'Open questions');
    if (!block) continue;
    const before = base ? then.get(`${base}:${topicRel(t)}`) : null;
    const old = new Set(
      (before ? (splitSections(before, 0).find(s => s.title.toLowerCase() === 'open questions')?.raw ?? '') : '')
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean),
    );
    for (const line of block.raw.split('\n').map(l => l.trim())) {
      if (!/^[-*]\s/.test(line)) continue;
      const cites = new RegExp(`\\[${key}[\\s\\]]`).test(line);
      const fresh = !!base && !old.has(line) && named(line);
      if (cites || fresh) questions.push(`- ${t}${cites ? ', cites it' : ''}${fresh ? ', written since and names a page above' : ''}: ${line.replace(/^[-*]\s+/, '')}`);
    }
  }
  out.push('', `Open questions that cite it, or were written since and name a page above (${questions.length}):`, ...(questions.length ? questions : ['- none']));

  const list = (xs: string[]) => xs.join(', ') || '(none)';
  const isNew = (st: Status) => st === 'new' || st === 'new-uncommitted';
  const older = tagged.filter(x => !isNew(x.st));
  out.push(
    '',
    'Draft (choose the verdict for each principle under "Strengthened or sharpened", say what it changed in each, and write what it leaves open):',
    '',
    `- **Added:** ${list(tagged.filter(x => isNew(x.st) && x.s.group !== 'cites').map(x => `${x.s.link} (${x.s.how})`))}`,
    `- **Strengthened or sharpened:** ${list(older.filter(x => x.s.group === 'stands').map(x => `${x.s.link} (${x.s.how})`))}`,
    `- **Qualified:** ${list(older.filter(x => x.s.group === 'qualifies').map(x => x.s.link))}`,
    `- **Disputed:** ${list(older.filter(x => x.s.group === 'disputes').map(x => x.s.link))}`,
    `- **New notes:** ${list(noteStatus.filter(x => isNew(x.st)).map(x => `[[${x.n.slug}]]`))}`,
    `- **Revised notes:** ${list(noteStatus.filter(x => !isNew(x.st) && x.revised).map(x => `[[${x.n.slug}]]`))}`,
    '- **Leaves open:** ',
  );
  const bare = tagged.filter(x => x.s.group === 'cites');
  if (bare.length) out.push('', `Cited with no entry of its own, so the topic page doesn't count it: ${bare.map(x => x.s.link).join(', ')}. Give it an entry, put it under an entry's "Restated in", or leave it out of this section.`);
  return out.join('\n');
}

export type Filled = { key: string; outcome: 'filled' | 'added a paragraph' | 'already there' | 'problem'; detail: string };

/**
 * Writes each source's "What it changed" from a map of key to text: in place of the placeholder, or as one more
 * paragraph at the end of a section already written, which is how a source a later topic draws on gets its second
 * paragraph. A page with no placeholder left anywhere is marked compiled.
 */
export function fillChanged(lib: Library, texts: Record<string, unknown>): Filled[] {
  const out: Filled[] = [];
  for (const [ref, value] of Object.entries(texts)) {
    const text = String(value ?? '').trim();
    const source = lib.sources.find(s => s.id === ref) ?? lib.sources.find(s => s.key === ref.toUpperCase());
    if (!source) {
      out.push({ key: ref, outcome: 'problem', detail: `no source has the key or id "${ref}"; nothing was written for it.` });
      continue;
    }
    if (!text) {
      out.push({ key: source.key, outcome: 'problem', detail: 'the text is empty; nothing was written.' });
      continue;
    }
    const file = source.file;
    const lines = readText(file).replace(/\r\n?/g, '\n').split('\n');
    const start = lines.findIndex(l => /^## What it changed\s*$/i.test(l));
    if (start < 0) {
      out.push({ key: source.key, outcome: 'problem', detail: 'the page has no "## What it changed" heading; nothing was written.' });
      continue;
    }
    let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
    if (end < 0) end = lines.length;
    const body = lines.slice(start + 1, end);
    const todo = body.findIndex(l => l.trim().startsWith('TODO:'));
    let outcome: Filled['outcome'];
    if (todo >= 0) {
      lines.splice(start + 1 + todo, 1, ...text.split('\n'));
      outcome = 'filled';
    } else if (body.join('\n').includes(text)) {
      out.push({ key: source.key, outcome: 'already there', detail: 'the section already holds this text.' });
      continue;
    } else {
      // After the section's last line of text, so a section further down the page keeps its place.
      let last = end - 1;
      while (last > start && !lines[last].trim()) last--;
      lines.splice(last + 1, 0, '', ...text.split('\n'));
      outcome = 'added a paragraph';
    }
    let page = lines.join('\n');
    const left = page.split('\n').filter(l => l.trim().startsWith('TODO:')).length;
    const marked = !left && /^status: registered\s*$/m.test(page);
    if (marked) page = page.replace(/^status: registered\s*$/m, 'status: compiled');
    writeText(file, page);
    out.push({ key: source.key, outcome, detail: left ? `${left} other TODO ${left === 1 ? 'line remains' : 'lines remain'}, so its status stays ${asText(source.fm.status) || 'as it was'}.` : marked ? 'status set to compiled.' : `status ${asText(source.fm.status)}.` });
  }
  return out;
}
