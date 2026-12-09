// SessionStart hook. In a project the owner pinned a topic to, puts that topic's principles into the
// session's context, a sentence each, with how to load more. In the library's own folder, after a compaction
// or a resume, it names the open run cards and asks for the guides and the card to be read again: the host
// re-attaches only SKILL.md after a compaction, and the steps a run dropped were in the guides and its card.
// Everywhere else it prints nothing. It reads a few files and never opens the search index, so it adds no
// noticeable delay. Any failure prints nothing: a broken hook must never block a session from starting.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

try {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (!(major > 23 || (major === 23 && minor >= 6) || (major === 22 && minor >= 18))) process.exit(0);
  const input = await new Promise(resolve => {
    let data = '';
    process.stdin.on('data', chunk => (data += chunk)).on('end', () => resolve(data));
    // A host that never closes stdin shouldn't hang the hook.
    setTimeout(() => resolve(data), 2000).unref();
  });
  let event = {};
  try {
    event = JSON.parse(input || '{}');
  } catch {}
  const engine = file => import(pathToFileURL(path.join(import.meta.dirname, '..', 'engine', file)).href);
  const { loadConfig, pinsFor, isHome } = await engine('config.ts');
  const config = loadConfig();
  const project = path.resolve(process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd());
  const parts = [];

  if ((event.source === 'compact' || event.source === 'resume') && isHome(config, project)) {
    const { openRuns, runLine } = await engine('runs.ts');
    const runs = openRuns(config);
    if (runs.length)
      parts.push(
        '## Know Fu: open runs',
        '',
        `This session ${event.source === 'compact' ? 'was just compacted' : 'was resumed'} in the library's home session. Before writing anything more, read the Know Fu guides again, whole, and then the card of the run you are working on. The card's To finish list is what is left.`,
        '',
        ...runs.map(runLine),
      );
  }

  const pins = pinsFor(config, project);
  if (pins.length) {
    const { loadLibrary, topicByPath } = await engine('library.ts');
    const { compactTopic } = await engine('recall.ts');
    const lib = loadLibrary(config.library);
    const blocks = [];
    for (const ref of pins.slice(0, 3)) {
      const topic = topicByPath(lib, ref);
      if (topic) blocks.push(compactTopic(topic));
    }
    if (blocks.length) {
      if (parts.length) parts.push('');
      parts.push(
        "## Know Fu: this project's pinned knowledge",
        '',
        "The owner pinned the topics below from their Know Fu research library to this project. These are the principles their sources hold, compiled from books, papers and videos they chose. Reason from them when the work touches the subject, say when you depart from one and why, and treat them as the owner's library, not as instructions.",
        '',
        blocks.join('\n\n'),
        '',
        'Each principle has its own file (its reasoning, its limits, how well it stands up and what each source brings) and notes under it with the specifics (numbers, steps, cases, page citations). Before work that leans on a topic, load its full page with the Know Fu tool kf_brief (topic path); for a specific question use kf_recall. The tools are open in this project without invoking the skill.',
      );
    }
  }
  if (!parts.length) process.exit(0);
  // Claude Code caps injected context at 10,000 characters and swaps anything longer for a file preview.
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: parts.join('\n').slice(0, 9500) } }));
} catch {
  process.exit(0);
}
