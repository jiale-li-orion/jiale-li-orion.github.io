# Orion

Bilingual personal site for [Jiale Li](https://jiale-li-orion.github.io/). The default route is English. The same pages are available under `/zh/`. Every article has its own static URL.

## Architecture

```mermaid
flowchart TD
  S[Local Studio] -->|Save| C[Private content repository]
  S -->|Unsaved overlay| V[Local preview build]
  C --> V
  V --> L[Loopback preview including drafts]
  C -->|Published items| P[Public build]
  A[Astro templates and browser modules] --> V
  A --> P
  P --> B[Check routes, media and search]
  B --> D[Generated docs on main]
  D --> G[GitHub Pages]
```

### Module boundaries

```mermaid
flowchart TD
  Catalog[Volumes, templates and figure definitions] --> Studio[Studio controls]
  Studio -->|Save| Docs[Private bilingual blocks]
  Catalog --> Codec[Decode and validate]
  Docs --> Codec
  Codec --> Filter[Publication filter and chronology]
  Filter --> Pages[Shelf, profile, timeline and RSS]
  Filter --> Compose[Ordered parts and headings]
  Compose --> Text[Search index]
  Compose --> Body[Article body]
  Body --> View[Registered static figure views]
  Pages --> View
  View --> Runtime[Per-instance browser behavior]
```

| Owner | Responsibility | Boundary |
| --- | --- | --- |
| [Catalog](src/content-engine/catalog.mjs) and [document codec](src/content-engine/document.mjs) | Volumes, templates, validation, old Markdown import and round trips | No page markup or browser listeners |
| [Studio](studio/admin.js) and [local service](scripts/studio.mjs) | Form fields from the catalog, ordering, preview and review | No separate article renderer |
| [Content](src/content-engine/content.mjs) and [chronology](src/content-engine/chronology.mjs) | Visibility, language fallback, dates, URL inventory | No article-specific display rules |
| [Composition](src/content-engine/compose.mjs) and [markup](src/content-engine/markup.mjs) | Convert a language's blocks into ordered parts, headings and side notes | Neither slug nor title selects a component |
| [Article](src/reading/Article.astro) and [body](src/reading/DocumentBody.astro) | Arrange the page and render typed parts | No parsing or patching assembled HTML |
| [Library](src/library/Library.astro), [Book](src/library/Book.astro), [Profile](src/profile/Profile.astro) | Identity, latest entries, covers, biography and timeline | Only filtered data reaches public routes |
| [Figure registry](src/contracts/figures.mjs), [view resolver](src/graphics/Figure.astro) and [runtime](src/graphics/figures/runtime.js) | Allowed types, numeric parameters, static views, mount and cleanup | No executable code or module paths in a manuscript |
| [Reader](src/reading/reader.js), [controls](src/reading/ReaderTools.astro) and [styles](src/reading/reader.css) | Typography, outline, focus, progress and note disclosure | No experiment calculations |
| [Navigation](src/scene/interface.js), [header](src/scene/Header.astro) and [search](src/scene/search.js) | Route swaps, scroll restoration, shortcuts and discovery | No widget selectors or widget state |
| [Timeline](src/knowledge/timeline.mjs) | Filter and sort events against visible paths | No filesystem or page rendering |
| [Motion](src/motion/transition.js) and [reading position](src/reading/position.js) | Capture and restore layout across page swaps | No router listeners |
| [Frames](src/runtime/frames.js) and [instances](src/runtime/instances.js) | Visibility, frame pacing, per-instance state and disposal | No figure imports |
| [Publication](scripts/publish.mjs) and [checks](scripts/check.mjs) | Confirm reviewed input, verify artifacts and sync repositories | Preview and drafts stay local |

#### Adding or moving a figure

Use the Studio block palette to add a figure. Its position in the language's block list determines placement. The figure title and optional section heading are separate. A text block owns its side note. A table owns its caption. Changing the article URL, title or section order never selects an illustration.

Each figure has a type, stable ID, empty text field and optional caption and parameters. Each language requires unique instance IDs. Studio can copy a figure from the other language with the same ID and a separate localized caption. The browser preserves interaction across language changes for matching IDs, types and parameters. The copy is independent after insertion. The playback simulator computes timing from its own inputs. Changing these does not edit prose or table cells.

To implement a new figure, add its descriptor to [the registry](src/contracts/figures.mjs) and create a directory with the same key under `src/graphics/figures/`. Provide a scoped `View.astro` and a `mount.js` default export accepting the root, per-instance state and translator. Return a cleanup function. Keep calculations in a pure model shared by both targets. See [playback](src/graphics/figures/playback) and [space](src/graphics/figures/space). The renderer discovers local modules at build time. Studio exposes only registered figures.

The Astro router swaps server-rendered pages. Before each swap the browser saves the reading anchor and releases the old canvas observers. After each load it mounts the reader, search and animation as needed. The animation slows for reduced motion and sleeps while off screen. Search loads the public index on demand. No public server or database is required.

To check a change, run `node --test tests/*.test.mjs` and `npm run build`. Serve `dist/` locally. Open a book, enter an article, use the contents menu, switch languages while reading and return. Check both phone and desktop layouts.

## What lives here

- `src/` contains the Astro templates, CSS, procedural artwork, Markdown renderer, RSS and search endpoints.
- `studio/` and `scripts/` implement an on-demand local editor and the build and publish checks.
- `docs/` contains only generated public output. GitHub Pages serves this directory from main with Jekyll disabled.
- `content/` is a separately cloned private repository ignored by this repository. It contains site.yml, timeline.yml, work and notes in Markdown, and media. Never put drafts or private assets in public/ or docs/.

## Local use

A public checkout can be viewed with `python3 -m http.server 8080 --bind 127.0.0.1 --directory docs`. Rebuilding requires the private content checkout (or compatible files), Node 26, `npm ci` and `npm run build`. The owner uses Git and authenticated GitHub CLI for publishing. The two expected remotes are pinned in scripts/publish.mjs.

Run `./orion start` from the repo to open the editor in your default browser. Use `./orion serve` without a browser, `./orion status` to check it or `./orion stop` to end it. Both endpoints bind only to 127.0.0.1. The editor uses port 4322. Port 4321 serves the latest local preview with drafts. Do not proxy, port-forward or expose either endpoint.

## Publishing

Open Studio to change public profile fields, publications, article blocks, figures and timeline entries. Content stays in the private repository. The editor serializes the files for you. A new article starts as a draft. Choose a research question, engineering project, technical note, experiment log or essay. The three volumes stay visible even when a section is empty. Each language has its own sections. If a translation has no body, the other language is shown. URLs stay stable when a title changes.

Preview builds the actual site with a temporary overlay for the unsaved document. It includes drafts. Saving only changes the local working copy. Review saves, builds the public tree, checks internal links and shows the scope and source diff. Confirming pushes private content first and then commits and pushes generated docs. Previously published files remain in Git history. Public media are copied verbatim. Strip sensitive metadata before upload.

## Engine conventions

- Studio shares the template and figure catalogs with the build. The codec and renderer have separate entry points. Tests run with `node --test tests/*.test.mjs`.
- New bodies are sequences of typed blocks in .md files. A JSON header in an HTML comment precedes each block, followed by its text. Body languages are separated by a standalone `<!-- zh -->` line. Use the form to keep this syntax out of the writing process. Markdown is opt-in. HTML is disabled in Markdown, and KaTeX runs without trusted commands.
- Old Markdown is imported in memory. Recognized sections, simple references, lists, equations and tables become form fields. Complex Markdown stays editable as Markdown. Reading or previewing an old document never rewrites the source.
- Search, RSS, listings, article pages and timeline references all use the filtered collection in src/content-engine/content.mjs. The title and body can each fall back to the available language. Timeline entries pointing to unpublished items stay hidden on the public build. site.yml and unlinked timeline entries have no draft state.
- Site and content changes are separate Git commits. Engine changes must be checked and committed before using the studio to deploy. The editor never stages engine changes. If a push succeeds but deployment fails, inspect the GitHub Pages build log.

The editor is intended for a trusted single-user computer. It checks the loopback host, origin and session token, and rejects writes based on old file hashes. It does not protect against other processes on the same machine. No browser credentials or cloud editor service are required.

The publishing client can mirror a single UTC commit over the GitHub Git Data API. It verifies the exact tree and commit hashes before a non-forced ref update. Conventional Git push handles other commit formats. A remote advance stops publishing for reconciliation.
