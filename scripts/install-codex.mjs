// Installs the plugin for Codex:
// 1. copies this checkout's plugin folder to Codex's personal plugin folder (default ~/plugins/know-fu)
//    and writes the machine-local .mcp.json that starts the engine from that copy;
// 2. lists it in Codex's personal marketplace (~/.agents/plugins/marketplace.json), keeping other entries;
// 3. registers it with `codex plugin add know-fu@personal` when it can find the codex command.
// The copy it replaces moves to ~/.know-fu/codex-plugin-previous. Nothing in this checkout changes.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: { target: { type: 'string' }, backup: { type: 'string' }, 'no-register': { type: 'boolean' }, help: { type: 'boolean' } },
});
if (values.help) {
  console.log('Usage: node scripts/install-codex.mjs [--target DIR] [--backup DIR] [--no-register]');
  process.exit(0);
}
const home = os.homedir();
const stage = path.resolve(import.meta.dirname, '..', 'plugin');
const target = path.resolve(values.target ?? path.join(home, 'plugins', 'know-fu'));
const backup = path.resolve(values.backup ?? path.join(home, '.know-fu', 'codex-plugin-previous'));
const exists = p => fs.stat(p).then(() => true, () => false);

// Build the new copy beside the target and swap it in, so a failed copy leaves the old install working.
const fresh = `${target}.installing`;
await fs.rm(fresh, { recursive: true, force: true });
await fs.cp(stage, fresh, { recursive: true, filter: source => path.basename(source) !== '.mcp.json' });
// Codex runs a plugin from its own cache and doesn't fill in a plugin-folder placeholder, so the launch
// names the launcher in the installed copy by its full path.
const launch = { mcpServers: { 'know-fu': { command: process.execPath, args: [path.join(target, 'scripts', 'launch.mjs')], env: { KB_ACTOR: 'codex' } } } };
await fs.writeFile(path.join(fresh, '.mcp.json'), JSON.stringify(launch, null, 2) + '\n');
let previous = null;
if (await exists(target)) {
  await fs.rm(backup, { recursive: true, force: true });
  await fs.mkdir(path.dirname(backup), { recursive: true });
  await fs.cp(target, backup, { recursive: true });
  await fs.rm(target, { recursive: true, force: true });
  previous = backup;
}
await fs.mkdir(path.dirname(target), { recursive: true });
await fs.rename(fresh, target);

// Codex's personal marketplace is ~/.agents/plugins/marketplace.json, and its paths are relative to the home folder.
const marketplace = path.join(home, '.agents', 'plugins', 'marketplace.json');
const relative = path.relative(home, target);
let listed = null;
if (relative.startsWith('..') || path.isAbsolute(relative)) {
  listed = `not listed: ${target} is outside the home folder, so add it to ${marketplace} by hand`;
} else {
  const entryPath = './' + relative.split(path.sep).join('/');
  const file = (await exists(marketplace)) ? JSON.parse(await fs.readFile(marketplace, 'utf8')) : { name: 'personal', interface: { displayName: 'Personal' }, plugins: [] };
  file.plugins ??= [];
  const entry = file.plugins.find(p => p.name === 'know-fu');
  if (entry?.source?.path === entryPath) listed = `already listed in ${marketplace}`;
  else {
    const fields = { name: 'know-fu', source: { source: 'local', path: entryPath }, policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' }, category: 'Productivity' };
    if (entry) Object.assign(entry, fields);
    else file.plugins.push(fields);
    await fs.mkdir(path.dirname(marketplace), { recursive: true });
    await fs.writeFile(marketplace, JSON.stringify(file, null, 2) + '\n');
    listed = `listed in ${marketplace}`;
  }
}

// The desktop app doesn't put codex on PATH; on Windows it keeps a copy in its own folder.
function findCodex() {
  const onPath = spawnSync('codex --version', { shell: true, encoding: 'utf8' });
  if (onPath.status === 0) return 'codex';
  const codexHome = process.env.CODEX_HOME || path.join(home, '.codex');
  for (const candidate of [path.join(codexHome, '.sandbox-bin', 'codex.exe'), path.join(codexHome, '.sandbox-bin', 'codex')]) {
    if (spawnSync(candidate, ['--version'], { encoding: 'utf8' }).status === 0) return candidate;
  }
  return null;
}
let registered = 'skipped (--no-register)';
if (!values['no-register']) {
  const codex = findCodex();
  if (!codex) registered = 'codex command not found: run `codex plugin add know-fu@personal` yourself, or install the plugin from the Personal marketplace in the app';
  else {
    const add = codex === 'codex'
      ? spawnSync('codex plugin add know-fu@personal', { shell: true, encoding: 'utf8' })
      : spawnSync(codex, ['plugin', 'add', 'know-fu@personal'], { encoding: 'utf8' });
    registered = add.status === 0 ? 'registered with codex plugin add know-fu@personal' : `codex plugin add failed: ${(add.stderr || add.stdout).trim().split('\n').pop()}`;
  }
}
console.log(JSON.stringify({ plugin: target, previous, marketplace: listed, codex: registered, next: 'restart Codex' }, null, 2));
