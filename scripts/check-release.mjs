// Looks through the files git tracks (or, with --staged, the staged versions) before a push to a public
// repository: paths that must never be released, private installation paths, credential patterns, and
// relative links that point at nothing, and that each agent definition is the copy of its role file. With --staged
// it also checks that the change log came along.
// A pass means these patterns weren't found. It doesn't prove nothing private is there: read the diff.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { agentFiles } from './sync-agents.mjs';

const app = path.resolve(import.meta.dirname, '..');
const staged = process.argv.includes('--staged');
const git = (...args) => execFileSync('git', args, { cwd: app, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const files = git('ls-files', '-z').split('\0').filter(Boolean);
if (!files.length) throw Error('No tracked files: stage the reviewed files first.');
const changed = staged ? git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean) : [];
const deleted = staged ? new Set(git('diff', '--cached', '--name-only', '--diff-filter=D', '-z').split('\0').filter(Boolean)) : new Set();

// The names of what the owner ingested (sources, teachers, source keys) live outside the repository, one a line,
// so the list can't publish them itself; a line written /like this/ is a pattern. 0.19.0 and 0.20.0 shipped such
// names in the change log and in comments, because this check only knew paths and credentials.
const privateFile = process.env.KNOW_FU_PRIVATE_TERMS || path.join(os.homedir(), '.know-fu', 'private-terms.txt');
const privateTerms = [];
try {
  for (const line of (await fs.readFile(privateFile, 'utf8')).split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'))) {
    const pattern = /^\/(.+)\/$/.exec(line);
    privateTerms.push(pattern ? new RegExp(pattern[1]) : new RegExp(`\\b${line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'));
  }
} catch {}

const contents = new Map();
for (const file of files) {
  if (deleted.has(file)) continue;
  if (/^(?:test-output|node_modules|dist|\.runtime|\.venv|\.bench)\//.test(file) || /(?:^|\/)\.mcp\.json$/.test(file) || /(?:^|\/)(?:\.env(?:\..*)?|[^/]*\.(?:secret|key))$/.test(file))
    throw Error('This path must not be released: ' + file);
  if (/\.(?:jpg|jpeg|png|gif|webp|pdf)$/i.test(file)) continue;
  const content = staged ? git('show', ':' + file) : await fs.readFile(path.join(app, file), 'utf8');
  // Report the file only; never echo something that might be a credential.
  if (/(?:[A-Z]:[\\/]Users[\\/](?!<|you\b|name\b|me\b)[A-Za-z]|[A-Z]:[\\/]\d_(?:Storage|Other Projects))/.test(content)) throw Error('A private installation path in ' + file);
  if (/(?:gh[pousr]_[A-Za-z0-9]{30,}|sk-(?:proj-|or-)?[A-Za-z0-9_-]{35,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(content)) throw Error('Something shaped like a credential in ' + file);
  for (const term of privateTerms) if (term.test(content)) throw Error(`${file} names something on the private list (${privateFile}): a source the owner ingested stays out of this repository.`);
  contents.set(file, content);
}

let links = 0;
for (const [file, content] of contents) {
  // The change log is history: its older entries name files as they were when the entry was written.
  if (!file.endsWith('.md') || file === 'CHANGELOG.md') continue;
  const prose = content.replace(/```[\s\S]*?```/g, '');
  for (const match of prose.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const target = match[1].replace(/^<|>$/g, '');
    if (/^[a-z][a-z0-9+.-]*:|^#/i.test(target)) continue;
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), decodeURIComponent(target.split('#')[0])));
    if (!contents.has(resolved) && !files.some(p => !deleted.has(p) && p.startsWith(resolved.replace(/\/$/, '') + '/'))) throw Error(`Broken link in ${file}: ${target}`);
    links++;
  }
}

if (staged && changed.some(p => /^(?:plugin|scripts|test)\//.test(p))) {
  if (!changed.includes('CHANGELOG.md')) throw Error('A change to the plugin, scripts or tests needs a staged CHANGELOG entry.');
  const docs = changed.some(p => p === 'README.md' || /^docs\/.+\.md$/.test(p) || /^plugin\/(?:docs|skills)\/.+\.md$/.test(p));
  if (!docs && !/Documentation impact:\s*none/i.test(contents.get('CHANGELOG.md') ?? '')) throw Error('Update the affected docs, or record "Documentation impact: none" with the reason in the change log.');
}

// The agent definitions are copies of the role files: the copy that ships has to be the text that was tested.
for (const [rel, expected] of agentFiles(rel => contents.get(rel) ?? '')) {
  if ((contents.get(rel) ?? '').replace(/\r\n/g, '\n') !== expected) throw Error(`${rel} differs from its role file. Run node scripts/sync-agents.mjs and stage the result.`);
}

const version = JSON.parse(contents.get('package.json')).version;
for (const manifest of ['plugin/.claude-plugin/plugin.json', 'plugin/.codex-plugin/plugin.json'])
  if (JSON.parse(contents.get(manifest)).version !== version) throw Error(`${manifest} is at a different version from package.json (${version}).`);

console.log(JSON.stringify({ files: contents.size, relative_links: links, staged, changed: changed.length, version, checks: 'passed' }));
