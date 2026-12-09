// A check of named files, for an agent that answers for those files alone: a reader's notes, a writer's drafts, the
// pages one session changed. It reads and never writes: no lock, no generated parts rebuilt, no search index or
// vectors synced, nothing committed. So any session can run it while another one writes the library.
//
// Before 0.19 the only check was the whole library's. It took the write lock, rewrote generated parts in files
// other writers held open, and listed every error in the library, another session's included (one thread's check
// calls carried about 78k tokens of them). Subagents wrote about 125 private checkers instead.
import fs from 'node:fs';
import path from 'node:path';
import { collectIssues, hiddenWarnings, looseIssues } from './check.ts';
import type { Issue } from './check.ts';
import { parseFrontmatter } from './frontmatter.ts';
import { loadDoc, loadLibrary, loadPrinciple, makeTopic } from './library.ts';
import type { Doc, Domain, Library, Note, Principle, Topic } from './library.ts';
import { countWords, exists, isInside, listDirs, listFiles, readText } from './util.ts';

type Named = {
  /** How the file is named in the reply: its path from the library's top, or its full path when it is outside. */
  shown: string;
  file: string;
  /** A library page, a draft checked as the page it will become, loose text, or nothing at that path. */
  as: 'page' | 'draft' | 'loose' | 'missing';
  /** For a draft, the library path it stands for. For loose text, why only citations were checked. */
  place?: string;
};

const slash = (p: string) => p.replace(/\\/g, '/');
// Caches and copies a source keeps beside its page: never a page to check, and a frames folder holds thousands of files.
const SKIP = new Set(['original', 'frames', 'pages', 'exhibits', 'node_modules']);

function markdownUnder(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP.has(e.name)) out.push(...markdownUnder(full));
    } else if (e.isFile() && e.name.endsWith('.md')) out.push(full);
  }
  return out.sort();
}

/** The folder of the topic a draft belongs to, when it sits where the library would keep it: <topic>/TOPIC.md, <topic>/principles/<id>.md or <topic>/notes/<name>.md. */
function topicFolderOf(file: string): string | null {
  const base = path.basename(file);
  const parent = path.basename(path.dirname(file));
  if (base === 'TOPIC.md') return path.dirname(file);
  if (parent === 'principles' || parent === 'notes') return path.dirname(path.dirname(file));
  return null;
}

/**
 * Which topic a staging folder stands for. A folder that mirrors knowledge/<domain>/<topic> says so. A folder that
 * keeps only <topic> (ai-agents staged its writers that way) is matched to the one library topic of that name, or
 * for a topic the library hasn't got yet, to the domain the staged drafts name it under when they link to it.
 */
function topicPathOf(lib: Library, dir: string, drafts: string): { path: string; guessed: boolean } {
  const slug = path.basename(dir);
  const parent = path.basename(path.dirname(dir));
  if (lib.domains.some(d => d.name === parent)) return { path: `${parent}/${slug}`, guessed: false };
  const named = lib.topics.filter(t => t.slug === slug);
  if (named.length === 1) return { path: named[0].path, guessed: false };
  const votes = new Map<string, number>();
  for (const m of drafts.matchAll(new RegExp(`\\b([a-z0-9-]+)/${slug}(?=[#\\]|])`, 'g'))) if (lib.domains.some(d => d.name === m[1])) votes.set(m[1], (votes.get(m[1]) ?? 0) + 1);
  const domain = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (domain) return { path: `${domain}/${slug}`, guessed: false };
  return { path: `${parent}/${slug}`, guessed: true };
}

const looksStaged = (dir: string) => exists(path.join(dir, 'TOPIC.md')) || exists(path.join(dir, 'principles')) || exists(path.join(dir, 'notes'));

/**
 * The library with the drafts in place: each staged topic folder (the drafts' own, and the ones beside it, so
 * drafts that link to each other resolve) stands where the library would keep it. A draft of a page the library
 * already has stands in for that page. Drafts keep their own path as the name issues are reported under, and take
 * the library path as their file, so a picture's relative path resolves as it will once the page is moved in.
 */
function overlay(lib: Library, drafts: string[], remarks: string[]): { lib: Library; staged: Set<string> } {
  const staged = new Set<string>();
  const folders = new Set<string>();
  for (const file of drafts) {
    const dir = topicFolderOf(file);
    if (!dir) continue;
    folders.add(dir);
    const parent = path.dirname(dir);
    for (const sibling of listDirs(parent)) if (looksStaged(path.join(parent, sibling))) folders.add(path.join(parent, sibling));
  }
  const domains = [...lib.domains];
  for (const file of drafts.filter(f => path.basename(f) === 'DOMAIN.md')) {
    const name = path.basename(path.dirname(file));
    const doc: Domain = { ...loadDoc(file, lib.root), name, dir: path.join(lib.root, 'knowledge', name) };
    doc.rel = slash(file);
    doc.file = path.join(doc.dir, 'DOMAIN.md');
    staged.add(doc.rel);
    const at = domains.findIndex(d => d.name === name);
    if (at >= 0) domains[at] = doc;
    else domains.push(doc);
  }
  const topics = [...lib.topics];
  let notes = [...lib.notes];
  const texts = [...folders].flatMap(dir => ['', 'principles', 'notes'].flatMap(sub => listFiles(path.join(dir, sub)).map(name => readText(path.join(dir, sub, name))))).join('\n');
  for (const dir of [...folders].sort()) {
    const { path: topicPath, guessed } = topicPathOf(lib, dir, texts);
    if (guessed && drafts.some(f => topicFolderOf(f) === dir))
      remarks.push(`${slash(dir)} is read as the topic ${topicPath}: no library domain is named ${topicPath.split('/')[0]} and no library topic is named ${path.basename(dir)}. A staging folder laid out as <domain>/<topic>/ places a new topic exactly.`);
    const home = path.join(lib.root, 'knowledge', ...topicPath.split('/'));
    const place = <T extends Doc>(doc: T, sub: string): T => {
      doc.rel = slash(doc.file);
      doc.file = path.join(home, sub, path.basename(doc.file));
      staged.add(doc.rel);
      return doc;
    };
    const drafted: Principle[] = listFiles(path.join(dir, 'principles')).map(name => place(loadPrinciple(path.join(dir, 'principles', name), lib.root, topicPath), 'principles'));
    const existing = topics.findIndex(t => t.path === topicPath);
    const kept = existing >= 0 ? topics[existing].principles.filter(p => !drafted.some(d => d.id === p.id)) : [];
    const principles = [...kept, ...drafted];
    let page: Doc;
    if (exists(path.join(dir, 'TOPIC.md'))) page = place(loadDoc(path.join(dir, 'TOPIC.md'), lib.root), '');
    else if (existing >= 0) page = topics[existing];
    else {
      // Principles with no topic page anywhere still get their own rules; the missing page is no one's to report.
      page = { file: path.join(home, 'TOPIC.md'), rel: `${slash(dir)}/TOPIC.md (not written)`, fm: {}, body: '', bodyLine: 1, fmErrors: [], hasFm: false, links: [], cites: [], images: [], words: 0 };
      staged.add(page.rel);
    }
    const topic: Topic = makeTopic(page, topicPath, home, principles);
    if (existing >= 0) topics[existing] = topic;
    else topics.push(topic);
    const drafts2: Note[] = listFiles(path.join(dir, 'notes')).map(name => place({ ...loadDoc(path.join(dir, 'notes', name), lib.root), slug: name.slice(0, -3), topic: topicPath }, 'notes'));
    notes = [...notes.filter(n => !(n.topic === topicPath && drafts2.some(d => d.slug === n.slug))), ...drafts2];
  }
  return { lib: { ...lib, domains, topics, notes }, staged };
}

function allDocs(lib: Library): Doc[] {
  return [...lib.domains, ...lib.topics, ...lib.topics.flatMap(t => t.principles), ...lib.notes, ...lib.sources, ...lib.ideas, ...lib.inbox];
}

/** Finds each named path: from the library's top, or as given (full, or from the folder the command runs in). */
function resolveNamed(lib: Library, given: string[]): Named[] {
  const known = new Map(allDocs(lib).map(d => [d.rel, d]));
  const out: Named[] = [];
  const seen = new Set<string>();
  const add = (file: string) => {
    const full = path.resolve(file);
    const key = process.platform === 'win32' ? full.toLowerCase() : full;
    if (seen.has(key)) return;
    seen.add(key);
    if (isInside(full, lib.root)) {
      const rel = slash(path.relative(lib.root, full));
      if (known.has(rel)) out.push({ shown: rel, file: full, as: 'page' });
      else out.push({ shown: rel, file: full, as: 'loose', place: "it is in the library's folder but isn't a page the library loads" });
      return;
    }
    const shown = slash(full);
    const dir = topicFolderOf(full);
    const hasFm = parseFrontmatter(readText(full)).has;
    if ((dir || path.basename(full) === 'DOMAIN.md') && hasFm) out.push({ shown, file: full, as: 'draft' });
    else
      out.push({
        shown,
        file: full,
        as: 'loose',
        place: !hasFm ? 'it has no frontmatter, so it is read as notes' : 'it has frontmatter, but sits in no folder laid out as <topic>/TOPIC.md, <topic>/principles/ or <topic>/notes/',
      });
  };
  for (const raw of given) {
    const p = raw.trim().replace(/^["']|["']$/g, '');
    if (!p) continue;
    const found = (path.isAbsolute(p) ? [p] : [path.join(lib.root, p), path.resolve(p)]).find(c => exists(c));
    if (!found) {
      out.push({ shown: p, file: p, as: 'missing' });
      continue;
    }
    if (fs.statSync(found).isDirectory()) for (const f of markdownUnder(found)) add(f);
    else add(found);
  }
  return out;
}

const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

/**
 * The reply: each named file with its problems in full and its word count, then one line for the rest of the
 * library. `warnings: false` lists errors only and says how many warnings it left out.
 */
export function checkFiles(root: string, given: string[], options: { warnings?: boolean } = {}): string {
  const base = loadLibrary(root);
  const named = resolveNamed(base, given);
  const remarks: string[] = [];
  const { lib, staged } = overlay(
    base,
    named.filter(n => n.as === 'draft').map(n => n.file),
    remarks,
  );
  const { issues } = collectIssues(lib);
  const docs = new Map(allDocs(lib).map(d => [d.rel, d]));
  for (const n of named.filter(n => n.as === 'draft')) {
    const doc = docs.get(n.shown);
    if (doc) n.place = slash(path.relative(root, doc.file));
    else Object.assign(n, { as: 'loose', place: 'the library skips a file whose name starts with _, so it is read as notes' });
  }
  const loose = new Map<string, Doc>();
  for (const n of named.filter(n => n.as === 'loose')) {
    const doc = loadDoc(n.file, root);
    doc.rel = n.shown;
    loose.set(n.shown, doc);
    issues.push(...looseIssues(lib, doc));
  }
  const mine = new Set(named.map(n => n.shown));
  const out: string[] = [`Read-only check of ${plural(named.length, 'file')}: nothing rewritten, indexed or committed.`];
  for (const r of remarks) out.push('', r);
  for (const n of named) {
    out.push('');
    if (n.as === 'missing') {
      out.push(`${n.shown}: no such file, from the library's top (${root}) or from ${process.cwd()}.`);
      continue;
    }
    const doc = n.as === 'loose' ? loose.get(n.shown)! : docs.get(n.shown)!;
    const words = n.as === 'loose' ? countWords(readText(n.file)) : doc.words;
    const quoting = doc.cites.filter(c => c.quote).length;
    const own = issues.filter(i => i.file === n.shown).map(i => (i.ahead ? { ...i, level: 'note' as const, message: `${i.message} If a plan names that page and it isn't written yet, leave it: a check before a commit counts it as an error.` } : i));
    const errs = own.filter(i => i.level === 'error');
    const warns = own.filter(i => i.level === 'warn');
    const notes = own.filter(i => i.level === 'note');
    const counts = ([[errs.length, 'error'], [warns.length, 'warning'], [notes.length, 'note']] as const).filter(([k]) => k).map(([k, what]) => plural(k, what));
    out.push(`${n.shown}: ${plural(words, 'word')}, ${plural(doc.cites.length, 'citation')}${quoting ? `, ${quoting} quoting` : ''}. ${own.length ? counts.join(', ') + '.' : 'No problems.'}`);
    if (n.as === 'draft') out.push(`Checked as the draft of ${n.place}, with the page rules.`);
    if (n.as === 'loose') out.push(`Checked for citations and quotations only: ${n.place}.`);
    // The file is named once above, so each line gives only where in it.
    const show = (i: Issue) => `- ${i.line ? `line ${i.line} ` : ''}[${i.code}] ${i.message}`;
    if (errs.length) out.push('Errors:', ...errs.map(show));
    if (warns.length && options.warnings !== false) out.push('Warnings (judgment calls; fix or leave with a reason):', ...warns.map(show));
    else if (warns.length) out.push(hiddenWarnings(warns));
    if (notes.length) out.push('Notes:', ...notes.map(show));
  }
  const rest = issues.filter(i => !mine.has(i.file) && !staged.has(i.file) && !loose.has(i.file));
  const restErrors = rest.filter(i => i.level === 'error').length;
  const restWarnings = rest.filter(i => i.level === 'warn').length;
  out.push(
    '',
    `Elsewhere in the library: ${restErrors || restWarnings ? `${restErrors ? plural(restErrors, 'error') : 'no errors'} and ${restWarnings ? plural(restWarnings, 'warning') : 'no warnings'}, not listed here (a check of the whole library lists them)` : 'no errors or warnings'}.`,
  );
  return out.join('\n');
}
