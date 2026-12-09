import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// The git hooks against a throwaway library: one private course lesson, one public paper. A name from the course
// must stop a staged file, a commit message and a tag annotation before they leave the machine; the paper's
// name must pass everywhere.
const HOOKS = path.resolve(import.meta.dirname, '..', '.githooks');
const SCRIPT = path.resolve(import.meta.dirname, '..', 'scripts', 'private-names.mjs');

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-names-'));
  const lib = path.join(dir, 'library');
  const source = (slug: string, fm: string) => {
    fs.mkdirSync(path.join(lib, 'sources', slug), { recursive: true });
    fs.writeFileSync(path.join(lib, 'sources', slug, 'source.md'), `---\ntype: source\n${fm}\n---\n\n# x\n`);
  };
  source('quill-academy-07-glaze-chemistry', 'title: "Quill Academy 07: Glaze Chemistry"\nkey: QA07\nkind: video\nauthors: [Orla Quill]\nfamily: orla-quill\noriginal: "D:\\\\Courses\\\\Quill Academy\\\\07 Glaze Chemistry.mp4"');
  source('kiln-drift', 'title: "Kiln Drift: Measuring Temperature Error in Small Kilns"\nkey: KDRF\nkind: paper\nauthors: [Ana Pell]\nfamily: ana-pell\nurl: "https://arxiv.org/abs/2601.00001"\noriginal: original/kiln-drift.pdf');
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ library: lib }));
  fs.writeFileSync(path.join(dir, 'public.txt'), 'host:arxiv.org\n');
  fs.writeFileSync(path.join(dir, 'private.txt'), 'Quill\n');
  const env = { ...process.env, KNOW_FU_CONFIG: path.join(dir, 'config.json'), KNOW_FU_PUBLIC_SOURCES: path.join(dir, 'public.txt'), KNOW_FU_PRIVATE_TERMS: path.join(dir, 'private.txt') };
  const repo = path.join(dir, 'repo'), remote = path.join(dir, 'remote.git');
  const run = (cwd: string, ...args: string[]) => spawnSync('git', ['-c', `core.hooksPath=${HOOKS}`, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd, env, encoding: 'utf8' });
  fs.mkdirSync(repo);
  run(repo, 'init', '-q', '-b', 'main');
  spawnSync('git', ['init', '-q', '--bare', remote]);
  run(repo, 'remote', 'add', 'origin', remote);
  fs.writeFileSync(path.join(repo, 'README.md'), 'A plugin.\n');
  run(repo, 'add', '.');
  assert.equal(run(repo, 'commit', '-q', '-m', 'start').status, 0);
  assert.equal(run(repo, 'push', '-q', 'origin', 'main').status, 0);
  return { dir, repo, run, env, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('a staged file naming a private source stops the commit; a public paper passes', () => {
  const fx = setup();
  try {
    for (const leak of ['As Orla Quill shows,', 'see [QA07 3:10]', 'the orla-quill lessons', 'Quill Academy 07: Glaze Chemistry', 'from the quill-academy-07-glaze-chemistry folder']) {
      fs.writeFileSync(path.join(fx.repo, 'notes.md'), `An example. ${leak} it holds.\n`);
      fx.run(fx.repo, 'add', 'notes.md');
      const r = fx.run(fx.repo, 'commit', '-q', '-m', 'add notes');
      assert.notEqual(r.status, 0, leak);
      assert.match(r.stderr, /Refused/, leak);
    }
    fs.writeFileSync(path.join(fx.repo, 'notes.md'), 'Ana Pell measured it [KDRF p.4] in "Kiln Drift: Measuring Temperature Error in Small Kilns".\n');
    fx.run(fx.repo, 'add', 'notes.md');
    const ok = fx.run(fx.repo, 'commit', '-q', '-m', 'cite KDRF, by Ana Pell');
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(fx.run(fx.repo, 'push', '-q', 'origin', 'main').status, 0);
  } finally { fx.cleanup(); }
});

test('a commit message naming a private source stops the commit', () => {
  const fx = setup();
  try {
    fs.writeFileSync(path.join(fx.repo, 'a.md'), 'Nothing private.\n');
    fx.run(fx.repo, 'add', 'a.md');
    const r = fx.run(fx.repo, 'commit', '-q', '-m', 'Replayed on QA07 first');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /names "QA07"/);
    assert.equal(fx.run(fx.repo, 'log', '--oneline').stdout.trim().split('\n').length, 1);
  } finally { fx.cleanup(); }
});

test('a push stops a tag annotation, and a commit made past the commit hooks, that names a private source', () => {
  const fx = setup();
  try {
    assert.equal(fx.run(fx.repo, 'tag', '-a', 'v0.1.0', '-m', 'Tested on the Glaze Chemistry lesson by Orla Quill').status, 0);
    const tag = fx.run(fx.repo, 'push', 'origin', 'v0.1.0');
    assert.notEqual(tag.status, 0);
    assert.match(tag.stderr, /tag v0\.1\.0 annotation:\d+: names "orla quill"/);
    fx.run(fx.repo, 'tag', '-d', 'v0.1.0');
    assert.equal(fx.run(fx.repo, 'tag', '-a', 'v0.1.0', '-m', 'Checked against KDRF by Ana Pell').status, 0);
    assert.equal(fx.run(fx.repo, 'push', '-q', 'origin', 'v0.1.0').status, 0);

    fs.writeFileSync(path.join(fx.repo, 'b.md'), 'Measured on QA07.\n');
    fx.run(fx.repo, 'add', 'b.md');
    assert.equal(fx.run(fx.repo, 'commit', '-q', '--no-verify', '-m', 'skip the hooks').status, 0);
    const push = fx.run(fx.repo, 'push', 'origin', 'main');
    assert.notEqual(push.status, 0);
    assert.match(push.stderr, /b\.md:1: names "QA07"/);
  } finally { fx.cleanup(); }
});

test('with no allow-list, every source in the library counts as private', () => {
  const fx = setup();
  try {
    fs.writeFileSync(path.join(fx.dir, 'note.txt'), 'Ana Pell measured it.\n');
    const env = { ...fx.env, KNOW_FU_PUBLIC_SOURCES: path.join(fx.dir, 'missing.txt') };
    const r = spawnSync(process.execPath, [SCRIPT, '--text', path.join(fx.dir, 'note.txt')], { env, encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /names "ana pell"/);
  } finally { fx.cleanup(); }
});
