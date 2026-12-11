import { describe, expect, test } from "vitest";
import {
  normalizeURL,
  getHeadingFromHTML,
  getFirstParagraphFromHTML,
  getURLsFromHTML,
  getImagesFromHTML,
  extractPageData,
} from "./crawl.js";

describe("normalizeURL", () => {
  test("strips https protocol", () => {
    expect(normalizeURL("https://www.boot.dev/blog/path")).toBe(
      "www.boot.dev/blog/path",
    );
  });

  test("strips http protocol", () => {
    expect(normalizeURL("http://www.boot.dev/blog/path")).toBe(
      "www.boot.dev/blog/path",
    );
  });

  test("strips trailing slash", () => {
    expect(normalizeURL("https://www.boot.dev/blog/path/")).toBe(
      "www.boot.dev/blog/path",
    );
  });

  test("strips protocol and trailing slash together", () => {
    expect(normalizeURL("http://www.boot.dev/blog/path/")).toBe(
      "www.boot.dev/blog/path",
    );
  });

  test("root path normalizes to just the host", () => {
    expect(normalizeURL("https://www.boot.dev/")).toBe("www.boot.dev");
    expect(normalizeURL("https://www.boot.dev")).toBe("www.boot.dev");
  });

  test("normalizes uppercase host", () => {
    expect(normalizeURL("https://WWW.BOOT.DEV/Blog/Path/")).toBe(
      "www.boot.dev/Blog/Path",
    );
  });

  test("strips query string and fragment", () => {
    expect(normalizeURL("https://www.boot.dev/blog/path?page=2#top")).toBe(
      "www.boot.dev/blog/path",
    );
  });
});

describe("getHeadingFromHTML", () => {
  test("extracts h1 text", () => {
    const inputBody = `<html><body><h1>Test Title</h1></body></html>`;
    expect(getHeadingFromHTML(inputBody)).toEqual("Test Title");
  });

  test("falls back to h2 when no h1", () => {
    const inputBody = `<html><body><h2>Fallback Title</h2></body></html>`;
    expect(getHeadingFromHTML(inputBody)).toEqual("Fallback Title");
  });

  test("prefers h1 over h2", () => {
    const inputBody = `<html><body><h2>Second</h2><h1>First</h1></body></html>`;
    expect(getHeadingFromHTML(inputBody)).toEqual("First");
  });

  test("returns empty string when no heading found", () => {
    const inputBody = `<html><body><p>Just a paragraph</p></body></html>`;
    expect(getHeadingFromHTML(inputBody)).toEqual("");
  });
});

describe("getFirstParagraphFromHTML", () => {
  test("extracts first paragraph", () => {
    const inputBody = `<html><body><p>First paragraph.</p><p>Second.</p></body></html>`;
    expect(getFirstParagraphFromHTML(inputBody)).toEqual("First paragraph.");
  });

  test("prefers paragraph inside main", () => {
    const inputBody = `
      <html><body>
        <p>Outside paragraph.</p>
        <main>
          <p>Main paragraph.</p>
        </main>
      </body></html>`;
    expect(getFirstParagraphFromHTML(inputBody)).toEqual("Main paragraph.");
  });

  test("falls back to first paragraph when no main", () => {
    const inputBody = `<html><body><div><p>Nested paragraph.</p></div></body></html>`;
    expect(getFirstParagraphFromHTML(inputBody)).toEqual("Nested paragraph.");
  });

  test("returns empty string when no paragraph found", () => {
    const inputBody = `<html><body><h1>Title only</h1></body></html>`;
    expect(getFirstParagraphFromHTML(inputBody)).toEqual("");
  });
});

describe("getURLsFromHTML", () => {
  test("converts relative URLs to absolute", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `<html><body><a href="/path/one"><span>Boot.dev</span></a></body></html>`;
    expect(getURLsFromHTML(inputBody, inputURL)).toEqual([
      "https://crawler-test.com/path/one",
    ]);
  });

  test("finds all anchor tags", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `<html><body>
      <a href="/one">One</a>
      <a href="https://other.com/two">Two</a>
      <a href="/three">Three</a>
    </body></html>`;
    expect(getURLsFromHTML(inputBody, inputURL)).toEqual([
      "https://crawler-test.com/one",
      "https://other.com/two",
      "https://crawler-test.com/three",
    ]);
  });

  test("skips anchors without href", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `<html><body><a name="anchor">No href</a><a href="/real">Real</a></body></html>`;
    expect(getURLsFromHTML(inputBody, inputURL)).toEqual([
      "https://crawler-test.com/real",
    ]);
  });

  test("returns empty list when no anchors", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `<html><body><p>No links</p></body></html>`;
    expect(getURLsFromHTML(inputBody, inputURL)).toEqual([]);
  });
});

describe("getImagesFromHTML", () => {
  test("converts relative URLs to absolute", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `<html><body><img src="/logo.png" alt="Logo"></body></html>`;
    expect(getImagesFromHTML(inputBody, inputURL)).toEqual([
      "https://crawler-test.com/logo.png",
    ]);
  });

  test("finds all images", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `<html><body>
      <img src="/a.jpg" alt="A">
      <img src="https://other.com/b.jpg" alt="B">
    </body></html>`;
    expect(getImagesFromHTML(inputBody, inputURL)).toEqual([
      "https://crawler-test.com/a.jpg",
      "https://other.com/b.jpg",
    ]);
  });

  test("skips images without src", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `<html><body><img alt="Missing src"><img src="/ok.png" alt="OK"></body></html>`;
    expect(getImagesFromHTML(inputBody, inputURL)).toEqual([
      "https://crawler-test.com/ok.png",
    ]);
  });

  test("returns empty list when no images", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `<html><body><p>No images</p></body></html>`;
    expect(getImagesFromHTML(inputBody, inputURL)).toEqual([]);
  });
});

describe("extractPageData", () => {
  test("extracts all fields from a basic page", () => {
    const inputURL = "https://crawler-test.com";
    const inputBody = `
      <html><body>
        <h1>Test Title</h1>
        <p>This is the first paragraph.</p>
        <a href="/link1">Link 1</a>
        <img src="/image1.jpg" alt="Image 1">
      </body></html>
    `;
    expect(extractPageData(inputBody, inputURL)).toEqual({
      url: "https://crawler-test.com",
      heading: "Test Title",
      first_paragraph: "This is the first paragraph.",
      outgoing_links: ["https://crawler-test.com/link1"],
      image_urls: ["https://crawler-test.com/image1.jpg"],
    });
  });

  test("uses fallbacks for missing elements", () => {
    const inputURL = "https://crawler-test.com/page";
    const inputBody = `<html><body><h2>Sub Title</h2><p>Only paragraph.</p></body></html>`;
    expect(extractPageData(inputBody, inputURL)).toEqual({
      url: "https://crawler-test.com/page",
      heading: "Sub Title",
      first_paragraph: "Only paragraph.",
      outgoing_links: [],
      image_urls: [],
    });
  });

  test("handles a page with no extractable content", () => {
    const inputURL = "https://crawler-test.com/blank";
    const inputBody = `<html><body></body></html>`;
    expect(extractPageData(inputBody, inputURL)).toEqual({
      url: "https://crawler-test.com/blank",
      heading: "",
      first_paragraph: "",
      outgoing_links: [],
      image_urls: [],
    });
  });

  test("resolves relative links against the page URL", () => {
    const inputURL = "https://crawler-test.com/blog/post";
    const inputBody = `<html><body>
      <h1>Post</h1><p>Text.</p>
      <a href="../about">About</a>
      <img src="images/pic.png" alt="Pic">
    </body></html>`;
    const data = extractPageData(inputBody, inputURL);
    expect(data.outgoing_links).toEqual(["https://crawler-test.com/about"]);
    expect(data.image_urls).toEqual([
      "https://crawler-test.com/blog/images/pic.png",
    ]);
  });
});
