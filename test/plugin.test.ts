// The parts a host runs as separate processes: the MCP server, the gate, the session hook and the command line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkLibrary } from '../plugin/engine/check.ts';
import { newerEngine, runTool, TOOLS } from '../plugin/engine/tools.ts';
import { builtLibrary, ENGINE, freshLibrary, PLUGIN, rpc } from './helpers.ts';

test('the MCP server answers the handshake, lists the tools and runs one', async () => {
  const fx = await builtLibrary();
  try {
    checkLibrary(fx.root, { fix: true });
    const replies = await rpc({ KNOW_FU_CONFIG: fx.config, KB_PROJECT: fx.root }, [
      { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } },
      { method: 'notifications/initialized' },
      { id: 2, method: 'tools/list' },
      { id: 3, method: 'tools/call', params: { name: 'kf_recall', arguments: { query: 'body reduction cone 010' } } },
      { id: 4, method: 'tools/call', params: { name: 'kf_read', arguments: { ref: 'no-such-thing-at-all' } } },
      { id: 5, method: 'resources/list' },
      { id: 6, method: 'ping' },
    ]);
    const byId = new Map(replies.map(r => [r.id, r]));
    assert.equal(replies.length, 6, 'a notification gets no reply');
    assert.equal(byId.get(1).result.protocolVersion, '2025-06-18');
    assert.equal(byId.get(1).result.serverInfo.name, 'know-fu');
    assert.deepEqual(byId.get(2).result.tools.map((t: any) => t.name), TOOLS.map(t => t.name));
    for (const tool of byId.get(2).result.tools) assert.equal(tool.inputSchema.type, 'object');
    assert.match(byId.get(3).result.content[0].text, /Body reduction only works before the body seals/);
    assert.equal(byId.get(4).result.isError, true);
    assert.match(byId.get(4).result.content[0].text, /^NOT_FOUND:/);
    assert.equal(byId.get(5).error.code, -32601);
    assert.deepEqual(byId.get(6).result, {});
  } finally {
    fx.cleanup();
  }
});

test('a newer installed version is named with its command line, and any other layout says nothing', async () => {
  const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-cache-'));
  const fx = await builtLibrary();
  try {
    // Claude Code keeps each installed version as a folder named by its number, and marks one it retired.
    const install = (v: string, retired = false) => {
      fs.mkdirSync(path.join(cache, v, 'engine'), { recursive: true });
      fs.writeFileSync(path.join(cache, v, 'engine', 'cli.ts'), '');
      if (retired) fs.writeFileSync(path.join(cache, v, '.orphaned_at'), '1765000000000');
    };
    install('0.9.0', true);
    install('0.18.0');
    assert.equal(newerEngine(path.join(cache, '0.18.0'), '0.18.0'), '', 'nothing newer is installed');
    install('0.19.9');
    install('0.19.10');
    install('0.20.0', true);
    fs.mkdirSync(path.join(cache, 'notes'));
    // Versions compare by number, and a retired one is never offered.
    const line = newerEngine(path.join(cache, '0.18.0'), '0.18.0');
    assert.match(line, /^A newer Know Fu is installed: 0\.19\.10, and this session runs 0\.18\.0\. Use it from a shell with node "[^"]*\/0\.19\.10\/engine\/cli\.ts" <command>; the tools here stay on 0\.18\.0 until the session restarts\.$/);
    // A source checkout, or Codex's copy, isn't kept by version, so nothing is said there.
    assert.equal(newerEngine(PLUGIN), '');
    // From a copy kept by version, status and check say it, whatever version the copy's manifest gives.
    fs.cpSync(PLUGIN, path.join(cache, '1.0.0'), { recursive: true });
    install('99.0.0');
    for (const command of ['status', 'check']) {
      const run = spawnSync(process.execPath, [path.join(cache, '1.0.0', 'engine', 'cli.ts'), command], { encoding: 'utf8', env: { ...process.env, KNOW_FU_CONFIG: fx.config, KB_PROJECT: path.join(fx.dir, 'elsewhere') } });
      assert.match(run.stdout, /^A newer Know Fu is installed: 99\.0\.0, and this session runs /m, `${command}: ${run.stderr}`);
    }
  } finally {
    fs.rmSync(cache, { recursive: true, force: true });
    fx.cleanup();
  }
});

test("a new library's AGENTS.md asks the owner to type the skill's command, since only the owner can invoke it", () => {
  const fx = freshLibrary();
  try {
    const text = fs.readFileSync(path.join(fx.root, 'AGENTS.md'), 'utf8');
    assert.match(text, /only the owner can invoke it\. If it isn't loaded in this session, ask the owner to type `\/know-fu:know-fu` \(Claude Code\) or `\$know-fu` \(Codex\) before any work here\./);
    assert.doesNotMatch(text, /Invoke the Know Fu skill/);
  } finally {
    fx.cleanup();
  }
});

test('tool descriptions stay small: they are in context for every chat that uses Know Fu', () => {
  const size = JSON.stringify(TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }))).length;
  assert.ok(size < 9000, `tool definitions are ${size} characters`);
});

function gate(mode: string, event: object, env: Record<string, string>) {
  return spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'gate.mjs'), mode], { input: JSON.stringify(event), env: { ...process.env, ...env }, encoding: 'utf8' });
}

test('the gate keeps tools closed until the user invokes the skill, or the project is pinned', async () => {
  const fx = await builtLibrary();
  try {
    const project = path.join(fx.dir, 'strategy-lab');
    fs.mkdirSync(project);
    const env = { KNOW_FU_CONFIG: fx.config, CLAUDE_PROJECT_DIR: project };
    const session = `gate-test-${process.pid}-${Date.now()}`;
    const denied = gate('tool', { session_id: session, cwd: project }, env);
    assert.equal(JSON.parse(denied.stdout).hookSpecificOutput.permissionDecision, 'deny');
    // An ordinary prompt doesn't open it, and neither does a path or a link that holds the name.
    gate('prompt', { session_id: session, prompt: 'tell me about the library' }, env);
    gate('prompt', { session_id: session, prompt: 'look in plugin/skills/know-fu/references, ~/.know-fu/config.json and github.com/someone/know-fu' }, env);
    gate('prompt', { session_id: session, prompt: 'is /know-fu-old or /know-fu:setup a command?' }, env);
    const closed = gate('tool', { session_id: session, cwd: project }, env).stdout;
    assert.match(closed, /deny/);
    // The reason says what to do, so a denied agent doesn't go round the tools to the files.
    assert.match(closed, /anywhere in a message/);
    assert.match(closed, /Don't read the library's files directly/);
    // The typed command opens it at the start of a message...
    gate('prompt', { session_id: session, prompt: '/know-fu:know-fu what does the library say about holds?' }, env);
    assert.equal(gate('tool', { session_id: session, cwd: project }, env).stdout, '');
    // ...and in the middle or at the end of one, in either spelling.
    for (const [i, prompt] of ['Read the research in the /know-fu:know-fu library and reassess my kiln log', 'What does the library say about holds? Use /know-fu.', 'plan the firing\n\n/know-fu:know-fu'].entries()) {
      const mid = `${session}-mid-${i}`;
      assert.match(gate('tool', { session_id: mid, cwd: project }, env).stdout, /deny/);
      gate('prompt', { session_id: mid, prompt }, env);
      assert.equal(gate('tool', { session_id: mid, cwd: project }, env).stdout, '', prompt);
    }
    // A pinned project is open from the first call, however the folder is spelled.
    process.env.KB_PROJECT = project;
    await runTool('kf_pin', { topic: 'wood-firing' });
    const other = `gate-test-pinned-${process.pid}-${Date.now()}`;
    assert.equal(gate('tool', { session_id: other, cwd: project }, { ...env, CLAUDE_PROJECT_DIR: project.replace(/\\/g, '/') }).stdout, '');
    // Somewhere unpinned stays closed, and deliberate_use false opens everything.
    const elsewhere = path.join(fx.dir, 'elsewhere');
    fs.mkdirSync(elsewhere);
    const third = `gate-test-elsewhere-${process.pid}-${Date.now()}`;
    assert.match(gate('tool', { session_id: third, cwd: elsewhere }, { ...env, CLAUDE_PROJECT_DIR: elsewhere }).stdout, /deny/);
    const config = JSON.parse(fs.readFileSync(fx.config, 'utf8'));
    fs.writeFileSync(fx.config, JSON.stringify({ ...config, deliberate_use: false }));
    assert.equal(gate('tool', { session_id: `${third}-b`, cwd: elsewhere }, { ...env, CLAUDE_PROJECT_DIR: elsewhere }).stdout, '');
  } finally {
    fx.cleanup();
  }
});

test('a pinned project starts its sessions with the topic\'s principles; other projects get nothing', async () => {
  const fx = await builtLibrary();
  try {
    checkLibrary(fx.root, { fix: true });
    const project = path.join(fx.dir, 'kiln-controller');
    fs.mkdirSync(project);
    const run = (dir: string) =>
      spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'session.mjs')], { input: JSON.stringify({ session_id: 's', cwd: dir, source: 'startup' }), env: { ...process.env, KNOW_FU_CONFIG: fx.config, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' });
    assert.equal(run(project).stdout, '');
    process.env.KB_PROJECT = project;
    await runTool('kf_pin', { topic: 'ceramics/wood-firing' });
    const out = JSON.parse(run(project).stdout).hookSpecificOutput;
    assert.equal(out.hookEventName, 'SessionStart');
    assert.match(out.additionalContext, /\*\*Heat work matures ware\.\*\* Ware matures by temperature held over time/);
    assert.match(out.additionalContext, /kf_brief/);
    assert.ok(out.additionalContext.length < 9600);
    // A broken config never blocks a session from starting.
    fs.writeFileSync(fx.config, '{ not json');
    const broken = run(project);
    assert.equal(broken.status, 0);
    assert.equal(broken.stdout, '');
  } finally {
    fx.cleanup();
  }
});

test('the command line runs the same tools', async () => {
  const fx = await builtLibrary();
  try {
    const cli = (...args: string[]) => spawnSync(process.execPath, [path.join(ENGINE, 'cli.ts'), ...args], { env: { ...process.env, KNOW_FU_CONFIG: fx.config, KB_PROJECT: fx.root }, encoding: 'utf8' });
    const check = cli('check');
    assert.match(check.stdout, /No errors\./);
    assert.match(cli('recall', 'when do I start body reduction', '--topic', 'wood-firing').stdout, /cone 010/);
    assert.match(cli('read', 'WKH', 's.2').stdout, /Hold the kiln for forty minutes/);
    assert.match(cli('new', 'ceramics/glazes', '--title', 'Glazes').stdout, /Created knowledge\/ceramics\/glazes\/TOPIC\.md/);
    const bad = cli('read', 'nothing-here-at-all');
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /NOT_FOUND/);
    assert.match(cli('status').stdout, /1 domains, 2 topics/);
  } finally {
    fx.cleanup();
  }
});

test('the Codex installer copies the plugin and lists it in the personal marketplace, keeping other entries', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-codex-home-'));
  try {
    const marketplace = path.join(home, '.agents', 'plugins', 'marketplace.json');
    fs.mkdirSync(path.dirname(marketplace), { recursive: true });
    fs.writeFileSync(marketplace, JSON.stringify({ name: 'personal', plugins: [{ name: 'other', source: { source: 'local', path: './plugins/other' } }] }));
    const install = () => spawnSync(process.execPath, [path.join(PLUGIN, '..', 'scripts', 'install-codex.mjs'), '--no-register'], { env: { ...process.env, USERPROFILE: home, HOME: home }, encoding: 'utf8' });
    const first = install();
    assert.equal(first.status, 0, first.stderr);
    const launch = JSON.parse(fs.readFileSync(path.join(home, 'plugins', 'know-fu', '.mcp.json'), 'utf8'));
    assert.equal(launch.mcpServers['know-fu'].args[0], path.join(home, 'plugins', 'know-fu', 'scripts', 'launch.mjs'));
    const listed = JSON.parse(fs.readFileSync(marketplace, 'utf8'));
    assert.deepEqual(listed.plugins.map((p: { name: string }) => p.name), ['other', 'know-fu']);
    assert.equal(listed.plugins[1].source.path, './plugins/know-fu');
    const second = install();
    assert.equal(second.status, 0, second.stderr);
    assert.match(second.stdout, /already listed/);
    assert.equal(JSON.parse(fs.readFileSync(marketplace, 'utf8')).plugins.length, 2);
    assert.ok(fs.existsSync(path.join(home, '.know-fu', 'codex-plugin-previous', 'scripts', 'launch.mjs')));
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
