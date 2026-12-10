// Open questions: listed from the topic pages, weighed against what changed, asked about by the check, and
// recorded by the commit that rewords or removes them. The fixture has no embedder, so "near" is by words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadConfig } from '../plugin/engine/config.ts';
import { loadLibrary } from '../plugin/engine/library.ts';
import { listQuestions, weighQuestions } from '../plugin/engine/questions.ts';
import { runTool } from '../plugin/engine/tools.ts';
import { TOPIC, builtLibrary, write } from './helpers.ts';

function testIdentity(): () => void {
  const keys = ['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL'];
  const before = keys.map(k => process.env[k]);
  for (const k of keys) process.env[k] = k.endsWith('NAME') ? 'Know Fu test' : 'test@example.invalid';
  return () => keys.forEach((k, i) => (before[i] === undefined ? delete process.env[k] : (process.env[k] = before[i])));
}

const HOLD_QUESTION = 'Does a short hold of ten minutes keep the ash runs? Bears on [[#heat-work-matures-ware]]. A source that reports hold times against surface results would settle it.';

test('open questions are weighed against what changed, asked about by the check, and recorded when a commit closes one', async () => {
  const fx = await builtLibrary();
  const restore = testIdentity();
  try {
    const git = (...args: string[]) => spawnSync('git', args, { cwd: fx.root, encoding: 'utf8' }).stdout;
    const topicFile = path.join(fx.root, 'knowledge/ceramics/wood-firing/TOPIC.md');
    const principleFile = path.join(fx.root, 'knowledge/ceramics/wood-firing/principles/heat-work-matures-ware.md');
    const lib = () => loadLibrary(fx.root);
    const weigh = (options = {}) => weighQuestions(lib(), loadConfig(), options);
    fs.writeFileSync(topicFile, TOPIC.replace('- Does a short hold of ten minutes keep the ash runs?', `- ${HOLD_QUESTION}`));
    assert.match((await runTool('kf_check', { commit: 'the fixture' })).text, /committed [0-9a-f]{7}\./);
    const start = git('rev-parse', 'HEAD').trim();

    // Every question in one place, with what the topic page says of the principle it names.
    assert.match(listQuestions(lib()), /^1 open question, on 1 topic pages\.[\s\S]*- Does a short hold[\s\S]*\n  - bears on #heat-work-matures-ware: reasoned argument; 1 separate source; qualified by 1/);
    assert.match(await weigh(), /^No open question has new evidence on or near it in the work not yet committed, and none was written in it\./);

    // A new source lands on the principle the question names, and a question is written that names nothing.
    const letters = write(fx.dir, 'letters.md', '# Kiln letters\n\nA ten minute hold at cone 9 left the ash runs intact on four test tiles out of four in a wood kiln.\n');
    await runTool('kf_source', { action: 'add', file: letters, title: 'Kiln letters', authors: ['Mara Venn'], key: 'KLT' });
    // The entry goes at the end of "## Evidence", before the generated list of notes under it.
    const entry = '### KLT: states it\n\nA potter reports a ten minute hold that kept the ash runs on four tiles out of four. It is one firing [KLT s.1].\n\n';
    fs.writeFileSync(principleFile, fs.readFileSync(principleFile, 'utf8').replace('## Notes', `${entry}## Notes`));
    fs.writeFileSync(topicFile, fs.readFileSync(topicFile, 'utf8').replace(HOLD_QUESTION, `${HOLD_QUESTION}\n- Does salt in the firebox change the ash runs?`));
    const listed = await weigh();
    assert.match(listed, /^Open questions to weigh against the work not yet committed: 2 of 2 questions, 1 named, \d+ near and \d+ first-look pairs \(nearest by words: no embedder is set up\)\./);
    assert.match(listed, /\nKey: "names P, which gained S" means/, 'the list says what its labels mean');
    assert.match(listed, /- Does a short hold[^\n]*\n  - names heat-work-matures-ware, which gained Mara Venn \(KLT\): A potter reports a ten minute hold that kept the ash runs on four tiles out of four\./);
    assert.match(listed, /- Does salt in the firebox change the ash runs\?\n  - near, first look: /, 'a question written blind gets one look at its nearest pages');
    // Kept to this session's pages when another session works in the same library.
    assert.match(await weigh({ only: ['knowledge/ceramics/wood-firing/notes'] }), /^No open question/);
    assert.match(await weigh({ scope: 'ceramics/wood-firing' }), /names heat-work-matures-ware/);
    assert.match(await weigh({ scope: 'trading' }), /^No open question in trading/);

    // The check says so in one line, without the network, and asks which principle the new question bears on.
    const checked = (await runTool('kf_check', {})).text;
    assert.match(checked, /- open questions: this change gives new evidence to principles that 1 open question names, and writes 1 question\. Before the ingest's last commit, `cli\.ts questions --weigh` lists each/);
    assert.match(checked, /\[question\] the open question "Does salt in the firebox change the ash runs\?" names no principle or note/);

    // Committed, the work drops out of the default list and is still found from the commit before the ingest.
    fs.writeFileSync(topicFile, fs.readFileSync(topicFile, 'utf8').replace('change the ash runs?', 'change the ash runs? Bears on [[#atmosphere-decides-colour]].'));
    const added = (await runTool('kf_check', { commit: 'ingest: Kiln letters' })).text;
    assert.match(added, /committed [0-9a-f]{7}\.\nOpen questions: 1 added\./);
    assert.match(await weigh(), /^No open question/);
    assert.match(await weigh({ since: start }), /names heat-work-matures-ware, which gained Mara Venn \(KLT\)/);
    await assert.rejects(weigh({ since: 'no-such-commit' }), /isn't a commit in the library's history/);

    // Narrowed by asking it again, and the salt question closed: the commit's body records both, the log stays one line.
    const narrowed = 'Does a short hold of ten minutes keep the ash runs in a wood kiln, across firings? Bears on [[#heat-work-matures-ware]]. It did in one firing [KLT s.1]. Hold times against surface results across several firings would settle it.';
    fs.writeFileSync(topicFile, fs.readFileSync(topicFile, 'utf8').replace(HOLD_QUESTION, narrowed).replace(/\n- Does salt in the firebox[^\n]*/, ''));
    const closed = (await runTool('kf_check', { commit: 'integrate: questions weighed' })).text;
    assert.match(closed, /Open questions: 1 reworded, 1 removed\.\nRemoved:\n- ceramics\/wood-firing: Does salt in the firebox change the ash runs\?/);
    assert.equal(git('log', '-1', '--format=%s').trim(), 'integrate: questions weighed');
    assert.match(git('log', '-1', '--format=%b'), /^Open questions: 1 reworded, 1 removed\.\nRemoved:\n- ceramics\/wood-firing: Does salt/);
    assert.match(fs.readFileSync(path.join(fx.root, 'log.md'), 'utf8'), /integrate: questions weighed\n?$/);
  } finally {
    restore();
    fx.cleanup();
  }
});

test('a question given a link or a settle clause counts as reworded, not as removed and added', async () => {
  const fx = await builtLibrary();
  const restore = testIdentity();
  try {
    const topicFile = path.join(fx.root, 'knowledge/ceramics/wood-firing/TOPIC.md');
    const bare = '- Does a short hold of ten minutes keep the ash runs?';
    const titled = '- **Salt and ash.** Does salt in the firebox change the ash runs?';
    fs.writeFileSync(topicFile, TOPIC.replace(bare, `${bare}\n${titled}\n- Does a damp stack slow the climb?`));
    assert.match((await runTool('kf_check', { commit: 'the fixture' })).text, /committed [0-9a-f]{7}\./);
    // The first gains the link it lacked, the second keeps its bold title and is asked again, the third is closed.
    fs.writeFileSync(
      topicFile,
      fs
        .readFileSync(topicFile, 'utf8')
        .replace(bare, `${bare} Bears on [[#heat-work-matures-ware]]. Hold times against surface results would settle it.`)
        .replace(titled, '- **Salt and ash.** Does salting late in the firing change the ash runs? Bears on [[#atmosphere-decides-colour]].')
        .replace('\n- Does a damp stack slow the climb?', ''),
    );
    const text = (await runTool('kf_check', { commit: 'integrate: questions weighed' })).text;
    assert.match(text, /Open questions: 2 reworded, 1 removed\.\nRemoved:\n- ceramics\/wood-firing: Does a damp stack slow the climb\?/);
    assert.doesNotMatch(text, /added/);

    // Two questions under one short title: the one asked again is matched, and the other is the one listed as removed.
    const page = (questions: string[]) => fs.writeFileSync(topicFile, TOPIC.replace('- Does a short hold of ten minutes keep the ash runs?', questions.map(q => `- ${q}`).join('\n')));
    const commit = async (message: string) => (await runTool('kf_check', { commit: message })).text;
    page(['**Hold.** Does it flatten ash on porcelain?', '**Hold.** Does it even a small kiln?']);
    await commit('two under one title');
    page(['**Hold.** Does it even a small kiln of under ten cubic feet?']);
    assert.match(await commit('one closed'), /Open questions: 1 reworded, 1 removed\.\nRemoved:\n- ceramics\/wood-firing: \*\*Hold\.\*\* Does it flatten ash on porcelain\?/);

    // An opening too short to tell two questions apart doesn't join them: one closed and an unrelated one added.
    page(['Handbook vs. talk on the hold: which suits porcelain?', '**[[hold-at-cone-9]]** Does the forty minutes scale with kiln size?']);
    await commit('two more');
    page(['Handbook vs. talk on reduction: does either measure it?', '**[[body-reduction-window]]** Is cone 010 right for porcelain?']);
    assert.match(await commit('both replaced'), /Open questions: 2 added, 2 removed\./);

    // A link wrapped round a question's own words leaves it the same question.
    page(['Does heat work explain the two cone spread?']);
    await commit('plain');
    page(['Does [[#heat-work-matures-ware|heat work]] explain the two cone spread?']);
    assert.match(await commit('linked'), /Open questions: 1 reworded\./);
  } finally {
    restore();
    fx.cleanup();
  }
});

test('the command line lists questions and weighs them', async () => {
  const fx = await builtLibrary();
  try {
    const cli = (...args: string[]) => spawnSync(process.execPath, [path.join(import.meta.dirname, '..', 'plugin', 'engine', 'cli.ts'), ...args], { cwd: fx.root, encoding: 'utf8' });
    assert.match(cli('questions').stdout, /1 open question/);
    assert.match(cli('questions', 'ceramics').stdout, /## ceramics\/wood-firing/);
    // "--weigh ceramics" reads the scope as the flag's value; either place works.
    const weighed = cli('questions', '--weigh', 'ceramics');
    assert.equal(weighed.status, 0, weighed.stderr);
    assert.match(weighed.stdout, /Open questions to weigh|No open question/);
  } finally {
    fx.cleanup();
  }
});
