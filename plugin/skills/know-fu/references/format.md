# The library's file format

Contents: layout · frontmatter · the topic page · a principle · a note · citations and quotes · links and connections · moving and renaming · pictures · the source page · ideas · what the checker enforces.

The Markdown files are the library. There is no other copy. `kf_check` holds the format, so write freely and let it tell you what it needs.

## Layout

```
INDEX.md                                  generated
log.md                                    one line per change, written on commit
knowledge/<domain>/DOMAIN.md              what the domain covers and what holds across its topics
knowledge/<domain>/<topic>/TOPIC.md       the front page: the frame, then every principle in a line
knowledge/<domain>/<topic>/principles/<id>.md
knowledge/<domain>/<topic>/notes/<name>.md
sources/<id>/source.md
sources/<id>/text.txt, units.json         the extraction; never edit
sources/<id>/captions.txt                 a fetched video's own captions, when the page had them; never edit
sources/<id>/original/                    a document as added, or a fetched video; never edit
sources/<id>/pages/, frames/              page images; a video's screen map, filmstrips and opened frames (a cache)
sources/<id>/exhibits/                    frames, pages and pictures kept because a claim relies on them
ideas/<name>.md
inbox/<date>-<name>.md
```

The library's git history holds every Markdown file and the extracted text. `original/`, `pages/`, `frames/` and `exhibits/` are left out of git: they sit in the folder. An audio or video file on the owner's drive isn't copied: the source page's `original` field holds its full path, and `sha256` proves which file it was. `pages/` and `frames/` can be made again from the original; `exhibits/` can't once a video or a picture's own file has moved, so it is never cleared.

`units.json` lists the units a citation can name. Each unit's `line` counts from 0, as code does, and points at its first line after its `=====` heading in `text.txt`, so in the numbering an editor or grep shows, counting from 1, its text is lines `line+1` to `line+lines`. Read one-based, every unit seems to drop its last line. To read a unit, `kf_read` is simpler.

A domain is a broad area (audio, trading). A topic is a subject inside it (mixing, mastering). A principle is an idea that explains several specific things, and a note holds the detail behind principles. Names are lower-case words joined by hyphens. Every note, idea and source needs a name no other one has, because a bare `[[name]]` link finds it anywhere in the library. A principle's name only has to be its own within its topic.

## Frontmatter

A strict subset of YAML: each key holds one string or one list, on one line or as `- item` lines. Mappings, nesting and block scalars are refused. A string that contains a colon followed by a space, or a space followed by `#`, needs double quotes, because a strict YAML reader such as Obsidian otherwise refuses the whole block and shows the page with no properties. `kf_check` adds those quotes when they are missing. Quote a string yourself when it starts with a bracket or a quote mark, which here mean a list and a quoted string.

| File | Required | Optional |
|---|---|---|
| principle | `type: principle`, `title`, `summary`, `support`, `updated` | `keywords` |
| note | `type: note`, `title`, `summary`, `kind`, `principles`, `sources`, `basis`, `updated` | `keywords`, `status`, `retired_reason` |
| topic | `type: topic`, `title`, `summary`, `updated` | `keywords` |
| domain | `type: domain`, `title`, `summary` | `updated` |
| source | `type: source`, `title`, `key`, `kind`, `family`, `added`, `status` | `authors`, `year`, `url`, `note`, and the fields the engine writes |
| idea | `type: idea`, `title`, `summary`, `status`, `premises`, `updated` | `topics` |

- `summary` of a principle: the line the topic page shows for it. The principle with its limit, as in "X, because Y, until Z".
- `support` of a principle: the kind of support it rests on. One of `review of studies`, `controlled comparison`, `measured data`, `worked cases`, `reasoned argument`, `bare assertion`, `our inference`. The ingest guide says what each means.
- `kind` of a note: `mechanism` (how or why something works), `method` (what to do, in order, with decision points), `case` (a worked example or a near miss), `reference` (numbers, a table), `debate` (how two positions relate), `definition` (a term the sources use in their own way, when it needs more than a line of Vocabulary).
- `basis` of a note: `source` when it reports what sources say, `synthesis` when the connection across sources is yours, `owner` for the owner's own notes and results.
- `principles` of a note: the ids of the principles it rests on, which are their file names. For a principle in another topic, `domain/topic#id`. May be `[]`, and the checker will ask why.
- `sources`: citation keys, like `[WKH, ATK]`. Every key the text cites must be listed.
- `status: retired` with a `retired_reason` takes a note out of recall without deleting it. Use it when a source turns out wrong or out of date.
- Dates are `YYYY-MM-DD`.

## The topic page

```markdown
---
type: topic
title: Wood firing
summary: Firing stoneware in a wood kiln, from the climb to the cool.
updated: 2026-11-10
---
# Wood firing

## Frame

Two to four paragraphs on how the subject hangs together: what a practitioner is trying to do, the few forces that decide the outcome, and how the principles below relate.

## Principles

- [Heat work matures ware](principles/heat-work-matures-ware.md): Ware matures by temperature held over time, so the schedule matters as much as the peak, until the chamber is too uneven for one schedule. (reasoned argument; 1 separate source; qualified by 1; 2 notes)

## Tensions

- Evenness against character: a hold evens the chamber and flattens ash runs. See [[hold-or-stop-at-cone-9]].

## Decision map

- Choosing a firing schedule: start at [[hold-at-cone-9]], then read the debate if surface matters more than evenness.

## Vocabulary

- **Heat work:** temperature integrated over time; what a cone measures.

## Open questions

- Does a ten minute hold keep the ash runs? Bears on [[#heat-work-matures-ware]]. A source that reports hold times against surface results would settle it.

## Source keys

- ATK: Ilo Carrow, "Against the long hold" (video)
- KLT: Mara Venn, "Kiln letters" (text)
- WKH: Mara Venn, "The Wood Kiln Handbook" (book, 2019)
```

Everything under `## Principles` is written by `kf_check` from the principle files: each one's title, its `summary`, its `support`, how many separate sources state or imply it (sources that share a `family` count once), how many dispute or qualify it, and how many notes rest on it. Don't write there. The one thing that is yours is the order: put the lines in the order a reader should meet them, foundations first, and the checker keeps it. A new principle is added at the end. Notes that name no principle are listed under the principles, so nothing is hidden.

Frame is required. Add the other sections as the topic earns them. Vocabulary is for terms the sources use in their own way, not a glossary of the field. Open questions holds what the sources leave unanswered. It is the one place gaps are kept, because the owner reads it to choose what to ingest next: say for each which principle it bears on and what kind of source or test would settle it. When new evidence answers part of a question, the question is narrowed: asked again for what is still open, with one clause saying what is known and where it lives. When a page answers it outright, it is removed once the answer is in a principle or a note, and the commit names it. The ingest guide's "Open questions against new evidence" says how to tell the two apart. `node <plugin>/engine/cli.ts questions` lists every open question in the library in one place. `kf_check` also writes a `## Source keys` list at the foot of the page, so any citation on the topic's pages can be read without opening another file.

The page is meant to be read whole. Detail belongs in the principle files and the notes.

## A principle

One file per principle, in the topic's `principles/` folder. The file name is its id.

```markdown
---
type: principle
title: Heat work matures ware
summary: Ware matures by temperature held over time, so the schedule matters as much as the peak, until the chamber is too uneven for one schedule.
support: reasoned argument
updated: 2026-11-10
---
# Heat work matures ware

Ware matures by temperature held over time, so the schedule matters as much as the peak.

- **Why:** glaze and body reactions need time at temperature, and a cone measures both together [WKH p.31].
- **Breaks when:** Inferred: a chamber so uneven that no single schedule suits every shelf. The handbook states no limit.
- **Merit:** The reason follows from how a cone works, which any potter can watch. Venn measures nothing, and Carrow, who stops at cone 9, shows that maturity is not the only goal a firing can have.
- **Would change if:** a firing log showed glazes maturing at the same peak whatever the time spent near it.
- **In general terms:** an outcome that depends on a dose built up over time can't be read from the peak level alone.

## Evidence

### Mara Venn (WKH): states it

Gives the mechanism and the practice that follows: a slow climb to a lower peak can mature a glaze that a fast climb leaves raw, which is why potters read cones and not only a pyrometer [WKH p.31].

**Restated in:** [KLT s.2]

### Ilo Carrow (ATK): qualifies it

Accepts the mechanism and refuses the conclusion that every shelf must mature: the speaker stops when cone 9 is flat at the front and takes an uneven chamber as part of the work [ATK 1:10].

## Connections

- conflicts with [[wood-firing#ash-needs-a-moving-flame]]: the hold that evens heat work is what flattens ash runs
```

The opening paragraph is the statement. **Why**, **Breaks when** and **Merit** are required. **Would change if** (what evidence would overturn or settle it) and **In general terms** (the principle without the field's own words, so a question from another field can find it) are optional: write one when there is something specific to say, in a sentence or two, and leave it out otherwise. Merit is your weighing of the logic, in a sentence or three: does the reason follow, what is the strongest objection, where is the support thin. Start a line with "Inferred:" where it is your reading and not the source's.

`## Evidence` has an entry for each source that brings something to the principle, for it or against it, headed with the source and how it stands: `states it`, `implies it` (you read it out of what the source does), `qualifies it` or `disputes it`. Write the heading as `### WKH: states it` and `kf_check` puts the author's name in front, from the source's own page. Evidence against lives here beside the evidence for, written as fully, and the topic page counts both. Under the heading, say what that source brings that the principle didn't already have: a reason, a case, a number, a limit, a condition. Keep it to a few lines. The reason itself is written once, in Why, and detail belongs in a note. For what no single source holds, head an entry `### Synthesis` and say which sources it joins; for the owner's own results, `### Owner`.

Sources that share a `family` (one teacher's lessons, a book and its author's talk) and say the same thing about the principle share one entry. Head it with the source that says it most fully, and list the others in a `**Restated in:**` paragraph at the foot of the entry, as under Venn's entry above: one citation each, to the place that source says it most plainly. A listed source stands the way the entry does and counts with it, so the file says a point once however many lessons repeat it. When a listed source adds a detail to that same point, the detail goes in the entry's own words with its citation, and the source stays on the list. Only sources of the entry's family go there. A separate teacher or work that agrees is a second observation, which the topic page counts, so it gets an entry of its own: one line and its citation is enough. A source stands in one place per principle, as the head of an entry or on one entry's list, and any line of the file may still cite it. The ingest guide says how to tell a restatement from a source that brings something of its own, and what to ask of the entry it joins.

`## Connections` is optional. Don't write a `## Notes` section: `kf_check` adds one, listing by title the notes whose `principles` name this file, and rewrites it on every run. To put a note under a principle, add the principle's id to the note's `principles`.

## A note

```markdown
---
type: note
kind: method
title: Hold forty minutes once cone 9 bends
summary: A forty minute hold at cone 9 evens a chamber that can differ by two cones front to back.
principles: [heat-work-matures-ware]
sources: [WKH]
basis: source
keywords: [soak, even temperature]
updated: 2026-11-10
---
The point first, then why, then the specifics with their pages [WKH p.31], then where it breaks.

## Connections

- depends on [[wood-firing#heat-work-matures-ware]]: the hold adds heat work without adding temperature
- qualifies [[some-other-note]]: what it changes about that note
```

Sections inside a note are optional and yours to choose; a method often wants "When to use", "Steps" and "Failure modes". The file name is the note's name.

## Citations and quotes

A citation is a source key and a locator in square brackets: `[WKH p.112]`, `[WKH p.112-118]`, `[NOTES s.3]` for a section of a text file, `[ATK 12:34]` or `[ATK 12:34-15:00]` for what a recording said, and `[ATK 12:36 screen]` for what its screen showed at that moment. Pages are the file's physical pages, counted from 1, which is what `kf_read` shows; note a printed-page offset in the source's About section if it helps.

In running text, name the person and not the key: "Venn holds forty minutes", never "WKH holds forty minutes". The owner reads these pages, a key tells him nothing, and two keys can be one teacher. Keys belong inside citation brackets.

Put the citation right after what it supports. Cite every specific: a number, a rule, a claim someone might check. One bracket holds one citation; for two places write two brackets, `[WKH p.31] [ATK 1:10]`.

Text in double quotes immediately before a citation is a quotation, and the checker verifies that those words are in that part of the source, give or take a page. In a recording it also holds the citation to the sentence the words are said in, give or take one sentence, since a reader follows the time to find them: words said several sentences after the cited moment fail. Cite the sentence they start in, or a range like `[ATK 7:29-7:50]` when the citation stands for the whole passage. Mark a cut with `…`. To paraphrase, leave the quotation marks off. Words quoted before a screen citation are words printed on the screen, which no transcript holds: the checker verifies that a frame at that time was opened, and asks that a frame cited from a principle, a note or a topic page be kept. Quote sparingly: for a definition, a rule stated exactly, or wording that matters. Double quotes are for a source's exact words and nothing else, in every line including Merit: a paraphrase in quote marks reads as the source speaking. The checker warns about a quotation of five words or more with no citation after it.

## Links and connections

`[[name]]` links a note, idea or source. `[[domain/topic]]` links a topic. `[[domain/topic#principle-id]]` links a principle, `[[topic#principle-id]]` works when the topic's name is unique, and `[[#principle-id]]` links a principle in the same topic.

A link in running text is a mention. A link in a bullet under `## Connections` is a typed connection: the bullet starts with one of `depends on`, `supports`, `qualifies`, `conflicts with`, `example of`, `extends`, `see also`, then the link, then a colon and the reason. The reason is the point: say what the connection is. `qualifies` and `conflicts with` matter most, because recall always shows a note that disputes or qualifies what it loads. Connections work the same in a principle file and in a note, and `kf_connect` walks them in both directions.

## Moving and renaming

A principle's address includes its topic, so moving a file by hand breaks every link and `principles` entry that names it. From the home session, `node <plugin>/engine/cli.ts move <from> <to>` moves or renames a note (by its name), a principle (`domain/topic#id`) or a topic (`domain/topic`). Several pairs in one call are one change, and `move` alone lists the forms a destination takes. It rewrites every link, `principles` entry, premise and pin, proves that each still reaches what it reached, and commits itself with only the files it changed, so it waits while one of them holds uncommitted edits. `--dry-run` shows every line first, `--create` makes a destination topic, and `--fold` empties one topic into another.

It carries addresses and never meaning. Its output ends with what it leaves to you: a new topic's summary and Frame, and the lines of each topic page and domain page that were written about what moved, which may now belong on another page. After `--fold` the emptied topic's page stays: fold what it says into the other page by hand, then delete its folder.

## Pictures

A note or a principle can show a picture where it explains something words can't: the shape a chart pattern makes, a diagram, a figure whose point is visual. The picture never replaces the words. Recall carries text only, so the sentence beside the picture still states the point with its citation, and the brackets say what the picture shows.

A picture is a kept exhibit. Keep the frame or the page with `kf_source` action "keep" (with `box` for a crop). A picture that came with the source as its own image file, such as a chart in a folder beside a Markdown file, is kept the same way with `file`, the image's full path, and `loc`, the one place in the source that discusses it (`s.3`), so it can be traced to that place the way a frame or a page can. Then paste the line that action gives where the picture makes its point, and write what it shows in the brackets:

```
![One wick through the range low, the close back inside](../../../../sources/<id>/exhibits/t0007560.jpg)
```

The path is relative to the page, so the picture shows when the library is opened in Obsidian, in an editor's preview or on GitHub. Obsidian shows only files inside the folder opened as its vault, so open the library's own folder, not `knowledge/`. `kf_read` returns a note or principle with its pictures. The checker refuses a picture from `frames/` or `pages/`, which are caches that can be cleared, a path to nothing or outside the library, and Obsidian's own `![[…]]` embed, which works nowhere else and finds a file by its name alone, when frame names repeat from one video to the next.

## The source page

`kf_source` writes it with placeholders. You fill in:

- **About:** who made it, what it sets out to do, and how far to trust it (experience, measurement, argument).
- **Map:** one `### Title [p.A-B]` heading per stretch, in order, each with a line saying what the stretch covers. Ranges use the source's own locators (`[s.1-4]`, `[0:00-12:30]`; a recording's first range may start at 0:00 even when its first words come later), and together they cover every unit that has text. A stretch with nothing worth keeping still gets a heading and a line saying so. Inside this file, cite with a bare locator, `[p.68]`, with no key: it is resolved against this source and checked like any citation.
- **What it changed:** which principles this source added, strengthened, sharpened, qualified or disputed, which notes are new or revised, and what it leaves open.

A video with a screen adds two things, both described in the video guide. Each map entry ends with a `- **Frames:**` line naming the frames that were opened, like `12:36, 13:02`, or `none` and why. And an optional `## Exhibits` section holds one `### 12:36 What the frame shows` heading for each frame kept with `kf_source` action "keep", with its record underneath: what it shows, its marks as data with how each number was read, what was said, and what it supports. A document's page kept the same way is recorded under `### p.112 What the figure shows`. A picture kept from its own file is recorded under the kept file's name, which starts with its place, as in `### s0003-reduction-colours.png What it shows`; the keep reply gives the heading. Its record has the four lines a frame's has: `- **Shows:**` what the picture is, `- **Marks:**` its labels and values as data with how each was read, `- **Said:**` what the source says about it, with the place, and `- **Supports:**` links to what rests on it. A record of a cropped frame or page may carry `- **Crop:** x,y,w,h`, the box `source keep --records` cuts again. Words printed on a picture that the source's text doesn't carry live in that record. A note or principle gives them without quotation marks and says they were read off the picture, because a quotation cited to a place is checked against that place's text.

Set `status: compiled` when all three are written. `family` groups sources that share an origin, such as a book and its author's talk on the same material, or two lessons by one teacher, so they count once when the topic page says how many separate sources hold a principle. It defaults to the first author's name, which is right for one teacher's lessons. Set it by hand when two authors share an origin (a student teaching a mentor's method) or one author's works really are independent studies. Use `owner` for the owner's own notes.

## Ideas

A candidate invention, kept apart from knowledge.

```markdown
---
type: idea
title: A ten minute hold
summary: A short hold might even the chamber and keep the ash runs.
status: candidate
premises: [hold-at-cone-9, ceramics/wood-firing#heat-work-matures-ware]
updated: 2026-11-10
---
What the idea is, why it might work given its premises, what would show it is wrong, and how to test it.

## Results

- 2026-11-03, owner's kiln, pass rule set beforehand ("ash runs visible on 3 of 4 test tiles"): passed, 4 of 4. One firing.
```

`status` is `candidate`, `testing`, `passed`, `failed` or `parked`, and it moves only when a result from the owner's own tools is recorded under Results, against a pass rule written down before the run, with how many variants were tried. A failed idea stays, with why. Nothing in `knowledge/` or `sources/` may link to an idea. When an idea has been borne out, what was learned becomes a note with its own evidence and `basis: owner`.

## What the checker enforces

Errors block a commit: malformed or unknown frontmatter, a link or citation that points at nothing, quoted words that aren't in the source or, in a recording, aren't said within a sentence of the moment cited, a cited key missing from a note's `sources`, a principle with no statement, Why, Breaks when or Merit, a principle whose `support` isn't one of the kinds, a principle with no evidence entry, an evidence entry that doesn't say how its source stands or cites nothing from it, a source that has an entry and is also under "Restated in", a "Restated in" citation to a source of another family, a note naming a principle that doesn't exist, knowledge linking to an idea, a compiled source with placeholders or with pages no map entry covers, an exhibit record with no kept frame, page or picture, or with no time, page or picture file in its heading, a picture that isn't a kept exhibit or points at nothing, a screen citation at a moment no frame was opened, a page whose summary is still the placeholder, two things with one name, a principle id over 80 characters (a link reads only the first 80, so a longer id never resolves), and a topic still laid out the way Know Fu was before 0.12.

A check of named files (`kf_check` with `only` and no `commit`, or `cli.ts check --files`) changes nothing and can run from any session while another writes. It applies the same rules to just those files. A reader's notes or any file with no frontmatter gets its citations and quotations checked. A draft outside the library laid out as `<domain>/<topic>/TOPIC.md`, `<domain>/<topic>/principles/<id>.md` or `<domain>/<topic>/notes/<name>.md` is checked as the page it will become, with the drafts beside it. There a link to a page not written yet is a note rather than an error, so a writer can link ahead to a page the plan names. It becomes an error at the commit if the page still isn't there.

Warnings are judgment calls, each worded as the question to answer: a stretch of video where the screen changed three or more times and the map entry has no Frames line, a Frames line naming a frame nobody opened, a kept frame, page or picture with no record, a picture file put in `exhibits/` by hand, an open question written in this change that names no principle or note, a picture with no description in its brackets, a screen citation whose frame isn't kept, a principle that cites a source that has no evidence entry and is under no "Restated in", a quotation of five words or more with no citation after it, a note under 80 or over 2,000 words (4,000 for a method or a case), a summary over 60 words, a note under no principle, two notes with nearly the same title, a topic page too long to read whole, and a topic near 40 principles.

A library made before 0.12 is moved with `node <plugin>/engine/cli.ts migrate` (`--dry-run` shows what it would do). It moves each principle into its own file and renames `accounts/` to `notes/`. It can't judge, so it leaves each principle's `support`, Merit line and evidence entries as TODO for a reader to write.
