import { describe, expect, test } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { writeJSONReport } from "./report.js";
import type { ExtractedPageData } from "./crawl.js";

function page(url: string, heading: string): ExtractedPageData {
  return {
    url,
    heading,
    first_paragraph: "",
    outgoing_links: [],
    image_urls: [],
  };
}

describe("writeJSONReport", () => {
  test("writes a sorted JSON array to the given filename", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "report-test-"));
    const filename = path.join(dir, "report.json");
    writeJSONReport(
      {
        "b.com": page("https://b.com/", "B Title"),
        "a.com": page("https://a.com/", "A Title"),
      },
      filename,
    );
    const written = JSON.parse(fs.readFileSync(filename, "utf8"));
    expect(written.map((p: ExtractedPageData) => p.url)).toEqual([
      "https://a.com/",
      "https://b.com/",
    ]);
    expect(written[0].heading).toEqual("A Title");
  });
});
