import { crawlSiteAsync } from "./crawl.js";
import { writeJSONReport } from "./report.js";

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 1) {
    console.error("Please provide a website URL to crawl.");
    process.exit(1);
  }
  if (args.length > 3) {
    console.error(
      "Usage: npm run start <URL> [maxConcurrency] [maxPages]",
    );
    process.exit(1);
  }
  const baseURL = args[0];
  const maxConcurrency = args[1] ? parseInt(args[1], 10) : 5;
  const maxPages = args[2] ? parseInt(args[2], 10) : 100;
  if (Number.isNaN(maxConcurrency) || Number.isNaN(maxPages)) {
    console.error("maxConcurrency and maxPages must be numbers.");
    process.exit(1);
  }
  console.log(`Starting crawl of ${baseURL}`);
  const pages = await crawlSiteAsync(baseURL, maxConcurrency, maxPages);
  console.log("Finished crawling.");
  const firstPage = Object.values(pages)[0];
  if (firstPage) {
    console.log(
      `First page record: ${firstPage["url"]} - ${firstPage["heading"]}`,
    );
  }
  writeJSONReport(pages, "report.json");
  process.exit(0);
}

main();
