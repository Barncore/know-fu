// Moving and renaming: every kind of move, every form a reference takes, the preview, and the refusals.
// The library is the invented one from helpers.ts with a second topic beside it, so links cross topics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkLibrary, commitLibrary } from '../plugin/engine/check.ts';
import { loadConfig } from '../plugin/engine/config.ts';
import { loadLibrary, resolveLink } from '../plugin/engine/library.ts';
import { moveThings } from '../plugin/engine/move.ts';
import { search } from '../plugin/engine/search.ts';
import { runTool } from '../plugin/engine/tools.ts';
import { sha } from '../plugin/engine/util.ts';
import { ENGINE, NOTES, PRINCIPLES, builtLibrary, write } from './helpers.ts';

const WOOD = `---
type: topic
title: Wood firing
summary: Firing stoneware in a wood kiln, from the climb to the cool.
updated: 2026-11-10
---
# Wood firing

## Frame

A firing is three decisions made in order: how much heat work the ware gets, what atmosphere it gets it in, and how it comes down. Each one trades evenness against character.

## Principles

- [Heat work matures ware](principles/heat-work-matures-ware.md)
- [Atmosphere decides colour](principles/atmosphere-decides-colour.md)

## Tensions

- Evenness against character: a hold evens the chamber and flattens ash runs. See [[hold-or-stop-at-cone-9]].
- Colour against climb: [[#atmosphere-decides-colour]] asks for a starved flame, and a starved flame is a cooler one.

## Vocabulary

- **Reduction:** starving the fire of air so the flame takes oxygen from the ware.
- **Cone:** a marker that bends when it has taken in enough heat work.

## Open questions

- Does a short hold of ten minutes keep the ash runs? Bears on [[#heat-work-matures-ware]].
`;

const GLAZES = `---
type: topic
title: Glazes
summary: What a glaze needs from the fire to come out the colour it was mixed for.
updated: 2026-11-10
---
# Glazes

## Frame

A glaze is a recipe that the fire finishes. The same bucket comes out two colours from two firings, so a glaze is chosen together with the fire it will get.

## Principles

## Tensions

- Colour against evenness: [[#copper-needs-reduction]] wants a starved flame, and [[ceramics/wood-firing#atmosphere-decides-colour]] says why. Read [[hold-at-cone-9|the forty minute hold]] beside both.
- Written as code, and so not a link: \`[[wood-firing#atmosphere-decides-colour]]\`.

## Decision map

- Start at [[ceramics/wood-firing]] for the firing, or [[wood-firing]] by its short name, then [[wood-firing#heat-work-matures-ware]].
`;

const COPPER = `---
type: principle
title: Copper needs reduction
summary: Copper glazes turn red only when the flame is starved of air, so a clean firing leaves them green.
support: bare assertion
updated: 2026-11-10
---
# Copper needs reduction

Copper glazes turn red only when the flame is starved of air.

- **Why:** a starved flame takes oxygen from the copper oxide in the glaze.
- **Breaks when:** the glaze has sealed over before reduction starts.
- **Merit:** the handbook asserts it in one sentence and tests nothing, though the chemistry is standard.

## Evidence

### WKH: states it

Copper glazes turn red only in a reducing atmosphere [WKH s.3].

## Connections

- depends on [[wood-firing#atmosphere-decides-colour]]: red copper is one case of atmosphere setting colour
- see also [[ceramics/wood-firing#heat-work-matures-ware]]: the glaze still has to mature
`;

const TILES = `---
type: note
kind: method
title: Copper red test tiles
summary: Put copper test tiles where reduction is heaviest and read them before trusting a load of copper reds.
principles:
  - copper-needs-reduction
  - "ceramics/wood-firing#atmosphere-decides-colour"
sources: [WKH]
basis: synthesis
updated: 2026-11-10
---
Copper reds fail quietly: a tile that saw too little reduction comes out green and nothing in the firing log says why. The handbook gives the window, body reduction from cone 010 for one hour [WKH s.3], and leaves the potter to find out whether a given shelf got it. Test tiles answer that. Put three tiles of the same copper glaze at the firebox, the middle and the chimney, and read them before glazing a whole load in copper. A red tile at all three places means the reduction reached the whole chamber. This is [[#copper-needs-reduction]] made into a habit, and it leans on [[body-reduction-window]] for the timing.
`;

const IDEA = `---
type: idea
title: A ten minute hold
summary: A short hold might even the chamber and keep the ash runs.
status: candidate
premises: [hold-at-cone-9, ceramics/wood-firing#heat-work-matures-ware, wood-firing#atmosphere-decides-colour]
topics: [ceramics/wood-firing, glazes]
updated: 2026-11-10
---
Hold for ten minutes and no more. It rests on [[hold-at-cone-9]] and on [[wood-firing#heat-work-matures-ware]].
`;

const DOMAIN = `---
type: domain
title: Ceramics
summary: Making and firing pottery.
updated: 2026-11-10
---
# Ceramics

Two topics so far: [[ceramics/wood-firing]] and [[ceramics/glazes]]. Across both, [[wood-firing#heat-work-matures-ware]] decides most things. A page nobody has written yet: [[a-page-to-come]].
`;

const INBOX = `---
type: inbox
title: Kiln log
date: 2026-11-10
topic: ceramics/wood-firing
---
A firing log to weave in. See [[hold-at-cone-9]].
`;

const WOOD_DIR = 'knowledge/ceramics/wood-firing';
const GLAZE_DIR = 'knowledge/ceramics/glazes';
const HANDBOOK_PAGE = 'sources/venn-the-wood-kiln-handbook/source.md';

/** Two topics that link to each other in every form, an idea, an inbox item, a pin and a clean git history. */
async function movable() {
  const fx = await builtLibrary();
  const project = path.join(fx.dir, 'kiln-shed');
  write(fx.root, 'knowledge/ceramics/DOMAIN.md', DOMAIN);
  write(fx.root, `${WOOD_DIR}/TOPIC.md`, WOOD);
  write(fx.root, `${WOOD_DIR}/principles/atmosphere-decides-colour.md`, PRINCIPLES['atmosphere-decides-colour'] + '\n## Connections\n\n- extends [[#heat-work-matures-ware]]: colour is decided while heat work is still being added\n');
  write(fx.root, `${WOOD_DIR}/notes/hold-at-cone-9.md`, NOTES['hold-at-cone-9'].replace('\n## Connections', 'The idea behind it is [[#heat-work-matures-ware]].\n\n## Connections'));
  write(fx.root, `${GLAZE_DIR}/TOPIC.md`, GLAZES);
  write(fx.root, `${GLAZE_DIR}/principles/copper-needs-reduction.md`, COPPER);
  write(fx.root, `${GLAZE_DIR}/notes/copper-red-test-tiles.md`, TILES);
  write(fx.root, 'ideas/ten-minute-hold.md', IDEA);
  write(fx.root, 'inbox/2026-11-10-kiln-log.md', INBOX);
  fs.appendFileSync(path.join(fx.root, HANDBOOK_PAGE), 'It gave [[ceramics/wood-firing#heat-work-matures-ware]] its mechanism and [[hold-at-cone-9]] its figure.\n');
  const config = JSON.parse(fs.readFileSync(fx.config, 'utf8'));
  config.pins = { [project]: ['ceramics/wood-firing', 'glazes'] };
  fs.writeFileSync(fx.config, JSON.stringify(config, null, 2) + '\n');
  const checked = await runTool('kf_check', { commit: 'the fixture' });
  assert.match(checked.text, /No errors\./);
  assert.match(checked.text, /committed [0-9a-f]+/);
  const read = (rel: string) => fs.readFileSync(path.join(fx.root, rel), 'utf8');
  const git = (...args: string[]) => spawnSync('git', args, { cwd: fx.root, encoding: 'utf8' }).stdout;
  const pins = (): string[] => JSON.parse(fs.readFileSync(fx.config, 'utf8')).pins[project];
  const move = (pairs: [string, string][], options = {}) => moveThings(loadConfig(), pairs.map(([from, to]) => ({ from, to })), options);
  return { ...fx, project, read, git, pins, move };
}

/** Every file of the library and the config, hashed, to show that a refusal or a preview wrote nothing. */
function everything(fx: { root: string; config: string }): string {
  const out: string[] = [`config ${sha(fs.readFileSync(fx.config))}`];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name === '.git' || entry.name === '.knowfu') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(`dir ${path.relative(fx.root, full)}`);
        walk(full);
      } else out.push(`${path.relative(fx.root, full)} ${sha(fs.readFileSync(full))}`);
    }
  };
  walk(fx.root);
  return out.join('\n');
}

const refused = (run: () => unknown, pattern: RegExp) =>
  assert.throws(run, (error: any) => {
    assert.match(`${error.code}: ${error.message}`, pattern);
    return true;
  });

test('a principle moves to another topic, and links in all three forms, "principles", premises and its own links follow', async () => {
  const fx = await movable();
  try {
    const head = fx.git('rev-parse', 'HEAD').trim();
    const done = fx.move([['ceramics/wood-firing#atmosphere-decides-colour', 'ceramics/glazes']]);
    assert.equal(done.applied, true);
    assert.ok(!fs.existsSync(path.join(fx.root, WOOD_DIR, 'principles/atmosphere-decides-colour.md')));
    const moved = fx.read(`${GLAZE_DIR}/principles/atmosphere-decides-colour.md`);
    // Its own "[[#id]]" link was read from the topic it left, so it now names that topic.
    assert.match(moved, /- extends \[\[wood-firing#heat-work-matures-ware\]\]: colour is decided/);

    // A note that stayed behind: the bare id in its frontmatter and its short link both cross topics now.
    const window = fx.read(`${WOOD_DIR}/notes/body-reduction-window.md`);
    assert.match(window, /^principles: \[ceramics\/glazes#atmosphere-decides-colour\]$/m);
    assert.match(window, /- depends on \[\[glazes#atmosphere-decides-colour\]\]/);
    // A note in the topic it arrived in: the full entry becomes a bare id, in its quotes, and the entry beside it is untouched.
    assert.match(fx.read(`${GLAZE_DIR}/notes/copper-red-test-tiles.md`), /^principles:\n  - copper-needs-reduction\n  - "atmosphere-decides-colour"\nsources: \[WKH\]$/m);
    // The three link forms, each kept in the form it was written in. A link written as code is not a link and stays.
    const glazes = fx.read(`${GLAZE_DIR}/TOPIC.md`);
    assert.match(glazes, /\[\[#copper-needs-reduction\]\] wants a starved flame, and \[\[ceramics\/glazes#atmosphere-decides-colour\]\] says why\. Read \[\[hold-at-cone-9\|the forty minute hold\]\]/);
    assert.match(glazes, /not a link: `\[\[wood-firing#atmosphere-decides-colour\]\]`\./);
    assert.match(glazes, /then \[\[wood-firing#heat-work-matures-ware\]\]\./);
    assert.match(fx.read(`${WOOD_DIR}/TOPIC.md`), /Colour against climb: \[\[glazes#atmosphere-decides-colour\]\] asks/);
    assert.match(fx.read(`${GLAZE_DIR}/principles/copper-needs-reduction.md`), /- depends on \[\[glazes#atmosphere-decides-colour\]\]: red copper/);
    assert.match(fx.read('ideas/ten-minute-hold.md'), /^premises: \[hold-at-cone-9, ceramics\/wood-firing#heat-work-matures-ware, glazes#atmosphere-decides-colour\]$/m);

    // The generated lists came out right by the checker's own means: nothing is left for it to rebuild, and it finds no error.
    assert.match(glazes, /- \[Copper needs reduction\]\(principles\/copper-needs-reduction\.md\).*\n- \[Atmosphere decides colour\]\(principles\/atmosphere-decides-colour\.md\).*2 notes\)/);
    assert.doesNotMatch(fx.read(`${WOOD_DIR}/TOPIC.md`), /principles\/atmosphere-decides-colour\.md/);
    assert.match(moved, /## Notes\n\n<!--[^\n]*-->\n\n- \[\[body-reduction-window\]\]/);
    assert.deepEqual(checkLibrary(fx.root, { fix: true }).fixed, []);
    assert.deepEqual(checkLibrary(fx.root).errors, []);

    // One commit of the move alone, and git follows the file to its history.
    assert.match(done.commit, /^committed [0-9a-f]+$/);
    assert.equal(fx.git('status', '--porcelain'), '');
    assert.equal(fx.git('rev-parse', 'HEAD~1').trim(), head);
    assert.equal(fx.git('log', '--follow', '--format=%s', '--', `${GLAZE_DIR}/principles/atmosphere-decides-colour.md`).trim().split('\n').length, 2);
    assert.match(fx.git('show', '--name-status', '-M', '--format=', 'HEAD'), /^R\d+\tknowledge\/ceramics\/wood-firing\/principles\/atmosphere-decides-colour\.md\tknowledge\/ceramics\/glazes\/principles\/atmosphere-decides-colour\.md$/m);
    assert.match(fx.read('log.md'), /move: ceramics\/wood-firing#atmosphere-decides-colour -> ceramics\/glazes\n$/);

    // Search, recall and read answer from the new address, and nothing answers at the old one.
    const hits = search(loadLibrary(fx.root), 'atmosphere decides colour', { tiers: ['principle'] }).map(h => h.ref);
    assert.ok(hits.includes('ceramics/glazes#atmosphere-decides-colour'));
    assert.ok(!hits.includes('ceramics/wood-firing#atmosphere-decides-colour'));
    assert.match((await runTool('kf_recall', { query: 'what decides the colour of a glaze' })).text, /ceramics\/glazes#atmosphere-decides-colour/);
    assert.match((await runTool('kf_read', { ref: 'ceramics/glazes#atmosphere-decides-colour' })).text, /# Atmosphere decides colour/);
    await assert.rejects(async () => runTool('kf_read', { ref: 'ceramics/wood-firing#atmosphere-decides-colour' }), /Nothing is named/);

    // What it leaves to a reader, by file: the page the principle left, the page it joined, and the term it uses.
    const left = done.todo.join('\n');
    assert.match(left, /knowledge\/ceramics\/wood-firing\/TOPIC\.md: 1 principle and 0 notes left for ceramics\/glazes\./);
    assert.match(left, /"## Tensions", line \d+ \(ceramics\/glazes#atmosphere-decides-colour\)/);
    assert.match(left, /"## Vocabulary": what moved uses "Reduction"/);
    assert.match(left, /1 note stayed here and now rests only on principles that left: body-reduction-window/);
    assert.match(left, /knowledge\/ceramics\/glazes\/TOPIC\.md: 1 principle and 0 notes arrived\./);
    assert.match(left, /"## Tensions", line \d+ \(ceramics\/glazes#atmosphere-decides-colour\): written when it was in another topic\./);    assert.ok(done.text.trimEnd().endsWith('When those are done, run kf_check and commit.'));
    assert.equal(done.references.unresolved, 1);
  } finally {
    fx.cleanup();
  }
});

test('a note is re-homed into a new topic and still reaches the principles of the topic it left', async () => {
  const fx = await movable();
  try {
    refused(() => fx.move([['hold-at-cone-9', 'ceramics/kiln-habits']]), /INVALID: Nothing was moved or written\.\n- .*there is no topic ceramics\/kiln-habits\. Add --create/);
    const done = fx.move([['hold-at-cone-9', 'ceramics/kiln-habits']], { create: true });
    const note = fx.read('knowledge/ceramics/kiln-habits/notes/hold-at-cone-9.md');
    assert.match(note, /^principles: \[ceramics\/wood-firing#heat-work-matures-ware\]$/m);
    assert.match(note, /The idea behind it is \[\[wood-firing#heat-work-matures-ware\]\]\./);
    assert.match(note, /- depends on \[\[wood-firing#heat-work-matures-ware\]\]: the hold adds/);
    // Nothing that named the note changed: a note's name is the same wherever it lives.
    assert.match(fx.read(`${GLAZE_DIR}/TOPIC.md`), /\[\[hold-at-cone-9\|the forty minute hold\]\]/);
    assert.match(fx.read(`${WOOD_DIR}/principles/heat-work-matures-ware.md`), /- \[\[hold-at-cone-9\]\] \(method\)/);
    const lib = loadLibrary(fx.root);
    assert.equal(lib.notes.find(n => n.slug === 'hold-at-cone-9')!.topic, 'ceramics/kiln-habits');
    // The new topic is a page to fill in, and the checker says so in its own words.
    const page = fx.read('knowledge/ceramics/kiln-habits/TOPIC.md');
    assert.match(page, /summary: "TODO: one line on what this topic covers\."/);
    assert.match(page, /\*\*Notes under no principle yet:\*\*\n\n- \[\[hold-at-cone-9\]\]/);
    assert.ok(fs.existsSync(path.join(fx.root, 'knowledge/ceramics/kiln-habits/principles')));
    const errors = checkLibrary(fx.root).errors.map(e => `${e.file}: ${e.message}`);
    assert.equal(errors.length, 3);
    assert.ok(errors.every(e => e.startsWith('knowledge/ceramics/kiln-habits/TOPIC.md: ')));
    assert.match(errors.join('\n'), /placeholder[\s\S]*"## Frame" section is empty[\s\S]*no principles yet/);
    assert.match(done.text, /New \(3\):\n- error knowledge\/ceramics\/kiln-habits\/TOPIC\.md \[frontmatter\]/);
    assert.match(done.todo.join('\n'), /knowledge\/ceramics\/kiln-habits\/TOPIC\.md is new\. Write its summary/);
    assert.match(done.todo.join('\n'), /kiln-habits\/notes\/hold-at-cone-9\.md still rests on ceramics\/wood-firing#heat-work-matures-ware, and no principle of ceramics\/kiln-habits is named in it/);
    assert.equal(fx.git('status', '--porcelain'), '');
  } finally {
    fx.cleanup();
  }
});

test('a topic, a principle and a note are renamed, and pins, idea fields and the page order keep up', async () => {
  const fx = await movable();
  try {
    // A principle renamed in place keeps the place the owner gave it on the topic page: first, where a new file would go last.
    fx.move([['ceramics/wood-firing#heat-work-matures-ware', '#heat-work-not-peak']]);
    const page = fx.read(`${WOOD_DIR}/TOPIC.md`);
    assert.ok(page.indexOf('(principles/heat-work-not-peak.md)') > 0 && page.indexOf('(principles/heat-work-not-peak.md)') < page.indexOf('(principles/atmosphere-decides-colour.md)'));
    assert.match(page, /Bears on \[\[#heat-work-not-peak\]\]\./);
    assert.match(fx.read(`${WOOD_DIR}/notes/hold-at-cone-9.md`), /^principles: \[heat-work-not-peak\]$/m);
    assert.match(fx.read(`${GLAZE_DIR}/principles/copper-needs-reduction.md`), /see also \[\[ceramics\/wood-firing#heat-work-not-peak\]\]/);
    assert.match(fx.read(HANDBOOK_PAGE), /It gave \[\[ceramics\/wood-firing#heat-work-not-peak\]\] its mechanism/);
    assert.match(fx.read('knowledge/ceramics/DOMAIN.md'), /\[\[wood-firing#heat-work-not-peak\]\] decides most things\. A page nobody has written yet: \[\[a-page-to-come\]\]\./);

    // A note renamed: links keep the words they show, and the generated list under its principle is rebuilt.
    fx.move([['hold-at-cone-9', 'the-forty-minute-hold']]);
    assert.match(fx.read(`${GLAZE_DIR}/TOPIC.md`), /Read \[\[the-forty-minute-hold\|the forty minute hold\]\] beside both\./);
    assert.match(fx.read(`${WOOD_DIR}/notes/hold-or-stop-at-cone-9.md`), /- qualifies \[\[the-forty-minute-hold\]\]: the hold costs/);
    assert.match(fx.read(`${WOOD_DIR}/principles/heat-work-not-peak.md`), /- \[\[the-forty-minute-hold\]\] \(method\)/);
    assert.match(fx.read('inbox/2026-11-10-kiln-log.md'), /See \[\[the-forty-minute-hold\]\]\./);
    assert.match(fx.read('ideas/ten-minute-hold.md'), /^premises: \[the-forty-minute-hold, ceramics\/wood-firing#heat-work-not-peak, wood-firing#atmosphere-decides-colour\]$/m);

    // A topic renamed: its folder moves whole, and everything that named it by path or by short name follows.
    const done = fx.move([['ceramics/wood-firing', 'ceramics/anagama']]);
    assert.ok(!fs.existsSync(path.join(fx.root, WOOD_DIR)));
    assert.deepEqual(fx.pins(), ['ceramics/anagama', 'glazes']);
    assert.match(done.text, /Pins:\n- .*kiln-shed: ceramics\/wood-firing, glazes -> ceramics\/anagama, glazes/);
    const idea = fx.read('ideas/ten-minute-hold.md');
    assert.match(idea, /^premises: \[the-forty-minute-hold, ceramics\/anagama#heat-work-not-peak, anagama#atmosphere-decides-colour\]$/m);
    assert.match(idea, /^topics: \[ceramics\/anagama, glazes\]$/m);
    assert.match(idea, /and on \[\[anagama#heat-work-not-peak\]\]\./);
    assert.match(fx.read('inbox/2026-11-10-kiln-log.md'), /^topic: ceramics\/anagama$/m);
    assert.match(fx.read(`${GLAZE_DIR}/TOPIC.md`), /Start at \[\[ceramics\/anagama\]\] for the firing, or \[\[anagama\]\] by its short name, then \[\[anagama#heat-work-not-peak\]\]\./);
    assert.match(fx.read(`${GLAZE_DIR}/notes/copper-red-test-tiles.md`), /  - "ceramics\/anagama#atmosphere-decides-colour"/);
    // Inside the topic nothing needed rewriting: a link to "#id" and a bare id still mean the same principle.
    assert.match(fx.read('knowledge/ceramics/anagama/TOPIC.md'), /Bears on \[\[#heat-work-not-peak\]\]\./);
    assert.match(fx.read('knowledge/ceramics/anagama/notes/the-forty-minute-hold.md'), /^principles: \[heat-work-not-peak\]$/m);
    assert.match(done.todo.join('\n'), /anagama\/TOPIC\.md: the folder is ceramics\/anagama now.*Check its title \("Wood firing"\)/);
    assert.match(done.todo.join('\n'), /knowledge\/ceramics\/DOMAIN\.md: .*ceramics\/wood-firing is now ceramics\/anagama/);

    assert.deepEqual(checkLibrary(fx.root, { fix: true }).fixed, []);
    assert.deepEqual(checkLibrary(fx.root).errors, []);
    assert.equal(fx.git('status', '--porcelain'), '');
    assert.equal(fx.git('log', '--follow', '--format=%s', '--', 'knowledge/ceramics/anagama/notes/the-forty-minute-hold.md').trim().split('\n').length, 4);
    // The pinned project's session block still loads the topic.
    const block = spawnSync(process.execPath, [path.join(ENGINE, '..', 'scripts', 'session.mjs')], { encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: fx.project, KB_PROJECT: fx.project } });
    assert.match(block.stdout, /ceramics\/anagama/);
  } finally {
    fx.cleanup();
  }
});

test('several moves land as one change, and a topic folds into another with --fold', async () => {
  const fx = await movable();
  try {
    // A batch: two things, one commit.
    const head = fx.git('rev-parse', 'HEAD').trim();
    fx.move(
      [
        ['ceramics/glazes#copper-needs-reduction', 'ceramics/wood-firing#copper-reds-need-reduction'],
        ['body-reduction-window', 'ceramics/glazes/the-reduction-window'],
      ],
      { message: 'restructure: copper joins the firing' },
    );
    assert.equal(fx.git('rev-parse', 'HEAD~1').trim(), head);
    assert.equal(fx.git('log', '-1', '--format=%s').trim(), 'restructure: copper joins the firing');
    assert.match(fx.read(`${GLAZE_DIR}/notes/copper-red-test-tiles.md`), /^principles:\n  - ceramics\/wood-firing#copper-reds-need-reduction\n  - "ceramics\/wood-firing#atmosphere-decides-colour"$/m);
    assert.match(fx.read(`${GLAZE_DIR}/notes/copper-red-test-tiles.md`), /This is \[\[wood-firing#copper-reds-need-reduction\]\] made into a habit, and it leans on \[\[the-reduction-window\]\] for the timing\./);
    assert.match(fx.read(`${GLAZE_DIR}/notes/the-reduction-window.md`), /^principles: \[ceramics\/wood-firing#atmosphere-decides-colour\]$/m);
    assert.deepEqual(checkLibrary(fx.root).errors.map(e => e.message), ["no principles yet: each one is a file in this topic's principles/ folder"]);

    // Without the flag a topic can't land on one that exists.
    refused(() => fx.move([['ceramics/glazes', 'ceramics/wood-firing']]), /ceramics\/wood-firing already exists\. To move every principle and note of ceramics\/glazes into it, add --fold\./);
    const done = fx.move([['ceramics/glazes', 'ceramics/wood-firing']], { fold: true });
    const lib = loadLibrary(fx.root);
    assert.deepEqual(lib.notes.map(n => n.topic), Array(lib.notes.length).fill('ceramics/wood-firing'));
    // The emptied page stays, with its own words, for a reader to fold in; what named the topic now names the other.
    const emptied = fx.read(`${GLAZE_DIR}/TOPIC.md`);
    assert.match(emptied, /A glaze is a recipe that the fire finishes\./);
    assert.match(emptied, /## Principles\n\n<!--[^\n]*-->\n\nNone yet\.\n/);
    assert.match(emptied, /Colour against evenness: \[\[wood-firing#copper-reds-need-reduction\]\] wants a starved flame/);
    assert.match(fx.read('knowledge/ceramics/DOMAIN.md'), /Two topics so far: \[\[ceramics\/wood-firing\]\] and \[\[ceramics\/wood-firing\]\]\./);
    assert.match(fx.read('ideas/ten-minute-hold.md'), /^topics: \[ceramics\/wood-firing, wood-firing\]$/m);
    assert.deepEqual(fx.pins(), ['ceramics/wood-firing']);
    assert.match(done.todo.join('\n'), /knowledge\/ceramics\/glazes\/TOPIC\.md is emptied: its 0 principles and 2 notes are in ceramics\/wood-firing.*Fold what its hand-written sections say into knowledge\/ceramics\/wood-firing\/TOPIC\.md by hand: Frame \(\d+ words\), Tensions \(\d+ words\), Decision map \(\d+ words\)\. Then delete the folder knowledge\/ceramics\/glazes\./);
    const report = checkLibrary(fx.root);
    assert.deepEqual(report.errors, []);
    assert.ok(report.warnings.some(w => w.file === `${GLAZE_DIR}/TOPIC.md` && /no principles yet/.test(w.message)));
    assert.equal(fx.git('status', '--porcelain'), '');
  } finally {
    fx.cleanup();
  }
});

test('a topic moves to a new domain, and a file with other line endings keeps them', async () => {
  const fx = await movable();
  try {
    // A note saved with Windows line endings. Only the link that must change may change in it.
    const crlf = `${WOOD_DIR}/notes/hold-or-stop-at-cone-9.md`;
    fs.writeFileSync(path.join(fx.root, crlf), fx.read(crlf).replace(/\n/g, '\r\n'));
    await runTool('kf_check', { commit: 'a note saved on another machine' });
    assert.equal(fx.git('status', '--porcelain'), '');
    const was = fx.read(crlf);
    fx.move([['hold-at-cone-9', 'the-forty-minute-hold']]);
    assert.equal(fx.read(crlf), was.replace('[[hold-at-cone-9]]', '[[the-forty-minute-hold]]'));
    assert.ok(fx.read(crlf).includes('\r\n- qualifies [[the-forty-minute-hold]]: the hold costs'));

    refused(() => fx.move([['ceramics/glazes', 'chemistry/glazes']]), /there is no domain "chemistry"\. Add --create to make it/);
    const done = fx.move([['ceramics/glazes', 'chemistry/glazes']], { create: true });
    assert.match(done.text, /- new domain chemistry/);
    assert.match(fx.read('knowledge/chemistry/DOMAIN.md'), /^type: domain$/m);
    // The short name still reaches the topic, so those links are left exactly as written. The full path is rewritten.
    assert.match(fx.read(`${WOOD_DIR}/notes/body-reduction-window.md`), /- depends on \[\[wood-firing#atmosphere-decides-colour\]\]/);
    assert.match(fx.read('knowledge/ceramics/DOMAIN.md'), /Two topics so far: \[\[ceramics\/wood-firing\]\] and \[\[chemistry\/glazes\]\]\./);
    assert.deepEqual(fx.pins(), ['ceramics/wood-firing', 'glazes']);
    assert.match(fx.read('ideas/ten-minute-hold.md'), /^topics: \[ceramics\/wood-firing, glazes\]$/m);
    assert.match(fx.read('knowledge/chemistry/glazes/notes/copper-red-test-tiles.md'), /^principles:\n  - copper-needs-reduction\n  - "ceramics\/wood-firing#atmosphere-decides-colour"$/m);
    assert.match(done.todo.join('\n'), /knowledge\/chemistry\/DOMAIN\.md is new\. Write its summary/);
    // The new domain page is the one thing the checker now asks for.
    assert.deepEqual(checkLibrary(fx.root).errors.map(e => `${e.file}: ${e.message}`), ['knowledge/chemistry/DOMAIN.md: the summary is still the placeholder; write one line on what this covers']);
    assert.equal(fx.git('status', '--porcelain'), '');
  } finally {
    fx.cleanup();
  }
});

test('a preview shows every file and line that would change, and writes nothing', async () => {
  const fx = await movable();
  try {
    const was = everything(fx);
    const head = fx.git('rev-parse', 'HEAD').trim();
    const shown = fx.move([['ceramics/wood-firing#atmosphere-decides-colour', 'ceramics/glazes#flame-decides-colour']], { dryRun: true });
    assert.equal(shown.applied, false);
    assert.equal(everything(fx), was);
    assert.equal(fx.git('rev-parse', 'HEAD').trim(), head);
    assert.equal(fx.git('status', '--porcelain'), '');
    assert.match(shown.text, /^Preview\. Nothing was written\./);
    assert.match(shown.text, /- principle ceramics\/wood-firing#atmosphere-decides-colour -> ceramics\/glazes#flame-decides-colour/);
    assert.match(shown.text, /knowledge\/ceramics\/glazes\/principles\/flame-decides-colour\.md {2}\(was knowledge\/ceramics\/wood-firing\/principles\/atmosphere-decides-colour\.md\)\n {2}\d+: \[\[#heat-work-matures-ware\]\] -> \[\[wood-firing#heat-work-matures-ware\]\]/);
    assert.match(shown.text, /knowledge\/ceramics\/wood-firing\/notes\/body-reduction-window\.md\n {2}6: principles: \[atmosphere-decides-colour\] {2}-> {2}principles: \[ceramics\/glazes#flame-decides-colour\]\n {2}\d+: \[\[wood-firing#atmosphere-decides-colour\]\] -> \[\[glazes#flame-decides-colour\]\]/);
    // The generated list on each topic page is part of the change, so its lines are shown too.
    assert.match(shown.text, /knowledge\/ceramics\/wood-firing\/TOPIC\.md\n(?: {2}.*\n)* {2}\d+ - - \[Atmosphere decides colour\]\(principles\/atmosphere-decides-colour\.md\)/);
    assert.match(shown.text, /\d+ \+ - \[Atmosphere decides colour\]\(principles\/flame-decides-colour\.md\)/);
    assert.match(shown.text, /References: all \d+ in the library were resolved before and after, and each reaches what it reached\. \d+ point at something that moved and reach it at its new address\. \d+ were rewritten, in \d+ files/);
    assert.ok(shown.files.some(f => f.rel === 'INDEX.md'));
    assert.match(shown.text, /Left for you\./);
    // Principles that arrive join the end of the list in the order they were named, where file names would put them the other way round.
    const both = fx.move(
      [
        ['ceramics/wood-firing#heat-work-matures-ware', 'ceramics/glazes'],
        ['ceramics/wood-firing#atmosphere-decides-colour', 'ceramics/glazes'],
      ],
      { dryRun: true },
    );
    assert.match(both.text, /knowledge\/ceramics\/glazes\/TOPIC\.md\n(?: {2}.*\n)* {2}\d+ \+ - \[Heat work matures ware\]\(principles\/heat-work-matures-ware\.md\)[^\n]*\n {2}\d+ \+ - \[Atmosphere decides colour\]\(principles\/atmosphere-decides-colour\.md\)/);
    assert.match(both.todo.join('\n'), /"## Principles": heat-work-matures-ware, atmosphere-decides-colour were, in this order, added at the end of the list\./);
    assert.equal(everything(fx), was);
  } finally {
    fx.cleanup();
  }
});

test('a move is refused before anything is written when its subject is missing or its destination is taken', async () => {
  const fx = await movable();
  try {
    const was = everything(fx);
    refused(() => fx.move([['ceramics/wood-firing#no-such-principle', 'ceramics/glazes']]), /ceramics\/wood-firing has no principle "no-such-principle"\. It has: heat-work-matures-ware, atmosphere-decides-colour\./);
    refused(() => fx.move([['no-such-note', 'ceramics/glazes']]), /there is no note "no-such-note"\./);
    refused(() => fx.move([['wood-firing', 'ceramics/glazes']]), /there is no note "wood-firing"\. A topic is named by its path, ceramics\/wood-firing/);
    refused(() => fx.move([['ceramics/raku', 'ceramics/pit-firing']]), /there is no topic "ceramics\/raku"\. Topics: ceramics\/glazes, ceramics\/wood-firing\./);
    // Taken: a principle id in the destination topic, and a note's name by a note or by a source.
    write(fx.root, `${GLAZE_DIR}/principles/heat-work-matures-ware.md`, COPPER);
    refused(() => fx.move([['ceramics/wood-firing#heat-work-matures-ware', 'ceramics/glazes']]), /ceramics\/glazes already has a principle "heat-work-matures-ware"\./);
    fs.rmSync(path.join(fx.root, GLAZE_DIR, 'principles/heat-work-matures-ware.md'));
    refused(() => fx.move([['hold-at-cone-9', 'body-reduction-window']]), /the name "body-reduction-window" is taken by knowledge\/ceramics\/wood-firing\/notes\/body-reduction-window\.md\./);
    refused(() => fx.move([['hold-at-cone-9', 'venn-the-wood-kiln-handbook']]), /the name "venn-the-wood-kiln-handbook" is taken by sources\/venn-the-wood-kiln-handbook\/source\.md\./);
    // Every fault in a batch is named, and the good move beside them doesn't land.
    refused(
      () =>
        fx.move([
          ['hold-at-cone-9', 'the-forty-minute-hold'],
          ['no-such-note', 'ceramics/glazes'],
          ['ceramics/wood-firing#atmosphere-decides-colour', 'Not A Topic'],
        ]),
      /- no-such-note -> ceramics\/glazes: there is no note[\s\S]*- ceramics\/wood-firing#atmosphere-decides-colour -> Not A Topic: "Not A Topic" isn't a topic\./,
    );
    refused(() => fx.move([['ceramics/wood-firing', 'ceramics/anagama'], ['hold-at-cone-9', 'ceramics/glazes']]), /Run them as two calls/);
    assert.equal(everything(fx), was);
    assert.equal(fx.git('status', '--porcelain'), '');
  } finally {
    fx.cleanup();
  }
});

test('all or nothing: a move that would change what a reference reaches is refused, and a failed commit is undone', async () => {
  const fx = await movable();
  try {
    const was = everything(fx);
    const head = fx.git('rev-parse', 'HEAD').trim();
    // The domain page links to a page that doesn't exist. Giving a note that name would make the link reach something.
    refused(() => fx.move([['hold-at-cone-9', 'a-page-to-come']]), /MOVE_REFUSED: Nothing was moved or written\. After this move 1 reference would no longer reach what it reaches now:\n- knowledge\/ceramics\/DOMAIN\.md:\d+: \[\[a-page-to-come\]\] reached nothing and would reach a-page-to-come\./);
    assert.equal(everything(fx), was);

    // The files are written and proved, then git refuses the commit: every file, the log and the pins go back.
    const hook = path.join(fx.root, '.git', 'hooks', 'pre-commit');
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    fs.writeFileSync(hook, '#!/bin/sh\necho "no commits today" >&2\nexit 1\n');
    fs.chmodSync(hook, 0o755);
    refused(() => fx.move([['ceramics/wood-firing', 'ceramics/anagama'], ['copper-red-test-tiles', 'copper-tiles']]), /MOVE_REFUSED: Nothing was moved: the change was undone and the library is as it was\. git would not commit it \(not committed: no commits today\)/);
    fs.rmSync(hook);
    assert.equal(everything(fx), was);
    assert.equal(fx.git('rev-parse', 'HEAD').trim(), head);
    assert.equal(fx.git('status', '--porcelain'), '');
    assert.deepEqual(fx.pins(), ['ceramics/wood-firing', 'glazes']);
    // And the same move lands once git takes it.
    assert.equal(fx.move([['ceramics/wood-firing', 'ceramics/anagama'], ['copper-red-test-tiles', 'copper-tiles']]).applied, true);
    assert.deepEqual(checkLibrary(fx.root).errors, []);
  } finally {
    fx.cleanup();
  }
});

test('work in progress elsewhere stays out of a move, and a move waits for work in the files it must change', async () => {
  const fx = await movable();
  try {
    // Another session is mid-ingest: an edited note the move must rewrite, a new note that names the principle, and a draft the move never touches.
    const edited = `${WOOD_DIR}/notes/body-reduction-window.md`;
    const fresh = `${WOOD_DIR}/notes/a-note-in-progress.md`;
    const draft = 'sources/carrow-against-the-long-hold/source.md';
    fs.appendFileSync(path.join(fx.root, edited), '\nA sentence still being written.\n');
    write(fx.root, fresh, NOTES['body-reduction-window'].replace('Body reduction only works before the body seals', 'A second look at the reduction window'));
    fs.appendFileSync(path.join(fx.root, draft), '\nA line of the map still being written.\n');
    fs.appendFileSync(path.join(fx.root, 'INDEX.md'), '\nleft over from a check that was not committed\n');
    const was = everything(fx);
    refused(
      () => fx.move([['ceramics/wood-firing#atmosphere-decides-colour', 'ceramics/glazes']]),
      /UNCOMMITTED: Nothing was moved or written\. 2 files this move would change have uncommitted edits.*:\n- knowledge\/ceramics\/wood-firing\/notes\/a-note-in-progress\.md\n- knowledge\/ceramics\/wood-firing\/notes\/body-reduction-window\.md\nIf they are yours/,
    );
    // A preview still shows the change, and says the move itself would wait.
    assert.match(fx.move([['ceramics/wood-firing#atmosphere-decides-colour', 'ceramics/glazes']], { dryRun: true }).text, /As the library stands the move itself would be refused: 2 files this move would change have uncommitted edits/);
    assert.equal(everything(fx), was);

    // A move that doesn't touch those files goes through, commits only its own, and leaves the rest as uncommitted as it found them.
    const done = fx.move([['copper-red-test-tiles', 'copper-tiles']]);
    assert.match(done.text, /INDEX\.md had uncommitted changes, so it was rebuilt and left out of the commit\./);
    assert.deepEqual(fx.git('status', '--porcelain').trim().split('\n').map(l => l.trim()).sort(), [` M INDEX.md`, ` M ${edited}`, ` M ${draft}`, `?? ${fresh}`].map(l => l.trim()).sort());
    // The commit holds the renamed note, the two principle files whose generated list of notes names it, and the log line.
    assert.deepEqual(
      fx.git('show', '--name-only', '--no-renames', '--format=', 'HEAD').trim().split('\n').sort(),
      [`${GLAZE_DIR}/notes/copper-red-test-tiles.md`, `${GLAZE_DIR}/notes/copper-tiles.md`, `${GLAZE_DIR}/principles/copper-needs-reduction.md`, `${WOOD_DIR}/principles/atmosphere-decides-colour.md`, 'log.md'].sort(),
    );
    assert.match(fx.read(edited), /A sentence still being written\.\n$/);
  } finally {
    fx.cleanup();
  }
});

test('a commit that names hundreds of files goes through, and still takes only those files', async () => {
  const fx = await movable();
  try {
    // A move that rewrites links across a library can name more paths than a Windows command line holds, about 32,000
    // characters. These 500 come to 38,000: passed as arguments, git never started there (ENAMETOOLONG).
    const paths: string[] = [];
    for (let i = 0; i < 500; i++) {
      paths.push(`inbox/2026-11-11-an-item-saved-from-another-project-with-a-long-name-${String(i).padStart(3, '0')}.md`);
      write(fx.root, paths[i], INBOX);
    }
    write(fx.root, 'inbox/2026-11-12-left-out.md', INBOX);
    assert.ok(paths.join(' ').length > 33000);
    assert.match(commitLibrary(fx.root, 'inbox: many items', paths), /^committed [0-9a-f]+$/);
    assert.equal(fx.git('status', '--porcelain', '-uall').trim(), '?? inbox/2026-11-12-left-out.md');
    assert.equal(fx.git('show', '--name-only', '--format=', 'HEAD').trim().split('\n').length, 501);
  } finally {
    fx.cleanup();
  }
});

test('the command line runs a move from the home session only, behind the write lock', async () => {
  const fx = await movable();
  try {
    const cli = (args: string[], env: Record<string, string> = {}) => spawnSync(process.execPath, [path.join(ENGINE, 'cli.ts'), 'move', ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
    assert.match(cli([]).stdout, /^move <from> <to> \[<from> <to> …\]/);
    // A flag takes no value here, so it can stand anywhere among the pairs.
    const shown = cli(['--dry-run', 'hold-at-cone-9', 'the-forty-minute-hold']);
    assert.match(shown.stdout, /^Preview\. Nothing was written\.\n\n- note hold-at-cone-9 in ceramics\/wood-firing -> the-forty-minute-hold in ceramics\/wood-firing/);
    const away = cli(['hold-at-cone-9', 'the-forty-minute-hold'], { KB_PROJECT: fx.dir });
    assert.equal(away.status, 1);
    assert.match(away.stderr, /NOT_HOME: Moving or renaming only runs from a session opened in the library folder/);
    const lock = path.join(fx.root, '.knowfu', 'write.lock');
    fs.mkdirSync(path.dirname(lock), { recursive: true });
    fs.writeFileSync(lock, 'checking, started just now from another session');
    assert.match(cli(['hold-at-cone-9', 'the-forty-minute-hold']).stderr, /BUSY: Another session is changing the library/);
    fs.rmSync(lock);
    // The pairs can come from a file, a line each.
    const plan = write(fx.dir, 'plan.txt', '# two renames\nhold-at-cone-9 the-forty-minute-hold\n\nceramics/glazes#copper-needs-reduction #copper-reds-need-reduction\n');
    const done = cli(['--plan', plan, '--commit', 'rename: two names said plainly']);
    assert.match(done.stdout, /^Moved\. Library committed [0-9a-f]+;/);
    assert.equal(fx.git('log', '-1', '--format=%s').trim(), 'rename: two names said plainly');
    assert.ok(resolveLink(loadLibrary(fx.root), 'glazes', 'copper-reds-need-reduction'));
    assert.ok(!fs.existsSync(lock));
    // The message can come from a file: its first line for the log, the rest for the commit.
    const message = write(fx.dir, 'message.txt', 'rename: the hold named by its figure\n\nThe old name said where, the new one says how long.\n');
    assert.match(cli(['the-forty-minute-hold', 'forty-minutes-at-cone-9', '--commit-file', message]).stdout, /^Moved\. Library committed [0-9a-f]+;/);
    assert.equal(fx.git('log', '-1', '--format=%s%n%b').trim(), 'rename: the hold named by its figure\nThe old name said where, the new one says how long.');
    assert.match(fx.read('log.md'), /rename: the hold named by its figure\n$/);
  } finally {
    fx.cleanup();
  }
});

test('a page git calls modified only because its line endings were rewritten does not hold a move up', async () => {
  const fx = await movable();
  try {
    // Staged while its working copy had CRLF line endings, then written again with LF: the committed content at
    // another size. Git goes by the size, calls the page modified, and "git diff" shows nothing.
    const rel = `${WOOD_DIR}/notes/body-reduction-window.md`;
    const lf = fx.read(rel);
    fs.writeFileSync(path.join(fx.root, rel), lf.replace(/\n/g, '\r\n'));
    fx.git('add', '--', rel);
    fs.writeFileSync(path.join(fx.root, rel), lf);
    assert.equal(fx.git('status', '--porcelain').trim(), `M ${rel}`);
    assert.equal(fx.git('diff', '--stat').trim(), '');
    // The move has to rewrite that page. It goes through, because nobody's work is waiting in it.
    const done = fx.move([['ceramics/wood-firing#atmosphere-decides-colour', 'ceramics/glazes']]);
    assert.match(done.text, /^Moved\. Library committed [0-9a-f]+;/);
    assert.match(fx.read(rel), /glazes#atmosphere-decides-colour/);
    assert.equal(fx.git('status', '--porcelain').trim(), '');
    // A page with words of its own waiting is still waited for.
    fs.appendFileSync(path.join(fx.root, rel), '\nA sentence still being written.\n');
    refused(() => fx.move([['ceramics/glazes#atmosphere-decides-colour', 'ceramics/wood-firing']]), /UNCOMMITTED: Nothing was moved or written\. 1 file this move would change has uncommitted edits/);
  } finally {
    fx.cleanup();
  }
});
