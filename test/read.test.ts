// Reading several places in one call, and finding words in the sources. The library is the invented one from
// helpers.ts, a handbook in sections (WKH) and a talk (ATK), plus a lecture added here whose captions are 40 seconds
// apart, so each is a line of its own: said at 0:05, 0:45, 1:25, 2:05, 2:45, 3:25, 4:05 and 4:45.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadLibrary } from '../plugin/engine/library.ts';
import { findInSources, parsePlaces, readPlaces } from '../plugin/engine/recall.ts';
import { runTool } from '../plugin/engine/tools.ts';
import { ENGINE, builtLibrary, write } from './helpers.ts';

const SAID = [
  'Clay is dug in autumn and left to weather over winter.',
  'Frost opens the lumps so water can reach every grain.',
  'In spring the weathered clay is slaked in water for a week.',
  'Sieve the slip through a sixty mesh screen before it settles.',
  'Dry the slip on plaster bats until it no longer sticks to the hand.',
  'Wedge the clay forty times to drive out the air.',
  'Store it wrapped for a month so the bacteria can work.',
  'Aged clay throws taller walls than fresh clay.',
];
const stamp = (s: number) => `00:0${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')},000`;
const LECTURE = SAID.map((line, i) => `${i + 1}\n${stamp(5 + 40 * i)} --> ${stamp(15 + 40 * i)}\n${line}\n`).join('\n');

async function library() {
  const fx = await builtLibrary();
  await runTool('kf_source', { action: 'add', file: write(fx.dir, 'clay-lecture.srt', LECTURE), title: 'Preparing clay', authors: ['Ilo Carrow'], key: 'LEC', kind: 'video' });
  return fx;
}

const read = async (args: Record<string, unknown>) => (await runTool('kf_read', args)).text;
/** The block of a reply under one place's heading. */
const block = (text: string, heading: string) => {
  const start = text.indexOf(`===== ${heading} =====`);
  assert.ok(start >= 0, `no block for ${heading} in:\n${text}`);
  const next = text.indexOf('\n\n', start);
  return text.slice(start, next < 0 ? undefined : next);
};

test('several places come back in one reply, in the order asked, each moment with the line either side of it', async () => {
  const fx = await library();
  try {
    const text = await read({ ref: 'LEC', loc: '2:45 0:05' });
    assert.ok(text.indexOf('===== LEC 2:45 =====') < text.indexOf('===== LEC 0:05 ====='), 'in the order asked');
    assert.equal(block(text, 'LEC 2:45'), `===== LEC 2:45 =====\n[2:05] ${SAID[3]}\n[2:45] ${SAID[4]}\n[3:25] ${SAID[5]}`);
    assert.equal(block(text, 'LEC 0:05'), `===== LEC 0:05 =====\n[0:05] ${SAID[0]}\n[0:45] ${SAID[1]}`, 'the first line has nothing before it');

    // A moment inside a line is read from the line it falls in, where the threads' printers found nothing.
    assert.equal(block(await read({ ref: 'LEC', loc: '3:00 4:45', around: 0 }), 'LEC 3:00'), `===== LEC 3:00 =====\n[2:45] ${SAID[4]}`);
    assert.match(block(await read({ ref: 'LEC', loc: '3:00 4:45', around: 2 }), 'LEC 3:00'), /^===== LEC 3:00 =====\n\[1:25\][\s\S]*\[4:05\][^\n]*$/);

    // A range runs from the line its start falls in to the line its end falls in, across units.
    assert.equal(block(await read({ ref: 'LEC', loc: '1:00-2:10, 4:45' }), 'LEC 1:00-2:10'), `===== LEC 1:00-2:10 =====\n[0:45] ${SAID[1]}\n[1:25] ${SAID[2]}\n[2:05] ${SAID[3]}`);
    assert.match(await read({ ref: 'LEC', loc: '4:00-9:00 0:05' }), /\[4:45\] Aged clay[^\n]*\n\(LEC ends at 4:55, before the 9:00 asked for: this is all of it\.\)/);
  } finally {
    fx.cleanup();
  }
});

test('citations can be pasted whole, across sources, and a place that names nothing is said where it stood', async () => {
  const fx = await library();
  try {
    const text = await read({ ref: '[LEC 1:25] [WKH s.3] [LEC 4:05 screen]' });
    assert.ok(text.indexOf('===== LEC 1:25') < text.indexOf('===== WKH s.3 =====') && text.indexOf('===== WKH s.3 =====') < text.indexOf('===== LEC 4:05'));
    assert.match(text, /===== WKH s\.3 =====\n[\s\S]*Starving the fire of air/, 'a section shows whole, as a read of one place does');
    assert.match(text, /===== LEC 4:05 =====\n\[3:25\][^\n]*\n\[4:05\] Store it wrapped/);

    const mixed = await read({ ref: 'WKH', loc: 's.2 2:17 LEC s.3 9:00 LEC 0:45 nonsense' });
    assert.match(mixed, /\(not read: WKH has no "2:17"/);
    assert.match(mixed, /\(not read: LEC has no "s\.3"/);
    assert.match(mixed, /\(not read: LEC has no "9:00"\. It runs from 0:05/);
    assert.match(mixed, /\(not read: "nonsense" is neither a place/);
    assert.match(mixed, /===== WKH s\.2 =====[\s\S]*forty minutes[\s\S]*===== LEC 0:45 =====/, 'the places that exist are still read');
  } finally {
    fx.cleanup();
  }
});

test('one place reads as before, a view takes one place, and a long reply stops and names what it left', async () => {
  const fx = await library();
  try {
    // One place keeps its old shape: the whole unit, under the unit's own heading.
    assert.match(await read({ ref: 'LEC', loc: '0:45' }), /^===== LEC 0:05-\d:\d\d =====\n\[0:05\]/);
    assert.match(await read({ ref: '[WKH s.3]' }), /^===== WKH s\.3 =====/);
    await assert.rejects(runTool('kf_read', { ref: 'LEC', loc: '0:45 1:25', view: 'image' }), /A view shows one place at a time; got 2/);
    // A ref with spaces that names no source is still looked up by name, as before.
    await assert.rejects(runTool('kf_read', { ref: 'hold at cone' }), /Nothing is named "hold at cone"/);

    const lib = loadLibrary(fx.root);
    const cut = readPlaces(parsePlaces(lib, 'WKH s.1 s.2 s.3 LEC 0:45'), { most: 400 });
    assert.match(cut, /^===== WKH s\.1 =====/);
    assert.match(cut, /\(stopped before WKH s\.\d to keep this reply readable\. Not shown, to ask for in another call: WKH s\.\d[^)]*LEC 0:45\)$/);
    assert.ok(cut.length < 2400, `a cut reply stays near its bound: ${cut.length}`);
    // A range too long for the room left stops inside itself and says where to carry on.
    const inside = readPlaces(parsePlaces(lib, 'LEC 0:00-4:50 WKH s.1'), { most: 150 });
    assert.match(inside, /\n\(stopped inside LEC 0:00-4:50 to keep this reply readable\. Continue in another call with: LEC \d:\d\d-4:50 WKH s\.1\)$/);
    assert.doesNotMatch(inside, /Aged clay/);
  } finally {
    fx.cleanup();
  }
});

test('find lists the lines holding every word, as citations, across a source, a family or the library, and says when it cut', async () => {
  const fx = await library();
  try {
    let lib = loadLibrary(fx.root);
    // Any order, and a word matches the start of a word: "wall aged" finds "Aged clay throws taller walls".
    const one = findInSources(lib, 'wall aged', ['LEC']);
    assert.match(one, /^Lines in LEC holding every one of "wall aged": 1 in 1 source\./);
    assert.match(one, /^\[LEC 4:45\] Aged clay throws taller walls than fresh clay\.$/m);
    assert.match(findInSources(lib, 'ash runs', []), /^\[ATK 0:01\] [^\n]*ash runs/m, 'no scope searches every source');
    assert.match(findInSources(lib, 'unicorn', ['LEC']), /^No line in LEC holds every one of "unicorn"/);
    assert.throws(() => findInSources(lib, 'forty', ['kiln-school']), /"kiln-school" is no source key, source id or family\. Families: ilo-carrow, mara-venn\./);

    // A family is every source that shares it: the talk and the lecture are both Ilo Carrow's.
    const both = findInSources(lib, 'forty', ['ilo-carrow']);
    assert.match(both, /^Lines in ilo-carrow \(2 sources\) holding every one of "forty": 2 in 2 sources\./);
    assert.match(both, /^\[ATK 0:01\] [^\n]*a forty minute hold/m);
    assert.match(both, /^\[LEC 3:25\] Wedge the clay forty times/m);
    assert.doesNotMatch(both, /\[WKH /, 'a source outside the family is left out');
    assert.ok(both.indexOf('[ATK 0:01]') < both.indexOf('[LEC 3:25]'), 'sources in key order');
    const cut = findInSources(lib, 'forty', ['ilo-carrow'], 1);
    assert.match(cut, /Showing the first 1 of 2 lines, to keep this reply readable\. Lines in each source: ATK 1, LEC 1\./);
    // A long line is cut around the words, so one paragraph of a book doesn't fill the reply.
    const filler = 'The kiln log records every stoke, the weather and the draw of the chimney. ';
    const paragraph = `${filler.repeat(6)}Trust the cones over the pyrometer when they disagree. ${filler.repeat(6)}`;
    await runTool('kf_source', { action: 'add', file: write(fx.dir, 'log.md', `# Kiln log\n\n## Reading the kiln\n\n${paragraph}\n`), title: 'Kiln log', authors: ['Mara Venn'], key: 'LOG' });
    const long = /^\[LOG s\.\d\] (…[^\n]*…)$/m.exec(findInSources(loadLibrary(fx.root), 'pyrometer', ['LOG']));
    assert.ok(long && long[1].includes('Trust the cones over the pyrometer') && long[1].length <= 302, `cut around the word: ${long?.[1]}`);
  } finally {
    fx.cleanup();
  }
});

test('the command line reads several places and finds words', async () => {
  const fx = await library();
  try {
    const cli = (...args: string[]) => spawnSync(process.execPath, [path.join(ENGINE, 'cli.ts'), ...args], { cwd: fx.root, encoding: 'utf8' });
    const several = cli('read', 'LEC', '0:45', '3:25', '--around', '0');
    assert.equal(several.status, 0, several.stderr);
    assert.equal(several.stdout.trim(), `===== LEC 0:45 =====\n[0:45] ${SAID[1]}\n\n===== LEC 3:25 =====\n[3:25] ${SAID[5]}`);
    assert.match(cli('read', '[LEC 2:05] [WKH s.4]').stdout, /===== LEC 2:05 =====[\s\S]*===== WKH s\.4 =====/);
    const found = cli('read', '--find', 'damper', 'WKH');
    assert.equal(found.status, 0, found.stderr);
    assert.match(found.stdout, /\[WKH s\.4\] Cool slowly/);
    assert.match(cli('read', '--find').stderr, /read --find needs the words/);
    assert.match(cli('read', 'LEC', '0:45', '--around', 'lots').stderr, /--around takes a number/);
  } finally {
    fx.cleanup();
  }
});
