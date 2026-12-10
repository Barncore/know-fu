// Writes the Claude Code agent definitions in plugin/agents/ from the role files in the skill's references/roles/.
// The role file is the one text: Codex reads it by path, and on Claude Code it becomes the agent's own instructions,
// which a compaction doesn't summarise away. check-release.mjs refuses a commit where the two differ.
//   node scripts/sync-agents.mjs          write the agent files
//   node scripts/sync-agents.mjs --check  exit 1 and name the files that differ, writing nothing
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const READ_TOOLS = ['kf_read', 'kf_recall', 'kf_brief', 'kf_check'].map(t => `mcp__plugin_know-fu_know-fu__${t}`);
const TOOLS = ['Read', 'Grep', 'Glob', 'Bash', 'Write', 'Edit', ...READ_TOOLS].join(', ');

export const AGENTS = [
  { name: 'kf-reader', role: 'reader.md', description: 'Reads one stretch of a source for a Know Fu ingest and writes reading notes the lead plans from, and for a study its case note. Dispatched by the lead of an ingest in the library\'s home session, with a dispatch file naming the stretch and the notes file.' },
  { name: 'kf-writer', role: 'writer.md', description: 'Writes the principle files and notes a Know Fu ingest\'s plan gives it, from the source and the reading notes. Dispatched by the lead of an ingest, with a dispatch file naming its plan entries and where to write.' },
  { name: 'kf-checker', role: 'fresh-reader.md', description: 'Checks what a Know Fu ingest wrote as a reader who wasn\'t there: decides cases from the compiled pages blind, then compares the pages with their sources. Dispatched by the lead before a commit, with a dispatch file naming the pages, sources and cases.' },
];

/** The agent files as they should be, keyed by path relative to the repository root. */
export function agentFiles(read = (rel) => fs.readFileSync(path.join(app, rel), 'utf8')) {
  const out = new Map();
  for (const a of AGENTS) {
    const body = read(`plugin/skills/know-fu/references/roles/${a.role}`).replace(/\r\n/g, '\n');
    const head = ['---', `# Written by scripts/sync-agents.mjs from references/roles/${a.role}. Edit that file, then run the script.`, `name: ${a.name}`, `description: ${JSON.stringify(a.description)}`, `tools: ${TOOLS}`, 'model: inherit', '---', '', ''].join('\n');
    out.set(`plugin/agents/${a.name}.md`, head + body);
  }
  return out;
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const differ = [];
  for (const [rel, content] of agentFiles()) {
    const file = path.join(app, rel);
    const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : null;
    if (now === content) continue;
    differ.push(rel);
    if (!check) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
    }
  }
  if (check && differ.length) {
    console.error(`These agent files differ from their role files: ${differ.join(', ')}. Run node scripts/sync-agents.mjs.`);
    process.exit(1);
  }
  console.log(differ.length ? `${check ? 'Differ' : 'Wrote'}: ${differ.join(', ')}` : 'Agent files match their role files.');
}
