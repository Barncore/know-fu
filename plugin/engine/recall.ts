// Reading from the library: orientation (brief), answering (recall), one thing in full (read),
// and how two ideas connect (connect). Each returns Markdown sized for a model's context.
import path from 'node:path';
import type { Config } from './config.ts';
import type { Semantic } from './embed.ts';
import { asList, asText } from './frontmatter.ts';
import {
  DOMAIN_PLACEHOLDER,
  STATES,
  STATE_WORDS,
  backing,
  evidenceKeys,
  familyOf,
  imageFiles,
  keyRanges,
  noteBySlug,
  notePrinciples,
  notesUnder,
  isRetired,
  resolveLink,
  resolveLoc,
  sourceByKey,
  sourceLabel,
  sourceName,
  sourceState,
  topicByPath,
  topicSourceKeys,
  unitLabel,
  unitText,
} from './library.ts';
import type { Doc, Domain, Note, Library, Principle, Source, Topic } from './library.ts';
import { search } from './search.ts';
import type { Hit } from './search.ts';
import { findSource, readUnits, viewUnit } from './sources.ts';
import { exists, fail, formatTime, parseTime, readText, tokens } from './util.ts';

const firstSentence = (text: string) => (/^.*?[.!?](?=\s|$)/.exec(text.trim())?.[0] ?? text.trim()).trim();

function findPrinciple(lib: Library, ref: string): { topic: Topic; principle: Principle } | null {
  const [topicPath, id] = ref.split('#');
  const topic = lib.topics.find(t => t.path === topicPath);
  const principle = topic?.principles.find(p => p.id === id);
  return topic && principle ? { topic, principle } : null;
}

function requireTopic(lib: Library, ref: string): Topic {
  const topic = topicByPath(lib, ref);
  if (!topic) fail('NOT_FOUND', `No topic "${ref}". Topics: ${lib.topics.map(t => t.path).join(', ') || 'none yet'}.`);
  return topic;
}

/** The domain a bare name opens. A note, a topic, a source or an idea that answers to the name keeps it, as it did before domains could be read. */
function domainNamed(lib: Library, ref: string): Domain | undefined {
  const taken = noteBySlug(lib, ref) || topicByPath(lib, ref) || lib.sources.some(s => s.id === ref || s.key === ref.toUpperCase()) || lib.ideas.some(i => i.slug === ref);
  return taken ? undefined : lib.domains.find(d => d.name === ref);
}

/** Whether a domain page says anything beyond its title and the sentence it was created with. */
function domainSays(domain: Domain): boolean {
  const said = domain.body.replace(/^\s*# .*(\n|$)/, '').trim();
  return said !== '' && said !== DOMAIN_PLACEHOLDER;
}

// ---- brief ----

/** The short form a pinned project gets at session start: the frame's opening and each principle in a sentence. */
export function compactTopic(topic: Topic, limit = 2600): string {
  const out = [`### ${asText(topic.fm.title) || topic.slug} (\`${topic.path}\`)`, '', asText(topic.fm.summary)];
  const opening = topic.frame.split(/\n\s*\n/)[0]?.trim();
  if (opening) out.push('', opening);
  out.push('', 'Principles:');
  for (const p of topic.principles) out.push(`- **${p.title}.** ${p.summary || firstSentence(p.statement)}`);
  let text = out.join('\n');
  if (text.length > limit) text = text.slice(0, limit).replace(/\n[^\n]*$/, '') + '\n- …';
  return text;
}

/**
 * Every source in the library, each named once at the level where its name means something. A teacher's or a work's
 * sources share a line: how many, how far along, their keys with numbered runs folded, and the topics they feed. A
 * single work is named by key under the topic whose page lists it with author and title. A source on no topic page
 * has nowhere else to be seen, so it is named here by title. Every key is on the page or inside a run, so a reader
 * knows the whole library's sources and can place any citation. The list this replaces named 288 titles in a line,
 * came to five sixths of the overview, and left the reader to work out who the teachers were.
 */
export function sourceMap(lib: Library): string[] {
  if (!lib.sources.length) return [];
  const states = (group: Source[]) => STATES.map(state => [state, group.filter(s => sourceState(s) === state).length] as const).filter(([, n]) => n);
  const counted = (group: Source[]) =>
    states(group)
      .map(([state, n]) => `${n} ${STATE_WORDS[state]}`)
      .join(', ');
  // "98 sources, compiled" when they all stand alike, and the count of each state when they don't.
  const tally = (group: Source[]) => (states(group).length === 1 ? STATE_WORDS[states(group)[0][0]] : counted(group));
  const keys = (group: Source[]) => keyRanges(group.map(s => s.key)).join(', ');
  const fed = new Map<string, string[]>();
  for (const topic of lib.topics) for (const key of topicSourceKeys(lib, topic)) fed.set(key, [...(fed.get(key) ?? []), topic.path]);
  const families = new Map<string, Source[]>();
  for (const source of lib.sources) families.set(familyOf(source), [...(families.get(familyOf(source)) ?? []), source]);
  // The name most of a family's sources carry. A family set by hand can hold more than one first author.
  const named = (group: Source[]) => {
    const names = new Map<string, number>();
    for (const s of group) names.set(sourceName(s), (names.get(sourceName(s)) ?? 0) + 1);
    return [...names].sort((a, b) => b[1] - a[1])[0][0];
  };
  const all = [...families.values()];
  const out = [`Sources: ${lib.sources.length} (${counted(lib.sources)}).`];

  const bodies = all.filter(group => group.length > 1).sort((a, b) => b.length - a.length || named(a).localeCompare(named(b)));
  if (bodies.length) {
    out.push('', "By teacher or body of work. One teacher's sources count once as support:");
    for (const group of bodies) {
      const topics = new Map<string, number>();
      for (const s of group) for (const t of fed.get(s.key) ?? []) topics.set(t, (topics.get(t) ?? 0) + 1);
      const byDomain = new Map<string, string[]>();
      for (const [t] of [...topics].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
        const [domain, ...rest] = t.split('/');
        byDomain.set(domain, [...(byDomain.get(domain) ?? []), rest.join('/')]);
      }
      const feeds = [...byDomain].map(([domain, names]) => `${domain}: ${names.join(', ')}`).join('; ');
      out.push(`- ${named(group)}: ${group.length} sources, ${tally(group)}. Keys ${keys(group)}. ${feeds ? `Feeds ${feeds}` : 'On no topic page yet'}.`);
    }
  }

  const singles = all.filter(group => group.length === 1).map(group => group[0]);
  const placed = singles.filter(s => fed.has(s.key));
  if (placed.length) {
    out.push('', `Single works, by the topic whose page lists them with author and title (${placed.length}; a work can feed more than one topic):`);
    for (const topic of lib.topics) {
      const here = placed.filter(s => fed.get(s.key)!.includes(topic.path));
      if (!here.length) continue;
      const open = here.filter(s => sourceState(s) !== 'compiled');
      out.push(`- ${topic.path}: ${here.length}: ${keys(here)}.${open.length === here.length ? ' None compiled yet.' : open.length ? ` Not yet compiled: ${keys(open)}.` : ''}`);
    }
  }

  const loose = singles.filter(s => !fed.has(s.key));
  if (loose.length) {
    out.push('', `On no topic page yet, so named here (${loose.length}):`);
    for (const s of loose) out.push(`- ${s.key} "${asText(s.fm.title)}" (${STATE_WORDS[sourceState(s)]})`);
  }
  return out;
}

export function brief(lib: Library, topicRef?: string): string {
  if (topicRef) {
    const topic = requireTopic(lib, topicRef);
    const notes = lib.notes.filter(a => a.topic === topic.path && !isRetired(a));
    const sources = [...new Set([...topic.principles.flatMap(p => evidenceKeys(p)).filter(key => sourceByKey(lib, key)), ...notes.flatMap(a => asList(a.fm.sources)).filter(key => sourceByKey(lib, key))])];
    return [
      `# ${asText(topic.fm.title) || topic.slug} (\`${topic.path}\`)`,
      '',
      `${asText(topic.fm.summary)} Updated ${asText(topic.fm.updated)}; ${topic.principles.length} principles, ${notes.length} notes, sources: ${sources.map(key => sourceLabel(sourceByKey(lib, key)!)).join(', ') || 'none'}.`,
      '',
      // The page's own title line repeats the heading above.
      topic.body.trim().replace(/^# .*\n+/, ''),
      '',
      '---',
      `This page is the frame and the list of principles. For one principle in full (its reasoning, its limits, what each source brings and the notes under it), kf_read ref "${topic.path}#<id>", where the id is the file name in its link. For a note, kf_read with its name. For a specific question, kf_recall with topic "${topic.path}".`,
    ].join('\n');
  }
  const out = ['# Know Fu library', ''];
  if (!lib.topics.length) out.push('The library is empty. Ingest a source from a session opened in the library folder.');
  for (const domain of lib.domains) {
    out.push(`## ${asText(domain.fm.title) || domain.name}`, '', asText(domain.fm.summary), '');
    for (const t of lib.topics.filter(t => t.domain === domain.name)) {
      const notes = lib.notes.filter(a => a.topic === t.path && !isRetired(a));
      out.push(`- \`${t.path}\`: ${asText(t.fm.summary)} (${t.principles.length} principles, ${notes.length} notes)`);
    }
    // Named only when the page has something to say and its name opens it, so the line never sends a reader to the wrong thing.
    if (domainSays(domain) && domainNamed(lib, domain.name)) out.push(`The domain page says what holds across these topics: kf_read ref "${domain.name}".`);
    out.push('');
  }
  out.push(...sourceMap(lib));
  const waiting = [lib.ideas.length ? `Ideas on file: ${lib.ideas.length}.` : '', lib.inbox.length ? `Inbox: ${lib.inbox.length} saved ${lib.inbox.length === 1 ? 'item' : 'items'} not yet woven in.` : ''].filter(Boolean);
  if (waiting.length) out.push(...(lib.sources.length ? [''] : []), ...waiting);
  out.push('', `Next: kf_brief with a topic path loads that topic's frame and principles. kf_recall answers a specific question.${lib.sources.length ? ' kf_source with action "list" names every source by title.' : ''}`);
  return out.join('\n');
}

// ---- recall ----

export type RecallOptions = {
  query: string | string[];
  topic?: string;
  /** Approximate token budget for the whole briefing. */
  budget?: number;
  /** "notes" loads the best notes whole; "gists" returns one line each, to choose from. */
  load?: 'notes' | 'gists';
  /** Note names the caller already holds; they are listed, not loaded again. */
  seen?: string[];
  ideas?: boolean;
};

type Ranked = { hit: Hit; score: number };

function rank(lib: Library, queries: string[], topic: string | undefined, ideas: boolean, semantic?: Semantic | null): { notes: Ranked[]; principles: Ranked[]; ideaHits: Ranked[] } {
  const merged = new Map<string, Ranked>();
  for (const query of queries) {
    const hits = search(lib, query, { tiers: ['principle', 'note', ...(ideas ? (['idea'] as const) : [])], limit: 30, topic });
    const top = hits[0]?.score || 1;
    for (const hit of hits) {
      const normal = hit.score / top;
      const key = `${hit.tier}:${hit.ref}`;
      const had = merged.get(key);
      // A match for several sub-questions rises, but each sub-question's best match keeps a full score.
      if (had) {
        had.score = Math.max(had.score, normal) + 0.25 * Math.min(had.score, normal);
        had.hit.coverage = Math.max(had.hit.coverage, hit.coverage);
      } else merged.set(key, { hit, score: normal });
    }
  }
  // The semantic channel, when there is one. Each match is scored by how far it stands above the library's
  // average closeness to the question, so a channel that finds everything mildly similar adds nothing.
  // A close match in meaning joins the ranking even when it shares none of the question's words.
  if (semantic && semantic.top > semantic.mean) {
    for (const [ref, found] of semantic.hits) {
      if (found.tier === 'topic') continue;
      const lift = (found.sim - semantic.mean) / (semantic.top - semantic.mean);
      if (lift <= 0) continue;
      const key = `${found.tier}:${ref}`;
      const had = merged.get(key);
      if (had) had.score += 0.8 * lift;
      else if (lift >= 0.6) {
        const note = found.tier === 'note' ? noteBySlug(lib, ref) : undefined;
        const principle = found.tier === 'principle' ? findPrinciple(lib, ref) : null;
        const home = note?.topic ?? principle?.topic.path ?? '';
        if ((!note && !principle) || (topic && home !== topic)) continue;
        const title = note ? asText(note.fm.title) : principle!.principle.title;
        const summary = note ? asText(note.fm.summary) : principle!.principle.summary || principle!.principle.statement;
        merged.set(key, { hit: { tier: found.tier, ref, topic: home, title, summary, score: 0, snippet: '', coverage: 0 }, score: 0.8 * lift });
      }
    }
  }
  const all = [...merged.values()];
  const principles = all.filter(r => r.hit.tier === 'principle').sort((a, b) => b.score - a.score);
  const strength = new Map(principles.map(p => [p.hit.ref, p.score]));
  const notes = all.filter(r => r.hit.tier === 'note');
  for (const r of notes) {
    const note = noteBySlug(lib, r.hit.ref);
    if (!note) continue;
    // A note under a principle the question matched is likelier to be what the question is about.
    for (const p of notePrinciples(note)) r.score += 0.15 * (strength.get(p.includes('#') ? p : `${note.topic}#${p}`) ?? 0);
  }
  notes.sort((a, b) => b.score - a.score);
  return { notes, principles, ideaHits: all.filter(r => r.hit.tier === 'idea').sort((a, b) => b.score - a.score) };
}

function noteBlock(lib: Library, note: Note): string {
  const facts = [`\`${note.slug}\``, asText(note.fm.kind), `sources: ${
    asList(note.fm.sources)
      .map(key => {
        const source = sourceByKey(lib, key);
        return source ? sourceLabel(source) : key;
      })
      .join(', ') || 'none'
  }`];
  if (asText(note.fm.basis) !== 'source') facts.push(`basis: ${asText(note.fm.basis)}`);
  // The note's own headings sit under this briefing's headings, so they move down two levels.
  const body = note.body.trim().replace(/^(#{1,4}) /gm, (_, marks) => '#'.repeat(Math.min(6, marks.length + 2)) + ' ');
  // Recall carries text only. A picture is in a note because the words fall short, so say where to see it.
  const pictures = imageFiles(note).filter(f => exists(f)).length;
  const see = pictures ? `\n\n(${pictures === 1 ? 'A picture' : `${pictures} pictures`} in this note: kf_read ref "${note.slug}" shows ${pictures === 1 ? 'it' : 'them'}.)` : '';
  return `### ${asText(note.fm.title)}\n${facts.join(' · ')}\n\n${body}${see}`;
}

const DISPUTE = new Set(['conflicts with', 'qualifies']);

/** Notes that dispute or qualify the loaded ones. These travel with what they qualify, whatever the budget. */
function disputes(lib: Library, loaded: Note[]): string[] {
  const held = new Set(loaded.map(a => a.slug));
  const lines = new Map<string, string>();
  const flag = (other: Note, text: string) => {
    if (!held.has(other.slug) && !isRetired(other)) lines.set(`${other.slug}|${text}`, `- \`${other.slug}\` ${text}: ${asText(other.fm.summary)}`);
  };
  for (const note of loaded)
    for (const link of note.links) {
      if (!DISPUTE.has(link.verb)) continue;
      const target = resolveLink(lib, link.to, link.anchor, note.topic);
      if (target?.type === 'note') flag(target.note, `(${note.slug} ${link.verb} it)`);
    }
  for (const other of lib.notes) {
    if (held.has(other.slug)) continue;
    for (const link of other.links) {
      if (!held.has(link.to)) continue;
      if (DISPUTE.has(link.verb)) flag(other, `${link.verb} ${link.to}`);
      else if (asText(other.fm.kind) === 'debate') flag(other, `is a debate that involves ${link.to}`);
    }
  }
  return [...lines.values()];
}

export function recall(lib: Library, options: RecallOptions, semantic?: Semantic | null): string {
  const queries = (Array.isArray(options.query) ? options.query : [options.query]).map(q => String(q ?? '').trim()).filter(Boolean);
  if (!queries.length) fail('INVALID', 'Give kf_recall a query: the question in plain words, or a list of sub-questions.');
  const topic = options.topic ? requireTopic(lib, options.topic).path : undefined;
  // The first note always loads whole; the budget decides what comes beside it. Notes run about 1.44 tokens a word,
  // so a 3,500-word method costs about 4,900 tokens, and at 10,000 a typical note (about 1,050) still fits beside it.
  const budget = Math.max(400, options.budget ?? 10000);
  const seen = new Set(options.seen ?? []);
  const { notes, principles, ideaHits } = rank(lib, queries, topic, !!options.ideas, semantic);
  const out: string[] = [`# Recall: ${queries.join(' / ')}`, ''];
  let spent = 0;
  const say = (text: string) => {
    out.push(text);
    spent += tokens(text) + 1;
  };

  // A source passage is offered only when it holds most of what the question asks about. A page that shares
  // a common word or two looks like evidence and isn't.
  const pageHits = search(lib, queries.join(' '), { tiers: ['map', 'page'], limit: 8 })
    .filter(hit => hit.coverage >= 0.45)
    .slice(0, 5);
  const best = Math.max(0, ...notes.slice(0, 5).map(r => r.hit.coverage), ...principles.slice(0, 3).map(r => r.hit.coverage));
  // Meaning can stand in for words: when no note shares the question's key terms but one is close in
  // meaning, that is a vocabulary gap between the question and the library, not a gap in the library.
  const byMeaning = best < 0.3 && !!semantic?.strong;
  if (best < 0.3 && !byMeaning) {
    say(`Nothing in the compiled library${topic ? ` under ${topic}` : ''} clearly answers this${notes.length ? ': the nearest notes share only its common words' : ''}.`);
    const leads = semantic
      ? [...semantic.hits.entries()]
          .filter(([, h]) => h.tier !== 'topic' && h.sim >= semantic.mean + 0.6 * (semantic.top - semantic.mean))
          .sort((a, b) => b[1].sim - a[1].sim)
          .slice(0, 4)
      : [];
    if (leads.length) {
      // Useful when inventing or borrowing across fields: the library may hold the same idea under other words.
      say('\n## Closest in meaning (a lead to follow, not an answer)\n');
      for (const [ref, lead] of leads) {
        const note = lead.tier === 'note' ? noteBySlug(lib, ref) : undefined;
        const principle = lead.tier === 'principle' ? findPrinciple(lib, ref) : null;
        if (note) say(`- \`${note.slug}\` (${asText(note.fm.kind)}, ${note.topic}): ${asText(note.fm.summary)}`);
        else if (principle) say(`- principle \`${ref}\`: ${principle.principle.statement}`);
      }
    } else if (notes.length) {
      say('\n## Nearest notes (probably not about this)\n');
      for (const r of notes.slice(0, 4)) {
        const note = noteBySlug(lib, r.hit.ref);
        if (note) say(`- \`${note.slug}\` (${asText(note.fm.kind)}, ${note.topic}): ${asText(note.fm.summary)}`);
      }
    }
    if (pageHits.length) {
      say('\n## In the sources\n\nThe original text does speak to it here. Read these with kf_read (ref = the source key, loc = the locator).\n');
      for (const hit of pageHits) say(`- ${hit.ref}: ${hit.snippet}`);
    } else say('\nThe source text has no close match either. Treat this as a gap: say the library does not cover it, and name the kind of source that would. If the library may use other words for it, try those.');
    return out.join('\n');
  }

  if (byMeaning) say("No note uses this question's key terms. What follows was matched by meaning, so check that it is about what you asked.\n");

  // Which notes to load: the best ones, while they stay close to the top score and fit the budget.
  const top = notes[0]?.score ?? 0;
  const loaded: Note[] = [];
  const listed: Ranked[] = [];
  const noteBudget = budget * 0.72;
  let noteTokens = 0;
  for (const r of notes) {
    const note = noteBySlug(lib, r.hit.ref);
    if (!note) continue;
    const size = tokens(note.body) + 40;
    const wanted = options.load !== 'gists' && !seen.has(note.slug) && r.score >= top * 0.55 && (loaded.length === 0 || noteTokens + size <= noteBudget);
    if (wanted) {
      loaded.push(note);
      noteTokens += size;
    } else listed.push(r);
  }

  // Principles in play: those governing what was loaded, then any the question matched directly.
  const inPlay = new Map<string, { topic: Topic; principle: Principle }>();
  for (const note of loaded)
    for (const p of notePrinciples(note)) {
      const found = findPrinciple(lib, p.includes('#') ? p : `${note.topic}#${p}`);
      if (found) inPlay.set(`${found.topic.path}#${found.principle.id}`, found);
    }
  for (const r of principles.slice(0, 4)) {
    const found = findPrinciple(lib, r.hit.ref);
    if (found && r.score >= 0.5) inPlay.set(r.hit.ref, found);
  }
  if (inPlay.size) {
    say('## Principles in play\n');
    for (const { topic: t, principle: p } of [...inPlay.values()].slice(0, 7)) say(`- **${p.title}** (\`${t.path}#${p.id}\`; ${p.support}, ${backing(lib, p)}): ${p.statement}${p.breaks ? ` *Breaks when:* ${p.breaks}` : ''}${p.merit ? ` *Merit:* ${p.merit}` : ''}`);
    say('');
  }

  if (loaded.length) {
    say('## Notes\n');
    for (const note of loaded) say(noteBlock(lib, note) + '\n');
  }

  const caveats = disputes(lib, loaded);
  if (caveats.length) {
    say('## Disputes and qualifications\n\nThese bear on what is loaded above. Read them before relying on it.\n');
    for (const line of caveats) say(line);
    say('');
  }

  const rest = listed.slice(0, options.load === 'gists' ? 14 : 8);
  if (rest.length) {
    say(options.load === 'gists' ? '## Matching notes\n' : '## Also relevant, not loaded\n');
    for (const r of rest) {
      const note = noteBySlug(lib, r.hit.ref)!;
      say(`- \`${note.slug}\` (${asText(note.fm.kind)}, ${note.topic})${seen.has(note.slug) ? ' [you have this]' : ''}: ${asText(note.fm.summary)}`);
    }
    say('');
  }
  if (ideaHits.length) {
    say('## Ideas on file (candidates, never evidence)\n');
    for (const r of ideaHits.slice(0, 5)) {
      const idea = lib.ideas.find(i => i.slug === r.hit.ref)!;
      say(`- \`${idea.slug}\` [${asText(idea.fm.status)}]: ${asText(idea.fm.summary)}`);
    }
    say('');
  } else if (options.ideas) say('No ideas on file match this.\n');
  if (pageHits.length && spent < budget) {
    say('## In the sources\n\nWhere the original text speaks to this, for detail or to check a claim (kf_read with ref = the key, loc = the locator).\n');
    for (const hit of pageHits) if (spent < budget * 1.1) say(`- ${hit.ref}: ${hit.snippet}`);
    say('');
  }
  out.push('---', `Loaded ${loaded.length} ${loaded.length === 1 ? 'note' : 'notes'}, about ${spent} tokens. Open any listed note with kf_read ref "<name>".${semantic ? ' Ranked by words and by meaning.' : ''}`);
  return out.join('\n');
}

// ---- read ----

/** `around`: how many transcript lines either side of a bare moment a read of several places shows (default 1). */
export type ReadOptions = { ref: string; loc?: string; view?: 'text' | 'image' | 'layout' | 'screen' | 'filmstrip'; box?: string; around?: number };
/** `image` is the first of `images`, kept for callers that show one. */
export type ReadResult = { text: string; image?: string; images?: string[] };

/** A note or principle comes back with the pictures it shows: they are there because the words alone fall short. */
function withPictures(doc: Doc): ReadResult {
  const text = readText(doc.file);
  const images = imageFiles(doc).filter(f => exists(f)).slice(0, 8);
  return images.length ? { text: `${text}\n\n(${images.length === 1 ? 'The picture this shows is' : `The ${images.length} pictures this shows are`} attached.)`, image: images[0], images } : { text };
}

export function read(lib: Library, config: Config, options: ReadOptions, guides?: string): ReadResult {
  const ref = String(options.ref ?? '').trim();
  if (!ref) fail('INVALID', 'Give kf_read a ref: a note name, a topic path, a source key, "index", or "guide:<name>".');
  // Several places, or citations pasted whole ("[ATK 0:20] [WKH s.3]"), come back in one reply.
  const firstWord = ref.replace(/^\[/, '').split(/[\s\]]/)[0];
  const placesInRef = ref.includes('[') || (/\s/.test(ref) && Boolean(sourceNamed(lib, firstWord)));
  if (placesInRef || /[\s,;[]/.test(String(options.loc ?? '').trim())) {
    const places = parsePlaces(lib, `${ref} ${options.loc ?? ''}`);
    const found = places.filter((p): p is Place => 'loc' in p);
    if (options.view && options.view !== 'text') {
      if (found.length !== 1 || places.length !== 1) fail('INVALID', `A view shows one place at a time; got ${places.length}.`);
      return read(lib, config, { ...options, ref: found[0].source.key, loc: found[0].loc });
    }
    if (found.length === 1 && places.length === 1) return { text: readUnits(found[0].source, found[0].loc) };
    return { text: readPlaces(places, { around: options.around }) };
  }
  if (ref.startsWith('guide:')) {
    const name = ref.slice(6).replace(/[^a-z-]/g, '');
    const file = guides ? path.join(guides, name === 'skill' ? '../SKILL.md' : `${name}.md`) : '';
    if (!file || !exists(file)) fail('NOT_FOUND', `No guide "${name}". Guides: skill, ingest, video, format, use.`);
    return { text: readText(file) };
  }
  if (ref === 'index') {
    const file = path.join(lib.root, 'INDEX.md');
    return { text: exists(file) ? readText(file) : brief(lib) };
  }
  if (options.loc || options.view) {
    const source = findSource(lib, ref);
    if (options.view && options.view !== 'text') {
      if (!options.loc && options.view !== 'filmstrip') fail('INVALID', 'Name the page or moment to view in loc, like "p.112" or "12:34".');
      const viewed = viewUnit(config, source, options.loc, options.view, options.box);
      if (!viewed.paths?.length) return { text: options.view === 'layout' ? `===== ${source.key} ${options.loc} (layout) =====\n${viewed.text}` : (viewed.text ?? '') };
      return { text: `${viewed.text}\n${viewed.paths.join('\n')}`, image: viewed.paths[0], images: viewed.paths };
    }
    return { text: readUnits(source, options.loc!) };
  }
  const note = noteBySlug(lib, ref);
  if (note) return withPictures(note);
  if (ref.includes('#')) {
    const found = findPrinciple(lib, ref);
    if (found) return withPictures(found.principle);
  }
  const topic = lib.topics.find(t => t.path === ref);
  if (topic) return { text: brief(lib, topic.path) };
  const source = lib.sources.find(s => s.id === ref || s.key === ref.toUpperCase());
  if (source) return { text: readText(source.file) };
  const idea = lib.ideas.find(i => i.slug === ref);
  if (idea) return { text: readText(idea.file) };
  const bySlug = topicByPath(lib, ref);
  if (bySlug) return { text: brief(lib, bySlug.path) };
  const domain = domainNamed(lib, ref);
  if (domain) return { text: readText(domain.file) };
  const near = search(lib, ref.replace(/-/g, ' '), { tiers: ['note', 'principle', 'topic'], limit: 5 });
  fail('NOT_FOUND', `Nothing is named "${ref}".${near.length ? ` Close: ${near.map(h => h.ref).join(', ')}.` : ''}`);
}

// ---- several places in one read ----
//
// Five ingest threads wrote their own line printers to read the moments a page cites, about 370 runs in two of them
// (December 2026): one transcript line per citation, several lessons in one call, citations pasted with their brackets.
// A read of several places does that job. A bare moment shows the line it falls in with one either side, the window
// the checker holds a quotation to; a time range shows its lines from the one its start falls in; a page or a section
// shows whole, as a read of one place does.

/** One place to read, or a word in the list that names nothing, kept so the reply can say so where it stood. */
type Place = { source: Source; loc: string };
type Unplaced = { error: string };

/** A locator as a citation writes it: "p.12", "p.40-41", "s.3", "12:34", "1:02:03", "12:30-15:00". */
const LOCATOR = /^(?:(?:p|s)\.\d+(?:-\d+)?|\d{1,2}:\d{2}(?::\d{2})?(?:-\d{1,2}:\d{2}(?::\d{2})?)?)$/;
/** The longest reply, as for one place: about 6,000 tokens, which also fits under a shell's inline output limit. */
const MOST = 24000;

function sourceNamed(lib: Library, word: string): Source | undefined {
  return lib.sources.find(s => s.id === word) ?? lib.sources.find(s => s.key === word.toUpperCase());
}

/**
 * Places from a list such as "ATK 2:17 5:40 WKH p.3" or "[ATK 0:20] [WKH s.3] [ATK 1:10 screen]": a source key or
 * id sets the source for the locators after it. Brackets, commas, semicolons and the word "screen" are dropped.
 */
export function parsePlaces(lib: Library, list: string): (Place | Unplaced)[] {
  const words = list
    .replace(/[[\]]/g, ' ')
    .split(/[\s,;]+/)
    .filter(w => w && w.toLowerCase() !== 'screen');
  const places: (Place | Unplaced)[] = [];
  let source: Source | undefined;
  for (const word of words) {
    if (LOCATOR.test(word)) {
      if (source) places.push({ source, loc: word });
      else places.push({ error: `${word}: name a source before it, like "WKH ${word}"` });
      continue;
    }
    const named = sourceNamed(lib, word);
    if (named) source = named;
    else places.push({ error: `"${word}" is neither a place (like p.12, s.3, 12:34 or 12:30-15:00) nor a source key` });
  }
  if (!places.length) fail('INVALID', `Name the places to read after the source, like "${source?.key ?? 'WKH'} p.12 p.40-41" or "ATK 2:17 5:40".`);
  return places;
}

type Timed = { at: number; text: string };
const timedCache = new Map<string, Timed[]>();

/** A recording's transcript as lines, each with the second it starts. A line without a time belongs to the one before. */
function timedLines(source: Source): Timed[] {
  const cached = timedCache.get(source.dir);
  if (cached && cached.length) return cached;
  const lines: Timed[] = [];
  source.units.forEach((unit, i) => {
    if (unit.kind !== 'time') return;
    for (const raw of unitText(source, i).split('\n')) {
      const m = /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.*)$/.exec(raw);
      if (m) lines.push({ at: parseTime(m[1])!, text: m[2] });
      else if (lines.length && raw.trim()) lines[lines.length - 1].text += `\n${raw}`;
    }
  });
  timedCache.set(source.dir, lines);
  return lines;
}

const lineOf = (l: Timed) => `[${formatTime(l.at)}] ${l.text}`;

/** The text one place stands for, cut to `room` characters; `rest` is the locator to continue from when it was cut. */
function placeText(place: Place, around: number, room: number): { text: string; rest?: string } {
  const { source, loc } = place;
  const timed = /:/.test(loc) && source.units.some(u => u.kind === 'time');
  if (!timed) {
    // readUnits says itself where it stopped, so a long page range carries on from the right page.
    const text = readUnits(source, loc, room);
    return { text, rest: /\(stopped at [^\n]*; continue with loc "([^"]+)"\)/.exec(text)?.[1] };
  }
  const range = resolveLoc(source, loc, { pastEnd: true });
  const first = source.units[0];
  const last = source.units.at(-1)!;
  if (!range) fail('NOT_FOUND', `${source.key} has no "${loc}". It runs from ${first ? unitLabel(first) : '?'} to ${unitLabel(last)}.`);
  const lines = timedLines(source);
  const [from, to] = loc.split('-').map(t => parseTime(t)!);
  const at = (t: number) => Math.max(0, lines.findLastIndex(l => l.at <= t));
  let a: number;
  let b: number;
  if (to === undefined) {
    a = Math.max(0, at(from) - around);
    b = Math.min(lines.length - 1, at(from) + around);
  } else {
    a = at(from);
    b = at(to);
  }
  const out = [`===== ${source.key} ${loc} =====`];
  let size = out[0].length;
  for (let i = a; i <= b; i++) {
    const line = lineOf(lines[i]);
    if (i > a && size + line.length + 1 > room) return { text: out.join('\n'), rest: `${formatTime(lines[i].at)}-${formatTime(to ?? lines[b].at)}` };
    out.push(line);
    size += line.length + 1;
  }
  const ends = last.end ?? last.n;
  if (to !== undefined && to > ends) out.push(`(${source.key} ends at ${formatTime(ends)}, before the ${formatTime(to)} asked for: this is all of it.)`);
  return { text: out.join('\n') };
}

/** Several places in one reply, in the order asked, each under a line naming it. */
export function readPlaces(places: (Place | Unplaced)[], options: { around?: number; most?: number } = {}): string {
  const around = Math.max(0, Math.min(20, Math.floor(options.around ?? 1)));
  const most = options.most ?? MOST;
  const parts: string[] = [];
  let size = 0;
  for (let i = 0; i < places.length; i++) {
    const place = places[i];
    if ('error' in place) {
      parts.push(`(not read: ${place.error})`);
      continue;
    }
    let shown: { text: string; rest?: string };
    try {
      // A place late in a long reply still gets room for a page or two; past that it waits for another call.
      shown = placeText(place, around, Math.max(Math.min(2000, most), most - size));
    } catch (error: any) {
      parts.push(`(not read: ${error?.message ?? error})`);
      continue;
    }
    if (parts.length && size + shown.text.length > most) {
      const left = places.slice(i).filter((p): p is Place => 'loc' in p);
      parts.push(`(stopped before ${place.source.key} ${place.loc} to keep this reply readable. Not shown, to ask for in another call: ${left.map(p => `${p.source.key} ${p.loc}`).join(' ')})`);
      return parts.join('\n\n');
    }
    parts.push(shown.text);
    size += shown.text.length;
    if (shown.rest) {
      const left = places.slice(i + 1).filter((p): p is Place => 'loc' in p);
      const cut = /:/.test(place.loc) ? `(stopped inside ${place.source.key} ${place.loc} to keep this reply readable. ` : '(';
      parts.push(`${cut}Continue in another call with: ${place.source.key} ${shown.rest}${left.map(p => ` ${p.source.key} ${p.loc}`).join('')})`);
      return parts.join('\n\n');
    }
  }
  return parts.join('\n\n');
}

// ---- finding words in the sources ----
//
// Threads grepped the transcripts to find where a teacher says something, with scripts of their own. This is a
// reading tool and nothing more: a keyword sweep was tried as a check of absence lines and found the refuting line
// in its first ten for 3 of 27, because a teacher says a thing in words the absence line doesn't use.

const FIND_MOST = 80;
const wordsOf = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** The sources a scope names: a source key or id, a family, or every source that isn't retired. */
function sourcesIn(lib: Library, scopes: string[]): { sources: Source[]; said: string } {
  if (!scopes.length) return { sources: lib.sources.filter(s => sourceState(s) !== 'retired'), said: 'every source' };
  const chosen = new Set<Source>();
  const said: string[] = [];
  for (const scope of scopes) {
    const one = sourceNamed(lib, scope);
    if (one) {
      chosen.add(one);
      said.push(one.key);
      continue;
    }
    const family = lib.sources.filter(s => familyOf(s) === scope && sourceState(s) !== 'retired');
    if (!family.length) {
      const families = [...new Set(lib.sources.filter(s => asText(s.fm.family)).map(s => familyOf(s)))].sort();
      const close = families.filter(f => f.includes(scope.toLowerCase()) || scope.toLowerCase().includes(f.toLowerCase()));
      const named = close.length ? close : families.slice(0, 30);
      fail('NOT_FOUND', `"${scope}" is no source key, source id or family. ${close.length ? 'Close' : 'Families'}: ${named.join(', ') || 'none yet'}${named.length < families.length && !close.length ? `, and ${families.length - named.length} more` : ''}.`);
    }
    for (const s of family) chosen.add(s);
    said.push(`${scope} (${family.length} ${family.length === 1 ? 'source' : 'sources'})`);
  }
  return { sources: [...chosen], said: said.join(', ') };
}

/** A long line cut to about 300 characters around its first matching word. */
function excerpt(text: string, wanted: string[]): string {
  const flat = text.replace(/\s*\n\s*/g, ' ');
  if (flat.length <= 320) return flat;
  const lower = flat.toLowerCase();
  const hit = Math.max(0, Math.min(...wanted.map(w => lower.search(new RegExp(`(?<![a-z0-9])${w}`))).filter(i => i >= 0)));
  const start = Math.max(0, hit - 120);
  const end = Math.min(flat.length, start + 300);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}

/**
 * The lines of a source, a family or the whole library that hold every one of the words, in any order, each word
 * matching the start of a word in the line, case and punctuation ignored. Each line comes as a citation would name it.
 */
export function findInSources(lib: Library, query: string, scopes: string[], most = FIND_MOST): string {
  const wanted = [...new Set(wordsOf(query))];
  if (!wanted.length) fail('INVALID', 'Give --find the words to look for, like --find "protected low".');
  const { sources, said } = sourcesIn(lib, scopes);
  const holds = (text: string) => {
    const words = wordsOf(text);
    return wanted.every(w => words.some(x => x.startsWith(w)));
  };
  const hits: { key: string; line: string }[] = [];
  const order = [...sources].sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
  for (const source of order) {
    if (source.units.some(u => u.kind === 'time')) {
      for (const l of timedLines(source)) if (holds(l.text)) hits.push({ key: source.key, line: `[${source.key} ${formatTime(l.at)}] ${excerpt(l.text, wanted)}` });
      continue;
    }
    source.units.forEach((unit, i) => {
      for (const raw of unitText(source, i).split('\n')) if (raw.trim() && holds(raw)) hits.push({ key: source.key, line: `[${source.key} ${unit.loc}] ${excerpt(raw, wanted)}` });
    });
  }
  const quoted = `"${wanted.join(' ')}"`;
  if (!hits.length)
    return `No line in ${said} holds every one of ${quoted}. A transcript mishears names and terms of art, and a teacher says a thing in words of his own: try fewer words, or other ones.`;
  const bySource = new Map<string, number>();
  for (const h of hits) bySource.set(h.key, (bySource.get(h.key) ?? 0) + 1);
  const out = [`Lines in ${said} holding every one of ${quoted}: ${hits.length} in ${bySource.size} ${bySource.size === 1 ? 'source' : 'sources'}.`, ''];
  let size = out[0].length;
  let shown = 0;
  for (const h of hits) {
    if (shown >= most || size + h.line.length > MOST) break;
    out.push(h.line);
    size += h.line.length + 1;
    shown++;
  }
  if (shown < hits.length)
    out.push(
      '',
      `(Showing the first ${shown} of ${hits.length} lines, to keep this reply readable. Lines in each source: ${[...bySource].map(([k, n]) => `${k} ${n}`).join(', ')}. Name one source, or add a word, to see the rest.)`,
    );
  out.push('', `Read around any of these with read <key> <place> …, several places in one call.`);
  return out.join('\n');
}

// ---- connect ----

type Edge = { from: string; to: string; verb: string; reason: string };

function graph(lib: Library): { edges: Edge[]; label: (id: string) => string } {
  const edges: Edge[] = [];
  const labels = new Map<string, string>();
  for (const topic of lib.topics) {
    labels.set(topic.path, `${asText(topic.fm.title) || topic.slug} (topic)`);
    for (const p of topic.principles) {
      const id = `${topic.path}#${p.id}`;
      labels.set(id, `${p.title} (principle)`);
      edges.push({ from: id, to: topic.path, verb: 'principle of', reason: '' });
      // What a principle file links to, apart from its own generated list of notes.
      const under = new Set(notesUnder(lib, p).map(n => n.slug));
      for (const link of p.links) {
        const target = resolveLink(lib, link.to, link.anchor, topic.path);
        const to = target?.type === 'note' ? target.note.slug : target?.type === 'principle' ? `${target.topic.path}#${target.principle.id}` : target?.type === 'topic' ? target.topic.path : null;
        if (to && to !== id && !(link.verb === 'mentions' && under.has(to))) edges.push({ from: id, to, verb: link.verb, reason: link.reason });
      }
    }
  }
  for (const note of lib.notes) {
    if (isRetired(note)) continue;
    labels.set(note.slug, asText(note.fm.title));
    for (const p of notePrinciples(note)) edges.push({ from: note.slug, to: p.includes('#') ? p : `${note.topic}#${p}`, verb: 'case of', reason: '' });
    for (const link of note.links) {
      const target = resolveLink(lib, link.to, link.anchor, note.topic);
      const to = target?.type === 'note' ? target.note.slug : target?.type === 'principle' ? `${target.topic.path}#${target.principle.id}` : target?.type === 'topic' ? target.topic.path : null;
      if (to && to !== note.slug) edges.push({ from: note.slug, to, verb: link.verb, reason: link.reason });
    }
  }
  return { edges, label: id => labels.get(id) ?? id };
}

function nodeFor(lib: Library, text: string, known: (id: string) => boolean): string {
  const ref = text.trim();
  if (known(ref)) return ref;
  const topic = topicByPath(lib, ref);
  if (topic) return topic.path;
  const hit = search(lib, ref, { tiers: ['note', 'principle'], limit: 1 })[0];
  if (!hit) fail('NOT_FOUND', `Nothing in the library matches "${ref}".`);
  return hit.ref;
}

export function connect(lib: Library, fromText: string, toText?: string): string {
  const { edges, label } = graph(lib);
  const nodes = new Set(edges.flatMap(e => [e.from, e.to]));
  const from = nodeFor(lib, fromText, id => nodes.has(id));
  const step = (id: string) => [...edges.filter(e => e.from === id).map(e => ({ next: e.to, edge: e, forward: true })), ...edges.filter(e => e.to === id).map(e => ({ next: e.from, edge: e, forward: false }))];
  const hop = (e: Edge, forward: boolean) => (forward ? `—${e.verb}→` : `←${e.verb}—`);
  if (!toText) {
    const out = [`# What \`${from}\` connects to`, '', `**${label(from)}**`, ''];
    const first = step(from);
    if (!first.length) out.push('No recorded links. It stands alone in the library so far.');
    for (const s of first) out.push(`- ${hop(s.edge, s.forward)} \`${s.next}\` ${label(s.next)}${s.edge.reason ? `: ${s.edge.reason}` : ''}`);
    const second = new Map<string, string>();
    for (const s of first)
      for (const t of step(s.next))
        if (t.next !== from && !first.some(f => f.next === t.next) && !t.next.includes('/') === !from.includes('/')) second.set(t.next, `- \`${t.next}\` ${label(t.next)} (through \`${s.next}\`)`);
    if (second.size) out.push('', 'Two steps out:', ...[...second.values()].slice(0, 15));
    return out.join('\n');
  }
  const to = nodeFor(lib, toText, id => nodes.has(id));
  if (from === to) return `Both resolve to \`${from}\` (${label(from)}).`;
  // Breadth-first, so the first chain found is a shortest one. Topics are hubs that join everything, so chains don't pass through them.
  const queue: { at: string; chain: string[] }[] = [{ at: from, chain: [`\`${from}\` ${label(from)}`] }];
  const visited = new Set([from]);
  const found: string[][] = [];
  while (queue.length && found.length < 3) {
    const { at, chain } = queue.shift()!;
    if (chain.length > 11) continue;
    for (const s of step(at)) {
      if (visited.has(s.next) && s.next !== to) continue;
      const isTopic = lib.topics.some(t => t.path === s.next);
      const next = [...chain, hop(s.edge, s.forward) + (s.edge.reason ? ` (${s.edge.reason})` : ''), `\`${s.next}\` ${label(s.next)}`];
      if (s.next === to) {
        found.push(next);
        continue;
      }
      if (isTopic) continue;
      visited.add(s.next);
      queue.push({ at: s.next, chain: next });
    }
  }
  if (!found.length) {
    const sameTopic = noteBySlug(lib, from)?.topic && noteBySlug(lib, from)?.topic === noteBySlug(lib, to)?.topic;
    return `# \`${from}\` to \`${to}\`\n\nNo chain of recorded links joins them${sameTopic ? ', though they sit in the same topic' : ''}. That is a fact about the library, not about the ideas: if you can see how they relate, that is a connection worth writing into one of the notes.`;
  }
  return [`# \`${from}\` to \`${to}\``, '', ...found.map((chain, i) => `${i + 1}. ${chain.join(' ')}`), '', 'A chain shows how the library links two ideas. It is a path to read along, not proof that one causes the other.'].join('\n');
}
