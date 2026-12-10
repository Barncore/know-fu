# Know Fu north star

This is the "why" document. It holds what Know Fu is for, the theory its design rests on, and every decision the owner has made about it. Read it before changing the architecture, ingestion or retrieval. For how the system works today, read [the architecture page](../plugin/docs/architecture.md) and the code. For what has actually been shown to work, read the acceptance section of [the rebuild record](REBUILD.md#acceptance). A plan is never evidence that something works.

The version of this document that guided versions 1.0 to 0.5, with the full 1.1.0 implementation plan, is in git at the tag `v0.5.0`.

## The experience we're after

Feeding Know Fu a source should make the AI a better collaborator in that subject. A collaborator that has absorbed the material and can explain hard ideas, spot when they apply, reconcile disagreements, and help build new ideas, strategies and products on top of them. It is more than a search box.

The guiding image is the "I know kung fu" moment: you give the system knowledge and feel a real jump in what it can do. In the owner's words (10 November 2026, punctuation tidied):

> I want a system where I can get the AI to ingest books, vids and transcripts and it gets smarter and smarter the more it ingests, compounding the more it connects dots. Like Neo in the Matrix when he downloads Kung Fu knowledge and he opens his eyes and goes "I know Kung Fu". That's the north star.

And on what it is for:

> Know Fu is a local knowledge-base that will be curated by me and will be used by me to create things from: tools, strategies, inventions, explainer videos, content, software, frameworks. It will be where I feed books, videos and papers containing specialist knowledge, where it will be the seed of future artifacts and products I create in various AI sessions covering various domains. It will be optimized for being machine-readable but should also be human-readable too.

The worry that started the project still defines failure. The owner's earlier research ingests produced "huge lists of claims", and he asked whether a list of claims can connect in the end, whether the AI can write coherent prose from it, generate new strategies, and teach it. The first real book ingest under version 0.5 produced the same thing in a more elaborate form: 425 notes that restated the book. His diagnosis: "it was more of an information extraction job rather than an elegant knowledge organisation job. The problem was intelligent, elegant compression."

Success shows up in ordinary work. After ingesting relevant material, the AI should be better at:

- explaining a mechanism in connected prose, with the reasoning that makes it click
- applying knowledge to a case no source covered, and noticing a failed precondition
- designing something that honours the subject's principles, or breaks one on purpose
- comparing authors without flattening real differences
- combining ideas into a hypothesis, strategy or product, and naming what nobody has tested
- naming the next question or source that would most improve a decision
- revising earlier understanding when a new source changes it

The division of labour matters. The owner supplies the sources, the priorities and the calls that carry consequences. The system does the reading, the compiling, the weaving and the checking. The owner should never have to act as a librarian.

## The theory

The owner asked for a first-principles foundation (23 October and 10 November 2026). This is it. The longer argument, with the evidence from the 0.5 ingest, is in [the rebuild record](REBUILD.md).

**Expertise is knowledge organized by principle.** Experts sort a problem by the principle that governs its solution, where novices sort by surface features. Around each principle an expert holds the conditions where it applies, the methods that follow from it, cases that calibrate judgment, and the numbers that have to be remembered. Principles make knowledge generative: twenty procedures let you repeat twenty procedures, and eight principles with their conditions let you work out what to do in a case no source covered. That is what building new things needs, and it is why a principles layer makes the library "less prescriptive and more of a generative tool", as the owner put it.

**The reader already knows a lot.** A frontier model holds the common knowledge of most fields. What it lacks from a specialist source is the author's frame, the surprising claims, the specifics, the conditions and failure modes, and the worked cases. The value of a stored sentence is its delta against what the reader would say unaided. Storing the rest costs tokens at ingest and attention at recall, and adds nothing.

**A model knows what is in its context.** Retrieval at question time fails silently, because an agent only asks for what it suspects exists. A short page of a subject's principles, loaded when work starts, gives it the field's frame and tells it what it can ask for.

**Understanding has to be built at ingest.** Integration done at question time is repeated for every question and never accumulates. A library compounds only when a new source revises what is already there, so the unit is the idea, held once and revised in place.

The seven rules that follow:

1. Store the delta, never the retelling. This governs what goes in, not how long a note is.
2. One principle per idea, across sources, added to and sharpened in place. Notes hold the detail behind principles. (Until 0.12 a note was called an account, and the dated entries below keep that word.)
3. Every topic has a front page that lists its principles, small enough to load whole. Below it, depth is welcome.
4. Weigh each idea as it goes in, so the library stands behind what it holds and says how far.
5. Keep the original searchable, so compression loses nothing.
6. The files are the library: readable Markdown, links written in the prose, history in git.
7. Code does what agents are bad at (extraction, search, checking). Agents do the reading and writing.

## Commitments that outlast any implementation

| Commitment | What it means in practice |
|---|---|
| Preserve the source | Originals are never modified. Every specific is cited to a page or a timestamp, and quoted words are checked against the source text |
| Compile, don't retell | An ingest keeps what a strong general model wouldn't already say, written as ideas a reader can use and not in the source's order and voice. This is a judgment the guide teaches, with no number behind it |
| Principles on top | Each topic's front page lists its principles. Each principle has its own file: why it holds, where it breaks, what each source brings, and the notes that rest on it |
| Stand behind what is held | Each principle carries the reader's weighing of its logic, the kind of support it has, and how many independent sources hold it. An assertion never reads like a tested result |
| Understanding is cumulative | A new source adds to the principles it bears on and sharpens them in place. Each source records what it changed |
| Disagreement is knowledge | Both positions stay, with a note of what separates them. Nothing wins by being newer, longer or more confident. One teacher who revised their own view is the exception: the later view is the principle, and the earlier one stays, dated and marked superseded |
| Evidence, synthesis and invention stay apart | A note says whether it reports sources or is the compiler's synthesis. A principle says, source by source, whether the source states it, implies it, qualifies it or disputes it. Ideas live apart and never count as evidence |
| Reachable at several levels | Topic page, principles, notes, source map, source text. Each is an entry point |
| One owner of meaning | The Markdown files. Indexes and the search database are generated |
| Readable by a person | The owner can open the library and read it without a tool |
| Local, and stronger for it | Files and local software on the owner's machine, with no server to run and nothing that needs a dedicated GPU. A dependency is welcome when a test shows it improves ingestion, retrieval or checking. It is optional and found at runtime, the way FFmpeg and Poppler are, so a clean clone still runs without it. Paid APIs are optional and gated |
| Judge capability, not plumbing | Counts of notes and links prove nothing. Compare answers and designs made with the library against ones made without it |

"Every ingest makes it smarter" is the objective, not a promise. A redundant source may add little, and a weak one may end up qualified. The useful question after an ingest is what understanding changed.

## Decisions

Newest first. Each entry is the owner's decision unless it says otherwise.

### 11 December 2026: a recall keeps to its budget and carries its limits (0.24.0)

The owner approved this part of a plan drawn from a retrieval audit of 10 December and his question of whether one long-running lead should do an ingest. In the audit, an agent used one-line principle summaries as whole principles and missed their limits. And `budget` limited notes only: up to seven principles printed in full outside it, about 1,200 tokens each in one domain.

- **The budget counts the whole briefing.** Four things may pass it, and the closing line says so: the best note whole, each sub-question's best principle in full, the name of every principle in play, and a dispute with a loaded note.
- **A principle is given with its limits or it is only named.** One that doesn't fit prints as a line ending "Limits not shown". Its statement is never printed without where it breaks and its merit.
- **Each sub-question gets its best match first.** A six-question recall had returned seven principles from one topic.
- **Other matches are grouped, not hidden.** A weak match from another domain is counted in a line that names the domain. This follows the owner's standing wish that agents stay aware of the whole library.
- Still open, and to be tested before it is built: telling the reader when nothing answers the question. Scores are divided by the top hit's, so the best match always looks like a match.

### 11 December 2026: an invocation counts wherever it is typed (0.22.1)

The owner, after a session read the library's files directly because the gate refused a command typed mid-sentence: "If i invoke the knowfu plugin then i invoke it. Doesn't matter if at the start or the middle or the end."

- **`/know-fu` or `/know-fu:know-fu` anywhere in the user's message opens the tools for that chat.** Use stays deliberate (13 October 2026): only the user's message, a pinned project or the config opens them.
- **A refusal tells the agent what to do,** and not to read the library's files directly instead.

### 10 December 2026: the reader of a study writes its case note (0.22.0)

The owner, on the stage-of-origin results: "Yes, bulid it."

- **In a collection of studies, the reader who read a study whole writes its case note** (or a reference note, for a study that is mainly a table), beside its reading notes. In the research ingest, 87 of 108 facts the checkers found missing never reached the reading notes, and in a blind sample 12 of 13 sat on a page a writer had cited for something else.
- **Only case and reference notes.** Any other kind of note written from one source follows that source's order and becomes a retelling.
- **Writers write what one study can't give:** principles across studies and the notes that compare them. A case note is read-only to them.
- Not taken from the same results: a list of skipped tables and figures (they were a third of the misses, and no reader recorded a skip) and dropping the notes' word cap (blocks over the cap had more misses, not fewer).

### 10 December 2026: no ingested source is ever named in this repository (0.21.1)

The owner, on the names 0.19.0 and 0.20.0 had shipped: "Definitely remove the course names [...] Make sure things like this don't ever happen again." And on which sources may be named: "Public sources are fine."

- **The history was rewritten,** every commit and tag, so no name or key of a source he ingested is reachable from any branch or tag. The early commits that held none keep their ids.
- **Deny by default.** Every source in the library counts as private unless a list outside the repository marks it public. The names come from the library's own sources each time, so a new ingest is covered the moment it is registered.
- **Checked before anything leaves the machine:** git hooks on every commit, commit message and push, tag annotations included, and the release check refuses while the hooks are off.
- **A fresh reader's report comes back as its reply,** and Job 1 is sent alone, so its answers are in hand before any source is opened. His answer ("Sure") to whether the role should hand findings back as text by design.
- Claude's call: the receipt became the order of the dispatch rather than a line the agent writes about itself, because a file named to slip past the host's rule on report files would undo what that rule is for.

### 10 December 2026: one call where agents wrote loops (0.21.0)

The third phase of the plan approved this day, released on the owner's word ("Then do the same for 0.21.0").

- **Batch and reading commands,** each replacing a script several threads wrote: registering from a list, keeping every exhibit a page records, drafting "What it changed", reading several places at once, and finding words across a teacher's sources.
- **Edit specs name what they remove.** A batch of find-and-replace pairs is a dry run first and names every citation, quotation, link and picture it would drop. It doesn't judge a grouping: that stays a reader's look.
- **Registration says when a source repeats another of its family,** by shared runs of words, and decides nothing.
- **Three of the agents' choices, his to overrule:** runs of eight words rather than whole sentences for repeats (a re-transcription splits sentences differently: 61% against 96%); the library itself as the list of what a manifest has done; and `--fill` beside the draft of "What it changed", because the threads' scripts wrote text rather than drafting it.
- **How to tell whether it worked.** The next ingest's working folder holds no register, keep-exhibits, line-printing, fill-changed or fold scripts.

### 10 December 2026: a run keeps a card, and the check names what is due (0.20.0)

The second phase of the plan approved this day. The owner said to release it without waiting for him ("install and push 0.20.0 to main once it's finished").

- **Run cards stay Markdown.** A long ingest keeps `RUN.md` and `log.md` in a folder outside the library that the config names; the engine reads them for `kf_status` and the session-start note and stores nothing. 0.6 removed jobs and a ledger from the engine on purpose, and a card is the form every run had already built by hand.
- **The two lines declined on 7 December shipped,** with two more, as lines on the check's reply about the change in front of it, never blocking: the domain page, pictures, a principle that took a new teacher's evidence unread, and the count of absence lines. The owner left the call to the agent; the reason and each line's replay are in the change log.
- **A teacher is a family of more than one source** in those lines. The agent's choice, his to overrule: a reading list of single papers would otherwise call every paper a new teacher.
- **Absence lines are weighed by words,** as the owner chose after the replay.
- **How to tell whether it worked.** In the next long ingest, no stop goes unnoticed (a later session's `kf_status` names the run), and the domain page, pictures and rewrites land in the same ingest rather than a repair pass.

### 10 December 2026: rules go where the agent is looking, and every agent can check its own files

A scan of the December ingests (eleven sessions, 230 subagents) found that subagents did 76% of the spend, that an agent's cost is its turns times its context, that subagents reread their brief after only 23 of 134 compactions, and that ten of twelve dropped steps came from a rule that lived only in a guide read once, not from a compaction. Two plans were written apart from each other from the scan and merged. The owner approved all four phases ("Approve all four phases"), funded the four experiments, and left the two checker lines he declined on 7 December to the agent ("I guess do what you think is best"); the agent's call was to add them in the 0.18.0 shape, on a commit only, about the change in front of it, never blocking, because the reread sentence works for the lead and can't reach the writers who wrote most pages.

- **Measure first.** Before anything was built, the host behaviour the role agents depend on was tested on a copy of the library. An agent's own instructions are sent as its system prompt, which every compacted subagent was sent unchanged after compaction (122 of 122). A role agent started at 14,000 tokens against 57,000 for a general-purpose one, got the global instructions, got through the deliberate-use gate once the owner had invoked the skill, and opened frames.
- **Each subagent role is written once.** Readers, writers and fresh readers get their standing rules from `references/roles/`, which on Claude Code are plugin agents with a short tool list and no pinned model. What needs judgment for a source stays in the lead's dispatch.
- **Any agent can check its own files,** read-only, without the lock, and see only its own problems.
- **A line saying a source leaves something out is written for the source in view.** The agent's choice, his to overrule: it carries a citation of the stretch searched ("Venn's handbook states no limit [VNH p.1-240]"), so the rule that a key appears only inside a citation bracket still holds. A line for the whole teacher waits for a closing pass.
- **The absence list ranks by words.** The plan had the engine list each such line beside its nearest pages by meaning. Replayed on 256 lines checkers had found wrong, that list held a page citing the refuting moment for 41%, no better than eight random pages of the topic; the engine's word search held one for 61%. The owner chose words ("Rank by words").
- **What it no longer does:** nothing is removed. A general-purpose agent is still there for a job that needs the browser or market data.
- **How to tell whether it worked.** In the next long ingest, `scripts/run-report.mjs` should show subagent start context near 14,000, rereads after compaction no longer needed for the role's rules, and few or no checker scripts written by subagents (210 in the scan).

### 9 December 2026: open questions are weighed at the end of each ingest

After the first AI-research domain was finished, a scan of its 68 open questions found 11 partly answered elsewhere in the library, mostly in other topics, and nobody had noticed. The process opened questions reliably and closed them only by luck. The owner reads the questions to choose his next ingest, and he holds that the seed of a great hypothesis is asking the best question, so he wants this done well and cheaply. A second model designed it, measured it against the 11, and the owner decided:

- **The closing integration of an ingest weighs the questions.** For a one-source ingest that is the check before its commit. Connect stays as it is, blind to other topics: asking a question is worth it even when part of the answer already exists, because it shows where the edges are. The fresh reader is not the place.
- **The engine finds what to look at, and the agent judges.** The engine stores nothing per question and lists pairs of a question and a page that might now answer part of it. The agent leaves, narrows or closes each.
- **Narrow by default.** A question is closed only when a page answers it, with a citation, for the case it asks about, on the evidence its own last clause says would settle it. A narrowed question is asked again, not lengthened.
- **The agent closes, and the report names each closure** with the page that answers it, so the owner can overrule it. A commit records each question it removes.
- **"Near" reaches the whole library.** A question written in its domain's words can be answered from another.
- **No questions file and no one-off pass over older questions.** The list is printed on request, and the next big ingest's closing pass weighs the questions its evidence lands near.

### 8 December 2026: a picture that came as its own file can be kept

An ingest of a written source with a folder of charts beside it found that the library could show a picture only when it came from a PDF or a video, and planned to bundle the charts into a PDF to get them in. The owner asked why the limit was there and said it seemed silly. It was a gap and not a choice: keeping an exhibit was built for the two kinds of source that had pictures at the time. He said to close it.

- **The rule stays: a picture in the library is a kept exhibit.** It sits in a source's `exhibits` folder, traces to a source and a place in it, has a record a reader can use without opening it, and is never in a cache.
- **Where the picture came from doesn't matter.** A frame, a page and an image file that came with the source are kept the same way, with the same record and the same line to show them.

### 8 December 2026: every source stays in view

Told that a check and the status no longer named every source, the owner said that part of this tool's value is that it knows the whole library, which is what lets it decide well and integrate well, and asked for every source to stay in view at a lower cost. He approved the design before it was built.

- **An agent knows everything the library was built from.** A change that saves tokens by leaving items out has to keep each one named or reachable, and say where.
- **Group, don't hide.** Each source is named once, at the level where its name means something: a teacher's on one line with their keys, a single work under the topic that lists it, and anything on no topic page by title. Every key is on the overview or inside a numbered run.

### 8 December 2026: what the first real move showed

The owner ran the move on his own library the day it shipped, while a second session was mid-ingest in the same library, and said to fix the four things that run showed.

- **A tool's reply is sized for a real library.** A check and the status count the sources and name only the ones that need attention. The full list is there when asked for.
- **The agent's choices, his to overrule.** A check can commit only the files a session names. That relaxes "a check commits the whole library" for the one case of two sessions writing at once, and an error in the named files still stops it. A commit message's first line is the log's line and the rest is the commit's body. The status no longer names every source, since `kf_source` lists them.

### 7 December 2026: the engine moves and renames, and frontmatter is YAML any reader takes

The owner asked how well his topics stood and what it would cost to re-carve them. Every topic in his first domain had been made by one source's own chapter, rules that cut across subjects sat under whichever chapter taught them, and the cost of moving anything was all in links: the busiest principle was linked from 53 files. He said a tool for it was a good idea and to build it, and to check it independently once built. The same day he opened the library in Obsidian and found about half of one domain's notes shown as raw text, because a summary with a colon in it is not YAML until it is quoted.

- **A move is the engine's job, and what the words mean stays the reader's.** `cli.ts move` carries a note, a principle or a topic to a new address with every reference kept, proves it, and lists the hand-written lines that may now be on the wrong page.
- **A page's frontmatter is YAML any reader takes.** The files are opened by other tools than this engine, so `kf_check` adds the quotes a strict reader needs.
- **The agent's choices, his to overrule.** The move is a shell command and not a tool, since a tool's description loads into every session. It commits itself with only the files it changed, and waits while one of them holds uncommitted edits. A fold leaves the emptied topic's page in place for a reader to fold in and delete. The checker quotes a value only where YAML would refuse it or cut it short, and leaves dates and numbers as they are.

### 7 December 2026: the domain page is readable from any project

The entry below makes every ingest keep the domain page current. The session that wrote it then found that only a session opened in the library folder could read the page: `kf_read` had no path to it, and `kf_brief` showed its one-line summary. The projects where the library gets used reach it through the tools alone. The owner asked what the change would achieve and why it was worth doing, and said to build it.

- **`kf_read` opens a domain page by the domain's name,** and the library overview names the page once it says something.
- **The agent's choices, his to overrule.** A note, topic, source or idea that already answers to a name keeps it, so nothing that resolved before resolves differently. The overview gains one line and the page is loaded only when a session asks for it, where folding it into every overview would cost each orientation about 1,500 words a domain in his library. `INDEX.md`, links and `SKILL.md` are left as they were.

### 7 December 2026: a long ingest ends by looking across the whole

After the same 51-video course was repaired by hand, the owner asked whether an ingest should end with a pass that weaves the source into the rest of the library, whether the plugin already had one, and whether it was worth adding. He said why it matters (punctuation tidied):

> Making everything connected and integrated and holistic is a big part of the vision for knowfu.

The plugin has three places that connect: stage 5 "Connect", "The second source and after" and "A source that restates". In a long ingest each runs once per span and looks out from that span's pages, and nothing ran across the finished whole. He had already asked, on this date, that a missed rule be fixed at its root in the guide and that checking not be overdone. The wording below is the agent's, his to overrule.

- **What the repair found.** The course went in over 13 commits and made two new topics beside six older ones. The repair added 38 links between pages in different topics, 23 of them joining a new topic to an older one. It found that the course implies an older principle that no span had landed on, which gave that principle a second separate teacher. The domain page named six of the eight topics and two of the four teachers. Two checkers tested 260 sentences saying the course leaves something out against all 51 transcripts: 7 were wrong and 68 partly wrong, because a page written from one lesson spoke for the course and another lesson gives the thing.
- **Whether the agent could see the rule.** In part it couldn't. Stage 5 tells each span to look at other topics, and the transcript in the entry below shows no guide in context for most of the ingest, which the reread after a compaction addresses. A pass across the finished whole, a stage for the domain page and a rule for the reach of such a sentence were in no guide to lose.
- **One pass across the whole, in the last span.** The ingest guide's "A long source over several sessions" gains a line: in the last span, or with the last lesson of a course registered a lesson at a time, run Connect and "The second source and after" a second time before the commit, for everything the source or course wrote or added to. It is one more run of two things the guide already asks for, not a new stage.
- **The domain page has a stage.** No guide said when to revise it. Stage 5 now ends by reading it and revising what the source made out of date.
- **A line saying a source leaves something out names what was checked.** It says the teacher gives none only after every source of that `family` was searched, and it is checked again when another source of the same family lands on that principle or note. Of the 69 wrong or partly wrong sentences that could be pulled from the checkers' reports by pattern, 51 named no lesson. The other 18 named or cited one and another lesson gives the thing: the rule keeps those true and doesn't find the other lesson. Finding it took a search of the whole course, which the guide doesn't require.
- **Not built, the agent's recommendation: an engine report of candidate links.** The repair used a script that printed pairs of principles in different topics that share words and have no link. Replayed on the library as it stood before the commit that credits it, the 60 pairs it printed held 1 of the 10 principle links that commit added. Ranked by the engine's stored vectors, none of the 10 came in the first 200 of 2,026 unlinked pairs. A second report, principles that carry a family's evidence and link to none of the topics where that family holds the most, printed one line of 17 before the repair and the same line after. The links a reader chose join ideas said in different words, which is what stage 5 asks a reader to look for and what a ranking by likeness puts last. The reading itself is affordable: the eight topic pages, each listing every principle in a line, come to about 25,000 words.
- **What would change that.** A domain whose topic pages no longer fit one read, or a long ingest that makes the closing pass and still misses links such a list would have ranked high.
- **How to tell whether it worked.** In the next long ingest's history, the last commit or one after it changes principles outside the source's own topics and the domain page.

### 7 December 2026: read the guides again after a compaction

A 51-video course ingest on 6 December finished with frames kept and cited and none shown as a picture, and with 13 older principles that had gained a second teacher's evidence and were never reread with both in hand. Both rules were in the guides. The session that ran the ingest proposed two checker warnings, and the session asked to build them measured them against the owner's library and proposed two narrower ones. The owner asked a different question first (punctuation tidied):

> Is the reason why the images didn't happen because compaction happened and it lost the ingest.md context? If so then maybe just adding a rule for the agent to reread the guides after compaction would fix the problem at the root, rather than bandaid fix it.

Nobody had looked. The ingest session's transcript says yes, and he chose the root fix.

- **What the transcript shows.** The host compacted the conversation eight times during the ingest. After each one it attached `SKILL.md` again and nothing else. The agent read `ingest.md`, `format.md` and `video.md` whole at the start and once more after the first compaction, and the second compaction came five minutes after that read. Eleven of the thirteen older principles got their new evidence entries eleven minutes later, with no guide in context. No picture was written until the repair the next day. In a three-video ingest the day before, the agent read the part of the format guide that holds "Pictures" straight after a compaction and wrote its first picture eleven minutes later.
- **One sentence in `SKILL.md`.** After a compaction, read the guides again, whole, before writing anything more. `SKILL.md` is the only page a host keeps, so it is the only place the sentence is in context when it applies. It already said to read the guides "first, every time". That sentence came back after every compaction and prompted one whole read, so the new one names the compaction. A reread costs about 12,000 words each time, and it brings back every rule in the guides, where a warning would have brought back the two that were noticed missing.
- **Not built, the owner's choice: the checker warnings.** He asked that checking not be overdone. What was measured, in case the sentence turns out not to be enough:
  - A standing warning for each source whose kept frames are cited and never shown prints 117 lines on a library that prints 4 warnings. After a deliberate pass over that course, 15 of its 51 lessons still show none, so about a third of lessons could never clear it honestly. Counted by teacher instead it prints 2 lines, and goes quiet for good after a teacher's first picture.
  - "The summary was left as it was" fires on 26 of the 30 times a principle gained a new teacher in the library's history, 11 of them where the agent had rewritten other lines and rightly kept the summary. "The summary names one of its teachers" printed 11 lines, one of them on a summary that says "both teachers", and missed 6 of the 10 principles then still unread.
  - The pair that held up when replayed over the library's history asks only about the change in front of it. One line when the pages changed since the last commit cite kept frames and show none: it would have printed on all 13 commits of the course ingest and stayed quiet on the short ingest that showed pictures. One line when a principle gains its first evidence from a new teacher and nothing above `## Evidence` changes but the date: 15 of the 30, including 12 of that ingest's 13 and none of the 11 from the short ingest, where the agent did rewrite.
- **How to tell whether it worked.** A session's transcript records each compaction and each file read with its time. In the next long ingest, each compaction should be followed by a whole read of each guide before the next edit to the library.
- **The report names the pictures.** The agent's choice, his to overrule: the ingest guide's report list gains one line, which pictures were shown or why none when the source had figures or kept frames. He found the missing pictures by reading the library a day after the report.

### 6 December 2026: what three long video ingests found

Three long video ingests in the owner's library, from 2 to 5 December, left seventeen findings about Know Fu. Each was checked against 0.14.0 before anything was proposed. The owner chose what to build: four engine changes, the guide changes at the agent's discretion, and a narrow exception to "nothing wins by being newer". He asked that nothing regress, and that nothing be built for a problem a newer version had already fixed, so the guide changes are the ones whose problem 0.14.0 still has.

- **A registration commits only what it registered.** Adding a source and relinking a moved recording committed the whole library. In one run a reader's half-written source page, and later a whole chapter's drafts, went into commits labelled as registrations before `kf_check` had passed on them. They now commit only the files they wrote and `log.md`. A `kf_check` commit still takes everything, because what it commits has to be what it checked.
- **Adding a source holds the write lock for a moment.** It held the lock for the whole transcription and screen mapping, one to two and a half minutes for a forty-minute video, so parallel registrations failed with BUSY and readers couldn't keep frames meanwhile. That work now happens in `.knowfu/adding/`, and only the move into `sources/` takes the lock. A second add of the same file or the same id is refused while the first is under way, so nothing is paid for twice, and the key is chosen under the lock, so two adds can't take one key.
- **A quotation is held to the moment it cites.** In a recording, quoted words passed if they were anywhere in the cited two-minute unit or the units either side. A script found two quotations sitting before the wrong one of two neighbouring citations, which had passed the checker and a fresh reader. The words must now start within a sentence of the moment cited, or the citation must be a range that takes them in. The checker finds 9 such quotations in the owner's library, each cited at the start of a passage whose quoted words come two to seven sentences later. They need their citations fixed in the home session before its next commit.
- **A spending limit stops a batch.** When the transcription key's daily limit ran out, a script went on to fail every remaining lesson the same way. A refused payment now ends with `SPEND_LIMIT` and a message that says to stop the batch. Checking the key's remaining limit before a batch was left out, the agent's choice: the limit lives at the provider, and there is no one way to read it across providers.
- **One teacher who changed their mind.** On 2 December the owner ruled, for his library, that a teacher's latest stance supersedes their earlier one and that Tensions are for disagreements between teachers. Before deciding whether the skill should say so, he asked why it says never to settle a disagreement by which source is newer: a later stance can be weaker, made to sell something, or poorly recorded, and the older evidence could be lost. The rule's history: 0.5 said "Supersede only with a reason and a scope, and never pick a winner by age, popularity or confidence", and the 0.6 rebuild kept only the prohibition. He chose the narrow exception. Within one `family`, a later source that revises a position wins: the principle states it, and the earlier position stays in that teacher's evidence entry, dated and marked superseded, so nothing is lost. It counts only when both dates are reliable and the two don't differ in scope, such as a market or a beginner's simplification. The Merit line says whether the revision is better grounded than what it replaced. Between different teachers nothing changes.
- **The guides.** The rules added are each tied to a mistake a run made: make a topic in the commit that gives it its first principles, since an empty one blocks every commit; readers copy quotations exactly, fillers included; carry the condition beside a quoted rate, limit or permission; a number said about one example is not a threshold; check a screen readout against the other numbers on its frame; list on a Frames line only frames actually opened; a recording can be dated from its screen; the lead drafts from transcripts while readers take the screen, then checks every exhibit record against what was compiled; and `units.json` counts lines from 0.
- **Not built, the owner's choice.** The topic-size warning that counts generated sections a page can't shrink, because he wasn't sure what changing it would do. Letting the read tools through the gate in sessions the home session starts, because he wasn't sure what it was for; the 13 October decision on deliberate use stands as it is. And lessons from a retired skill of his that turned one teacher's corpus into a framework: he judged most of them things an agent already does, so writing them in would only add length.

### 5 December 2026: a source that only restates costs a citation

A review of another project's memory system (Hindsight, in `plugin/docs/lineage.md`) put a number on something left open on 24 November, that principle files grow with every source. In the owner's library the Evidence sections were 35% of all principle text, 394 of 530 entries were headed "states it", and one principle carried 31 entries from a single teacher's course. The format asked for one written entry per source, so a point a teacher made in twenty lessons was written twenty times in a file that is read whole. The owner's decision (punctuation tidied):

> Change the evidence entry thing. And when a source restates something and warrants a citation rather than a paragraph, it should also consider whether the original entry could stand to be reframed, now that the new source that's restating it has come in.

How it was built, the agent's choices, his to overrule:

- **A citation under the entry it restates.** An entry may end with a "Restated in" paragraph of citations. A source cited there stands the way the entry does and counts with it. Nothing else about an entry changes, and every file written before this is still valid.
- **Same teacher only.** Only sources that share the entry's `family` can go there, and the checker refuses the rest. A separate person who agrees is a second observation, which the topic page counts, so that source keeps an entry of its own, one line long.
- **Restating is a judgment, taught as a question.** A source restates when a reader of the file would lose nothing they could say or do if it had never been ingested. The guide warns about the case that loses most, a condition tucked inside a familiar rule. No word count decides it.
- **The restated entry is reconsidered.** A second lesson saying the same thing shows which part of an entry is the teacher's standing position and which was one lesson's way of putting it. The reader re-reads that entry with both in hand and reframes it when the first lesson's example or wording was standing in for the point.
- **No automatic migration.** Folding existing entries takes a reader, because code can't tell a restatement from a condition. The owner's library is unchanged until he asks for that pass.

What a folded source no longer has in the principle file: its own sentence and its quoted words. Its citation stays, and the words are still in the source, a `kf_read` away.

What a trial showed the same day. A fresh agent with only the guides brought the owner's largest principle up to the new rule on a scratch copy: 33 entries became 24, and the file went from 3,683 words to 3,693. The entries that only restate were the short ones, and reconsidering the entries they joined put words back, so this rule does not make an existing file shorter. What it does is stop a file growing by an entry for every repeat, and the reconsidering paid for itself another way: the agent found an entry that had misreported its lesson. The 35% of principle text that Evidence takes up is mostly entries that bring something, much of it quoted, and whether that detail belongs in the principle or in a note is a separate question nobody has decided. The trial also showed where the first wording of the guide misled, and the guide was rewritten for it: the test for a restatement is now made against the whole file with the source open, a case counts as something brought only when it shows what the file lacks, and an entry is described as a teacher's point that several lessons can share.

### 5 December 2026: pictures in notes and principles

The owner asked for notes and principles to show images or frames that are particularly relevant to their point, "only in the situations where an image explains something that words can't", linked straight from the folder they're in, and loading when the library is opened in Obsidian. How it was built, the agent's choices:

- **Only kept exhibits are shown.** The `frames/` and `pages/` folders are caches that can be cleared, so a link into them would break. "Keep" now takes a PDF page too, whole or cropped, because a figure in a book is the plainest case of a picture that words can't replace.
- **A relative Markdown image, not Obsidian's `![[…]]`.** The relative link renders in Obsidian, in an editor's preview and on GitHub. Obsidian's embed works only in Obsidian and finds a file by its name alone, and frame names such as `t0012360.jpg` repeat from one video to the next, so it could show the wrong frame. The checker refuses it.
- **The words still carry the point.** Recall carries text only, so the sentence beside a picture states the point with its citation, and the picture's brackets say what it shows. `kf_read` returns a note or principle with its pictures, so a reader that opens it sees them.
- **Open the library folder as the vault.** The owner had opened `knowledge/` in Obsidian. Obsidian shows only files inside its vault, and the exhibits are in `sources/`, so the library's own folder has to be the vault.

### 5 December 2026: recordings stay on the drive, and notes keep their detail

- **No second copy of a recording.** The owner keeps his course videos in his own folders, and the library's sources had grown to 13 GB copying them. A recording is now pointed at by its path and hash; transcripts, filmstrips, frames and exhibits stay in the library. Documents and videos fetched from a link are still kept, since a document's folder is often cleared and a fetched video has no other home.
- **Notes may run to 2,000 words, and are never compressed to fit.** "The whole idea of notes is to have a spot where the AI can go into specific detail behind the front layer of principles. I don't want Know Fu to compress explanations just to fit under the limit." Past 2,000 words the answer is a split along an idea's boundary, each part keeping its full explanation. The checker's warning used to suggest cutting background as well as splitting; it now names the split only and says never to shorten. Recall's default budget rose with the limit, from 6,000 to 8,000 tokens, so long notes still load whole beside each other.
- **Procedures and cases get 4,000 words.** Later the same day, after another session had read the eight notes over 2,000 words and kept them whole because they were procedural, the owner asked for more room for those kinds rather than a warning on every check. A `method` or a `case` is asked about past 4,000 words, and recall's default rose again, to 10,000 tokens, so the longest method in his library still loads with a typical note beside it.
- **What "never shorten" covers.** The owner asked whether shortening is ever a better fix than splitting. The agent's answer, which he can overrule: never for the explanation (reasoning, steps, numbers, exceptions, cases), and always for text that isn't explanation (a point made twice, which is common after a second source is merged into a note; background any capable model knows; the source's story retold). Those cuts are right at any length, so the warning names them without making them the way to clear it.

### 24 November 2026: principles in their own files, weighed on the way in

After two videos went into one test library, the owner read the result and asked for a different shape. Three things he saw: the topic page was growing toward the problem it was built to solve, the detail files mostly retold their sources (eight of nine were marked as reporting a source), and nothing said how good any idea's reasoning was. What he decided, over two rounds:

- **Principles are the front layer, one file each.** The topic page frames the subject and lists every principle in a line that links to its file. Behind them sit the detail files, now called notes. Everything is linked both ways.
- **Extract and attach.** A new source's ideas go into the principles the library already holds, and new principles are extracted where none fits. He caught a draft that said only "attach": "don't forget that it's about extracting principles too, not just attaching to them." He also rejected a proposal to extract claims as the unit, since lists of claims with no connecting tissue are what he built Know Fu to get away from.
- **Logical merit is judged on the way in.** A proposal for a second reader to audit each ingest against eight questions was refused outright: "I don't want an audit pass after the ingest, that's not the right scope for this. I want some sort of judgement of the logical thinking of the information nodes on the way in, not a full audit thing." And on scoring: "that's how you pigeonhole." What he asked for is that the reader be aware of merit while ingesting, with at most a light classifier. So each principle has a Merit line in the reader's words and names its kind of support, a list 0.5 already had and the rebuild dropped.
- **Retelling is fixed in the instructions.** "Retelling is a writing style or an intent, not a number." The 35% warning is gone. He also pointed out that a test for retelling can't be a blanket rule, since a debate or a case is meant to explain what a source said.
- **Edits are silent.** A principle is rewritten in place and git keeps the history. No history sections in the files.
- **Split near forty.** A topic with about forty principles is split along the groups that link to each other.
- **Deferred:** a domain profile for trading. He raised it as a thought experiment and said not to narrow the scope.

Removed with his agreement: the per-stretch digest paragraphs on a source page (the map is now a line per stretch), the 35% retelling warning and the ratio it printed, and the generated `_index.md`. Brought back from 0.5 at the same time: looking for connections after writing, and testing new principles by having a fresh reader apply them to a case, including one just outside a principle's limit.

After reading the first library built this way, the owner added four things the same day:

- **Names, not codes.** "Once the library builds up there will be all these codes that I don't know what they mean. And some codes will actually be the same person but I won't know it." Evidence headings read "Mara Venn (WKH): states it", written by the checker from the source's page. Prose names the person. Keys stay inside citation brackets, and each topic page ends with a key to them.
- **Two optional lines on a principle**, both from 0.5: what would change it, and the idea in general terms. Written only when there is something to say.
- **Evidence against, weighed with evidence for.** He asked whether it needs its own section and worried about principle files growing. It stays in the one Evidence section, headed "disputes it" or "qualifies it", and the topic page now counts it. That was the agent's recommendation at his request.
- **Gaps stay on the topic page.** He asked whether each principle should have a "Gaps and open questions" section, to help choose the next source. The agent recommended keeping them in the topic page's Open questions, one list that is read whole, with each question naming its principle and what would settle it. Also at his request, and his to overrule.

Two sources that share nothing but a method are separate sources, and the count says so. He corrected a grader's note that two unconnected teachers were "the same school".

How the agent got here matters for next time. It proposed the audit after sending a subagent to skim outside prior art, and found the owner's answer only when it read 0.5's own lineage page and note guide. Read the project's earlier versions before looking elsewhere.

### 23 November 2026: how a video's frames are chosen

The owner's starting point: "I think it needs to be based on what it reads from the time-coded transcript." A frame once a minute is "kinda random and not targeted". He approved this division after asking for it to be explained in full, because an unexplained rebuild is how capability was lost before:

- **The transcript drives.** The reader decides where to look. If a point can't be restated with its specifics without the picture, it looks.
- **Code makes a map and no choices.** A filmstrip of the moments the screen changed and settled, so the reader knows what is there to ask about. The owner: "the code-based frame picker is just for the filmstrip."
- **Any second can be asked for**, and the screen for a sentence comes back settled, because the drawing lands after the words.
- **Skipping shows.** Each digest lists the frames opened, and the checker compares that with what was opened.
- **Sizes**, from the owner's test on chart frames: 1080p as it is, larger sources at 2,576 px, smaller ones enlarged to 2,576 px, and a crop when a detail needs it.

Removed with his agreement: the frame sampled once a minute. The filmstrip replaces it.

### 23 November 2026: one transcriber, taught the library's vocabulary

The owner's earlier video work used two OpenAI models per recording, one for accurate words and one for timestamps. OpenAI shuts the timestamp model, `whisper-1`, down on 26 February 2027. A test on one of the owner's trading lessons put one hosted model, MAI-Transcribe 2 through OpenRouter, level with the better of the pair on words and ahead of the other on timing, at about a sixth of the cost. The owner's decision: "Switch to MAI-Transcribe 2, lock it in."

He later ruled out a second model run beside it: "I don't reckon we need a 2nd transcriber, MAI does the job. And if the video is from YouTube then Know Fu can grab the 2nd transcript from that anyway." A video added by link keeps the page's captions for that purpose.

The same test found that the model hears a subject's terms when it is told them. The owner agreed that each recording should be transcribed with the vocabulary of the topic it joins, so transcripts improve as the library grows. Hosted transcription over local (September 2026) stands: no local model tested better.

### 23 November 2026: dependencies are welcome when they earn their place

The 0.6 rebuild wrote "no installed dependencies" into the commitments table and "never needs a package" into AGENTS.md. Both were the agent's choice. The owner never asked for either, and reversed them when he found out (punctuation tidied):

> I was completely okay with dependencies. The local element is the point, dependencies are what weaponizes that. I'm completely okay with dependencies if it means better performance. I don't want dependencies for the sake of it, but I'm not against it if it's better.

And on what he had asked the rebuild for: "I wanted optimization as in improving it." Lighter was never the goal.

The rule now: a dependency is welcome when a test shows it improves ingestion, retrieval or checking. It is optional and found at runtime, so a clean clone still runs without it. What the owner agreed on the same day:

- **Add now:** the video tools 0.5 had and 0.6 dropped (a crop from the native frame, a filmstrip of candidate frames, padded audio chunks, word-level timestamps), yt-dlp for video links, and OCR for scanned PDFs.
- **Test first:** a layout-aware PDF converter for tables and formulas, and a reranker.
- **Leave out:** a graph database (his own 12 October decision stands) and a local embedding model (the hosted one is better and already on).

A review on this date compared 0.7 with 0.5 and found capability the rebuild had removed without listing it. The list is in [the rebuild record](REBUILD.md#correction-23-november-2026-capability-the-rebuild-dropped-without-listing).

### 10 November 2026: the rebuild

The owner asked for the architecture to be assessed from scratch, left the direction to the agent ("I'm trusting your intelligence to come up with the best architecture… if you want to completely revamp it then I would probably trust that"), and asked that the old version be kept in case he wants to go back. The assessment found the 0.5 design built around the wrong unit of knowledge, and version 0.6 replaced it. What changed, decided by the agent under that instruction and recorded in [the rebuild record](REBUILD.md#earlier-owner-decisions-what-happens-to-each):

- The Markdown files are the library. JSON records, releases, proposals, jobs, lifecycle plans, the ledger, modules and the evaluation harness are gone. History and rollback are git.
- Domain, then topic. A topic is a folder with a principles page. This changes the 17 October decision, following the owner's own 23 October thinking.
- One library for every agent. This settles a question the owner had deferred.
- A topic the owner pins to a project loads there without invoking the skill. Use is otherwise still deliberate.
- No local embedding model, QMD, Docling or Python environment. Embeddings through an API are an optional second search channel (see the owner's review below). The blanket rule behind this bullet, no installed dependencies, was reversed on 23 November.

The owner chose the size of the acceptance run: three chapters, within five subagents.

After reading the result the same day, the owner corrected three things, and each changed the build:

- **Performance, not cost.** "Cost wasn't really my worry anyway. I was more concerned about sluggish speeds or ineffective ingestion or retrieval at some point in the future, context bloat. I wanna optimize for performance." And on length: "Isn't the important thing that the searchable L1 bit is short? Can't the deeper stuff be longer since the AI will have deliberately selected that document to read anyway?" He is right, and the first 0.6 guides had drifted toward economy. The delta rule stays as a rule about what goes in. The pressure on account length is gone, the retelling warning sits at 35% (recorded here as the owner's figure; on 24 November he said it was the agent's suggestion and never his, and 0.12 removed the warning; it followed a first move to 50% that he called too close to the 63% retelling this rebuild exists to prevent) and is described as a description and never a target, and recall loads whole accounts up to a larger default budget.
- **Build for the size it will reach.** "I'm not building for this size, I'm building for futureproofed bigger size." Keyword search carries topic-scoped questions at any size, and fails on cross-field questions, which matter most for invention. The semantic channel is built, optional, and on in the owner's library.
- **One shared library was always the intent.** Separate libraries per agent were only for the testing phase. Commits and log lines now name the agent that wrote them.

Version 0.5 is kept as the tag `v0.5.0` and the branch `records-engine-0.5`.

### 23 October 2026: first principles

Thinking aloud, not yet deciding: "I'm wanting Know Fu to be something that extracts or distils the first-principles from the book, video, paper or transcript." He pictured a top layer per topic that lays out the first principles, a paragraph each, with links to deeper write-ups; a domain index above it; and the library as "a generative tool" for building things. Version 0.6 is built on this.

### 20 October 2026: ingest speed

The first book ingest took 5 h 33 min in Claude Code and 2 h 53 min in Codex, which the owner called too slow to use. He decided that long books are read by several readers at once with one writer, and that the semantic search embedder is a setup choice with an API acceptable for his own library. He left open whether to consolidate notes into fewer, broader accounts. Version 0.6 answers that: yes, and readers now write digests in parallel while one lead plans and weaves. The embedder is gone for now.

### 17 October 2026: domains

A domain is a broad umbrella such as Audio or Trading, and the only subject label; a hand-kept label on every note would drift. Changed on 10 November: a topic sits under a domain. The reason for the original decision still holds, and 0.6 respects it. A topic is a folder an account lives in, not a tag copied onto notes.

Code, tool text and docs call each thing by one name: a `domain` is never a "topic", and since 0.6 a `topic` is never a "subject area" or a "category".

### 13 October 2026: deliberate use

The library's value comes from the owner's curation, so Know Fu runs only when the user invokes it. A personal library is read from any project folder, answers and ideas can be saved from any folder, and ingestion happens only in the library's home folder. Know Fu keeps its settings in its own file, `~/.know-fu/config.json`. Versions stay below 1.0 until the owner calls it stable, and every plugin change carries a new version number. All kept. Saving from another folder is now a note in the library's inbox.

### 12 October 2026: no database server

The owner dropped FalkorDB: nothing answered from it, and it was the only reason to run WSL2. Operational memory, if built, is a separate plugin with its own store. Kept.

### 7 October 2026

Reading is checked by the engine; every record says which agent wrote it; a source's independence is set when it is registered (now the `family` field); Know Fu runs with Claude Code as well as Codex from one plugin folder; the code is under the MIT licence. The owner doesn't want claims expiring on a guessed date: whether a source is out of date is for the agent to judge, and a sunset action fits better than validity windows. In 0.6 the reading check is that a source's map covers every page, authorship is in git, and sunset is `status: retired` with a reason.

### 6 October 2026: an invention engine

"Ultimately, I want it to be an invention engine." Inventing new strategies, products, processes and ideas ranks first; explaining and teaching rank a close second and serve it. Ideas get their own lane with walls: an idea never counts as evidence, and its status changes only with a real test result from the owner's own tools against a pass rule declared before the run. Procedures carry decision points ("I need to see the decision tree"). No `analogous_to` link, ever: an analogy worth keeping is an idea. `staging` is the branch where work lands first. All kept; the ideas lane is now a folder of files with the same walls, enforced by the checker.

### 5 October 2026

Budgeted recall is the routine way to answer. A tool for how two ideas connect, because "connecting distant ideas is what drew the owner to this project in the first place". Evidence assessments have to earn their place: a field nothing reads stays empty. Kept as `kf_recall` and `kf_connect`. The three-axis assessment became `basis`, a Held by line and prose.

### September 2026: the original design

From the first design conversations: a machine-oriented library with a readable wiki; preserve raw sources; synthesize, don't copy; honest gaps; an activity log; inference from cited premises is welcome and invented evidence is not; one modular library rather than one per domain; hosted transcription rather than local; no cloud database; a book doesn't become a skill; no fixed quotas of pages or links. Promotion tiers for knowledge were parked and still are.

## Keeping future work on course

For each material change, be ready to say which capability it improves, what understanding it might lose, and what you would observe if it worked. Keep the established intent, current implementation facts and unaccepted proposals separate. A conversation summary, an old recommendation or a convenient default never quietly overrides a decision recorded here. When the owner changes a decision, record the reason here.

Six failure modes to watch, because each has already happened once:

- **Stripping.** A change makes the system lighter by removing something it could do. "Optimize" means better at its job. Before a change removes or replaces a capability, list what the system will no longer do and get the owner's yes.
- **Retelling.** The compiled layer follows its sources' order and voice instead of holding ideas a reader can use. Read a sample of what an ingest wrote; no number shows it.
- **Pigeonholing.** A judgment is turned into a score, a quota or a fixed list of questions, and agents start aiming at it. 0.5's evidence levels came out 91% "moderate", and the 35% retelling warning made a reader trim a good note. Teach the judgment in the guide and let the reader make it.
- **Claim lists.** Ingestion breaks a source into free-standing claims with nothing joining them. This is the failure the owner started Know Fu to escape. Every idea lands in a principle or under one.
- **Machinery.** A component is added to guard against a risk a single-user library doesn't have. Ask what a person with one library and git would need.
- **Slogans.** The principles fill with statements that are true of everything. Each principle needs a boundary and more than one thing it explains.
