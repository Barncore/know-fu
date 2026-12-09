// Refuses text that names a source the owner ingested and hasn't marked public: its key, title, teacher, family
// or folder. The list is built from the library's own sources on every run, so a new ingest is covered the moment
// it is registered, and nothing has to be remembered. Deny by default: every source counts as private unless
// ~/.know-fu/public-sources.txt marks it public. ~/.know-fu/private-terms.txt adds names the sources don't spell
// out (a surname alone, a key pattern). Both files live outside the repository, so the list can't publish itself.
//
// Run by the git hooks in .githooks (wired in by `npm run hooks`) and by scripts/check-release.mjs:
//   --staged             every staged file, whole (pre-commit)
//   --message <file>     a commit message (commit-msg)
//   --push               the refs git is about to push, read from stdin: each new commit's message and the
//                        files it changed, each tag's name and annotation (pre-push)
//   --tracked            every tracked file in the working tree
//   --history            every commit and tag reachable from any ref: messages, the files each commit changed,
//                        tag names and annotations
//   --text <file>        any file, such as release notes before they are posted
// Exit 1 with one line per hit (where, and the name found). The names print only on this machine.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const home = path.join(os.homedir(), '.know-fu');
const readLines = file => {
  try { return fs.readFileSync(file, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')); }
  catch { return null; }
};
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The frontmatter fields a source names itself by. Only these few are read, so this needs no YAML parser.
function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const out = {};
  if (!m) return out;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]] = kv[2].trim();
  }
  return out;
}
const unquote = s => s.replace(/^"(.*)"$/, '$1').replace(/\\\\/g, '\\').replace(/\\"/g, '"');
const list = s => (/^\[(.*)\]$/.exec(s ?? '')?.[1] ?? '').match(/"[^"]*"|[^,]+/g)?.map(x => unquote(x.trim())).filter(Boolean) ?? [];

export function libraries() {
  const found = [];
  const configFile = process.env.KNOW_FU_CONFIG || path.join(home, 'config.json');
  try {
    const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
    for (const lib of [config.library, ...(config.libraries ?? [])].flat().filter(Boolean)) found.push(typeof lib === 'string' ? lib : lib.path);
  } catch {}
  return found.filter(lib => lib && fs.existsSync(path.join(lib, 'sources')));
}

// Allow-list lines: `host:arxiv.org` (a source whose url is on that host), `key:ABC`, `family:some-slug`.
export function loadTerms() {
  const allowFile = process.env.KNOW_FU_PUBLIC_SOURCES || path.join(home, 'public-sources.txt');
  const privateFile = process.env.KNOW_FU_PRIVATE_TERMS || path.join(home, 'private-terms.txt');
  const allow = { host: new Set(), key: new Set(), family: new Set() };
  for (const line of readLines(allowFile) ?? []) {
    const m = /^(host|key|family):\s*(.+)$/i.exec(line);
    if (m) allow[m[1].toLowerCase()].add(m[2].trim().toLowerCase());
  }
  const isPublic = fm => {
    const url = unquote(fm.url ?? '');
    let host = '';
    try { host = url ? new URL(url).hostname.toLowerCase() : ''; } catch {}
    return (host && [...allow.host].some(h => host === h || host.endsWith('.' + h)))
      || allow.key.has(unquote(fm.key ?? '').toLowerCase()) || allow.family.has(unquote(fm.family ?? '').toLowerCase());
  };

  const keys = new Set(), phrases = new Set(), patterns = [];
  const libs = libraries();
  let sources = 0, publicSources = 0;
  for (const lib of libs) {
    for (const dir of fs.readdirSync(path.join(lib, 'sources'))) {
      const file = path.join(lib, 'sources', dir, 'source.md');
      if (!fs.existsSync(file)) continue;
      const fm = frontmatter(fs.readFileSync(file, 'utf8'));
      if (!fm.key) continue;
      sources++;
      if (isPublic(fm)) { publicSources++; continue; }
      keys.add(unquote(fm.key));
      phrases.add(dir);
      // The owner's own sources take the family and author "owner", a word the plugin uses everywhere; their keys,
      // titles and folders still count.
      const generic = s => /^(?:owner|et al\.?)$/i.test(s);
      if (fm.family && !generic(unquote(fm.family))) phrases.add(unquote(fm.family));
      for (const author of list(fm.authors)) if (!generic(author)) phrases.add(author);
      const title = unquote(fm.title ?? '');
      if (title.split(/\s+/).length >= 3) phrases.add(title);
      // An original kept elsewhere on disk sits in folders named for the course and its teacher.
      const original = unquote(fm.original ?? '');
      if (/^[A-Za-z]:[\\/]|^\//.test(original)) {
        const parts = original.split(/[\\/]+/).slice(0, -1);
        for (const part of parts.slice(-2)) if (part.length >= 4 && !/^\d_|^(?:videos?|trading|storage|downloads?)$/i.test(part)) phrases.add(part);
      }
    }
  }
  const extra = readLines(privateFile) ?? [];
  for (const line of extra) {
    const m = /^\/(.+)\/([a-z]*)$/.exec(line);
    if (m) patterns.push(new RegExp(m[1], m[2].includes('g') ? m[2] : m[2] + 'g'));
    else phrases.add(line);
  }
  const sorted = s => [...s].sort((a, b) => b.length - a.length);
  if (keys.size) patterns.push(new RegExp(`(?<![A-Za-z0-9])(?:${sorted(keys).map(escape).join('|')})(?![A-Za-z0-9])`, 'g'));
  // Phrases are matched case-blind, with any run of spaces between words, by a plain substring search on each
  // line: one regex of a thousand phrases took minutes on the repository's history.
  const words = sorted(phrases).map(p => p.toLowerCase().replace(/\s+/g, ' ').trim()).filter(Boolean);
  return { patterns, words, libraries: libs, sources, publicSources, privateNames: keys.size + phrases.size, allowFile, privateFile, allowFound: readLines(allowFile) !== null };
}

let cached;
const terms = () => (cached ??= loadTerms());
const wordChar = c => c !== undefined && /[\p{L}\p{N}]/u.test(c);

// Every hit in a text, as { line, name }.
export function findPrivate(text) {
  const hits = [];
  const t = terms();
  for (const re of t.patterns) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) hits.push({ line: text.slice(0, m.index).split('\n').length, name: m[0] });
  }
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].toLowerCase().replace(/\s+/g, ' ');
    for (const w of t.words) {
      let at = line.indexOf(w);
      while (at >= 0) {
        if (!wordChar(line[at - 1]) && !wordChar(line[at + w.length])) { hits.push({ line: i + 1, name: w }); break; }
        at = line.indexOf(w, at + 1);
      }
    }
  }
  return hits;
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const gitBuffer = (...args) => execFileSync('git', args, { maxBuffer: 256 * 1024 * 1024 });
const binary = buf => buf.subarray(0, 8000).includes(0);
const ZERO = /^0+$/;

// Each commit's message, and the files it added or changed as they stand in it (a root commit lists all its
// files). Blobs are read in one `git cat-file --batch`, each once however many commits carry it.
function scanCommits(shas, report) {
  const blobs = new Map();
  for (const sha of shas) {
    const short = sha.slice(0, 7);
    report(`commit ${short} message`, git('log', '-1', '--format=%B', sha));
    const raw = git('diff-tree', '-r', '--root', '--no-commit-id', '--diff-filter=ACMRT', '-z', sha).split('\0').filter(Boolean);
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const blob = raw[i].split(' ')[3];
      report(`commit ${short} path`, raw[i + 1]);
      if (!blobs.has(blob)) blobs.set(blob, `commit ${short} ${raw[i + 1]}`);
    }
  }
  if (!blobs.size) return;
  const out = execFileSync('git', ['cat-file', '--batch'], { input: [...blobs.keys()].join('\n') + '\n', maxBuffer: 1024 * 1024 * 1024 });
  let at = 0;
  for (const where of blobs.values()) {
    const eol = out.indexOf(10, at);
    const size = Number(out.subarray(at, eol).toString().split(' ')[2]);
    const buf = out.subarray(eol + 1, eol + 1 + size);
    at = eol + 1 + size + 1;
    if (!binary(buf)) report(where, buf.toString('utf8'));
  }
}

function scanTag(name, report) {
  report(`tag name`, name);
  if (git('cat-file', '-t', name).trim() === 'tag') report(`tag ${name} annotation`, git('cat-file', '-p', name));
}

async function main() {
  const args = process.argv.slice(2);
  const t = terms();
  let failures = 0;
  const report = (where, text) => {
    for (const hit of findPrivate(text)) {
      failures++;
      console.error(`${where}:${hit.line}: names "${hit.name}"`);
    }
  };
  if (!t.libraries.length) console.error('private-names: no Know Fu library found in ~/.know-fu/config.json; checking private-terms.txt only.');
  if (t.libraries.length && !t.allowFound) console.error(`private-names: no allow-list at ${t.allowFile}, so every source counts as private.`);

  const mode = args[0];
  if (mode === '--staged') {
    const files = git('diff', '--cached', '--name-only', '--diff-filter=ACMRT', '-z').split('\0').filter(Boolean);
    for (const file of files) {
      report('staged path', file);
      const buf = gitBuffer('show', ':' + file);
      if (!binary(buf)) report(file, buf.toString('utf8'));
    }
  } else if (mode === '--message' || mode === '--text') {
    report(path.basename(args[1]), fs.readFileSync(args[1], 'utf8'));
  } else if (mode === '--tracked') {
    for (const file of git('ls-files', '-z').split('\0').filter(Boolean)) {
      report('tracked path', file);
      if (!fs.existsSync(file)) continue;
      const buf = fs.readFileSync(file);
      if (!binary(buf)) report(file, buf.toString('utf8'));
    }
  } else if (mode === '--push') {
    const input = fs.readFileSync(0, 'utf8');
    const shas = new Set();
    for (const line of input.split(/\r?\n/).filter(Boolean)) {
      const [localRef, localSha, remoteRef, remoteSha] = line.split(' ');
      if (ZERO.test(localSha)) continue;
      report('ref name', `${localRef} ${remoteRef}`);
      if (localRef.startsWith('refs/tags/')) scanTag(localRef.slice('refs/tags/'.length), report);
      const commit = git('rev-parse', `${localSha}^{commit}`).trim();
      // New commits only: those the remote doesn't already have.
      // The remote's old tip, when this repository holds it as a commit; otherwise everything not on a remote.
      let exclude = ['--not', '--remotes'];
      if (!ZERO.test(remoteSha)) {
        try { exclude = [`^${git('rev-parse', '--verify', '--quiet', `${remoteSha}^{commit}`).trim()}`]; } catch {}
      }
      for (const sha of git('rev-list', commit, ...exclude).split('\n').filter(Boolean)) shas.add(sha);
    }
    scanCommits([...shas], report);
  } else if (mode === '--history') {
    scanCommits(git('rev-list', '--all').split('\n').filter(Boolean), report);
    for (const tag of git('tag', '--list').split('\n').filter(Boolean)) scanTag(tag, report);
    for (const ref of git('for-each-ref', '--format=%(refname)').split('\n').filter(Boolean)) report('ref name', ref);
  } else {
    console.error('Usage: node scripts/private-names.mjs --staged | --message <file> | --push | --tracked | --history | --text <file>');
    process.exit(2);
  }
  if (failures) {
    console.error(`\nRefused: ${failures} mention${failures > 1 ? 's' : ''} of a source the owner ingested and hasn't marked public. Take them out (an invented example works). If a source really is public, add a line for it to ${t.allowFile}.`);
    process.exit(1);
  }
  if (args.includes('--verbose')) console.log(JSON.stringify({ libraries: t.libraries.length, sources: t.sources, public: t.publicSources, private_names: t.privateNames, checked: mode, passed: true }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) await main();
