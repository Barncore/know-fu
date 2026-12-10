# How Know Fu works

[Overview](../../README.md) · [Setup](setup.md) · [File format](../skills/know-fu/references/format.md) · [Lineage](lineage.md)

This page explains the design: what the parts are, why each one is there, and what was left out on purpose. For the exact file format, see the format guide. For the reasoning that led here from the earlier design, see [the rebuild record](../../docs/REBUILD.md).

## The problem it solves

A model's weights don't change when you give it a book. It knows what is in its context at the moment it reasons. So "teaching" an agent a subject comes down to two questions: what gets written down when a source is read, and what reaches the context when work happens.

Left to itself, an agent writes one summary document per source. That is easy to produce and poor to build from: knowledge stays organized by book, the same idea is told three times in three summaries, and nothing connects them. Know Fu's earlier versions went the other way and stored a small note per point, hundreds per book. That restated the source at most of its length and still had no page that said what the subject's principles were.

Know Fu 0.6 takes a third shape, the one an expert's knowledge has: a few principles, each with the specifics that are cases of it.

## The four layers

| Layer | File | What it holds | When it's read |
|---|---|---|---|
| Topic page | `knowledge/<domain>/<topic>/TOPIC.md` | A frame for the subject, then every principle in one generated line: its summary, its kind of support, how many separate sources hold it, how many notes rest on it. Then tensions, a decision map, vocabulary, open questions | Whole, when work on the subject starts |
| Principles | `…/principles/<id>.md` | One principle each: statement, why, where it breaks, a Merit line weighing its logic, two optional lines (what would change it, and the idea in general terms), an evidence entry for each source that brings something, for or against it, headed with the author's name and the source key, with the same teacher's sources that only restate it cited beneath, and a generated list of the notes under it | When a decision leans on it |
| Notes | `…/notes/<name>.md` | The detail behind the principles, one idea each: a mechanism, method, case, reference table, debate or definition, with its numbers and page citations | The few a task needs |
| Source map | `sources/<id>/source.md` | One line for every stretch of the source, with page ranges, and what the source changed in the library | When looking for where a source covers something |
| Source text | `sources/<id>/text.txt` | The extracted original, a unit per page, section or two minutes of recording | A page at a time, to verify or get detail |

Each layer is an entry point. A broad design task starts at the topic page. A precise lookup goes straight to a principle, a note or a page.

Above the topics, each domain has a page of its own, `knowledge/<domain>/DOMAIN.md`, written by the compiler: what the domain covers and what holds across its topics. `kf_brief` names it in the library overview once it says something, and `kf_read` opens it by the domain's name. A note, topic, source or idea that already answers to that name opens instead, so no name changed what it opens when domains became readable.

The overview also maps the sources, so a session knows everything the library was built from without reading a list of it. Each source is named once, at the level where its name means something. A teacher's or a work's sources share a line: how many, how far along, their keys with numbered runs folded (`WKH01-12`), and the topics they feed. A single work is named by key under the topic whose page lists it with author and title. A source on no topic page has nowhere else to be seen, so the overview gives its title. Every key is on the page or inside a run, which a test holds to. The map grows with teachers and topics, where the flat list it replaced grew with every lesson. `kf_source` with action "list" still names every source by title, and reads the library as it stands; `INDEX.md` lists them too, as of the last check.

The layers depend on each other in one useful way. The agent can compress hard when it writes notes because the source text is still there underneath. Nothing is lost by leaving common knowledge and the author's repetition in the source.

## What gets stored: the delta

The reader is a frontier model that already holds the common knowledge of most fields. This is a rule about what goes in, never about how long a note may be: a note is read on purpose by an agent that chose it, so it can explain its idea at whatever length the idea needs. The page that must stay short is the topic page, because it is read whole. A note earns its place by what it adds to what the model already holds: the author's frame, surprising claims, numbers and thresholds, the order of steps, decision rules, failure modes, worked cases. The ingest guide gives the test as a question: would a strong general model, asked cold, already say this with this precision?

This matters for more than cost. Research on agent context files and self-written skills in 2026 found that text a model writes for itself, carrying what it already knew, was neutral or slightly harmful, while curated material helped most where the model's training was thin. A library of restated common knowledge would make an agent slower and no better.

## How understanding accumulates

A principle is the unit, and it belongs to an idea, never to a source. Its `## Evidence` section has an entry for each source that brings something to it, headed with how that source stands (states it, implies it, qualifies it, disputes it) and saying what the source brings. A source that only repeats what its own teacher's entry already says is cited under that entry's "Restated in" line and adds no text, and its arrival is the moment to ask whether that entry should be reframed around what the two sources share. When a new source arrives, each idea it carries gets one of five outcomes: the library already holds it (add an evidence entry, or a citation when the source only restates, and sharpen the principle in place), it sits near something held (widen that principle, or write a new one and connect them), it disputes one (record the dispute on the principle, write a debate note, and keep both), it is new (write a principle, or a note under one), or any model already knows it (leave it in the source). Adding to what exists is the default, and git keeps the earlier wording.

So the tenth book on a subject adds far less text than the first, and changes the principles more than it multiplies them. A principle the first book only implied gains a source that states it. A boundary gets sharper when a source shows a failure.

## Weighing what goes in

The owner wants the library to stand behind what it holds, so the reader judges each principle's logic as it writes it, and the judgment travels with the principle. Three things carry it:

- **A Merit line**, in the reader's words: does the reason follow, what is the strongest objection, where is the support thin.
- **The kind of support**, one of seven from `review of studies` down to `bare assertion`, plus `our inference` for what no source states. It describes the evidence and is not a score. 0.5 rated evidence on a strength scale and 91% of notes came out "moderate", so a scale told nobody anything.
- **A count of separate sources**, made by the engine from the evidence entries and the sources' `family` field, so two lessons by one teacher count once. It says "separate" and not "independent", because two teachers of one school agreeing is weaker than it looks, and only the reader can say that, in the Merit line.

Evidence against a principle sits in the same section as evidence for it, and the engine counts both: a principle's line reads, for example, "worked cases; 2 separate sources; disputed by 1". The topic page shows the kind and the counts beside each principle, and `kf_recall` prints the Merit line with every principle it puts in play. There is deliberately no second pass that audits or scores an ingest. The weighing happens on the way in, by the reader that has the source open.

A retelling is treated the same way: as a judgment, with no number. Until 0.12 the checker compared words written with words read and warned above 35%. That measured length and missed the cause, which is writing that follows the source's order and voice. The ingest guide now gives two tests for it (could you use the idea on another problem, and can you write it with the source closed), and limits them to principles, mechanisms and methods, because a case or a debate note is meant to report what a source said.

## The engine

The engine does what an agent is bad at or shouldn't spend tokens on. It never calls a model.

| Part | File | Job |
|---|---|---|
| Extraction | `engine/extract.ts`, `sources.ts`, `links.ts` | PDF to page text with Poppler, and with Tesseract for pages that are scans; a video link fetched with yt-dlp, with the page's captions kept as a second transcript; text and Markdown to sections; subtitles and timestamped transcripts to time units; EPUB, DOCX and HTML through pandoc; audio and video through a transcription API, sent in padded chunks with the topic's vocabulary as key terms and returned one sentence per line with its time. Page images on request |
| Video screen | `engine/frames.ts` | Maps what a video showed: the moments the picture changed and then held still, laid out as filmstrips. Serves any frame at reading size, a crop from the original frame, and the settled picture for a sentence |
| Library model | `engine/library.ts`, `frontmatter.ts` | Reads the folder into memory: topics with their principles, notes with their links and citations, sources with their units and maps |
| Checker | `engine/check.ts` | Frontmatter, links, citations, quoted words against the source text (in a recording, against the sentence the citation names, give or take one), principles and their evidence entries, source maps and sizes. Writes the derived parts: the list of principles on each topic page, the list of notes in each principle file, `INDEX.md`. Commits to git |
| Checking named files | `engine/checkfiles.ts` | The same rules for just the files named, read-only and without the lock, so a subagent can check its own work while another session writes. A file with no frontmatter (a reader's notes) gets its citations and quotations checked. A draft laid out like a page is loaded into a copy of the library in memory at the address it will take, beside the drafts next to it, and checked as that page. A link to a page not yet written is a note there |
| Batches and drafts | `engine/manifest.ts`, `changed.ts`, `repeats.ts` | Registers a list of sources one at a time with a cap each, the library itself as the list of what is done; drafts a source page's "What it changed" from the evidence entries and git, and writes the text the agent settles on; and at registration, the share of the new text's runs of eight words that another source of the family holds. From a shell only, apart from the repeat line |
| Edit specs | `engine/edit.ts` | Applies find-and-replace pairs across files from one JSON spec, each find matching exactly once or nothing is written, a dry run unless `--write`. Names every citation, quotation, link and picture a change would remove, with the pair that removes it, looking each one up as text in the new version. From a shell only |
| Moving | `engine/move.ts` | Moves and renames notes, principles and topics as one change. Rewrites every reference, proves that each still reaches what it reached, and lists the hand-written text that may now be on the wrong page. From a shell only |
| Open questions | `engine/questions.ts` | Reads every open question from the topic pages, and lists the pages that might now answer part of each for the agent to weigh. Tells a check what a change does to the questions, and a commit which it removed. From a shell only |
| Absence lines | `engine/absence.ts` | Finds the sentences saying a source or teacher leaves something out (quotations and citations masked first), and lists them for the weigh with the pages that share most of their words, and by teacher for a reader's dispatch |
| What is due | `engine/due.ts` | Lines on the check's reply about the change in front of it: a domain page that doesn't name a new topic or teacher, pages citing kept exhibits with none shown, and principles that took a new teacher's evidence with nothing above it rewritten. Each prints only when its step looks undone and never blocks |
| Migration | `engine/migrate.ts` | Moves a library from before 0.12 to principle files and notes, leaving what needs a reader's judgment as TODO |
| Search | `engine/search.ts`, `embed.ts` | A SQLite full-text index under `.knowfu/`, rebuilt a file at a time when a file changes. Optionally, vectors for the compiled layer |
| Reading | `engine/recall.ts` | `brief`, `recall`, `read` (one place or several, and `--find` for the lines holding some words across a source or a family), `connect` |
| Serving | `engine/tools.ts`, `mcp.ts`, `cli.ts` | The nine tools, over MCP and from a shell |

It is TypeScript that Node runs directly, with no build step and no installed dependency. The MCP server is written by hand, because the protocol surface it needs is five methods.

A long ingest keeps a run card in a folder outside the library (the config's `runs`): `RUN.md` with frontmatter saying whether the run is open and which library paths it owns, and `log.md` beside it. The engine only reads cards. `kf_status` lists each open one with the uncommitted paths in its folders, and the SessionStart hook does the same for a home session that was just compacted or resumed. Run state stays in Markdown because 0.6 removed jobs and a ledger from the engine on purpose, and the guides, not the engine, say what a run does next.

A session keeps the engine it started with, so an update mid-run leaves it on the older version. Claude Code keeps each installed version as a folder named by its number, and when a newer one sits beside the running one, `kf_status` and `kf_check` say so in one line, with the command that runs it from a shell. In any other layout they say nothing.

### Recall

`kf_recall` ranks principles and notes with BM25 over title, summary, keywords and body, title weighted highest. A note under a principle the question also matched gets a small lift. It then packs a briefing to a token budget, in this order: the principles in play, the best notes in full, any note that disputes or qualifies a loaded one, one line each for other matches, and where the source text speaks to the question.

The budget counts everything printed. After the first note, a note loads only if it and the principles then in play fit. Notes take up to six tenths of the budget that way, and past that share a note loads only if no principle loses its limits to make the room. A tenth, at most 800 tokens, is kept for the lists, and half of that for source passages. Ideas and source passages the budget has no room for are counted in a line. A principle prints in full (its statement, where it breaks and its merit) while it fits. After that it prints as one line that ends "Limits not shown", because a statement without its limits is what a reader mistakes for the whole principle. A principle or note named in `seen` is marked "[you have this]" and not printed again.

Four rules hold whatever the budget, and the closing line says so when they take the reply past it. The best note is delivered whole. Each sub-question's best principle prints in full. Every principle in play is named. And a note that disputes or qualifies a loaded note is always named, because dropping a caveat to save tokens produces a confident wrong answer.

A list of sub-questions is ranked per sub-question and merged. Each sub-question's best note and best principle come before any sub-question's second, as long as the match shares at least three tenths of that question's key terms. A sub-question's best note that doesn't fit is listed or counted, whatever its merged score. `load: "gists"` returns one line per match and loads nothing, for choosing before reading.

The list of other matches has a floor. A note in a domain the answer came from is listed while its score is at least three tenths of the top one. A note from any other domain has to score as a loaded note would, 55% of the top. What is left out is counted by domain in one line ("Not listed: 4 more in ceramics, 1 weaker match in gardening"), so the reader learns that another part of the library touches the question without paying for its gists.

### Search: words first, meaning as a second channel

Keyword search does most of the work, for three reasons. Every note has a title, a one-line summary and optional keywords written for finding it. The topic page tells the agent the library's own vocabulary before it searches. And a recall scoped to a topic searches that topic's notes, which stays a small set however large the library grows.

Keywords fail in one place that matters: when the question and the library use different words for the same idea. That is the normal case for a question asked from another field, which is what invention looks like. So there is an optional semantic channel (`engine/embed.ts`). With an `embedder` set in the config, `kf_check` embeds each principle, note and topic frame through any OpenAI-compatible endpoint and keeps the vectors in `.knowfu/vectors.jsonl`. Recall then embeds the question and uses closeness in meaning three ways:

- It adds to the ranking, scaled by how far a match stands above the library's average closeness to the question.
- When no note shares the question's key terms but one is very close in meaning, recall loads it and says it was matched by meaning.
- When the closest match isn't close enough to trust, recall still says the library has a gap, and lists the nearest matches as leads to follow.

The last two differ because similarity separates related from unrelated well, and answered from merely related poorly. Measured on one model with one topic, questions the library answers in other words scored 0.74 to 0.77 at best, a subject it lacks scored 0.70, and unrelated questions scored under 0.60. So the bar for trusting meaning alone (`min_similarity`) is high, and it needs setting per model.

Source pages aren't embedded. They are found by keyword and through the notes that cite them. The vectors file is derived and can be deleted; nothing in the library's own files depends on it, so the embedding model can change without re-ingesting anything. If the embedder is unreachable, recall answers by keyword and says so.

### Video: the transcript decides where to look, and code makes that possible

Much of what a teaching video teaches is on its screen, and only a reader can tell which sentences lean on it. But a reader has two blind spots: it can't ask for a picture it doesn't know exists, and a speaker says "this one here" a few seconds before the line is drawn. So code does two jobs, and no choosing.

When a video is added, `frames.ts` decodes it once at two frames a second and maps the screen. It masks regions that move in most samples (a webcam box, a ticker), looks every ten seconds or at a cut, waits up to six seconds for the picture to settle, and keeps the frame unless it never settled or matches one already kept. The kept moments go onto filmstrip sheets of twenty small thumbnails with their times. Measured against lists of every chart state in three lessons, written before any picker ran, this covered 93% of the states with no frame taken mid-movement, where one frame a minute covered 39% and a scene filter with a twenty-second timer covered 82%, with 53 of its 221 frames taken mid-movement and 44 showing no chart. About a third of the kept frames repeat a neighbour, which is why they are thumbnails to choose from and not frames to read.

When the reader asks, the engine serves: a filmstrip sheet; the frame at any second, at reading size (a source above 2,576 px wide comes down to it, 1080p is left alone, and anything smaller is enlarged to 2,576 px, each from a test on chart frames); a crop cut from the original frame; and the screen for a sentence, which is the settled picture as the sentence ends plus the picture before it when they differ. A frame the reader keeps is copied to the source's `exhibits` folder with a record on the source page, because every other frame is a cache and a recording is never copied into the library. A PDF page or a crop of one can be kept the same way. So can a picture that came with a source as its own image file, such as a chart in a folder beside a Markdown file: it is copied as it is, under a name that starts with the place in the source that discusses it (`s0003-…`), so it traces to a source and a place the way a frame and a page do. The copy is named for the format its first bytes show, since a file's name can be wrong and a model refuses a picture sent under the wrong type. When a document is added, the engine says which picture files its text names that are really beside it, because only the document is copied in. A note or principle shows a kept exhibit where the picture explains what words can't, through a Markdown image link relative to the page, which Obsidian and other Markdown viewers render, and `kf_read` returns those pictures with the page. Only exhibits can be shown, since a link into a cache breaks when the cache is cleared.

The checker closes the loop. Each map entry ends with a Frames line, and `kf_check` warns when the screen changed several times in a stretch with no Frames line, or when the line names a frame that was never opened. Reading a video from its words alone produces fluent text, so this is the one place the skip would otherwise be invisible.

### Moving and renaming: the engine keeps the addresses, the reader keeps the meaning

Topics are made by whichever source arrives first, so a growing library gets re-carved: a topic splits near forty principles, a rule filed under the chapter that taught it moves to the subject it belongs to. A principle's address includes its topic, and a link to it can be written three ways, so by hand a re-carve is mostly bookkeeping. On one library of 350 pages the busiest principle was linked from 53 files. Work that expensive gets skipped, and the cost had already decided one split.

`cli.ts move` does the bookkeeping, and trusts none of it. It resolves every reference in the library before and after with `library.ts`, the resolver the checker uses: links in the text, a note's `principles`, an idea's `premises` and `topics`, pictures, and pins in the config. The change stands only if each reference reaches what it reached, at its new address when that moved. A reference is rewritten only when, read from where it now stands, it would reach something else. That covers the other side of a move too: a moved page's own `[[#id]]` links and bare `principles` ids were read from the topic it left. A second look at the bytes confirms that no line changed outside a link, a frontmatter reference or a file name in a generated list.

The change is built in a copy of the library's Markdown under the system's temp folder, where `applyFixes` runs before the move and again after it, so what differs is the move's doing and the generated lists come from the same code a check uses. A preview stops there. A real run writes those bytes to the library, proves the result again where it stands, commits exactly the files it changed, and undoes every step if one fails. It never asks an embedder for anything: search re-reads a file whose path changed, and vectors are keyed by a page's text.

It is a shell command and not a tenth tool. A tool's description loads into every session that opens Know Fu, and a move runs a few times a month, from the home session, which has a shell because it edits the files. `new` and `migrate` are reached the same way.

What it can't do is judge. Words in a Frame, a Tensions line or a domain page were written about a thing in one place, and only a reader can say whether they belong there still. So its output ends with those places, by file and line.

### Open questions: the engine finds what to look at, the reader decides

A question is written at Connect with one source in view, and the evidence that answers part of it usually arrives later, often in another topic. On the first domain checked by hand, 11 of 68 questions had been partly answered elsewhere and nobody had noticed. Whether a page answers a question is a judgment. Which pages are worth reading against which question is not, so `cli.ts questions --weigh` works that out, once per ingest, at its end.

It stores nothing per question. A question is a bullet under "## Open questions"; git blame says when its line was written; the principle it names says what it bears on. A pair is listed when that principle has gained a source since the ingest began (or since the question was written, if later), when one of the question's 8 nearest pages by meaning is new or has gained a source in that time, or when the question itself is new, which earns its nearest pages one look. "Gained a source" is read from the page then and now, because a source's `added` date is when it was registered, and in a long ingest the evidence lands days later. The list is bounded by what is new and never by a similarity score: on the hand-found set, no score separated "answers part of it" from "is about the same thing". Replayed on that domain it showed 10 of the 11 with a page that answered part, in about 24,000 tokens for a whole new domain, and a lesson-sized ingest's list is a few lines.

Absence lines go through the same command. A sentence saying a source leaves something out holds only as far as its writer looked, and in four ingests checkers found 282 of 949 of them wrong or partly wrong, usually because another lesson of the same teacher gives the thing. The engine lists each one an ingest wrote, and each older one about a teacher who gained a source, beside the 8 pages its words find. Words, not meaning: replayed on 256 wrong lines, the pages found by meaning held one citing the refuting moment for 41%, no better than 8 random pages of the topic (43%), and the word search for 61%. The owner chose words. Pages repeat across lines, so they are printed once in a numbered key.

The check's reply carries a few more lines of the same kind, each about the change in front of it and printed only when its step looks undone: a domain page that doesn't name a new topic or teacher, pages that cite kept exhibits and show none, and principles that took a new teacher's evidence with nothing above it rewritten. They exist because leads dropped those steps once a compaction took the guides out of context. Each was replayed over the library's history before it shipped: the domain line fired on four commits, every one an item the domain page named only at the closing pass; the pictures line fired on all 13 commits of the course ingest that showed none and stayed quiet on the one that did; the new-teacher line named 15 principles, all rewritten later. A teacher there is a `family` of more than one source, because a reading list of single papers would otherwise make every paper a teacher.

A check reads none of this from the network. It says how many questions name a principle the change gave evidence to and how many the change wrote, and asks which principle a new question with no link bears on. A commit's body records how many questions it added, reworded and removed, and each removed one by its opening words, so a closed question stays in the history. A question counts as reworded when either version keeps at least four fifths of the other's words, when both open with the same three words or more, or failing those when both carry the same link.

### Readers, writers and fresh readers: rules where the agent can't lose them

A long ingest hands reading, writing and checking to subagents, and a subagent never sees `SKILL.md`. Its rules used to arrive in a brief the lead wrote each time, which a compaction summarised away: in December 2026, subagents reread their brief after 23 of 134 compactions, and a brief's mistake ("write that he doesn't say") became hundreds of wrong lines. So each role's standing rules are written once, in `references/roles/`. On Claude Code the same text is the body of a plugin agent (`kf-reader`, `kf-writer`, `kf-checker`), which the host sends as the agent's system prompt on every turn, compaction or not: all 122 subagents that compacted that month were sent the same system prompt after it as before. A role agent's tool list holds only what the role uses, so its first request was 14,000 tokens against 57,000 for a general-purpose agent, and every later turn carries the difference. What the role can't know (the span, the paths, what matters in this source) stays in the lead's dispatch, written to a file the agent can reread. `scripts/sync-agents.mjs` writes the agents from the role files, and the release check refuses a commit where they differ, so the text Codex reads by path and the text Claude Code runs are one.

### Why there is no graph database

Connections are written where a reader sees them: a link in a sentence, or a typed line under a note's Connections heading with the reason beside it. `kf_connect` reads those links into memory and walks them. Typed relationship records in a database cost a lot to write and maintain, and the measured gains for graphs come from weak models on multi-hop questions; a strong agent reading linked prose reaches the same places.

## Ownership and history

The Markdown files are the library. `INDEX.md` and the search index are generated and can be deleted. Two lists inside authored files are generated too: the lines under "## Principles" on a topic page, built from the principle files, and the "## Notes" section of a principle file, built from the `principles` field of the notes. So the front page can't drift from the principles, and a principle's backlinks can't drift from the notes. The order of the lines on the topic page is the author's and is kept.

History is git. `kf_check` with a commit message writes a line to `log.md` and commits, and both carry the name of the agent that did it, since every agent commits under the owner's git identity. The message's first line is the summary and the part the log keeps, and lines after it are the commit's body. A commit git refuses takes its log line back. A check commits the whole library, because what it commits has to be what it checked. The one exception is a library two sessions are writing at once: a session passes `only`, the files or folders that are its own, and the commit takes those and `log.md`. An error inside them stops it, and an error in the other session's unfinished pages doesn't. Adding a source, relinking a moved recording and moving or renaming commit too, but only the files they wrote and `log.md`, so a draft or another reader's unfinished work never goes in under a registration's name. A move goes one step further, because it rewrites files it didn't create: it refuses to start while any file it would change holds uncommitted edits. It settles that by content, because git goes by a file's size first and calls a page modified when only its line endings were rewritten. Going back is `git revert`. Originals, page images and frames are left out of git by the library's `.gitignore`; they sit in the folder and don't change.

One session writes at a time. The home session, opened in the library folder, is the only one that ingests or edits, and a lock file stops two of them overlapping. Adding a source holds the lock only to move the finished source into `sources/`, waiting up to two minutes for it. Fetching, transcribing and mapping the screen happen before that, in `.knowfu/adding/`, so a long video doesn't hold up checks, keeps or other adds, and a second add of the same file or the same id is refused while the first is under way. Any other session reads, and can save a note to `inbox/`. This is also why Claude Code and Codex can share one library.

## Deliberate use and pinning

The library's value comes from its owner's curation, so Know Fu's tools stay closed in a chat until the owner invokes the skill there. In Claude Code a hook enforces that.

Pinning is the exception the owner chooses. `kf_pin` ties a topic to a project folder. Sessions there start with a short block in context, written by a SessionStart hook: the topic's frame in a paragraph and each principle in a sentence, with how to load the rest. The tools are open there without invoking. The block is kept short on purpose. A 2026 study of agents over a large wiki found they did as well with a cheap targeted lookup as with a preloaded index, at lower cost, so what loads up front is the principles and never the catalogue.

## What was left out

Releases, proposals, staged jobs, lifecycle plans, a deletion ledger, modules, per-folder access levels and an evaluation harness all existed in 0.5 and are gone. Git covers versioning and rollback. The home-session rule covers access. Retiring a note (`status: retired` with a reason) covers withdrawal without deleting anything.

Docling and its Python environment are gone too. When a table or formula matters, the agent looks at the page image, which is the check that had to happen anyway.
