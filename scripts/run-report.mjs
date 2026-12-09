// Run report: what one Claude Code session and its subagents spent, and where it went.
// A developer's tool for measuring an ingest after it ends. No agent sees these numbers during an ingest,
// because a number that describes the work becomes a number to hit.
//
// Usage: node scripts/run-report.mjs <session id, or a prefix of one, or a .jsonl path>
//          [--projects <dir>]   where Claude Code keeps transcripts (default ~/.claude/projects)
//          [--library <path>]   the library folder (default: the session's working folder)
//          [--idle <minutes>]   a gap counted as idle (default 30)
//          [--exclude <regex>]  leave out subagents whose description matches
//          [--json]             print the measurements as JSON instead of a report
//
// Reads Claude Code transcripts only, and writes nothing. Weighted spend is fresh input + output x5 + cache write x1.6
// + cache read x0.1, the API price ratios. It ranks where spend went; it is not a plan's usage formula.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(name);
  if (i < 0) return fallback;
  const value = argv[i + 1];
  argv.splice(i, 2);
  return value;
};
const flag = (name) => {
  const i = argv.indexOf(name);
  if (i >= 0) argv.splice(i, 1);
  return i >= 0;
};
const projectsDir = option('--projects', path.join(os.homedir(), '.claude', 'projects'));
const libraryOption = option('--library', null);
const idleMinutes = Number(option('--idle', '30'));
const exclude = option('--exclude', null);
const asJson = flag('--json');
const target = argv[0];
if (!target) {
  console.error('Usage: node scripts/run-report.mjs <session id or .jsonl path> [--projects <dir>] [--library <path>] [--idle <minutes>] [--exclude <regex>] [--json]');
  process.exit(2);
}

const WEIGHT = { fresh: 1, out: 5, write: 1.6, read: 0.1 };
const SCRIPT = /\.(mjs|cjs|js|ts|py|ps1|sh|bat)$/i;
const GUIDE = /(references\/(ingest|format|video|use)\.md|skills\/know-fu\/skill\.md)$/i;
const ROLE = /references\/roles\/[^/]+\.md$/i;
const BRIEF = /brief[^/]*\.md$/i;
const RUN = /(^|\/)(run|resume)\.md$/i;
const norm = (p) => String(p ?? '').replace(/\\/g, '/');
const weighted = (x) => x.fresh * WEIGHT.fresh + x.out * WEIGHT.out + x.write * WEIGHT.write + x.read * WEIGHT.read;
const M = (n) => (n / 1e6).toFixed(1) + 'M';
const K = (n) => Math.round(n / 1000) + 'k';
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%';
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b.type === 'text' ? b.text : '')).join(' ') : '');

function findTranscript(arg) {
  if (arg.endsWith('.jsonl')) {
    if (!fs.existsSync(arg)) throw Error(`No such transcript: ${arg}`);
    return path.resolve(arg);
  }
  const dirs = [projectsDir, ...fs.readdirSync(projectsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(projectsDir, d.name))];
  const hits = [];
  for (const dir of dirs) for (const f of fs.readdirSync(dir)) if (f.endsWith('.jsonl') && f.startsWith(arg)) hits.push(path.join(dir, f));
  if (!hits.length) throw Error(`No transcript starting with ${arg} under ${projectsDir}`);
  if (hits.length > 1) throw Error(`${arg} matches ${hits.length} transcripts; give more of the id:\n${hits.join('\n')}`);
  return hits[0];
}

// A subagent's role. A Know Fu role agent says it in its type; older runs only say it in the dispatch's description,
// and those patterns are the ones the December 2026 runs used (run codes first: R, W-, C-, F-, I-).
function role(meta) {
  const type = String(meta.agentType ?? '');
  if (/kf-reader/.test(type)) return 'read';
  if (/kf-writer/.test(type)) return 'write';
  if (/kf-checker/.test(type)) return 'check';
  const d = String(meta.description ?? '');
  if (/^w-|^w\d|^writer/i.test(d)) return 'write';
  if (/^c-/i.test(d)) return 'check';
  if (/^r\d|^reader/i.test(d)) return 'read';
  if (/^i-\d/i.test(d)) return 'integrate';
  const s = d.toLowerCase();
  if (/fresh|check|verif|absence|audit/.test(s)) return 'check';
  if (/^f-|fix/.test(s)) return 'fix';
  if (/integrat|^i-|connect|closing/.test(s)) return 'integrate';
  if (/writ|compile|draft/.test(s)) return 'write';
  if (/read/.test(s)) return 'read';
  if (/chart|frame|picture|exhibit|keep/.test(s)) return 'pictures';
  return 'other';
}

// What a tool call reads again, when it is one of the files that carry the rules: a guide, a brief, a role file, a run file.
function rereadKind(b) {
  const i = b.input ?? {};
  if (b.name === 'Read') {
    const p = norm(i.file_path);
    if (ROLE.test(p)) return 'role';
    if (GUIDE.test(p)) return 'guide';
    if (BRIEF.test(p)) return 'brief';
    if (RUN.test(p)) return 'run';
    return null;
  }
  if (b.name === 'Bash' || b.name === 'PowerShell') {
    // A whole file printed is a reread. A `sed -n` range, a `head` or a grep piped to one is a look at part of it.
    const cmd = norm(i.command);
    const kindOf = (s) => (/roles\/[^ "']+\.md/i.test(s) ? 'role' : /brief[^ "'/]*\.md/i.test(s) ? 'brief' : /(ingest|format|video|use|skill)\.md/i.test(s) ? 'guide' : /(^|[ "'/])(run|resume)\.md/i.test(s) ? 'run' : null);
    const whole = /(?:^|[;&|]\s*|\bcd\s[^;&|]*(?:&&|;)\s*)(?:cat|type|Get-Content)\s+([^|;&>]+)/i.exec(cmd);
    if (whole && kindOf(whole[1])) return kindOf(whole[1]);
    if (/\b(cat|head|sed|Get-Content|type)\b/.test(cmd) && kindOf(cmd)) return kindOf(cmd) + '-part';
    return null;
  }
  if (/kf_read$/.test(b.name) && /guide:/.test(JSON.stringify(i))) return 'guide';
  return null;
}

function limitKind(text) {
  if (/5-hour limit/i.test(text)) return '5-hour limit';
  if (/weekly limit/i.test(text)) return 'weekly limit';
  if (/\b529\b|overloaded/i.test(text)) return 'overloaded (529)';
  return 'other API error';
}

// One transcript, the lead's or a subagent's. `isWrite` decides which writes end the window after a compaction:
// library writes for the lead, any write for a subagent (the scan's definitions).
async function parse(file, { lead }) {
  const a = {
    turns: 0, out: 0, fresh: 0, read: 0, write: 0, peak: 0, firstCtx: 0, ctxSum: 0,
    toolCounts: {}, turnTools: [], compactions: [], scripts: [], stops: [], retries: 0, times: [],
    start: null, end: null, cwd: null, ownerMsgs: 0, interrupts: 0,
  };
  const seen = new Map();
  let current = null;
  const libraryWrite = (p) => {
    const q = norm(p).toLowerCase();
    return (a.library && q.startsWith(a.library)) || q.startsWith('knowledge/') || q.startsWith('sources/');
  };
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (!a.cwd && o.cwd) {
      a.cwd = o.cwd;
      if (lead) a.library = norm(libraryOption ?? o.cwd).toLowerCase().replace(/\/?$/, '/');
    }
    if (o.timestamp && (o.type === 'assistant' || o.type === 'user' || o.type === 'system')) {
      a.start ??= o.timestamp;
      a.end = o.timestamp;
      a.times.push(Date.parse(o.timestamp));
    }
    if (o.type === 'system' && o.subtype === 'compact_boundary') {
      const cm = o.compactMetadata ?? {};
      current = { at: o.timestamp, trigger: cm.trigger, pre: cm.preTokens, post: cm.postTokens, readBeforeWrite: new Set(), writes: 0 };
      a.compactions.push(current);
      continue;
    }
    if (o.type === 'system' && o.subtype === 'api_error') { a.retries++; continue; }
    if (lead && o.type === 'user' && !o.isMeta && !o.isCompactSummary) {
      const c = o.message?.content;
      if (Array.isArray(c) && c.some((b) => b.type === 'tool_result')) continue;
      const txt = textOf(c).trim();
      if (!txt) continue;
      if (/^\[Request interrupted/.test(txt)) { a.interrupts++; continue; }
      const tag = txt.match(/^<([a-z-]+)/);
      if (tag && ['task-notification', 'side-sessions-event', 'ci-monitor-event', 'system-reminder', 'local-command-stdout', 'command-name'].includes(tag[1])) continue;
      a.ownerMsgs++;
      continue;
    }
    if (o.type !== 'assistant') continue;
    const msg = o.message ?? {};
    if (o.isApiErrorMessage) a.stops.push({ at: o.timestamp, kind: limitKind(textOf(msg.content)) });
    let turn = seen.get(msg.id);
    if (!turn) {
      const u = msg.usage ?? {};
      const part = { fresh: u.input_tokens ?? 0, out: u.output_tokens ?? 0, write: u.cache_creation_input_tokens ?? 0, read: u.cache_read_input_tokens ?? 0 };
      const ctx = part.fresh + part.write + part.read;
      a.turns++;
      a.fresh += part.fresh; a.out += part.out; a.write += part.write; a.read += part.read;
      a.ctxSum += ctx;
      if (ctx > a.peak) a.peak = ctx;
      if (!a.firstCtx) a.firstCtx = ctx;
      turn = { cost: weighted(part), tools: [] };
      seen.set(msg.id, turn);
      a.turnTools.push(turn);
    }
    for (const b of msg.content ?? []) {
      if (b.type !== 'tool_use') continue;
      const name = b.name.replace(/^mcp__plugin_know-fu_know-fu__/, '');
      a.toolCounts[name] = (a.toolCounts[name] ?? 0) + 1;
      turn.tools.push(name);
      const i = b.input ?? {};
      const isWrite = b.name === 'Write' || b.name === 'Edit' || b.name === 'MultiEdit';
      if (b.name === 'Write' && SCRIPT.test(norm(i.file_path))) a.scripts.push({ path: norm(i.file_path), chars: String(i.content ?? '').length, at: o.timestamp });
      // Compare by time: a continuation file keeps messages from before a compaction after its boundary.
      if (!current) continue;
      const kind = rereadKind(b);
      if (kind && o.timestamp >= current.at && current.writes === 0) current.readBeforeWrite.add(kind);
      if (isWrite && o.timestamp > current.at && (!lead || libraryWrite(i.file_path))) current.writes++;
    }
  }
  for (const c of a.compactions) c.readBeforeWrite = [...c.readBeforeWrite];
  return a;
}

const leadFile = findTranscript(target);
const sessionId = path.basename(leadFile, '.jsonl');
const lead = await parse(leadFile, { lead: true });
const subDir = path.join(path.dirname(leadFile), sessionId, 'subagents');
const subs = [];
if (fs.existsSync(subDir)) {
  for (const f of fs.readdirSync(subDir).filter((x) => x.endsWith('.jsonl')).sort()) {
    const metaFile = path.join(subDir, f.replace(/\.jsonl$/, '.meta.json'));
    const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
    if (exclude && new RegExp(exclude, 'i').test(meta.description ?? '')) continue;
    const s = await parse(path.join(subDir, f), { lead: false });
    Object.assign(s, { id: f.replace(/^agent-|\.jsonl$/g, ''), description: meta.description ?? '', type: meta.agentType ?? '', model: meta.pickedEffortModel ?? meta.model ?? '', effort: meta.effort ?? '', finished: meta.finished, role: role(meta) });
    subs.push(s);
  }
}

// Spend.
const sumParts = (xs) => xs.reduce((t, x) => ({ fresh: t.fresh + x.fresh, out: t.out + x.out, write: t.write + x.write, read: t.read + x.read }), { fresh: 0, out: 0, write: 0, read: 0 });
const subParts = sumParts(subs);
const allParts = sumParts([lead, ...subs]);
const leadSpend = weighted(lead);
const subSpend = weighted(subParts);
const allSpend = leadSpend + subSpend;
const kinds = (p) => ({ 'cache read': p.read * WEIGHT.read, 'cache write': p.write * WEIGHT.write, output: p.out * WEIGHT.out, 'fresh input': p.fresh * WEIGHT.fresh });

const roles = {};
for (const s of subs) {
  const r = (roles[s.role] ??= { agents: 0, spend: 0, turns: 0, first: 0, peak: 0, compacted: 0 });
  r.agents++; r.spend += weighted(s); r.turns += s.turns; r.first += s.firstCtx; r.peak += s.peak; if (s.compactions.length) r.compacted++;
}

// Calls by tool, with the spend of the turns they sit in (a turn's cost split evenly across its calls).
const toolTable = (agents) => {
  const t = {};
  for (const a of agents)
    for (const turn of a.turnTools) {
      const names = turn.tools.length ? turn.tools : ['(no tool call)'];
      for (const n of names) {
        const row = (t[n] ??= { calls: 0, spend: 0 });
        if (turn.tools.length) row.calls++;
        row.spend += turn.cost / names.length;
      }
    }
  return t;
};
const subTools = toolTable(subs);
const leadTools = toolTable([lead]);

// Compactions and rereads.
const leadComp = lead.compactions.filter((c) => c.writes > 0);
const subComp = subs.flatMap((s) => s.compactions.map((c) => ({ ...c, agent: s.id })));
const subCompW = subComp.filter((c) => c.writes > 0);
const has = (c, ...kinds) => kinds.some((k) => c.readBeforeWrite.includes(k));
const part = (...kinds) => kinds.flatMap((k) => [k, k + '-part']);

// Stops and idle time, across the lead and every subagent.
const times = [lead, ...subs].flatMap((a) => a.times).sort((x, y) => x - y);
const stops = [...lead.stops.map((s) => ({ ...s, who: 'lead' })), ...subs.flatMap((a) => a.stops.map((s) => ({ ...s, who: a.description || a.id })))].sort((x, y) => x.at.localeCompare(y.at));
const gaps = [];
for (let i = 1; i < times.length; i++) {
  const gap = times[i] - times[i - 1];
  if (gap < idleMinutes * 60000) continue;
  const from = times[i - 1];
  const cause = stops.find((s) => Date.parse(s.at) >= from - 15 * 60000 && Date.parse(s.at) <= from + 60000);
  const last = gaps.at(-1);
  // A resume timer that wakes into the same limit makes a minute of activity; count the stop as one gap.
  if (last && from - Date.parse(last.to) < 3 * 60000) {
    last.to = new Date(times[i]).toISOString();
    last.hours = (times[i] - Date.parse(last.from)) / 3600000;
    last.wakes++;
    continue;
  }
  gaps.push({ from: new Date(from).toISOString(), to: new Date(times[i]).toISOString(), hours: gap / 3600000, after: cause ? cause.kind : 'no stop message', wakes: 0 });
}
const wallHours = times.length ? (times.at(-1) - times[0]) / 3600000 : 0;
const idleHours = gaps.reduce((t, g) => t + g.hours, 0);

const result = {
  session: sessionId, transcript: leadFile, library: lead.library, start: lead.start, end: times.length ? new Date(times.at(-1)).toISOString() : lead.end,
  spend: { all: allSpend, lead: leadSpend, subagents: subSpend, subagentKinds: kinds(subParts), allKinds: kinds(allParts) },
  lead: { turns: lead.turns, peak: lead.peak, out: lead.out, cacheRead: lead.read, cacheWrite: lead.write, meanCtx: lead.turns ? lead.ctxSum / lead.turns : 0, compactions: lead.compactions, ownerMsgs: lead.ownerMsgs, interrupts: lead.interrupts, toolCounts: lead.toolCounts, scripts: lead.scripts.length },
  subagents: subs.map((s) => ({ id: s.id, description: s.description, type: s.type, role: s.role, model: s.model, effort: s.effort, finished: s.finished, turns: s.turns, firstCtx: s.firstCtx, peak: s.peak, meanCtx: s.turns ? s.ctxSum / s.turns : 0, out: s.out, cacheRead: s.read, cacheWrite: s.write, spend: weighted(s), compactions: s.compactions, scripts: s.scripts, stops: s.stops })),
  roles, subTools, leadTools,
  rereads: {
    lead: { compactions: lead.compactions.length, followedByLibraryWrites: leadComp.length, guideBeforeWrite: leadComp.filter((c) => has(c, 'guide')).length, guideOrPartBeforeWrite: leadComp.filter((c) => has(c, ...part('guide'))).length, anyBeforeWrite: leadComp.filter((c) => has(c, ...part('guide', 'brief', 'role', 'run'))).length },
    subagents: { agentsCompacted: subs.filter((s) => s.compactions.length).length, compactions: subComp.length, followedByWrites: subCompW.length, briefOrGuideBeforeWrite: subCompW.filter((c) => has(c, 'brief', 'guide', 'role')).length, briefOrGuideOrPartBeforeWrite: subCompW.filter((c) => has(c, ...part('brief', 'guide', 'role'))).length, anyBeforeWrite: subCompW.filter((c) => has(c, ...part('guide', 'brief', 'role', 'run'))).length },
  },
  stops, idle: { thresholdMinutes: idleMinutes, wallHours, idleHours, gaps },
};

if (asJson) {
  console.log(JSON.stringify(result, null, 1));
  process.exit(0);
}

const out = [];
const p = (s = '') => out.push(s);
const subTurns = subs.reduce((t, s) => t + s.turns, 0);
const subCtx = subs.reduce((t, s) => t + s.ctxSum, 0);
p(`# Run report: ${sessionId}`);
p();
p(`${result.start} to ${result.end}, ${wallHours.toFixed(1)} hours. Library: ${lead.library ?? 'unknown'}. The lead and ${subs.length} subagents${exclude ? ` (leaving out descriptions matching /${exclude}/)` : ''}.`);
p();
p('## Spend');
p();
p('Weighted: fresh input x1, output x5, cache write x1.6, cache read x0.1.');
p();
p('| | weighted | share | turns | mean context a turn | peak context | output | cache read |');
p('|---|---|---|---|---|---|---|---|');
p(`| lead | ${M(leadSpend)} | ${pct(leadSpend, allSpend)} | ${lead.turns} | ${K(lead.turns ? lead.ctxSum / lead.turns : 0)} | ${K(lead.peak)} | ${K(lead.out)} | ${M(lead.read)} |`);
p(`| subagents | ${M(subSpend)} | ${pct(subSpend, allSpend)} | ${subTurns} | ${K(subTurns ? subCtx / subTurns : 0)} | ${K(Math.max(0, ...subs.map((s) => s.peak)))} | ${K(subParts.out)} | ${M(subParts.read)} |`);
p(`| all | ${M(allSpend)} | 100% | ${lead.turns + subTurns} | | | ${K(allParts.out)} | ${M(allParts.read)} |`);
p();
p(`By kind, subagents: ${Object.entries(kinds(subParts)).map(([k, v]) => `${k} ${pct(v, subSpend)}`).join(', ')}. All: ${Object.entries(kinds(allParts)).map(([k, v]) => `${k} ${pct(v, allSpend)}`).join(', ')}.`);
p();
p('## Subagents by role');
p();
if (!subs.length) p('No subagents.');
else {
  p('| role | agents | weighted | share of subagent spend | mean turns | mean start context | mean peak | compacted |');
  p('|---|---|---|---|---|---|---|---|');
  for (const [k, r] of Object.entries(roles).sort((x, y) => y[1].spend - x[1].spend))
    p(`| ${k} | ${r.agents} | ${M(r.spend)} | ${pct(r.spend, subSpend)} | ${Math.round(r.turns / r.agents)} | ${K(r.first / r.agents)} | ${K(r.peak / r.agents)} | ${r.compacted} |`);
}
p();
p('## Calls by tool');
p();
p("Each turn's weighted cost is split evenly across the calls it made, so a tool's share is the spend riding on the turns that called it.");
p();
p('| tool | calls in subagents | share of all spend | calls by the lead | share of all spend |');
p('|---|---|---|---|---|');
const names = [...new Set([...Object.keys(subTools), ...Object.keys(leadTools)])].sort((x, y) => ((subTools[y]?.spend ?? 0) + (leadTools[y]?.spend ?? 0)) - ((subTools[x]?.spend ?? 0) + (leadTools[x]?.spend ?? 0)));
for (const n of names.slice(0, 15)) p(`| ${n} | ${subTools[n]?.calls ?? 0} | ${((subTools[n]?.spend ?? 0) / allSpend * 100).toFixed(1)}% | ${leadTools[n]?.calls ?? 0} | ${((leadTools[n]?.spend ?? 0) / allSpend * 100).toFixed(1)}% |`);
p();
p('## Compactions and rereads');
p();
p('A reread is a file that carries rules (a guide, a brief, a role file, a run file) opened after the compaction and before the next write: whole with Read, `kf_read` or `cat`, or in part with `head`, `sed -n` or a grep piped to one. The lead counts library writes; a subagent counts any write.');
p();
const r = result.rereads;
p(`- Lead: ${r.lead.compactions} compactions, ${r.lead.followedByLibraryWrites} followed by library writes. A guide reread whole before the next write after ${r.lead.guideBeforeWrite}, whole or in part after ${r.lead.guideOrPartBeforeWrite}; any of the four files, whole or in part, after ${r.lead.anyBeforeWrite}.`);
p(`- Subagents: ${r.subagents.agentsCompacted} of ${subs.length} compacted, ${r.subagents.compactions} compactions, ${r.subagents.followedByWrites} followed by writes. A brief, guide or role file reread whole before the next write after ${r.subagents.briefOrGuideBeforeWrite}, whole or in part after ${r.subagents.briefOrGuideOrPartBeforeWrite}; any of the four, whole or in part, after ${r.subagents.anyBeforeWrite}.`);
p();
p('## Scripts written');
p();
const subScripts = subs.flatMap((s) => s.scripts.map((x) => ({ ...x, who: s.description || s.id })));
p(`The lead wrote ${lead.scripts.length}. Subagents wrote ${subScripts.length}, in ${subs.filter((s) => s.scripts.length).length} of ${subs.length} agents.`);
p();
for (const x of subScripts) p(`- ${x.who}: \`${path.posix.basename(x.path)}\` (${x.chars} chars)`);
if (subScripts.length) p();
p('## Stops and idle time');
p();
const byKind = {};
for (const s of stops) (byKind[s.kind] ??= new Set()).add(s.who);
p(stops.length ? `Stop messages: ${Object.entries(byKind).map(([k, who]) => `${k} reached ${who.size} agent${who.size > 1 ? 's' : ''}${who.has('lead') ? ' including the lead' : ''}`).join('; ')}. API retries: ${lead.retries + subs.reduce((t, s) => t + s.retries, 0)}.` : 'No stop messages.');
p();
p(`Gaps of ${idleMinutes} minutes or more with nothing happening in the lead or any subagent: ${gaps.length}, ${idleHours.toFixed(1)} of ${wallHours.toFixed(1)} hours. After a limit stop: ${gaps.filter((g) => /limit/.test(g.after)).reduce((t, g) => t + g.hours, 0).toFixed(1)} hours.`);
p();
for (const g of gaps) p(`- ${g.from.slice(0, 16).replace('T', ' ')} to ${g.to.slice(0, 16).replace('T', ' ')} UTC, ${g.hours.toFixed(1)} h, after ${g.after}${g.wakes ? `, woken ${g.wakes} time${g.wakes > 1 ? 's' : ''} in between` : ''}`);
if (gaps.length) p();
p('## Each subagent');
p();
if (subs.length) {
  p('| agent | role | model | turns | start context | peak | compactions | weighted | scripts | finished |');
  p('|---|---|---|---|---|---|---|---|---|---|');
  for (const s of subs) p(`| ${(s.description || s.id).replace(/\|/g, '/')} | ${s.role} | ${s.model}${s.effort ? ' ' + s.effort : ''} | ${s.turns} | ${K(s.firstCtx)} | ${K(s.peak)} | ${s.compactions.length} | ${M(weighted(s))} | ${s.scripts.length} | ${s.finished === false ? 'no' : 'yes'} |`);
}
console.log(out.join('\n'));
