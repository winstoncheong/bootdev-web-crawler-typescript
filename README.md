# Build a Web Scraper in TypeScript

A Boot.dev guided project: a command-line web crawler that maps the
internal links of a website and writes a JSON report of every page it
finds — its URL, heading, first paragraph, outgoing links, and images.

Built with TypeScript, Node.js, JSDOM (HTML parsing), Vitest (tests),
and p-limit (bounded concurrency).

## Setup

Requires Node.js 22.15.0 (see `.nvmrc`; `nvm use` or `mise install`):

```sh
npm install
```

## Usage

```sh
npm run start <URL> [maxConcurrency] [maxPages]
```

For example:

```sh
npm run start https://learnwebscraping.dev/practice/ecommerce/ 3 25
```

- `<URL>` — the page to start crawling from (only pages on the same
  host are followed)
- `maxConcurrency` — maximum simultaneous fetches (default 5)
- `maxPages` — maximum number of pages to visit (default 100)

The crawler prints each page as it visits it, and writes the results
to `report.json` in the current directory: a JSON array of page
objects (`url`, `heading`, `first_paragraph`, `outgoing_links`,
`image_urls`), sorted by URL.

## Tests

```sh
npm run test
```

## Course outline

This repo is a from-scratch redo of Boot.dev's
[Build a Web Scraper in TypeScript](https://www.boot.dev/courses/build-web-scraper-typescript)
guided project (14 lessons, 4 chapters). Odd-numbered chapters build
the pieces; the last lesson of each chapter is a quiz or a submission
to a public repository.

### Ch. 1 — Setup: the individual pieces

| Lesson | What it adds | Where it lives |
|---|---|---|
| Welcome | Node.js 22.15.0 via nvm/mise (`.nvmrc`) | `.nvmrc` |
| TypeScript Setup | npm project, `tsx`, `tsconfig.json`, `src/index.ts`, `.gitignore` | `package.json`, `tsconfig.json` |
| Normalize URLs | `normalizeURL()` — strips protocol/trailing slash so the "same page" compares equal; first Vitest tests | `src/crawl.ts`, `src/crawl.test.ts` |
| Extract Page Content | `getHeadingFromHTML()` (h1 → h2 fallback), `getFirstParagraphFromHTML()` (`<main>`-first) via JSDOM | `src/crawl.ts` |
| Extract Links and Images | `getURLsFromHTML()` / `getImagesFromHTML()` — resolve relative URLs against the page URL | `src/crawl.ts` |
| Structure Page Data | `extractPageData()` + the `ExtractedPageData` shape (`url`, `heading`, `first_paragraph`, `outgoing_links`, `image_urls`) | `src/crawl.ts` |

### Ch. 2 — Crawling: sequential recursion

| Lesson | What it adds |
|---|---|
| Main | CLI argument handling in `src/index.ts` (exactly one base URL) |
| Get HTML | `getHTML()` — `fetch` with a `BootCrawler/1.0` user-agent, error/non-HTML guards |
| Adding Recursion *(quiz)* | `crawlPage()` recurses over every same-host link it finds, counting visits in a `Record<string, number>` |

### Ch. 3 — Concurrency: parallel crawling with limits

| Lesson | What it adds |
|---|---|
| Concurrency *(quiz)* | `ConcurrentCrawler` class + `p-limit`: fetches run through a limiter, children crawl via `Promise.all`. `crawlSiteAsync()` is the entry point |
| Max Pages | `maxPages` / `shouldStop` / `visited` / `allTasks` fields; max concurrency and page cap become CLI arguments (`npm run start <URL> <maxConcurrency> <maxPages>`) |

### Ch. 4 — Reporting: real page data out

| Lesson | What it adds |
|---|---|
| Collecting Page Data | `pages` becomes `Record<string, ExtractedPageData>`: each visited page stores its extracted data, and recursion follows `outgoing_links` |
| JSON Report | `src/report.ts` — `writeJSONReport()` sorts pages by URL and writes `report.json` (2-space JSON) |
| Submit the Link to Your Repository! | This public repo, submitted on the lesson page |

### How the final code is organized

The finished code keeps only the end state of each refactor (the
standalone recursive crawler from Ch. 2 was replaced by the class in
Ch. 3):

- `src/crawl.ts` — pure helpers (`normalizeURL`, the JSDOM extractors,
  `extractPageData`) plus `ConcurrentCrawler`/`crawlSiteAsync`.
  `ConcurrentCrawler` owns the crawl state: `baseURL`, the pages
  record, the p-limit limiter, the `visited` set, the `allTasks` set
  of in-flight promises, and the `maxPages`/`shouldStop` circuit
  breaker.
- `src/report.ts` — JSON report writing.
- `src/index.ts` — CLI entry point: parses
  `npm run start <URL> [maxConcurrency] [maxPages]`, runs the crawl,
  prints the first page record, and writes `report.json`.
- `src/crawl.test.ts`, `src/report.test.ts` — Vitest unit tests
  (≥3 cases per function, per the course assignments).

Data flow: `index.ts` → `crawlSiteAsync()` → `ConcurrentCrawler.crawlPage()`
(fetch → `extractPageData()` → store in `pages` → recurse concurrently
over `outgoing_links`, bounded by the limiter and page cap) →
`writeJSONReport()`.

Performance note: `extractPageData()` parses the page with a single
JSDOM instance and queries that one document for the heading,
paragraph, links, and images. (The course's lesson-by-lesson
composition — calling the four individual helpers, each constructing
its own JSDOM — costs ~55ms per parse in synchronous event-loop-blocking
work; a single parse cuts the crawl time on the practice ecommerce
site from ~23s to ~7s at concurrency 5. The helpers remain exported
with their original behavior for the unit tests.)

## Credits

Boot.dev guided project “Build a Web Scraper in TypeScript”.
