# Change log

Changes after this baseline belong here with their reason, affected behavior/docs, validation and migration implications. Git records exact file history; this file explains why it changed.

Entries before 0.6.0 describe the earlier engine, and the files and tools they name (`src/`, `contracts/`, `docs/VALIDATION.md`, the `kb_*` tools) are in git at the tag `v0.5.0`.

## Unreleased

### 2026-12-05 - 0.13.0: pictures in notes and principles

Why: the owner wants a note or principle to show a frame or figure where the picture explains something words can't, linked from the folder it's kept in, and visible when the library is opened in Obsidian. The decision is in the north star under 5 December.

- **Showing a picture.** A note or principle shows a kept exhibit with a Markdown image link relative to the page, `![what it shows](../../../../sources/<id>/exhibits/<file>)`. Obsidian renders it when the library's own folder is the vault, and so do editor previews and GitHub. `kf_source` action "keep" now ends its reply with that line, ready to paste.
- **PDF pages can be kept.** "keep" takes `loc` "p.112", with an optional `box` crop. The page is rendered at 150 dpi into `exhibits/p0112.png`, and a crop is cut by Poppler at the same resolution beside it (`p0112-c<box>.png`). Its record on the source page is headed `### p.112 What the figure shows`. Before this, "keep" refused a PDF because its page images could always be made again; a note can't link to a cache, though.
- **The checker** errors on a picture from `frames/` or `pages/` (caches), a picture whose file is missing, a path outside the library, and Obsidian's own `![[…]]` embed, which works only in Obsidian and finds files by name when frame names repeat across videos. It warns when the brackets don't say what the picture shows. Exhibit records are now checked for every source, not only a video with a screen map, and a kept page with no record is asked about like a kept frame.
- **The reading agent sees them.** `kf_read` on a note or principle returns its pictures with its text. `kf_recall` carries text only, so a loaded note with pictures ends with a line saying how many and how to see them.
- **Obsidian's settings stay out of git.** `.obsidian/` is added to the library's `.gitignore` on the next commit, and new libraries start with it. The owner's library already had one under `knowledge/`.
- What it no longer does: nothing removed.
- Tests: 36 pass. The PDF test now keeps a page and a crop, checks the crop's size, records it, shows it in a note, reads the note back with the picture attached, and checks each refusal. On the owner's library, the line "keep" gives resolves from a real note's folder to the kept file for all 220 exhibits sampled, and the check has no errors.
- Documentation impact: `references/format.md` (new "Pictures" section, exhibit records for pages, the checker's lists), `references/video.md`, `references/ingest.md`, `plugin/docs/setup.md` (new "Reading the library in Obsidian"), `plugin/docs/architecture.md`, the `kf_read` and `kf_source` tool descriptions.

### 2026-12-05 - 0.12.6: room for procedures and cases

Why: after 0.12.5, eight notes in the owner's library were still over 2,000 words, and all eight were a `method` or a `case`. Another session had already read them and kept them whole, because a procedure with its decision points, or one worked case, is a single idea that runs long. A warning on every check would keep inviting an ingesting agent to cut them.

- **A `method` or a `case` note is asked about past 4,000 words**, other kinds past 2,000. The longest in the owner's library is 3,508.
- **`kf_recall` defaults to 10,000 tokens**, up from 8,000. Notes in the owner's library run about 1.44 tokens a word. The first note always loads whole, and the budget decides what comes beside it: at 8,000 a 3,500-word method (about 4,900 tokens) loaded alone, and at 10,000 a typical note (about 1,050) loads beside it.
- **The size warning says what may be cut.** Text that isn't explanation (a point made twice, background any capable model knows, the source's story retold) may go at any length. The reasoning, steps, numbers, exceptions and cases are never shortened to get under the number. The ingest guide says the same, and notes that repeats are common after a second source is merged into a note.
- What it no longer does: nothing removed. A recall at the default returns up to a quarter more text.
- Tests: 36 pass. The note-size test now covers both limits and checks that the default budget loads a 3,400-word method with a 700-word case beside it, where 8,000 loaded the method alone. On the owner's library the eight size warnings are gone.
- Documentation impact: `references/ingest.md`, `references/format.md`, `references/use.md`, the `kf_recall` tool description, `docs/NORTH_STAR.md`.

### 2026-12-05 - 0.12.5: notes may run to 2,000 words, with no pressure to compress

Why: the owner wants notes to hold the full detail behind the principles, and doesn't want explanations squeezed to fit a word count. His library already had 19 notes over the old 1,500-word mark, the longest 3,508. The decision is in the north star under 5 December.

- **The checker asks about a note over 2,000 words**, up from 1,500. Its warning now asks only whether the note holds more than one idea, and says to split it with each part keeping its full explanation and never to shorten the explanation to get under the number. It used to also suggest cutting background, which invited trimming.
- **`kf_recall` defaults to 8,000 tokens**, up from 6,000, in proportion to the limit. At 6,000 a 1,900-word note and a 1,500-word note on the same question couldn't both load; at 8,000 they do. A caller's own `budget` is unchanged. The first note still loads whole whatever its size.
- **The ingest guide** says what to do when the checker asks: split along the line where a reader would look each part up on its own, and never cut the reasoning, steps or cases.
- What it no longer does: nothing removed. A recall at the default now returns up to about a third more text.
- Tests: 36 pass. A new test checks that a 1,900-word note passes, the same note past 2,000 words gets the split warning, and that the default budget loads both long notes where 6,000 loaded one.
- Documentation impact: `references/ingest.md`, `references/format.md`, `references/use.md`, the `kf_recall` tool description, `docs/NORTH_STAR.md`.

### 2026-12-05 - 0.12.4: recordings stay on the owner's drive

Why: the owner keeps his course videos in his own folders, and the library's `sources` folder had grown to 13 GB holding a second copy of each. Every recording under 300 MB was copied into `sources/<id>/original/`; only larger ones were left in place.

- **Recordings are pointed at, not copied.** `kf_source` action "add" copies a document (PDF, text, EPUB and the rest) as before, since it is small and the folder it came from is often cleared after ingest. An audio or video file is left where it is: the source page's `original` field holds its full path and `sha256` proves which file it was. Transcripts, filmstrips, frames and exhibits are still made and kept in the source's folder. A video fetched from a link has no other home, so it is still kept in the library.
- **`kf_source` action "relink"** (command line: `source relink <folder> --dry-run`). Given a folder, it finds each source's recording there by its hash, hashing only files whose size matches, and writes the new path to the source page. It does two jobs: it mends a source whose recording moved or was renamed, and it frees a recording copied in before 0.12.4, deleting the library copy once the outside file is proven to hold the same bytes. Documents and fetched videos are left alone. The change is committed to the library's git history.
- **The checker warns when an original is missing** (code `original`), since moving a video folder now breaks the link without anything in the library changing. The `kf_read` error for a missing original names the relink action.
- What it no longer does: it no longer keeps a second copy of a local recording, so a recording that is deleted from the drive can't be viewed again. Its transcript, filmstrips and kept exhibits are unaffected.
- Tests: 35 pass. A new test stands up a copied recording the way 0.12.3 left it, relinks it (dry run first), checks the copy is gone and the document copy stays, then moves the folder and checks the warning and a second relink. The audio test now checks the recording isn't copied, and the video test serves frames from a video outside the library.
- Documentation impact: `plugin/docs/setup.md`, `references/format.md`, `references/video.md`, `references/ingest.md`, the library README written by `init`, the `kf_source` tool description.

### 2026-12-03 - 0.12.3: a fresh install that works for Codex, and folder names you'll recognize

Why: the owner's library folder was called `library`, and the coding agent's sidebar lists each project under its folder name with no way to rename it, so his library showed up as just "library". Tidying his folders led to a fresh install from GitHub into a throwaway home folder, the first since 0.6, which found that the Codex install had never worked on a new machine.

- **Codex install fixed.** `scripts/install-codex.mjs` copied the plugin but never listed it in Codex's personal marketplace, so `codex plugin add know-fu@personal` failed with "plugin `know-fu` was not found in marketplace `personal`". The owner's machine had the entry by hand. The installer now adds it to `~/.agents/plugins/marketplace.json`, keeping other entries, and runs `codex plugin add` itself, looking in `~/.codex/.sandbox-bin` when `codex` isn't on PATH, as with the desktop app. `--no-register` skips that last step.
- **Claude Code runs from the clone.** Setup said the plugin runs wherever Claude Code keeps its own copy. A plugin added from a local clone is run straight from that clone, so setup now says to keep it in place, and how to move it (`claude plugin marketplace add <new folder>` points the existing install at it).
- **Folder names.** Setup asks about the library folder's name and suggests a recognizable one, and suggests putting the library next to the clone. The README's clone command names the clone `Know Fu plugin` and shows that layout. "Moving or backing up a library" covers renaming: close sessions open in the folder first, and expect sessions started in the old folder not to resume.
- Validation: from GitHub `staging` into a throwaway home, Claude Code and Codex config folders: `init`, `claude plugin marketplace add` and `install`, the Codex installer twice (first install and reinstall), `codex plugin list`, and each host's MCP server answering `kf_status` from the library folder as the home session. Tests: 34 pass, the new one running the Codex installer twice against a temporary home folder with another plugin already listed.
- Documentation impact: `README.md`, `plugin/docs/setup.md`, `LESSONS.md`. No engine change.

### 2026-11-24 - 0.12.2: names beside source keys, and the rest of what the owner asked for after reading the first library

Why: the owner read the library the 0.12 test produced and asked for four things before he starts his own. The decisions are in the north star under 24 November.

- **Names, not codes.** An evidence heading now reads `### Mara Venn (WKH): states it`. Write `### WKH: states it` and `kf_check` puts the name in front, taken from the first author on the source's page, or its title when no author is recorded. Correct the author there and every heading follows. `kf_brief` and `kf_recall` name sources the same way. Each topic page ends with a generated `## Source keys` list, so a citation like `[WKH p.31]` can be read without opening another file. The guides tell the reader to name people in prose and keep keys inside citation brackets.
- **Two optional lines on a principle**, both from 0.5: `- **Would change if:**` (what evidence would overturn or settle it) and `- **In general terms:**` (the principle without the field's own words). Each is written only when there is something specific to say. The second is searched and embedded, so a question from another field can find the principle.
- **Evidence against is counted.** It already had a place: an entry under `## Evidence` headed `disputes it` or `qualifies it`. The topic page and `kf_recall` now show it beside the support, as in "worked cases; 2 separate sources; disputed by 1". The ingest guide says to write the opposing case as fully as the supporting one.
- **Gaps are kept in one place.** The topic page's Open questions is where they live, and the guides now ask each one to name the principle it bears on and the kind of source or test that would settle it, since the owner reads that list to choose what to ingest next.
- The guide's line about sources that agree no longer says "the same school". Two unconnected teachers are separate sources; the Merit line is where a reader says how they came to agree, when it matters.

- Tests: 33 pass, with new assertions for the written names, the key list and the count of sources that qualify a principle.
- Compatibility: a principle file written under 0.12.0 or 0.12.1 gets its evidence headings rewritten with names on the next `kf_check`. A topic page section already called "Source keys" would be replaced by the generated one.
- Not shown: no reader has ingested under these guides yet.
- Documentation: the format, ingest and use guides, architecture and the north star. The README's "Where it's at" still described 0.6 and said transcription had never run against a live provider; it now describes 0.12 and what has been shown for it, and the README names the video path and the optional tools. The README was then trimmed by about a quarter at the owner's request: it is the page a person reads to decide whether to look further, so its opening says what Know Fu is and why it's worth it, and leaves the parts list to the sections below.

### 2026-11-24 - 0.12.1: what the first real run of the new layout found

Why: 0.12.0 had not been used. Two readers, each with only the skill, ingested the same two videos as the 0.11 test into a fresh library, the second reader adding to what the first left. A third, told nothing about which design was expected to win, tried both libraries on three cases and checked about twenty claims in each against the videos and exchange data.

What the run showed (the owner's research, outside this repository): the second source went into all three existing principles and produced two new ones, with one principle's limit moving from the reader's inference to a limit the second source states. The grader would hand the 0.12 library to an agent to build from: "a clear win, not a landslide". It scored it higher on correctness (no wrong claim in 21 checked, against one misreading repeated in four files), on saying how far to trust each idea (5 against 3), and on completeness. It found the Merit judgments it checked fair. Against the new layout: it took about 50% more reading to answer one routine case, and principle files will grow with every source.

Changes from the three reports:

- **Lighter principle files.** The generated `## Notes` list shows each note's title, not its summary. One note sits under several principles, and its summary was being copied into each. The guides now say an evidence entry holds what that source adds in a few lines, one line when it only agrees, and that the reason is written once, in Why.
- **"Separate sources", not "independent".** The count on the topic page and in `kf_recall` can't know whether two sources are independent. The grader pointed out that two teachers of one school agreeing is weaker than the word suggested. The ingest guide now asks the reader to say so in the Merit line.
- **A source's `family` defaults to its first author**, so one teacher's lessons count once without anyone remembering to set it. It was the source's own id.
- **A quotation with no citation is flagged.** A reader put its own paraphrase in quote marks inside a Merit line and nothing caught it. The checker now warns about quoted words, five or more, with no citation before the sentence ends.
- **A quotation may run across two transcript sentences.** The time each line starts with was counted as part of the text and failed the check.
- **One warning per kept moment.** A frame kept with two crops produced the same "no record" warning three times.
- **Dates are local.** New pages were dated by UTC, a day behind for part of the owner's day.
- **Key terms.** A vocabulary label written "A / B" is sent to the transcriber as two terms.
- **`source keep` with a crop** says that the whole frame was kept too.
- **Guides.** Command-line forms of the video calls; exhibits have no budget, so a claim that rests on the picture cites the screen; a replayed chart's last bar is still forming; say which values were checked against outside data instead of "every price"; one bracket holds one citation; a `debate` note is for positions that need laying side by side, not for every qualification; keep a principle's file name when its statement is rewritten; a summary carries one reason and one limit.

- Tests: 33 pass, with new cases for the unsupported quotation, a quotation across two sentences, and the default family.
- Compatibility: the family default applies to sources added from now on. Sources already registered keep the family they have.
- Not shown: the "Checking with a fresh reader" stage as written. A reader that is itself a subagent can't start one, so both readers skipped it, and the grader's cases stood in for it. One run per design, so small differences in the scores are noise.
- Documentation: the four guides, architecture and README.

### 2026-11-24 - 0.12.0: a file per principle, and ideas weighed on the way in

Why: after two videos went into one test library the owner read it and asked for a different shape. The topic page was growing toward the problem it was built to solve, eight of nine detail files reported a source instead of holding an idea, and nothing said how good any idea's reasoning was. The decisions are in the north star under 24 November.

**The layout changes. A library from 0.11 or earlier must be migrated** (see Compatibility).

- **One file per principle**, in `knowledge/<domain>/<topic>/principles/<id>.md`: statement, Why, Breaks when, a new **Merit** line, and a `## Evidence` section with one entry per source headed with how the source stands (`states it`, `implies it`, `qualifies it`, `disputes it`). This replaces the Held by line and gives a second source a place to add to a principle.
- **The topic page lists its principles.** Everything under `## Principles` is generated: each principle's `summary`, its kind of support, how many independent sources state or imply it (counted by the sources' `family`, so two lessons by one teacher count once), and how many notes rest on it. The order of the lines is the author's and is kept. Notes under no principle are listed there too.
- **Accounts are now notes**, in `notes/`, with `type: note`, and a sixth kind, `definition`. Each principle file gets a generated `## Notes` section listing the notes that name it, which replaces the Governs line. A principle no longer needs a note under it to exist.
- **The kind of support.** Each principle's frontmatter names it: `review of studies`, `controlled comparison`, `measured data`, `worked cases`, `reasoned argument`, `bare assertion` or `our inference`. 0.5 had this list and the 0.6 rebuild dropped it. There is no strength scale, because 0.5's came out "moderate" 91% of the time.
- **The ingest guide is rewritten** around four things: extract principles and attach to the ones the library holds, with adding to what exists as the default; weigh each idea's logic as it goes in (does the reason follow, what is the strongest objection, where is it thin); two tests for retelling, limited to principles, mechanisms and methods, since a case or a debate is meant to report; and decision points in method notes, with the choices a source skips named as gaps. Two stages come back from 0.5: looking for connections after writing, and a fresh reader that applies the new principles to cases, one of them just outside a principle's limit, before it compares the compiled layer with the source.
- **`kf_recall` shows how far to trust what it returns**: each principle in play comes with its kind of support, its count of independent sources and its Merit line. `kf_read` with `domain/topic#id` returns the principle's file, and `kf_connect` walks connections written in principle files.
- **`kf_note` is now `kf_inbox`**, and inbox files are `type: inbox`, because "note" now means something else. The command-line form is `inbox`.
- **A `migrate` command** (`node plugin/engine/cli.ts migrate`, with `--dry-run`): moves each principle off the topic page into its own file, renames `accounts/` to `notes/`, removes `_index.md`, and retypes inbox files. It judges nothing: each migrated principle's `support`, Merit line and evidence text are left as TODO, and the checker lists them until a reader writes them.

Removed, each agreed by the owner beforehand:

- **The retelling warning and its ratio.** `kf_check` no longer compares words written with words read, warns above 35%, or prints the percentage. The figure was the agent's and the owner never set it; in the first video test it made one reader trim a good account. Retelling is now handled where it starts, in the ingest guide.
- **Digest paragraphs on a source page.** A map entry is a heading and one line saying what the stretch covers, plus the Frames line for a video. The warning for a digest under 25 words is gone. Readers of a long source still write reading notes, as working files deleted before the commit.
- **`_index.md`** and `kf_read` with `domain/topic/_index`. The topic page and the principle files now carry what it listed.

Also changed without removing anything: the checker no longer refuses a principle that governs no note or warns when it governs one, since a principle's own file now carries its evidence; and the warning for too many principles moved from 15 to 40, worded as a prompt to split the topic.

- Tests: 33 pass. New: the generated list keeps the author's order and survives a second run unchanged; a principle stands with no note; a slogan is refused on six counts; a library in the old layout is left untouched by the checker and moved by `migrate`.
- Tried on a copy of the two-video test library (5 principles, 9 notes): migration moved everything, and the checker then listed the five `support` fields and five TODO lines and nothing else.
- Compatibility: breaking. Until `migrate` runs, `kf_check` reports each old-layout topic as an error naming the command, and writes nothing into it. After it runs, every principle needs its `support`, Merit line and evidence entries written by a reader before the library passes. Anything that called `kf_note` must call `kf_inbox`.
- Not shown yet: that the new instructions produce a better library. The same two videos have not been re-ingested under them.
- Documentation: README, architecture, the four guides, the north star (a decision entry, the commitments and two new failure modes), AGENTS.md and LESSONS.md.

### 2026-11-23 - 0.11.0: what two readers of a real video found

Why: the video path had never been used end to end. Two readers, each given only the skill and a throwaway library, ingested the same twenty-minute lesson, and a third graded both against the video without knowing how they differed. Both finished with no checker errors and both caught content the transcript doesn't hold. Each listed twenty points of friction, most of them shared, and the grader found what both missed. The changes below are those findings.

- **A screen citation.** `[KEY 12:36 screen]` cites what the picture showed, where `[KEY 12:36]` cites what was said. Words quoted before a screen citation are words printed on the screen, which no transcript holds: both readers got quote errors for a printed table and a chart's notes, and paraphrased to get past the checker. The checker now verifies that a frame at that time was opened (an error if not), and warns when an account or topic page cites a frame that isn't kept.
- **The retelling measure counts what the screen showed.** Words in a source's exhibit records count as source read. Both readers said the 35% warning doesn't fit a video whose accounts carry a printed table and a chart's notes; one trimmed a good account to pass it and the other left it at 74%. The grader found about half of the longer library's extra length was repetition: the same table and notes copied into the map, the exhibit record and an account. The 35% line is unchanged, and the video guide now says to write each thing once and where.
- **Keeping a crop keeps the frame it was cut from.** Before, `keep` with `box` kept only the crop, and asking for the frame at that time returned the cache copy.
- **The cost of transcription is reported** when a recording is added: the provider's figure when it gives one, or the estimate, against what was approved.
- **The Frames line** no longer reads times inside a bracketed note or after "none".
- **A placeholder summary is an error.** `new` writes "TODO" as a page's summary, and registering a source committed it unnoticed.
- **Filmstrip listing** returns the sheets themselves when there are six or fewer, and the crop's box is shown and named as given, to a tenth of a percent.
- **Guides.** SKILL.md names the video guide. The video guide gains: the digests are the map and come before the plan; what to write when a cropped chart hides its axes; that a cursor pointing at nothing drawn can't be resolved from a frame; choosing a crop from the frame at reading size; listing frames by the time the tool gave; opening menus and legends that appear briefly (both readers skipped one that named the author's whole vocabulary); checking a dated example against outside data; and one record per moment. The ingest guide gains: map headings follow the lesson's parts and may cut across units; how many principles a short first source holds; how to hold a principle stated only on screen; and to send the transcriber only terms likely to be spoken. The format guide covers the screen citation.
- Measured in the test (the owner's research, outside this repository): the two readers took 11 and 19 minutes and 260,000 and 352,000 tokens. The grader checked fifteen claims in each library against the video and found 12 and 13 fully supported, with one minor wrong claim in the first and none in the second. Of seventeen things the video shows only on its screen, the two libraries held 12 and 15.
- Tests: 32 pass, with new cases for the screen citation, the Frames line, a kept crop, and the placeholder summary.
- Compatibility: `[KEY 12:36 screen]` is new syntax; existing citations are unchanged. The retelling ratio of a video source with exhibit records comes out lower than before.
- Not shown: the reader effort levels were compared on one run each.

### 2026-11-23 - 0.10.0: a video by its link, and scanned pages read by OCR

Why: both were on the owner's list of dependencies to add now. A video on the web had to be downloaded by hand before it could be added, and a scanned PDF came in as blank pages with a note to run OCR elsewhere, which 0.5 had done itself.

- **Video links** (`plugin/engine/links.ts`). With yt-dlp installed, `kf_source` action "add" takes a link as `file`. The cost of transcribing it is checked against `max_cost` from the length the page reports, before anything is fetched. The video comes down at the best size it has, up to 4K, and is kept in the source's `original` folder whatever its size, since it has no other home. Title, uploader, year and link fill in the source's fields unless given. A download that was made and then stopped is reused on the next call.
- **`kf_source` action "info"** shows a link's title, length, top resolution, captions, transcription cost and description before adding it, so the terms the description names can go to the transcriber.
- **The page's captions as a second transcript.** When the page has English captions, the uploader's own or automatic, they are saved as `sources/<id>/captions.txt`. Automatic captions scroll and repeat each line in the next cue; each line is kept once, at the time it first appears (`captionCues`). The owner chose this over running a second transcription model.
- **OCR for scanned PDF pages.** A page with no text layer is rendered at 300 dpi and read by Tesseract when it is installed with the data for the configured languages (`ocr.languages`, default `eng`). The page is flagged `ocr` and listed among the pages worth viewing, and the report says how many were read. Without Tesseract the page stays blank and the note says what to install.
- **A busy transcription provider is asked again**, up to five times, waiting as long as it says. Found when a link was added while two other recordings were being transcribed: the provider answered 429 and the add failed.
- `kf_status` lists yt-dlp and Tesseract with the other tools. The config takes `tools.ytdlp`, `tools.tesseract` and `ocr.languages`.
- Shown live: one lesson of 19:37 added by its link (103 MB at 1080p, fetched, transcribed, mapped and committed in two and a half minutes, with automatic captions saved). The OCR test renders a page of text to a picture, wraps it in a PDF with no text layer, and reads the sentence back with Tesseract 5.5.
- Docs: the setup guide (the two tools, how to install them on Windows, links, retries), the architecture and lineage pages, the ingest guide (`info` before adding a link, `captions.txt`, the `ocr` flag), the format guide's layout, and the north star (no second transcription model).
- Tests: 32 pass. Two are new, and the caption test gained a scrolling case. The OCR test skips where Tesseract isn't installed.
- Compatibility: no library format change beyond the optional `captions.txt`. Sources already in a library are untouched; a scanned PDF added before 0.10.0 stays blank until it is added again.
- Limits: Tesseract reads clean scans well and tables poorly; a layout-aware converter is still to be tested. yt-dlp was tried on one YouTube link.

### 2026-11-23 - 0.9.0: a video's screen is mapped, served by sentence, and checked

Why: a teaching video's content is largely on its screen, and 0.6 gave a reader one small frame a minute. The owner asked for frames to follow the transcript, and approved a division of work after a pilot: the reader chooses where to look, and code maps the screen and serves clean frames. This also brings back, in a new form, what 0.5 had and 0.6 dropped: frames that follow scene changes, a crop from the original frame, and sheets of thumbnails.

- **A screen map when a video is added** (`plugin/engine/frames.ts`, `mapScreen`). One decode at two frames a second. Regions that move in most samples are masked; the engine looks every ten seconds or at a cut, waits up to six seconds for the picture to settle, drops a frame that never settles and drops a frame that matches one already kept. The kept moments are written to `frames/track.json` and to filmstrip sheets of twenty thumbnails (`frames/strip-01.jpg` and on), each thumbnail with its time burned in where this ffmpeg can draw text.
- **Removed, with the owner's agreement:** the frame sampled once a minute at 960 px (`sampleFrames`), and `frameAt`. The filmstrip and the views below replace them.
- **`kf_read` views for a video.** `view: "filmstrip"` lists the sheets or returns one. `view: "image"` returns the frame at a second, at reading size: a source wider than 2,576 px is brought down to it, 1080p is left alone, and anything under 1080p is enlarged to 2,576 px. `box: "x,y,w,h"` in percent returns that region cut from the original frame and enlarged to 1,200 px when small. `view: "screen"` returns the settled picture for the sentence at a time, and the picture before it when the screen changed as it was said. A result can now carry more than one image.
- **Exhibits.** `kf_source` action "keep" copies a frame to `sources/<id>/exhibits/`, which is never cleared, and `view: "image"` serves the kept copy from then on. Its record goes under `## Exhibits` on the source page. New libraries leave `exhibits/` out of git; an existing library gets the line added on the first keep.
- **Checker.** For a video with a screen map: a warning when the screen changed three or more times in a stretch whose digest has no `- **Frames:**` line, a warning when that line names a frame nobody opened, an error for an exhibit record with no kept frame or no time in its heading, and a warning for a kept frame with no record.
- **Guides.** A new video guide (`references/video.md`, `guide:video`): the order of reading, the three reasons to open a frame, reading a frame as data with how each number was read, the Frames line, exhibits. The ingest guide points to it, and the format guide covers the folder, the Frames line and the Exhibits section.
- **Command line:** `read --view screen|filmstrip`, `read --box`, `source keep <key> <time>`, and `source add --topic --terms` (missing from 0.8.0's command line).
- Measured (the owner's research, outside this repository): three lessons from three teachers, 109 chart states listed before any picker ran. This method covered 101 (93%) with 254 frames, none mid-movement. One frame a minute covered 42 (39%). A scene filter with a twenty-second timer covered 89 (82%) with 221 frames, 53 of them taken mid-movement and 44 showing no chart (the two counts can overlap). The engine's code picks the same 254 moments as the script that was scored. Mapping took 20 to 91 seconds per twenty minutes of video.
- Known limits: about a third of the kept frames are near-repeats; a pop-up over the picture counts as a change; the ten-second interval was chosen on those three lessons.
- Tests: 30 pass. One is new: a synthesized video with three still pictures and a jittering corner box gives three candidates and one sheet, the screen for a sentence, an enlarged frame, a crop, the checker's Frames and exhibit rules, and a kept frame served after the cache is cleared.
- Compatibility: sources already in a library are untouched. A video added before 0.9.0 has no screen map; its frames can still be asked for by time.
- Not built yet: a second transcription model beside the first, yt-dlp for video links, OCR for scanned PDFs. Not shown yet: a whole video read by a fresh reader with this guide.

### 2026-11-23 - 0.8.0: recordings transcribed in padded chunks, by sentence, with the topic's vocabulary

Why: the owner chose one hosted transcription model to replace the two OpenAI models his earlier video work used, after a test on one of his lessons, and asked that the library's own vocabulary be sent with each recording. The 0.6 engine could not use that model well: it read only `segments`, and the model returns one to three segments for five minutes of speech. It also sent chunks with no overlap, and a word at a chunk's edge came back wrong in the test.

- **Padded chunks** (`chunkPlan` in `plugin/engine/extract.ts`). Five-minute cores with eight seconds either side; only words that start inside a chunk's core are kept. 0.5 had the padding and 0.6 dropped it.
- **Sentences from word timestamps** (`cuesFromWords`). The engine asks for word and segment timestamps. Where segments are sparse it cuts sentences from the words itself, at sentence punctuation, at a pause of 1.5 seconds, and at 20 seconds. A transcribed recording now has one sentence per line with the time its first word was spoken, where 0.6 gave one timestamp per 30 seconds. A model with good segments keeps them; a model with no timestamps still transcribes.
- **Key terms.** `kf_source` takes `topic` and `terms` for a recording. The topic's Vocabulary terms and the keywords on the topic and its accounts, with the caller's terms first, go to the model as `keyterms[]` (up to 100). A model that answers 400 to key terms is asked again without them, and the report says so. A saved chunk is reused only for the same model, padding and terms.
- The cost estimate includes the padding.
- Measured on one 19:36 lesson against the saved replies of the earlier pair (the owner's research, outside this repository): the new model and the pair's better model disagreed on 3.1% of tokens, with five or six clear errors each in different places and none on a negation; the first word after each of 48 pauses was timed within 0.28 seconds; eleven key terms fixed three of four jargon errors in one chunk; the whole recording cost 0.034 USD. Run through the engine against the live endpoint: 272 lines for 19:36, the join at five minutes read cleanly.
- Docs: `plugin/docs/setup.md` (the worked config, how timestamps and key terms are used, the `whisper-1` shutdown date), `plugin/docs/architecture.md`, the ingest guide (pass `topic` and `terms`), and a decision in the north star.
- Tests: 29 pass. Two are new: chunk plans and sentence cutting, and a recording sent in two padded chunks with key terms, kept once at the join, and retried when the model refuses terms.
- Compatibility: no library format change. Sources already in a library are untouched. `timeUnits` takes an options object in place of a span number.
- Not built yet: a second model run beside the first to flag words where they disagree (0.5 had this), and everything about video frames, which is still one a minute.

### 2026-11-23 - Dependencies are welcome when they earn their place

Why: the 0.6 rebuild adopted "no installed dependencies" as a rule and wrote it into the north star's commitments and AGENTS.md. The owner never asked for it. He found it when planning new video ingestion, and reversed it: "I'm completely okay with dependencies if it means better performance." A review the same day found that the rebuild had also dropped capability without listing it.

- `docs/NORTH_STAR.md`: the "Local and cheap to run" commitment is now "Local, and stronger for it". A new decision dated 23 November records the rule (a dependency is optional, found at runtime, and earns its place by a measured gain) and what the owner agreed to add now, test first and leave out. "Stripping" joins the failure modes to watch.
- `AGENTS.md`: the instruction to never add a package is replaced by how to add a dependency, and by a rule to list what a change removes and get the owner's yes first.
- `docs/REBUILD.md`: a correction section lists the 0.5 capability that 0.6 dropped without recording it (video frames and crops, transcription with several models and word timestamps, OCR, the reranker).
- `LESSONS.md`: a new lesson on listing what a rebuild removes, and a correction on the "nothing to install" lesson.
- Documentation only. No runtime, format or library change, and nothing under `plugin/` changed, so the version stays 0.7.1. The README, `package.json` and the plugin's architecture and lineage pages still say the engine has nothing to install, which is true of 0.7.1; they change when the first dependency lands.

### 2026-11-10 - 0.7.1: the retelling warning at 35%

Why: 0.7.0 moved the warning from 30% to 50%. The owner pointed out that 50% is close to the 63% retelling the rebuild exists to prevent, and set it at 35%. The 1,500-word account limit stays.

- The checker warns when accounts citing a source total more than 35% of the words mapped. The ingest and format guides and the north star say 35%.
- Compatibility: no library change. Tests: 27 pass.

### 2026-11-10 - 0.7.0: search by meaning, room for depth, and the agent's name on commits

Why: the owner read the 0.6.0 acceptance result and corrected its aim. He is optimizing for performance as the library grows, not for cost: "Isn't the important thing that the searchable L1 bit is short? Can't the deeper stuff be longer since the AI will have deliberately selected that document to read anyway?" And he is building for the size the library will reach, where keyword search alone fails on questions asked in another field's words, which is what invention looks like. The comparison's one worrying number pointed the same way: the 0.6 answerer read 60% less and scored lower on usefulness (39 against 42).

- **An optional semantic channel** (`plugin/engine/embed.ts`). With `embedder` in the config (any OpenAI-compatible `/embeddings` endpoint; key from a file or an environment variable), `kf_check` in the home session embeds each principle, account and topic frame, and re-embeds only what changed. Vectors live in `.knowfu/vectors.jsonl`, which is derived and can be deleted. Recall embeds the question and uses closeness in meaning to add to the ranking, to load an account that shares none of the question's key terms when it is very close in meaning (saying it was matched by meaning), and otherwise to list the nearest matches as leads under the gap message. Source pages aren't embedded or sent. With the embedder unreachable, recall answers by keyword and says so. With none configured, the engine makes no network call.
- **Length is no longer economized below the topic page.** The checker asks about an account over 1,500 words (was 900) and about compiled words over 50% of what was read (was 30%). Recall's default budget is 6,000 tokens (was 4,000) and the three-account cap added in 0.6.0 is gone. The ingest guide says an account runs as long as its idea needs and that the ratio is a description, never a target; the use guide says to read what recall loads.
- **Commits and log lines name the agent.** Every agent commits under the owner's git identity, so `kf_check` and `kf_source` add the agent's name (from `KB_ACTOR`) to the `log.md` line and to the commit message.
- **Docs:** `architecture.md` replaces "Why there are no embeddings" with how the two channels work and what was measured; `setup.md` documents `embedder`; `lineage.md`, `README.md`, `docs/NORTH_STAR.md` (the owner's three corrections) and `docs/REBUILD.md` (what changed after the review, and that the comparison has not been rerun) follow.
- **Tests:** 27 pass, 6 of them new: embedding once and re-embedding only what changed, a question in other words answered by meaning, a near match offered as a lead and never loaded, recall with the embedder down, no network call without an embedder, and the agent's name in the log.
- **Compatibility:** libraries need no change. A library with no `embedder` setting behaves as in 0.6.0 except for the larger default recall budget.
- **Not shown:** whether the semantic channel or the relaxed length guidance improves answers. The channel was checked live on eight hand-written questions against one topic, and no ingest has run under the new guidance.

### 2026-11-10 - 0.6.0: a rebuild around principles, accounts and plain files

Why: the owner asked for the architecture to be assessed from scratch, with the direction left to the agent and the old version kept. The first real book ingest under 0.5 had produced 425 notes that restated a 134,000-word book in 84,000 words, with 583 relationship records, 448 passage records that copied text the library already held, and no page that stated the book's principles. The assessment (`docs/REBUILD.md`) found the cause in the unit of knowledge, a small note per point per source, and not in any bug. Version 0.6 replaces the design. Version 0.5 is kept as the tag `v0.5.0` and the branch `records-engine-0.5`.

- **The library is plain Markdown.** `knowledge/<domain>/<topic>/TOPIC.md` holds a subject's frame and principles; `accounts/<name>.md` holds one idea each, cited to pages; `sources/<id>/` holds the original, its extracted text and a map; `ideas/` holds candidate inventions. The files are the only copy. History is git. The format is in `plugin/skills/know-fu/references/format.md`.
- **A principles layer.** Each topic page states 6 to 15 principles, each with a statement, why it holds, where it breaks, which sources hold it, and the accounts it governs. The checker refuses a principle with no boundary and one that governs no account.
- **The delta rule.** An ingest keeps what a strong general model wouldn't already say and leaves the rest in the source, which stays searchable by page. The checker reports words compiled against words read and warns above 30%.
- **One account per idea, revised in place.** A new source adds itself to the accounts it bears on. A disagreement becomes a `debate` account that both sides link to.
- **A new engine with nothing to install.** `plugin/engine/` is TypeScript that Node 22.18 or newer runs directly, using `node:sqlite` for full-text search. No build, no npm packages, no Python environment, no C++ toolchain. The MCP server is written by hand.
- **Nine tools replace sixteen:** `kf_status`, `kf_brief`, `kf_recall`, `kf_read`, `kf_connect`, `kf_source`, `kf_check`, `kf_note`, `kf_pin`. Every one also runs from a shell through `plugin/engine/cli.ts`.
- **Recall** leads with the principles in play, loads the best accounts whole within a token budget, always names an account that disputes or qualifies a loaded one, lists other matches as one-line gists, and points into the source text. It takes a list of sub-questions.
- **Extraction:** PDFs through Poppler, with page images and layout-preserving text on request; text and Markdown as sections; `.srt`, `.vtt` and timestamped transcripts as time units; EPUB, DOCX and HTML through pandoc; audio and video through an OpenAI-compatible transcription API, gated on a cost the owner approves, with a frame sampled each minute.
- **The checker** verifies frontmatter (a strict subset of YAML that refuses what it can't represent), links, citations, quoted words against the source text, principles, source maps and sizes. It writes each principle's Governs line and the indexes from the accounts, so they can't drift.
- **One library for every agent**, with one writer at a time: the home session, opened in the library folder. Other sessions read, and save notes to `inbox/`.
- **Pinning.** `kf_pin` ties a topic to a project. A SessionStart hook then puts that topic's principles, a sentence each, into every session there, and the gate lets the tools run there without invoking the skill.
- **Guides:** `SKILL.md` and three references (`ingest.md`, `format.md`, `use.md`) replace seven. They total about 6,000 tokens, down from about 19,000.
- **Removed:** JSON records and schemas, releases, proposals, jobs and receipts, lifecycle plans and the deletion ledger, modules and per-folder access levels, the evaluation harness, the packet and progressive routes, QMD and both embedders, Docling and the Python converter environment, `kb_file` (a kept answer is now a note or a `case` account) and the `kb_idea` state machine (ideas are files with the same walls, enforced by the checker).
- **Scripts:** `scripts/install-codex.mjs` replaces `install-plugin.mjs` and `configure-plugin.mjs`. Claude Code installs the plugin folder as it is. `scripts/check-release.mjs` now also checks that the three version numbers agree.
- **Docs:** `README.md`, `AGENTS.md`, `docs/NORTH_STAR.md` (rewritten: intent, the theory, every owner decision with what became of it), `docs/REBUILD.md` (the assessment, the plan, the acceptance run), `plugin/docs/architecture.md`, `setup.md` and `lineage.md` (which now marks how each research finding was read). `ROADMAP.md`, `VALIDATION.md`, `PERFORMANCE.md`, `IMPLEMENTATION.md`, `MAINTENANCE.md` and `ACCEPTANCE.md` described the 0.5 engine and are gone from the working tree; they are in git at `v0.5.0`.
- **Tests:** 21 pass, run with `npm test` and Node's own runner. They cover the frontmatter parser, extraction (a hand-built PDF, transcripts, a recording against a stand-in API), the checker's refusals, the derived parts, a source read in part, recall's ordering, its dispute rule and its refusal of weak matches, the home-session rule, the MCP handshake, the gate, the session hook and the command line. The PDF and recording tests skip where Poppler or FFmpeg isn't installed.
- **Acceptance** (`docs/REBUILD.md`): an agent given only the skill ingested three chapters (70 pages) in 11 minutes with a clean check; a separate fidelity check found no wrong numbers and thirteen framing or omission findings; a blind comparison with the 0.5 library on nine tasks came out level on quality (165 of 180 each, the judge preferring 0.5 on five tasks and 0.6 on three) with the 0.6 side using 29% fewer tokens. Each round's findings changed the product: the checker measures compression against what a source's map covers, a source's own page is citation-checked, registration commits itself, reads are paged, the guides cover partial ingests and require inferred boundaries to be labelled, and recall loads at most three accounts by default and says plainly when nothing clearly matches.
- **Not shown yet:** a whole book, a second source on one topic, pinning in a live session, Codex, and live transcription.
- **After the first install on the development machine:** a new library gets a `.gitattributes` that keeps line endings as written, and `kf_brief` for a topic no longer prints the page's title twice. Documentation impact: none, since neither changes anything a guide describes.
- **Compatibility:** 0.6 doesn't read 0.5 libraries and changes nothing in them. The config file can hold both versions' settings. To bring a source across, ingest it again.

### 2026-10-20 - 0.5.0: a book ingest in under an hour instead of five

Why: the first real book ingest took 5 h 33 min in Claude Code and 2 h 53 min in Codex. An audit of both runs' transcripts (kept outside the repository with the owner's research) found the readers spent 98.5% of their time writing, not waiting on the engine: they ran one after another, each batch of notes was typed out about 2.75 times because the guide asked for a dry run first and a refused batch had to be sent again in full, and CPU embedding added 75 to 93 minutes after publishing. The owner approved the fixes on 20 October (NORTH_STAR).

- `kb_write` reads notes from files: `paths` takes note files or folders of `.md` files, up to 1,000 notes. A call checks the whole batch before staging anything, and a refusal lists every failing note with its file, slug and message in `details.errors`, so one round of fixes clears a batch. Schema errors name the note they came from. JSON frontmatter works (it always did; the guide now says so).
- An independent review of the first version of this change found more, now fixed: staging a slug the job already had published a second copy (now refused; change staged notes with `replace`), `cites` and `uses` flow mappings could cut a quote at a comma, `exemplifies` errors came one at a time without a file (now checked per note), the notes guide's own example didn't parse, a background conversion's failure vanished (now recorded on the job), `coverage_all` after page reads refused layout units, an unknown representation name matched nothing, and the ranking preference could still flip a match at 63% of the top score (now only within about a quarter).
- Bug fixes from the ingest: a nested frontmatter entry with a key it doesn't use (`assess`, `priority`, `facets`, `decisions`, `links`) is refused and named, so a `{level: ..., why: A, B}` mapping can no longer cut a reason at its comma unnoticed. `kb_write` with `replace` no longer reuses the replaced proposal's passages, and staging drops their bodies and local names, so a replacement stages. Writers take turns on a job's slug map. A completed job no longer reports everything it published as needing reassessment (Codex #80). `exemplifies` refusals name the link and say what the case side must be (Codex #79). A source review on a published job says why it's refused.
- Reading: `kb_read {kind:"pages", job_id, from, to}` serves a run of PDF pages' flow text in one call, each counted as read, with each page's image unit and a figure hint. Reconstruct receipts take page ranges (`{pages:[a,b], representation:"text"|"image", status, reason}`); inside an excluded range a unit the engine served in full still counts as read, and each page's layout text is recorded as covered once its flow text is.
- Background work under MCP: a conversion still running after `KB_BACKGROUND_WAIT_MS` (default 200 s) carries on after the call returns, and `kb_job next` reports it (Codex #78). Reindex builds the wiki and keyword search under the `projection` lock and returns; embedding follows under its own `semantic` lock, with progress in `views/receipt.json` under `semantic`, and resumes from stored embeddings after an interruption (bug 3).
- Choosable embedder (`src/embedder.ts`): `embedder` in `<state>/config.json` is `local` (QMD on the CPU, the default), `api` (any OpenAI-compatible `/embeddings` endpoint, key read from the environment variable it names or a key file the user keeps) or `off`. `scripts/create-library.mjs --embedder` and the new `scripts/configure-embedder.mjs` set it. Only accounts and text passages are embedded now; relationship, source, figure-locator and summary documents move to a keyword-only QMD collection. The local embedder runs QMD in five-minute slices with up to four contexts (`KB_EMBED_PARALLELISM`). A purge stops any running embedding, then deletes the library's stored API vectors, so the next reindex embeds everything again. A second reindex waits for a running embedding instead of failing after 5 seconds. A question's embedding at recall time gets one try of 8 seconds, so an unreachable embedder can't stall recall.
- Recall ranking (bug 5): fusion scales each hit by its score against its channel's best, so a clear keyword margin survives and the purpose preference decides between close matches. On a published library, an account that led clearly on keywords but lost to a procedure ninth on keywords now ranks first for `apply` (it was second or third). Semantic search joins when the best keyword match holds under 70% of the query's terms, instead of when the query's words appear anywhere in the library, which grows easier to satisfy as a library grows.
- Guides: `notes.md` drops "dry run first", has readers write each note once as a file, shows `assess` in block style and explains `exemplifies`. `books.md` recommends `prose` for books, replaces readers in order with parallel readers and one writer, uses page reads and page-range receipts, and puts digests in the last coverage receipt (bug 4). `ingestion.md` and `operations.md` follow, including what reindex does now.
- Docs: setup choices and setup-ai offer the embedder choice; setup lists the new settings and variables; architecture describes the fusion, the two collections and background embedding; NORTH_STAR records the 20 October decisions; PERFORMANCE has the ingest timings and the embedding benchmark.
- Tests: 203 pass, 25 of them new: notes from files, every error at once, JSON frontmatter, stray keys in nested entries and in `cites`, replace, restaging refused, parallel writers, `exemplifies` errors per note, the guide's own examples parse, page reads, page-range receipts, `coverage_all` after page reads, unknown representation names, closed jobs, the API embedder against a mock server, background reindex, stopping an embedding, the interrupted state, a fast-failing question embedding, the key file, the local slice loop, the setup flags, fusion and the semantic gate, and background conversion with and without a failure. Each engine fix's test failed before the fix. Every views-receipt write now takes a short `receipt` lock, after a test caught an embedding's progress update overwriting a purge's "stopped".
- Compatibility: libraries need no migration. The next reindex writes the new search collections and re-embeds what moved (with the local embedder, existing vectors of unchanged accounts and passages are kept). A library without an `embedder` setting keeps the local embedder. Agents on older guides that call dry run first still work, just slower.

### 2026-10-17 - 0.4.1: the Codex install replaces the whole plugin, and setup names the C++ toolchain

Why: the first install from a clean clone (the shared engine in the setup trial) showed two gaps. `scripts/install-plugin.mjs` imported `package-plugin.mjs` in package mode, so every install rewrote the engine's bundled contracts and `release.json`, and it copied a fixed list of plugin parts that predated `scripts/`, `hooks/` and `release.json`, leaving older files behind. And `npm ci` compiles better-sqlite3 from source, which failed on a Windows machine without Visual Studio; the setup docs didn't say a toolchain was needed.

- `scripts/install-plugin.mjs` runs `package-plugin.mjs --check` and changes nothing in the checkout. It copies the whole plugin folder beside the target and swaps it in, so no file from an older version stays and a failed copy leaves the old install working. The replaced copy goes to `~/.know-fu/codex-plugin-previous` (`--backup`), and `--target` picks another destination. It ends by naming the refresh command, `codex plugin add know-fu@personal`, which Codex confirmed on 17 October.
- Setup-ai phase 3 names the C++ toolchain per platform and the copy-a-matching-`node_modules` fallback. Setup's table lists the toolchain. Phase 6 and `docs/MAINTENANCE.md` describe the new install behaviour.
- Tests: a new portability test installs into a scratch folder over a leftover file and checks that the copy matches the plugin folder, the leftover went to the backup, and the checkout's `release.json` and contract manifest are byte-for-byte unchanged. The gate test now deletes its marker from the system temp folder instead of leaving one per run. 178 tests pass.
- `LESSONS.md`: install from a clean clone before trusting the setup steps.
- Compatibility: no engine or library change.

### 2026-10-17 - 0.4.0: the ingest asks for a domain, and releases get tags

Why: the owner wants the user to choose each source's domain, since notes inherit it and their curation gives the library its value. Before this, an ingest with no domain named fell back to `general`. The owner also asked that any release can be gone back to by name.

- The skill's ingestion guide (step 1, Register) has the agent settle the domain before registering. When the user named one, the agent uses it. When they didn't, it asks with the app's question tool, offering the library's existing domains and a proposed broad domain marked "(Recommended)", and the user can type their own. A source that spans two fields can take two, and a new domain is registered with `kb_maintain configure` before `kb_ingest`. Setup-ai's Domains choice now calls `general` a placeholder.
- Releases: each version that reaches `main` gets a `v<version>` tag. `docs/MAINTENANCE.md` has a new "Going back to an earlier version" section, and `AGENTS.md` has the tagging rule.
- An audit of the 0.3.2 rename against the code confirmed that every renamed use grouped by `scope.domains`, and that the wiki's `_topics/` pages were keyed by domain from the day they were built (4 October). Nothing keyed by concept was renamed. Follow-ups: `NORTH_STAR.md`'s living reading layers call the second layer "Domain page and primer" (it was "Topic map"), and the 17 October decision now says that layer is the domain page as built, with pages per concept as a possible finer layer later. `docs/IMPLEMENTATION.md` says "domain membership". Two agent-facing strings that said "topic" for a subject now say "explanatory articles" (compile stage) and "the subject's relevant branches" (synthesize).
- Tests: 177 pass. No engine behaviour changed beyond the two strings.
- Compatibility: no library format change. The domain question is skill guidance, so the engine doesn't enforce it.

### 2026-10-17 - 0.3.2: a domain is called a domain everywhere

Why: the schema's subject label is `domains`, but `kb_read`, the wiki, `kb_connect`, recall's invent text and several docs called a domain a "topic". The owner and agents read the two words as two layers, and the owner nearly added a second label to fix a problem that was only naming. The owner decided (NORTH_STAR, 17 October) that the domain is the one subject label, a broad umbrella, and that code, tool text and docs use the schema's word.

- `kb_read` takes `kind:"domain"` with `domain` (was `kind:"topic"` with `topic`), and its catalogue returns `domains`, each entry with `domain` (was `topics` and `topic`). The evaluation reader takes the same kind. `contracts/schemas/reading-request.schema.json` and `reading.schema.json` change to match; the interface version stays 1.0.0.
- The wiki writes each domain's page to `wiki/_domains/` (was `wiki/_topics/`), and the index says "Choose a domain". `wiki_edit` still ignores `_topics/` pages in views built before this version.
- `kb_connect` labels its sections "In other domains" and "In the same domain" and returns `other_domain` (was `other_topic`). Recall's invent slate says "From other domains", and the tool descriptions say domain.
- Docs: the skill's retrieval guide, architecture, setup and setup-ai, the README and the roadmap say domain where they meant one. Setup-ai's choice is now **Domains**, the broad subject areas the library will hold. Plain-English uses of "topic" for a subject stay. `NORTH_STAR.md` records the decision, and `AGENTS.md` gains the rule that docs and tool text use the schema's names.
- Tests: the invent and progressive-reading tests use the new names, and a new test checks the old kind's message. 177 tests pass.
- Compatibility: a caller still sending `kind:"topic"` gets `VALIDATION_FAILED` with a message naming `kind:"domain"`, so an installed skill older than the engine can correct itself. Update the skill and engine together. No stored record changes, and libraries need no migration. The next reindex writes domain pages to `_domains/`.

### 2026-10-13 - 0.3.1: access from any folder, four capabilities, idle memory release

Why: the owner decided (D31) that a personal library should be readable from any project, accept saved answers and ideas from any project when asked, and take ingestion only in its home folder, each as a setup choice, with a folder's own binding still winning. The engine had one exact-match binding per folder and one write list for everything. Separately, each open chat runs its own engine, and a used engine kept its recall index in memory for the chat's lifetime.

- `corpus.json` gains an optional `access` setting: `home_project`, and `any_project` with `read_modules`, `save_modules` and `author_modules` for folders without a binding. A folder's own binding always wins, and with the setting a binding also covers the folders inside it, so a fence holds in subfolders and nested worktrees.
- Four capabilities, defined in one table (`src/access.ts`) and checked again inside each write: read; save (`kb_file`, `kb_idea` writes); author (ingestion, notes, proposals, jobs); administer (configuration, lifecycle, import, restore, whole-library verify and export, evaluation). Bindings can split `write_modules` with optional `save_modules`, `author_modules` and `administer_modules`, each defaulting to `write_modules`.
- Refusals keep `SCOPE_DENIED` and say what the folder can do, how it got that, and where the refused work is done, naming the home folder and never another folder's binding. `kb_status` shows the full configuration only to a folder that administers every module, and gives every caller an `access` block.
- Retrieval receipts and audit events record the calling folder and agent, and a recovered publication's audit event names the folder that published.
- `kb_maintain configure` sets or removes `access` and accepts the new binding lists; a new module goes only to the configuring folder's binding. `scripts/create-library.mjs` takes `--home` (`--project` still works) and `--read-from-any-folder`, `--save-from-any-folder`, `--ingest-from-any-folder`, defaulting on, on, off.
- An MCP engine idle for `KB_IDLE_RELEASE_MINUTES` (default 10) drops its recall index and file cache and runs a memory-reducing garbage collection. With 1,525 accounts, a used idle engine went from 116 MB to 75 MB private; the next recall rebuilt the index in about 0.65 s.
- Docs: setup-ai phase 2 asks for the home folder and the three other-folder choices plus automatic use; phase 5 uses the new flags; setup, architecture and operations explain access, fencing a client project with `administer_modules: []`, and idle release; the corpus example carries an `access` setting.
- Tests: 16 in `test/access.test.ts`, including a legacy library behaving exactly as before. 176 tests pass, with `KB_PDFTOTEXT` set to Poppler's where Git for Windows' Xpdf comes first on PATH. An independent review of the branch found eight items; six are fixed, one is the `administer_modules` default documented above, and one is noted: under an `access` setting, an unusual spelling of a bound folder (macOS letter case, MSYS `/p/...`) gets the other-folder access.
- Compatibility: libraries without `access` keep their rules, except that their non-administering folders now see a redacted `kb_status`. Schemas stay 1.1.0 with optional fields, but an older engine refuses a `corpus.json` or audit event that uses them, so move engine and plugin forward together. Version 0.3.1, because the plugin's contract copies, docs and example changed after 0.3.0 was committed.
- Not shown: real Claude Code and Codex chats against a library with `access`, two engines writing one library at once (D23), and idle release on macOS or Linux.

### 2026-10-13 - 0.3.0: the desktop app gets Know Fu, use becomes deliberate, versions restart

Why: in a first-user setup trial, three Claude desktop chats had no Know Fu tools while the terminal worked. The desktop app passes installed plugins to Claude Code as bare folders named `<name>@inline`, so options saved with `claude plugin configure know-fu@know-fu` never reached its copy, the launch's `${user_config.engine_dir}` stayed empty, and Claude Code dropped the server without an error. The owner also decided that using Know Fu must be deliberate (D30), and that versions restart below 1.0 because Know Fu isn't release-ready (D33).

- Settings: Know Fu's own file, `~/.know-fu/config.json` (or `KNOW_FU_CONFIG`), with a section per agent. `scripts/configure-plugin.mjs --agent claude|codex` writes it; for Codex it also writes `plugin/.mcp.json`. Claude Code's manifest no longer declares plugin options.
- Launch: `plugin/scripts/launch.mjs` reads the agent's section, sets the engine's variables and imports `dist/mcp.js` in its own process. Without usable settings it serves one `kb_status` tool that answers `KNOWFU_NOT_CONFIGURED` with the reason, so a missing setup shows as a message instead of missing tools. Codex's launch uses the same launcher.
- Deliberate use: the skill sets `disable-model-invocation: true`, and `skills/know-fu/agents/openai.yaml` sets Codex's `allow_implicit_invocation: false`. `plugin/hooks/hooks.json` gates Claude Code: a `PreToolUse` hook denies Know Fu tool calls, with the reason, until the user has invoked `/know-fu:know-fu` in that chat, and denies if the gate itself fails. `"deliberate_use": false` turns it off. Codex gets no gate, because its hooks recorded no callbacks in tests.
- Skill: one-line answers for `KNOWFU_NOT_CONFIGURED`, missing tools and `SCOPE_DENIED`, instead of long diagnosis, and Know Fu's own words defined on first use.
- Versions: 1.0.0 to 1.2.0 were pilot builds; numbering restarts at 0.3.0. `node scripts/package-plugin.mjs` records the version and a hash of the plugin's files in `plugin/release.json`, and `npm run check:package` refuses plugin files that differ from what the committed `release.json` recorded for the same version. The check also requires the manual-only settings, the gate and the launcher, and refuses plugin options in Claude Code's manifest.
- Docs: `setup-ai.md` phase 6 rewritten for both agents, with a check in a real chat in each app and an optional allow-list for the read-only tools; phase 7 writes a `START_HERE.md` handover note and states the running cost. `setup.md` explains how each app starts the engine and adds "What it costs to run". MAINTENANCE, AGENTS, both READMEs, VALIDATION, PERFORMANCE, LESSONS, NORTH_STAR and ROADMAP (D30 to D33, task 27) updated.
- Tests: `test/portability.test.ts` covers the settings script (both files, and refusals that write nothing), the launcher's setup notice, and the gate opening only after a typed invocation.
- Validation: with the desktop's bundled Claude Code started headless and the repository's `plugin/` passed as a folder, the launcher served all 16 tools, a missing settings file produced the notice, an uninvoked `kb_status` was denied and an invoked one reported the library and the chat's folder. A real desktop chat with 0.3.0 installed is still to come.
- Migration: an existing Claude Code install needs `claude plugin marketplace update know-fu`, `claude plugin update know-fu@know-fu` (or uninstall and install, since the version went down) and `configure-plugin.mjs --agent claude`. An existing Codex install keeps working with its old `.mcp.json` until it's reconfigured. No engine, schema or library change.

### 2026-10-12 - A setup walkthrough, a library script and Windows project paths

Why: setting up the Claude Code pilot library turned up four snags. Creating a library meant hand-writing a corpus JSON full of escaped paths. Claude Code passes the project folder with forward slashes while Codex passes backslashes, so a binding written one way refused the other agent. The `pdftotext` Git for Windows puts on PATH is Xpdf's, not Poppler's. And `SCOPE_DENIED` didn't say which project it had received. The owner also asked for a setup an AI can walk someone through, with choices asked through the agent's question tool, and for the size of each dependency.

- `scripts/create-library.mjs`: creates a library with one `research` module, its domains and one bound project folder, runs `init`, and writes `<state>/config.json` with the converter and Poppler paths. It refuses a `pdftotext` that isn't Poppler's, and refuses to touch an existing library or config.
- PDF conversion checks that its `pdftotext` is Poppler's before using it, and says so plainly when it isn't. Xpdf's failed with a bare exit status 99, because it can't read a PDF from stdin.
- Engine: `projectKey` and `sameProject` in `core.ts`. Windows paths (drive letter or UNC) compare the same whatever their slashes or letter case; anything else compares exactly. Scope, and `kb_maintain configure`'s binding lookup and duplicate check, use it. Evaluation manifests still match their project exactly. `SCOPE_DENIED` for an unbound project now carries `details.project`.
- Docs: `setup-ai.md` is now a seven-phase walkthrough: look around, ask the choices with the agent's question tool (`AskUserQuestion` in Claude Code, `request_user_input` in Codex's Plan mode), build, converters, library, connect each agent, prove it and hand over. `setup.md` becomes the reference, with a table of what each dependency costs on disk and a table of the engine's environment variables. The README and AGENTS.md point at the walkthrough.
- Tests: one added, for Windows project spellings. With the converter environment in place, all 158 run and pass.
- The size table's FFmpeg row is measured: the Essentials build takes 307 MB.
- No schema or library change. Existing bindings keep working, and a Windows binding now also matches its other spellings.

### 2026-10-12 - Claude Code adapter: the engine folder is an option

Why: installing the plugin showed that Claude Code copies a local plugin folder into `~/.claude/plugins/cache/<marketplace>/<plugin>/<version>/` and runs it from there. The manifest launched `${CLAUDE_PLUGIN_ROOT}/../dist/mcp.js`, which pointed into the cache, where there's no engine, so the server could never have started. The validator passed because it doesn't launch anything.

- `plugin/.claude-plugin/plugin.json`: a required `engine_dir` option, and the server runs `${user_config.engine_dir}/dist/mcp.js`. `scripts/package-plugin.mjs` checks for that path.
- Setup, the AI setup guide, both READMEs and MAINTENANCE: the engine folder is one of the options, the install commands are the terminal ones, and a change to the skill or guides needs a version bump and `claude plugin update` before Claude Code sees it. A pull and rebuild still reaches the engine at the next session.
- No engine, schema or library change.
- Correction, later the same night: the diagnosis above was wrong. A stub launched through the plugin showed Claude Code 2.1.296 setting `CLAUDE_PLUGIN_ROOT` to the checkout's `plugin/` folder and starting the server in the session's project folder, and a session loaded the skill from the checkout too. The cache copy exists, but this marketplace doesn't run from it, so the old path would have worked. `engine_dir` stays, because it works wherever Claude Code reads the plugin from, and another local plugin on the development machine did run from its cached copy on 11 October. The docs now say a pull reaches the skill and guides at the next session, without a version bump.

### 2026-10-12 - FalkorDB removed

Why: the owner decided D26. Nothing answered from FalkorDB: recall, brief, connect and invent already followed links in memory. Only the hidden `kb_retrieve` routes, reindex and purge still touched it, and on Windows it was the only reason to install WSL2 and run a Linux database service.

- Engine: `graph-projection.ts` and the FalkorDB parts of `projections.ts` are gone. Reindex no longer writes a graph, and a reindex counts as complete once search is ready. Purge no longer clears a graph.
- `kb_retrieve`, both modes: linked records now come from the canonical records through `linkedRelationships` in `retrieval.ts`, with the same module rules and the same 100-link cap. `graph`, `graph_required` and `hops` keep working, so `graph_required` can no longer fail with `GRAPH_UNAVAILABLE`. A packet's `graph_release` is now the canonical release, and a missing graph no longer marks a packet degraded. No schema changed.
- Removed: the `falkordb` client and its Redis dependencies, `scripts/patch-falkordb.mjs`, `scripts/setup-wsl.sh`, `scripts/graph-service.ps1` and `.sh`, and `runtime.external.example.json`. The runtime example now holds only `python`.
- Tests: the two graph-writer tests went, one test was added for the progressive route's links without a server, and the purge-resume tests now simulate a stopped search index. 157 tests, 154 pass, 3 skipped as before.
- Docs: setup, setup choices, setup for an AI, architecture, lineage, both READMEs, the operations and ingestion guides, NORTH_STAR (decisions on 12 October), ROADMAP (D26 decided, a new risk row), MAINTENANCE, AGENTS.md, VALIDATION, a history note in PERFORMANCE, and a lesson.
- Migration: none for the library. An older `config.json` can keep its `deployment` and `graph` keys, which are now ignored. A FalkorDB server from an older setup still holds a copy of the library that purges no longer reach; the setup guide says to stop it and delete its data.

### 2026-10-11 - No set voice for doc work

Why: the owner removed the "Writing docs" section from AGENTS.md. MAINTENANCE.md still described that voice and sent readers to the removed section.

- AGENTS.md: the "Writing docs" section is gone.
- MAINTENANCE.md: the voice description and its pointer to AGENTS.md are gone. The rule that past change log entries and earlier validation records stay as written remains.
- Documentation only.

### 2026-10-07 - Branch rule: keep staging level with main

Why: the owner withdrew the rule from earlier the same day that left `staging` behind when pushing to `main`, once it was clear that git keeps every earlier version anyway.

- AGENTS.md: pushing to `main` now pushes `staging` too.
- Documentation only.

### 2026-10-07 - Reading long books in stages

Why: the owner approved D8 once it was clear how a stage-by-stage reader keeps the whole book in view. One long conversation compacts away the early chapters of a book before it reaches the late ones, and readers working in parallel can't see each other's chapters.

- The books guide gains "Long books: a book map, then readers in order". The procedure:
  - A book map first, saved as a source review.
  - Spans along chapter boundaries: one chapter by default, short related chapters joined, oversized chapters split at their sections.
  - One fresh subagent per span, in order, never in parallel, each given the map, every earlier chapter's digest, and the note lists of the chapters it builds on.
  - A digest for every chapter.
  - The whole-book work done by the main agent from the notes.
  - A book that fits in one conversation keeps one reader.
- The ingestion and video guides point to it; a long course gets the same staged reading by module.
- AGENTS.md: when the owner says to push to `main`, the remote `staging` stays where it was.
- The roadmap marks D8 done and records how the book map decides spans; NORTH_STAR records the decision.
- Guide-only. The books guide grows by about 935 tokens, read only in book and paper ingests. No engine, schema or library change.

### 2026-10-07 - Honest ingestion, a Claude Code adapter and the MIT licence

Why: before the first real ingest, the owner approved the guards from the roadmap's decision list (D3-D6, D9, D12, D13). The engine took an agent's word that it had read every page, stamped every record as written by Codex, and counted every source as its own independent family. And Know Fu only installed into Codex.

- Read receipts (D3): new jobs carry `read_receipts: true`. `kb_read` logs every unit it serves to `jobs/<job>/reads.jsonl`, and a reconstruct receipt that marks a unit complete is refused unless the served ranges cover the whole unit. The refusal names the unread units. The ingestion report gains `reading` (units, excluded, read in full, ratio). Older jobs aren't affected and report `reading: {tracked: false}`.
- Agent provenance (D4): records name the agent from `KB_ACTOR` (`codex`, `claude`, or `unspecified`) instead of a hard-coded `codex`, and jobs wait in `waiting_for_agent`. The job schema still accepts `waiting_for_codex`.
- Evidence families at registration (D5): `kb_ingest` paths can be `{path, evidence_family, independence, derived_from}`. Re-registering a published source under a different family is refused. The ingestion guide explains how to choose, including `owner` for the owner's own material.
- Claude Code adapter (D6): `plugin/.claude-plugin/plugin.json` beside the Codex manifest, sharing the skill, and a root `.claude-plugin/marketplace.json`. Claude Code asks for the library and state folders, media tools and the specialist-tools switch, and passes the session's project folder as `KB_PROJECT`. The corpus schema's `integration` field now accepts `mcp`, `codex` or `claude`, and the example uses `mcp`. `configure-plugin.mjs` writes `KB_ACTOR=codex` and gains `--advanced-tools`. `check:package` checks both manifests.
- Specialist tools (D12): MCP lists `kb_lifecycle`, `kb_evaluate`, `kb_propose`, `kb_change` and `kb_retrieve` only when `KB_ADVANCED_TOOLS` is set, saving about 550 tokens a session. The CLI keeps all of them.
- Licence (D13): MIT, in `LICENSE`, with `package.json` and the Claude Code manifest saying so. Third-party assets keep their own terms.
- Docs: setup, setup-ai and setup-choices cover both agents and recommend one module with domain tags (D9); the plugin README, README, architecture, operations, ingestion guide, maintenance, lineage, VALIDATION, NORTH_STAR and the roadmap are updated. The roadmap records D7 (pilot with both agents in separate libraries) and D11 (flat-wiki control) in task 2, moves D10 to discussion with the owner's sunset idea, and rewrites D8 with corrected facts and a design that keeps the whole book in view.
- Verification: 158 tests (155 passed, 3 Python conversion tests skipped), build, formatting, the package check, and Claude Code's strict plugin validator. Record schema stays 1.1.0; the job and corpus schemas gain values and an optional field. An older engine rejects a job created by this one, so roll engine and plugin forward together. Existing Codex installs should regenerate their launcher to get `KB_ACTOR=codex`; until then their new records say `unspecified`.

### 2026-10-06 - Narrower skill trigger, and cost-benefit notes on every decision

Why: the owner approved D1 and D2 from the roadmap's decision list, and asked for every decision to say what it costs the user against what it gains, so decisions can be weighed that way.

- D2: the skill's description now fires only when the project is bound to a Know Fu library and the task is ingesting into it or answering, teaching, applying, comparing or inventing from it, and says it isn't for general explanations. Before, it matched almost any "explain" or "teach" request.
- D1: deleted the fully merged `claude/know-fu-2` and `claude/know-fu-invention` branches.
- Every entry in the roadmap's "Waiting on the owner" list ends with a cost-benefit line, and the list's introduction says what those lines weigh. Fixed D6c's pointer to the two-agent test (D23).
- No engine, schema or library change.

### 2026-10-06 - Branch workflow, no `analogous_to`, and the decision list

Why: the invention work went to `main`, and the owner asked for one standing branch where work lands first. They also ruled out `analogous_to` after an outside review by Fable 5.1, and asked for a ranked list of what's left to decide before installing.

- AGENTS.md gains a "Branches" section: work lands on `staging`, the owner merges it into `main` with a merge commit (not a squash), and parallel sessions use short-lived branches off `staging`.
- Recorded the `analogous_to` decision in NORTH_STAR, the roadmap, the README and the skill's standing rules. An accepted analogy is an idea with both accounts as premises, or later a `concept` with `exemplifies` links.
- The roadmap gains "Waiting on the owner": 29 decisions (D1-D29) grouped by when they're needed and ranked by how strongly they're recommended, each saying what it is, why it matters and what it implies. Task 1 now depends on the agent chosen in D7, and task 15 points at D6.
- Documentation only. No runtime, schema, dependency or library change.

### 2026-10-06 - Ideas, a real invent preset, gap suggestions and decision points

Why: the owner made invention the top priority and then decided how the library should hold invented ideas. They worried about ideas misguiding the library, so ideas got their own lane with walls the engine enforces. The rest came from the same research round: a real `invent` preset, test results recorded from the owner's own tools, gaps the library can suggest, the guide changes the research supported, and decision points on procedures, which the owner has always wanted from being taught by an expert. Built on the `claude/know-fu-invention` branch.

- New record family `idea`, written only by the new `kb_idea` tool (actions `propose`, `plan`, `result`, `park`, `unpark`, `revise`, `list`, `show`, `export`). An idea holds a statement, its premises (library accounts or passages), a kill test, a pass rule, a status, optional separate originality and feasibility ratings, its parents and its results. Publish refuses any other record that references an idea, and job proposals can't contain one. Recall shows ideas only for `invent`; every other read path, the link map and the search index leave them out. Only an idea with a decisive result can parent another. Status must match the results, apart from `dormant`.
- Results come from the owner's own tools: tool, version, optional data window, outcome, trial count, metrics and a note. A result is judged by a pass rule published in an earlier revision, results are append-only, and a failure says whether the idea or the test was at fault (only the first refutes). Once an idea has results, its statement, kill test, pass rule and premises are fixed. A changed premise marks the idea pending; ingestion never has to reassess ideas, and any later revision moves the premises to their current revisions and names them. `export` writes `exports/ideas/ideas-<timestamp>.json` (`know-fu-ideas-1`).
- `invent` recall now adds a slate: ideas on file (refuted ones with their reason), bridges into other topics by links and by abstract facet wording, and loose ends. Each loaded account shows its abstract purpose and mechanism. Bridges need the new `cross_domain:true`; with `domains` set and `cross_domain` off, invent stays inside those topics. The slate gets room only when it has something to show.
- `kb_brief` lists up to three computed gap suggestions under each topic's recorded questions (an unweighed challenge, an account others build on resting on one source, a mechanism or procedure with no stated limits), and a line counting ideas. `investigate` recall lists the same signals for the accounts it loaded. New module `gaps.ts`.
- Procedure notes accept `decisions` (cue, decision, two to five options, check, cited page, and `stated: false` for choices the source skips), stored as `extensions.decision_points`. `teach` and `apply` recall show them as a tree.
- Schemas: `idea` added to the record family enum and payloads in the record and proposal schemas; `decision_points` added to the extensions in the record, proposal and reading schemas. Record schema stays 1.1.0. An older engine rejects either, so roll engine and plugin forward together.
- Guides: the retrieval guide documents every preset (budget, what it ranks up, what it adds) and a new "Inventing" section with counter-framing, generating past the obvious, separate ratings and kill tests. A new ideas guide covers the lane, testing and export. The notes guide adds decision points. The ingestion guide turns sources' open problems into question notes, records missing foundations when an advanced book arrives first, sends candidate inventions to the report instead of the library, and builds lessons around two compared examples. `kb_read` serves the new `ideas` guide.
- Measured on the frozen three-paper library: every non-invent briefing identical to `main`; invent briefings within the same range with 0.8 fewer accounts on average; 89 tokens per idea shown; 200-225 tokens for a three-point decision tree; tool descriptions +273 tokens per session. See [VALIDATION.md](docs/VALIDATION.md).
- Docs: README, architecture (new Ideas section), lineage (a row per change with its research), NORTH_STAR, roadmap (tasks 20-25 built, task 26 to test whether invent helps, two new risks) and maintenance.
- Verification: 154 tests (151 passed, 3 Python conversion tests skipped on this machine), build, formatting and package check.

### 2026-10-06 - Functional facets restored in kb_write

Why: the owner made invention the top priority. Research on how people and machines invent found that the weak step is finding a useful idea from another field, and that describing what something does (its purpose and mechanism) in domain-free words is what makes that possible. The record schema already had a `functional_facets` field for this, but the 1.2.0 note format dropped the way to write it, so no record in the acceptance library had any.

- `kb_write` notes accept a `facets` block. New `mechanism` and `procedure` notes must give at least one `purpose` and one `mechanism`, each with `text` in the source's terms and an `abstract` wording in domain-free words. `preconditions`, `failure_modes` and `evaluation_method` are optional. The engine checks lengths (30 words for text, 15 for an abstract) and that the abstract doesn't repeat the text. Revisions inherit facets, and a reaffirmation doesn't need them.
- The facet entries gain an optional `abstract` field in the record, proposal and reading schemas. Record schema stays 1.1.0; an older engine rejects a record that carries `abstract`, so roll engine and plugin forward together.
- A revision that only adds or edits facets is no longer treated as a change of meaning: it doesn't reopen dependents, clear pending flags, create reweave targets or make a primer stale. A reaffirmation that changes nothing still counts, as before.
- `kb_brief` notes how many mechanism and procedure accounts in a domain still lack facets.
- The notes guide explains how to write facets, with worked wordings; the ingestion guide points to it; the guide's own complete example now carries facets.
- Measured before release: 247-352 output tokens per procedure record, 14-20% more authored text across the acceptance library, about 720 more guide tokens per ingestion session, and no change at all to `kb_recall` output. See [VALIDATION.md](docs/VALIDATION.md).
- Recorded the owner's 6 October decisions in [NORTH_STAR.md](docs/NORTH_STAR.md) and [ROADMAP.md](docs/ROADMAP.md), and the research this change rests on in [lineage](plugin/docs/lineage.md).
- Verification: 145 tests (142 passed, 3 Python conversion tests skipped on this machine), build, formatting and package check.

### 2026-10-06 - Repairs from an independent implementation audit

Why: an independent review of commit `754329d` found twelve defects, each with a reproduction script, while all 131 existing tests passed. Every finding reproduced on this branch, so all twelve are fixed, and each reproduction is now a regression test that fails on the old code and passes on the new.

- F01, purge: a purge now also deletes earlier revisions that rest on the purged material, even when the account's current revision is independent and survives. The plan lists them in a new optional `affected_history` field, the deletion ledger blocks them by exact revision (`blocked_refs`), and reads, restores and new exports refuse them.
- F02, reliance: whether an account can be relied on is now a fixed-point calculation shared by recall and progressive reading, so a dependency cycle created by a later revision can no longer hide withdrawn support.
- F03 and F07, guards: recall now takes its guards from the same resolver as progressive reading. The premises of what it loads, their conditions, qualifications and current judgments, are packed or listed whatever the rank, graph setting or budget. That includes qualifications published after a pinned release. Premises that only repeat a boundary the loaded accounts already show stay out.
- F04, checking: a check receipt now records a digest of what was staged. Publication refuses if staging changed since (`CHECK_STALE`), and a proposal after the check sends the job back to the check stage.
- F05, impact: retargeting or removing a relationship or judgment now flags the account it used to point at, not just the new one.
- F06, notes: a note that cites or uses another note in the same batch inherits its sources, in any order, so source-restricted recall finds it. The "high from thin support" check counts those inherited families too.
- F08, brief: a primer is called "current" only when it's within its validity dates, has no structured condition and isn't pending reassessment, and its boundary is shown.
- F09, recovery: after an interrupted publication, a corrected revision with the same number now publishes. Leftover files are removed only after proving no committed release includes that revision.
- F10, evaluation: grading refuses an original whose bytes no longer match the source record's hash.
- F11, budget: `budget.used` is now the whole delivered briefing (the packing figure moves to `budget.packed`). Packing costs each account by its rendered block, optional lists are trimmed to fit, and a briefing over budget says so. The packing reserve dropped from 12% to 5%, so briefings land at 89-100% of budget.
- F12, wiki edits: `wiki_edit` finds an edit kept in an older view, or takes `view_release`, and reports which revision the edit was made against.
- Not changed: the `braces` advisory reached through QMD's file-matching dependencies. Know Fu passes only generated paths, and npm's suggested forced QMD downgrade would break the current API. It's tracked in the roadmap.
- Effect on recall size: on the ten frozen cases, briefings now carry roughly 5-10% less material than the ones blind-tested on 5 October, because the earlier figures undercounted. The blind result was not rerun. See [VALIDATION.md](docs/VALIDATION.md).
- Verification: 143 tests (140 passed, 3 Python conversion tests skipped on this machine), build, formatting and package check with 14 schema copies. The lifecycle-plan schema gains an optional field; record schema stays 1.1.0. An older engine ignores `blocked_refs` in the ledger, so reading a revision purged this way gives it a missing-file error instead of a clear "purged" refusal; roll engine and plugin forward together.

### 2026-10-05 - Docs in a conversational voice

Why: the owner read the plain rewrite below and found it a little dull and robotic next to the audit report and the chat explanations it was based on. The docs were rewritten again in that voice: conversational, specific, with a view where a choice was made and a little personality.

- Rewrote the README, AGENTS.md, north star, roadmap, maintenance, implementation, acceptance and performance docs, the lessons, the architecture, lineage and three setup docs, the plugin, contract and asset READMEs, and the skill with its ingestion, notes, retrieval, operations, books and video guides. Facts, numbers and links are unchanged. Roadmap tasks are now numbered subheadings, and the setup guide's two graph deployments have their own subheadings.
- AGENTS.md and MAINTENANCE.md now describe this voice for future doc work, and say it isn't the owner's personal writing voice.
- Past change log entries and earlier validation records are unchanged.
- Documentation only. No runtime, schema, dependency or library change.

### 2026-10-05 - `kb_connect`, assessments that get used, and plainer docs

Why: connecting distant ideas is what the project is for, and recall found connected accounts without ever showing the path. Assessment fields existed on every record, but all 235 revisions in the acceptance library were `not_assessed`, because the guide discouraged them and nothing read them. The owner approved building `kb_connect`, keeping FalkorDB as an optional view, and a plan for assessments, and asked for a plainer documentation style.

- Added `kb_connect`. With `from` and `to`, it returns up to `paths` (default 3, at most 8) of the strongest chains of recorded links within `max_hops` (default 4, at most 6). Each hop names the link in its direction, such as "qualifies" or "is a prerequisite for", with the reason written for it. With `from` alone, it lists ideas two or more hops away, ideas in other topics first as possible bridges. `from` and `to` take a record id, `id@revision` or a few words. The search is best-first over simple paths, costs each hop by its link weight plus a penalty for passing through highly connected hubs, stops after 60,000 expansions, and applies the same scope, withdrawal and pinned-release rules as recall. It runs in process; FalkorDB is not needed.
- The recall index now keeps a label in each direction and the rationale for every link, which `kb_connect` prints.
- Recall shows assessed levels on each account's identity line, with an `Assessed:` line giving the basis and reason. Where a challenge link or a judgment joins two accounts, both sides appear on one "Side by side" line with their levels, the kind of support behind the evidence level, and their count of independent sources, followed by a note that a level never settles a conflict. `kb_brief` does the same for live disagreements. Levels never change ranking; a test checks the order is identical with and without them.
- Added an optional `basis` to evidence assessments in the record, proposal and reading schemas: `review_of_studies`, `controlled_comparison`, `measured_observation`, `worked_case`, `reasoned_argument`, `bare_assertion` or `our_inference`. `kb_write` now refuses a level without a reason, an evidence level without a basis, and `high` from a worked case, a bare assertion or an inference unless at least two independent source families stand behind the note. A revision keeps any dimension it doesn't mention.
- The notes, ingestion, books and retrieval guides now say when an assessment is worth making and how to read levels in a conflict. The skill and retrieval guide describe `kb_connect`, including that a chain is a lead and not a causal argument.
- The basis and the side-by-side display came from a review of how eight tools in the lineage score confidence. Two further ideas from it are roadmap tasks 17 and 18. The review's findings are summarized in [lineage](plugin/docs/lineage.md).
- Rewrote the README, AGENTS.md, the north star, roadmap, maintenance, implementation, acceptance and performance docs, the lessons, the architecture, lineage and setup docs, the plugin and contract READMEs, and the operations, books and video guides in the plainer style. Facts were kept; past change log entries and earlier validation records stay as written. Recorded the owner's later 5 October decisions in [NORTH_STAR.md](docs/NORTH_STAR.md) and updated [ROADMAP.md](docs/ROADMAP.md): tasks 3 and 4 are built, their remaining real-library checks moved into task 2, and nothing waits on the owner except the go-ahead to install.
- Measured `kb_connect` on the acceptance library copy: 146 ms for the first call including the index build, then 1-9 ms. See [PERFORMANCE.md](docs/PERFORMANCE.md) and [VALIDATION.md](docs/VALIDATION.md).
- Verification: 131 tests (128 passed, 3 Python conversion tests skipped on this machine), TypeScript build, formatting and package check with 14 schema copies. Record schema stays 1.1.0 and `basis` is optional, so existing libraries need no migration. An older engine rejects a record that carries `basis`, so roll the engine and plugin forward together, and refresh the installed plugin to load `kb_connect`.

### 2026-10-05 - Version 1.2.0: budgeted recall, session briefs, filed answers and note authoring

Why: answers cost 55,000-80,000 input tokens through the packet route and more through progressive reading, while the whole synthesized understanding of the three-paper acceptance library is about 11,000 tokens of prose. Retrieval was expanding knowledge instead of compressing it. Ingestion also spent most of its output on bookkeeping: hand-written proposal JSON, page text copied into passages, and every unit id listed in three receipts.

- Added `kb_recall`: one call returns a Markdown briefing packed to a token budget. Ranking fuses in-process BM25, the QMD semantic index (run automatically only when keywords look weak) and personalized PageRank over typed relationships, structural references and citations. Qualifying and challenging accounts, qualifying passages and current judgments are packed with what they qualify; conceptual prerequisites and a foundations-first reading order are added for explain and teach. Sources carry page labels, an independent-source count and verified quotes. Whatever does not fit is listed rather than cut. The scope, withdrawal, pinned-release and pending-reassessment rules match the canonical reading view.
- Added `kb_brief`: a session-start orientation per domain with the current primer (flagged stale when accounts in its domain were published or revised in a later release), the most connected ideas, live disagreements, questions ranked by impact and effort, and what recent ingestion reports added.
- Added `kb_file`: publishes a worked answer as a cited synthesis or lesson. It pins the exact revisions it cites, ranks at 0.9 of an equally relevant primary account, and becomes pending reassessment when any cited revision changes. `dry_run` previews it.
- Added `kb_write`: Markdown notes with short frontmatter compile into normal proposals. Cited unit ids become located passages built from the extraction (reusing an existing passage for the same unit); `links` become relationship records; slugs resolve within and across batches of a job; a `revises` note inherits every field it omits, so a reaffirmation is one line with a reason. Ungrounded notes are rejected.
- Added the optional `extensions.citations` record field. Each quote must appear in the cited passage (typography- and whitespace-folded match), checked at staging and publication; a failed quote returns the closest source wording.
- Added `coverage_all` to job receipts, which marks every remaining unit of the current stage with one status instead of listing each id.
- MCP responses for jobs now render compactly (stage, instruction, coverage counts, the first 40 pending units, reweave targets). A 121-unit job response fell from 117,069 to 3,633 characters. `detail:"full"` returns the raw JSON; the API and CLI are unchanged.
- The audit journal appends one entry per event and rebuilds fully only when it is out of step, instead of rereading every event file on each write. Reindexing removes view folders of older releases, keeping any folder that holds an unimported wiki edit.
- Rewrote the skill and its ingestion and retrieval guides around these tools, and added a notes guide. Packet and progressive retrieval remain available for comparison.
- Added [ROADMAP.md](docs/ROADMAP.md) with the task list, open decisions and failure modes to watch, and recorded the owner's 5 October decisions in [NORTH_STAR.md](docs/NORTH_STAR.md): 1.2.0 is the line going forward, and a Claude Code adapter follows once the system is judged finished.
- Added `yaml` 2.9.0 as a direct dependency; it was already installed through QMD at the same version, so the lockfile tree is unchanged.
- Measured on a copy of the three-paper acceptance library with the ten frozen 2026-10-04 cases: recall briefings of 5,800-11,900 estimated tokens against 52,000-80,000 for the packet route, in about 10 ms per call with semantic search skipped as unnecessary. In a blind comparison on those cases recall passed 10 of 10 and the packet 9 of 10, with no decisive failures and rubric points of 74 and 75 out of 80; details and limits are in [VALIDATION.md](docs/VALIDATION.md).
- Verification: 125 tests (122 passed, 3 Python conversion tests skipped on this machine), TypeScript build and package check. Record schema stays 1.1.0; the citations field is optional, so existing corpora need no migration. An older 1.1.0 engine rejects a record that carries citations, so roll the engine and plugin forward together. Refresh the installed plugin to load the new tools.

### 2026-10-04 — Version 1.1.0: connected reading and cumulative understanding

- Implemented summary-led wiki/topic navigation, authored navigation metadata, summary/body search identities and the versioned progressive reading interface. Complete accounts, batches, sections, exact support and mandatory material context remain available; optional graph exploration is separate from qualification checks.
- Added compact MCP presentation without shortening explanatory bodies, and corrected passage-body ranking and the distinction between assessment targets and conceptual prerequisites. The established packet route remains available; the default-adoption decision follows the measured acceptance criteria rather than response size alone.
- Added workflow-version-2 reweaving, including impact from new or revised material relationships, revision-backed reassessment decisions, stale-decision rejection and recoverable understanding-change reports. Rebasing preserves unfinished source stages and reopens later reassessment.
- Added version-3 interactive evaluations through a constrained native Codex MCP reader, immutable run/resume checks, runtime-bound isolation receipts, explicit grader-source authorization, complete reading traces, separate quality dimensions and honest reporting of cumulative token overruns.
- Documented the approved north star, acceptance contract, component responsibilities, reading guidance and cumulative-ingestion workflow. Existing source identities and the production binding are preserved; this release does not authorize a historical corpus migration or a new service.
- Validation and rollout evidence are recorded in [VALIDATION.md](docs/VALIDATION.md); total reading-cost boundaries are in [PERFORMANCE.md](docs/PERFORMANCE.md). Private source corpora, cases, raw runs and installation backups remain excluded from Git.
- Verification: 107 tests passed without skips; build, formatting, 14 packaged schema copies and live installed MCP checks passed. The source/graph/search/image and recovered-publication paths were checked in an isolated three-source library. The production binding and its empty published state were preserved.

### 2026-10-02 — Product intent and implementation plan

- Added a [north star and implementation plan](docs/NORTH_STAR.md), reconstructed from the original design conversations and checked against later accepted decisions, current runtime behavior and primary research references.
- Described the remaining work on summary-led navigation, selective reading, cumulative reweaving, teaching/application/invention and interactive capability evaluation. Proposed changes remain unimplemented and subject to plan review.
- Linked the document from contributor instructions and README so future work can recover the purpose without relying on a conversation summary. Private conversation evidence remains outside this repository.
- Documentation-only update. No runtime, schema, installed-plugin, corpus, binding or dependency change.
- Validation: package check passed (11 schema copies, valid example, 54 plugin links); all 38 local links across the new documents and edited entry points resolve; `git diff --check` passed. This verifies the documentation package, not the proposed behavior.

### 2026-10-01 — Representative technical-paper pilot

- Completed a supervised end-to-end pilot on a complete 30-page public paper in an isolated library. Verified preserved bytes, original-page reading, coverage accounting, publication, real MCP image delivery and live FalkorDB/QMD retrieval.
- Recorded parser omissions and separately qualified source inconsistencies. All six frozen-release application checks passed: five cases designed after publication and one disclosed regression. The coordinator verified decisive answers against original images and arithmetic.
- Documented the limits: one full-library condition, large answer inputs, no independent blind case designer, no equal-budget comparison and no claim of graph superiority or unattended migration readiness. See [validation](docs/VALIDATION.md) and [lessons](LESSONS.md).
- Documentation-only update; no engine/schema/plugin change, production ingestion or migration. Private pilot evidence remains outside Git.

### 2026-10-01 — Version 1.0.2: audit repairs and complementary PDF extraction

- Repaired all twelve reproduced audit groups: committed-only historical visibility, lifecycle-preserving edits, old-owner checks, current lifecycle/maintenance permissions, PDF page ownership, judgment/date/direction semantics, frozen structured evaluations, initial-registration recovery and EPUB visual readability.
- Implemented the approved PDF policy: technical (default), prose and forced-OCR profiles; complementary Poppler output, retained Docling JSON/Markdown/settings, original-page images and honest approximate ranges for ambiguous multi-page items. Formula enrichment stays off. Added pinned resvg-js 2.6.2 for SVG previews, with original assets retained; BMP/GIF previews are PNGs too. The PDF path also avoids Windows Poppler long-path file creation failures.
- Streamed original-file hashing and preservation, and reused verified source snapshots within requested frame/page batches. Existing performance measurements remain dated; no new throughput claim.
- Retained the original README/documentation style. Updated the book/retrieval/operations guides, architecture, setup dependencies, lineage, performance boundaries, validation and engineering lessons. The alternate README draft was not adopted.
- Validation: 80 automated tests with none skipped on the development installation, including the three Python provenance assertions; real technical/prose/forced-OCR PDF conversions, EPUB image reads, TypeScript build, formatting and package/release checks. Full-source fidelity, fresh-machine setup and an equal-budget graph comparison remain separate checks.
- Record schema stays 1.1.0; new evaluation manifests use version 2, with legacy reports preserved. No production migration, storage move, paid transcription or new hosted service. Refresh the installed plugin/server to load the release.

### 2026-09-30 - Public repository and documentation voice

- Made the repository public at the owner's request. Reviewed all three existing commits and scanned their 201 distinct blobs for private paths and common credential patterns. The scan found no matches. Research files, comparison outputs and credentials remain outside the release.
- Added the owner's writing preference to the contributor and maintenance instructions. Use `my-writing-style` when available, keep technical claims accurate, and keep the private skill out of the repository. A replacement README is a local draft awaiting review.
- Documented a targeted PDF comparison. The current Docling route can lose table structure, omit formula text and mix text from different pages. AI image transcription also introduced a wording error. Existing visual-review requirements remain necessary. No parser has been replaced.
- Validation: package and staged-release checks. Documentation impact: README visibility, contributor instructions, maintenance, validation and lessons. No runtime, dependency, schema or corpus changes. Migration remains a plan for review.

### 2026-09-29 — Version 1.0.1: faster verified retrieval and real-source acceptance

- Added bounded reuse of verified canonical contents and request-scoped deduplication. Mutable access/deletion controls are reread and compared before returning; file identity/timestamp changes trigger revalidation. Existing scope, revision, withdrawal and purge behavior is retained.
- Batched FalkorDB projection writes, verified node/edge counts and retained the final readiness marker. Added failure tests so an incomplete rebuild cannot report readiness.
- Switched repeated QMD lookups to a reusable local worker using the official SDK. Database/model handles close between requests; reindex, purge, timeout and crash terminate stale workers. Fixed QMD URL suffix mapping that previously discarded indexed hits while fallback answers hid the defect.
- Fixed document-conversion JSON output under Windows legacy console encodings. Applied pinned Prettier 3.9.9 to handwritten engine/test files and added format/check commands. Engine-version receipts now come from package metadata instead of repeated literals.
- Measured unchanged canonical packets and live graph parity at 25/250/1,000 records, plus separate lexical/CPU-semantic search timings. Ran a public NIST technical-source acceptance in an isolated corpus; detailed scope and outcomes belong in the validation report, not a blanket mastery claim.
- Corrected a mistaken source-reader note and evaluator rubric that had penalized correct table readings and prompted an incorrect test-library revision. Retained original answers and failed evaluation history, regraded against the original image and restored the correct knowledge. No production knowledge was affected.
- Validation: 54 automated tests, TypeScript build, formatting and release/package checks; see [validation](docs/VALIDATION.md) and [performance](docs/PERFORMANCE.md). Schema remains 1.1.0. No corpus migration, production research import, storage move, added hosted service or paid transcription.
- Documentation impact: README, architecture, validation, performance, maintenance, lineage tooling note and engineering lessons updated. Refresh the installed plugin and start a fresh host session to load the rebuilt engine.

### 2026-09-29 — README animation and attribution

- Replaced the incorrect scene still with the owner's supplied knowledge-upload GIF, centred below the title at an 800-pixel requested width (2× the original). Preserved the animation bytes and updated image provenance.
- Standardized current repository attribution to **ste-bah**. Updated the bundled lineage reference and recorded the lesson that a named component substitution must be explained explicitly during design review.
- Validation: byte-for-byte GIF hash comparison, package/manifest validation and staged release checks. No runtime code, research schema, dependencies or library data changed; no migration required.

## 2026-09-29 — Private repository baseline and configurable setup

- Packaged the engine, Codex adapter, formal contracts, configuration examples and synthetic tests together. Real libraries, runtime credentials, private conversations and historical acceptance material are excluded.
- Added the GitHub landing README and subtitle-free Neo still, with separate image provenance. Added the design lineage crediting **ste-bah**, distinguishing influences from actual dependencies and clarifying that no Memory Graph fork is bundled.
- Added an AI-assisted setup interview and decision matrix. Setup must ask where code, canonical knowledge, runtime/ledger, graph persistence and backups should live. Documented Docker/external FalkorDB, native/WSL FFmpeg and local versus hosted transcription without presenting unbuilt adapters as available.
- Added `KB_STATE_DIR`, `KB_MEDIA_RUNTIME`, `KB_WSL_DISTRO` and an external FalkorDB connection mode. Existing installations keep their original paths and WSL defaults when overrides are absent. No existing library/ledger was moved.
- Added a machine-local MCP configuration generator that records explicit path/media choices and refuses overwrite. Its output is excluded from Git.
- Bundled the synthetic Lumen fixture instead of depending on a private sibling research directory. Added setup/media/state contract checks; 39 automated tests passed and TypeScript built successfully. Live external-server and release-package checks are recorded in `docs/VALIDATION.md`.
- Added `AGENTS.md`, a maintenance/doc-impact map, lessons and a staged-release check so future changes carry their explanation and documentation with them.

Docs: [setup](plugin/docs/setup-ai.md), [choices](plugin/docs/setup-choices.md), [lineage](plugin/docs/lineage.md), [maintenance](docs/MAINTENANCE.md).

## Earlier local build — summarized, not reconstructed commit history

The initial build established immutable originals, source locators, rich research records, canonical publication, FalkorDB/QMD/wiki projections, scoped retrieval, lifecycle operations and evaluation. Later local work renamed the adapter to Know Fu and integrated the book/video workflows. The package documentation follow-up added schema/layout/setup references. These predate the first Git commit; private development transcripts and acceptance artifacts are not part of the repository.
