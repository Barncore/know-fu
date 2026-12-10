import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkLibrary } from '../plugin/engine/check.ts';
import { parseFrontmatter, formatFrontmatter, requoteFrontmatter } from '../plugin/engine/frontmatter.ts';
import { keyRanges, loadLibrary, resolveLoc } from '../plugin/engine/library.ts';
import { search } from '../plugin/engine/search.ts';
import { runTool } from '../plugin/engine/tools.ts';
import { migrateLibrary } from '../plugin/engine/migrate.ts';
import { fileSha } from '../plugin/engine/util.ts';
import { ENGINE, NOTES, PRINCIPLES, TOPIC, builtLibrary, compileSource, freshLibrary, write } from './helpers.ts';

const codes = (issues: { code: string }[]) => issues.map(i => i.code);

test('frontmatter: strings and lists parse; anything else is refused, never truncated', () => {
  const ok = parseFrontmatter('---\ntitle: "A: B, C"\nprinciples: [one, "two, three"]\nkeywords:\n  - soak\n  - even heat\nplain: a value with: a colon\n---\nbody\n');
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.fm.title, 'A: B, C');
  assert.deepEqual(ok.fm.principles, ['one', 'two, three']);
  assert.deepEqual(ok.fm.keywords, ['soak', 'even heat']);
  assert.equal(ok.fm.plain, 'a value with: a colon');
  assert.equal(ok.body, 'body\n');
  assert.equal(ok.bodyLine, 9);
  // The 17 October bug: a flow mapping whose value held a comma lost everything after the comma.
  const mapping = parseFrontmatter('---\nevidence: {level: moderate, why: A, B}\n---\n');
  assert.match(mapping.errors.join(' '), /mapping/);
  const nested = parseFrontmatter('---\nassess:\n  level: high\n---\n');
  assert.match(nested.errors.join(' '), /nested/);
  const unclosed = parseFrontmatter('---\ntitle: x\n');
  assert.match(unclosed.errors.join(' '), /never closed/);
  const round = parseFrontmatter(formatFrontmatter({ title: 'Say "hi": now', list: ['a b', 'c, d'] }));
  assert.equal(round.fm.title, 'Say "hi": now');
  assert.deepEqual(round.fm.list, ['a b', 'c, d']);
  // A quote mark opens a quoted item only at the item's start. An apostrophe inside a word is a letter.
  const apostrophe = parseFrontmatter("---\nkeywords: [a potter's mark, ash, the kiln's draw, 'one, quoted']\n---\n");
  assert.deepEqual(apostrophe.errors, []);
  assert.deepEqual(apostrophe.fm.keywords, ["a potter's mark", 'ash', "the kiln's draw", 'one, quoted']);
});

test('frontmatter: a value YAML would refuse gets its quotes, and nothing else changes', () => {
  const written = [
    '---',
    'type: note',
    'title: Hold at cone 9',
    'summary: Why the hold works: heat work builds over time, so "soak" it',
    'tag: Rule #3 of the firing',
    'path: C:\\kiln\\logs: the folder',
    'start: >40 minutes is too long',
    "plain: Venn's rule, in short (a hold) - R:R of 3 and \"soak\"",
    'keywords: [soak, cone 9: the bend, the kiln\'s draw, #9, "already: quoted"]',
    'sources:',
    '  - WKH',
    '  - a note: with a colon',
    'year: 2019',
    'updated: 2026-11-10',
    'done: "kept: as written"',
    'block: |',
    '---',
    'Body with a colon: and a # mark, left alone.',
    '',
  ].join('\n');
  const fixed = requoteFrontmatter(written);
  const lines = fixed.split('\n');
  assert.equal(lines[3], 'summary: "Why the hold works: heat work builds over time, so \\"soak\\" it"');
  assert.equal(lines[4], 'tag: "Rule #3 of the firing"');
  assert.equal(lines[5], 'path: "C:\\\\kiln\\\\logs: the folder"');
  assert.equal(lines[6], 'start: ">40 minutes is too long"');
  assert.equal(lines[8], 'keywords: [soak, "cone 9: the bend", the kiln\'s draw, "#9", "already: quoted"]');
  assert.equal(lines[11], '  - "a note: with a colon"');
  // Every line YAML already takes is the same line: commas, apostrophes, a colon with no space after it, dates, numbers.
  const kept = [0, 1, 2, 7, 9, 10, 12, 13, 14, 15, 16, 17, 18];
  for (const i of kept) assert.equal(lines[i], written.split('\n')[i], `line ${i + 1} is untouched`);
  // The engine reads the same values before and after, and the body is the same text.
  const before = parseFrontmatter(written);
  const after = parseFrontmatter(fixed);
  assert.deepEqual(after.fm, before.fm);
  assert.equal(after.body, before.body);
  assert.equal(after.fm.summary, 'Why the hold works: heat work builds over time, so "soak" it');
  assert.equal(after.fm.path, 'C:\\kiln\\logs: the folder');
  // A second pass has nothing to do, and a file with no frontmatter is returned as it came.
  assert.equal(requoteFrontmatter(fixed), fixed);
  assert.equal(requoteFrontmatter('No frontmatter: here\n'), 'No frontmatter: here\n');
  // Windows line endings survive.
  assert.equal(requoteFrontmatter('---\r\nsummary: a: b\r\n---\r\nbody\r\n'), '---\r\nsummary: "a: b"\r\n---\r\nbody\r\n');
});

test('the checker quotes a summary YAML would refuse, once, and says so', async () => {
  const fx = await builtLibrary();
  try {
    checkLibrary(fx.root, { fix: true });
    const file = path.join(fx.root, 'knowledge/ceramics/wood-firing/notes/hold-at-cone-9.md');
    const text = () => fs.readFileSync(file, 'utf8');
    const body = text().slice(text().indexOf('\n---\n'));
    fs.writeFileSync(file, text().replace(/^summary: .*$/m, 'summary: The hold: forty minutes at cone 9 evens the chamber'));
    const report = checkLibrary(fx.root, { fix: true });
    assert.deepEqual(report.errors, []);
    assert.match(text(), /^summary: "The hold: forty minutes at cone 9 evens the chamber"$/m);
    assert.equal(text().slice(text().indexOf('\n---\n')), body, 'the rest of the file is the same text');
    assert.ok(report.fixed.some(line => /hold-at-cone-9\.md: frontmatter values quoted/.test(line)));
    assert.equal(loadLibrary(fx.root).notes.find(n => n.slug === 'hold-at-cone-9')!.fm.summary, 'The hold: forty minutes at cone 9 evens the chamber');
    assert.deepEqual(checkLibrary(fx.root, { fix: true }).fixed, []);
  } finally {
    fx.cleanup();
  }
});

test('a source becomes citable units, and the original is kept', async () => {
  const fx = await builtLibrary();
  try {
    const lib = loadLibrary(fx.root);
    const book = lib.sources.find(s => s.key === 'WKH')!;
    assert.equal(book.units.length, 4);
    assert.equal(book.units[1].loc, 's.2');
    assert.ok(fs.existsSync(path.join(book.dir, 'original', 'handbook.md')));
    assert.deepEqual(resolveLoc(book, 's.2-3'), [1, 2]);
    assert.equal(resolveLoc(book, 's.9'), null);
    const talk = lib.sources.find(s => s.key === 'ATK')!;
    assert.equal(talk.units[0].kind, 'time');
    assert.deepEqual(resolveLoc(talk, '1:10'), [0, 0]);
    assert.deepEqual(resolveLoc(talk, '2:30-4:00'), [1, 1]);
    const text = (await runTool('kf_read', { ref: 'WKH', loc: 's.3' })).text;
    assert.match(text, /===== WKH s\.3/);
    assert.match(text, /Start body reduction at cone 010/);
    // The same file can't be added twice, and a key can't be reused.
    await assert.rejects(runTool('kf_source', { action: 'add', file: fx.handbook, title: 'Again' }), /already in the library/);
    const other = write(fx.dir, 'other.md', 'Some other text that is long enough to count as a source of its own.\n');
    await assert.rejects(runTool('kf_source', { action: 'add', file: other, title: 'Other', key: 'WKH' }), /already used/);
  } finally {
    fx.cleanup();
  }
});

test('a recording stays on the drive: relink frees an old copy, and finds a recording that moved', async () => {
  const fx = await builtLibrary();
  try {
    // Before 0.12.4 a recording under 300 MB was copied into the library. Stand one up that way: a copy in
    // original/ and a source page that points at it, with the recording's hash.
    const talk = loadLibrary(fx.root).sources.find(s => s.key === 'ATK')!;
    const recording = write(fx.dir, path.join('videos', 'course', 'talk.mp3'), 'not really audio, but the hash is what counts');
    fs.mkdirSync(path.join(talk.dir, 'original'), { recursive: true });
    for (const f of fs.readdirSync(path.join(talk.dir, 'original'))) fs.rmSync(path.join(talk.dir, 'original', f));
    fs.copyFileSync(recording, path.join(talk.dir, 'original', 'talk.mp3'));
    const page = path.join(talk.dir, 'source.md');
    const sha = fileSha(recording);
    fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(/^original:.*$/m, 'original: original/talk.mp3').replace(/^sha256:.*$/m, `sha256: ${sha}`));
    // A dry run changes nothing.
    const dry = (await runTool('kf_source', { action: 'relink', file: path.join(fx.dir, 'videos'), dry_run: true })).text;
    assert.match(dry, /Would relink 1 source/);
    assert.ok(fs.existsSync(path.join(talk.dir, 'original', 'talk.mp3')));
    const done = (await runTool('kf_source', { action: 'relink', file: path.join(fx.dir, 'videos') })).text;
    assert.match(done, /Relinked 1 source[\s\S]*ATK[\s\S]*library copy deleted/);
    assert.ok(!fs.existsSync(path.join(talk.dir, 'original')), 'the copy and its empty folder are gone');
    assert.equal(loadLibrary(fx.root).sources.find(s => s.key === 'ATK')!.fm.original, recording);
    // The handbook is a document, so it stays copied and relink leaves it alone.
    assert.ok(fs.existsSync(path.join(loadLibrary(fx.root).sources.find(s => s.key === 'WKH')!.dir, 'original', 'handbook.md')));
    // The owner moves the folder: the checker says so, and relink finds the recording in its new place by its hash.
    const moved = path.join(fx.dir, 'archive');
    fs.renameSync(path.join(fx.dir, 'videos'), moved);
    assert.ok(codes(checkLibrary(fx.root).warnings).includes('original'));
    const again = (await runTool('kf_source', { action: 'relink', file: moved })).text;
    assert.match(again, /Relinked 1 source/);
    assert.doesNotMatch(again, /library copy deleted/);
    assert.equal(loadLibrary(fx.root).sources.find(s => s.key === 'ATK')!.fm.original, path.join(moved, 'course', 'talk.mp3'));
    assert.ok(!codes(checkLibrary(fx.root).warnings).includes('original'));
  } finally {
    fx.cleanup();
  }
});

/** Commits in a test library need a name to commit under, whatever this machine's git setup. */
function testIdentity(): () => void {
  const keys = ['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL'];
  const before = keys.map(k => process.env[k]);
  for (const k of keys) process.env[k] = k.endsWith('NAME') ? 'Know Fu test' : 'test@example.invalid';
  return () => keys.forEach((k, i) => (before[i] === undefined ? delete process.env[k] : (process.env[k] = before[i])));
}

test('registration and relink commit only the files they changed, never other work in the library', async () => {
  const fx = await builtLibrary();
  const restore = testIdentity();
  try {
    const git = (...args: string[]) => spawnSync('git', args, { cwd: fx.root, encoding: 'utf8' }).stdout;
    const committed = () => git('show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean);
    // builtLibrary leaves the topic, its principles and notes and the compiled source pages uncommitted: a chapter
    // still being written while another source is registered, as in the 4 December course ingest.
    const third = write(fx.dir, 'kiln-notes.md', 'Letters on firing a small kiln, long enough to be registered as a source of its own in this test.\n');
    const added = (await runTool('kf_source', { action: 'add', file: third, title: 'Kiln notes', authors: ['Mara Venn'], key: 'KLT' })).text;
    assert.match(added, /Registration committed [0-9a-f]{7}/);
    const files = committed();
    assert.ok(files.length > 1 && files.every(f => f.startsWith('sources/venn-kiln-notes/') || f === 'log.md'), `the registration commit holds: ${files.join(', ')}`);
    assert.match(git('log', '-1', '--format=%s'), /^source: registered KLT/);
    const waiting = git('status', '--porcelain');
    assert.match(waiting, /knowledge\//, 'the chapter waits for its own check and commit');
    assert.match(waiting, /sources\/carrow-against-the-long-hold\/source\.md/);
    // Relink changes one source page, and commits that page alone.
    const talk = loadLibrary(fx.root).sources.find(s => s.key === 'ATK')!;
    const recording = write(fx.dir, path.join('videos', 'talk.mp3'), 'not really audio, but the hash is what counts');
    const page = path.join(talk.dir, 'source.md');
    fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(/^sha256:.*$/m, `sha256: ${fileSha(recording)}`).replace(/^original:.*$/m, 'original: original/talk.mp3'));
    assert.match((await runTool('kf_source', { action: 'relink', file: path.join(fx.dir, 'videos') })).text, /Relinked 1 source/);
    assert.deepEqual(committed().sort(), ['log.md', 'sources/carrow-against-the-long-hold/source.md']);
    assert.match(git('status', '--porcelain'), /knowledge\//);
    // The chapter's own commit takes everything, because it commits what the checker just passed.
    assert.match((await runTool('kf_check', { commit: 'ingest: the fixture chapter' })).text, /committed [0-9a-f]{7}/);
    assert.equal(git('status', '--porcelain').trim(), '');
  } finally {
    restore();
    fx.cleanup();
  }
});

test('registration works on a bare library: no sources folder, no commits yet, an empty key, reservations left by a dead registration', async () => {
  const fx = freshLibrary();
  const restore = testIdentity();
  try {
    const git = (...args: string[]) => spawnSync('git', args, { cwd: fx.root, encoding: 'utf8' }).stdout;
    // A folder made by hand, not by init: git set up but never committed, and no sources/ yet.
    fs.rmSync(path.join(fx.root, 'sources'), { recursive: true, force: true });
    fs.rmSync(path.join(fx.root, '.git'), { recursive: true, force: true });
    git('init', '-q');
    const log = write(fx.dir, 'firing-log.md', 'A season of firing logs, long enough to be registered as a source of its own in this test.\n');
    const adding = path.join(fx.root, '.knowfu', 'adding');
    fs.mkdirSync(adding, { recursive: true });
    // Left by registrations that stopped: one whose process has exited, one older than any registration runs.
    const gone = spawnSync(process.execPath, ['-e', '0']).pid;
    write(adding, 'id-firing-log.reserved', JSON.stringify({ pid: gone, started: new Date().toISOString() }));
    write(adding, `sha-${fileSha(log).slice(0, 16)}.reserved`, JSON.stringify({ pid: process.pid, started: '2026-01-01T00:00:00.000Z' }));
    // One being written this moment: the file exists before what it says, so it counts as held.
    write(adding, 'id-kiln-diary.reserved', '');
    const added = (await runTool('kf_source', { action: 'add', file: log, title: 'Firing log', key: '' })).text;
    assert.match(added, /Registration committed [0-9a-f]{7}/);
    assert.ok(fs.existsSync(path.join(fx.root, 'sources', 'firing-log', 'source.md')));
    assert.match(loadLibrary(fx.root).sources[0].key, /^[A-Z][A-Z0-9]+$/, 'an empty key is derived from the title');
    // A library's first commit takes everything in it, even when a registration makes it.
    assert.equal(git('status', '--porcelain').trim(), '');
    assert.match(git('ls-files'), /README\.md/);
    const diary = write(fx.dir, 'kiln-diary.md', 'A diary kept beside the kiln, long enough to be registered as a source of its own in this test.\n');
    await assert.rejects(runTool('kf_source', { action: 'add', file: diary, title: 'Kiln diary', id: 'kiln-diary' }), /already being added[\s\S]*delete .*id-kiln-diary\.reserved/);
    assert.deepEqual(fs.readdirSync(adding), ['id-kiln-diary.reserved'], 'stale reservations are cleared, and the held one is left alone');
  } finally {
    restore();
    fx.cleanup();
  }
});

test('a quote cited at a time is checked against the sentence the citation names', async () => {
  const fx = await builtLibrary();
  try {
    const talk = loadLibrary(fx.root).sources.find(s => s.key === 'ATK')!;
    const page = path.join(talk.dir, 'source.md');
    const before = fs.readFileSync(page, 'utf8');
    const quoteErrors = () => checkLibrary(fx.root).errors.filter(e => e.code === 'quote');
    // The talk's transcript has three lines, starting 0:01, 1:10 and 2:30. These words are in the first, two
    // sentences before the one cited. Before 0.15 this passed, because they are in the unit beside the cited one.
    fs.writeFileSync(page, before + '\nThe talk\'s complaint: "a forty minute hold flattens the ash runs" [2:30].\n');
    const wrong = quoteErrors();
    assert.equal(wrong.length, 1);
    assert.match(wrong[0].message, /said at 0:01[\s\S]*\[ATK 0:01\][\s\S]*whole passage, \[ATK 0:01-2:30\]/);
    // Either fix passes.
    for (const at of ['0:01', '0:01-2:30']) {
      fs.writeFileSync(page, before + `\nThe talk's complaint: "a forty minute hold flattens the ash runs" [${at}].\n`);
      assert.deepEqual(quoteErrors(), [], `cited at ${at}`);
    }
    // The sentence it is in, or the one either side, passes.
    for (const at of ['1:10', '0:01', '2:30']) {
      fs.writeFileSync(page, before + `\nThe talk's rule: "I stop stoking the moment cone 9 is flat at the front" [${at}].\n`);
      assert.deepEqual(quoteErrors(), [], `cited at ${at}`);
    }
    // A quotation across two sentences may be cited at either of them.
    for (const at of ['1:10', '2:30']) {
      fs.writeFileSync(page, before + `\nIt ends: "accept an uneven chamber as part of the work. Place the glazes that need more heat near the firebox" [${at}].\n`);
      assert.deepEqual(quoteErrors(), [], `cited at ${at}`);
    }
    // Words the source never says are still refused as before.
    fs.writeFileSync(page, before + '\nThe talk\'s rule: "I stop stoking the moment cone 10 is flat at the back" [1:10].\n');
    assert.match(quoteErrors()[0].message, /aren't in that part of the source/);
  } finally {
    fx.cleanup();
  }
});

test('a well-formed library passes, and the derived parts are brought in step', async () => {
  const fx = await builtLibrary();
  try {
    const report = checkLibrary(fx.root, { fix: true });
    assert.deepEqual(report.errors, []);
    const topic = 'knowledge/ceramics/wood-firing';
    const page = () => fs.readFileSync(path.join(fx.root, topic, 'TOPIC.md'), 'utf8');
    const principle = () => fs.readFileSync(path.join(fx.root, topic, 'principles/heat-work-matures-ware.md'), 'utf8');
    // The topic page lists each principle in a line: what it says, the kind of support it has, and what stands behind it.
    // The talk only qualifies the first principle, so it doesn't count as a source that supports it.
    assert.match(page(), /- \[Heat work matures ware\]\(principles\/heat-work-matures-ware\.md\): Ware matures by .* \(reasoned argument; 1 separate source; qualified by 1; 2 notes\)/);
    assert.match(page(), /- \[Atmosphere decides colour\].* \(bare assertion; 1 separate source; 1 note\)/);
    // A source key means nothing to a person, so the checker writes the name beside it, and the page ends with a key to them.
    assert.match(principle(), /### Mara Venn \(WKH\): states it\n/);
    assert.match(principle(), /### Ilo Carrow \(ATK\): qualifies it\n/);
    assert.match(page(), /## Source keys\n\n<!-- Generated[^\n]*-->\n\n- ATK: Ilo Carrow, "Against the long hold" \(video\)\n- WKH: Mara Venn, "The Wood Kiln Handbook" \(book, 2019\)/);
    // Each principle file lists the notes that rest on it.
    assert.match(principle(), /## Notes\n\n<!-- Generated[^\n]*-->\n\n- \[\[hold-at-cone-9\]\] \(method\): [^\n]*\n- \[\[hold-or-stop-at-cone-9\]\] \(debate\)/);
    assert.match(fs.readFileSync(path.join(fx.root, 'INDEX.md'), 'utf8'), /2 principles, 3 notes, 2 sources/);
    // A second run changes nothing: the fixes are stable.
    assert.deepEqual(checkLibrary(fx.root, { fix: true }).fixed, []);
    // The order of the lines is the author's: move one and it stays moved.
    const first = page().split('\n').find(l => l.startsWith('- [Heat work'))!;
    fs.writeFileSync(path.join(fx.root, topic, 'TOPIC.md'), page().replace(first + '\n', '').replace('\n## Tensions', first + '\n\n## Tensions'));
    checkLibrary(fx.root, { fix: true });
    assert.ok(page().indexOf('- [Atmosphere') < page().indexOf('- [Heat work'), 'the moved line stays where the author put it');
    // A note that stops naming a principle leaves that principle's list, and the topic page shows it as unplaced.
    const file = path.join(fx.root, topic, 'notes/hold-or-stop-at-cone-9.md');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('principles: [heat-work-matures-ware]', 'principles: []'));
    checkLibrary(fx.root, { fix: true });
    assert.doesNotMatch(principle(), /hold-or-stop-at-cone-9/);
    assert.match(page(), /\*\*Notes under no principle yet:\*\*\n\n- \[\[hold-or-stop-at-cone-9\]\]/);
    // A principle may stand with no note under it: its own file carries what it rests on.
    for (const slug of ['hold-at-cone-9', 'hold-or-stop-at-cone-9']) fs.rmSync(path.join(fx.root, topic, `notes/${slug}.md`));
    const alone = checkLibrary(fx.root, { fix: true });
    assert.deepEqual(alone.errors.filter(e => e.file.includes('/principles/')), []);
    assert.doesNotMatch(principle(), /## Notes/);
  } finally {
    fx.cleanup();
  }
});

test('a library from before 0.12 is left alone by the checker and moved by migrate', async () => {
  const fx = await builtLibrary();
  try {
    const dir = path.join(fx.root, 'knowledge/ceramics/wood-firing');
    // Rebuild the old layout: principles written on the topic page, accounts/, an _index.md, an inbox note.
    fs.rmSync(path.join(dir, 'principles'), { recursive: true });
    fs.renameSync(path.join(dir, 'notes'), path.join(dir, 'accounts'));
    for (const name of fs.readdirSync(path.join(dir, 'accounts'))) {
      const note = path.join(dir, 'accounts', name);
      fs.writeFileSync(note, fs.readFileSync(note, 'utf8').replace('type: note', 'type: account'));
    }
    const old = TOPIC.replace(
      /## Principles\n\n[\s\S]*?\n## Tensions/,
      '## Principles\n\n### Heat work matures ware\n\nWare matures by temperature held over time, so the schedule matters as much as the peak.\n\n- **Why:** glaze and body reactions need time at temperature.\n- **Breaks when:** the chamber is too uneven for one schedule.\n- **Held by:** WKH (stated, s.2); ATK (qualifies, 1:10)\n- **Governs:** [[hold-at-cone-9]]\n\n### Atmosphere decides colour\n\nWhat the flame takes from or gives to the ware sets its colour.\n\n- **Why:** a starved flame pulls oxygen out of metal oxides.\n- **Breaks when:** the body has sealed.\n- **Held by:** WKH (inferred, s.3)\n\n## Tensions',
    );
    write(fx.root, 'knowledge/ceramics/wood-firing/TOPIC.md', old);
    write(fx.root, 'knowledge/ceramics/wood-firing/_index.md', 'old index\n');
    write(fx.root, 'inbox/2026-11-01-a-result.md', '---\ntype: note\ntitle: A result\ndate: 2026-11-01\n---\nIt worked.\n');
    // The checker says what to do and changes nothing: the principles on the page are the only copy.
    const before = checkLibrary(fx.root, { fix: true });
    assert.match(before.errors.map(e => e.message).join(' '), /before 0\.12[\s\S]*migrate/);
    assert.equal(fs.readFileSync(path.join(dir, 'TOPIC.md'), 'utf8'), old);
    assert.match(migrateLibrary(fx.root, { dryRun: true }), /nothing was changed/);
    assert.ok(fs.existsSync(path.join(dir, 'accounts')));
    const said = migrateLibrary(fx.root);
    assert.match(said, /2 principle files have TODO lines/);
    assert.ok(!fs.existsSync(path.join(dir, 'accounts')) && !fs.existsSync(path.join(dir, '_index.md')));
    assert.match(fs.readFileSync(path.join(dir, 'notes/hold-at-cone-9.md'), 'utf8'), /^---\ntype: note/);
    assert.match(fs.readFileSync(path.join(fx.root, 'inbox/2026-11-01-a-result.md'), 'utf8'), /^---\ntype: inbox/);
    const moved = fs.readFileSync(path.join(dir, 'principles/heat-work-matures-ware.md'), 'utf8');
    assert.match(moved, /support: TODO/);
    assert.match(moved, /- \*\*Why:\*\* glaze and body reactions need time at temperature\./);
    assert.match(moved, /### Mara Venn \(WKH\): states it\n\nFound at \[WKH s\.2\]\./);
    assert.match(moved, /### Ilo Carrow \(ATK\): qualifies it\n\nFound at \[ATK 1:10\]\./);
    assert.match(fs.readFileSync(path.join(dir, 'principles/atmosphere-decides-colour.md'), 'utf8'), /### Mara Venn \(WKH\): implies it/);
    // The page keeps the order the principles were written in, and none of their text.
    const page = fs.readFileSync(path.join(dir, 'TOPIC.md'), 'utf8');
    assert.ok(page.indexOf('- [Heat work') > 0 && page.indexOf('- [Heat work') < page.indexOf('- [Atmosphere'));
    assert.doesNotMatch(page, /### Heat work/);
    // What migration can't decide is left as errors that say so: the kind of support and the weighing of the logic.
    const after = checkLibrary(fx.root);
    assert.deepEqual([...new Set(after.errors.map(e => e.code))].sort(), ['frontmatter', 'principle']);
    assert.ok(after.errors.every(e => e.file.includes('/principles/')));
    assert.match(migrateLibrary(fx.root), /Nothing to migrate/);
  } finally {
    fx.cleanup();
  }
});

test('the checker catches what breaks a library', async () => {
  const fx = await builtLibrary();
  try {
    const notes = 'knowledge/ceramics/wood-firing/notes';
    const base = NOTES['hold-at-cone-9'];
    // A misquote: the source says forty, not sixty.
    write(fx.root, `${notes}/misquote.md`, base.replace('Hold forty minutes once cone 9 bends', 'A different title entirely here').replace('"Hold the kiln for forty minutes once cone 9 starts to bend."', '"Hold the kiln for sixty minutes once cone 9 starts to bend."'));
    // A dead link, a locator past the end, an unknown key, an unknown principle, an unlisted source.
    write(
      fx.root,
      `${notes}/broken.md`,
      '---\ntype: note\nkind: method\ntitle: Broken on purpose\nsummary: Everything wrong at once.\nprinciples: [no-such-principle]\nsources: [WKH]\nbasis: source\nupdated: 2026-11-10\nmood: bad\n---\nSee [[nowhere]] and [WKH s.99] and [ZZZ p.1] and [ATK 0:20].\n',
    );
    write(fx.root, 'ideas/ten-minute-hold.md', '---\ntype: idea\ntitle: A ten minute hold\nsummary: A short hold might even the chamber and keep ash runs.\nstatus: candidate\npremises: [hold-at-cone-9, no-such-note]\nupdated: 2026-11-10\n---\nTry it.\n');
    // Knowledge may never rest on an idea.
    write(fx.root, `${notes}/leans-on-idea.md`, base.replace('Hold forty minutes once cone 9 bends', 'Leaning on an idea is refused').replace('- see also [[body-reduction-window]]', '- supports [[ten-minute-hold]]'));
    // Words in quote marks with no citation after them can't be checked: a paraphrase dressed as the source's words.
    write(fx.root, `${notes}/loose-quote.md`, base.replace('Hold forty minutes once cone 9 bends', 'Quote marks around a paraphrase').replace('\n## Connections', 'The handbook says "a kiln should always be held for a very long time" and leaves it there.\n\n## Connections'));
    const report = checkLibrary(fx.root);
    assert.deepEqual(codes(report.warnings.filter(w => w.file.endsWith('loose-quote.md') && w.code === 'quote')), ['quote']);
    assert.equal(report.warnings.filter(w => w.file.endsWith('hold-at-cone-9.md') && w.code === 'quote').length, 0, 'a quotation with its citation is left alone');
    // Sources by one author share a family unless told otherwise, so they count once as support.
    assert.equal(loadLibrary(fx.root).sources.find(s => s.key === 'WKH')!.fm.family, 'mara-venn');
    const at = (file: string) => report.errors.filter(e => e.file.endsWith(file));
    assert.deepEqual(codes(at('misquote.md')), ['quote']);
    assert.deepEqual(codes(at('broken.md')).sort(), ['citation', 'citation', 'frontmatter', 'link', 'principle', 'sources']);
    assert.deepEqual(codes(at('leans-on-idea.md')), ['idea-as-evidence']);
    assert.deepEqual(codes(at('ten-minute-hold.md')), ['idea']);
    // A slogan is refused: no boundary, no weighing of its logic, an invented kind of support, and evidence that names no place.
    write(
      fx.root,
      'knowledge/ceramics/wood-firing/principles/fire-is-beautiful.md',
      '---\ntype: principle\ntitle: Fire is beautiful\nsummary: Serve the pot and the fire will serve you.\nsupport: hunch\nupdated: 2026-11-10\n---\nServe the pot and the fire will serve you.\n\n- **Why:** it just is.\n\n## Evidence\n\n### WKH\n\nThe handbook says so somewhere in its pages.\n\n### ZZZ: states it\n\nAnother book says so too, the story goes.\n',
    );
    const slogan = checkLibrary(fx.root)
      .errors.filter(e => e.file.endsWith('fire-is-beautiful.md'))
      .map(e => e.message)
      .join(' ');
    for (const expected of [/Breaks when/, /Merit/, /support is "hunch"/, /doesn't say how the source stands/, /cites nothing from it/, /"ZZZ" isn't a source key/]) assert.match(slogan, expected);
  } finally {
    fx.cleanup();
  }
});

test('a source that only restates stands by a citation under the entry it restates', async () => {
  const fx = await builtLibrary();
  try {
    // A second work by the handbook's author, saying the same thing again.
    const again = write(fx.dir, 'kiln-letters.md', '# Kiln letters\n\n## On cones\n\nA cone bends when it has taken in enough heat work, so read the cone and not only the pyrometer.\n');
    await runTool('kf_source', { action: 'add', file: again, title: 'Kiln letters', authors: ['Mara Venn'], key: 'KLT' });
    const letters = loadLibrary(fx.root).sources.find(s => s.key === 'KLT')!;
    compileSource(fx.root, letters.id, [[`The whole letter [s.1-${letters.units.length}]`, 'Says again that a cone measures heat work. Nothing the handbook lacks.']]);
    const topic = 'knowledge/ceramics/wood-firing';
    const file = path.join(fx.root, topic, 'principles/heat-work-matures-ware.md');
    const base = PRINCIPLES['heat-work-matures-ware'];
    const under = (key: string, line: string) => base.replace(new RegExp(`(\\[${key} [^\\]]+\\]\\.\\n)`), `$1\n${line}\n`);
    const errors = () => checkLibrary(fx.root).errors.filter(e => e.file.endsWith('heat-work-matures-ware.md')).map(e => e.message);

    fs.writeFileSync(file, under('WKH', `**Restated in:** [KLT s.${letters.units.length}]`));
    const report = checkLibrary(fx.root, { fix: true });
    assert.deepEqual(report.errors, []);
    // It counts as a source the principle rests on, and as the same origin as the entry it sits under.
    assert.equal(report.stats.sources.find(s => s.key === 'KLT')!.principles, 1);
    const page = fs.readFileSync(path.join(fx.root, topic, 'TOPIC.md'), 'utf8');
    assert.match(page, /\(reasoned argument; 1 separate source; qualified by 1; 2 notes\)/);
    assert.match(page, /- KLT: Mara Venn, "Kiln letters"/);
    assert.equal(report.warnings.filter(w => /cites KLT/.test(w.message)).length, 0);

    // A different person agreeing is a second observation, so it can't hide under someone else's entry.
    fs.writeFileSync(file, under('ATK', `**Restated in:** [KLT s.${letters.units.length}]`));
    assert.match(errors().join(' '), /KLT is listed under "Restated in" in the entry for ATK, but the two don't share a family/);
    // One place per principle: an entry or a citation, never both.
    fs.writeFileSync(file, under('WKH', `**Restated in:** [KLT s.${letters.units.length}]`) + `\n### KLT: states it\n\nThe letter says a cone bends when it has taken in enough heat work [KLT s.${letters.units.length}].\n`);
    assert.match(errors().join(' '), /KLT has its own entry and is also listed under "Restated in"/);
    // The citation never stands in for the entry's own words.
    fs.writeFileSync(file, base.replace(/The handbook gives the mechanism[^\n]*\n/, `**Restated in:** [KLT s.${letters.units.length}]\n`));
    assert.match(errors().join(' '), /the entry for WKH cites nothing from it/);
  } finally {
    fx.cleanup();
  }
});

test('a compiled source must be mapped end to end', async () => {
  const fx = await builtLibrary();
  try {
    const file = path.join(fx.root, 'sources/venn-the-wood-kiln-handbook/source.md');
    const text = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, text.replace(/### Cooling \[s\.4\]\n\n.*\n\n/, ''));
    const gap = checkLibrary(fx.root).errors.filter(e => e.code === 'map');
    assert.equal(gap.length, 1);
    assert.match(gap[0].message, /no map entry covers s\.4/);
    fs.writeFileSync(file, text);
    // A registered source isn't held to the map rule yet.
    fs.writeFileSync(file, text.replace('status: compiled', 'status: registered').replace(/### Cooling \[s\.4\]\n\n.*\n\n/, ''));
    assert.equal(checkLibrary(fx.root).errors.filter(e => e.code === 'map').length, 0);
  } finally {
    fx.cleanup();
  }
});

test('a source read in part is measured against what its map covers, and its own page is checked too', async () => {
  const fx = await builtLibrary();
  try {
    const file = path.join(fx.root, 'sources/venn-the-wood-kiln-handbook/source.md');
    const text = fs.readFileSync(file, 'utf8');
    // Read so far: sections 1 to 3. Still "registered", so the gap at s.4 is reported, not refused.
    fs.writeFileSync(file, text.replace('status: compiled', 'status: registered').replace(/### Cooling \[s\.4\]\n\n.*\n\n/, ''));
    const partial = checkLibrary(fx.root);
    assert.deepEqual(partial.errors, []);
    const stats = partial.stats.sources.find(s => s.key === 'WKH')!;
    assert.equal(stats.unmapped, 's.4');
    assert.ok(stats.mapped_words > 0 && stats.mapped_words < stats.source_words);
    assert.match((await runTool('kf_check', {})).text, /WKH .*\[registered\]: \d+ of \d+ words mapped \(not yet: s\.4\)/);
    // On its own page a source is cited by bare locator, and a quote there is checked like any other.
    fs.writeFileSync(file, text.replace('Gives the forty minute hold', 'It says "hold the kiln for ninety minutes" [s.2], and gives the forty minute hold'));
    const misquote = checkLibrary(fx.root).errors.filter(e => e.code === 'quote');
    assert.equal(misquote.length, 1);
    assert.match(misquote[0].file, /venn-the-wood-kiln-handbook\/source\.md/);
    fs.writeFileSync(file, text.replace('Gives the forty minute hold', 'A locator past the end [s.40]. Gives the forty minute hold'));
    assert.equal(checkLibrary(fx.root).errors.filter(e => e.code === 'citation').length, 1);
    // An empty Frame is called empty, not missing.
    const topic = path.join(fx.root, 'knowledge/ceramics/wood-firing/TOPIC.md');
    fs.writeFileSync(file, text);
    fs.writeFileSync(topic, fs.readFileSync(topic, 'utf8').replace(/## Frame\n\n.*\n/, '## Frame\n\n'));
    assert.match(checkLibrary(fx.root).errors.map(e => e.message).join(' '), /"## Frame" section is empty/);
  } finally {
    fx.cleanup();
  }
});

test('a long span of source text comes back in pieces that say where to continue', async () => {
  const fx = freshLibrary();
  try {
    const big = write(fx.dir, 'long.md', Array.from({ length: 30 }, (_, i) => `## Part ${i + 1}\n\n` + `Sentence about part ${i + 1}. `.repeat(120)).join('\n\n'));
    await runTool('kf_source', { action: 'add', file: big, title: 'A long text', key: 'LNG' });
    const first = (await runTool('kf_read', { ref: 'LNG', loc: 's.1-30' })).text;
    assert.ok(first.length < 30000, `one reply is ${first.length} characters`);
    const next = /continue with loc "(s\.\d+-30)"/.exec(first);
    assert.ok(next, 'the reply says where to continue');
    assert.match((await runTool('kf_read', { ref: 'LNG', loc: next![1] })).text, new RegExp(`===== LNG ${next![1].split('-')[0].replace('.', '\\.')}`));
    // Registration was committed by itself.
    const log = fs.readFileSync(path.join(fx.root, 'log.md'), 'utf8');
    assert.match(log, /source: registered LNG \(a-long-text\)/);
  } finally {
    fx.cleanup();
  }
});

test('a note may run to 2,000 words, a method or a case to 4,000, and recall loads a long one with a typical one beside it', async () => {
  const fx = await builtLibrary();
  try {
    const sentence = 'The shino carbon trap needs the flame starved early, so carbon settles in the glaze before it melts. ';
    const note = (slug: string, kind: string, words: number) =>
      write(
        fx.root,
        `knowledge/ceramics/wood-firing/notes/${slug}.md`,
        `---\ntype: note\nkind: ${kind}\ntitle: Shino carbon trap ${slug.split('-').at(-1)}\nsummary: Starve the flame early so carbon settles into a shino glaze before it melts.\nprinciples: [atmosphere-decides-colour]\nsources: [WKH]\nbasis: source\nupdated: 2026-12-05\n---\n${sentence.repeat(Math.round(words / 18))}\n`,
      );
    const sized = (slug: string) => checkLibrary(fx.root).warnings.filter(w => w.code === 'size' && w.file.replace(/\\/g, '/').endsWith(`/${slug}.md`));
    const grow = (file: string, words: number) => fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\n$/, sentence.repeat(Math.round(words / 18)) + '\n'));
    // A reference note: 1,900 words is within the limit, 2,300 is asked about.
    const reference = note('shino-carbon-trap-reference', 'reference', 1900);
    assert.equal(sized('shino-carbon-trap-reference').length, 0);
    grow(reference, 400);
    assert.match(sized('shino-carbon-trap-reference')[0]?.message ?? '', /Past 2,000 a note[\s\S]*split it[\s\S]*a point made twice[\s\S]*Never shorten the reasoning, steps, numbers, exceptions or cases/);
    fs.rmSync(reference);
    // A method gets twice the room, since a procedure with its decision points is one idea that runs long.
    const method = note('shino-carbon-trap-method', 'method', 3400);
    assert.equal(sized('shino-carbon-trap-method').length, 0, 'a 3,400-word method is within its limit');
    // 6,000 tokens holds the long method alone; 8,000 and the default hold a typical note beside it. Until 0.24.0
    // the budget counted notes only, at 72% of the figure, and 8,000 held the method alone.
    note('shino-carbon-trap-case', 'case', 700);
    const loaded = (text: string) => (text.match(/### Shino carbon trap/g) ?? []).length;
    assert.equal(loaded((await runTool('kf_recall', { query: 'shino carbon trap', budget: 6000 })).text), 1);
    assert.equal(loaded((await runTool('kf_recall', { query: 'shino carbon trap', budget: 8000 })).text), 2);
    assert.equal(loaded((await runTool('kf_recall', { query: 'shino carbon trap' })).text), 2);
    grow(method, 800);
    assert.match(sized('shino-carbon-trap-method')[0]?.message ?? '', /Past 4,000 even a method usually holds more than one/);
  } finally {
    fx.cleanup();
  }
});

test('recall leads with principles, loads the best note whole and carries what disputes it', async () => {
  const fx = await builtLibrary();
  try {
    checkLibrary(fx.root, { fix: true });
    const text = (await runTool('kf_recall', { query: 'how long should I hold the kiln at cone 9 to even the temperature' })).text;
    const principles = text.indexOf('## Principles in play');
    const notes = text.indexOf('## Notes');
    assert.ok(principles > 0 && notes > principles, 'principles come before notes');
    assert.match(text, /\*\*Heat work matures ware\*\* \(`ceramics\/wood-firing#heat-work-matures-ware`; reasoned argument, 1 separate source; qualified by 1\)[^\n]*\*Merit:\*/);
    assert.match(text.slice(notes), /### Hold forty minutes once cone 9 bends/);
    assert.match(text, /can differ by two cones from firebox to chimney/);
    // The debate that qualifies the hold is either loaded or named as a dispute; it is never silently dropped.
    assert.ok(/### Hold at cone 9, or stop stoking when it falls/.test(text) || /hold-or-stop-at-cone-9` qualifies hold-at-cone-9/.test(text));
    // On a budget too small for both, the qualifying note still travels as a named dispute.
    const tight = (await runTool('kf_recall', { query: 'forty minute hold cone 9', budget: 400 })).text;
    assert.doesNotMatch(tight, /### Hold at cone 9, or stop stoking when it falls/);
    assert.match(tight, /## Disputes and qualifications[\s\S]*hold-or-stop-at-cone-9/);
    // Gists: one line each, nothing loaded.
    const gists = (await runTool('kf_recall', { query: 'reduction colour copper red', load: 'gists' })).text;
    assert.match(gists, /## Matching notes[\s\S]*`body-reduction-window` \(mechanism, ceramics\/wood-firing\)/);
    assert.doesNotMatch(gists, /## Notes\n/);
    // A question only the source text can answer points into the source and says the library has a gap.
    const cooling = (await runTool('kf_recall', { query: 'dunt damper cool matte crystals' })).text;
    assert.match(cooling, /In the sources[\s\S]*WKH s\.4/);
    const nothing = (await runTool('kf_recall', { query: 'zebra accordion' })).text;
    assert.match(nothing, /gap/);
    // A question about something the library lacks shares common words with real notes. It still gets
    // told there is a gap, with no note loaded and no source passage offered as if it were evidence.
    const lacking = (await runTool('kf_recall', { query: 'how do I wire a thermocouple and program an electric controller for the kiln', ideas: true })).text;
    assert.match(lacking, /Nothing in the compiled library clearly answers this/);
    assert.doesNotMatch(lacking, /## Notes\n/);
    assert.doesNotMatch(lacking, /## In the sources/);
    assert.match((await runTool('kf_recall', { query: 'forty minute hold', ideas: true })).text, /No ideas on file match this\./);
    // Sub-questions: each one's best match is present.
    const both = (await runTool('kf_recall', { query: ['when to start body reduction', 'how long to hold at cone 9'], budget: 6000 })).text;
    assert.match(both, /### Body reduction only works before the body seals/);
    assert.match(both, /### Hold forty minutes once cone 9 bends/);
    // Keywords reach a note by words its text never uses.
    const lib = loadLibrary(fx.root);
    assert.equal(search(lib, 'soak', { tiers: ['note'] })[0]?.ref, 'hold-at-cone-9');
  } finally {
    fx.cleanup();
  }
});

test('brief, read and connect', async () => {
  const fx = await builtLibrary();
  try {
    checkLibrary(fx.root, { fix: true });
    assert.match((await runTool('kf_brief', {})).text, /`ceramics\/wood-firing`: .*\(2 principles, 3 notes\)/);
    const topic = (await runTool('kf_brief', { topic: 'wood-firing' })).text;
    assert.match(topic, /## Frame[\s\S]*## Principles[\s\S]*\[Heat work matures ware\]\(principles\/heat-work-matures-ware\.md\)/);
    assert.match((await runTool('kf_read', { ref: 'hold-at-cone-9' })).text, /^---\ntype: note/);
    assert.match((await runTool('kf_read', { ref: 'ceramics/wood-firing#atmosphere-decides-colour' })).text, /^---\ntype: principle[\s\S]*- \*\*Merit:\*\*[\s\S]*### Mara Venn \(WKH\): states it/);
    assert.match((await runTool('kf_read', { ref: 'WKH' })).text, /## Map/);
    await assert.rejects(runTool('kf_read', { ref: 'hold-at-cone' }), /Close: hold-at-cone-9|Nothing is named/);
    const chain = (await runTool('kf_connect', { from: 'hold-at-cone-9', to: 'hold-or-stop-at-cone-9' })).text;
    assert.match(chain, /`hold-or-stop-at-cone-9`/);
    assert.match(chain, /qualifies/);
    const far = (await runTool('kf_connect', { from: 'body-reduction-window', to: 'hold-or-stop-at-cone-9' })).text;
    assert.match(far, /`hold-at-cone-9`/, 'the chain runs through the note that links to both');
    assert.match((await runTool('kf_connect', { from: 'body reduction' })).text, /case of/);
  } finally {
    fx.cleanup();
  }
});

test('a domain page opens by the domain name, and the overview points at it once it says something', async () => {
  const fx = await builtLibrary();
  try {
    checkLibrary(fx.root, { fix: true });
    const page = (body: string) => `---\ntype: domain\ntitle: Ceramics\nsummary: Making and firing pottery.\nupdated: 2026-11-10\n---\n# Ceramics\n${body}`;
    // The fixture's page is a title and nothing more, so the overview has nothing to point at.
    assert.doesNotMatch((await runTool('kf_brief', {})).text, /kf_read ref "ceramics"/);
    assert.match((await runTool('kf_read', { ref: 'ceramics' })).text, /^---\ntype: domain/);
    // So is a page that still holds the sentence a new domain is created with.
    write(fx.root, 'knowledge/ceramics/DOMAIN.md', page('\nWhat this domain covers, and any principle that holds across its topics.\n'));
    assert.doesNotMatch((await runTool('kf_brief', {})).text, /kf_read ref "ceramics"/);
    write(fx.root, 'knowledge/ceramics/DOMAIN.md', page('\nVenn and Carrow both write of maturity and mean different things by it.\n'));
    assert.match((await runTool('kf_read', { ref: 'ceramics' })).text, /^---\ntype: domain[\s\S]*mean different things by it/);
    assert.match((await runTool('kf_brief', {})).text, /`ceramics\/wood-firing`: [^\n]*\n[^\n]*kf_read ref "ceramics"/);
    // A topic path still opens the topic, and a name that already opened something keeps opening it.
    assert.match((await runTool('kf_read', { ref: 'ceramics/wood-firing' })).text, /^# Wood firing/);
    write(fx.root, 'knowledge/ceramics/wood-firing/notes/ceramics.md', NOTES['hold-at-cone-9']);
    assert.match((await runTool('kf_read', { ref: 'ceramics' })).text, /^---\ntype: note/);
    assert.doesNotMatch((await runTool('kf_brief', {})).text, /kf_read ref "ceramics"/, 'the overview never names a ref that opens something else');
  } finally {
    fx.cleanup();
  }
});

test('only the home session changes the library; any session can save to the inbox', async () => {
  const fx = await builtLibrary();
  try {
    process.env.KB_PROJECT = path.join(fx.dir, 'some-project');
    fs.mkdirSync(process.env.KB_PROJECT, { recursive: true });
    await assert.rejects(runTool('kf_source', { action: 'add', file: fx.handbook }), /NOT_HOME|only runs from a session opened in the library folder/);
    await assert.rejects(runTool('kf_check', { commit: 'nope' }), /only runs from a session opened in the library folder/);
    // Reading works from anywhere, and a check from elsewhere changes nothing.
    const before = fs.readFileSync(path.join(fx.root, 'knowledge/ceramics/wood-firing/TOPIC.md'), 'utf8');
    assert.match((await runTool('kf_check', {})).text, /Library:/);
    assert.equal(fs.readFileSync(path.join(fx.root, 'knowledge/ceramics/wood-firing/TOPIC.md'), 'utf8'), before);
    const saved = (await runTool('kf_inbox', { title: 'Ten minute hold worked', body: 'Fired 3 November with a ten minute hold; ash runs survived.' })).text;
    assert.match(saved, /inbox/);
    assert.equal(loadLibrary(fx.root).inbox.length, 1);
    await assert.rejects(runTool('kf_inbox', { title: 'Ten minute hold worked', body: 'again' }), /already saved today/);
    // Pinning records the project, and status reports it.
    assert.match((await runTool('kf_pin', { topic: 'wood-firing' })).text, /ceramics\/wood-firing pinned/);
    assert.match((await runTool('kf_status', {})).text, /Pinned here: ceramics\/wood-firing/);
    assert.match((await runTool('kf_pin', { topic: 'wood-firing', remove: true })).text, /nothing pinned/);
    // Back home: a commit records the change in the log and in git.
    process.env.KB_PROJECT = fx.root;
    const committed = (await runTool('kf_check', { commit: 'test: fixture library' })).text;
    assert.match(committed, /No errors\./);
    assert.match(committed, /committed [0-9a-f]{7}|not committed/);
    assert.match(fs.readFileSync(path.join(fx.root, 'log.md'), 'utf8'), /test: fixture library/);
  } finally {
    fx.cleanup();
  }
});

test("the log and the commit say which agent made a change", async () => {
  const fx = await builtLibrary();
  const before = process.env.KB_ACTOR;
  try {
    process.env.KB_ACTOR = 'codex';
    assert.match((await runTool('kf_check', { commit: 'ingest: the handbook' })).text, /committed [0-9a-f]{7}|not committed/);
    assert.match(fs.readFileSync(path.join(fx.root, 'log.md'), 'utf8'), /\[codex\] ingest: the handbook/);
    // A value that isn't a plain name is left out, never written into the log.
    process.env.KB_ACTOR = 'x; rm -rf';
    await runTool('kf_inbox', { title: 'A note', body: 'So there is something to commit.' });
    await runTool('kf_check', { commit: 'second change' });
    assert.match(fs.readFileSync(path.join(fx.root, 'log.md'), 'utf8'), /\d{4}-\d{2}-\d{2} second change/);
  } finally {
    if (before === undefined) delete process.env.KB_ACTOR;
    else process.env.KB_ACTOR = before;
    fx.cleanup();
  }
});

test('with no config, every tool says how to set up instead of failing obscurely', async () => {
  const fx = freshLibrary();
  try {
    fs.rmSync(fx.config);
    assert.match((await runTool('kf_status', {})).text, /Not set up/);
    await assert.rejects(runTool('kf_brief', {}), /NOT_CONFIGURED|no Know Fu config file/);
    // A 0.5 config (per-agent sections, no top-level library) is named for what it is.
    fs.writeFileSync(fx.config, JSON.stringify({ schema_version: 1, agents: { claude: { library: 'x' } } }));
    await assert.rejects(runTool('kf_brief', {}), /one library for every agent/);
  } finally {
    fx.cleanup();
  }
});

test('a check and the status count the sources, and a check names only the one a session is part-way through', async () => {
  const fx = await builtLibrary();
  const restore = testIdentity();
  try {
    const short = (await runTool('kf_check', {})).text;
    assert.match(short, /^- 2 sources: 2 compiled\. Set sources to list each one\.$/m);
    assert.doesNotMatch(short, /\[compiled\]/);
    // Asked for, every source is listed as it always was.
    const full = (await runTool('kf_check', { sources: true })).text;
    assert.match(full, /^- WKH venn-the-wood-kiln-handbook \[compiled\]: \d+ of \d+ words mapped; evidence for \d+ principles?, cited by \d+ notes?$/m);
    assert.match(full, /^- ATK carrow-against-the-long-hold \[compiled\]/m);
    assert.doesNotMatch(full, /Set sources to list each one/);
    // Mid-ingest: the handbook's map stops before its last section, and a third source is registered and unread.
    const file = path.join(fx.root, 'sources/venn-the-wood-kiln-handbook/source.md');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('status: compiled', 'status: registered').replace(/### Cooling \[s\.4\]\n\n.*\n\n/, ''));
    const log = write(fx.dir, 'firing-log.md', 'A season of firing logs, long enough to be registered as a source of its own in this test.\n');
    assert.match((await runTool('kf_source', { action: 'add', file: log, title: 'Firing log', key: 'LOG' })).text, /Registration committed [0-9a-f]{7}/);
    const during = (await runTool('kf_check', {})).text;
    // The unfinished ones are named by key, since no topic page may list them yet.
    assert.match(during, /^- 3 sources: 1 compiled, 1 part-way through the map \(WKH\), 1 not mapped yet \(LOG\)\. Set sources to list each one\.$/m);
    assert.match(during, /^- WKH venn-the-wood-kiln-handbook \[registered\]: \d+ of \d+ words mapped \(not yet: s\.4\)/m);
    assert.doesNotMatch(during, /^- (ATK|LOG) /m);
    // The status every session starts with counts them too, and says where the map is.
    const status = (await runTool('kf_status', {})).text;
    assert.match(status, /^- sources: 1 compiled, 1 part-way through the map, 1 not mapped yet \(kf_brief maps them by teacher and topic\)$/m);
    assert.doesNotMatch(status, /^- (WKH|ATK|LOG) /m);
    assert.match((await runTool('kf_source', { action: 'list' })).text, /^LOG · firing-log · Firing log/m);
  } finally {
    restore();
    fx.cleanup();
  }
});

test('the overview maps every source: a teacher on one line, a single work under its topic, the rest by title', async () => {
  const fx = await builtLibrary();
  const restore = testIdentity();
  try {
    // Numbered runs fold, a gap starts a new run, and keys without a number stand alone.
    assert.deepEqual(keyRanges(['WKH03', 'ATK', 'WKH01', 'KB2', 'WKH02', 'TT5Y', 'KB1', 'WKH05']), ['KB1-2', 'WKH01-03', 'WKH05', 'ATK', 'TT5Y']);
    await runTool('kf_check', {});
    // A course of three lessons by one teacher, one of them compiled, and one unread work with no author.
    for (const [n, key] of [
      [1, 'KD01'],
      [2, 'KD02'],
      [4, 'KD04'],
    ] as const) {
      const lesson = write(fx.dir, `kiln-days-${n}.md`, `# Kiln days, lesson ${n}\n\nWhat the kiln did on day ${n}, written out at enough length to be a source of its own.\n`);
      assert.match((await runTool('kf_source', { action: 'add', file: lesson, title: `Kiln days, lesson ${n}`, authors: ['Tamsin Ode'], id: `kiln-days-${n}`, key })).text, /Registration committed [0-9a-f]{7}/);
    }
    compileSource(fx.root, 'kiln-days-1', [['The whole lesson [s.1]', 'One day at the kiln.']]);
    const log = write(fx.dir, 'firing-log.md', 'A season of firing logs, long enough to be registered as a source of its own in this test.\n');
    await runTool('kf_source', { action: 'add', file: log, title: 'Firing log', key: 'LOG' });

    const overview = (await runTool('kf_brief', {})).text;
    assert.match(overview, /^Sources: 6 \(3 compiled, 3 not mapped yet\)\.$/m);
    // The teacher's three lessons share a line: how many, how far along, their keys with the run folded, what they feed.
    assert.match(overview, /^- Tamsin Ode: 3 sources, 1 compiled, 2 not mapped yet\. Keys KD01-02, KD04\. On no topic page yet\.$/m);
    // A single work is named by key under the topic whose page lists it with author and title.
    assert.match(overview, /^- ceramics\/wood-firing: 2: ATK, WKH\.$/m);
    assert.doesNotMatch(overview, /The Wood Kiln Handbook/);
    assert.match((await runTool('kf_brief', { topic: 'ceramics/wood-firing' })).text, /^- WKH: Mara Venn, "The Wood Kiln Handbook" \(book, 2019\)$/m);
    // A work on no topic page has nowhere else to be seen, so the overview gives its title.
    assert.match(overview, /^- LOG "Firing log" \(not mapped yet\)$/m);
    assert.match(overview, /kf_source with action "list" names every source by title\./);
    // Nothing is left out: every source's key is on the overview, by name or inside a run.
    const block = overview.slice(overview.indexOf('Sources: 6'), overview.indexOf('\nNext:'));
    const seen = new Set<string>();
    for (const m of block.matchAll(/\b([A-Z]+)(\d+)-(\d+)\b/g)) for (let n = Number(m[2]); n <= Number(m[3]); n++) seen.add(m[1] + String(n).padStart(m[2].length, '0'));
    for (const m of block.matchAll(/\b[A-Z][A-Z0-9]+\b/g)) seen.add(m[0]);
    const keys = loadLibrary(fx.root).sources.map(s => s.key);
    assert.equal(keys.length, 6);
    for (const key of keys) assert.ok(seen.has(key), `${key} is on the overview`);
    assert.ok(!seen.has('KD03'), 'a run never covers a key the library does not hold');
    // The whole list, title by title, is still one call away, and is read from the library as it stands.
    assert.match((await runTool('kf_source', { action: 'list' })).text, /^KD04 · kiln-days-4 · Kiln days, lesson 4/m);
  } finally {
    restore();
    fx.cleanup();
  }
});

test("a commit message keeps its first line for the log, and the lines after it are the commit's body", async () => {
  const fx = await builtLibrary();
  const restore = testIdentity();
  try {
    const git = (...args: string[]) => spawnSync('git', args, { cwd: fx.root, encoding: 'utf8' }).stdout;
    const done = (await runTool('kf_check', { commit: 'ingest: the handbook\r\n\r\nWhat changed and why, in a paragraph.\n\nAnd a second paragraph.\n' })).text;
    assert.match(done, /committed [0-9a-f]{7}\./);
    const log = fs.readFileSync(path.join(fx.root, 'log.md'), 'utf8');
    assert.match(log, /^- \d{4}-\d{2}-\d{2} ingest: the handbook$/m);
    assert.doesNotMatch(log, /What changed and why/);
    assert.equal(git('log', '-1', '--format=%s').trim(), 'ingest: the handbook');
    // The fixture's topic page asks its first open question in this commit, and the body records it after the message.
    assert.equal(git('log', '-1', '--format=%b').trim(), 'What changed and why, in a paragraph.\n\nAnd a second paragraph.\n\nOpen questions: 1 added.');
    // From a shell the message can come from a file, which spares quoting several lines.
    await runTool('kf_inbox', { title: 'A note', body: 'So there is something to commit.' });
    const message = write(fx.dir, 'message.txt', 'inbox: a note saved\n\nSaid at more length here.\n');
    const cli = spawnSync(process.execPath, [path.join(import.meta.dirname, '..', 'plugin', 'engine', 'cli.ts'), 'check', '--commit-file', message, '--errors-only'], { encoding: 'utf8' });
    assert.match(cli.stdout, /committed [0-9a-f]{7}\./);
    assert.equal(git('log', '-1', '--format=%s%n%b').trim(), 'inbox: a note saved\nSaid at more length here.');
  } finally {
    restore();
    fx.cleanup();
  }
});

test('a commit can take only the pages a session names, whatever another session has left unfinished', async () => {
  const fx = await builtLibrary();
  const restore = testIdentity();
  try {
    const git = (...args: string[]) => spawnSync('git', args, { cwd: fx.root, encoding: 'utf8' }).stdout;
    const logged = () => fs.readFileSync(path.join(fx.root, 'log.md'), 'utf8');
    assert.match((await runTool('kf_check', { commit: 'the fixture' })).text, /committed [0-9a-f]{7}\./);
    // Another session is mid-ingest: a note that links to a page it hasn't written yet.
    const theirs = 'knowledge/ceramics/wood-firing/notes/a-note-in-progress.md';
    write(fx.root, theirs, NOTES['body-reduction-window'].replace('Body reduction only works before the body seals', 'A second look at the reduction window') + '\nSee [[a-page-not-written-yet]].\n');
    // This session's own work.
    const mine = 'knowledge/ceramics/wood-firing/notes/hold-at-cone-9.md';
    fs.appendFileSync(path.join(fx.root, mine), '\nA line this session added.\n');
    const before = logged();
    // A commit of the whole library is refused, and says how to commit one's own pages.
    assert.match((await runTool('kf_check', { commit: 'fix: the hold' })).text, /Not committed: fix the errors first\. If every one is in a page another session is still writing, commit your own pages alone: kf_check with commit and only/);
    // Naming the unfinished page, or the folder it is in, doesn't get it committed either.
    assert.match((await runTool('kf_check', { commit: 'fix: the hold', only: [theirs] })).text, /Not committed: 1 error is in what you named\. Fix it first\./);
    assert.match((await runTool('kf_check', { commit: 'fix: the hold', only: ['knowledge\\ceramics\\wood-firing\\notes\\'] })).text, /Not committed: 1 error is in what you named/);
    assert.equal(logged(), before);
    // Naming its own page, the session commits that page and the log line, and is told what stayed behind.
    const done = (await runTool('kf_check', { commit: 'fix: the hold\n\nWhy it changed.', only: [mine] })).text;
    assert.match(done, /committed [0-9a-f]{7}\. Left as they were: \d+ other changed files?, uncommitted, and 1 error outside what you named\./);
    assert.deepEqual(git('show', '--name-only', '--format=', 'HEAD').trim().split('\n').sort(), ['log.md', mine].sort());
    assert.equal(git('log', '-1', '--format=%s%n%b').trim(), 'fix: the hold\nWhy it changed.');
    assert.match(git('status', '--porcelain', '-uall'), /\?\? knowledge\/ceramics\/wood-firing\/notes\/a-note-in-progress\.md/);
    assert.match(logged(), /fix: the hold\n$/);
    // A commit git refuses, here for a page that doesn't exist, leaves no line in the log.
    const after = logged();
    assert.match((await runTool('kf_check', { commit: 'fix: nothing at all', only: ['knowledge/ceramics/no-such-page.md'] })).text, /not committed: /);
    assert.equal(logged(), after);
    // A commit's only names paths inside the library. Without a commit, only names files to check and changes nothing.
    await assert.rejects(runTool('kf_check', { commit: 'x', only: ['../elsewhere'] }), /isn't a path inside the library/);
    assert.match((await runTool('kf_check', { only: [mine] })).text, /^Read-only check of 1 file/);
  } finally {
    restore();
    fx.cleanup();
  }
});

/** Every file under a folder with its size, time and hash, so a test can show that nothing was written. */
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.name === '.git') continue;
      if (e.isDirectory()) walk(full);
      else out[path.relative(root, full)] = `${fs.statSync(full).size} ${fs.statSync(full).mtimeMs} ${fileSha(full)}`;
    }
  };
  walk(root);
  return out;
}

test('a check of named files changes nothing, runs from any session, and lists only their problems', async () => {
  const fx = await builtLibrary();
  try {
    const topic = 'knowledge/ceramics/wood-firing';
    const mine = `${topic}/notes/hold-at-cone-9.md`;
    const theirs = `${topic}/notes/a-note-in-progress.md`;
    // This session misquotes the handbook. Another session's note links to a page it hasn't written yet.
    fs.writeFileSync(path.join(fx.root, mine), NOTES['hold-at-cone-9'].replace('starts to bend." [WKH s.2]', 'starts to sag." [WKH s.2]'));
    write(fx.root, theirs, NOTES['body-reduction-window'].replace('Body reduction only works before the body seals', 'A second look at the reduction window') + '\nSee [[a-page-not-written-yet]].\n');
    // That session holds the write lock, and the topic page's list of principles is out of step, as a check would rebuild it.
    const lock = write(fx.root, '.knowfu/write.lock', 'another session, started just now');
    const before = snapshot(fx.root);
    const text = (await runTool('kf_check', { only: [mine] })).text;
    assert.deepEqual(snapshot(fx.root), before, 'nothing in the library was written');
    assert.match(text, /^Read-only check of 1 file: nothing rewritten, indexed or committed\./);
    // The file's problems in full, with its word count; the rest of the library in one line, never listed.
    assert.match(text, new RegExp(`^${mine}: [\\d,]+ words, \\d+ citations, \\d+ quoting\\. 1 error\\.$`, 'm'));
    assert.match(text, /^- line \d+ \[quote\] the words quoted before \[WKH s\.2\] aren't in that part of the source/m);
    assert.match(text, /^Elsewhere in the library: 1 error and (no warnings|[\d,]+ warnings?), not listed here/m);
    assert.doesNotMatch(text, /a-page-not-written-yet|Library:/);
    // The command line takes a full path or one from the library's top, from a session opened anywhere.
    process.env.KB_PROJECT = path.join(fx.dir, 'some-project');
    const cli = (...args: string[]) => spawnSync(process.execPath, [path.join(ENGINE, 'cli.ts'), 'check', ...args], { encoding: 'utf8' });
    const both = cli('--files', `${path.join(fx.root, mine)}; ${theirs}`);
    assert.equal(both.status, 0, both.stderr);
    assert.match(both.stdout, /^Read-only check of 2 files/);
    // A link to a page not written yet is a note here, because writers link ahead to pages a plan names.
    assert.match(both.stdout, /a-note-in-progress\.md: [^\n]* 1 note\.\nNotes:\n- line \d+ \[link\] \[\[a-page-not-written-yet\]\] points at nothing\.[^\n]*If a plan names that page and it isn't written yet, leave it/);
    assert.match(both.stdout, /^Elsewhere in the library: no errors/m);
    assert.deepEqual(snapshot(fx.root), before, 'the command line wrote nothing either');
    // A whole check from the home session still waits on the lock, and still counts that link as an error.
    process.env.KB_PROJECT = fx.root;
    await assert.rejects(runTool('kf_check', {}), /BUSY|Another session is changing the library/);
    fs.rmSync(lock);
    assert.ok(checkLibrary(fx.root).errors.some(e => e.file === theirs && e.code === 'link'));
    // --files reads, so it won't take a commit.
    const refused = cli('--files', mine, '--commit', 'fix: the hold');
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /check --files only reads/);
  } finally {
    fx.cleanup();
  }
});

test('reader notes and drafts outside the library are checked against the sources they cite', async () => {
  const fx = await builtLibrary();
  try {
    const work = path.join(fx.dir, 'work');
    // A reader's notes have no frontmatter: their citations and quotations are what can be checked.
    const notes = write(
      work,
      'notes/R01.md',
      [
        '# R01 notes',
        '',
        'The handbook: "Hold the kiln for forty minutes once cone 9 starts to bend." [WKH s.2]',
        'Misquoted: "Hold the kiln for an hour once cone 9 starts to bend." [WKH s.2]',
        'Out of range: [WKH s.9]. An unknown key: [XYZ p.3].',
        'The talk, cited at the wrong sentence: "a forty minute hold flattens the ash runs" [ATK 2:30]',
        'A link is no concern of notes: [[a-note-the-plan-names]].',
      ].join('\n'),
    );
    const read = (await runTool('kf_check', { only: [notes] })).text;
    assert.match(read, /R01\.md: \d+ words, 5 citations, 3 quoting\. 4 errors\.\nChecked for citations and quotations only: it has no frontmatter/);
    assert.match(read, /\[quote\] the words quoted before \[WKH s\.2\] aren't in that part of the source/);
    assert.match(read, /\[citation\] \[WKH s\.9\] names nothing in venn-the-wood-kiln-handbook/);
    assert.match(read, /\[citation\] \[XYZ p\.3\] cites a source key that isn't in the library/);
    assert.match(read, /\[quote\] the words quoted before \[ATK 2:30\] are said at 0:01/);

    // A writer's drafts, in a staging folder laid out as <topic>/principles and <topic>/notes, get the page rules
    // and resolve against each other and the library.
    const staged = path.join(work, 'staging', 'wood-firing');
    const principle = write(
      staged,
      'principles/cooling-sets-the-surface.md',
      `---
type: principle
title: Cooling sets the surface
summary: How fast the kiln comes down through 1000 to 800 degrees decides matte or gloss.
support: bare assertion
updated: 2026-12-10
---
# Cooling sets the surface

How fast the kiln comes down through 1000 to 800 degrees decides whether a glaze comes out matte or glossy.

- **Why:** crystals need time at temperature to grow.
- **Breaks when:** the glaze has nothing in it that crystallises.

## Evidence

### WKH: states it

The handbook gives both schedules, slow for matte and crash cooling for gloss [WKH s.4]. The method is [[crash-cooling-for-gloss]], the kiln log is [[a-note-the-plan-names]], and the hold is [[wood-firing#heat-work-matures-ware]].
`,
    );
    const note = write(
      staged,
      'notes/crash-cooling-for-gloss.md',
      `---
type: note
kind: method
title: Crash cool through the crystal range for gloss
summary: For a glossy glaze, take the kiln down fast between 1000 and 800 degrees, so crystals have no time to grow.
principles: [cooling-sets-the-surface]
sources: [WKH]
basis: source
updated: 2026-12-10
---
The handbook's rule for a glossy glaze is short: "Crash cool through the same range for glossy glazes." [WKH s.4] The range is the one where a matte glaze is held, between 1000 and 800 degrees, because that is where crystals grow. Opening the damper is how a wood kiln cools fast, but the same page warns never to open it below 600 degrees until the kiln is under 200, or the ware will dunt [WKH s.4]. So the crash is a window: fast through the crystal range, then slow again before the ware can crack.
`,
    );
    const drafts = (await runTool('kf_check', { only: [principle, note] })).text;
    assert.match(drafts, /cooling-sets-the-surface\.md: [^\n]* 1 error, 1 note\.\nChecked as the draft of knowledge\/ceramics\/wood-firing\/principles\/cooling-sets-the-surface\.md, with the page rules\./);
    assert.match(drafts, /\[principle\] no "- \*\*Merit:\*\*" line/);
    assert.match(drafts, /Notes:\n- line \d+ \[link\] \[\[a-note-the-plan-names\]\] points at nothing/);
    assert.match(drafts, /crash-cooling-for-gloss\.md: [^\n]* No problems\./);
    assert.match(drafts, /^Elsewhere in the library: no errors/m);

    // A draft of a page the library holds stands in for it, so its problems are the draft's alone. Its pictures are
    // found from where the page will live, as they will be once it is moved in.
    const picture = '![the cone pack at the spy hole](../../../../sources/venn-the-wood-kiln-handbook/exhibits/p0002.png)';
    write(staged, 'notes/hold-at-cone-9.md', NOTES['hold-at-cone-9'].replace('starts to bend." [WKH s.2]', 'starts to sag." [WKH s.2]') + `\n${picture}\n`);
    const redraft = (await runTool('kf_check', { only: [path.join(staged, 'notes/hold-at-cone-9.md')] })).text;
    assert.match(redraft, /hold-at-cone-9\.md: [^\n]* 2 errors\.\nChecked as the draft of knowledge\/ceramics\/wood-firing\/notes\/hold-at-cone-9\.md/);
    assert.match(redraft, /\[image\] !\[…\]\([^)]*\) points at nothing: there is no sources\/venn-the-wood-kiln-handbook\/exhibits\/p0002\.png/);
    assert.match(redraft, /^Elsewhere in the library: no errors/m);

    // A new topic staged as <topic>/ alone is placed in the domain its drafts link it under.
    const glazes = path.join(work, 'staging', 'glazes');
    write(glazes, 'TOPIC.md', TOPIC.replace(/Wood firing/g, 'Glazes').replace(/## Principles[\s\S]*?## Tensions/, '## Principles\n\n## Tensions').replace('[[hold-or-stop-at-cone-9]]', '[[ceramics/glazes#ash-glazes-run]]'));
    write(glazes, 'principles/ash-glazes-run.md', PRINCIPLES['atmosphere-decides-colour'].replace(/Atmosphere decides colour/g, 'Ash glazes run'));
    const placed = (await runTool('kf_check', { only: [path.join(glazes, 'TOPIC.md')] })).text;
    assert.match(placed, /Checked as the draft of knowledge\/ceramics\/glazes\/TOPIC\.md/);
    assert.match(placed, /TOPIC\.md: [^\n]* No problems\./);
    assert.doesNotMatch(placed, /is read as the topic/);

    // A whole folder can be named, and nothing outside the library is written either.
    const before = snapshot(work);
    assert.match((await runTool('kf_check', { only: [path.join(work, 'staging')] })).text, /^Read-only check of 5 files/);
    assert.deepEqual(snapshot(work), before);
    // A path that isn't there is said so.
    assert.match((await runTool('kf_check', { only: ['notes/R99.md'] })).text, /notes\/R99\.md: no such file/);
  } finally {
    fx.cleanup();
  }
});

test('a principle id over 80 characters is an error that says why: a longer id never resolves as a link', async () => {
  const fx = await builtLibrary();
  try {
    const topic = path.join(fx.root, 'knowledge/ceramics/wood-firing');
    const long = 'w'.repeat(81);
    const fits = 'v'.repeat(80);
    for (const id of [long, fits]) write(topic, `principles/${id}.md`, PRINCIPLES['atmosphere-decides-colour'].replace(/Atmosphere decides colour/g, `Principle ${id.length}`));
    write(topic, 'notes/links-to-both.md', NOTES['body-reduction-window'].replace('Body reduction only works before the body seals', 'Two links') + `\nSee [[ceramics/wood-firing#${long}]] and [[ceramics/wood-firing#${fits}]].\n`);
    const errors = checkLibrary(fx.root).errors;
    const named = errors.filter(e => e.code === 'name');
    assert.equal(named.length, 1);
    assert.equal(named[0].file, `knowledge/ceramics/wood-firing/principles/${long}.md`);
    assert.match(named[0].message, /the id runs 81 characters\. A link reads only the first 80 characters of an id, so a longer one never resolves as a link/);
    // And it is so: the link to the long id points at nothing, and the one to an id of 80 resolves.
    const links = errors.filter(e => e.code === 'link').map(e => e.message);
    assert.equal(links.length, 1);
    assert.match(links[0], new RegExp(`#${long}\\]\\] points at nothing`));
  } finally {
    fx.cleanup();
  }
});

test('a time range may start before the first line spoken, and a reading past the end gets what there is', async () => {
  const fx = await builtLibrary();
  try {
    const talk = loadLibrary(fx.root).sources.find(s => s.key === 'ATK')!;
    // The talk's first line is at 0:01, as a recording's usually is: "0:00-" is how a person writes "from the start".
    assert.deepEqual(resolveLoc(talk, '0:00-1:00'), resolveLoc(talk, '0:01-1:00'));
    assert.equal(resolveLoc(talk, '0:00'), null, 'a single moment before anything is said still names nothing');
    const page = path.join(talk.dir, 'source.md');
    fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('[0:01-4:00]', '[0:00-4:00]'));
    assert.deepEqual(checkLibrary(fx.root).errors, []);
    assert.match((await runTool('kf_read', { ref: 'ATK', loc: '0:00-0:30' })).text, /Tonight I want to argue/);
    // Asked past the end, a reader gets what there is and where the recording ends.
    const tail = (await runTool('kf_read', { ref: 'ATK', loc: '2:30-9:00' })).text;
    assert.match(tail, /Place the glazes that need more heat/);
    assert.match(tail, /\(ATK ends at 4:00, before the 9:00 asked for: this is all of it\.\)/);
    assert.doesNotMatch((await runTool('kf_read', { ref: 'ATK', loc: '2:30-4:00' })).text, /ends at/);
    await assert.rejects(runTool('kf_read', { ref: 'ATK', loc: '5:00-9:00' }), /ATK has no "5:00-9:00"\. It runs from 0:01/);
    // A citation keeps a strict end: one past the last line is more often a typo than a wish.
    const note = path.join(fx.root, 'knowledge/ceramics/wood-firing/notes/hold-or-stop-at-cone-9.md');
    fs.appendFileSync(note, '\nThe talk ends on placement [ATK 2:30-9:00].\n');
    assert.match(checkLibrary(fx.root).errors.find(e => e.code === 'citation')!.message, /\[ATK 2:30-9:00\] names nothing/);
  } finally {
    fx.cleanup();
  }
});

test('a check with warnings off ends with how many it hid, by kind', async () => {
  const fx = await builtLibrary();
  try {
    // A thin note and a summary past 60 words: warnings of two kinds, whatever else the fixture carries.
    const thin = NOTES['body-reduction-window'].split('---\n');
    write(fx.root, 'knowledge/ceramics/wood-firing/notes/a-thin-note.md', `---\n${thin[1].replace('Body reduction only works before the body seals', 'A thin note')}---\nToo short to stand alone [WKH s.3].\n`);
    const file = path.join(fx.root, 'knowledge/ceramics/wood-firing/principles/heat-work-matures-ware.md');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^summary: .*$/m, `summary: ${'Ware matures by heat work, '.repeat(13).trim()}`));
    const { warnings } = checkLibrary(fx.root);
    const kinds = new Map<string, number>();
    for (const w of warnings) kinds.set(w.code, (kinds.get(w.code) ?? 0) + 1);
    assert.ok(kinds.get('size') && kinds.get('summary'));
    // From another session, so the check is the plain one (the home session's adds a line on open questions).
    process.env.KB_PROJECT = path.join(fx.dir, 'some-project');
    for (const text of [(await runTool('kf_check', { warnings: false })).text, spawnSync(process.execPath, [path.join(ENGINE, 'cli.ts'), 'check', '--errors-only'], { encoding: 'utf8' }).stdout]) {
      assert.doesNotMatch(text, /judgment calls/);
      const line = text.split('\n').find(l => l.includes('not listed'))!;
      assert.match(line, new RegExp(`^${warnings.length} warnings not listed \\(.*\\)\\. Check with warnings on \\(without --errors-only\\) to read them\\.$`));
      for (const [code, n] of kinds) assert.match(line, new RegExp(`[(, ]${n} ${code}[,)]`));
    }
    // A check of named files says it per file.
    const one = (await runTool('kf_check', { only: ['knowledge/ceramics/wood-firing/notes/a-thin-note.md'], warnings: false })).text;
    assert.match(one, /^1 warning not listed \(1 size\)\./m);
  } finally {
    fx.cleanup();
  }
});
