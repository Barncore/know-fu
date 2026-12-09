// What is due before a commit: the lines a check prints about the change in front of it, the absence-line detector
// they rest on, and the absence part of `questions --weigh` and `--gaps`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { absenceGaps, absencesIn, isAbsence, weighAbsences } from '../plugin/engine/absence.ts';
import { domainGaps, dueLines } from '../plugin/engine/due.ts';
import { scaffold } from '../plugin/engine/init.ts';
import { loadLibrary } from '../plugin/engine/library.ts';
import { runTool } from '../plugin/engine/tools.ts';
import { builtLibrary, write } from './helpers.ts';

function testIdentity(): () => void {
  const keys = ['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL'];
  const before = keys.map(k => process.env[k]);
  for (const k of keys) process.env[k] = k.endsWith('NAME') ? 'Know Fu test' : 'test@example.invalid';
  return () => keys.forEach((k, i) => (before[i] === undefined ? delete process.env[k] : (process.env[k] = before[i])));
}

test('the detector finds sentences saying a source leaves something out, and not rules, quotations or the market', () => {
  for (const s of [
    'He never says whether the level moves to the wick.',
    'No tolerance is given; his two cases are within about $20.',
    '**Stop and invalidation.** Not given.',
    'The volume test is an increase "against the swings before it" [ATK 4:02], never sized.',
    'Neither lesson says what delta looks like at a high that holds.',
    'He gives no rule for spotting it.',
    'Every case in the course was chosen after it played out.',
    'His one graded case met the criterion and still gave a slow return.',
    'The paper does not report variance across seeds.',
    'Which pullback it is stays open [ATK 20:07 screen].',
  ])
    assert.ok(isAbsence(s), s);
  for (const s of [
    'Never risk more than 1% of the account on one trade.',
    'Price never returned to the zone after the break.',
    'He says it plainly: "I do not fire those as test tiles." [ATK 3:50]',
    'Do not read use as benefit.',
    'A forty minute hold evens the chamber.',
    'Gemini 3.1 Pro scored 0.83 on the same set.',
  ])
    assert.ok(!isAbsence(s), s);

  const page = [
    '---',
    'type: principle',
    'summary: Holds evens the chamber, a length the handbook never sizes.',
    '---',
    '# Heat work',
    '',
    'Statement. Venn never says how long a small kiln needs.',
    '',
    '- **In general terms:** a test that could not detect an effect does not show it.',
    '| arm | no data given |',
    '',
    '## Notes',
    '',
    '- A note that never says anything.',
  ].join('\n');
  assert.deepEqual(absencesIn(page), [
    { line: 3, sentence: 'Holds evens the chamber, a length the handbook never sizes.' },
    { line: 7, sentence: 'Venn never says how long a small kiln needs.' },
  ]);
});

test('a check says what is due for the change in front of it, and says nothing when the step was done', async () => {
  const fx = await builtLibrary();
  const restore = testIdentity();
  try {
    const lib = () => loadLibrary(fx.root);
    const due = (commit = false) => dueLines(lib(), { commit });
    assert.match((await runTool('kf_check', { commit: 'the fixture' })).text, /committed [0-9a-f]{7}\./);
    assert.deepEqual(due(true), [], 'a clean tree has nothing due');
    const domainFile = path.join(fx.root, 'knowledge/ceramics/DOMAIN.md');

    // A new topic the domain page doesn't name.
    scaffold(fx.root, 'ceramics/glazes', 'Glazes', 'What a glaze is made of and how it melts.');
    assert.match(due().join('\n'), /^- domain page: this change brings the topic ceramics\/glazes into ceramics, and knowledge\/ceramics\/DOMAIN\.md doesn't name it\. Before the ingest's last commit, say there what each new topic answers/);
    // A topic page committed empty, as a registration once did, is new when its first pages arrive.
    write(fx.root, 'knowledge/ceramics/glazes/notes/ash-glaze.md', '---\ntype: note\nkind: mechanism\ntitle: Ash glaze\nsummary: Ash melts into glaze.\nprinciples: []\nsources: [WKH]\nbasis: source\nupdated: 2026-11-10\n---\nAsh melts [WKH s.2].\n');
    const changed = ['knowledge/ceramics/glazes/notes/ash-glaze.md'];
    assert.deepEqual(domainGaps(lib(), changed, rel => (rel === 'knowledge/ceramics/glazes/TOPIC.md' ? '---\ntype: topic\n---\n' : null))[0]?.topics, ['ceramics/glazes']);
    assert.deepEqual(domainGaps(lib(), changed, rel => (rel.startsWith('knowledge/ceramics/glazes/') ? 'held' : null)), [], 'a topic with a page at the last commit is not new');
    fs.appendFileSync(domainFile, '\nTwo topics: [[ceramics/wood-firing]] and [[ceramics/glazes]].\n');
    assert.deepEqual(due(), [], 'a domain page in the change has been seen to');
    // Committed alone, the page still names the topic that is waiting for its first principles.
    assert.match((await runTool('kf_check', { commit: 'domain page', only: ['knowledge/ceramics/DOMAIN.md'] })).text, /committed [0-9a-f]{7}/);
    assert.deepEqual(due(), [], 'the topic is named on the page');
    fs.rmSync(path.join(fx.root, 'knowledge/ceramics/glazes'), { recursive: true });

    // A teacher of two lessons brings a first source to the topic; a one-off source doesn't count as a teacher.
    for (const [n, key] of [
      ['1', 'BR1'],
      ['2', 'BR2'],
    ]) {
      const file = write(fx.dir, `brisa-${n}.md`, `# Brisa lesson ${n}\n\nA short reduction late in the firing can still flash the surface of an iron glaze, though the body stays buff.\n`);
      await runTool('kf_source', { action: 'add', file, title: `Brisa lesson ${n}`, authors: ['Ana Brisa'], key });
    }
    const atmosphere = path.join(fx.root, 'knowledge/ceramics/wood-firing/principles/atmosphere-decides-colour.md');
    const entry = '### BR1: qualifies it\n\nA late reduction still flashes an iron glaze on the surface while the body stays buff [BR1 s.1].\n\n';
    // The entry goes at the end of "## Evidence", before the generated list of notes under it.
    fs.writeFileSync(atmosphere, fs.readFileSync(atmosphere, 'utf8').replace('## Notes', `${entry}## Notes`));
    const lines = due(true).join('\n');
    assert.match(lines, /- domain page: this change brings Ana Brisa \(first source in ceramics\/wood-firing\) into ceramics, and knowledge\/ceramics\/DOMAIN\.md doesn't name it\./);
    assert.match(lines, /- new teacher: 1 principle took first evidence from another teacher and kept every line above Evidence as it was: ceramics\/wood-firing#atmosphere-decides-colour\. Read each again with both teachers in hand/);
    assert.doesNotMatch(due(false).join('\n'), /- new teacher:/, 'the reread is asked about with a commit only');
    // Rewriting the Merit line is the reread; naming her on the domain page is the domain step.
    fs.writeFileSync(atmosphere, fs.readFileSync(atmosphere, 'utf8').replace('**Merit:** the chemistry is standard', '**Merit:** the chemistry is standard, and Brisa shows the surface can still change late'));
    fs.appendFileSync(domainFile, '\nTeachers: Mara Venn, Ilo Carrow and Ana Brisa.\n');
    assert.deepEqual(due(true), []);
    assert.match((await runTool('kf_check', { commit: 'Brisa' })).text, /committed [0-9a-f]{7}/);

    // A page that cites a kept frame and shows no picture, on a commit; showing one quiets it.
    write(fx.root, 'sources/carrow-against-the-long-hold/exhibits/t0000700.jpg', '');
    const heat = path.join(fx.root, 'knowledge/ceramics/wood-firing/principles/heat-work-matures-ware.md');
    fs.writeFileSync(heat, fs.readFileSync(heat, 'utf8').replace('takes an uneven chamber as part of the work', 'takes an uneven chamber as part of the work, front shelves first'));
    assert.match(due(true).join('\n'), /^- pictures: 1 page in this commit cites 1 kept exhibit and none of the pages shows a picture\./);
    assert.deepEqual(due(false), [], 'pictures are asked about with a commit only');
    fs.writeFileSync(heat, fs.readFileSync(heat, 'utf8').replace('## Evidence', '![Cone 9 flat at the front](../../../../sources/carrow-against-the-long-hold/exhibits/t0000700.jpg)\n\n## Evidence'));
    assert.deepEqual(due(true), []);
    assert.match((await runTool('kf_check', { commit: 'picture' })).text, /committed [0-9a-f]{7}/);

    // An absence line written now is counted, and the check's reply carries the line; an older one isn't counted.
    const note = path.join(fx.root, 'knowledge/ceramics/wood-firing/notes/hold-at-cone-9.md');
    fs.writeFileSync(note, fs.readFileSync(note, 'utf8').replace('## Connections', 'Venn never says what the hold does to the ash runs.\n\n## Connections'));
    const checked = (await runTool('kf_check', {})).text;
    // One line points at the weigh list for questions and absence lines alike.
    assert.match(checked, /\n- absence lines: this change writes 1 absence line \(a sentence saying a source leaves something out\) on 1 page\. Before the ingest's last commit, `cli\.ts questions --weigh` lists each/);
    assert.equal(checked.match(/questions --weigh/g)?.length, 1);
    assert.match(dueLines(lib()).join('\n'), /^- absence lines: this change writes 1 sentence/, 'dueLines alone still says it');
    const topicFile = path.join(fx.root, 'knowledge/ceramics/wood-firing/TOPIC.md');
    fs.writeFileSync(topicFile, fs.readFileSync(topicFile, 'utf8').replace('keep the ash runs?', 'keep the ash runs? Bears on [[#heat-work-matures-ware]].\n- Does salt change the ash runs? Bears on [[#heat-work-matures-ware]].'));
    assert.match((await runTool('kf_check', {})).text, /\n- open questions and absence lines: this change writes 2 questions, and writes 1 absence line \(a sentence[^\n]*the pages that might now answer part of it/);
    assert.equal(dueLines(lib(), { only: ['knowledge/ceramics/wood-firing/principles'] }).length, 0, 'only keeps the lines to the paths named');
  } finally {
    restore();
    fx.cleanup();
  }
});

test('the weigh lists absence lines written or about a teacher who gained a source, and gaps lists one teacher\'s', async () => {
  const fx = await builtLibrary();
  const restore = testIdentity();
  try {
    const lib = () => loadLibrary(fx.root);
    const heat = path.join(fx.root, 'knowledge/ceramics/wood-firing/principles/heat-work-matures-ware.md');
    fs.writeFileSync(heat, fs.readFileSync(heat, 'utf8').replace(/as part of the work \[ATK 1:10\]\./, '$&\n\nIt never says how hot the front shelves get.'));
    assert.match((await runTool('kf_check', { commit: 'the fixture' })).text, /committed [0-9a-f]{7}/);
    const start = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: fx.root, encoding: 'utf8' }).stdout.trim();
    assert.match(weighAbsences(lib()), /^No absence line was written in the work not yet committed/);

    // A second Venn source is cited for the first time: her older absence lines come back, and a new one is written.
    const letters = write(fx.dir, 'letters.md', '# Kiln letters\n\nIn a small kiln a twenty minute hold was enough to even the chamber.\n');
    await runTool('kf_source', { action: 'add', file: letters, title: 'Kiln letters', authors: ['Mara Venn'], key: 'KLT' });
    const note = path.join(fx.root, 'knowledge/ceramics/wood-firing/notes/hold-at-cone-9.md');
    fs.writeFileSync(note, fs.readFileSync(note, 'utf8').replace('## Connections', 'Her letters halve it for a small kiln [KLT s.1], and never say what that does to the ash runs.\n\n## Connections'));
    const listed = weighAbsences(lib());
    assert.match(listed, /^Absence lines to weigh against the work not yet committed: 1 written and \d+ about a teacher who gained a source \(Mara Venn \(KLT\)\), on \d+ pages\./);
    assert.match(listed, /\nKey:\n1 [a-z]/, 'the near pages are numbered once');
    assert.match(listed, /## knowledge\/ceramics\/wood-firing\/notes\/hold-at-cone-9\.md\n(?:[^\n]*\n)*?- \d+, written: Her letters halve it[^\n]*\n  near: \d/);
    assert.match(listed, /- \d+, Mara Venn gained a source: The handbook gives the hold as a fixed forty minutes and does not say how to shorten it for a small kiln/);
    // On a page of two teachers, a line in Carrow's evidence entry is Carrow's, and Venn's new source doesn't bring it back.
    assert.doesNotMatch(listed, /how hot the front shelves get/);
    assert.match(absenceGaps(lib(), 'ilo-carrow'), /- \d+: It never says how hot the front shelves get\./);
    assert.match(weighAbsences(lib(), { scope: 'trading' }), /^No absence line/);
    assert.match(weighAbsences(lib(), { since: start }), /1 written/);

    // Every line the library holds about one teacher, by family or by one of its keys.
    const gaps = absenceGaps(lib(), 'mara-venn');
    assert.match(gaps, /^Absence lines about Mara Venn \(KLT, WKH\): \d+ on \d+ pages\./);
    assert.match(gaps, /\nknowledge\/ceramics\/wood-firing\/notes\/hold-at-cone-9\.md\n- \d+: The handbook gives the hold/);
    assert.equal(absenceGaps(lib(), 'WKH'), gaps);
    assert.throws(() => absenceGaps(lib(), 'nobody'), /No family "nobody"/);

    // The command line: weigh prints both parts, gaps takes a family.
    const cli = (...args: string[]) => spawnSync(process.execPath, [path.join(import.meta.dirname, '..', 'plugin', 'engine', 'cli.ts'), ...args], { cwd: fx.root, encoding: 'utf8' });
    const weighed = cli('questions', '--weigh');
    assert.equal(weighed.status, 0, weighed.stderr);
    assert.match(weighed.stdout, /(Open questions to weigh|No open question)[\s\S]*\n\nAbsence lines to weigh/);
    assert.match(cli('questions', '--gaps', 'mara-venn').stdout, /^Absence lines about Mara Venn/);
    assert.match(cli('questions', '--gaps', 'mara-venn', 'ceramics/wood-firing').stdout, /^Absence lines about Mara Venn \(KLT, WKH\) in ceramics\/wood-firing:/);
    assert.match(cli('questions', '--gaps', 'mara-venn', 'trading').stdout, /^No absence line in trading is about Mara Venn/);
  } finally {
    restore();
    fx.cleanup();
  }
});
