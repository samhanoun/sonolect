import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tidyHtml } from "./looseHtml";

describe("a chapter that is not quite XML", () => {
  it("keeps its text and its paragraphs", () => {
    const text = "<p>Un <b>mot</b>, <i>puis</i> un autre.<p>Fin &amp; suite";
    assert.equal(
      tidyHtml(text),
      "<p>Un mot, puis un autre.</p><p>Fin &amp; suite",
    );
  });

  it("keeps only the attributes that are read", () => {
    assert.equal(
      tidyHtml(
        `<a class=x HREF='c.html#n"1' epub:type="noteref" id=n style="a>b" hidden>1</a>`,
      ),
      `<a href='c.html#n"1' type="noteref" id="n" hidden="">1</a>`,
    );
  });

  it("keeps the first of two attributes, as a parser does", () => {
    assert.equal(tidyHtml("<p id=a id=b>x"), '<p id="a">x');
    // Nor does a prefix make another one of it.
    assert.equal(tidyHtml("<p a:id=a b:id=b C:ID=c>x"), '<p id="a">x');
  });

  it("drops a value that no link has", () => {
    // An open link comes back in every paragraph, with all it carries.
    assert.equal(
      tidyHtml(`<a id="${"n".repeat(1_000)}" href="#a">x`),
      '<a href="#a">x',
    );
  });

  it("keeps a tag of the look that is an anchor or a note", () => {
    assert.equal(
      tidyHtml(
        '<p><b id="a">Le <b>départ</b> tôt</b>, <i>puis</i><small role="doc-noteref">1</small>',
      ),
      '<p><span id="a">Le départ tôt</span>, puis<span role="doc-noteref">1</span>',
    );
  });

  it("closes each tag where a browser does", () => {
    for (const [text, tidy] of [
      [
        "<ul><li>a<li>b<ul><li>c</ul>d</ul>",
        "<ul><li>a</li><li>b<ul><li>c</li></ul>d</li></ul>",
      ],
      ["<p>a<div>b<p>c</div>d", "<p>a</p><div>b<p>c</p></div>d"],
      [
        "<table><tr><td>a<td>b<tr><td>c</table>d",
        "<table><tr><td>a</td><td>b</td></tr><tr><td>c</td></tr></table>d",
      ],
      [
        "<table><td><p>a<table><td>b</table>c</table>",
        "<table><td><p>a</p><table><td>b</td></table>c</td></table>",
      ],
      ["<h2>a<h2>b<p>c", "<h2>a</h2><h2>b<p>c"],
      ["<dl><dt>a<dd>b<dt>c</dl>", "<dl><dt>a</dt><dd>b</dd><dt>c</dt></dl>"],
      ["<ruby>a<rt>b</ruby>", "<ruby>a<rt>b</rt></ruby>"],
      // The end of what is around a paragraph does not end the paragraph.
      ["<b id=x><p>a</b> b</p>c", '<span id="x"><p>a b</p>c'],
      ["<p><a id=1>a<p><a id=2>b", '<p><a id="1">a</a></p><p><a id="2">b'],
      ["a</div></i>b", "ab"],
      ["<p>a<ul><li>b</ul>c</p>d", "<p>a</p><ul><li>b</li></ul>c</p>d"],
    ] as const)
      assert.equal(tidyHtml(text), tidy);
  });

  it("never holds many tags open", () => {
    for (const piece of [
      "<div>",
      "<span>",
      "<b id=1>",
      "<rt>x<rp>x",
      "<ul><li>",
      "<table><td>",
    ]) {
      let depth = 0;
      let deepest = 0;
      const tags = tidyHtml(piece.repeat(3_000)).matchAll(/<(\/?)(\w+)/g);
      for (const [, slash, name] of tags) {
        // A browser closes a paragraph where the next one starts.
        if (name !== "p") depth += slash ? -1 : 1;
        deepest = Math.max(deepest, depth);
      }
      assert.ok(deepest <= 400, `${piece}: ${deepest}`);
    }
    // What is too deep still starts a new paragraph.
    assert.match(
      tidyHtml(`${"<div>".repeat(500)}a</div>b<div>c`),
      /<p>a<\/p>b<p>c$/,
    );
    assert.equal(
      tidyHtml("<span>".repeat(3_000)).length,
      400 * "<span>".length,
    );
  });

  it("keeps the text of a CDATA section", () => {
    assert.equal(
      tidyHtml("<pre>a&nbsp;<![CDATA[if (a < b && c > d) {}]]></pre>b"),
      "<pre>a&nbsp;if (a &lt; b && c > d) {}</pre>b",
    );
  });

  it("knows a formula by any name", () => {
    assert.equal(
      tidyHtml("<p>a<m:math><m:mi>x</m:mi></m:math>b"),
      "<p>a<math><m:mi>x</m:mi></math>b",
    );
  });

  it("does not grow", () => {
    // Once six times as long, for its quotation marks.
    const quotes = `<p id='${'"'.repeat(990)}'>`.repeat(100);
    assert.ok(tidyHtml(quotes).length <= quotes.length * 1.1);
    assert.equal(tidyHtml(`<p id=a"b'c>x`), "<p>x");
  });

  it("closes what is empty", () => {
    assert.equal(tidyHtml("<p/>a<br/>b<hr />"), "<p></p>a<br>b<hr>");
    assert.equal(tidyHtml("<title/><p>Texte"), "<p>Texte");
  });

  it("leaves out what is no text of the chapter", () => {
    assert.equal(
      tidyHtml(
        "<!DOCTYPE html><!-- <p>non --><style>p > a {}</style><script>if (a<b) '<p>'</script ><title>T</title><p>Oui",
      ),
      "<p>Oui",
    );
  });

  it("keeps a sign that opens no tag", () => {
    assert.equal(
      tidyHtml("<p>2 < 3 et 4 > 1 <3"),
      "<p>2 &lt; 3 et 4 > 1 &lt;3",
    );
  });

  it("stops at a tag, a comment or a script that never ends", () => {
    assert.equal(tidyHtml('<p>a<p id="x'), "<p>a");
    assert.equal(tidyHtml("<p>a<p id"), "<p>a");
    assert.equal(tidyHtml("<p>a<!-- b"), "<p>a");
    assert.equal(tidyHtml("<p>a<script>b"), "<p>a");
  });

  it("takes a time that grows with the text only", () => {
    const started = performance.now();
    for (const piece of [
      "<",
      "<a ",
      "<a =",
      '<a "',
      "<!--",
      "</",
      "<p/",
      "<a b=",
    ])
      tidyHtml(piece.repeat(1_000_000));
    tidyHtml(`<a ${"b ".repeat(2_000_000)}>`);
    tidyHtml("<style>".repeat(500_000));
    assert.ok(performance.now() - started < 8_000);
  });
});
