# Engineering lessons

Things this project learned the hard way, newest first. Each one says what happened and what to do differently.

## 2026-12-10 - Derive a deny list from the data, and check where the data leaves

The first fix for names in this repository was a hand-kept list of the owner's sources, read by the release check. A scan of the whole history with a list built from the library's own sources found names the hand list's story had missed: test-fixture keys from 0.17, a commit message, and a release check that never looked at commit messages or tags at all. A hand list goes stale at the next ingest, and a release check runs only when someone releases. So the list is built from the library on every run (every source private unless marked public), and git hooks run it where text leaves: each commit, each message, each push, tags included. A commit made with `--no-verify` is still caught at the push. One regex of a thousand phrases took minutes over the history; a substring search per line takes eleven seconds.

## 2026-12-10 - A release check that knows only paths lets a name through

`AGENTS.md` keeps anything naming a source the owner ingested out of this public repository. Two releases shipped such names anyway, in change-log measurements, role-file examples and engine comments, because the agent writing them had the library's sources in its head and the release check looked only for private paths and credentials. A rule nothing checks is kept only as long as someone remembers it. The names now live outside the repository, built from the library itself (the entry above).

## 2026-12-10 - Check the story a plan tells about a script before replaying it

The plan said a thread's lost-content check had caught two folds that dropped content, and asked for the new edit command to flag the same fold. The transcripts showed the check reported nothing missing; the two bad folds were wrong groupings that a reader caught, and the check's only alarms in another course were false. The replay passed by flagging nothing. A figure in a plan that came from a summary needs its transcript read before it becomes a test's expected result.

## 2026-12-10 - Hash runs of words, not sentences, to find a repeated recording

A lesson released again under a new title shared 96% of its eight-word runs with the earlier lesson and only 59 to 61% of its sentences, because each transcription splits the same speech into sentences at different places. Compare text that came through a transcriber by overlapping runs of words.

## 2026-12-10 - A line about the change in front of it speaks once

The domain-page line on the check's reply fires on the change that brings a new topic or teacher. Once that change is committed, the next check compares against a HEAD that already holds the topic, and the line never prints again, though the domain page still doesn't name it. That is the right trade for a reminder the lead reads at the commit (a standing warning measured on 7 December printed 117 lines on a library that prints 4), but it means a lead who commits past the line has lost it. Decide for each such line whether it should speak once or stand, and say which in the guide.

## 2026-12-10 - A test that matches a word can match its negation

A test asserted a commit happened with a pattern for "committed", and it passed on the reply "Not committed: fix the errors first." Match what only success prints, such as the commit hash, not a word failure shares.

## 2026-12-10 - Broad patterns in a detector buy recall with hundreds of false matches

The first absence-line detector had patterns like "the only" and a sentence opening on "No", each of which found one or two flagged sentences and hundreds of others. Measure each pattern's matches against the labelled set and the library separately, drop the ones whose matches are mostly noise, and measure precision on a sample the patterns weren't tuned on.

## 2026-12-10 - Ask the transcripts about the host before building a test session

The role agents depended on host behaviour nobody had checked: whether an agent's own prompt survives its compaction, what its first request weighs, whether siblings share a cache. The plan was to run probe sessions headless, and `claude -p` started from inside the desktop app couldn't sign in. A running session doesn't load an agent file added mid-run, and a slash command pasted as a session's first message is recorded as pasted text and never invoked, so the deliberate-use gate stayed shut on the first probe. Meanwhile the answer to the hardest question was already on disk: Claude Code records every request's system prompt and tool list in the transcript (`api-request-shape`), and all 122 subagents that compacted that month had been sent the same system prompt after compaction as before. Read the recorded requests first. Then plan a live probe as a minute of the owner's time (open this folder, type this line), because only the owner can start a session there and open the gate.

## 2026-12-10 - Put a chance baseline beside a replay's hit rate

The absence replay's first table said the planned list found a refuting page for 41% of wrong lines and the engine's word search for 61%. Both looked like signal until eight random pages of the same topic scored 43%: the checkers' evidence lists were broad, so many pages cited some refuting moment, and the list by meaning was no better than chance. A hit rate means nothing until it sits beside what a random pick of the same size gets on the same data.

## 2026-12-09 - A date in the frontmatter says when a thing was filed, not when it arrived

The first design for checking open questions asked whether a page cited a source "added" after the question was written. Measured, it missed: in a long ingest every source is registered up front, and its evidence lands on the pages days later, so the sources that partly answered three stale questions all carried the same `added` day as the questions themselves, with no time of day to order them. The test that worked read each page as it stood at the question's commit and as it stands now. When a signal depends on "when", check which event the date records before building on it; git can usually say when the thing itself changed.

## 2026-12-09 - Measure the output a reader will be handed, not the mock

A mock of the weigh list printed page titles and came to about 19,000 tokens for a whole domain. The built list printed each page's summary as well, which looked more useful, and came to 36,000. The replay then showed titles were enough to pick the true pairs out. Measure the real output at its real size before calling a step cheap, and add a field only when a reader shows it needs it.

## 2026-12-08 - Try a new input on the owner's real files before trusting a fixture

Keeping a picture from its own file passed its test on a hand-built PNG and a stand-in WebP. The first run on the owner's real charts refused 20 of 25: they were named `.webp` and were PNG or JPEG inside, and the code checked each file's bytes against its extension. A fixture is made by someone who knows what the code expects, so it carries the same assumption the code does. For anything that takes files from outside, run it on the real set before writing the change log, and when a name and the bytes disagree, believe the bytes.

## 2026-12-08 - A rule and the one way to satisfy it are two things

"A picture in the library is a kept exhibit" is a rule with reasons: the picture traces to a source and a place, has a record, and isn't in a cache. "An exhibit comes from a PDF page or a video frame" was never a rule. It was the only door, built when those were the only sources with pictures. Nobody wrote the difference down, so a session facing a folder of charts took the door for the rule and planned to wrap the charts in a PDF to get them through it. When a tool refuses something, its message and its guide should say which part is the rule, so a reader can tell a missing feature from a decision.

## 2026-12-08 - Say where a thing is still shown before saying it was cut

0.17.1 took the list of every source out of the check and the status, and its notes said an agent no longer saw each source unless it asked. The owner read that as the library losing sight of its own sources, which is the thing he values it for. The overview still named all of them: the cut had removed a second and a third copy. And the copy that mattered was the costliest of the three, which nobody had measured. When a change stops printing something, look for every place it is printed, say which of them an agent relies on, and measure that one first. A grouped map of 288 sources turned out to tell a reader more than the list, at under a third of the size.

## 2026-12-08 - A pointer to a generated file is only as fresh as the last check

The new overview first sent readers to `INDEX.md` for every source's title. A test that registered three sources and then opened the index found none of them there: the index is rebuilt by a check, and registering a source doesn't run one. Point a reader at something read from the library as it stands, or say how stale the file can be.

## 2026-12-08 - A reply that names every item is free on the fixture and dear on a library

A check printed one line for each source, and so did the status every session opens with. On the test library of two sources nobody could see a cost. On the owner's library of 288 it was 36 of a check's 49 kilobytes, paid on every check and every session start, and the session reading it wanted two lines. Anything a tool prints per item grows with the library while the fixture stays the same size. Print counts and the items that need attention, keep the full list behind an ask, and look at a reply's size on a real library before calling a tool's output done.

## 2026-12-08 - Git can call a file modified when nothing in it changed

A move waits for any file that holds uncommitted edits. One page in the owner's library was listed as modified with an empty diff. Git compares a file's size before it reads the content: the page had been staged while its working copy had CRLF line endings and was written again with LF, so the committed content sat on disk at another size. `git status` said modified, `git diff` said nothing, and `git update-index --refresh` didn't clear it; only staging the file does. "Modified" from `git status` is a claim about a file's size and times, not about its words. Where the engine asks git whether someone's work is waiting in a file, it confirms by content.

## 2026-12-07 - A format the engine's own reader doesn't need is a format the files won't keep

`format.md` said to quote a string that holds a colon followed by a space. The engine's reader took such a string unquoted, the checker didn't look, and of 99 summaries that needed quotes 93 had none. Nothing in the engine was wrong and every test passed. The owner found it by opening the library in Obsidian, where a strict YAML reader refused each of those blocks and showed the page as raw text. Files drift to whatever the one reader that checks them accepts. Where a guide asks for more than the engine's reader needs, either the checker enforces it or it won't hold, and a file format other tools will open should be read by one of those tools before it is called sound.

## 2026-12-07 - A list of paths on a command line has a ceiling

A move that rewrote links in a few hundred files handed git every path as an argument. 500 library paths came to 38,000 characters and git never started on Windows (ENAMETOOLONG, exit status null, which the old error text printed as "nullnull"). Pass a long list on the program's input, and make an error message survive a program that never ran.

## 2026-12-07 - Replay a helper script before building it into the engine

A repair pass on a 51-lesson course added the links between topics that the ingest had missed. A script written during the repair printed pairs of principles in different topics that share words and have no link, the commit that added the links credited the script, and the next session was asked to consider building it into the engine. Replayed on the library as it stood before that commit, the 60 pairs the script printed held 1 of the 10 principle links the commit went on to add. Ranked by the engine's own stored vectors, none of the 10 came in the first 200 of 2,026 unlinked pairs. The links a reader chose join ideas said in different words, with a similarity of 0.72 to 0.79, and the top of both lists is filled by sibling topics from one teacher at 0.86 and above. The script's other sections showed what each new principle already touched, and the reading did the rest. A tool that was in hand when the work was done hasn't been shown to have done it. Before turning a helper into a feature, run it again on the state it ran against and count how much of the result its output pointed at.

## 2026-12-07 - Before adding a check for a missed rule, find out whether the agent could see the rule

A long ingest missed two rules the guides state, and two sessions in a row proposed checker warnings for them, the second with measurements. The owner asked whether the rules had dropped out of context. Nobody had looked. The session's transcript answered in minutes: it records every compaction and every file read with its time. It showed eight compactions, the guides read whole twice, and the missed work done eleven minutes after a compaction with no guide loaded. The two warnings would have brought back the two rules someone noticed were missed, and none of the other rules that were out of context with them. When an agent misses a rule, look first at whether the rule was in front of it: when the conversation was compacted, when each guide was last read, and what the host attaches again afterwards, which is `SKILL.md` and not the files under `references/`. A check is for a rule the agent could see and still got wrong.

## 2026-12-06 - Run a new test against the code before the change

The first test written for 0.15.0's quotation check passed on 0.14.0 too. The fixture's transcript joins its first two cues into one line, so the sentence the test cited "wrongly" sat inside the one-sentence tolerance, and the test proved nothing about the change. Running each new test against an archive of the previous release (`git archive HEAD` into a scratch folder) showed it, and the case was moved to words from the first line cited two lines later. A new test that also passes on the old code is testing the fixture, so run it there before trusting it.

## 2026-12-03 - Test an install from a clean home folder

The Codex installer was written, documented and run on the owner's machine, where it always worked, because his Codex marketplace file already listed Know Fu from an earlier hand setup. On a new machine the documented command failed on its first step, and nobody had tried one since 0.6. An install that runs where you built it proves little: the machine carries leftovers the instructions never mention. Before calling an install path done, run it from GitHub with `USERPROFILE`, `HOME`, `CLAUDE_CONFIG_DIR` and `CODEX_HOME` pointed at an empty folder.

## 2026-11-24 - A number that describes becomes a number to hit

The checker printed words written against words read and warned above 35%. The guide said to read it "as a description and never as a target". In the first real video test one reader trimmed a good account to get under it, and the other shipped at 74% and ignored it. Neither outcome was the point: the retelling the number was meant to catch is writing that follows the source's order and voice, and a short text can do that. 0.5 had the same problem with evidence levels, which came out "moderate" 91% of the time. When the thing you care about is a judgment, teach the judgment in the guide with an example and let the reader make it. A number beside it will be aimed at, whatever the prose says.

## 2026-11-24 - Read the project's earlier versions before outside prior art

Asked how the library should judge the quality of what it takes in, the agent sent a subagent to skim three outside projects and proposed a second reader that audits every ingest against eight questions. The owner refused it. The answer he wanted was already in this repository: 0.5's note guide had a kind-of-support field with a one-line reason, chosen after a review of eight tools, and the 0.6 rebuild had dropped it without listing it. `git show v0.5.0:plugin/docs/lineage.md` took minutes to read. For any design question here, read the earlier versions' own guides first, yourself and in full.

## 2026-11-23 - A rebuild lists what it removes, capability by capability

The owner asked for the 0.5 design to be assessed and improved. The 0.6 rebuild read "improve" as "make lighter", adopted "no installed dependencies" as a rule of its own, and wrote that rule into the north star's commitments as if the owner had set it. The rebuild record listed the machinery it dropped. It didn't list the capability that went with it: scene-change frames with a frame at least every 20 seconds, a crop from the native frame, contact sheets, padded audio chunks, word-level timestamps, a second transcription model, and OCR for scanned PDFs. The blind comparison tested book questions only, so nothing showed the loss. The owner found it two weeks later when he came back to video.

Before a rebuild, write an inventory of what the current version can do, read from its code and not from its docs. Carry each item forward, or list it as removed with the reason, and get the owner's yes on the removals. Test every kind of source the old version handled, not only the kind the rebuild was about. And keep the agent's preferences out of the owner's list of decisions: a rule the owner didn't make says so where it is written.

## 2026-11-10 - A required field gets filled, true or not

The checker refuses a principle with no "Breaks when", because a principle with no boundary is a slogan. Authors rarely say where their own principle fails. So the first cold ingest wrote boundaries of its own and, on three lines, in the book's voice. Every number in that ingest was right; the fidelity check's findings were almost all here. When a format requires a field the source often doesn't supply, say what to write when it doesn't, and make the label ("Inferred:") part of the format. Otherwise the requirement manufactures the very thing the library exists to prevent.

## 2026-11-10 - Test with a reader who has only the product

An agent given nothing but the skill and a real source found twelve problems in eleven minutes that 19 passing tests and the author's own reading had not: a ratio measured against pages nobody had read, a template that contradicted the sentence under it, citations that looked checked and weren't. Two more came from an agent that only used the library to answer questions. None was a bug a unit test would catch. They were gaps between what the guide says and what the tool does, and only someone following the guide walks into those.

## 2026-11-10 - Level is a result too

The blind comparison put 0.6 and 0.5 level on answer quality for the three chapters tested, with the judge preferring the old library's answers slightly more often. 0.6 used fewer tokens and was far cheaper to build, and that is what the run showed. It would have been easy to report only the token numbers. Write down the comparison you ran, including the half that didn't go your way, and keep the claim to what was measured: a design can be right for reasons one test doesn't reach, and saying so honestly is what makes the next test worth running.

## 2026-11-10 - The unit of knowledge decides everything downstream

Versions up to 0.5 stored a small note per point per source. The first real book came out as 425 notes totalling 63% of the book's length, joined by 583 relationship records, and the six notes that stated the book's organizing ideas were written on the agent's own initiative. Every later problem traced back to that unit: ingests were slow because there was so much to write, revision across sources was impractical at 400 notes a book, and retrieval returned many near-matches. Three weeks of fixes had gone into speed, ranking and staging, all downstream of it. Before tuning a pipeline, measure what it produces against what went in (words compiled against words read is one line of code) and ask whether the unit is the one a reader needs.

## 2026-11-10 - Store what the reader lacks, not what the source says

The reader of this library is a frontier model. 71 of the 0.5 library's records defined terms like mastering and resonance, which any model already knows. Research on agent-written context in 2026 found that text restating what a model knows is neutral or slightly harmful, and that curated material helps most where training is thin. Decide what to keep by asking what the reader would get wrong or couldn't say without it, and keep the original searchable so that leaving something out loses nothing.

## 2026-11-10 - Size the machinery for the user you have

0.5 had releases, proposals, staged jobs with receipts, lifecycle plans, a deletion ledger, modules, access levels and an evaluation harness: about 800 KB of TypeScript and 76 KB of guides for an agent to read before working. Each piece answered a real risk for a shared product, and the library had one owner. Git already gave versioning and rollback. When a safeguard is proposed, ask what one person with one library and git would actually lose without it.

## 2026-11-10 - Nothing to install is a feature worth designing for

A clean clone of 0.5 needed a C++ toolchain for one native module, a 1.1 GB Python environment for PDF tables, and a build step whose output could go stale. 0.6 runs TypeScript directly in Node, uses Node's built-in SQLite, and reads a table by looking at the page image. The plugin folder is the whole product, so a host can copy it anywhere and it runs. Check what the runtime already ships before adding a dependency.

Corrected on 23 November 2026: this lesson holds for plumbing and was applied too widely. Replacing a native module with Node's built-in SQLite lost nothing. Applying "nothing to install" to capability lost the video tools and OCR. The owner's rule is that a dependency is welcome when a test shows it improves the engine, as long as it is optional and a clean clone still runs without it.

## 2026-11-10 - Derive what can drift

A topic page lists the accounts each principle governs, and each account names its principles. Two hand-kept copies of one fact drift, and two practitioners who ran LLM wikis for six months both reported stale cross-references as what broke first. One side is now authoritative (the account's `principles` field) and the checker writes the other. When two files must agree, pick the owner and generate the rest.

## 2026-10-20 - Measure what the model writes, not what the tools do

A book ingest took five and a half hours, and the engine's own timings looked fine: every call came back in about a second. The time was the model streaming output, and half of that output was the same notes sent again, because the guide asked for a dry run before every real call and a refused batch had to be resent whole. Claude Code's logged `output_tokens` undercounted it badly; the characters written into tool inputs told the truth. When an agent workflow is slow, count what the model writes per step, and look for anything it has to write twice. Prefer tools that take a file path over tools that take the content inline, so a fix is an edit, not a resend.

## 2026-10-20 - A safety step the engine already does is pure cost

"Run a dry run first" sounded careful, but a normal `kb_write` already ran every check and staged nothing on a refusal. The dry run added no protection and doubled the writing. Before adding a precaution to a guide, check whether the tool already gives that guarantee.

## 2026-10-17 - Install from a clean clone before trusting the setup steps

The development checkout had a working `node_modules` and a converter `.venv` from earlier work, so every setup step passed there. The first clean clone from GitHub showed two things the docs had never said: `npm ci` needs a C++ toolchain to compile better-sqlite3, and the install script repackaged the plugin inside the engine and copied an out-of-date file list. Check setup changes by installing from a fresh clone of `main` into a new folder, the way a user does, and keep the machine's running engine in that clone rather than in the development checkout.

## 2026-10-13 - An idle Node process doesn't give memory back on its own

Dropping the engine's recall index left private memory exactly where it was, because an idle process allocates nothing, so V8 never collects. A plain forced `gc()` shrank V8's heap from 57 to 19 MB and still returned nothing to Windows. Only the `last-resort` collection gave memory back to the operating system. When a long-lived process should shrink while idle, measure the operating system's view of it (private bytes), not the heap, and ask for the collection that returns memory.

## 2026-10-13 - Check in every app that will run it

Claude Code's terminal command and its desktop app load plugins by different routes. The terminal read the installed plugin and its saved options; the desktop app passed the same plugin as a bare folder under another name, so the options never arrived and Know Fu's server was left out without an error. Three desktop chats failed while `claude mcp list` reported "connected" and headless terminal checks passed. The 12 October lesson below asked the running program where it reads from, which was right, but only one of the two programs was asked. Check in a new chat in each app the user will run, and keep a launch independent of anything one host stores on the plugin's behalf.

## 2026-10-13 - Leftovers from tests make false leads

A stub-engine test on 12 October left a "needs auth" mark for Know Fu in Claude Code's cache. The next day it looked like the cause of the desktop failure, and clearing it cost a test round before it was ruled out. Before a test that registers anything with a host, snapshot the host's settings and caches, and compare after cleanup; Codex's hook test on 13 October did this, and its report still lists the trees it missed.

## 2026-10-13 - A version number names one set of files

The plugin's files changed after 1.2.0 was installed, but the number stayed 1.2.0. The installed copy, which hosts key by version, kept the old files, and two installs under one number held different code. Bump the version with every plugin change; `npm run check:package` now refuses the same version with different plugin files.

## 2026-10-12 - Two agents can name one folder two ways

The pilot library was bound to its folder with backslashes, the way Codex passes it, and Claude Code's first call was refused: Claude Code passes the same folder with forward slashes. The error didn't say which project it had received, so the cause took a code change to see. Compare identities that the outside world spells in more than one way in a normalized form, and make every refusal name the value it refused.

## 2026-10-12 - Ask the running program where it reads from

After the first Claude Code install, a copy of the plugin sat in Claude Code's plugin cache and the install record pointed at it. That looked like proof that sessions ran the copy, so a launch path that already worked got "fixed" and the fix was written up as a bug. A stub launched through the plugin, and a session reporting where it loaded the skill from, showed the checkout was used in place. A file that exists isn't proof that a program reads it. Before changing anything on the strength of a folder layout, ask the running program, with a probe that reports its own environment.

## 2026-10-12 - When a component's job moves, decide its future then

Version 1.2.0 moved link-following into the engine on 5 October, and FalkorDB stayed "optional for now". For a week it kept costing every new install a WSL2 service and a password file. A reindex without it was logged as incomplete, and the code that talked to it only ever ran against stand-ins in the tests. Only a hidden comparison tool and a purge still used it. When a rebuild takes over a component's work, decide then whether the component stays, and write down what would make it worth bringing back.

## 2026-10-06 - A required guard can't ride on an optional feature

An independent audit found that recall carried a filed answer's inherited conditions only when optional graph expansion happened to pull in the procedure underneath. Switch the graph off and the condition vanished, while progressive reading, which resolves guards from exact premises, still found it. The two read paths had drifted apart because each had its own guard logic. Mandatory rules (what must travel with an account, what blocks reliance) belong in one shared resolver that every read path calls. Ranking, expansion and budgets decide what else to show, never whether a guard appears.

## 2026-10-06 - Test the paths beside the ones you wrote

All 131 tests passed while twelve real defects sat next to them: a purge that missed older revisions, a cycle created by a later revision, a check receipt that didn't bind to what it checked. Each test exercised the case its author had in mind. The reviewer found the defects by asking what an ordinary, supported workflow does one step further: revise, then purge; publish, crash, then correct. Write the regression first from the reproduction, confirm it fails on the old code, and only then fix.

## 2026-10-06 - Memoize only finished answers

The recall index cached "not blocked" for a record while a cycle-breaking walk was still part-way through, so the order records were visited in decided whether withdrawn support was noticed. A cache of a partial result is a wrong answer that looks authoritative. Compute properties like reliance as a fixed point over the whole graph, or cache only after the computation is complete.

## 2026-10-05 - A field nothing reads stays empty

Every record carried fidelity, evidence and applicability assessments from day one. In the three-paper test library, all 235 record revisions had all three set to `not_assessed`. Not one was filled in. The guide told agents not to manufacture confidence scores, never said when an assessment *was* worth making, and nothing anywhere showed the levels to anyone. So agents did the sensible thing and skipped them. The review of eight other tools found the same pattern everywhere: counters nobody writes, scores nobody reads.

Before adding a field, name who will read it and the moment the writer actually has the facts to fill it in. Then have the engine check what it can count (here: a level needs a reason, and `high` from thin support needs two independent source families), so that filling the field honestly is cheaper than faking it.

## 2026-10-05 - Compiling should compress

The numbers told the story. The three-paper test library held about 11,000 tokens of authored explanation, 50,000 of verbatim passages and 157,000 of record metadata, yet a single packet answer sent 52,000-80,000 tokens. The packet route followed every input and dependency of every match, so each explanation arrived dragging every page it cited.

A dependency closure is the right tool for invalidation and scope checks, and the wrong tool for deciding what to read. Rank first, then pack to a budget: explanations first, their qualifications and judgments carried along, sources as labels and verified quotes, and an honest list of what got left out. Keep measuring the compiled layer against what retrieval sends. If one answer costs more than the whole understanding, the design is inflating knowledge instead of compressing it.

## 2026-10-05 - Freshness follows publication order

Records written in one batch get slightly different `created_at` times. Comparing those timestamps marked a primer "stale" against accounts published in the very same release, which was nonsense. Decide "newer than" by the release in which a revision first appeared.

## 2026-10-05 - Make the right action the cheap action

Agents were spending most of their ingestion output on bookkeeping: proposal JSON with every default spelled out, full page text copied into passages the engine already had, and the same unit ids listed for three different stages. When the honest action is expensive, it gets skipped or faked. Let the engine fill in identities, defaults and passages from what it already knows, verify what the agent claims (quotes against source text), and save the agent's output for meaning.

## 2026-10-04 - Count the whole reading conversation

A smaller response doesn't mean less model input. Interactive reading can resend earlier context, tool definitions and metadata on every single turn, and that adds up fast. Measure actual cumulative usage, keep budget overruns in the results, and compare quality task by task. By all means compact repeated scope and assessment definitions, but never cut complete explanations or hide conditions to get there. An optional reading interface can be genuinely useful without earning the default.

## 2026-10-04 - Assessment targets are not premises

A judgment can assess several unrelated procedures at once. Treating all its targets as prerequisites of each other meant that reading one procedure suddenly required reading the others. Keep the three roles straight: assessment targets, provenance inputs and conceptual prerequisites are different relationships. Keep the full dependency closure for scope and withdrawal, and let the reading obligation follow the actual reasoning.

## 2026-10-04 - New links can change old knowledge

An incoming qualification can change an existing explanation even when that explanation's own inputs didn't change at all. So calculate impact from both revised inputs and the endpoints of material relationships. Reconsider the primers, examples and questions that depend on the change, and tie each reassessment to the staged meaning. And remember that a new link or a higher source count isn't evidence that practical understanding improved; test changed applications and untouched knowledge separately.

## 2026-10-01 - Faithful extraction can preserve a wrong source claim

The paper pilot found a printed test cutoff that disagreed with exact arithmetic, and a worked-table header that contradicted the procedure's own formula. The original pages confirmed both were errors in the source itself, not extraction mistakes.

Keep the author's account as written, store the independent check as a separate qualification, and retrieve both when applying the method. Never quietly repair the source, and never grade an application correct just because it faithfully repeats the source. Source fidelity, mathematical validity and empirical support are three separate questions, and each needs its own evidence.

## 2026-10-01 - Test authority across every way in

A passing publication test didn't cover exact reads of an interrupted candidate. A scoped read test didn't cover full exports, or running somebody else's lifecycle plan. Authority has to hold no matter which door you come through, so express it as shared invariants and test the alternate entry points, historical reads, ordinary edits, interruption and resumption. A saved receipt of a user's instruction records what they wanted; it can't grant permissions the caller no longer has.

## 2026-10-01 - Where text came from and whether it's faithful are separate questions

Knowing that a text item spans several pages doesn't mean exporting its first page isolates that page's text. Only split it when you can show which characters belong to which page; otherwise keep the item whole with an honest page range. Complementary parsers, raw outputs and original-page images all help the comparison, but neither parsers agreeing nor an exact physical locator certifies faithful wording or table alignment.

## 2026-09-30 - Compare extraction against the page, not against another extraction

A PDF can have a bad text layer even when the page looks perfectly readable, and two parsers repeating the same error are not two independent confirmations. The same comparison turned up a table cell left blank, formula placeholders, and multi-page text filed under a single-page locator. Keep parser settings and original-page references, flag missing content, and check the details that matter against the pixels. AI can repair the reading, but its output needs its own fidelity check: the image-reading run changed one source noun while looking entirely convincing.

## 2026-09-29 - Check the evaluator before repairing the evidence

This one stung. The NIST check penalized a correct table reading, because a source-reader note had put a value in the wrong column. An attempted "repair" then wrote that evaluator error into the compiled account. Reopening the original page showed the extraction and the original answers had read the cell correctly all along.

A reported visual review is not proof of a correct reading. When answer evidence and a rubric disagree, look at the decisive source region again before revising any knowledge. Keep the wrong evaluation and the revision on record, issue a corrected assessment, and separate citation mistakes from application errors. Byte integrity, source fidelity and grader validity are three different checks.

## 2026-09-29 - A plausible fallback answer doesn't prove the index helped

QMD returned document URLs with an index suffix the adapter failed to map, and canonical keyword fallback kept producing plausible answers, so nothing looked wrong. Test with a hit that only the intended route can supply, and look at what it contributes to ranking. Likewise, an application comparison that starts while embeddings are still building is really measuring fallback behavior. Keep that attempt separate and rerun the affected conditions once the view is ready.

## 2026-09-29 - Cache the evidence, reread the authority

The speedup came from cutting repeated file parsing and duplicate work within a request, never from skipping scope, lifecycle or provenance checks. Keep mutable access and deletion controls out of the content cache, compare controls again before returning, and test corrections and policy changes inside the same long-lived process. Be upfront about the filesystem assumptions behind cache invalidation, rather than implying every cache hit is a fresh cryptographic audit of the bytes.

## 2026-09-29 - A rendered PDF can still have broken mathematics

The real-source check found missing glyphs in both the extracted text and the rendered pages, plus a table whose categories depend on column placement. Keep the raw bytes, inspect the layout, and keep a traceable alternative official presentation when you need one. Two presentations of the same publication are still one evidence family. Never quietly swap damaged extraction for remembered mathematics and call it a verbatim passage.

## 2026-09-29 - An adapter folder isn't the whole product

The first plugin worked by pointing at an external engine, but didn't carry enough documentation to explain that it was only half the system. Keep engine, adapter and library ownership explicit. Ship formal contracts and setup references with the adapter, and check the copied contracts against the engine instead of maintaining two sets of schemas.

## 2026-09-29 - Preferences shouldn't pose as requirements

WSL, hosted transcription and a particular drive layout were choices for one installation, not laws of the system. Keep the research contracts and make environmental choices explicit. Label local transcript ingestion separately from fully integrated video ingestion, and connecting to an external server separately from a tested Docker deployment.

## 2026-09-29 - Ask about data locations before initializing

A handy data folder next to the code isn't automatically where the owner wants their library to live forever. Talk through original-media growth, graph persistence, independent deletion history and backups together, up front. Moving runtime state later is a migration, and losing its ledger can break recovery even when every library file survives.

## 2026-09-29 - Influence, fork and dependency are different relationships

Borrowing Memory Graph's design thinking doesn't make Know Fu a Memory Graph fork. Record actual code and package provenance separately from conceptual lineage. An unused fork is just maintenance work for nothing.

## 2026-09-29 - Release checkout bytes matter

Git's newline normalization can invalidate stored hashes even when every test passes in the working folder. Synthetic evidence fixtures keep exact bytes through `.gitattributes`; schema files use normalized LF and their bundled manifests get regenerated. Check the actual staged checkout, not just the folder you developed in.

## 2026-09-29 - Make component substitutions explicit

Keeping the same database and the same architectural purpose doesn't make a custom adapter equivalent to an upstream application that was discussed earlier. A technical spec can describe the substitution accurately and still leave the owner with the wrong picture. Say plainly which component is being replaced, what's gained and lost, and what's unverified, before treating the swap as an understood decision. Broad approval of a design isn't evidence that the trade-off was ever communicated.
