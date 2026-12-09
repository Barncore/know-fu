// Work over many sources at once: registering from a manifest, the repeat check at registration, keeping every
// exhibit a page records, and drafting and writing "What it changed". Tests that need FFmpeg skip where it isn't installed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { commitLibrary } from '../plugin/engine/check.ts';
import { draftChanged, fillChanged } from '../plugin/engine/changed.ts';
import { loadConfig } from '../plugin/engine/config.ts';
import { findTool } from '../plugin/engine/extract.ts';
import { loadLibrary } from '../plugin/engine/library.ts';
import { addManifest } from '../plugin/engine/manifest.ts';
import type { ManifestEntry } from '../plugin/engine/manifest.ts';
import { repeatShares, wordRuns } from '../plugin/engine/repeats.ts';
import { addSource, keepRecords } from '../plugin/engine/sources.ts';
import { runTool } from '../plugin/engine/tools.ts';
import { ENGINE, HANDBOOK, builtLibrary, freshLibrary, write } from './helpers.ts';

const hasFfmpeg = () => {
  try {
    findTool(loadConfig(), 'ffmpeg');
    findTool(loadConfig(), 'ffprobe');
    return true;
  } catch {
    return false;
  }
};

const LETTERS = `# Kiln letters

## Letter one

Dear Ilo, the ash this spring ran thinner than last year, and I think the oak was too dry. A wetter load throws a longer flame across the chamber, and the shelves nearest the chimney caught more ash than they have in years. I will split the next load thicker and see whether the runs come back on the front shelves as well as the back.
`;

const OTHER = `# Notes on clay bodies

## Mixing

A stoneware body for wood firing wants more fireclay than a body for gas, because the long firing and the ash both push it toward slumping. Wedge each batch the same number of turns, store it wrapped for a month, and throw from the oldest bag first. A body that has aged throws taller and cracks less in the long cool.
`;

/** What source add prints, through the tool, as the command line's manifest run calls it. */
const realAdd = async (entry: ManifestEntry) => (await runTool('kf_source', { action: 'add', ...entry })).text;

test('registration names a source of its family that already holds much of its text, and is silent below the share or outside the family', async () => {
  const fx = await builtLibrary();
  try {
    // A marker line and a timestamp aren't words of the source: a transcript and the same words as plain text match.
    const words = 'the kiln fires best when the wood is split thin and stacked to dry for a year';
    assert.deepEqual([...wordRuns(`===== 0:00-2:00 =====\n[0:01] ${words}\n`)], [...wordRuns(words)]);

    // The handbook again, retitled and with a word changed here and there: the same material.
    const again = write(fx.dir, 'handbook-again.md', HANDBOOK.replace('# The Wood Kiln Handbook', '# Wood kiln notes').replace('forty minutes', 'forty-five minutes').replace('one hour', 'an hour'));
    const same = await runTool('kf_source', { action: 'add', file: again, title: 'Wood kiln notes', authors: ['Mara Venn'], key: 'WKN' });
    assert.match(same.text, /Repeats: 9\d% of this text's runs of 8 words are also in WKH \(venn-the-wood-kiln-handbook\), a source of the family "mara-venn"\. Compare a stretch of each/);

    // Another text by the same author shares a word or two and no runs worth naming.
    const other = await runTool('kf_source', { action: 'add', file: write(fx.dir, 'clay.md', OTHER), title: 'Notes on clay bodies', authors: ['Mara Venn'], key: 'NCB' });
    assert.doesNotMatch(other.text, /Repeats:/);

    // The same words from another family aren't looked for: a repeat comes from the same origin.
    const elsewhere = write(fx.dir, 'handbook-copied.md', HANDBOOK.replace('# The Wood Kiln Handbook', '# A copied handbook'));
    const copied = await runTool('kf_source', { action: 'add', file: elsewhere, title: 'A copied handbook', authors: ['Pell Orrin'], key: 'ACH' });
    assert.doesNotMatch(copied.text, /Repeats:/);

    // Shares are largest first, and a text too short to judge reports nothing.
    const lib = loadLibrary(fx.root);
    const shares = repeatShares(HANDBOOK, lib.sources.filter(s => ['WKH', 'WKN', 'NCB'].includes(s.key)));
    assert.deepEqual(
      shares.map(s => s.share),
      shares.map(s => s.share).sort((a, b) => b - a),
    );
    assert.deepEqual([shares[0].key, shares[0].share], ['WKH', 1]);
    assert.deepEqual(repeatShares('A short line of text.', lib.sources), []);
  } finally {
    fx.cleanup();
  }
});

test('a manifest registers its entries in order with its defaults, and a second run skips everything the library holds', async () => {
  const fx = await builtLibrary();
  try {
    write(fx.dir, 'list/letters.md', LETTERS);
    write(fx.dir, 'list/clay.md', OTHER);
    const manifest = write(
      fx.dir,
      'list/manifest.json',
      JSON.stringify({
        defaults: { authors: ['Ada Lane'], family: 'ada-lane', kind: 'notes', terms: ['ash'], tier: 1 },
        sources: [
          { file: 'letters.md', title: 'Kiln letters', key: 'KLT', id: 'lane-kiln-letters', year: 2021, terms: 'flame; oak' },
          { file: 'clay.md', title: 'Notes on clay bodies', key: 'NCB', authors: 'Ada Lane; Ilo Carrow' },
          // The handbook file itself: the library holds it as WKH, whatever this entry calls it.
          { file: fx.handbook, title: 'The handbook again', key: 'THA' },
        ],
      }),
    );
    const given: ManifestEntry[] = [];
    const printed: string[] = [];
    const run = (options: Partial<Parameters<typeof addManifest>[2]> = {}) =>
      addManifest(loadConfig(), manifest, {
        add: async entry => {
          given.push(entry);
          return realAdd(entry);
        },
        print: text => printed.push(text),
        ...options,
      });
    const first = await run();
    assert.match(first, /3 entries\. Registered 2, already in the library 1, failed 0\./);
    assert.match(first, /Ignored fields: tier\./);
    assert.equal(given.length, 2, 'the handbook is a document, known by its hash before source add is called');
    assert.deepEqual(given[0], { file: path.join(fx.dir, 'list', 'letters.md'), title: 'Kiln letters', year: '2021', kind: 'notes', id: 'lane-kiln-letters', key: 'KLT', family: 'ada-lane', authors: ['Ada Lane'], terms: ['ash', 'flame', 'oak'] });
    assert.deepEqual(given[1].authors, ['Ada Lane', 'Ilo Carrow']);
    assert.match(printed[0], /^\[1\/3\] KLT\nAdded KLT · lane-kiln-letters/);
    assert.equal(printed[2], '[3/3] THA: already in the library as WKH (venn-the-wood-kiln-handbook).');
    const lib = loadLibrary(fx.root);
    assert.equal(lib.sources.find(s => s.key === 'KLT')?.fm.family, 'ada-lane');
    assert.ok(lib.sources.find(s => s.key === 'NCB'));
    assert.ok(!lib.sources.find(s => s.key === 'THA'));

    // Run again: every entry is found in the library, by its hash, before source add is called.
    given.length = 0;
    const second = await run();
    assert.match(second, /Registered 0, already in the library 3, failed 0\./);
    assert.equal(given.length, 0);

    // Keys or ids name the entries to run, and one the manifest doesn't have is refused before anything runs.
    assert.match(await run({ only: ['ncb'] }), /^Manifest .*: 1 entry\./);
    await assert.rejects(run({ only: ['NOPE'] }), /no entry with key or id nope/);
  } finally {
    fx.cleanup();
  }
});

test('a manifest gives each entry its own cost cap, and a dry run registers nothing and adds up the caps', async () => {
  const fx = freshLibrary();
  try {
    const manifest = write(
      fx.dir,
      'manifest.json',
      JSON.stringify([
        { file: 'a.mp3', key: 'AAA', max_cost: 0.2 },
        { file: 'b.mp3', key: 'BBB' },
        { file: 'c.mp3', key: 'CCC' },
      ]),
    );
    const caps: (number | undefined)[] = [];
    const add = async (e: ManifestEntry) => {
      caps.push(e.max_cost);
      return 'added';
    };
    await addManifest(loadConfig(), manifest, { maxCost: 0.05, add });
    assert.deepEqual(caps, [0.2, 0.05, 0.05], "an entry's own cap wins, and --max-cost fills the rest");
    caps.length = 0;
    const dry = await addManifest(loadConfig(), manifest, { maxCost: 0.05, add, dryRun: true });
    assert.equal(caps.length, 0);
    assert.match(dry, /3 entries, 0 already in the library, 3 to register, caps adding up to 0\.300\. Nothing was registered\./);
    // A cap that isn't an amount is refused before anything runs.
    write(fx.dir, 'bad.json', JSON.stringify([{ file: 'a.mp3', max_cost: 'lots' }]));
    await assert.rejects(addManifest(loadConfig(), path.join(fx.dir, 'bad.json'), { add }), /max_cost "lots"; it is an amount/);
    await assert.rejects(addManifest(loadConfig(), path.join(fx.dir, 'none.json'), { add }), /No manifest at/);
  } finally {
    fx.cleanup();
  }
});

test('a manifest run stops at the first SPEND_LIMIT and names what it did not try, and goes on past a recording it cannot transcribe', async t => {
  const fx = freshLibrary();
  try {
    if (!hasFfmpeg()) return t.skip("FFmpeg isn't installed");
    const tone = path.join(fx.dir, 'lesson.wav');
    const made = spawnSync(findTool(loadConfig(), 'ffmpeg'), ['-nostdin', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', tone], { stdio: 'ignore' });
    if (made.status !== 0) return t.skip("this FFmpeg can't synthesize a test tone");
    const raw = JSON.parse(fs.readFileSync(fx.config, 'utf8'));
    fs.writeFileSync(fx.config, JSON.stringify({ ...raw, transcription: { endpoint: 'https://transcribe.invalid/v1/audio/transcriptions', model: 'test-model', api_key_file: write(fx.dir, 'key.txt', 'not-a-real-key'), cost_per_minute: 0.6 } }));
    write(fx.dir, 'letters.md', LETTERS);
    write(fx.dir, 'clay.md', OTHER);
    const manifest = write(fx.dir, 'manifest.json', JSON.stringify({ defaults: { authors: ['Ada Lane'] }, sources: [{ file: 'letters.md', key: 'KLT' }, { file: 'lesson.wav', key: 'LSN', max_cost: 1 }, { file: 'clay.md', key: 'NCB' }] }));
    let calls = 0;
    // The provider refuses payment, as it does when the key's credit runs out.
    const refused = (async () => {
      calls++;
      return new Response('{"error":"insufficient credit"}', { status: 402 });
    }) as typeof fetch;
    const add = (entry: ManifestEntry) => runTool('kf_source', { action: 'add', ...entry, fetcher: refused }).then(r => r.text);
    const summary = await addManifest(loadConfig(), manifest, { add });
    assert.ok(calls >= 1);
    assert.match(summary, /Registered 1, already in the library 0, failed 1, not tried 1\./);
    assert.match(summary, /- LSN: SPEND_LIMIT: The transcription API refused payment \(402\)/);
    assert.match(summary, /Stopped at LSN, on SPEND_LIMIT\. Not tried: NCB\./);
    assert.deepEqual(
      loadLibrary(fx.root).sources.map(s => s.key),
      ['KLT'],
    );

    // With no transcription set up, the recording fails before anything is spent and the documents after it register.
    fs.writeFileSync(fx.config, JSON.stringify(raw));
    const next = await addManifest(loadConfig(), manifest, { add });
    assert.match(next, /Registered 1, already in the library 1, failed 1\./);
    assert.match(next, /- LSN: NOT_CONFIGURED/);
    assert.doesNotMatch(next, /Stopped at/);
    assert.deepEqual(loadLibrary(fx.root).sources.map(s => s.key).sort(), ['KLT', 'NCB']);

    // A recording copied to a second place is the same file: source add knows it by its hash before anything is spent.
    fs.writeFileSync(fx.config, JSON.stringify({ ...raw, transcription: { endpoint: 'https://transcribe.invalid/v1/audio/transcriptions', model: 'test-model', api_key_file: path.join(fx.dir, 'key.txt'), cost_per_minute: 0.6 } }));
    fs.copyFileSync(tone, path.join(fx.dir, 'lesson-copy.wav'));
    const spoken = (async () => new Response(JSON.stringify({ text: 'Risk first.', segments: [{ start: 0, end: 3, text: 'Risk first.' }] }), { status: 200 })) as typeof fetch;
    const twice = write(fx.dir, 'twice.json', JSON.stringify([{ file: 'lesson.wav', key: 'LSN', max_cost: 1 }, { file: 'lesson-copy.wav', key: 'LSC', max_cost: 1 }]));
    const printed: string[] = [];
    const copies = await addManifest(loadConfig(), twice, { add: entry => runTool('kf_source', { action: 'add', ...entry, fetcher: spoken }).then(r => r.text), print: text => printed.push(text) });
    assert.match(copies, /Registered 1, already in the library 1, failed 0\./);
    assert.match(printed[1], /^\[2\/2\] LSC: This exact file is already in the library as lesson \(LSN\)\./);
  } finally {
    fx.cleanup();
  }
});

test('keep --records keeps every frame, crop and picture crop the exhibit records name, and a second run opens nothing', async t => {
  const fx = freshLibrary();
  try {
    if (!hasFfmpeg()) return t.skip("FFmpeg isn't installed");
    const ffmpeg = findTool(loadConfig(), 'ffmpeg');
    const video = path.join(fx.dir, 'lesson.mp4');
    const made = spawnSync(ffmpeg, ['-nostdin', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=12', '-f', 'lavfi', '-i', 'color=c=white:s=640x360:r=10:d=12,drawbox=x=60:y=120:w=120:h=90:color=black:t=fill', '-map', '1:v', '-map', '0:a', '-pix_fmt', 'yuv420p', '-shortest', video], { stdio: 'ignore' });
    if (made.status !== 0) return t.skip("this FFmpeg can't synthesize a test video");
    const chart = path.join(fx.dir, 'chart.png');
    if (spawnSync(ffmpeg, ['-nostdin', '-y', '-f', 'lavfi', '-i', 'color=c=gray:s=200x100', '-frames:v', '1', chart], { stdio: 'ignore' }).status !== 0) return t.skip("this FFmpeg can't make a PNG");
    const raw = JSON.parse(fs.readFileSync(fx.config, 'utf8'));
    fs.writeFileSync(fx.config, JSON.stringify({ ...raw, transcription: { endpoint: 'https://transcribe.invalid/v1/audio/transcriptions', model: 'test-model', api_key_file: write(fx.dir, 'key.txt', 'not-a-real-key'), cost_per_minute: 0.06 } }));
    const fetcher = (async () => new Response(JSON.stringify({ text: 'The box sits on the left. It does not move.', segments: [{ start: 1, end: 4, text: 'The box sits on the left.' }, { start: 6, end: 9, text: 'It does not move.' }] }), { status: 200 })) as typeof fetch;
    await addSource(loadConfig(), { file: video, title: 'Box lesson', key: 'BOX', fetcher, max_cost: 1 });
    const source = () => loadLibrary(fx.root).sources[0];
    const page = path.join(source().dir, 'source.md');
    const exhibits = path.join(source().dir, 'exhibits');
    const record = (heading: string, crop = '') => `### ${heading}\n\n- **Shows:** a black box on a white screen, left of centre, with nothing else drawn.\n${crop ? `- **Crop:** ${crop}\n` : ''}\n`;
    fs.appendFileSync(page, '\n## Exhibits\n\n' + record('0:05 The box, cropped', '0, 20, 50, 50') + record('0:09 The whole screen') + record('The box, with no time') + record('s0001-chart.png A chart that came with it', '10,10,50,50'));
    const results = keepRecords(loadConfig(), source());
    const outcome = (start: string) => results.find(r => r.record.heading.startsWith(start))!;
    assert.equal(outcome('0:05').outcome, 'kept');
    assert.equal(outcome('0:05').detail, 't0000050-c0-200-500-500.jpg');
    assert.equal(outcome('0:09').detail, 't0000090.jpg');
    assert.match(outcome('The box').detail, /starts with no time, page or picture file/);
    assert.match(outcome('s0001').detail, /no kept picture named s0001-chart\.png/);
    assert.deepEqual(fs.readdirSync(exhibits).sort(), ['t0000050-c0-200-500-500.jpg', 't0000050.jpg', 't0000090.jpg']);

    // A picture kept from its own file gets the crop its record asks for, cut from the kept copy.
    await runTool('kf_source', { action: 'keep', ref: 'BOX', loc: '0:01', file: chart, name: 'chart' });
    fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('### s0001-chart.png', '### t0000010-chart.png'));
    const picture = keepRecords(loadConfig(), source()).find(r => r.record.picture);
    assert.equal(picture?.outcome, 'kept');
    assert.equal(picture?.detail, 't0000010-chart-c100-100-500-500.png');
    assert.ok(fs.existsSync(path.join(exhibits, 't0000010-chart-c100-100-500-500.png')));

    // Once kept, a second run doesn't open the video: it still reports in full after the video has moved.
    fs.renameSync(video, path.join(fx.dir, 'moved.mp4'));
    const again = keepRecords(loadConfig(), source());
    assert.deepEqual(
      again.map(r => r.outcome),
      ['already kept', 'already kept', 'problem', 'already kept'],
    );
    const check = (await runTool('kf_check', { warnings: false })).text;
    assert.doesNotMatch(check, /has no kept frame/);
  } finally {
    fx.cleanup();
  }
});

test('source changed drafts the section from evidence entries and git, and --fill writes it once', async () => {
  const fx = await builtLibrary();
  try {
    const committed = commitLibrary(fx.root, 'ingest: the handbook and the talk');
    assert.match(committed, /committed/);
    const draft = (key: string, since?: string) => {
      const lib = loadLibrary(fx.root);
      return draftChanged(lib, lib.sources.find(s => s.key === key)!, { since });
    };
    // Everything the handbook's ingest wrote is new since its registration, and named it from its first commit.
    const wkh = draft('WKH');
    assert.match(wkh, /^WKH · venn-the-wood-kiln-handbook, measured from [0-9a-f]{7}, the commit that registered WKH/);
    assert.match(wkh, /- new: \[\[ceramics\/wood-firing#heat-work-matures-ware\]\], states it/);
    assert.match(wkh, /- new: \[\[hold-at-cone-9\]\] \(ceramics\/wood-firing\)/);
    assert.match(wkh, /- \*\*Added:\*\* \[\[ceramics\/wood-firing#heat-work-matures-ware\]\] \(states it\), \[\[ceramics\/wood-firing#atmosphere-decides-colour\]\] \(states it\)/);
    assert.match(draft('ATK'), /- new: \[\[ceramics\/wood-firing#heat-work-matures-ware\]\], qualifies it/);

    // A later letter by the same potter: restated under the handbook's entry, qualifying another, revising a note,
    // in a principle written today and not yet committed, and in an open question asked since.
    const klt = await runTool('kf_source', { action: 'add', file: write(fx.dir, 'letters.md', LETTERS), title: 'Kiln letters', authors: ['Mara Venn'], key: 'KLT' });
    assert.match(klt.text, /Added KLT/);
    const principles = path.join(fx.root, 'knowledge/ceramics/wood-firing/principles');
    const edit = (file: string, from: string, to: string) => fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(from, to));
    edit(path.join(principles, 'heat-work-matures-ware.md'), 'which is why potters read cones [WKH s.2].', 'which is why potters read cones [WKH s.2].\n\n**Restated in:** [KLT s.2]');
    fs.appendFileSync(path.join(principles, 'atmosphere-decides-colour.md'), '\n### KLT: qualifies it\n\nA wetter load throws a longer flame and more ash onto the back shelves [KLT s.2].\n');
    const note = path.join(fx.root, 'knowledge/ceramics/wood-firing/notes/body-reduction-window.md');
    edit(note, 'sources: [WKH]', 'sources: [WKH, KLT]');
    edit(note, 'can recover and temperature can.', 'can recover and temperature can. A wetter load changes the flame too [KLT s.2].');
    edit(path.join(fx.root, 'knowledge/ceramics/wood-firing/TOPIC.md'), '## Open questions\n', '## Open questions\n\n- Does a wetter load change the reduction colours? Bears on [[#atmosphere-decides-colour]].\n- How long should wood dry? Nothing here bears on it.');
    commitLibrary(fx.root, 'ingest: the letters');
    write(fx.root, 'knowledge/ceramics/wood-firing/principles/ash-needs-a-moving-flame.md', '---\ntype: principle\ntitle: Ash needs a moving flame\nsummary: Ash travels only as far as the flame carries it.\nsupport: bare assertion\nupdated: 2026-12-10\n---\n# Ash needs a moving flame\n\nAsh travels as far as the flame carries it.\n\n- **Why:** ash is carried by the draft.\n- **Breaks when:** the draft is choked.\n- **Merit:** one letter, one season.\n\n## Evidence\n\n### KLT: states it\n\nThe longer flame of a wetter load carried ash to the chimney shelves [KLT s.2].\n');
    const later = draft('KLT');
    assert.match(later, /- gained it: \[\[ceramics\/wood-firing#heat-work-matures-ware\]\], restated under WKH's entry, which states it/);
    assert.match(later, /- gained it: \[\[ceramics\/wood-firing#atmosphere-decides-colour\]\], qualifies it/);
    assert.match(later, /- new, not committed yet: \[\[ceramics\/wood-firing#ash-needs-a-moving-flame\]\], states it/);
    assert.match(later, /- revised: \[\[body-reduction-window\]\]/);
    assert.match(later, /written since and names a page above: Does a wetter load change the reduction colours\?/);
    assert.doesNotMatch(later, /How long should wood dry/);
    assert.match(later, /- \*\*Added:\*\* \[\[ceramics\/wood-firing#ash-needs-a-moving-flame\]\] \(states it\)/);
    assert.match(later, /- \*\*Strengthened or sharpened:\*\* \[\[ceramics\/wood-firing#heat-work-matures-ware\]\] \(restated under WKH's entry, which states it\)/);
    assert.match(later, /- \*\*Qualified:\*\* \[\[ceramics\/wood-firing#atmosphere-decides-colour\]\]/);
    assert.match(later, /- \*\*Revised notes:\*\* \[\[body-reduction-window\]\]/);
    // Measured from a later commit, the pages that already named it say so.
    assert.match(draft('KLT', 'HEAD'), /- already named it: \[\[ceramics\/wood-firing#atmosphere-decides-colour\]\]/);
    assert.throws(() => draft('KLT', 'no-such-commit'), /No commit "no-such-commit"/);

    // --fill: in place of the placeholder, then as one more paragraph before the next section, and never twice.
    const wkhPage = path.join(fx.root, 'sources/venn-the-wood-kiln-handbook/source.md');
    fs.appendFileSync(wkhPage, '\n## Exhibits\n\n### p.1 Nothing\n');
    const fill = (texts: Record<string, string>) => fillChanged(loadLibrary(fx.root), texts);
    const first = fill({ KLT: 'Qualifies [[wood-firing#atmosphere-decides-colour]].', WKH: 'A second paragraph.', ZZZ: 'x' });
    assert.deepEqual(
      first.map(r => [r.key, r.outcome]),
      [
        ['KLT', 'filled'],
        ['WKH', 'added a paragraph'],
        ['ZZZ', 'problem'],
      ],
    );
    assert.match(first[0].detail, /2 other TODO lines remain, so its status stays registered/);
    const wkhText = fs.readFileSync(wkhPage, 'utf8');
    assert.ok(wkhText.indexOf('A second paragraph.') < wkhText.indexOf('## Exhibits'), wkhText);
    assert.match(wkhText, /It supplied the notes in this fixture\.\n\nA second paragraph\.\n/);
    assert.equal(fill({ WKH: 'A second paragraph.' })[0].outcome, 'already there');
    // With About and Map written, the page has no placeholder left and is marked compiled.
    const kltPage = path.join(fx.root, 'sources/venn-kiln-letters/source.md');
    fs.writeFileSync(kltPage, fs.readFileSync(kltPage, 'utf8').replace(/^TODO: one short.*$/m, 'A potter writing to another.').replace(/^TODO: one "###.*$/m, '### The letter [s.1-2]\n\nAsh and a wet load.'));
    const done = fill({ KLT: 'Adds [[wood-firing#ash-needs-a-moving-flame]].' });
    assert.equal(done[0].outcome, 'added a paragraph');
    assert.equal(done[0].detail, 'status set to compiled.');
    assert.match(fs.readFileSync(kltPage, 'utf8'), /^status: compiled$/m);
  } finally {
    fx.cleanup();
  }
});

test('the command line runs the source batch commands and reads their flags in either order', async () => {
  const fx = await builtLibrary();
  try {
    const cli = (...args: string[]) => spawnSync(process.execPath, [path.join(ENGINE, 'cli.ts'), ...args], { env: { ...process.env, KNOW_FU_CONFIG: fx.config, KB_PROJECT: fx.root }, encoding: 'utf8' });
    assert.match(cli('source', 'add', '--manifest').stdout, /registers the sources a JSON file lists/);
    write(fx.dir, 'letters.md', LETTERS);
    write(fx.dir, 'clay.md', OTHER);
    const manifest = write(fx.dir, 'manifest.json', JSON.stringify([{ file: 'letters.md', key: 'KLT' }, { file: 'clay.md', key: 'NCB' }]));
    // "--dry-run NCB": the word after a flag that takes no value is one more key.
    const dry = cli('source', 'add', '--manifest', manifest, '--dry-run', 'NCB');
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /\[1\/1\] NCB: would register/);
    assert.match(dry.stdout, /Nothing was registered\./);
    const real = cli('source', 'add', '--manifest', manifest);
    assert.equal(real.status, 0, real.stderr);
    assert.match(real.stdout, /Registered 2, already in the library 0, failed 0\./);
    assert.match(cli('source', 'changed', 'WKH').stdout, /Principles that hold it \(2\):/);
    const keep = cli('source', 'keep', '--records', 'WKH', 'ATK');
    assert.equal(keep.status, 0, keep.stderr);
    assert.match(keep.stdout, /WKH \(venn-the-wood-kiln-handbook\): 0 records[\s\S]*ATK \(carrow-against-the-long-hold\): 0 records/);
    const bare = cli('source', 'changed');
    assert.equal(bare.status, 1);
    assert.match(bare.stderr, /source changed needs the source keys/);
    write(fx.dir, 'fill.json', JSON.stringify({ KLT: 'Adds a letter.' }));
    assert.match(cli('source', 'changed', '--fill', path.join(fx.dir, 'fill.json')).stdout, /KLT: filled\./);
  } finally {
    fx.cleanup();
  }
});
