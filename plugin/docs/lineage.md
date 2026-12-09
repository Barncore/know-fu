# Design lineage

[Overview](../../README.md) · [How it works](architecture.md)

Know Fu borrowed ideas from many places and depends on almost none of them. This page keeps three things apart: what the code runs on, where the ideas came from, and what the 0.6 design claims on the strength of research. An influence is not a dependency, and none of these systems is bundled or installed.

## What the code runs on

Node (22.18 or newer) with its built-in `node:sqlite`, and optional command-line tools, each found at runtime and each needed only for what it does: Poppler for PDFs, pandoc for EPUB, DOCX and HTML, FFmpeg for audio and video, yt-dlp for video links, and Tesseract for scanned PDF pages. It also calls two hosted models when they are configured: one for transcription and one for embeddings. No code was copied from the projects below.

## Where the ideas came from

| Influence | What Know Fu took | Where it stops |
|---|---|---|
| [Andrej Karpathy's LLM Wiki gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) | A body of synthesized knowledge that an LLM maintains, that improves as sources arrive, with immutable raw sources underneath | The origin of the whole approach. Know Fu adds the principles layer, the delta rule and a checker |
| [Ars Contexta, Reweave](https://github.com/agenticnotetaking/arscontexta) | A new source revisits the older explanations it affects | In 0.6 this is the note revised in place, and the five outcomes in the ingest guide |
| [nvk/llm-wiki](https://github.com/nvk/llm-wiki) | Raw is immutable; articles are synthesized, not copied; honest gaps; an activity log; indexes are a derived cache; frontmatter is structured data | Principles the owner picked out early. 0.6 follows all of them |
| [LLM Wiki v2 by rohitg00](https://gist.github.com/rohitg00/2067ab416f7bbe447c1977edaaa681e2) | Supersession with a reason, consolidation, an audit trail | Supersession is `status: retired` with a reason; the audit trail is git |
| Chi, Feltovich and Glaser (1981), "Categorization and representation of physics problems by experts and novices" | Experts sort problems by governing principle, novices by surface features | The reason the topic page is organized by principle |
| [Discourse Graphs](https://joelchan.me/assets/pdf/Discourse_Graphs_for_Augmented_Knowledge_Synthesis_What_and_Why.pdf) | Links among claims, evidence and questions that a reader can inspect | In 0.6 the links are written in the notes, with a verb and a reason, and there are no separate relationship records |
| [Memory Graph](https://github.com/memory-graph/memory-graph) and [ste-bah](https://github.com/ste-bah)'s fork | The idea that sparked the project: knowledge as connected nodes with typed relationships | Know Fu has never run Memory Graph. Since 0.6 it has no relationship records either; `kf_connect` walks the links in the files |
| [Archon](https://github.com/ste-bah/archon-cli) by ste-bah | Check quotes against the source text; return conflicts with the answer | The checker's quote rule, and recall's rule that a disputing note always travels with what it disputes |
| [Hindsight](https://github.com/hindsightai/hindsight) | Pack results in rank order to a token budget and say what didn't fit. A new fact that repeats what is already held is attached as a reference and adds no text | `kf_recall`'s budget. Since 0.14 a source that only restates is a citation under the entry it restates. Know Fu doesn't take the rest of that consolidation: there a newer statement replaces an older one, and here a disagreement between teachers stays a disagreement |
| [Scideator](https://arxiv.org/abs/2409.14634) | State a mechanism by what it does, so another field can recognize it | Principles are written that way; the invention moves in the use guide |
| Agent Skills (Anthropic) | A short body loaded first, references read on demand | The shape of a topic: the page, then notes, then sources |
| The owner's earlier book and video ingestion work | Exact locators, looking at the page when a figure matters, keeping what a speaker shows apart from what they assert | The ingest guide's rules for figures, tables and recordings |
| `fold.mjs` and `lost-check.mjs`, written by the ingest thread of a video course in the owner's library work, December 2026, and reused by a second course's closing pass | The shape of `cli.ts edit`: exact find-and-replace pairs that must each match once, nothing written while any pair fails, and a dry run unless `--write`. From `lost-check.mjs`, the check that every citation, quotation, link and picture a page held before is still in the text after, each looked up as plain text in the new version. Its first version paired quote marks again in the new text, and raised five false alarms when folded entries joined onto one line | `fold.mjs` also parsed evidence entries and folded one into another; `edit` knows nothing of entries, so a fold is written as pairs. The check catches a dropped citation and never a wrong grouping: on the fold that thread later undid by hand, both it and `edit` report nothing missing. Written anew; no code was copied |
| The line printers several ingest threads wrote in the same month (`lines.mjs`, `range.mjs`, `src.mjs`) | A read of several places in one call, across sources, with citations pasted as they appear on a page, and a word search over one teacher's transcripts | `read` shows the line a moment falls in with one either side, the window the checker holds a quotation to, where the printers showed only a line that starts at the exact second. Written anew |

## Research the 0.6 design leans on

Each row says how the finding was read. "Owner's research wiki" means the paper was read in full and graded in the owner's own wiki of AI research. "Subagent web read, 10 November 2026" means a research subagent read the page through a fetch tool and reported it; the quotes were not re-checked against the papers, so treat those rows as leads to verify before building on them further.

| Finding | Source | How it was read | What it supports |
|---|---|---|---|
| Skills that models wrote for themselves scored below having none; curated skills helped, most in fields that pretraining covers poorly; focused beat comprehensive | SkillsBench, [arXiv 2602.12670](https://arxiv.org/abs/2602.12670) | Owner's research wiki, grade B | The delta rule; small focused notes |
| LLM-written context files were neutral to slightly harmful and cost over 20% more; they helped only when the repository's own docs were removed | [arXiv 2602.11988](https://arxiv.org/abs/2602.11988) | Owner's research wiki, grade B | The delta rule |
| A strong model held steady under unrelated extra text and dropped with related text | A practitioner test on Claude Opus 5, in the owner's research wiki, grade C | Owner's research wiki | One note per idea, not many near-matching notes |
| A wiki an LLM compiled beat single-round retrieval at connecting findings across papers, at many times the query tokens; splitting the question closed most of the gap | [arXiv 2605.18490](https://arxiv.org/abs/2605.18490) | Subagent web read | Compiling across sources; sub-questions in recall |
| An agent using grep and file reads beat a strong embedding retriever on a research benchmark, degrading only past about 100,000 documents | [arXiv 2605.05242](https://arxiv.org/abs/2605.05242) | Subagent web read | Keyword search first; embeddings as an optional second channel, since the same study shows the advantage fading as a collection grows |
| Over a 709-page wiki, a capable agent never loaded the large index; a keyword-ranked tool returning page gists matched quality at 30% to 58% lower cost | [arXiv 2607.04576](https://arxiv.org/abs/2607.04576) | Subagent web read; an earlier version was read for the 1.1.0 plan on 2 October 2026 | Gists in recall; pinning loads principles, never the catalogue |
| Atomic propositions were the worst retrieval unit tested; coherent chunks won (weak reader model) | [arXiv 2606.00881](https://arxiv.org/abs/2606.00881) | Subagent web read | The note as the unit |
| Wikis compiled without checking scored far below raw context; a refinement pass against probes recovered most of the loss (weak model) | [arXiv 2605.07068](https://arxiv.org/abs/2605.07068) | Subagent web read | The probe check stage |
| Two people who ran LLM-maintained wikis for six months: stale reference sections, duplicate pages, orphans and dead links, no locking between writers; both kept an immutable raw layer | Practitioner posts (August and May 2026) | Subagent web read | The checker's duplicate, link and drift rules; the write lock |

What the research doesn't show: no 2026 study tests a principles page against the same notes without one, and none compares a typed graph with prose links on a strong model at matched cost. Those parts of the design rest on the reasoning in [the rebuild record](../../docs/REBUILD.md) and on Know Fu's own comparison there.

## Left out on purpose

- **A graph database, typed relationship records and a reranker.** See [how it works](architecture.md#why-there-is-no-graph-database). Embeddings are an optional second channel over the compiled layer, not a required part.
- **`analogous_to` links.** An analogy worth keeping is an idea, with both notes as its premises (owner's decision, 6 October 2026).
- **Confidence scores.** A number invites false precision. A note carries its `basis`, a principle says which sources hold it and whether they state it, and prose says what kind of evidence a source rests on.
- **Automatic memory of sessions.** Know Fu holds what the owner chose to feed it. Operational and project memory belong in a separate tool.
