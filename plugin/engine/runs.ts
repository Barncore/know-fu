// Run cards: the short file a long ingest keeps so a resumed or compacted session can pick it up. The engine only
// reads them. Each run is a folder under the config's `runs` folder holding RUN.md, whose frontmatter says whether
// the run is open and which library paths it owns, and log.md, its dated lines, which are searched and not reread.
// Six ingests in December each built such a file by hand, and one stopped with its commit and report undone and no
// later session noticed: the status line named the uncommitted changes and not whose they were.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import type { Config } from './config.ts';
import { asList, asText, parseFrontmatter } from './frontmatter.ts';

export type Run = { name: string; card: string; owns: string[]; uncommitted: number; last: string; when: string; errors?: number };

const stamp = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** A library path an `owns` entry covers: the path itself or anything under it, with `*` standing for part of one name. */
function owner(entry: string): RegExp {
  const clean = entry.replace(/\\/g, '/').replace(/^\.?\/+|\/+$/g, '');
  const body = clean
    .split('*')
    .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('[^/]*');
  return new RegExp(`^${body}(/|$)`, 'i');
}

/** The library's uncommitted paths, untracked files listed one by one. */
function uncommittedPaths(library: string): string[] | null {
  const git = spawnSync('git', ['status', '--porcelain', '-z', '--untracked-files=all'], { cwd: library, encoding: 'utf8' });
  if (git.status !== 0) return null;
  const out: string[] = [];
  const parts = git.stdout.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    if (entry.length < 4) continue;
    out.push(entry.slice(3));
    // A rename is followed by the path it came from, which is not a change of its own.
    if (entry[0] === 'R' || entry[0] === 'C') i++;
  }
  return out;
}

function lastLine(file: string): string {
  try {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const line = lines.at(-1) ?? '';
    return line.length > 140 ? line.slice(0, 137) + '…' : line;
  } catch {
    return '';
  }
}

/**
 * The open runs, newest first. Nothing when the config names no `runs` folder or it holds no open card. Given the
 * files a check found errors in, each run also counts the errors in its own folders, so a resumed session can tell
 * its own from another thread's.
 */
export function openRuns(config: Config, errorFiles?: string[]): Run[] {
  const folder = config.runs ? path.resolve(config.runs) : '';
  if (!folder || !fs.existsSync(folder)) return [];
  let changed: string[] | null | undefined;
  const runs: (Run & { time: number })[] = [];
  for (const name of fs.readdirSync(folder)) {
    const card = path.join(folder, name, 'RUN.md');
    let text: string;
    try {
      text = fs.readFileSync(card, 'utf8').replace(/\r\n?/g, '\n');
    } catch {
      continue;
    }
    const { fm } = parseFrontmatter(text);
    if (asText(fm.status).toLowerCase() !== 'open') continue;
    const owns = asList(fm.owns);
    if (changed === undefined) changed = uncommittedPaths(config.library);
    const patterns = owns.map(owner);
    const uncommitted = changed ? changed.filter(p => patterns.some(r => r.test(p))).length : 0;
    const log = path.join(folder, name, 'log.md');
    const source = fs.existsSync(log) ? log : card;
    const time = fs.statSync(source).mtime;
    const errors = errorFiles ? errorFiles.filter(f => patterns.some(r => r.test(f.replace(/\\/g, '/')))).length : undefined;
    runs.push({ name, card, owns, uncommitted, last: source === log ? lastLine(log) : '', when: stamp(time), time: time.getTime(), errors });
  }
  return runs.sort((a, b) => b.time - a.time).map(({ time, ...run }) => run);
}

/** One line per open run, for the status reply and the session-start note. */
export function runLine(run: Run): string {
  const errors = run.errors === undefined ? '' : `, ${run.errors} check ${run.errors === 1 ? 'error' : 'errors'} there`;
  const paths = run.owns.length ? `${run.uncommitted} uncommitted ${run.uncommitted === 1 ? 'path' : 'paths'} in its folders${errors}` : 'no folders named in its card';
  const last = run.last ? `last logged ${run.when}: ${run.last}` : `card last changed ${run.when}`;
  return `- ${run.name}: ${paths}; ${last}. Card: ${run.card.replace(/\\/g, '/')}`;
}
