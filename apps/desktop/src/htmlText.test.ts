import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { htmlToText } from "./htmlText";
import { readWords } from "./vocabularyFile";

describe("formatted text as plain text", () => {
  it("says where a link leads, unless its words do", () => {
    const link = (address: string, said: string) =>
      htmlToText(`See <a class="x" href='${address}'>${said}</a>.`);
    assert.equal(
      link("https://example.com/a?b=1&amp;c", "the <b>page</b>"),
      "See the page (https://example.com/a?b=1&c).",
    );
    assert.equal(
      link("https://example.com", "https://example.com"),
      "See https://example.com.",
    );
    assert.equal(
      link("mailto:ada@example.com", "ada@example.com"),
      "See ada@example.com.",
    );
    // Not an address that anybody could follow.
    assert.equal(link("javascript:void(0)", "here"), "See here.");
    assert.equal(htmlToText('<a href="https://example.com">open'), "open");
    assert.equal(htmlToText("no</a> link"), "no link");
  });

  it("keeps the lines and the lists, and nothing that is not shown", () => {
    assert.equal(
      htmlToText(
        '<style>p { color: red }</style><h1>To do</h1>\r\n  <ol><li class="a">one\r\n   more</li><li>two</li></ol><!-- <p>no</p> --><p>End</p>',
      ),
      "To do\n\n- one more\n- two\nEnd",
    );
  });

  it("stays fast with a file that was made to take long", () => {
    const long = 300_000;
    const hostile = [
      '<a href="x">',
      "<a ",
      '<a href="',
      "<li ",
      "<!-",
      "<!--",
      "<script ",
      "</a>",
      "&lt",
      " ",
      "\n ",
    ].map((part) => `a${part.repeat(Math.ceil(long / part.length))}b</p>`);
    const before = performance.now();
    for (const text of hostile) htmlToText(text);
    // Tables of words take the same way in.
    readWords(`a${'"'.repeat(long)}b`);
    readWords(`a${" ".repeat(long)}b`);
    // Minutes when one of them reads the rest again at each place.
    assert.ok(performance.now() - before < 5000);
  });
});
