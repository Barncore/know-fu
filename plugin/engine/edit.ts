// Edit specs: many find-and-replace pairs across many files in one call, each pair matching exactly once, with a
// dry run first and a count of what each file would lose.
//
// Every December ingest thread wrote its own edit scripts (one course's thread 67 of them, 537,000 characters),
// because the Edit tool makes one change a turn and every turn rereads the context: Edit calls carried 7.3% of all
// spend. The shape here is the one that thread's fold.mjs settled on (exact pairs that must match once, nothing written
// while any fails, a dry run unless --write) with its lost-check.mjs folded in: every citation, quotation, link and
// picture a file held before is looked for in the text after. lost-check first compared the quotations it found in
// the new text, and raised five false alarms when entries joined onto one line shifted how quote marks paired; each
// item from before is therefore looked up as plain text in the after text, never paired again.
import fs from 'node:fs';
import path from 'node:path';
import type { Config } from './config.ts';
import { requireHome } from './config.ts';
import { CITE, WIKILINK } from './library.ts';
import { exists, fail, isInside, readText } from './util.ts';

export const EDIT_USAGE = `edit <spec.json> [--write]

A spec lists files, each with find-and-replace pairs:

  [
    { "file": "knowledge/trading/ranges/principles/a-range-lives.md",
      "edits": [
        { "find": "exact text now in the file", "replace": "what it becomes", "why": "optional: the source line or the finding" },
        ["a second find", "its replace"]
      ] }
  ]

- A file is a path from the library's top, or a full path (a draft outside the library).
- Pairs in a file apply in order, each to the text the pairs before it left. Each find must match exactly once
  there. If any pair in any file matches none or several times, nothing is written and the reply names the pair,
  with the line where its text starts to differ, or the lines it matches.
- Without --write it is a dry run. Either way the reply names, file by file, every citation, quotation, [[link]] and
  picture the file held before and would not hold after, and the pair that removes it. A pair that means to remove
  one is fine; any other is a mistake to fix in the spec before writing.
- "why" and any other field in a pair are for whoever reads the spec, and are ignored.
- Never touches a source's text.txt, units.json or original/, .knowfu/ or INDEX.md, or a file in the library that
  isn't Markdown.`;

type Pair = { find: string; replace: string };
type FileSpec = { given: string; file: string; shown: string; pairs: Pair[] };

/** What a page holds that an edit must not drop by accident, each as the text that shows it is still there. */
type Item = { kind: 'citation' | 'quotation' | 'link' | 'picture'; text: string };

const BARE_LOC = /\[(?:(?:p|s)\.\d+(?:-\d+)?|\d{1,2}:\d{2}(?::\d{2})?(?:-\d{1,2}:\d{2}(?::\d{2})?)?)(?: screen)?\]/g;
// A quotation opens with a quote mark before a word and closes at the next one, on one line, as the checker reads it.
const QUOTATION = /["“](?=[^\s"“”])([^"“”\n]{12,600}?)["”]/g;
const IMAGE = /!\[[^\]\n]*\]\(\s*(?:<([^>\n]+)>|([^)\s]+))(?:\s+"[^"\n]*")?\s*\)/g;

const unix = (text: string) => text.replace(/\r\n?/g, '\n');
const count = (text: string, part: string) => (part ? text.split(part).length - 1 : 0);
const lineAt = (text: string, index: number) => text.slice(0, index).split('\n').length;
const clip = (text: string, n = 80) => {
  const flat = text.replace(/\n/g, '⏎');
  return flat.length > n ? `${flat.slice(0, n)}…` : flat;
};

export function itemsIn(text: string): Map<string, Item & { n: number }> {
  const items = new Map<string, Item & { n: number }>();
  const add = (kind: Item['kind'], shown: string) => {
    const key = `${kind}\u0000${shown}`;
    const had = items.get(key);
    if (had) had.n++;
    else items.set(key, { kind, text: shown, n: 1 });
  };
  for (const m of text.matchAll(CITE)) add('citation', m[0]);
  for (const m of text.matchAll(BARE_LOC)) add('citation', m[0]);
  for (const m of text.matchAll(QUOTATION)) add('quotation', m[1]);
  // "![[…]]" is an Obsidian picture; the checker refuses it, but an edit still shouldn't lose it silently.
  for (const m of text.matchAll(WIKILINK)) add(text[(m.index ?? 0) - 1] === '!' ? 'picture' : 'link', m[0]);
  for (const m of text.matchAll(IMAGE)) add('picture', (m[1] ?? m[2]).trim());
  return items;
}

function readSpec(config: Config, specFile: string): FileSpec[] {
  if (!exists(specFile)) fail('NOT_FOUND', `No spec file at ${specFile}.`);
  let raw: any;
  try {
    raw = JSON.parse(readText(specFile));
  } catch (error: any) {
    fail('INVALID', `${specFile} isn't JSON: ${error.message}\n\n${EDIT_USAGE}`);
  }
  const entries = Array.isArray(raw) ? raw : raw?.files;
  if (!Array.isArray(entries) || !entries.length) fail('INVALID', `${specFile} lists no files.\n\n${EDIT_USAGE}`);
  const seen = new Map<string, number>();
  return entries.map((entry: any, i: number) => {
    const given = typeof entry?.file === 'string' ? entry.file.trim() : '';
    if (!given) fail('INVALID', `Entry ${i + 1} in ${specFile} has no "file".`);
    const file = path.isAbsolute(given) ? path.normalize(given) : path.join(config.library, given);
    const inside = isInside(file, config.library);
    const shown = inside ? path.relative(config.library, file).replace(/\\/g, '/') : file;
    const key = process.platform === 'win32' ? file.toLowerCase() : file;
    if (seen.has(key)) fail('INVALID', `${shown} is listed twice in ${specFile} (entries ${seen.get(key)} and ${i + 1}). Put all its pairs under one entry, in the order they apply.`);
    seen.set(key, i + 1);
    if (inside) {
      const rel = shown;
      const parts = rel.split('/');
      if (rel === 'INDEX.md' || parts[0] === '.knowfu' || (parts[0] === 'sources' && (parts[2] === 'text.txt' || parts[2] === 'units.json' || parts[2] === 'original')))
        fail('INVALID', `${rel} is never edited: a source's text.txt, units.json and original/ are what citations are checked against, and INDEX.md and .knowfu/ are generated.`);
      if (!rel.endsWith('.md')) fail('INVALID', `${rel} isn't a Markdown page. edit changes the library's pages only.`);
    }
    if (!exists(file)) fail('NOT_FOUND', `${shown} (entry ${i + 1}) doesn't exist. edit changes files that exist; write a new one with your own tools.`);
    const list = entry.edits ?? entry.pairs;
    if (!Array.isArray(list) || !list.length) fail('INVALID', `${shown} (entry ${i + 1}) has no "edits".`);
    const pairs = list.map((pair: any, j: number) => {
      const find = Array.isArray(pair) ? pair[0] : pair?.find;
      const replace = Array.isArray(pair) ? pair[1] : pair?.replace;
      if (typeof find !== 'string' || !find) fail('INVALID', `${shown} pair ${j + 1} has no "find" text.`);
      if (typeof replace !== 'string') fail('INVALID', `${shown} pair ${j + 1} has no "replace" text (use "" to delete).`);
      return { find: unix(find), replace: unix(replace) };
    });
    return { given, file, shown, pairs };
  });
}

/** Why a find matches nothing: where its text and the file's part ways, or that only spacing differs. */
function nearMiss(text: string, find: string): string {
  const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim();
  if (squeeze(find) && squeeze(text).includes(squeeze(find))) return ' It matches if spaces and line breaks are ignored, so the file spaces it differently: copy the find from the file.';
  let lo = 0;
  let hi = find.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (text.includes(find.slice(0, mid))) lo = mid;
    else hi = mid - 1;
  }
  if (lo < 12) return ' No part of its opening is in the file.';
  const at = text.indexOf(find.slice(0, lo));
  // Part at the start of the word that differs, so "forty" against "fifty" reads as words and not as "orty" and "ifty".
  let cut = lo;
  while (cut > 0 && /\S/.test(find[cut - 1])) cut--;
  if (cut < 12) cut = lo;
  const agreed = find.slice(0, cut);
  return ` It matches the file as far as "${agreed.length > 30 ? '…' : ''}${clip(agreed.slice(-30))}", at line ${lineAt(text, at)}, where the file goes on "${clip(text.slice(at + cut), 50)}" and the find goes on "${clip(find.slice(cut), 50)}".`;
}

export type EditResult = { text: string; written: string[]; lost: number; failed: number };

export function editFiles(config: Config, specFile: string, options: { write?: boolean } = {}): EditResult {
  const specs = readSpec(config, specFile);
  const problems: string[] = [];
  const done: { spec: FileSpec; before: string; after: string; raw: string; trail: { find: string; replace: string }[] }[] = [];
  for (const spec of specs) {
    const raw = fs.readFileSync(spec.file, 'utf8');
    const before = readText(spec.file);
    let text = before;
    spec.pairs.forEach((pair, j) => {
      const n = count(text, pair.find);
      const name = `${spec.shown} pair ${j + 1} ("${clip(pair.find, 60)}")`;
      if (n === 0) problems.push(`${name} matches nothing${j ? ' in the text the pairs before it left' : ''}.${nearMiss(text, pair.find)}`);
      else if (n > 1) {
        const lines: number[] = [];
        for (let at = text.indexOf(pair.find); at >= 0; at = text.indexOf(pair.find, at + 1)) lines.push(lineAt(text, at));
        problems.push(`${name} matches ${n} times, at lines ${lines.join(', ')}. Take in more of the text around it so it matches once.`);
      } else text = text.replace(pair.find, () => pair.replace);
    });
    done.push({ spec, before, after: text, raw, trail: spec.pairs });
  }
  const pairCount = specs.reduce((n, s) => n + s.pairs.length, 0);
  if (problems.length)
    return {
      text: [`Nothing written: ${problems.length} of ${pairCount} ${pairCount === 1 ? 'pair doesn\'t' : 'pairs don\'t'} match exactly once.`, '', ...problems.map(p => `- ${p}`)].join('\n'),
      written: [],
      lost: 0,
      failed: problems.length,
    };

  // What each file loses, named with the pair that removes it, and whether another file in the spec gained it.
  const report: string[] = [];
  let lost = 0;
  let losing = 0;
  const gained = (item: Item, except: string) =>
    done
      .filter(d => d.spec.file !== except)
      .filter(d => count(d.after, item.text) > count(d.before, item.text))
      .map(d => d.spec.shown);
  for (const d of done) {
    const chars = `${d.before.length.toLocaleString('en')} -> ${d.after.length.toLocaleString('en')} characters`;
    report.push(`${d.spec.shown} (${d.spec.pairs.length} ${d.spec.pairs.length === 1 ? 'pair' : 'pairs'}, ${chars})`);
    const items = [...itemsIn(d.before).values()];
    const missing = items.filter(item => count(d.after, item.text) < item.n);
    if (!missing.length) {
      const tally = (kind: Item['kind'], word: string) => {
        const n = items.filter(i => i.kind === kind).reduce((s, i) => s + i.n, 0);
        return `${n} ${n === 1 ? word : `${word}s`}`;
      };
      report.push(`  Nothing went missing: ${tally('citation', 'citation')}, ${tally('quotation', 'quotation')}, ${tally('link', 'link')}, ${tally('picture', 'picture')} checked.`);
      continue;
    }
    losing++;
    report.push('  Went missing:');
    for (const item of missing) {
      lost++;
      const by = d.trail.map((p, j) => (count(p.find, item.text) > count(p.replace, item.text) ? j + 1 : 0)).filter(Boolean);
      const where = gained(item, d.spec.file);
      const shown = item.kind === 'quotation' ? `"${clip(item.text, 100)}"` : clip(item.text, 110);
      report.push(
        `  - ${item.kind} ${shown} (${item.n} -> ${count(d.after, item.text)})${by.length ? `, removed by pair ${by.join(' and ')}` : ', across the pairs together'}${where.length ? `; it appears more in ${where.join(', ')}` : ''}`,
      );
    }
  }

  const written: string[] = [];
  if (options.write) {
    if (done.some(d => isInside(d.spec.file, config.library))) requireHome(config, 'Editing library pages');
    for (const d of done) {
      if (d.after === d.before) continue;
      const bom = d.raw.startsWith('﻿') ? '﻿' : '';
      // A file written with CRLF keeps them, so a page's line endings don't change under its owner's editor.
      fs.writeFileSync(d.spec.file, bom + (d.raw.includes('\r\n') ? d.after.replace(/\n/g, '\r\n') : d.after), 'utf8');
      written.push(d.spec.shown);
    }
  }
  const files = `${specs.length} ${specs.length === 1 ? 'file' : 'files'}`;
  const head = options.write
    ? `Wrote ${written.length} of ${files}; ${pairCount} ${pairCount === 1 ? 'pair' : 'pairs'}, each matched once.`
    : `Dry run: ${files}, ${pairCount} ${pairCount === 1 ? 'pair' : 'pairs'}, each matches once. Nothing written; add --write to apply.`;
  const tail = losing
    ? `${losing} ${losing === 1 ? 'file loses' : 'files lose'} ${lost} ${lost === 1 ? 'item' : 'items'}. Where a pair meant to remove one, nothing is wrong; anything else is a mistake in the spec${options.write ? ', now written: put it back' : ' to fix before writing'}.`
    : 'Nothing went missing.';
  const inLibrary = done.filter(d => isInside(d.spec.file, config.library)).map(d => d.spec.shown);
  const check = inLibrary.length ? `\nCheck the pages${options.write ? '' : ' once written'}: check --files "${inLibrary.join('; ')}"` : '';
  return { text: [head, '', ...report, '', tail + check].join('\n'), written, lost, failed: 0 };
}
