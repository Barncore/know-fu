// How much of a new source's text another source of its family already holds. It decides nothing: registration
// reports the largest shares, and the agent chooses whether to read the source in full.
//
// In December 2026 one lesson of a 51-lesson video course turned out to be an earlier lesson released again under a
// new title, and the ingest had read it in full, at about 1.5M tokens, before anyone noticed. Measured on the owner's
// library (10 December 2026), on runs of eight words: that lesson against the earlier one 96%, a clip of a webinar
// against the webinar 87%, two collections of one author's posts that quote some of the same posts up to 32%, and any
// other pair of the course's lessons 0.8% at most. Whole sentences were tried first and found 61% for the repeated
// lesson, because a second transcription splits the same speech into sentences at other places and hears a word
// here and there differently.
import path from 'node:path';
import type { Source } from './library.ts';
import { exists, readText } from './util.ts';

/** Words in a run. Long enough that two sources on one subject rarely share one by chance, short enough to survive a misheard word. */
export const RUN_WORDS = 8;
/** The share from which registration names the other source. The measurements above put real repeats at 87% to 96%, shared quotations at 20% to 32%, and unrelated lessons under 1%. */
export const REPORT_SHARE = 0.2;
/** Below this many runs (about 60 words) a share says little, so nothing is reported. */
const MIN_RUNS = 50;

/** The words of a source's text, without unit markers and timestamps, lower-cased, apostrophes dropped. */
export function textWords(text: string): string[] {
  const body = text
    .split('\n')
    .filter(line => !/^=====.*=====\s*$/.test(line))
    .map(line => line.replace(/^\[\d{1,2}(?::\d{2}){1,2}\]\s*/, ''))
    .join(' ');
  return (
    body
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .match(/[a-z0-9]+/g) ?? []
  );
}

/** Two 32-bit FNV-1a hashes with different seeds, folded into one safe integer: no collision worth counting at a few million runs. */
function hash(s: string): number {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a * 0x200000 + (b & 0x1fffff);
}

/** Every run of RUN_WORDS consecutive words, hashed. */
export function wordRuns(text: string): Set<number> {
  const words = textWords(text);
  const runs = new Set<number>();
  for (let i = 0; i + RUN_WORDS <= words.length; i++) runs.add(hash(words.slice(i, i + RUN_WORDS).join(' ')));
  return runs;
}

export type Repeat = { key: string; id: string; share: number };

/** For each other source, the share of this text's runs it also holds, largest first. Sources with no text are passed over. */
export function repeatShares(text: string, others: Source[]): Repeat[] {
  const mine = wordRuns(text);
  if (mine.size < MIN_RUNS) return [];
  const out: Repeat[] = [];
  for (const other of others) {
    const file = path.join(other.dir, 'text.txt');
    if (!exists(file)) continue;
    let shared = 0;
    for (const run of wordRuns(readText(file))) if (mine.has(run)) shared++;
    if (shared) out.push({ key: other.key, id: other.id, share: shared / mine.size });
  }
  return out.sort((a, b) => b.share - a.share);
}

/** The line registration adds when another source of the family holds REPORT_SHARE or more of this one's text; '' otherwise. */
export function repeatNote(found: Repeat[], family: string): string {
  const named = found.filter(r => r.share >= REPORT_SHARE).slice(0, 3);
  if (!named.length) return '';
  const pct = (r: Repeat) => `${Math.round(r.share * 100)}%`;
  const [top, ...rest] = named;
  return `Repeats: ${pct(top)} of this text's runs of ${RUN_WORDS} words are also in ${top.key} (${top.id}), a source of the family "${family}"${rest.length ? `, and ${rest.map(r => `${pct(r)} in ${r.key}`).join(', ')}` : ''}. Compare a stretch of each before reading this one in full, to see whether it repeats that source or quotes part of it.`;
}
