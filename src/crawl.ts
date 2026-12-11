import { JSDOM } from "jsdom";
import pLimit from "p-limit";

export function normalizeURL(urlString: string): string {
  const parsedURL = new URL(urlString);
  const hostPath = `${parsedURL.host}${parsedURL.pathname}`;
  return hostPath.replace(/\/+$/, "");
}

export function getHeadingFromHTML(html: string): string {
  const dom = new JSDOM(html);
  const heading =
    dom.window.document.querySelector("h1") ??
    dom.window.document.querySelector("h2");
  return heading?.textContent?.trim() ?? "";
}

export function getFirstParagraphFromHTML(html: string): string {
  const dom = new JSDOM(html);
  const document = dom.window.document;
  const paragraph =
    document.querySelector("main p") ?? document.querySelector("p");
  return paragraph?.textContent?.trim() ?? "";
}

function resolveURLs(rawURLs: (string | null)[], baseURL: string): string[] {
  const urls: string[] = [];
  for (const rawURL of rawURLs) {
    if (!rawURL) continue;
    try {
      urls.push(new URL(rawURL, baseURL).toString());
    } catch {
      // Skip invalid URLs
    }
  }
  return urls;
}

export function getURLsFromHTML(html: string, baseURL: string): string[] {
  const dom = new JSDOM(html);
  const anchors = dom.window.document.querySelectorAll("a");
  const rawURLs = Array.from(anchors).map((anchor) =>
    anchor.getAttribute("href"),
  );
  return resolveURLs(rawURLs, baseURL);
}

export function getImagesFromHTML(html: string, baseURL: string): string[] {
  const dom = new JSDOM(html);
  const images = dom.window.document.querySelectorAll("img");
  const rawURLs = Array.from(images).map((image) =>
    image.getAttribute("src"),
  );
  return resolveURLs(rawURLs, baseURL);
}

export class ConcurrentCrawler {
  private baseURL: string;
  private pages: Record<string, ExtractedPageData>;
  private limit: ReturnType<typeof pLimit>;
  private maxPages: number;
  private shouldStop: boolean;
  private allTasks: Set<Promise<void>>;
  private visited: Set<string>;

  constructor(
    baseURL: string,
    maxConcurrency = 5,
    maxPages: number = Number.POSITIVE_INFINITY,
  ) {
    this.baseURL = baseURL;
    this.pages = {};
    this.limit = pLimit(maxConcurrency);
    this.maxPages = maxPages;
    this.shouldStop = false;
    this.allTasks = new Set();
    this.visited = new Set();
  }

  private addPageVisit(normalizedURL: string): boolean {
    if (this.shouldStop) {
      return false;
    }
    if (this.visited.has(normalizedURL)) {
      return false;
    }
    if (this.visited.size >= this.maxPages) {
      this.shouldStop = true;
      console.log("Reached maximum number of pages to crawl.");
      return false;
    }
    this.visited.add(normalizedURL);
    return true;
  }

  private async getHTML(currentURL: string): Promise<string> {
    return await this.limit(async () => {
      try {
        const res = await fetch(currentURL, {
          headers: { "User-Agent": "BootCrawler/1.0" },
        });
        if (res.status >= 400) {
          console.error(
            `HTTP error fetching ${currentURL}: ${res.status} ${res.statusText}`,
          );
          return "";
        }
        const contentType = res.headers.get("content-type") ?? "";
        if (!contentType.includes("text/html")) {
          console.error(
            `Non-HTML content fetching ${currentURL}: content-type is ${contentType || "(missing)"}`,
          );
          return "";
        }
        return await res.text();
      } catch (err) {
        console.error(
          `Error fetching ${currentURL}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return "";
      }
    });
  }

  private async crawlPage(currentURL: string): Promise<void> {
    if (this.shouldStop) {
      return;
    }
    let baseHostname: string;
    let currentHostname: string;
    try {
      baseHostname = new URL(this.baseURL).hostname;
      currentHostname = new URL(currentURL).hostname;
    } catch {
      return;
    }
    if (baseHostname !== currentHostname) {
      return;
    }

    const normalizedURL = normalizeURL(currentURL);
    if (!this.addPageVisit(normalizedURL)) {
      return;
    }

    console.log(`Actively crawling: ${currentURL}`);
    const html = await this.getHTML(currentURL);
    if (!html) {
      return;
    }

    const data = extractPageData(html, currentURL);
    this.pages[normalizedURL] = data;
    const nextURLs = data.outgoing_links;
    const tasks: Promise<void>[] = [];
    for (const nextURL of nextURLs) {
      const task = this.crawlPage(nextURL);
      this.allTasks.add(task);
      void task.finally(() => {
        this.allTasks.delete(task);
      });
      tasks.push(task);
    }
    await Promise.all(tasks);
  }

  async crawl(): Promise<Record<string, ExtractedPageData>> {
    await this.crawlPage(this.baseURL);
    while (this.allTasks.size > 0) {
      await Promise.all([...this.allTasks]);
    }
    return this.pages;
  }
}

export async function crawlSiteAsync(
  baseURL: string,
  maxConcurrency = 5,
  maxPages: number = Number.POSITIVE_INFINITY,
): Promise<Record<string, ExtractedPageData>> {
  const crawler = new ConcurrentCrawler(baseURL, maxConcurrency, maxPages);
  return await crawler.crawl();
}

export interface ExtractedPageData {
  url: string;
  heading: string;
  first_paragraph: string;
  outgoing_links: string[];
  image_urls: string[];
}

export function extractPageData(
  html: string,
  pageURL: string,
): ExtractedPageData {
  // Parse the document once and query it for everything. JSDOM
  // construction dominates the cost (~50ms/page), so reusing a single
  // parse here is ~4x faster than calling the individual helpers.
  const dom = new JSDOM(html);
  const document = dom.window.document;

  const headingElement =
    document.querySelector("h1") ?? document.querySelector("h2");
  const paragraphElement =
    document.querySelector("main p") ?? document.querySelector("p");

  const anchors = document.querySelectorAll("a");
  const outgoingLinks = resolveURLs(
    Array.from(anchors).map((anchor) => anchor.getAttribute("href")),
    pageURL,
  );

  const images = document.querySelectorAll("img");
  const imageURLs = resolveURLs(
    Array.from(images).map((image) => image.getAttribute("src")),
    pageURL,
  );

  return {
    url: pageURL,
    heading: headingElement?.textContent?.trim() ?? "",
    first_paragraph: paragraphElement?.textContent?.trim() ?? "",
    outgoing_links: outgoingLinks,
    image_urls: imageURLs,
  };
}
