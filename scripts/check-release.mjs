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
import { loadTerms, findPrivate } from './private-names.mjs';

const app = path.resolve(import.meta.dirname, '..');
const staged = process.argv.includes('--staged');
const git = (...args) => execFileSync('git', args, { cwd: app, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const files = git('ls-files', '-z').split('\0').filter(Boolean);
if (!files.length) throw Error('No tracked files: stage the reviewed files first.');
const changed = staged ? git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean) : [];
const deleted = staged ? new Set(git('diff', '--cached', '--name-only', '--diff-filter=D', '-z').split('\0').filter(Boolean)) : new Set();

// The names of what the owner ingested (keys, titles, teachers, families) come from the library's own sources,
// less those marked public, plus ~/.know-fu/private-terms.txt (scripts/private-names.mjs). 0.17 to 0.20 shipped
// such names in the change log, comments and test fixtures, because this check only knew paths and credentials.
// The git hooks run the same list on every commit, commit message and push; a release from a clone without them
// could skip that, so the release refuses until they are on.
const terms = loadTerms();
if (!terms.libraries.length && !terms.privateNames) throw Error('No Know Fu library and no private-terms.txt found, so nothing can say which sources are private. Release from the machine that holds the library.');
let hooksPath = '';
try { hooksPath = git('config', '--get', 'core.hooksPath').trim(); } catch {}
if (hooksPath !== '.githooks') throw Error('The git hooks are off (core.hooksPath is not .githooks). Run npm run hooks.');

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
  const named = [...findPrivate(file), ...findPrivate(content)];
  if (named.length) throw Error(`${file}:${named[0].line} names "${named[0].name}", a source the owner ingested and hasn't marked public (${named.length} in all; node scripts/private-names.mjs --tracked lists them).`);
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
