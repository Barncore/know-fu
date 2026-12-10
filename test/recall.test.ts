// What a recall returns against its budget: the budget counts the whole briefing, a principle that doesn't fit is
// named with its limits not shown, each sub-question gets its best principle first, and a weak match from another
// domain is counted and not listed. The glazing topic and the gardening domain are invented, like the rest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkLibrary } from '../plugin/engine/check.ts';
import { scaffold } from '../plugin/engine/init.ts';
import { runTool } from '../plugin/engine/tools.ts';
import { tokens } from '../plugin/engine/util.ts';
import { builtLibrary, write } from './helpers.ts';

const RULES = 8;
// About 330 tokens: a Merit long enough that eight principles in full can't fit a small budget.
const LONG_MERIT = 'The handbook asserts this from one potter\'s kilns and measures nothing, so the figure is that potter\'s and the direction is all a reader can lean on. '.repeat(9).trim();

function principle(id: string, title: string, statement: string, merit: string): string {
  return `---\ntype: principle\ntitle: ${title}\nsummary: ${statement}\nsupport: bare assertion\nupdated: 2026-12-11\n---\n# ${title}\n\n${statement}\n\n- **Why:** the handbook says so.\n- **Breaks when:** the kiln or the material differs from the handbook's.\n- **Merit:** ${merit}\n\n## Evidence\n\n### WKH: states it\n\nThe handbook states it without a test [WKH s.3].\n`;
}

/** The fixture library with a glazing topic (eight principles over one note) and a second domain. */
async function widerLibrary() {
  const fx = await builtLibrary();
  scaffold(fx.root, 'ceramics/glazing', 'Glazing', 'Mixing and applying glazes.');
  const ids = Array.from({ length: RULES }, (_, i) => `glaze-rule-${i + 1}`);
  write(
    fx.root,
    'knowledge/ceramics/glazing/TOPIC.md',
    `---\ntype: topic\ntitle: Glazing\nsummary: Mixing and applying glazes.\nupdated: 2026-12-11\n---\n# Glazing\n\n## Frame\n\nA glaze is a recipe and an application, and each rule here is one constraint on either.\n\n## Principles\n\n${ids.map((id, i) => `- [Glaze rule ${i + 1}](principles/${id}.md)`).join('\n')}\n`,
  );
  ids.forEach((id, i) => write(fx.root, `knowledge/ceramics/glazing/principles/${id}.md`, principle(id, `Glaze rule ${i + 1}`, `Rule ${i + 1} of the batch: weigh, sieve and test before committing a load.`, LONG_MERIT)));
  write(
    fx.root,
    'knowledge/ceramics/glazing/notes/celadon-recipe.md',
    `---\ntype: note\nkind: method\ntitle: Celadon recipe with feldspar\nsummary: A celadon glaze of feldspar, whiting and one percent iron, sieved twice.\nprinciples: [${ids.join(', ')}]\nsources: [WKH]\nbasis: source\nupdated: 2026-12-11\n---\nThe celadon recipe is feldspar, whiting, kaolin and silica with one percent red iron oxide, sieved twice through an 80 mesh and applied thick [WKH s.3]. The handbook gives the recipe once and tests nothing about it.\n`,
  );
  scaffold(fx.root, 'gardening/compost', 'Compost', 'Making compost.');
  write(fx.root, 'knowledge/gardening/DOMAIN.md', '---\ntype: domain\ntitle: Gardening\nsummary: Growing things.\nupdated: 2026-12-11\n---\n# Gardening\n');
  write(fx.root, 'knowledge/gardening/compost/TOPIC.md', '---\ntype: topic\ntitle: Compost\nsummary: Making compost.\nupdated: 2026-12-11\n---\n# Compost\n\n## Frame\n\nA heap is a slow fire.\n\n## Principles\n\n- [A heap needs air](principles/a-heap-needs-air.md)\n');
  write(fx.root, 'knowledge/gardening/compost/principles/a-heap-needs-air.md', principle('a-heap-needs-air', 'A heap needs air', 'A compost heap rots well only while air reaches its middle.', 'One gardener says so.'));
  write(
    fx.root,
    'knowledge/gardening/compost/notes/compost-heap-heat.md',
    '---\ntype: note\nkind: reference\ntitle: A compost heap and its heat\nsummary: A heap built in one go warms within days and cools within weeks.\nprinciples: [a-heap-needs-air]\nsources: [WKH]\nbasis: source\nupdated: 2026-12-11\n---\nA heap built in one go warms within days. Turn it when the middle cools, and it will hold its warmth for another week [WKH s.4].\n',
  );
  checkLibrary(fx.root, { fix: true });
  return fx;
}

const section = (text: string, name: string) => new RegExp(`## ${name}\\n([\\s\\S]*?)(?=\\n## |\\n---\\n|$)`).exec(text)?.[1] ?? '';
const principleLines = (text: string) => section(text, 'Principles in play').split('\n').filter(l => l.startsWith('- **'));
const inFull = (line: string) => /\*Merit:\*/.test(line) && /\*Breaks when:\*/.test(line);

test('the budget counts the whole briefing, and a principle that does not fit is named with its limits not shown', async () => {
  const fx = await widerLibrary();
  try {
    const text = (await runTool('kf_recall', { query: 'celadon glaze recipe feldspar', budget: 2000 })).text;
    const lines = principleLines(text);
    assert.equal(lines.length, RULES, 'every principle governing the loaded note is named');
    const full = lines.filter(inFull);
    const short = lines.filter(l => !inFull(l));
    assert.ok(full.length >= 1 && full.length < RULES, `some in full, some not: ${full.length} of ${RULES}`);
    assert.ok(inFull(lines[0]), 'the best principle for the question is in full');
    for (const l of short) assert.match(l, /^- \*\*Glaze rule \d\*\* \(`ceramics\/glazing#glaze-rule-\d`; bare assertion, 1 separate source\)\. Limits not shown\.$/);
    assert.match(section(text, 'Principles in play'), /limits not shown[^\n]*kf_read/i, 'the section says what the short form leaves out and how to get it');
    assert.match(text, /### Celadon recipe with feldspar/);
    assert.ok(tokens(text) <= 2000, `the whole briefing fits the budget: ${tokens(text)} tokens`);
    assert.match(text, /Loaded 1 note\. About [\d,]+ tokens of the 2,000 asked for\./);

    // Gists: nothing loads, so the principles in play are the ones the question matches by itself, each in the short form.
    const gists = (await runTool('kf_recall', { query: 'weigh sieve and test the batch before committing a load', load: 'gists' })).text;
    assert.ok(principleLines(gists).length >= 1, 'the question matches principles directly');
    assert.equal(principleLines(gists).filter(inFull).length, 0);
    for (const l of principleLines(gists)) assert.match(l, /Limits not shown\.$/);

    // A principle the caller already holds is named and not printed again.
    const held = (await runTool('kf_recall', { query: 'celadon glaze recipe feldspar', seen: ['ceramics/glazing#glaze-rule-1'] })).text;
    assert.match(held, /\*\*Glaze rule 1\*\* \(`ceramics\/glazing#glaze-rule-1`[^\n]*\) \[you have this\]\.\n/);
    assert.ok(inFull(principleLines(held).find(l => l.includes('glaze-rule-2`'))!), 'the default budget holds the others in full');

    // Four things pass any budget, and the last line says so: the best note whole, each question's best principle
    // in full, the name of every principle in play, and what disputes a loaded note.
    const tight = (await runTool('kf_recall', { query: 'forty minute hold cone 9', budget: 400 })).text;
    assert.match(tight, /### Hold forty minutes once cone 9 bends/);
    assert.ok(inFull(principleLines(tight)[0]));
    assert.match(tight, /## Disputes and qualifications[\s\S]*hold-or-stop-at-cone-9/);
    assert.match(tight, /About [\d,]+ tokens, over the 400 asked for: the best note loads whole, each question's best principle prints in full, every principle in play is named and a dispute is always named\./);
  } finally {
    fx.cleanup();
  }
});

test('each sub-question gets its best principle before any gets a second', async () => {
  const fx = await widerLibrary();
  try {
    const text = (await runTool('kf_recall', { query: ['celadon glaze recipe feldspar', 'when to start body reduction'], budget: 3000 })).text;
    const lines = principleLines(text);
    assert.match(lines[0], /\*\*Glaze rule \d\*\*/);
    assert.match(lines[1], /\*\*Atmosphere decides colour\*\* \(`ceramics\/wood-firing#atmosphere-decides-colour`/, 'the second question\'s principle comes before the first question\'s second');
    assert.ok(inFull(lines[0]) && inFull(lines[1]), 'both in full');
    assert.equal(lines.length, RULES + 1, 'nothing in play is dropped');
    assert.match(text, /### Celadon recipe with feldspar/);
    assert.match(text, /### Body reduction only works before the body seals/);
  } finally {
    fx.cleanup();
  }
});

test('a weak match from another domain is counted and not listed', async () => {
  const fx = await widerLibrary();
  try {
    const text = (await runTool('kf_recall', { query: 'forty minute hold at cone 9', load: 'gists' })).text;
    assert.match(section(text, 'Matching notes'), /`hold-at-cone-9` \(method, ceramics\/wood-firing\)/);
    assert.doesNotMatch(section(text, 'Matching notes'), /compost-heap-heat/);
    assert.match(text, /Not listed: [^\n]*1 weaker match in gardening[^\n]*\./);
    // Asked about directly, the same note is the answer.
    assert.match((await runTool('kf_recall', { query: 'how long does a compost heap hold its heat' })).text, /### A compost heap and its heat/);
  } finally {
    fx.cleanup();
  }
});

test('ideas and a second principle in full are held to the budget too', async () => {
  const fx = await widerLibrary();
  try {
    // The second principle's limits don't fit once the six short lines after it are counted.
    const second = (await runTool('kf_recall', { query: 'celadon glaze recipe feldspar', budget: 1100 })).text;
    assert.ok(tokens(second) <= 1100, `${tokens(second)} tokens of 1,100`);
    assert.equal(principleLines(second).length, RULES);
    for (let i = 1; i <= 5; i++)
      write(fx.root, `ideas/batch-idea-${i}.md`, `---\ntype: idea\ntitle: Batch idea ${i}\nsummary: Weigh, sieve and test a smaller batch before committing a load, variant ${i}, with a tile from each bucket fired first.\nstatus: candidate\nupdated: 2026-12-11\n---\nTry it.\n`);
    const withIdeas = (await runTool('kf_recall', { query: 'weigh sieve and test the batch before committing a load', load: 'gists', budget: 400, ideas: true })).text;
    assert.ok(tokens(withIdeas) <= 400, `${tokens(withIdeas)} tokens of 400`);
    assert.match(withIdeas, /ideas? on file/i, 'ideas that did not fit are still counted');
    assert.doesNotMatch(withIdeas, /over the 400 asked for/);
  } finally {
    fx.cleanup();
  }
});

test('a sub-question whose best note is large still gets it before another question gets a second', async () => {
  const fx = await widerLibrary();
  try {
    const file = path.join(fx.root, 'knowledge/ceramics/wood-firing/notes/body-reduction-window.md');
    const filler = 'Reduction has to begin at cone 010 and run for one hour, and a firing that is running late should not skip it. '.repeat(60);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('\n## Connections', `\n${filler}\n\n## Connections`));
    const query = ['forty minute hold cone 9', 'when to start body reduction'];
    const text = (await runTool('kf_recall', { query, budget: 3000 })).text;
    const at = (title: string) => text.indexOf(`### ${title}`);
    assert.ok(at('Body reduction only works before the body seals') > 0, 'the second question\'s best note loads');
    assert.ok(at('Hold forty minutes once cone 9 bends') < at('Body reduction only works before the body seals'));
    const secondOfFirst = at('Hold at cone 9, or stop stoking when it falls');
    assert.ok(secondOfFirst < 0 || secondOfFirst > at('Body reduction only works before the body seals'), 'no question\'s second comes before another\'s best');
    assert.ok(tokens(text) <= 3000, `${tokens(text)} tokens of 3,000`);
    // Where it can't load, it is listed or counted, never dropped.
    const small = (await runTool('kf_recall', { query, budget: 800 })).text;
    assert.doesNotMatch(small, /### Body reduction only works/);
    assert.ok(/`body-reduction-window` \(mechanism/.test(small) || /\d+ more in ceramics/.test(small), 'the best note that did not fit is named or counted');
  } finally {
    fx.cleanup();
  }
});
