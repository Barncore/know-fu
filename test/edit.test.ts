// Edit specs: find-and-replace pairs across files, each matching once, a dry run until --write, and every citation,
// quotation, link and picture a pair would remove named. The pages are the invented ones from helpers.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadConfig } from '../plugin/engine/config.ts';
import { editFiles } from '../plugin/engine/edit.ts';
import { ENGINE, builtLibrary, write } from './helpers.ts';

const HOLD = 'knowledge/ceramics/wood-firing/notes/hold-at-cone-9.md';
const HEAT = 'knowledge/ceramics/wood-firing/principles/heat-work-matures-ware.md';
const DEBATE = 'knowledge/ceramics/wood-firing/notes/hold-or-stop-at-cone-9.md';

function spec(dir: string, files: unknown) {
  return write(dir, `spec-${Math.random().toString(36).slice(2)}.json`, JSON.stringify(files, null, 2));
}

test('an edit spec is a dry run until --write, applies each file\'s pairs in order, and says when nothing went missing', async () => {
  const fx = await builtLibrary();
  try {
    const config = loadConfig();
    const read = (rel: string) => fs.readFileSync(path.join(fx.root, rel), 'utf8');
    const before = { hold: read(HOLD), heat: read(HEAT) };
    const file = spec(fx.dir, [
      {
        file: HOLD,
        edits: [
          { find: 'The reason is unevenness.', replace: 'The reason is an uneven chamber.', why: 'plainer' },
          // The second pair finds text the first one wrote.
          ['an uneven chamber.', 'an uneven chamber, front to back.'],
        ],
      },
      { file: HEAT, edits: [{ find: '- **Why:** glaze and body reactions need time', replace: '- **Why:** glaze and body reactions take time' }] },
    ]);
    const dry = editFiles(config, file);
    assert.match(dry.text, /^Dry run: 2 files, 3 pairs, each matches once\. Nothing written; add --write to apply\./);
    assert.match(dry.text, new RegExp(`${HOLD} \\(2 pairs, [\\d,]+ -> [\\d,]+ characters\\)\\n  Nothing went missing: 2 citations, 2 quotations, 2 links, 0 pictures checked\\.`));
    assert.match(dry.text, /Nothing went missing\.\nCheck the pages once written: check --files "[^"]*hold-at-cone-9\.md; [^"]*heat-work-matures-ware\.md"$/);
    assert.deepEqual(dry.written, []);
    assert.equal(read(HOLD), before.hold, 'a dry run writes nothing');

    const done = editFiles(config, file, { write: true });
    assert.match(done.text, /^Wrote 2 of 2 files; 3 pairs, each matched once\./);
    assert.deepEqual(done.written, [HOLD, HEAT]);
    assert.equal(read(HOLD), before.hold.replace('The reason is unevenness.', 'The reason is an uneven chamber, front to back.'));
    assert.equal(read(HEAT), before.heat.replace('need time', 'take time'));
  } finally {
    fx.cleanup();
  }
});

test('a pair that matches nothing or more than once writes nothing in any file, and the reply says where it went wrong', async () => {
  const fx = await builtLibrary();
  try {
    const config = loadConfig();
    const before = fs.readFileSync(path.join(fx.root, HEAT), 'utf8');
    const result = editFiles(
      config,
      spec(fx.dir, [
        { file: HEAT, edits: [['glaze and body reactions need time', 'glaze and body reactions take time']] },
        {
          file: HOLD,
          edits: [
            ['The handbook\'s instruction is exact: "Hold the kiln for fifty minutes', 'x'],
            ['The   reason is\nunevenness.', 'y'],
            ['cone 9', 'z'],
            ['no such words anywhere at all in it', ''],
          ],
        },
      ]),
      { write: true },
    );
    assert.equal(result.failed, 4);
    assert.deepEqual(result.written, []);
    assert.equal(fs.readFileSync(path.join(fx.root, HEAT), 'utf8'), before, 'the good pair in the other file is not written either');
    assert.match(result.text, /^Nothing written: 4 of 5 pairs don't match exactly once\./);
    assert.match(result.text, new RegExp(`- ${HOLD} pair 1 \\("The handbook's instruction.*?"\\) matches nothing\\. It matches the file as far as "… is exact: "Hold the kiln for ", at line 12, where the file goes on "forty minutes once cone 9 starts to bend\\." \\[WKH s\\.…" and the find goes on "fifty minutes"\\.`));
    assert.match(result.text, /pair 2 \("The   reason is⏎unevenness\."\) matches nothing in the text the pairs before it left\. It matches if spaces and line breaks are ignored/);
    assert.match(result.text, /pair 3 \("cone 9"\) matches \d+ times, at lines [\d, ]+\. Take in more of the text around it/);
    assert.match(result.text, /pair 4 \("no such words anywhere at all in it"\) matches nothing[^\n]*No part of its opening is in the file\./);
  } finally {
    fx.cleanup();
  }
});

test('what a pair would remove is named file by file with the pair, and a citation moved to another file says where it went', async () => {
  const fx = await builtLibrary();
  try {
    const config = loadConfig();
    const holdFile = path.join(fx.root, HOLD);
    fs.appendFileSync(holdFile, '\n![A cone bent to four o\'clock](../../../../sources/venn-the-wood-kiln-handbook/exhibits/s0002-cone.png)\n');
    const file = spec(fx.dir, [
      {
        file: HOLD,
        edits: [
          // A quotation and its citation go, and so does a link, in one pair.
          { find: ' The chamber "can differ by two cones from firebox to chimney" [WKH s.2], and the hold', replace: ' The hold' },
          ['- see also [[body-reduction-window]]\n', ''],
          ['\n![A cone bent to four o\'clock](../../../../sources/venn-the-wood-kiln-handbook/exhibits/s0002-cone.png)\n', '\n'],
        ],
      },
      // A citation taken out of one page and written into another.
      { file: DEBATE, edits: [['so its speaker stops stoking when cone 9 is flat at the front and accepts an uneven chamber [ATK 1:10].', 'so its speaker stops stoking when cone 9 is flat at the front.']] },
      { file: HEAT, edits: [['takes an uneven chamber as part of the work [ATK 1:10].', 'takes an uneven chamber as part of the work [ATK 1:10] [ATK 1:10].']] },
    ]);
    const dry = editFiles(config, file);
    assert.equal(dry.lost, 5);
    const hold = dry.text.slice(dry.text.indexOf(HOLD), dry.text.indexOf(DEBATE));
    assert.match(hold, /Went missing:\n/);
    assert.match(hold, /  - citation \[WKH s\.2\] \(2 -> 1\), removed by pair 1\n/);
    assert.match(hold, /  - quotation "can differ by two cones from firebox to chimney" \(1 -> 0\), removed by pair 1\n/);
    assert.match(hold, /  - link \[\[body-reduction-window\]\] \(1 -> 0\), removed by pair 2\n/);
    assert.match(hold, /  - picture \.\.\/\.\.\/\.\.\/\.\.\/sources\/venn-the-wood-kiln-handbook\/exhibits\/s0002-cone\.png \(1 -> 0\), removed by pair 3/);
    assert.match(dry.text, new RegExp(`  - citation \\[ATK 1:10\\] \\(1 -> 0\\), removed by pair 1; it appears more in ${HEAT}`));
    assert.match(dry.text, new RegExp(`${HEAT} \\(1 pair[^\\n]*\\n  Nothing went missing`));
    assert.match(dry.text, /2 files lose 5 items\. Where a pair meant to remove one, nothing is wrong; anything else is a mistake in the spec to fix before writing\./);
    const done = editFiles(config, file, { write: true });
    assert.match(done.text, /anything else is a mistake in the spec, now written: put it back\./);
  } finally {
    fx.cleanup();
  }
});

test('line endings are kept, drafts outside the library can be edited, and what is never edited is refused', async () => {
  const fx = await builtLibrary();
  try {
    const config = loadConfig();
    const holdFile = path.join(fx.root, HOLD);
    const crlf = '﻿' + fs.readFileSync(holdFile, 'utf8').replace(/\n/g, '\r\n');
    fs.writeFileSync(holdFile, crlf);
    // A find written with CRLF matches as well as one written with LF.
    const multi = editFiles(config, spec(fx.dir, [{ file: holdFile, edits: [['## Connections\r\n\r\n- depends on', '## Connections\n\n- extends']] }]), { write: true });
    assert.deepEqual(multi.written, [HOLD], 'a full path inside the library is named from the library top');
    assert.equal(fs.readFileSync(holdFile, 'utf8'), crlf.replace('## Connections\r\n\r\n- depends on', '## Connections\r\n\r\n- extends'), 'a CRLF file with a byte-order mark keeps both');

    const draft = write(fx.dir, 'staging/notes/new-note.md', 'A draft "with a quotation in it here" [WKH s.2].\n');
    const outside = editFiles(config, spec(fx.dir, [{ file: draft, edits: [['A draft', 'The draft']] }]), { write: true });
    assert.deepEqual(outside.written, [draft]);
    assert.doesNotMatch(outside.text, /check --files/, 'a draft outside the library is checked another way');

    const refuse = (file: string, why: RegExp) => assert.throws(() => editFiles(config, spec(fx.dir, [{ file, edits: [['a', 'b']] }])), why);
    refuse('sources/venn-the-wood-kiln-handbook/text.txt', /is never edited: a source's text\.txt, units\.json and original\//);
    refuse('sources/venn-the-wood-kiln-handbook/units.json', /is never edited/);
    refuse('INDEX.md', /is never edited/);
    refuse('.knowfu/anything.md', /is never edited/);
    refuse('knowledge/ceramics/notes.txt', /isn't a Markdown page/);
    refuse('knowledge/ceramics/wood-firing/notes/nobody.md', /doesn't exist/);
    assert.throws(() => editFiles(config, spec(fx.dir, [{ file: HOLD, edits: [['a', 'b']] }, { file: holdFile, edits: [['c', 'd']] }])), /listed twice/);
    assert.throws(() => editFiles(config, spec(fx.dir, [{ file: HOLD, edits: [{ find: '', replace: 'b' }] }])), /pair 1 has no "find" text/);
    assert.throws(() => editFiles(config, spec(fx.dir, [{ file: HOLD, edits: [{ find: 'a' }] }])), /pair 1 has no "replace" text \(use "" to delete\)/);
    assert.throws(() => editFiles(config, write(fx.dir, 'bad.json', '{ nope')), /isn't JSON/);
  } finally {
    fx.cleanup();
  }
});

test('writing library pages takes the home session; the command line runs a spec and explains itself', async () => {
  const fx = await builtLibrary();
  try {
    const file = spec(fx.dir, [{ file: HOLD, edits: [['The reason is unevenness.', 'The reason is an uneven chamber.']] }]);
    const cli = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [path.join(ENGINE, 'cli.ts'), ...args], { cwd, encoding: 'utf8', env: { ...process.env, KB_PROJECT: cwd } });
    const away = cli(fx.dir, 'edit', file, '--write');
    assert.match(away.stderr, /NOT_HOME: Editing library pages only runs from a session opened in the library folder/);
    assert.match(cli(fx.dir, 'edit', file).stdout, /^Dry run: 1 file, 1 pair/, 'a dry run reads, so it runs from anywhere');
    const home = cli(fx.root, 'edit', file, '--write');
    assert.equal(home.status, 0, home.stderr);
    assert.match(home.stdout, /^Wrote 1 of 1 file; 1 pair, each matched once\./);
    assert.match(fs.readFileSync(path.join(fx.root, HOLD), 'utf8'), /The reason is an uneven chamber\./);
    assert.match(cli(fx.root, 'edit').stdout, /^edit <spec\.json> \[--write\]\n\nA spec lists files/);
    assert.match(cli(fx.root, 'edit', file, '--force').stderr, /edit doesn't take --force/);
  } finally {
    fx.cleanup();
  }
});
