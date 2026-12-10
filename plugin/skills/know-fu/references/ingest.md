# Ingesting a source

Contents: what an ingest produces · what the library is for · what is worth keeping · extract and attach · weighing the logic · principles · notes · the stages · the second source and after · open questions against new evidence · a long source over several sessions · a run card, and stops, resumes and finishing · reading a long source with readers · a collection of sources with many writers · figures, tables and video · checking with a fresh reader · the report.

## What an ingest produces

When you finish, six things are true:

1. The source is registered, with its original kept or, for a recording, its place on the drive recorded, and its text extracted into units a citation can name.
2. `source.md` maps the whole source: one heading per stretch, in order, each with a line saying what that stretch covers, and nothing left uncovered.
3. Every idea in the source that is worth keeping has a home. It became a new principle, or it went into a principle the library already held, or it is a note under a principle. Nothing floats free.
4. Each principle this source touched says, in its own file, why it holds, where it breaks, how well its logic stands up, what kind of support it has, and what this source brings to it.
5. The topic page's frame, tensions and open questions reflect what the source changed.
6. `kf_check` reports no errors, the change is committed, and the owner has a short report of what changed.

## What the library is for

The owner uses this library to build things, and wants it to stand behind what it holds. A library that repeats its sources is a second copy of them, and the originals are already here, searchable by page. What the compiled layer adds is the work a careful reader does: finding the ideas that explain the rest, connecting them to each other and to what other sources said, and judging how far each one can be trusted.

So two things decide whether an ingest went well. The ideas are connected: a principle links to the notes that rest on it, to the principles it depends on or pulls against, and to every source that bears on it. And the ideas are weighed: a reader of any principle can see how good the reasoning behind it is.

The failure to avoid is a retelling, and a retelling is a way of writing, not a length. It follows the source's order and the source's voice: "the speaker opens with… he then shows… finally he says…". It can be short and still be one. Two tests catch it. They apply to principles and to notes that explain a mechanism or a method:

- **Could you use it?** A principle or a method is something you could apply to a different problem without mentioning where it came from. "The author argues that entries should wait for a retest" is a summary of someone's argument. "An entry on the retest risks less than an entry on the break, because the failed break has already been ruled out, until the market is moving too fast to retest at all" is a claim you can build with.
- **Cover the source.** Write the idea with the source closed, from what you understood: the claim, the reason, the limit. Then open the source to get the specifics and the citations right. Text written while reading down a page follows the page.

(The example is invented to show the shape.)

The tests don't apply to everything, because some notes are there to report. A case note tells what happened and what it shows. A debate note lays out each side's position in that side's own terms. A reference note holds a table. Those are meant to say what a source said.

## What is worth keeping

The reader of this library is a frontier model. It already knows the common knowledge of most fields. What it lacks from a specialist source is narrower:

- the author's frame: the idea that makes the subject hang together their way
- claims that surprise, or that contradict common advice
- specifics: numbers, thresholds, orders of steps, decision rules, named techniques
- conditions and failure modes: when the usual advice breaks, and what the author says not to do
- worked cases, with what they show
- the author's own terms, where they carve the subject differently

For each thing you might write down, ask: would a strong general model, asked cold, already say this with this precision? If yes, it is at most a clause that sets up something that isn't.

> Not kept: "Overfitting means the strategy has fitted noise in the sample." Any model says this unprompted.
>
> Kept: "The author won't read a backtest with fewer than 30 trades per free parameter, and drops any parameter whose neighbours within 10% either side lose more than half the edge [KEY p.212]." A rule with numbers, which the model could not have produced.

(Invented, to show the shape.)

This is not a quota: a practitioner's private course may be nearly all worth keeping, and a popular overview nearly none. And it is not a licence to drop detail you find dull. Exact numbers, the order of steps and the exceptions are what a specialist source is for.

## Extract and attach

For each idea the source carries, the first question is whether the library already holds it. Load the topic page before you plan, and open any principle whose line looks close.

- **The library holds it.** Add to what is there, and first settle what this source brings that the principle file doesn't already hold: a reason the earlier sources didn't give, a case, a number, a sharper limit, a condition. When it brings something, give the principle an evidence entry for it that says so in a few lines. When it brings nothing, it restates, and what it gets is under "A source that restates" below. If the source says the principle better, rewrite the statement, and the title too when it carries one source's terms. Keep the file name, because links point at it. The principle is edited in place and git keeps the earlier wording, so don't keep a history in the file.
- **The library holds something near it.** Decide whether the two are one idea seen from two sides or two ideas. One idea: widen the principle and say what each source contributes. Two: write the new one and connect them.
- **The source disagrees with what the library holds.** Keep both. Give the principle an evidence entry headed `disputes it` or `qualifies it`, work out what separates the positions (different goals, different conditions, different definitions, or a real dispute), write that as a `debate` note, and add the tension to the topic page. Between two teachers, never settle it by which source is newer or more confident. A `debate` note is for positions a reader needs to see side by side. When a source only narrows a principle's scope, the evidence entry and a sharper "Breaks when" are enough.
- **The teacher has changed their own mind.** A later source of the same `family` that revises a position an earlier one took is the one case where the newer wins, because a teacher's latest view is their current method, and showing it beside the old one as two equal positions misleads. The principle states the later position. The earlier one stays in that teacher's evidence entry, marked superseded, with its date and citation. It is not a tension and gets no `debate` note. First make sure it is a revision: both dates are reliable, and the two don't differ in scope (another market, audience or level, such as a simplification for beginners). A contradiction inside one session is no revision either; recency can't settle it, so say it in the principle's Breaks when or Merit. Then say in the Merit line whether the later position is better grounded than the one it replaced, since a revision can be weaker, or made to sell something.
- **Nothing holds it.** Write a new principle if it explains other things, or a note under the principle it is a case of. If no principle fits a note you are sure is worth keeping, the page is probably missing a principle: look for it.
- **Any model already knows it.** Leave it in the source.

Adding to what exists is the default. A new principle file is right when the idea would otherwise have to be squeezed into a principle that says something else.

Extracting matters as much as attaching. Authors rarely state their principles, so a source whose every sentence went into existing files may still hold an idea nobody has written down. Two ways to find the unstated ones. Invert what the author keeps warning against: repeated warnings about drowning a mix in reverb point at a principle about what depth needs. And ask of a candidate, "if this were false, how much of the source stops making sense?" If one procedure falls, it is a rule and belongs in a note. If several parts fall, it is a principle.

### A source that restates

A principle file is read whole whenever a decision leans on it, so a point one teacher makes in twenty lessons is written once and cited twenty times.

**The test.** Picture the principle file with this source, and every citation to it, taken out. The source restates if no line has lost its only support and a reader can still say and do everything the file allowed before. Make the comparison with the source open at the place you would cite. An entry's wording is no guide to what its source says: a lesson whose entry reads like a repeat may be the one the Why line rests on, and a rule said again may carry a condition the file lacks. The condition is what gets lost most easily: "hold forty minutes at cone 9, except in a kiln under ten cubic feet" does not restate "hold forty minutes at cone 9". (Invented, to show the shape.) A case brings something when it shows what the file doesn't have: an outcome, a failure, a number, a situation the rule hadn't been applied to. The rule said again over another example is a restatement. A specific that another principle or a note already holds is held: link to it.

**Where it goes** depends on whose source it is (`family`, in `format.md`):

- **The same teacher or work already has an entry making that point.** List the source in that entry's `**Restated in:**` paragraph and write no entry for it. When several of that teacher's entries make the point, use the fullest.
- **A separate teacher or work.** A second person saying it is an observation in its own right, and the topic page counts it. Give it its own entry: one line and its citation.

A source that does bring something keeps an entry however short. When what it brings is already written in Why or Breaks when with its citation, the entry says so in a line and doesn't repeat it.

**Then reconsider the entry it joins.** An entry is a teacher's point, not one lesson's telling of it, and a second lesson making the point shows which part was the standing position and which was that lesson's example, market or wording. Re-read the entry with both sources in hand and ask whether you would frame it the same way now. When the two put the point in different words or on different examples, rewrite the entry around what they share. When the joining source adds a detail to the same point, put the detail in the entry's words with its citation. When the joining source says the point more clearly or more fully, make it the head of the entry and list the earlier one. Ask the same of the principle's statement, title and summary when they still carry the first lesson's terms. When the entry already says what both sources say, leave it alone.

A principle file written before 0.14 has an entry for every source. Bringing one up to date is this same judgment made for all its sources at once, so make it against the whole file and the sources themselves, never one entry at a time.

## Weighing the logic

The owner doesn't want a library that parrots. As each idea goes in, judge it the way a sharp colleague would while listening: is this actually a good argument? You are not grading the author, and you are not filtering. An idea with thin support that a practitioner would still use belongs in the library, with its thinness said plainly. What the library must never do is hand over a teacher's confident assertion looking the same as a result from a hundred trials.

Ask three things of every principle, and write the answers in its **Merit** line in a sentence or three:

- **Does the "because" follow?** Is the reason a mechanism you can check against the cases shown, or is it a restatement of the claim, an appeal to experience, or a story that would fit any outcome?
- **What is the strongest objection?** State the best thing a skilled person who disagrees would say. If another source in the library says it, name that source.
- **Where is it thin?** Cases the author picked after the fact, no failures shown, a number with no data behind it, one market or one period, a definition that shifts between uses.

Then name the kind of **support** it rests on, in the file's frontmatter. Pick the strongest kind any source gives it:

| `support` | What it means |
|---|---|
| `review of studies` | A source pulls together several independent studies or datasets. |
| `controlled comparison` | Someone ran it both ways and compared, with the method stated. |
| `measured data` | Counts or measurements over many instances, without a controlled comparison. |
| `worked cases` | Shown on examples, usually chosen by the author. |
| `reasoned argument` | Argued from a mechanism, with no cases or data to show it. |
| `bare assertion` | Stated on the author's authority and nothing else. |
| `our inference` | No source states it. You derived it from what the sources show. |

The kind is a description, not a score, and there is no strength rating on purpose: a scale gets the middle value nearly every time and stops telling anyone anything. The engine counts how many separate sources state or imply each principle and shows that beside the kind on the topic page. Two lessons by one teacher share a `family` and count once. The count says the sources are separate people or works. It can't say how they came to agree, so where it matters you say it in the Merit line: two teachers who each show it on their own trades or data are two observations, and two who pass on the same named method are closer to one.

> - **Merit:** The reason given is a mechanism (stops cluster under an obvious low, so price reaches for them) and the three charts fit it. All three were picked after the fact and no sweep that failed is shown, so nothing here says how often it works. A skeptic would say any reversal can be relabelled a sweep afterwards.

(Invented, to show the shape.)

Two more lines are there when they earn their place and are left out when they don't. **Would change if** says what evidence would overturn or settle the principle: a count, a test, a kind of case nobody has shown. Write it when you can name something specific. **In general terms** restates the principle without the field's own words, for an idea that plainly reaches beyond its field, so a question from another field finds it. A sentence or two each. A line written to fill the slot is worse than no line.

Evidence against a principle is kept with the same care as evidence for it: an entry under `## Evidence` headed `disputes it` or `qualifies it`, saying what that source shows and where. A later reader can weigh both sides only if the opposing case is written as fully as the supporting one.

Keep three voices apart everywhere: what a source says, what its screen or its data shows, and what you conclude. An evidence entry is headed with how the source stands: it `states` the principle, it `implies` it (you are reading it out of what the source does), it `qualifies` it, or it `disputes` it. "Breaks when" is where a compiler is most tempted to write its own view in the author's voice, because authors rarely say where their own idea fails. When the source gives the limit, cite the place. When it doesn't, begin the line with "Inferred:". A line saying a source leaves something out is your finding too, and it holds only as far as you looked, so write it for the source in view, with a citation of the stretch you searched: "Venn's handbook states no limit [VNH p.1-240]". A line that speaks for the teacher, "Venn states no limit", is written only in a closing pass, after every source of that `family` has been looked at. What one lesson leaves out, another often supplies: in four ingests, checkers found 282 of 949 such lines wrong or partly wrong. And name people by name: write "Venn says", not "WKH says". A key belongs inside a citation bracket and nowhere else, because the owner reads these pages and can't be expected to know thirty keys.

## Principles

A principle is an idea that explains several specific things: practices, rules, cases. It earns a file when it passes three tests:

- **It says something.** Its opposite is a position someone could hold. "Serve the song" fails; "a part reads as loud only against something quieter, so loudness is made by contrast and not by level" passes.
- **It has a limit.** You can say where it stops holding. A principle with no "Breaks when" is a slogan.
- **It explains.** More than one thing in the sources follows from it. A principle needs no note under it to exist: its own file carries its reasoning and its evidence. A rule that explains only itself is a note.

State each principle in words another field could recognize, so it can travel: say what it does before naming the domain's tools. Write its `summary` as the one line a reader of the topic page gets: the principle with its main limit, as in "X, because Y, until Z". One reason and one limit: the full list of limits lives under "Breaks when".

There is no target number. A twenty-minute lesson may honestly hold three or four principles, and a book thirty. Near forty, a topic usually holds two or three subjects: look for groups of principles that link to each other more than to the rest, and split the topic along them. `node <plugin>/engine/cli.ts move` does the moving: it carries principles and notes into another topic, or a new one, with every link kept, and lists the lines of each topic page that were written about what moved. Which page those lines belong on, and a new topic's Frame, are yours to decide (`format.md`, "Moving and renaming").

## Notes

Notes are the detail behind the principles: the things a practitioner looks up or decides by. One idea each. The unit is the idea, never the chapter, the page or the source. The kinds are in `format.md`.

A note opens with its point, then the reasoning, then the specifics, then where it breaks. What must survive into a note: every number that matters, the order of steps, the exceptions, the author's distinctive terms, and a worked case when the source gives one. What stays out: motivation, repetition, background the reader already has, and the source's own order of presentation. Length is not the thing to economize: a note is read on purpose, by an agent that chose it. What keeps a note sharp is its boundary, one idea. `kf_check` asks about a note over 2,000 words, or 4,000 for a method or a case, because at that length it usually holds two ideas. A procedure with its decision points, or one worked case, runs long and is still one idea, which is why those two kinds get more room. The answer is a split, along the line where a reader would look up each part on its own, with each part keeping its full explanation. The things that stay out of any note (above) can go at any length, and a repeat is common after a second source is merged into a note; removing them isn't shortening the explanation. Never cut the reasoning, the steps, the numbers, the exceptions or the cases to get under the number: the detail is what the owner reads notes for.

Where a figure or a frame explains something words can't, show it in the note or principle (format guide, "Pictures"). Show it beside the words, never in their place: recall carries text only.

A `method` note marks its decision points, because a procedure is easy to copy and hard to run. At each place where the practitioner has to choose, say what prompts the choice, what the options are, what decides between them, and how to tell it worked. Sources skip these all the time ("then pick your level"). When the source in view doesn't say how to choose, write that for that source, citing the stretch you searched ("Venn's handbook gives no rule for the level [VNH p.80-96]"), as "Weighing the logic" says. A gap named is worth more than a step that reads as complete. A number the author gives about one example is that example's value, not the threshold: write it as a threshold only where the source states it as one, and otherwise as one example, saying the source in view states no rule. A reader building from the note will take any number it finds at a decision point as the setting to use.

Before writing a note, look for the one it belongs in. Write the `summary` so a reader can decide from it alone whether to open the note: the claim, with its key number if it has one. Add `keywords` for words a question might use that the text doesn't.

## The stages

The order matters, because each stage is what makes the next one possible.

1. **Register.** `kf_source` with action "add". Name the author, since sources by one author count once as support (`family`, in `format.md`), and since the author's name is what the owner sees beside every citation key. Name the person who teaches, not the channel or publisher: when a recording names its speaker only once you've heard it, correct `authors` and `family` on the source page then. Agree the topic with the owner if the source's place isn't obvious (`kf_brief` shows what exists). Registration needs no topic to exist: for a recording on a new subject, leave `topic` out and pass its `terms`. For many sources, `node <plugin>/engine/cli.ts source add --manifest <file.json>` registers a list one at a time, each with its own cost cap, skips what the library already holds so a rerun carries on, and stops at the first spending limit (`--dry-run` adds up the caps to put to the owner). When registration prints a `Repeats:` line, the new source shares that much text with another of its family: compare a stretch, and if it repeats, read it as "A source that restates" says rather than in full.
2. **Read and map.** Read the whole source. In `source.md`, write one `### Title [p.A-B]` heading per chapter or stretch with one line under it saying what that stretch covers, so a later session can find where the source deals with something. The map points; it doesn't summarize.
3. **Plan.** With the whole source read and the topic page open, write `sources/<id>/plan.md`: each idea worth keeping, where it goes (which existing principle it adds to, or the new principle or note it becomes), and the places in the source it rests on. This is where consolidation happens: material on one idea from five chapters lands in one place. In a collection of studies whose readers wrote the case notes, the plan starts from those notes and places them. The plan is cheap to change and the files are not, so settle it here.
4. **Write.** Write or revise each principle file and each note, re-reading the cited places as you write. Weigh each principle as you write it. Never write from your reading notes alone: they say what is there, and the page says what it says. A new topic is a new folder: `node <plugin>/engine/cli.ts new <domain>/<topic>` writes the page skeleton. Make it now, when its first principles are being written, and not ahead of them: `kf_check` refuses to commit while any topic's Frame is empty, so a skeleton made for a later chapter blocks every commit until then.

   The checker tests a quotation's words, not what they mean where they stand. When a quotation carries a rate, a limit, a permission or an always or never, read the lines around it and carry into the same sentence any condition, audience or contrary line beside it. "You can pull the bung at 900°" reads as a general permission until you see the next line, "on gas, that is; never on a wood kiln". (Invented, to show the shape.)
5. **Connect.** Look across what you wrote and what the library already held. Which new principle depends on, qualifies or conflicts with another, in this topic or any other? Is a mechanism you just wrote down already in another field's topic under other words? Add those under `## Connections` with the reason. Then revise the topic page: the frame if the source changed how the subject hangs together, the tensions, the decision map, the vocabulary. Put what the source leaves unanswered, or names as unsolved, under Open questions, and what the library itself can't yet answer about a principle. Say for each which principle it bears on and what kind of source or test would settle it: the owner reads this list to choose what to ingest next. Last, read the domain page, `DOMAIN.md`, which says what the domain covers and what holds across its topics, and revise whatever this source made out of date: its summary heads the domain in `kf_brief`, which sends readers on to the page, and nothing flags either when it falls behind.
6. **Check with a fresh reader** (below).
7. **Check and commit.** Fill in "About" and "What it changed" in `source.md` (`cli.ts source changed <key…>` drafts the second from the evidence entries and git, and `--fill <file.json>` writes the text you settle on; the verdicts are yours), set `status: compiled`, delete `plan.md` and any reading notes. Run `kf_check` until there are no errors, reading each warning and either fixing it or deciding it stands. When its "open questions" line appears, weigh them before the commit ("Open questions against new evidence", below), or in a long ingest, in its last span. Then `kf_check` with `commit: "ingest: <title>"`.
8. **Report** to the owner (below).

## The second source and after

This is where the library gets smarter and not just bigger, and it is the case "Extract and attach" is written for. Three things to add:

- After a source lands on an existing principle, read that whole file again and ask: if I wrote this today, with both sources in hand, what would be different? A commit's check names each principle that took a new teacher's evidence with nothing above Evidence changed. Rewrite what would. Its `support` may have moved up a kind, its Merit line may have a new objection or lose one, and its limit may be sharper. Leave alone what wouldn't change; editing for the sake of it wears a page down.
- A source that only restates still tests the entry it joins: "A source that restates", above, says what to ask of that entry.
- A second source that states what the first only implied changes that first entry's weight, and one that shows where a principle fails gives it a real "Breaks when" in place of an inferred one. When another source of the same `family` lands on a principle or a note, check each line there that says the teacher leaves something out: the new source may be where they say it.
- In "What it changed" on the new source's page, name which principles are new, which were strengthened, sharpened, qualified or disputed, and which notes are new or revised. Names and verdicts only: the content lives in the principle files and notes.

## Open questions against new evidence

A question written at Connect is asked with one source in view, and part of its answer may already sit in another topic, or arrive with a later source. Asking is still worth it: a question shows where the edges are. What keeps the list true is a look at the end of each ingest, so the owner, who reads the questions to choose what to ingest next, isn't sent after a gap that is already partly filled.

Once per ingest, before its last commit, run `node <plugin>/engine/cli.ts questions --weigh`. Its default is the work not yet committed. Give `--since` the commit from before the ingest began when it ran over several commits, and `--only` your own folders when another session is working in the library. It lists pairs: a question, and a page that might now answer part of it, because the principle the question names gained a source, because a page near it in meaning is new or gained one, or because the question is new and gets one look at its nearest pages. A line under a pair gives the opening of what the new source brought, which is often enough to rule the pair out without opening the page. A whole domain's list runs to tens of thousands of characters, so send it to a file and read it in parts. Most pairs share a subject and answer nothing. For each, do one of three things:

- **Leave it.** The two bear on each other without answering, and the question stands. If the link between them is worth having, add it as Connect would.
- **Narrow it.** Ask it again for the part still open, about as long as before: one clause says what is now known and links where it lives, and the last says what would settle the rest. Rewrite the question; don't pile the finding on top of the old wording.
- **Close it.** Remove it, once the answer is written where knowledge lives: an evidence entry, a sharper "Breaks when", a note.

Close a question only when a page states the answer with a citation, for the case the question asks about, on the kind of evidence its last clause says would settle it. Anything less narrows it. A test: read the question to someone who knows only the page you would cite. If they could still ask it, what they would ask is the narrowed question. An answer is most often partial because its evidence is about something else (another model, market or timeframe), measures something next to what was asked, or can't separate the cause the question is about. Your own inference never closes a question that asks for a source or a test. A question you find was answered in part by evidence already on the page when it was asked is weighed the same way.

An invented example. "Does a ten minute hold keep the ash runs? Bears on [[#heat-work-matures-ware]]. A source that reports hold times against surface results would settle it." A new source reports one firing in which it did. Narrowed: "Does a ten minute hold keep the ash runs across firings? Bears on [[#heat-work-matures-ware]]. It did in one firing [KLT p.4]. Hold times against surface results over several firings would settle it."

The commit names each question it removes. Name in the report what this ingest narrowed and closed.

The same command then lists absence lines, the sentences saying a source or teacher leaves something out: each one the ingest wrote, and each older one about a teacher who gained a source in the ingest, with the pages that share most of its words, numbered in a key above the list. In four ingests checkers found 282 of 949 such lines wrong or partly wrong, and for 114 of 200 replayed a listed page cited the place that says it. Open the line's own page and the listed pages that cite its teacher, and leave the line, correct it with the citation, or rescope it to the source in view. A large ingest's list runs past 40,000 tokens, so weigh it a topic at a time (`questions --weigh <domain/topic>`). Before a reader starts on a teacher the library already holds, `questions --gaps <family>` lists the gaps the library records for them, for the dispatch.

## A long source over several sessions

A book doesn't have to go in at once. Ingest a span of chapters, commit, and come back for the next span.

- The map covers what has been read, and grows by one heading per stretch. `kf_check` lists the pages no map entry covers yet.
- `status` stays `registered` until the map covers the whole source. Only then write "About" (it is a judgment of the whole source) and set `status: compiled`.
- Each span runs every stage from Plan to Check and commit, so the library is consistent after each one.
- In the last span, or with the last lesson of a course registered a lesson at a time, run Connect and "The second source and after" a second time before the commit, for everything the source or course wrote or added to. Each span's pass looked out from that span's pages alone, so only now can you see what the whole says that no span did, and which older principles it bears on that no span landed on. Weigh the open questions then too, once for the whole ingest, with `--since` the commit from before its first span; earlier spans leave them. This is the closing pass for the family's gap lines: where another of its sources supplies the thing, correct the line; where none of them does, it may now say the teacher gives none, with the sources searched.
- "What it changed" gets a short paragraph per span.
- Say at the top of the topic page that it rests on part of a source, and remove the line when it no longer does. Principles that the unread chapters may overturn are worth an entry under Open questions.
- Run one ingest, or one closing pass, per session. A session that carries a finished job's context into the next re-reads all of it on every turn: one ran a second ingest at a mean of 753,000 tokens of context, about five times what a fresh session would have read. A fresh session knows the library through `kf_brief` and the topic pages, and what the last job learned belongs in a file it reads.

## A run card, and stops, resumes and finishing

An ingest that spans sessions or hands work to agents keeps a run card: a folder named for the run inside the `runs` folder the config names, outside the library, with `RUN.md` and `log.md`. If the config names none, ask the owner where cards go and add it as `runs`. `kf_status` lists each open card with the uncommitted paths in the folders it owns, and in Claude Code a home session that was compacted or resumed starts with the same list. Every ingest so far kept such a file by hand, and it is what made each resume work; one that grew to 130,000 characters was reread whole each time, so dated lines go in `log.md`, which you search, and the card stays short enough to reread.

```markdown
---
status: open
owns:
  - knowledge/ceramics/wood-firing
  - sources/venn-*
---

# Venn's handbook

## Job
## The owner's decisions, in their words
## Standing rules
## To finish
- [ ] the fresh check of each topic, committed
## Agents
| id | role | job | state | output file |
## Next
```

- Commit your own paths at each safe point (`kf_check` with `commit` and `only`), so a stop leaves nothing that blocks the next commit.
- Write each agent's id on the card when you start it, and resume a stopped agent before replacing it: it keeps what it read.
- Where the host shows usage, look before each wave, and don't start one near the end of a usage window.
- When the owner will be away, set a restart where the host offers one.
- Close the card (`status: closed`) when To finish is done: every commit, check and the report. One ingest stopped with its commit and report undone, and no later session noticed.

## Reading a long source with readers

`kf_read` returns about ten pages of a book per call and says where to continue. A source that fits comfortably in your context, you read yourself. Beyond roughly 60,000 words, split the reading across reader subagents, running at the same time. Readers write reading notes and nothing else, except in a collection of studies, where each also writes its study's case note ("A collection of sources with many writers", below). You stay the one mind that has seen the whole source, because principles only show up across chapters, and you write the plan, the principles and the topic page yourself.

Each role's standing rules are written once, in `references/roles/` (`reader.md`, `writer.md`, `fresh-reader.md`). On Claude Code they are the agents `kf-reader`, `kf-writer` and `kf-checker`: dispatch those rather than a general-purpose agent, because an agent's own instructions survive its compaction and it starts at about a quarter of the context. Elsewhere, give the agent the role file's path to read first.

The dispatch carries what the role can't know: the span, the paths to read and write, what matters most in this source and why, and the gaps the library already records for this teacher (`questions --gaps <family>`, kept to the topic). Write it to a file and give the agent the path, since a compaction summarises a dispatch away. Reading notes are working files, deleted before the commit. Two writers never share a file.

**Cost and job size.** Every turn re-reads the agent's whole context, so the second half of a long job costs far more than the first. Measured in December 2026: a reader 350,000 to 470,000 tokens, a writer about 4.9M and a fresh check with its fixes about 6.3M (counting a cached re-read as a tenth of fresh input), a check of gap lines about 450,000 a topic. Leads' first estimates of the agent count ran at about half the real number, so double yours before you quote the owner. Size each job to finish well before the agent would compact: to start with, one lesson with a screen, or about 25,000 words of papers, per reader. Quote the owner the count and cost before starting more than five agents, run them in waves of up to five so a usage limit doesn't stop them all, and quote again after the first wave.

## A collection of sources with many writers

Every ingest with several writers so far invented the same path:

- **The reader of a study writes its case note.** When the sources are separate studies (papers, posts reporting an experiment), each reader's dispatch names a case note for each study it reads (a reference note for a study that is mainly a table of results), with its name and staging path, and the reader writes it beside its reading notes. In December's research ingest, 87 of the 108 facts the checkers found missing had never reached the reading notes, and in the sample checked blind, 12 of 13 sat on a page a writer had cited for something else: the writer opened the paper only where the notes pointed. The reader who read the study whole writes its specifics once, and nothing has to survive a handoff. Only case and reference notes: any other kind of note written from one source follows that source's order and becomes a retelling.
- **The plan fixes the names first:** every new principle id (80 characters at most) and note name, so writers can link to pages not yet written. The case notes are already named and written, so the plan places them and says which principles rest on each. It gives each existing or shared principle to one writer, whose dispatch lists every source and case note that lands on it. Writers write the principles and the notes that compare studies; the lead adds each case note's `principles` and Connections once the ids are fixed.
- **A pilot wave** of two or three writers, whose hand-backs and check findings go into every later dispatch.
- **A staging folder** outside the library laid out as `<domain>/<topic>/`, like `knowledge/`, where writers write and `kf_check` `only` checks their drafts as the pages they will become. A writer revising an existing page copies it into staging first. A writer stopped by a limit then can't leave a half-written page that blocks every commit.
- **One commit per topic:** copy the topic's staged files into the library, check and commit them by path, then run the fresh check of that topic.
- **One integration pass at the end:** the last-span pass in "A long source over several sessions", which is also the closing pass for lines about what a teacher leaves out.

## Figures, tables and video

Extracted text loses what a figure shows and scrambles some tables. `kf_read` marks the pages that carry a caption or number-heavy text; in an illustrated book that is most pages, so choose by the caption. When a figure or table holds content you would cite (values on axes, settings in a diagram, a curve's shape, a decision chart), look at it with `view: "image"` and write what it shows, citing the page. Say so when a number was read off a chart. For a table, `view: "layout"` gives a reading that keeps columns. When the page and the extracted text disagree, the page is right.

Some sources carry their pictures as separate image files: a folder of charts beside a Markdown file, the images a web page was saved with. Only the document is copied into the library, and `kf_source` tells you when you add it which picture files its text names. Open the ones the text leans on with your own file tools and write what each shows, citing the place that discusses it. Keep each one a claim relies on with `kf_source` action "keep", `file` and that place as `loc`: a kept picture stays when the folder it came from is cleared, and a note can show it. A dense chart misreads at full size, so read small text, a price or where a label sits from a crop: once the picture is kept, `kf_read` with `view: "image"`, its place and `box` cuts a region at the picture's own resolution. When the picture and the source's account of it disagree, keep both readings and say which one you read off the picture.

A page flagged `ocr` was a scan read by OCR. Its words are mostly right and its numbers are where it slips, so check a number or a quoted phrase against the page image.

A recording can be added by its link: pass the link as `file`. Call `kf_source` with `action: "info"` and the link first. It shows the length, the cost to transcribe and the page's description, which often names the terms worth sending. A video added by link may come with `captions.txt` in its source folder, the page's own captions: read the same minute there when a word in the transcript is in doubt, and remember that automatic captions are a second machine's guess, not the truth. A script that adds many recordings stops at the first `SPEND_LIMIT` error and tells the owner: the transcription key has reached a spending limit that only the owner can raise, and every later recording would be refused the same way.

When you add a recording, give `kf_source` its `topic` if the topic exists, and `terms`: the speaker's name, the method's own labels, tickers, and any term of art you can see in the title or description that the topic doesn't hold yet. They go to the transcriber, which then hears them; without them a coined term comes back as the nearest common word. Send only terms you have reason to think are spoken. The engine adds the topic's own vocabulary and keywords to yours by itself. A transcribed recording has one sentence per line, each starting with the time it was spoken, and is cut into units of about two minutes. Your map follows the lesson's own parts, and its headings may start and end anywhere inside those units.

For a recording, citations are timestamps like `[KEY 12:34]`. Transcripts mishear names, numbers and terms of art, so check those before quoting them. When the recording has a screen that carries content (a chart, slides, a tool's window), read the video guide before you start (`kf_read` ref "guide:video", or `references/video.md`): it covers the filmstrips made when the video was added, choosing where to look, the Frames line each map entry ends with, and keeping the frames a claim relies on.

If a source's own numbers don't add up, keep what it says, cite it, and state the discrepancy beside it. Never repair a source silently.

## Checking with a fresh reader

You wrote these files with the source in your head, so you can't tell what they say to someone without it. Before committing a substantial ingest, hand a fresh subagent (`kf-checker`, or a subagent given `references/roles/fresh-reader.md`) two jobs, in this order, without your plan or your reasoning. Run it on Opus at effort xhigh where the host offers it. In a December calibration on 20 known errors in one topic, Opus at xhigh and at high each caught 12 and Opus at xhigh reached the most separate facts, 10 of 14, while Opus at medium caught 8 and Sonnet at high 7. One run each. Its dispatch file names the pages, the sources and the other sources of their `family` it may search, the cases, and a notes file for its working copy; the report comes back as its reply. Send the jobs one at a time: Job 1 alone, and Job 2 only once Job 1's answers are back (as a message to the same agent where the host allows it, otherwise as a second dispatch that carries them). Answers in hand before any source was opened are the proof they were blind, which a line the agent writes about itself can't give. In an ingest that commits topic by topic, commit each topic, check it straight after, and apply the findings in a second commit, rather than checking once at the end: a check left for the end is the one dropped when a usage limit comes.

**First, use the principles.** Give it only the compiled layer: the topic page, the principle files and the notes. Give it two or three cases to decide. Take them from the source where you can, choosing ones you did not write up as examples, and hide what the source did. Make each case turn on something only the source gives: a measured number or direction, a threshold, a teacher's own rule or condition, the thing a capable model would get wrong from general knowledge. A case it could answer without the pages doesn't test them: in December a model with no library reached the papers' decision on 37 of 43 cases written as "what would you do", and the library beat it only on the cases that hinged on a specific recent measurement. Add one case that sits just outside a principle's limit, where applying the principle looks right and is wrong. Ask it to decide each case from the library alone, saying which principle it used and why. Then compare with the source. Where it couldn't decide, a principle is missing something a practitioner needs. Where it applied a principle outside its limit, the "Breaks when" line is too loose. Fix the files, not the reader.

**Then, compare with the source.** Now give it the source text and ask for three kinds of finding, in this order: specifics in the source that would change what a practitioner does and that nothing in the compiled layer carries; lines saying a source or teacher leaves something out, searched against the family; and statements the cited places don't support, counting a quotation that is word for word but means something else once the lines around it are read. The first two were the largest kinds in past checks. For a long source, give it the chapters that carry the most.

Apply every finding, or list it as not applied with the reason. The fresh reader hands its fixes back as an edit spec: save it to a file, run `node <plugin>/engine/cli.ts edit <spec.json>` (a dry run), drop the pairs you won't apply, and run it again with `--write`. The same command applies any batch of fixes or folds: each find must match once, and it names every citation, quotation, link and picture a change would remove. It catches a dropped citation, not a wrong grouping, so a fold still gets a reader's look. Before a finding changes a principle's statement, a Merit line or a number at a decision point, open the cited place yourself: checkers are rarely wrong (about 2% of findings in past runs), so a look at the findings that matter is enough. And say what the check covered in numbers, "compared 6 of 18 papers", never "a fresh reader checked the topic".

The checker verifies quoted words and locators. Only a reader can tell whether a paraphrase is faithful, and only a reader made to use a principle can tell whether it is usable.

## The report

Tell the owner, briefly:

- which principles are new, and which the source added to, sharpened, qualified or disputed, each with its kind of support
- anything you judged weak, and why: the owner would sooner hear "this is one teacher's assertion" now than find out later
- which notes were written and revised, by name
- which pictures you showed, or why none when the source had figures or kept frames
- what the source leaves open, and what to read next to close it
- which open questions this ingest narrowed, and which it closed, each closed one with the page that answers it
- what the fresh reader covered, in numbers, what it found, and what you changed because of it, with each finding you didn't apply and why
- anything you could not read or verify
