// Moves and renames notes, principles and topics, and keeps every reference to them pointing at the same thing.
//
// A principle's address includes its topic, and a link to it can be written three ways, so re-carving topics by hand
// is mostly bookkeeping: an agent that does it spends its output on link text, or skips the re-carve. This does the
// bookkeeping and proves it. Every reference in the library is resolved before and after with library.ts's own
// resolver, and the change stays only when each one reaches what it reached before, at its new address if that moved.
//
// The change is built in a copy of the library's Markdown under the system's temp folder, where the checker's own
// applyFixes rebuilds the generated lists. A preview stops there. A real run then writes the same bytes to the
// library, proves the result again where it stands, commits exactly the files it changed, and undoes everything if
// any step fails. What it can't do is judge: its output ends with the pages whose words may now be in the wrong place.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { applyFixes, checkLibrary, commitLibrary } from './check.ts';
import type { Report } from './check.ts';
import { configPath, saveConfig } from './config.ts';
import type { Config } from './config.ts';
import { asList, asText } from './frontmatter.ts';
import { scaffold } from './init.ts';
import { WIKILINK, imageFiles, loadLibrary, noteBySlug, notePrinciple, resolveLink, splitSections, topicByPath, withoutCode } from './library.ts';
import type { Doc, Library, Note, Section, Target, Topic } from './library.ts';
import { countWords, exists, fail, isSlug, listDirs, readJson } from './util.ts';

export type MoveRequest = { from: string; to: string };
export type MoveOptions = {
  /** Show what would change and write nothing. */
  dryRun?: boolean;
  /** Make a destination topic, and its domain, when it doesn't exist yet. */
  create?: boolean;
  /** A topic moved onto a topic that exists: carry every principle and note across. */
  fold?: boolean;
  /** The commit message. One is written from the moves when omitted. */
  message?: string;
};
export type MoveResult = {
  text: string;
  applied: boolean;
  commit: string;
  /** Library-relative paths: `was` is set for a file that moved. */
  files: { rel: string; was?: string; kind: 'moved' | 'changed' | 'new' }[];
  references: Counts;
  /** What is left for a reader to do, a line each. */
  todo: string[];
};

type Plan = {
  said: string[];
  /** "domain/topic#id" before -> after, for every principle whose address changes. */
  principles: Map<string, string>;
  /** A note's name before -> its name and topic after. */
  notes: Map<string, { slug: string; topic: string }>;
  /** A topic renamed whole: its folder moves. */
  topics: Map<string, string>;
  /** A topic emptied into another. Its page stays; what pointed at the topic now points at the other. */
  folded: Map<string, string>;
  /** Domains and topics to make first. */
  create: string[];
  /** Library-relative files, or a topic's folder. */
  renames: { from: string; to: string }[];
};

type Counts = { total: number; followed: number; rewritten: number; files: number; unresolved: number };

export const MOVE_USAGE = `move <from> <to> [<from> <to> …]   One change: it lands whole, with every reference proved, or the library is left as it was.

  a principle  domain/topic#id   to  domain/topic (keeps its id), domain/topic#new-id, or #new-id (renamed in place)
  a note       its name          to  domain/topic (re-homed), new-name (renamed), or domain/topic/new-name
  a topic      domain/topic      to  domain/topic (renamed); with --fold, a topic that exists (takes its principles and notes)

  --dry-run           show every file and line that would change, and write nothing
  --create            make a destination topic or domain that doesn't exist yet, as "new" does
  --fold              empty a topic into one that exists; its page stays for you to fold in by hand
  --plan <file>       read the pairs from a file, one "from to" a line
  --commit "message"  the message for the move's commit; written from the moves when left out
  --commit-file <file>  the same, read from a file: its first line is the summary, the rest the commit's body

Links in all three forms, "principles", an idea's "premises" and "topics", and pins follow what moved. The move commits
itself and only the files it changed. It ends with what is left for you: the pages whose words may now be in the wrong place.`;

const TOPIC_PATH = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const cut = (text: string, at: string): [string, string] => {
  const i = text.indexOf(at);
  return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + at.length)];
};
const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// ---- what was asked ----

/** Turns the requests into file moves and a map of old addresses to new, or refuses them all, saying why for each. */
function planMoves(lib: Library, requests: MoveRequest[], options: MoveOptions): Plan {
  const plan: Plan = { said: [], principles: new Map(), notes: new Map(), topics: new Map(), folded: new Map(), create: [], renames: [] };
  const no: string[] = [];
  const topicAt = (ref: string) => lib.topics.find(t => t.path === ref);
  const topics = () => lib.topics.map(t => t.path).join(', ') || 'none yet';
  const whole = new Map<string, string>();
  const partial = new Map<string, string>();
  const subjects = new Set<string>();
  const ends = new Set<string>();
  const wanted: string[] = [];
  const old = (topic: Topic | undefined, what: string) => {
    if (topic?.legacy) no.push(`${what}: ${topic.path} is laid out the way Know Fu was before 0.12. Run "migrate" first.`);
  };
  const once = (key: string, what: string) => {
    if (subjects.has(key)) no.push(`${what}: it is moved twice in this call.`);
    subjects.add(key);
  };
  const end = (key: string, what: string) => {
    if (ends.has(key)) no.push(`${what}: another move in this call ends at the same name.`);
    ends.add(key);
  };
  /** A destination topic for a principle or a note: one that exists, or one this call may make. */
  const destination = (topic: string, what: string): boolean => {
    if (!TOPIC_PATH.test(topic)) {
      no.push(`${what}: "${topic}" isn't a topic. Name one as domain/topic, in lower-case words joined by hyphens.`);
      return false;
    }
    const found = topicAt(topic);
    old(found, what);
    if (found) return true;
    if (!options.create) {
      no.push(`${what}: there is no topic ${topic}. Add --create to make it, or check the name. Topics: ${topics()}.`);
      return false;
    }
    if (!wanted.includes(topic)) wanted.push(topic);
    return true;
  };

  if (!requests.length) fail('INVALID', 'Name what to move and where to: move <from> <to>, as many pairs as the change needs.');
  for (const request of requests) {
    const from = String(request.from ?? '').trim();
    const to = String(request.to ?? '').trim();
    const what = `${from} -> ${to}`;
    if (!from || !to) {
      no.push(`"${from}" "${to}": a move names what to move and where to.`);
      continue;
    }
    if (from.includes('#')) {
      // ---- a principle ----
      const [ref, id] = cut(from, '#');
      const bySlug = lib.topics.filter(t => t.slug === ref);
      const topic = topicAt(ref) ?? (bySlug.length === 1 ? bySlug[0] : undefined);
      if (!topic) {
        no.push(`${what}: there is no topic "${ref}". Topics: ${topics()}.`);
        continue;
      }
      old(topic, what);
      if (!topic.principles.some(p => p.id === id)) {
        no.push(`${what}: ${topic.path} has no principle "${id}". It has: ${topic.principles.map(p => p.id).join(', ') || 'none'}.`);
        continue;
      }
      const [destTopic, destId] = to.startsWith('#') ? [topic.path, to.slice(1)] : to.includes('#') ? cut(to, '#') : [to, id];
      if (!isSlug(destId)) {
        no.push(`${what}: "${destId}" isn't a valid id. Use lower-case words joined by hyphens.`);
        continue;
      }
      if (!destination(destTopic, what)) continue;
      if (destTopic === topic.path && destId === id) {
        no.push(`${what}: it is already there.`);
        continue;
      }
      const file = `knowledge/${destTopic}/principles/${destId}.md`;
      if (topicAt(destTopic)?.principles.some(p => p.id === destId) || exists(path.join(lib.root, file)))
        no.push(`${what}: ${destTopic} already has a principle "${destId}". Give this one another id, as ${destTopic}#<new-id>, or merge the two by hand.`);
      once(`principle:${topic.path}#${id}`, what);
      end(`principle:${destTopic}#${destId}`, what);
      partial.set(topic.path, what);
      partial.set(destTopic, what);
      plan.principles.set(`${topic.path}#${id}`, `${destTopic}#${destId}`);
      plan.renames.push({ from: `knowledge/${topic.path}/principles/${id}.md`, to: file });
      plan.said.push(`principle ${topic.path}#${id} -> ${destTopic}#${destId}`);
    } else if (from.includes('/')) {
      // ---- a topic ----
      const topic = topicAt(from);
      if (!topic) {
        no.push(`${what}: there is no topic "${from}". Topics: ${topics()}.`);
        continue;
      }
      old(topic, what);
      if (!TOPIC_PATH.test(to)) {
        no.push(`${what}: "${to}" isn't a topic. Name one as domain/topic, in lower-case words joined by hyphens.`);
        continue;
      }
      if (to === from) {
        no.push(`${what}: it is already there.`);
        continue;
      }
      for (const name of [from, to]) {
        if (whole.has(name)) no.push(`${what}: ${name} is also named by "${whole.get(name)}" in this call.`);
        whole.set(name, what);
      }
      const dest = topicAt(to);
      const notes = lib.notes.filter(n => n.topic === from);
      if (dest && !options.fold) {
        no.push(`${what}: ${to} already exists. To move every principle and note of ${from} into it, add --fold.`);
      } else if (!dest && options.fold) {
        no.push(`${what}: --fold moves a topic's principles and notes into a topic that exists, and there is no ${to}. Without --fold this renames ${from}.`);
      } else if (dest) {
        old(dest, what);
        const clash = topic.principles.filter(p => dest.principles.some(d => d.id === p.id)).map(p => p.id);
        if (clash.length) no.push(`${what}: both topics have a principle named ${clash.join(', ')}. Rename one side first, as "move ${from}#<id> #<new-id>", or merge the two by hand.`);
        for (const p of topic.principles) {
          plan.principles.set(`${from}#${p.id}`, `${to}#${p.id}`);
          plan.renames.push({ from: p.rel, to: `knowledge/${to}/principles/${p.id}.md` });
        }
        for (const n of notes) {
          plan.notes.set(n.slug, { slug: n.slug, topic: to });
          plan.renames.push({ from: n.rel, to: `knowledge/${to}/notes/${n.slug}.md` });
        }
        plan.folded.set(from, to);
        plan.said.push(`fold ${from} into ${to}: ${count(topic.principles.length, 'principle')} and ${count(notes.length, 'note')}. The page ${topic.rel} stays, emptied, for you to fold in by hand.`);
      } else {
        const domain = to.split('/')[0];
        if (!exists(path.join(lib.root, 'knowledge', domain, 'DOMAIN.md'))) {
          if (!options.create) no.push(`${what}: there is no domain "${domain}". Add --create to make it, or check the name.`);
          else if (!plan.create.includes(domain)) plan.create.push(domain);
        }
        if (exists(path.join(lib.root, 'knowledge', to))) no.push(`${what}: the folder knowledge/${to} already exists.`);
        plan.topics.set(from, to);
        for (const p of topic.principles) plan.principles.set(`${from}#${p.id}`, `${to}#${p.id}`);
        for (const n of notes) plan.notes.set(n.slug, { slug: n.slug, topic: to });
        plan.renames.push({ from: `knowledge/${from}`, to: `knowledge/${to}` });
        plan.said.push(`topic ${from} -> ${to}, with ${count(topic.principles.length, 'principle')} and ${count(notes.length, 'note')}`);
      }
    } else {
      // ---- a note ----
      const note = noteBySlug(lib, from);
      if (!note) {
        const topic = lib.topics.find(t => t.slug === from);
        no.push(`${what}: there is no note "${from}".${topic ? ` A topic is named by its path, ${topic.path}, and a principle as ${topic.path}#<id>.` : ''}`);
        continue;
      }
      const parts = to.split('/');
      if (parts.length > 3 || to.includes('#')) {
        no.push(`${what}: a note moves to a topic (domain/topic), to a new name, or to both (domain/topic/new-name).`);
        continue;
      }
      const destTopic = parts.length === 1 ? note.topic : `${parts[0]}/${parts[1]}`;
      const destSlug = parts.length === 2 ? note.slug : parts.at(-1)!;
      if (!isSlug(destSlug)) {
        no.push(`${what}: "${destSlug}" isn't a valid name. Use lower-case words joined by hyphens.`);
        continue;
      }
      if (!destination(destTopic, what)) continue;
      if (destTopic === note.topic && destSlug === note.slug) {
        no.push(`${what}: it is already there.`);
        continue;
      }
      const file = `knowledge/${destTopic}/notes/${destSlug}.md`;
      const holder = destSlug === note.slug ? undefined : (noteBySlug(lib, destSlug)?.rel ?? lib.ideas.find(i => i.slug === destSlug)?.rel ?? lib.sources.find(s => s.id === destSlug)?.rel);
      if (holder) no.push(`${what}: the name "${destSlug}" is taken by ${holder}. Every note, idea and source needs its own.`);
      else if (exists(path.join(lib.root, file))) no.push(`${what}: ${file} already exists.`);
      once(`note:${note.slug}`, what);
      end(`note:${destSlug}`, what);
      partial.set(note.topic, what);
      partial.set(destTopic, what);
      plan.notes.set(note.slug, { slug: destSlug, topic: destTopic });
      plan.renames.push({ from: note.rel, to: file });
      plan.said.push(`note ${note.slug} in ${note.topic} -> ${destSlug === note.slug ? '' : `${destSlug} in `}${destTopic}`);
    }
  }
  for (const [topic, what] of whole)
    if (partial.has(topic)) no.push(`${topic} is renamed or folded whole by "${what}" and is also an end of "${partial.get(topic)}". Run them as two calls, so each is proved by itself.`);
  for (const domain of plan.create) plan.said.push(`new domain ${domain}`);
  for (const topic of wanted) {
    const domain = topic.split('/')[0];
    plan.create.push(topic);
    plan.said.push(`new topic ${topic}${exists(path.join(lib.root, 'knowledge', domain, 'DOMAIN.md')) || plan.create.includes(domain) ? '' : `, in the new domain ${domain}`}`);
  }
  if (no.length) fail('INVALID', `Nothing was moved or written.\n${[...new Set(no)].map(line => `- ${line}`).join('\n')}`);
  return plan;
}

/** Where a library-relative file is after the moves. */
function relAfter(plan: Plan, rel: string): string {
  for (const r of plan.renames) {
    if (rel === r.from) return r.to;
    if (rel.startsWith(r.from + '/')) return r.to + rel.slice(r.from.length);
  }
  return rel;
}

/** What a thing is called after the moves. A thing is named "principle:domain/topic#id", "note:name", "topic:domain/topic". */
function nameAfter(plan: Plan, name: string): string {
  const [kind, rest] = cut(name, ':');
  if (kind === 'principle') return `principle:${plan.principles.get(rest) ?? rest}`;
  if (kind === 'note') return `note:${plan.notes.get(rest)?.slug ?? rest}`;
  if (kind === 'topic') return `topic:${plan.topics.get(rest) ?? plan.folded.get(rest) ?? rest}`;
  return name;
}

// ---- every reference the library holds ----

type Holder = { doc: Doc; from?: string; note?: Note; type: 'domain' | 'topic' | 'principle' | 'note' | 'source' | 'idea' | 'inbox'; generated: [number, number][] };
type Ref = { kind: 'link' | 'principles' | 'premises' | 'topics' | 'topic' | 'picture'; line: number; text: string; target: string | null };

const nameOf = (t: Target | null): string | null =>
  !t ? null : t.type === 'principle' ? `principle:${t.topic.path}#${t.principle.id}` : t.type === 'note' ? `note:${t.note.slug}` : t.type === 'topic' ? `topic:${t.topic.path}` : t.type === 'source' ? `source:${t.source.id}` : `idea:${t.idea.slug}`;

// Each of these reads a reference the way the checker does, through library.ts.
const linkTarget = (lib: Library, to: string, anchor: string, from?: string) => nameOf(resolveLink(lib, to, anchor, from));
const principleTarget = (lib: Library, note: Note, entry: string) => {
  const p = notePrinciple(lib, note, entry);
  return p ? `principle:${p.topic}#${p.id}` : null;
};
const premiseTarget = (lib: Library, entry: string) => {
  const [to, anchor = ''] = entry.split('#');
  return linkTarget(lib, to, anchor);
};
const topicTarget = (lib: Library, entry: string) => {
  const t = topicByPath(lib, entry.trim());
  return t ? `topic:${t.path}` : null;
};

/** Every page that can hold a reference, with the topic its "[[#id]]" links are read from and the lines the checker writes. */
function holders(lib: Library): Holder[] {
  const lines = (sections: Section[], titles: string[]) => sections.filter(s => titles.includes(s.title.toLowerCase())).map(s => [s.line, s.line + s.raw.split('\n').length] as [number, number]);
  const out: Holder[] = [];
  for (const d of lib.domains) out.push({ doc: d, type: 'domain', generated: [] });
  for (const t of lib.topics) {
    // A topic page from before 0.12 holds its principles as written text, so nothing on it is generated.
    out.push({ doc: t, type: 'topic', from: t.path, generated: t.legacy ? [] : lines(t.sections, ['principles', 'source keys']) });
    for (const p of t.principles) out.push({ doc: p, type: 'principle', from: p.topic, generated: lines(splitSections(p.body, p.bodyLine), ['notes']) });
  }
  for (const n of lib.notes) out.push({ doc: n, type: 'note', from: n.topic, note: n, generated: [] });
  for (const s of lib.sources) out.push({ doc: s, type: 'source', generated: [] });
  for (const i of lib.ideas) out.push({ doc: i, type: 'idea', generated: [] });
  for (const i of lib.inbox) out.push({ doc: i, type: 'inbox', generated: [] });
  return out;
}

const isGenerated = (h: Holder, line: number) => h.generated.some(([a, b]) => line >= a && line <= b);

/** A page's references in the order they are written, each with what it reaches. Generated lists are left out: applyFixes rebuilds them. */
function refsOf(lib: Library, h: Holder): Ref[] {
  const out: Ref[] = [];
  for (const l of h.doc.links) if (!isGenerated(h, l.line)) out.push({ kind: 'link', line: l.line, text: `[[${l.to}${l.anchor ? '#' + l.anchor : ''}]]`, target: linkTarget(lib, l.to, l.anchor, h.from) });
  if (h.note) for (const e of asList(h.doc.fm.principles)) out.push({ kind: 'principles', line: 1, text: e, target: principleTarget(lib, h.note, e) });
  if (h.type === 'idea') {
    for (const e of asList(h.doc.fm.premises)) out.push({ kind: 'premises', line: 1, text: e, target: premiseTarget(lib, e) });
    for (const e of asList(h.doc.fm.topics)) out.push({ kind: 'topics', line: 1, text: e, target: topicTarget(lib, e) });
  }
  if (h.type === 'inbox' && asText(h.doc.fm.topic).trim()) out.push({ kind: 'topic', line: 1, text: asText(h.doc.fm.topic), target: topicTarget(lib, asText(h.doc.fm.topic)) });
  for (const image of h.doc.images ?? []) {
    const file = imageFiles({ ...h.doc, images: [image] })[0];
    if (!file) continue;
    const rel = path.relative(lib.root, file).replace(/\\/g, '/');
    // A picture the library accepts is a kept exhibit under sources/. Anything else is already an error of the checker's.
    if (rel.startsWith('sources/')) out.push({ kind: 'picture', line: image.line, text: image.to, target: `file:${rel}` });
  }
  return out;
}

type Pins = Record<string, string[]>;

function readPins(): Pins {
  const file = configPath();
  if (!exists(file)) return {};
  try {
    const pins = readJson(file).pins;
    return pins && typeof pins === 'object' ? pins : {};
  } catch {
    return {};
  }
}

/** The pins after the moves: an entry that named a moved topic names it at its new path, and the rest stay as written. */
function pinsAfter(pins: Pins, before: Library, after: Library, plan: Plan): Pins {
  const out: Pins = {};
  for (const [folder, entries] of Object.entries(pins)) {
    const list: string[] = [];
    for (const entry of Array.isArray(entries) ? entries : []) {
      const was = topicTarget(before, String(entry));
      const want = was && nameAfter(plan, was);
      const text = !want || topicTarget(after, String(entry)) === want ? String(entry) : want.slice('topic:'.length);
      if (!list.includes(text)) list.push(text);
    }
    out[folder] = list;
  }
  return out;
}

type Snapshot = { refs: Map<string, Ref[]>; order: Map<string, string[]>; pins: Map<string, { text: string; target: string | null }[]> };

function references(lib: Library, pins: Pins): Snapshot {
  const refs = new Map<string, Ref[]>();
  for (const h of holders(lib)) refs.set(h.doc.rel, refsOf(lib, h));
  const order = new Map(lib.topics.map(t => [t.path, t.principles.map(p => p.id)]));
  const pinned = new Map(Object.entries(pins).map(([folder, entries]) => [folder, (Array.isArray(entries) ? entries : []).map(e => ({ text: String(e), target: topicTarget(lib, String(e)) }))]));
  return { refs, order, pins: pinned };
}

/**
 * The proof. Each reference the library held is paired with the reference in the same place afterwards. One that
 * reached a thing must reach that thing at its address after the moves; one that reached nothing must still reach
 * nothing and read as it did. The order of principles on a topic page must hold for those that stayed.
 */
function prove(before: Snapshot, after: Library, pins: Pins, plan: Plan): { problems: string[]; counts: Counts } {
  const problems: string[] = [];
  const counts: Counts = { total: 0, followed: 0, rewritten: 0, files: 0, unresolved: 0 };
  const now = references(after, pins);
  const short = (name: string | null) => (name ? name.replace(/^[a-z]+:/, '') : 'nothing');
  for (const [rel, was] of before.refs) {
    const at = relAfter(plan, rel);
    const got = now.refs.get(at);
    if (!got) {
      problems.push(`${rel} would be gone: nothing is at ${at}.`);
      continue;
    }
    let touched = false;
    for (const kind of ['link', 'principles', 'premises', 'topics', 'topic', 'picture'] as const) {
      const a = was.filter(r => r.kind === kind);
      const b = got.filter(r => r.kind === kind);
      const label = kind === 'link' ? 'links' : kind === 'picture' ? 'pictures' : `"${kind}" entries`;
      if (a.length !== b.length) {
        problems.push(`${at}: held ${a.length} ${label} and would hold ${b.length}.`);
        continue;
      }
      a.forEach((ref, i) => {
        const want = ref.target === null ? null : nameAfter(plan, ref.target);
        const where = `${at}${kind === 'link' || kind === 'picture' ? ':' + b[i].line : ''}`;
        counts.total++;
        if (b[i].target !== want) problems.push(`${where}: ${ref.text} reached ${short(ref.target)} and would reach ${short(b[i].target)}${want && want !== ref.target ? `, not ${short(want)}` : ''}.`);
        else if (want === null) {
          counts.unresolved++;
          if (b[i].text !== ref.text) problems.push(`${where}: ${ref.text} pointed at nothing and would be rewritten as ${b[i].text}.`);
        } else {
          if (want !== ref.target) counts.followed++;
          if (b[i].text !== ref.text) {
            counts.rewritten++;
            touched = true;
          }
        }
      });
    }
    if (touched) counts.files++;
  }
  // A moved thing is at its new address, and its old one is empty.
  for (const [was, to] of plan.principles) {
    if (linkTarget(after, ...cut(to, '#')) !== `principle:${to}`) problems.push(`the principle ${was} would not be at ${to}.`);
    if (linkTarget(after, ...cut(was, '#')) !== null) problems.push(`something would still answer to ${was}.`);
  }
  for (const [was, to] of plan.notes) {
    const note = noteBySlug(after, to.slug);
    if (!note || note.topic !== to.topic) problems.push(`the note ${was} would not be at ${to.slug} in ${to.topic}.`);
    if (to.slug !== was && noteBySlug(after, was)) problems.push(`a note would still answer to ${was}.`);
  }
  for (const [was, to] of plan.topics) {
    if (!after.topics.some(t => t.path === to)) problems.push(`the topic ${was} would not be at ${to}.`);
    if (after.topics.some(t => t.path === was)) problems.push(`a topic would still answer to ${was}.`);
  }
  // The owner's order of principles on each topic page, for the ones that stayed on it.
  for (const [topic, ids] of before.order) {
    const here = plan.topics.get(topic) ?? topic;
    const stayed = ids.map(id => plan.principles.get(`${topic}#${id}`) ?? `${topic}#${id}`).filter(to => cut(to, '#')[0] === here).map(to => cut(to, '#')[1]);
    const listed = (after.topics.find(t => t.path === here)?.principles ?? []).map(p => p.id).filter(id => stayed.includes(id));
    if (stayed.join(' ') !== listed.join(' ')) problems.push(`${here}: the order of principles on the topic page would change for ones that stayed.`);
  }
  for (const [folder, entries] of before.pins) {
    const want = new Set(entries.map(e => (e.target ? nameAfter(plan, e.target) : `as written: ${e.text}`)));
    const got = new Set((now.pins.get(folder) ?? []).map(e => e.target ?? `as written: ${e.text}`));
    if (want.size !== got.size || [...want].some(w => !got.has(w))) problems.push(`the pins for ${folder} would name ${[...got].map(short).join(', ') || 'nothing'}, not ${[...want].map(short).join(', ')}.`);
  }
  return { problems, counts };
}

// ---- rewriting ----

type Edit = { rel: string; line: number; start: number; end: number; was: string; now: string };

/** Where each entry of a frontmatter list sits in the file, read the way frontmatter.ts reads the block. */
function fmEntries(lines: string[], key: string): { line: number; start: number; end: number; value: string }[] | null {
  if (lines[0]?.trim() !== '---') return null;
  const close = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  if (close < 0) return null;
  const entry = (line: number, col: number, text: string) => {
    const start = col + (text.length - text.trimStart().length);
    const raw = text.trim();
    const q = raw.length >= 2 && (raw[0] === '"' || raw[0] === "'") && raw.at(-1) === raw[0] ? raw[0] : '';
    const inner = q ? raw.slice(1, -1) : raw;
    const value = q === '"' ? inner.replace(/\\(["\\])/g, '$1') : q ? inner.replace(/''/g, "'") : inner;
    return { line: line + 1, start: start + (q ? 1 : 0), end: start + raw.length - (q ? 1 : 0), value };
  };
  for (let i = 1; i < close; i++) {
    const raw = lines[i].replace(/\r$/, '');
    if (!raw.startsWith(`${key}:`) || !/^[ \t]*$|^[ \t]/.test(raw.slice(key.length + 1))) continue;
    const rest = raw.slice(key.length + 1);
    const col = key.length + 1;
    const value = rest.trim();
    if (!value) {
      const out = [];
      for (let j = i + 1; j < close; j++) {
        const item = lines[j].replace(/\r$/, '');
        if (!item.trim() || item.trim().startsWith('#')) continue;
        const m = /^([ \t]*-[ \t]+)(.*)$/.exec(item);
        if (!m) break;
        out.push(entry(j, m[1].length, m[2]));
      }
      return out;
    }
    if (!value.startsWith('[')) return [entry(i, col, rest)];
    if (!value.endsWith(']')) return null;
    const open = col + rest.indexOf('[') + 1;
    const inner = value.slice(1, -1);
    const out = [];
    let begin = 0;
    let quote = '';
    for (let k = 0; k <= inner.length; k++) {
      const ch = inner[k];
      if (quote) {
        if (ch === '\\' && quote === '"') k++;
        else if (ch === quote) quote = '';
      } else if ((ch === '"' || ch === "'") && !inner.slice(begin, k).trim()) quote = ch;
      else if (ch === ',' || k === inner.length) {
        if (inner.slice(begin, k).trim()) out.push(entry(i, open + begin, inner.slice(begin, k)));
        begin = k + 1;
      }
    }
    return out;
  }
  return [];
}

/**
 * The edits that keep every reference reaching its thing. `before` is the library as it stood, `moved` is the same
 * library with the files in their new places and nothing rewritten yet. A reference is rewritten only when, read
 * where it now stands, it no longer reaches what it reached; a link that still does is left exactly as written.
 */
function rewrites(before: Library, moved: Library, plan: Plan): Edit[] {
  const edits: Edit[] = [];
  const there = new Map(holders(moved).map(h => [h.doc.rel, h]));
  const slugOf = (topic: string) => topic.split('/')[1];
  /** The shortest form, in the style the link already had, that reaches the thing from where the link stands. */
  const linkTo = (want: string, to: string, from: string | undefined): [string, string] | null => {
    const [kind, rest] = cut(want, ':');
    const forms: [string, string][] = [];
    if (kind === 'principle') {
      const [topic, id] = cut(rest, '#');
      if (!to) forms.push(['', id]);
      if (!to.includes('/')) forms.push([slugOf(topic), id]);
      forms.push([topic, id]);
    } else if (kind === 'topic') {
      if (!to.includes('/')) forms.push([slugOf(rest), '']);
      forms.push([rest, '']);
    } else forms.push([rest, '']);
    return forms.find(([t, a]) => linkTarget(moved, t, a, from) === want) ?? null;
  };
  const cant = (rel: string, text: string, want: string) => fail('MOVE_REFUSED', `Nothing was moved or written. ${rel}: no way to write ${text} so that it reaches ${want.replace(/^[a-z]+:/, '')} after the move.`);

  for (const hb of holders(before)) {
    const rel = relAfter(plan, hb.doc.rel);
    const ha = there.get(rel);
    if (!ha) fail('MOVE_REFUSED', `Nothing was moved or written. ${hb.doc.rel} can't be found at ${rel} after the move.`);
    const raw = fs.readFileSync(ha.doc.file, 'utf8').split('\n');

    // Links in the text, a line at a time, found with the pattern library.ts finds them with.
    const clean = withoutCode(hb.doc.body).split('\n');
    const byLine = new Map<number, typeof hb.doc.links>();
    for (const link of hb.doc.links) if (!isGenerated(hb, link.line)) byLine.set(link.line, [...(byLine.get(link.line) ?? []), link]);
    for (const [line, links] of byLine) {
      const text = clean[line - hb.doc.bodyLine] ?? '';
      const tokens = [...text.matchAll(WIKILINK)].filter(m => text[(m.index ?? 0) - 1] !== '!');
      if (tokens.length !== links.length || tokens.some((m, i) => m[1].trim() !== links[i].to))
        fail('MOVE_REFUSED', `Nothing was moved or written. ${hb.doc.rel}:${line}: the links on this line couldn't be matched to the ones the library read there.`);
      links.forEach((link, i) => {
        const was = linkTarget(before, link.to, link.anchor, hb.from);
        if (!was) return;
        const want = nameAfter(plan, was);
        if (linkTarget(moved, link.to, link.anchor, ha.from) === want) return;
        const start = tokens[i].index ?? 0;
        const token = (raw[line - 1] ?? '').slice(start, start + tokens[i][0].length);
        const form = linkTo(want, link.to, ha.from);
        if (!form || !token.startsWith('[[') || !token.endsWith(']]')) return cant(hb.doc.rel, tokens[i][0], want);
        const shown = token.includes('|') ? token.slice(token.indexOf('|'), -2) : '';
        edits.push({ rel, line, start, end: start + token.length, was: token, now: `[[${form[0]}${form[1] ? '#' + form[1] : ''}${shown}]]` });
      });
    }

    // References in the frontmatter: only the entries that must change are rewritten.
    const lists: [string, (lib: Library, h: Holder, entry: string) => string | null, (want: string, entry: string) => string[]][] = [];
    if (hb.note)
      lists.push([
        'principles',
        (lib, h, entry) => principleTarget(lib, h.note!, entry),
        want => {
          const [topic, id] = cut(want.slice('principle:'.length), '#');
          return [...(topic === ha.note!.topic ? [id] : []), `${topic}#${id}`];
        },
      ]);
    const short = (want: string, entry: string) => {
      const [kind, rest] = cut(want, ':');
      const [topic, id] = cut(rest, '#');
      if (kind === 'note') return [rest];
      const full = id ? `${topic}#${id}` : topic;
      return [...(cut(entry, '#')[0].includes('/') ? [] : [id ? `${slugOf(topic)}#${id}` : slugOf(topic)]), full];
    };
    if (hb.type === 'idea') lists.push(['premises', (lib, _h, entry) => premiseTarget(lib, entry), short], ['topics', (lib, _h, entry) => topicTarget(lib, entry), short]);
    if (hb.type === 'inbox') lists.push(['topic', (lib, _h, entry) => topicTarget(lib, entry), short]);
    for (const [key, read, forms] of lists) {
      const entries = asList(hb.doc.fm[key]);
      const changes = entries.map(entry => {
        const was = read(before, hb, entry);
        const want = was && nameAfter(plan, was);
        if (!want || read(moved, ha, entry) === want) return null;
        return forms(want, entry).find(form => read(moved, ha, form) === want) ?? cant(hb.doc.rel, `${key}: ${entry}`, want);
      });
      if (!changes.some(Boolean)) continue;
      const spans = fmEntries(raw, key);
      if (!spans || spans.length !== entries.length || spans.some((s, i) => s.value !== entries[i]))
        fail('MOVE_REFUSED', `Nothing was moved or written. ${hb.doc.rel}: the "${key}" line couldn't be matched to what the library read from it. Write it as a list on one line, like ${key}: [a, b], and run the move again.`);
      changes.forEach((now, i) => {
        if (now) edits.push({ rel, line: spans[i].line, start: spans[i].start, end: spans[i].end, was: (raw[spans[i].line - 1] ?? '').slice(spans[i].start, spans[i].end), now });
      });
    }

    // A principle renamed inside its topic keeps its place in the page's list, which is ordered by the file names in it.
    if (hb.type === 'topic') {
      const topic = hb.from!;
      const here = plan.topics.get(topic) ?? topic;
      for (const [a, b] of hb.generated)
        for (let line = a; line <= b && line <= raw.length; line++)
          for (const m of (raw[line - 1] ?? '').matchAll(/\(principles\/([a-z0-9-]+)\.md\)/g)) {
            const [toTopic, toId] = cut(plan.principles.get(`${topic}#${m[1]}`) ?? '', '#');
            if (toTopic === here && toId !== m[1]) edits.push({ rel, line, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, was: m[0], now: `(principles/${toId}.md)` });
          }
    }
  }
  return edits;
}

function applyEdits(root: string, edits: Edit[]) {
  const byFile = new Map<string, Edit[]>();
  for (const e of edits) byFile.set(e.rel, [...(byFile.get(e.rel) ?? []), e]);
  for (const [rel, list] of byFile) {
    const file = path.join(root, rel);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (const e of list.sort((a, b) => b.line - a.line || b.start - a.start)) {
      const line = lines[e.line - 1] ?? '';
      if (line.slice(e.start, e.end) !== e.was) fail('MOVE_REFUSED', `Nothing was moved or written. ${rel}:${e.line}: expected ${e.was} at column ${e.start + 1}. The file's line endings may be ones the library reads differently.`);
      lines[e.line - 1] = line.slice(0, e.start) + e.now + line.slice(e.end);
    }
    fs.writeFileSync(file, lines.join('\n'));
  }
}

const LINK_TOKEN = /\[\[[^\]\n]*\]\]/g;
const REF_KEYS = /^(principles|premises|topics|topic):/;

/**
 * A second look at the bytes, apart from the rules that wrote them: between two versions of a file, every line that
 * differs may differ only inside a link, a frontmatter reference or a file name in the generated list. The words a
 * link shows after "|" must be the same.
 */
function onlyReferencesChanged(was: string, now: string): string | null {
  const a = was.split('\n');
  const b = now.split('\n');
  if (a.length !== b.length) return `it had ${a.length} lines and would have ${b.length}`;
  const head = a[0]?.trim() === '---' ? a.findIndex((l, i) => i > 0 && l.trim() === '---') : -1;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (i < head && (REF_KEYS.test(a[i]) || /^[ \t]*-[ \t]/.test(a[i]))) continue;
    const mask = (line: string) => line.replace(LINK_TOKEN, '[[]]').replace(/\(principles\/[a-z0-9-]+\.md\)/g, '()');
    if (mask(a[i]) !== mask(b[i])) return `line ${i + 1} would change outside its links`;
    const shown = (line: string) => (line.match(LINK_TOKEN) ?? []).map(t => (t.includes('|') ? t.slice(t.indexOf('|')) : ''));
    if (shown(a[i]).join('\n') !== shown(b[i]).join('\n')) return `line ${i + 1}: the words a link shows would change`;
  }
  return null;
}

// ---- the copy the change is built in ----

function walk(dir: string, rel: string, out: Map<string, Buffer>) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    // A folder the library model never reads, such as the .obsidian a viewer keeps rewriting, is no part of a move.
    if (entry.isDirectory() && entry.name.startsWith('.')) continue;
    if (entry.isDirectory()) walk(path.join(dir, entry.name), `${rel}/${entry.name}`, out);
    else if (entry.isFile()) out.set(`${rel}/${entry.name}`, fs.readFileSync(path.join(dir, entry.name)));
  }
}

/** Every file a move can change, by library-relative path. A source's text, units and originals are never among them. */
function snapshot(root: string): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  for (const dir of ['knowledge', 'ideas', 'inbox']) if (exists(path.join(root, dir))) walk(path.join(root, dir), dir, out);
  for (const id of listDirs(path.join(root, 'sources'))) {
    const file = path.join(root, 'sources', id, 'source.md');
    if (exists(file)) out.set(`sources/${id}/source.md`, fs.readFileSync(file));
  }
  if (exists(path.join(root, 'INDEX.md'))) out.set('INDEX.md', fs.readFileSync(path.join(root, 'INDEX.md')));
  return out;
}

/** A copy of what the library model reads, small enough to make on every run: the Markdown, and each source's list of units. */
function copyOf(root: string, pages: Map<string, Buffer>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-move-'));
  for (const [rel, bytes] of pages) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), bytes);
  }
  for (const id of listDirs(path.join(root, 'sources'))) {
    const units = path.join(root, 'sources', id, 'units.json');
    if (exists(units) && exists(path.join(dir, 'sources', id))) fs.copyFileSync(units, path.join(dir, 'sources', id, 'units.json'));
  }
  for (const name of ['knowledge', 'sources', 'ideas', 'inbox']) fs.mkdirSync(path.join(dir, name), { recursive: true });
  return dir;
}

// ---- showing the change ----

type Change = { rel: string; was?: string; kind: 'moved' | 'changed' | 'new'; lines: string[] };

const clip = (text: string, max = 180) => (text.length > max ? text.slice(0, max) + '…' : text);

/** The lines that differ between two versions of a file. A line that differs only in its links is shown as those links. */
function changedLines(was: string, now: string): string[] {
  const a = was.replace(/\r\n/g, '\n').split('\n');
  const b = now.replace(/\r\n/g, '\n').split('\n');
  let top = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  let end = 0;
  while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const x = a.slice(top, a.length - end);
  const y = b.slice(top, b.length - end);
  // Longest common run of lines between the two middles, so a list that gained a line isn't shown as all changed.
  const keep: [number, number][] = [];
  if (x.length * y.length <= 4_000_000) {
    const t = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    for (let i = 0, j = 0; i < x.length && j < y.length; ) {
      if (x[i] === y[j]) keep.push([i++, j++]);
      else if (t[i + 1][j] >= t[i][j + 1]) i++;
      else j++;
    }
  }
  keep.push([x.length, y.length]);
  const out: string[] = [];
  let i = 0;
  let j = 0;
  for (const [ki, kj] of keep) {
    const gone = x.slice(i, ki);
    const come = y.slice(j, kj);
    for (let k = 0; k < Math.max(gone.length, come.length); k++) {
      const [o, n] = [gone[k], come[k]];
      const at = top + j + k + 1;
      const links = (line: string) => line.match(LINK_TOKEN) ?? [];
      if (o !== undefined && n !== undefined && o.replace(LINK_TOKEN, '[[]]') === n.replace(LINK_TOKEN, '[[]]') && links(o).length) {
        const pairs = links(o).map((l, q) => [l, links(n)[q]]).filter(([l, m]) => l !== m);
        out.push(`  ${at}: ${pairs.map(([l, m]) => `${l} -> ${m}`).join('; ')}`);
      } else if (o !== undefined && n !== undefined && /^[a-z_]+: /.test(o) && o.length + n.length < 300) out.push(`  ${at}: ${o}  ->  ${n}`);
      else {
        // A long line is shown from just before the place the two versions part.
        let same = 0;
        while (o !== undefined && n !== undefined && same < o.length && o[same] === n[same]) same++;
        const from = same > 120 ? same - 60 : 0;
        if (o !== undefined) out.push(`  ${top + i + k + 1} - ${from ? '…' : ''}${clip(o.slice(from))}`);
        if (n !== undefined) out.push(`  ${at} + ${from ? '…' : ''}${clip(n.slice(from))}`);
      }
    }
    i = ki + 1;
    j = kj + 1;
  }
  return out;
}

// ---- what is left for a reader ----

/** The hand-written sections of a topic page: every "## " section the checker doesn't write. */
const written = (topic: Topic) => topic.sections.filter(s => topic.legacy || !['principles', 'source keys'].includes(s.title.toLowerCase()));

/**
 * The work a move leaves: words that were written with a thing in one place and may now be on the wrong page. The
 * tool moves addresses and never meaning, so this list is the reader's part, by file.
 */
function leftovers(before: Library, after: Library, plan: Plan): string[] {
  const out: string[] = [];
  const topicAfter = (path: string) => after.topics.find(t => t.path === path);
  const home = (topic: string) => plan.topics.get(topic) ?? topic;
  // What changed topic, as opposed to moving with its topic's folder or being renamed in place.
  const left: { was: string; now: string; from: string; to: string; title: string; kind: 'principle' | 'note' }[] = [];
  for (const [was, now] of plan.principles) {
    const [from, id] = cut(was, '#');
    const to = cut(now, '#')[0];
    if (to !== home(from)) left.push({ was: `principle:${was}`, now: `principle:${now}`, from, to, kind: 'principle', title: before.topics.find(t => t.path === from)?.principles.find(p => p.id === id)?.title ?? id });
  }
  for (const [slug, now] of plan.notes) {
    const note = noteBySlug(before, slug);
    if (note && now.topic !== home(note.topic)) left.push({ was: `note:${slug}`, now: `note:${now.slug}`, from: note.topic, to: now.topic, kind: 'note', title: asText(note.fm.title) || slug });
  }
  const name = (thing: string) => thing.replace(/^[a-z]+:/, '');
  /** Lines of a page, within a span of lines, that link to one of `things` or say its title. */
  const mentions = (doc: Doc, from: string | undefined, first: number, last: number, things: typeof left): { line: number; names: string[] }[] => {
    const lines = doc.body.split('\n');
    const found: { line: number; names: string[] }[] = [];
    for (let line = Math.max(first, doc.bodyLine); line <= last && line - doc.bodyLine < lines.length; line++) {
      const text = lines[line - doc.bodyLine].toLowerCase();
      const linked = new Set(doc.links.filter(l => l.line === line).map(l => linkTarget(after, l.to, l.anchor, from)));
      const names = things.filter(t => linked.has(t.now) || (t.title.length >= 12 && text.includes(t.title.toLowerCase()))).map(t => name(t.now));
      if (names.length) found.push({ line, names: [...new Set(names)] });
    }
    return found;
  };
  const lineList = (found: { line: number; names: string[] }[]) => `${found.length === 1 ? 'line' : 'lines'} ${found.map(f => f.line).join(', ')} (${[...new Set(found.flatMap(f => f.names))].join(', ')})`;
  const sectionEnd = (s: Section) => s.line + s.raw.split('\n').length;

  // 1. Pages the move made.
  for (const made of plan.create) {
    if (made.includes('/')) out.push(`knowledge/${made}/TOPIC.md is new. Write its summary, which is still the placeholder, and its Frame: kf_check won't commit while either is empty. Put the lines under Principles in the order a reader should meet them, and add Tensions, a Decision map, Vocabulary and Open questions as the topic earns them.`);
    if (!made.includes('/') || !before.domains.some(d => d.name === made.split('/')[0])) out.push(`knowledge/${made.split('/')[0]}/DOMAIN.md is new. Write its summary and what the domain covers.`);
  }

  // 2. Each topic something left: its hand-written sections were written with those things on the page.
  const sources = [...new Set(left.map(l => l.from))];
  for (const from of sources) {
    const topic = topicAfter(home(from));
    if (!topic) continue;
    const gone = left.filter(l => l.from === from);
    const dests = [...new Set(gone.map(g => g.to))].join(', ');
    const folded = plan.folded.get(from);
    if (folded) {
      const parts = written(topic)
        .filter(s => s.text)
        .map(s => `${s.title} (${count(countWords(s.text), 'word')})`);
      out.push(
        `${topic.rel} is emptied: its ${count(gone.filter(g => g.kind === 'principle').length, 'principle')} and ${count(gone.filter(g => g.kind === 'note').length, 'note')} are in ${folded}, and links and pins that named ${from} now name ${folded}. Fold what its hand-written sections say into knowledge/${folded}/TOPIC.md by hand${parts.length ? `: ${parts.join(', ')}` : ''}${asList(topic.fm.keywords).length ? ', and its keywords' : ''}. Then delete the folder knowledge/${from}. Until then kf_check warns that the topic has no principles.`,
      );
      continue;
    }
    const lines: string[] = [];
    for (const s of written(topic)) {
      const found = mentions(topic, topic.path, s.line + 1, sectionEnd(s), gone);
      if (found.length) lines.push(`  - "## ${s.title}", ${lineList(found)}`);
      else if (s.title.toLowerCase() === 'frame' && s.text) lines.push(`  - "## Frame" (line ${s.line}) links to none of them, and was written with them here: read it again.`);
      if (s.title.toLowerCase() === 'vocabulary') {
        const texts = gone.map(g => (g.kind === 'principle' ? after.topics.flatMap(t => t.principles).find(p => `principle:${p.topic}#${p.id}` === g.now)?.body : noteBySlug(after, name(g.now))?.body) ?? '').join('\n').toLowerCase();
        const terms = [...s.raw.matchAll(/^\s*[-*]\s+\*\*(.+?)\*\*/gm)].map(m => m[1].replace(/[:.]\s*$/, '')).filter(term => term.length > 2 && texts.includes(term.toLowerCase()));
        if (terms.length) lines.push(`  - "## Vocabulary": what moved uses ${terms.map(t => `"${t}"`).join(', ')}. The other topic's page may need ${terms.length === 1 ? 'that term' : 'those terms'} too.`);
      }
    }
    // A note left behind whose every principle went elsewhere now sits in a topic that holds none of them.
    const behind = after.notes.filter(n => n.topic === topic.path && asList(n.fm.principles).length && asList(n.fm.principles).every(e => gone.some(g => g.now === principleTarget(after, n, e))));
    if (behind.length) lines.push(`  - ${count(behind.length, 'note')} stayed here and now ${behind.length === 1 ? 'rests' : 'rest'} only on principles that left: ${behind.map(n => n.slug).join(', ')}. The topic page lists ${behind.length === 1 ? 'it' : 'them'} under "Notes under no principle yet". Move ${behind.length === 1 ? 'it' : 'them'} after the principles, or name a principle here.`);
    if (!topic.principles.length && !after.notes.some(n => n.topic === topic.path)) lines.push('  - Nothing is left in this topic. If its page says nothing worth keeping, delete the folder; if it does, move that first.');
    out.push(
      `${topic.rel}: ${count(gone.filter(g => g.kind === 'principle').length, 'principle')} and ${count(gone.filter(g => g.kind === 'note').length, 'note')} left for ${dests}.${lines.length ? ` Its hand-written sections were written with them here. For each line named below, decide whether it belongs on the other topic's page now, on both, or here as a pointer:\n${lines.join('\n')}` : ' No hand-written section mentions them.'}`,
    );
  }

  // 3. Each topic something arrived in, when the page was already written.
  for (const to of [...new Set(left.map(l => l.to))]) {
    if (plan.create.includes(to)) continue;
    const topic = topicAfter(to);
    if (!topic) continue;
    const come = left.filter(l => l.to === to);
    const principles = come.filter(c => c.kind === 'principle').map(c => cut(name(c.now), '#')[1]);
    const lines = [`  - "## Frame": say how ${come.length === 1 ? 'the newcomer fits' : 'the newcomers fit'}, and bring across any tension, decision, term or open question that came with ${come.length === 1 ? 'it' : 'them'}.`];
    if (principles.length) lines.push(`  - "## Principles": ${principles.join(', ')} ${principles.length === 1 ? 'was' : 'were, in this order,'} added at the end of the list. Put ${principles.length === 1 ? 'it' : 'them'} where a reader should meet ${principles.length === 1 ? 'it' : 'them'}.`);
    // The page may already have spoken of them as things that live elsewhere.
    for (const s of written(topic)) {
      const found = mentions(topic, topic.path, s.line + 1, sectionEnd(s), come);
      if (found.length) lines.push(`  - "## ${s.title}", ${lineList(found)}: written when ${come.length === 1 ? 'it was' : 'they were'} in another topic. Check the words around the links.`);
    }
    out.push(`${topic.rel}: ${count(principles.length, 'principle')} and ${count(come.length - principles.length, 'note')} arrived.\n${lines.join('\n')}`);
  }
  // A note in a topic that holds none of its principles: the checker calls a topic with notes and no principles an error.
  for (const [was, now] of plan.notes) {
    const note = noteBySlug(after, now.slug);
    const from = noteBySlug(before, was)?.topic ?? '';
    const entries = note ? asList(note.fm.principles).map(e => principleTarget(after, note, e)).filter(Boolean) : [];
    // Only a note that was sent to another topic by itself; one that travelled with its topic kept its principles beside it.
    if (note && home(from) !== now.topic && !plan.folded.has(from) && entries.length && !entries.some(e => cut(name(e!), '#')[0] === now.topic))
      out.push(`${note.rel} still rests on ${entries.map(e => name(e!)).join(', ')}, and no principle of ${now.topic} is named in it. Its topic page lists it under "Notes under no principle yet". Name a principle of ${now.topic} in its "principles", or write the one it is a case of.`);
  }

  // 4. A topic that was renamed keeps the words it had.
  for (const [was, to] of plan.topics) {
    const topic = topicAfter(to);
    if (topic) out.push(`${topic.rel}: the folder is ${to} now, and the page still reads as it did under ${was}. Check its title ("${asText(topic.fm.title)}"), its "# " heading, its summary and its Frame against the new name.`);
  }

  // 5. Other topic pages and the domain pages whose hand-written lines mention what changed topic.
  const anywhere = [...left];
  for (const topic of after.topics) {
    if (sources.some(from => home(from) === topic.path) || left.some(l => l.to === topic.path)) continue;
    const found = written(topic).map(s => ({ s, found: mentions(topic, topic.path, s.line + 1, sectionEnd(s), anywhere) })).filter(x => x.found.length);
    if (found.length) out.push(`${topic.rel} mentions what changed topic. The links are right; check the words around them still say where things are: ${found.map(x => `"## ${x.s.title}" ${lineList(x.found)}`).join('; ')}.`);
  }
  const domainOf = (topic: string) => topic.split('/')[0];
  const news = [
    ...plan.create.filter(c => c.includes('/')).map(c => ({ domains: [domainOf(c)], say: `${c} is new` })),
    ...[...plan.topics].map(([a, b]) => ({ domains: [domainOf(a), domainOf(b)], say: `${a} is now ${b}` })),
    ...[...plan.folded].map(([a, b]) => ({ domains: [domainOf(a), domainOf(b)], say: `${a} was folded into ${b}` })),
  ];
  for (const domain of after.domains) {
    const found = mentions(domain, undefined, domain.bodyLine, domain.bodyLine + domain.body.split('\n').length, anywhere);
    const structure = news.filter(n => n.domains.includes(domain.name)).map(n => n.say);
    if (!found.length && !structure.length) continue;
    const says = [found.length ? `${lineList(found)} ${found.length === 1 ? 'mentions' : 'mention'} what changed topic` : '', structure.length ? `what it says of the domain's topics may be out of date (${structure.join('; ')})` : ''].filter(Boolean);
    out.push(`${domain.rel}: ${says.join(', and ')}. Revise it, and its summary if that names topics.`);
  }

  // 6. Old addresses in plain words or code, which are not links and were not rewritten.
  const needles: string[] = [];
  for (const [was, now] of plan.principles) {
    const [topic, id] = cut(was, '#');
    if (cut(now, '#')[0] !== topic) needles.push(`${topic}#${id}`, `${topic.split('/')[1]}#${id}`);
    if (cut(now, '#')[1] !== id) needles.push(`#${id}`, `principles/${id}.md`);
  }
  for (const [was, now] of plan.notes) if (now.slug !== was) needles.push(was);
  for (const topic of [...plan.topics.keys(), ...plan.folded.keys()]) needles.push(topic);
  if (needles.length) {
    const escaped = [...new Set(needles)].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const old = new RegExp(`(?<![a-z0-9/-])(${escaped.join('|')})(?![a-z0-9-])`);
    for (const h of holders(after)) {
      const clean = withoutCode(h.doc.body).split('\n');
      const lines = h.doc.body.split('\n');
      const found: string[] = [];
      lines.forEach((line, i) => {
        if (isGenerated(h, h.doc.bodyLine + i)) return;
        // Links were rewritten or still reach what they reached, so only what stands outside them is checked.
        let outside = line;
        for (const m of (clean[i] ?? '').matchAll(WIKILINK)) outside = outside.slice(0, m.index ?? 0) + ' '.repeat(m[0].length) + outside.slice((m.index ?? 0) + m[0].length);
        const m = old.exec(outside);
        if (m) found.push(`${h.doc.bodyLine + i} ("${m[1]}")`);
      });
      if (found.length) out.push(`${h.doc.rel} still says an old address in plain words or code, which the move doesn't edit: ${found.length === 1 ? 'line' : 'lines'} ${found.join(', ')}.`);
    }
  }
  return out;
}

// ---- git ----

function git(root: string, args: string[], input?: string) {
  return spawnSync('git', args, { cwd: root, encoding: 'utf8', ...(input === undefined ? {} : { input }) });
}

/** Library-relative paths with uncommitted or untracked changes, or null when the library has no git history to compare with. */
function uncommitted(root: string): Set<string> | null {
  if (!exists(path.join(root, '.git')) && git(root, ['rev-parse', '--git-dir']).status !== 0) return null;
  const status = git(root, ['status', '--porcelain=v1', '-z', '-uall', '--', '.']);
  if (status.status !== 0) return null;
  // Git names paths from the top of its repository, which is the library unless someone keeps it inside a larger one.
  const prefix = git(root, ['rev-parse', '--show-prefix']).stdout.trim();
  const out = new Set<string>();
  const edited: string[] = [];
  const parts = status.stdout.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    if (entry.length < 4) continue;
    const names = [entry.slice(3)];
    // A rename is followed by the path it came from.
    if (entry[0] === 'R' || entry[0] === 'C') names.push(parts[++i] ?? '');
    for (const name of names) if (name.startsWith(prefix)) out.add(name.slice(prefix.length));
    if (entry.startsWith(' M') && names[0].startsWith(prefix)) edited.push(names[0].slice(prefix.length));
  }
  for (const rel of sameAsCommitted(root, edited)) out.delete(rel);
  return out;
}

/**
 * Of the files git lists as edited, the ones that hold exactly what is committed. Git looks at a file's size before
 * its content. A page committed while its working copy had CRLF line endings and written again with LF has the
 * committed content at another size, so git calls it modified until something stages it, and "git diff" shows
 * nothing. No session has work waiting in such a file, so a move doesn't wait for it.
 */
function sameAsCommitted(root: string, rels: string[]): string[] {
  if (!rels.length) return [];
  // Hashed as git would store them, line endings and all, and compared with what the index holds.
  const hashed = git(root, ['hash-object', '--stdin-paths'], rels.join('\n') + '\n');
  const index = git(root, ['ls-files', '-s', '-z']);
  const ids = hashed.stdout.trim().split('\n');
  if (hashed.status !== 0 || index.status !== 0 || ids.length !== rels.length) return [];
  const held = new Map<string, string>();
  for (const entry of index.stdout.split('\0')) {
    const tab = entry.indexOf('\t');
    if (tab < 0) continue;
    const [, id, stage] = entry.slice(0, tab).split(' ');
    if (stage === '0') held.set(entry.slice(tab + 1), id);
  }
  return rels.filter((rel, i) => held.get(rel) === ids[i].trim());
}

const findings = (report: Report, at: (rel: string) => string) => {
  const out = new Map<string, number>();
  for (const issue of [...report.errors, ...report.warnings]) {
    const key = `${issue.level === 'error' ? 'error' : 'warning'} ${at(issue.file)} [${issue.code}] ${issue.message}`;
    out.set(key, (out.get(key) ?? 0) + 1);
  }
  return out;
};

// ---- the move ----

/**
 * Moves or renames notes, principles and topics as one change. The caller holds the write lock and has checked that
 * this is the home session (cli.ts does both).
 */
export function moveThings(config: Config, requests: MoveRequest[], options: MoveOptions = {}): MoveResult {
  const root = config.library;
  const lib = loadLibrary(root);
  const plan = planMoves(lib, requests, options);
  const pins = readPins();
  const held = references(lib, pins);
  const real = snapshot(root);
  const copy = copyOf(root, real);
  try {
    // The checker's own rebuild of the generated parts runs first, so that what differs afterwards is the move's doing
    // and nothing that was already out of step.
    applyFixes(copy);
    const settled = snapshot(copy);
    const before = loadLibrary(copy);
    for (const made of plan.create) scaffold(copy, made);
    for (const r of plan.renames) {
      fs.mkdirSync(path.dirname(path.join(copy, r.to)), { recursive: true });
      fs.renameSync(path.join(copy, r.from), path.join(copy, r.to));
    }
    const edits = rewrites(before, loadLibrary(copy), plan);
    applyEdits(copy, edits);
    for (const [rel, bytes] of settled) {
      const at = path.join(copy, relAfter(plan, rel));
      const wrong = exists(at) ? onlyReferencesChanged(bytes.toString('utf8'), fs.readFileSync(at, 'utf8')) : 'it would be gone';
      if (wrong) fail('MOVE_REFUSED', `Nothing was moved or written. ${rel}: ${wrong}.`);
    }
    // Principles that arrive in a topic join the end of its list in the order they were named, or the order their
    // old page had them in. The list is ordered by the file names in it, so a bare line each is enough: applyFixes
    // writes the real ones. Left alone they would land in the order of their file names.
    const arriving = new Map<string, string[]>();
    for (const [was, to] of plan.principles) {
      const [from, topic] = [cut(was, '#')[0], cut(to, '#')[0]];
      if (topic !== (plan.topics.get(from) ?? from)) arriving.set(topic, [...(arriving.get(topic) ?? []), cut(to, '#')[1]]);
    }
    for (const [topic, ids] of arriving) {
      const file = path.join(copy, 'knowledge', topic, 'TOPIC.md');
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      const head = lines.findIndex(l => /^## principles\s*$/i.test(l));
      if (head < 0) continue;
      const next = lines.findIndex((l, i) => i > head && l.startsWith('## '));
      lines.splice(next < 0 ? lines.length : next, 0, ...ids.map(id => `- [${id}](principles/${id}.md)`), '');
      fs.writeFileSync(file, lines.join('\n'));
    }
    applyFixes(copy);
    const result = snapshot(copy);
    const after = loadLibrary(copy);
    const pinned = pinsAfter(pins, lib, after, plan);
    const proof = prove(held, after, pinned, plan);
    if (proof.problems.length)
      fail(
        'MOVE_REFUSED',
        `Nothing was moved or written. After this move ${count(proof.problems.length, 'reference')} would no longer reach what ${proof.problems.length === 1 ? 'it reaches' : 'they reach'} now:\n${proof.problems
          .slice(0, 40)
          .map(p => `- ${p}`)
          .join('\n')}${proof.problems.length > 40 ? `\n- and ${proof.problems.length - 40} more` : ''}`,
      );

    // What the move changes: the difference between the copy brought in step and the copy after the move.
    const changes: Change[] = [];
    const arrived = new Set<string>();
    for (const [rel, bytes] of settled) {
      const at = relAfter(plan, rel);
      arrived.add(at);
      const now = result.get(at);
      if (!now) fail('MOVE_REFUSED', `Nothing was moved or written. ${rel} would be gone after the move.`);
      if (at === rel && bytes.equals(now)) continue;
      const from = real.get(rel) ?? bytes;
      changes.push({ rel: at, ...(at === rel ? {} : { was: rel }), kind: at === rel ? 'changed' : 'moved', lines: from.equals(now) ? [] : changedLines(from.toString('utf8'), now.toString('utf8')) });
    }
    for (const [rel, bytes] of result) if (!arrived.has(rel)) changes.push({ rel, kind: 'new', lines: changedLines('', bytes.toString('utf8')) });
    changes.sort((a, b) => a.rel.localeCompare(b.rel));
    const pinLines = Object.keys(pins)
      .filter(folder => JSON.stringify(pins[folder]) !== JSON.stringify(pinned[folder]))
      .map(folder => `- ${folder}: ${pins[folder].join(', ')} -> ${pinned[folder].join(', ')}`);
    const todo = leftovers(lib, after, plan);

    const moved = changes.filter(c => c.kind === 'moved').length;
    const made = changes.filter(c => c.kind === 'new').length;
    const summary = [
      ...plan.said.map(s => `- ${s}`),
      '',
      `Files: ${moved} moved, ${changes.filter(c => c.kind === 'changed').length} more changed, ${made} new.`,
      `References: all ${proof.counts.total} in the library were resolved before and after, and each reaches what it reached. ${proof.counts.followed} point at something that moved and reach it at its new address. ${proof.counts.rewritten} were rewritten, in ${count(proof.counts.files, 'file')}: the ones that no longer read right from where they stand, a moved page's own links to what it left among them. ${proof.counts.unresolved ? `${proof.counts.unresolved} pointed at nothing before and ${proof.counts.unresolved === 1 ? 'is' : 'are'} as written.` : 'None pointed at nothing.'}`,
      ...(pinLines.length ? ['Pins:', ...pinLines] : []),
    ];
    const byFile = (full: boolean) =>
      changes.flatMap(c => {
        const head = `${c.rel}${c.was ? `  (was ${c.was})` : c.kind === 'new' ? '  (new)' : ''}`;
        return full ? [head, ...c.lines] : [`- ${head}${c.lines.length ? `: ${count(c.lines.length, 'line')}` : ''}`];
      });
    const left = todo.length
      ? ['', 'Left for you. The move carried addresses and never meaning, so these words may now be on the wrong page:', ...todo.map((t, i) => `${i + 1}. ${t}`)]
      : ['', 'Left for you: nothing was found that mentions what moved. Read the topic pages involved once all the same.'];
    const files = changes.map(({ rel, was, kind }) => ({ rel, ...(was ? { was } : {}), kind }));

    // Work in progress. A move commits the files it changed, whole, so it waits for any of them that hold uncommitted
    // edits: its commit would take those in under its own message. Files it doesn't touch can be in any state.
    // INDEX.md is generated whole, so an uncommitted one is rebuilt and left for whoever commits next.
    const dirty = uncommitted(root);
    const touched = new Set(changes.flatMap(c => [c.rel, ...(c.was ? [c.was] : [])]));
    const waiting = dirty ? [...dirty].filter(d => d !== 'INDEX.md' && (touched.has(d) || plan.renames.some(r => d.startsWith(r.from + '/')))).sort() : [];
    const blocked = waiting.length
      ? `${count(waiting.length, 'file')} this move would change ${waiting.length === 1 ? 'has' : 'have'} uncommitted edits, and the move's commit would take them in under its own message:\n${waiting
          .slice(0, 30)
          .map(w => `- ${w}`)
          .join('\n')}${waiting.length > 30 ? `\n- and ${waiting.length - 30} more` : ''}\nIf they are yours, commit them first (kf_check with a commit message). If another session is writing them, wait for its commit. Files the move doesn't touch can stay uncommitted.`
      : '';

    if (options.dryRun)
      return {
        applied: false,
        commit: '',
        files,
        references: proof.counts,
        todo,
        text: [
          'Preview. Nothing was written.',
          '',
          ...summary,
          '',
          'Every line that would change, by file:',
          ...byFile(true),
          ...left,
          '',
          blocked ? `As the library stands the move itself would be refused: ${blocked}` : 'Run it again without --dry-run to make the change.',
        ].join('\n'),
      };

    // ---- writing it to the library ----
    if (blocked) fail('UNCOMMITTED', `Nothing was moved or written. ${blocked}`);
    for (const [rel, bytes] of real) {
      const file = path.join(root, rel);
      if (!exists(file) || !fs.readFileSync(file).equals(bytes)) fail('BUSY', `Nothing was moved or written. ${rel} changed while the move was being worked out, so another session is writing. Run the move again.`);
    }
    const checked = checkLibrary(root);

    const undo: (() => void)[] = [];
    const back = () => {
      for (const step of undo.reverse()) {
        try {
          step();
        } catch {}
      }
    };
    const dirFor = (file: string) => {
      const missing: string[] = [];
      for (let dir = path.dirname(file); !exists(dir); dir = path.dirname(dir)) missing.unshift(dir);
      for (const dir of missing) {
        fs.mkdirSync(dir);
        undo.push(() => fs.rmdirSync(dir));
      }
    };
    const put = (rel: string, bytes: Buffer | null) => {
      const file = path.join(root, rel);
      const had = exists(file) ? fs.readFileSync(file) : null;
      if (bytes === null) return;
      if (had?.equals(bytes)) return;
      dirFor(file);
      fs.writeFileSync(file, bytes);
      undo.push(() => (had ? fs.writeFileSync(file, had) : fs.rmSync(file, { force: true })));
    };
    const configFile = configPath();
    let commit = '';
    try {
      for (const r of plan.renames) {
        const [a, b] = [path.join(root, r.from), path.join(root, r.to)];
        dirFor(b);
        fs.renameSync(a, b);
        undo.push(() => fs.renameSync(b, a));
      }
      for (const c of changes) put(c.rel, result.get(c.rel) ?? null);
      for (const made of plan.create.filter(c => c.includes('/')))
        for (const dir of ['principles', 'notes']) {
          const folder = path.join(root, 'knowledge', made, dir);
          if (exists(folder)) continue;
          fs.mkdirSync(folder, { recursive: true });
          undo.push(() => fs.rmdirSync(folder));
        }
      // The library now holds what the copy held, and nothing else moved: byte for byte, then by the proof again.
      const landed = snapshot(root);
      const expected = new Map([...real].map(([rel, bytes]) => [relAfter(plan, rel), bytes]));
      for (const c of changes) expected.set(c.rel, result.get(c.rel)!);
      if (landed.size !== expected.size || [...expected].some(([rel, bytes]) => !landed.get(rel)?.equals(bytes))) throw new Error('the files in the library differ from the change that was proved');
      const again = prove(held, loadLibrary(root), pinned, plan);
      if (again.problems.length) throw new Error(`in the library itself ${again.problems.length} references came out wrong, the first: ${again.problems[0]}`);

      if (pinLines.length) {
        const had = fs.readFileSync(configFile);
        undo.push(() => fs.writeFileSync(configFile, had));
        saveConfig(raw => {
          for (const folder of Object.keys(raw.pins ?? {})) if (pinned[folder]) raw.pins[folder] = pinned[folder];
        });
      }

      // One commit of exactly the files the move wrote, so work in progress elsewhere stays out of it.
      const only = [...new Set([...plan.renames.flatMap(r => [r.from, r.to]), ...changes.filter(c => !plan.renames.some(r => c.rel.startsWith(r.to + '/') || c.rel === r.to)).map(c => c.rel)])].filter(rel => !(rel === 'INDEX.md' && dirty?.has(rel)));
      const message = options.message?.trim() || `move: ${requests.length === 1 ? `${requests[0].from.trim()} -> ${requests[0].to.trim()}` : `${count(requests.length, 'move')}, ${requests[0].from.trim()} -> ${requests[0].to.trim()} and ${requests.length - 1} more`}${options.fold ? ' (folded)' : ''}`;
      const kept = ['log.md', '.gitignore'].map(name => [name, exists(path.join(root, name)) ? fs.readFileSync(path.join(root, name)) : null] as const);
      undo.push(() => {
        for (const [name, bytes] of kept) bytes ? fs.writeFileSync(path.join(root, name), bytes) : fs.rmSync(path.join(root, name), { force: true });
        // Takes back what a failed commit left staged, a hundred paths at a time to stay inside a command line.
        const staged = [...only, 'log.md'];
        for (let i = 0; i < staged.length; i += 100) git(root, ['reset', '-q', '--', ...staged.slice(i, i + 100)]);
      });
      commit = commitLibrary(root, message, only);
      if (!commit.startsWith('committed')) throw new Error(`git would not commit it (${commit})`);
    } catch (error: any) {
      back();
      // Say the library is as it was only after looking.
      const now = snapshot(root);
      const restored = now.size === real.size && [...real].every(([rel, bytes]) => now.get(rel)?.equals(bytes));
      fail(
        'MOVE_REFUSED',
        restored
          ? `Nothing was moved: the change was undone and the library is as it was. ${error?.message ?? error}`
          : `The move failed part-way and could not be fully undone: ${error?.message ?? error}. Run "git status" in ${root} to see what differs from the last commit. Every file the move wrote was committed and unedited when it started, so restoring those files from git loses nothing.`,
      );
    }

    // Search brings its index in step with the files on every question, and vectors are keyed by a page's text, so
    // both answer from the new addresses with nothing to do here. The next kf_check embeds any page whose words changed.
    const was = findings(checked, rel => relAfter(plan, rel));
    const report = checkLibrary(root);
    const is = findings(report, rel => rel);
    const fresh = [...is].flatMap(([key, n]) => Array(Math.max(0, n - (was.get(key) ?? 0))).fill(key));
    const cleared = [...was].flatMap(([key, n]) => Array(Math.max(0, n - (is.get(key) ?? 0))).fill(key));
    const checker = [
      '',
      `Checker: ${count(checked.errors.length, 'error')} and ${count(checked.warnings.length, 'warning')} before, ${count(report.errors.length, 'error')} and ${count(report.warnings.length, 'warning')} after.${fresh.length || cleared.length ? '' : ' The same findings, none new and none gone.'}`,
      ...(fresh.length ? [`New (${fresh.length}):`, ...fresh.map(f => `- ${clip(f, 400)}`)] : []),
      ...(cleared.length ? [`No longer reported (${cleared.length}):`, ...cleared.map(f => `- ${clip(f, 400)}`)] : []),
    ];
    return {
      applied: true,
      commit,
      files,
      references: proof.counts,
      todo,
      text: [
        `Moved. Library ${commit}; "git revert" on that commit undoes the whole move.${dirty?.has('INDEX.md') ? ' INDEX.md had uncommitted changes, so it was rebuilt and left out of the commit.' : ''}`,
        '',
        ...summary,
        '',
        'Files changed:',
        ...byFile(false),
        ...checker,
        ...left,
        ...(todo.length ? ['', 'When those are done, run kf_check and commit.'] : []),
      ].join('\n'),
    };
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
}
