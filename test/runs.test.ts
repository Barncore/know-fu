import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { freshLibrary, PLUGIN, write } from './helpers.ts';
import { saveConfig } from '../plugin/engine/config.ts';
import { runTool } from '../plugin/engine/tools.ts';

const card = (status: string, owns: string[]) => `---\nstatus: ${status}\nowns:\n${owns.map(o => `  - ${o}`).join('\n')}\n---\n\n# A run\n\n## To finish\n\n- [ ] commit\n`;

test("status names each open run with the uncommitted paths in its folders, and a closed run isn't named", async () => {
  const fx = freshLibrary();
  try {
    const runs = path.join(fx.dir, 'work');
    saveConfig(c => (c.runs = runs));
    await runTool('kf_check', { commit: 'start' });
    // Without open cards, status says nothing about runs.
    assert.doesNotMatch((await runTool('kf_status', {})).text, /Open run/);
    write(runs, 'venn/RUN.md', card('open', ['knowledge/ceramics', 'sources/venn-*']));
    write(runs, 'venn/log.md', '# Log\n\n- 2026-12-08 21:14: wave 2 written, checker next\n');
    write(runs, 'old/RUN.md', card('closed', ['knowledge']));
    write(fx.root, 'knowledge/ceramics/notes/draft.md', 'draft\n');
    write(fx.root, 'sources/venn-handbook/source.md', 'page\n');
    write(fx.root, 'sources/venn-talk/a/b.md', 'deep\n');
    write(fx.root, 'sources/vennish/source.md', 'not owned: the name only starts the same\n');
    write(fx.root, 'Untitled.canvas', '{}\n');
    const text = (await runTool('kf_status', {})).text;
    assert.match(text, /Open run, each with a card to read before resuming it:\n- venn: 3 uncommitted paths in its folders, \d+ check errors? there; last logged \d{4}-\d\d-\d\d \d\d:\d\d: - 2026-12-08 21:14: wave 2 written, checker next\. Card: .*venn\/RUN\.md/);
    assert.doesNotMatch(text, /- old:/);
  } finally {
    fx.cleanup();
  }
});

test('after a compaction or a resume in the home session, the session starts with the open cards; otherwise nothing', async () => {
  const fx = freshLibrary();
  try {
    const runs = path.join(fx.dir, 'work');
    saveConfig(c => (c.runs = runs));
    await runTool('kf_check', { commit: 'start' });
    write(runs, 'venn/RUN.md', card('open', ['knowledge/ceramics']));
    const elsewhere = path.join(fx.dir, 'some-project');
    fs.mkdirSync(elsewhere);
    const start = (dir: string, source: string) =>
      spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'session.mjs')], { input: JSON.stringify({ session_id: 's', cwd: dir, source }), env: { ...process.env, KNOW_FU_CONFIG: fx.config, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' }).stdout;
    for (const source of ['compact', 'resume']) {
      const out = JSON.parse(start(fx.root, source)).hookSpecificOutput.additionalContext;
      assert.match(out, /read the Know Fu guides again, whole, and then the card/);
      assert.match(out, /- venn: 0 uncommitted paths in its folders; card last changed .*\. Card: .*venn\/RUN\.md/);
    }
    assert.equal(start(fx.root, 'startup'), '');
    assert.equal(start(elsewhere, 'compact'), '');
    fs.writeFileSync(path.join(runs, 'venn', 'RUN.md'), card('closed', ['knowledge/ceramics']));
    assert.equal(start(fx.root, 'compact'), '');
  } finally {
    fx.cleanup();
  }
});
