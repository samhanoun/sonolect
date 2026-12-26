import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tidyHtml } from "./looseHtml";

describe("a chapter that is not quite XML", () => {
  it("keeps its text and its paragraphs", () => {
    const text = "<p>Un <b>mot</b>, <i>puis</i> un autre.<p>Fin &amp; suite";
    assert.equal(tidyHtml(text), "<p>Un mot, puis un autre.<p>Fin &amp; suite");
  });

  it("keeps only the attributes that are read", () => {
    assert.equal(
      tidyHtml(
        `<a class=x HREF='c.html#n"1' epub:type="noteref" id=n style="a>b" hidden>1</a>`,
      ),
      '<a href="c.html#n&quot;1" type="noteref" id="n" hidden="">1</a>',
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
