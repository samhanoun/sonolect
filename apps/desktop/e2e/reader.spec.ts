import { expect, test, type Locator, type Page } from "@playwright/test";
import { makePdf } from "../src/reader/import/testing/makePdf";
import { makeZip } from "../src/reader/import/testing/makeZip";
import type { Block, Book, ReaderVoice } from "../src/reader/types";
import {
  installMockTauri,
  nativeCalls,
  releaseNative,
  systemVoice,
  type MockTauriCall,
} from "./support/mockTauri";
import { openPage, openSettings } from "./support/navigate";

const SENTENCES = [
  "The old house stood at the end of the lane.",
  "Nobody had lived there for years.",
  "Every evening a lamp was lit in the window.",
  "Who could it be?",
];

/** A paragraph of four sentences that says its own number. */
const paragraph = (number: number): Block => ({
  kind: "paragraph",
  text: `Paragraph ${number}. ${SENTENCES.join(" ")}`,
});

/** A book as the library keeps it, cut in chapters. */
function makeBook(
  id: string,
  title: string,
  paragraphs = 30,
  inChapter = 10,
): Book {
  const blocks = Array.from({ length: paragraphs }, (_, index): Block[] => {
    if (index % inChapter) return [paragraph(index + 1)];
    const text = `Chapter ${index / inChapter + 1}`;
    return [{ kind: "heading", level: 1, text }, paragraph(index + 1)];
  }).flat();
  const characters = blocks.reduce((sum, { text }) => sum + text.length, 0);
  return {
    id,
    title,
    author: "A. Writer",
    language: "en",
    format: "epub",
    characters,
    charactersRead: 0,
    chapters: Math.ceil(paragraphs / inChapter),
    createdAtMs: 1,
    openedAtMs: 1,
    position: { block: 0, offset: 0 },
    blocks,
    chapterList: blocks.flatMap(({ kind, text }, block) =>
      kind === "heading" ? [{ title: text, block }] : [],
    ),
    warnings: [],
  };
}

const naturalVoice = (
  name: string,
  language: string,
  installed = false,
): ReaderVoice => ({
  id: `natural:${language}:${name}`,
  name,
  language,
  engine: "natural",
  installed,
  downloadBytes: installed ? 0 : 227_000_000,
});

/** In a language that the two voices of the computer cannot read. */
function russianBook(): Book {
  const book = makeBook("ru", "Старый дом");
  book.language = "ru";
  for (const block of book.blocks)
    block.text = "Старый дом стоял в конце дороги. Там давно никто не жил.";
  return book;
}

/** Where the settings with the voices have names we know. */
const onWindows = (page: Page) =>
  page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
  );

const openReader = async (page: Page) => {
  await page.goto("/");
  await openPage(page, "speech");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Read aloud",
  );
};

/** The first PDF brings its whole engine with it: slow on a busy machine. */
const PDF_ENGINE = { timeout: 20_000 };

type MockOptions = NonNullable<Parameters<typeof installMockTauri>[2]>;

/** The library with these documents, then the first of them open. */
async function openBook(
  page: Page,
  book: Book,
  options: Omit<MockOptions, "reader"> &
    MockOptions["reader"] & { appTextSize?: string } = {},
) {
  const { voices, sentenceMs, failOn, appTextSize, ...others } =
    options as MockOptions &
      NonNullable<MockOptions["reader"]> & { appTextSize?: string };
  await installMockTauri(page, [], {
    ...others,
    reader: {
      books: [book],
      ...(voices && { voices }),
      ...(sentenceMs && { sentenceMs }),
      ...(failOn && { failOn }),
    },
  });
  // After the mock, which starts without any setting.
  if (appTextSize)
    await page.addInitScript(
      (size) => localStorage.setItem("sonolect.textSize", size),
      appTextSize,
    );
  await openReader(page);
  await page.getByRole("button", { name: `Start · ${book.title}` }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(book.title);
}

test("keeps its controls in view under a notice", async ({ page }) => {
  await onWindows(page);
  await openBook(page, makeBook("one", "The Lane"), {
    updateFailed: "99.0.0",
  });
  await expect(
    page.getByRole("region", { name: "Sonolect 99.0.0 was not installed" }),
  ).toBeVisible();
  await expect(page.locator(".reader-bar")).toBeInViewport({ ratio: 1 });
  const hidden = await page
    .locator(".studio-main")
    .evaluate((main) => main.scrollHeight - main.clientHeight);
  expect(hidden).toBe(0);
});

const chooseFile = (
  page: Page,
  name: string,
  content: string | Uint8Array | Buffer,
) =>
  page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "application/octet-stream",
    buffer: Buffer.from(content as Uint8Array),
  });

const text = (page: Page) =>
  page.getByRole("region", { name: "Text of the document" });
const spoken = (page: Page) => text(page).locator('[aria-current="true"]');
/** Looks at each picture: a short sentence is over before a second look. */
const untilSpoken = (page: Page, sentence: string) =>
  page.waitForFunction(
    (sentence) =>
      document.querySelector('.reader-text [aria-current="true"]')
        ?.textContent === sentence,
    sentence,
  );
const player = (page: Page) => page.getByRole("group", { name: "Reading" });
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const scrollTop = (page: Page) =>
  text(page).evaluate((element) => element.scrollTop);

/** Everything the page said to the native side so far. */
const everyCall = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __sonolectE2eNativeCalls: MockTauriCall[] })
        .__sonolectE2eNativeCalls,
  );

test.describe("the library of the reader", () => {
  test("pasted text is saved, opened and shown as plain text", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    let dialogs = 0;
    page.on("dialog", (dialog) => {
      dialogs += 1;
      void dialog.dismiss();
    });
    await openReader(page);
    await button(page, "Paste text").click();
    const field = page.getByLabel("Text to read");
    await expect(field).toBeFocused();
    const nasty =
      '<img src=x onerror="alert(1)"> is only text. So is <b>this</b> & <script>alert(2)</script>.';
    await field.fill(`${nasty}\n\nA second paragraph.`);
    await expect(page.getByText(/^\d+ characters$/)).toBeVisible();
    await page.getByLabel("Title (optional)").fill("<i>My text</i>");
    await button(page, "Open for reading").click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "<i>My text</i>",
    );
    await expect(text(page)).toContainText(nasty);
    await expect(text(page).locator("img, b, script, i")).toHaveCount(0);
    expect(dialogs).toBe(0);

    await button(page, "Documents").click();
    await expect(
      page.getByRole("heading", { name: "<i>My text</i>" }),
    ).toBeVisible();
  });

  test("a very long line can be pasted, in either direction", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await openReader(page);
    await button(page, "Paste text").click();
    const field = page.getByLabel("Text to read");
    await expect(field).toHaveAttribute("dir", "ltr");
    await field.fill("\u0645\u0631\u062d\u0628\u0627, Bonjour");
    await expect(field).toHaveAttribute("dir", "rtl");
    await field.fill("Bonjour, \u0645\u0631\u062d\u0628\u0627");
    await expect(field).toHaveAttribute("dir", "ltr");
    // With dir="auto" this took some 12 seconds, and 3 more for each key.
    const took = await field.evaluate(async (element) => {
      const { set } = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )!;
      const drawn = () =>
        new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      const start = performance.now();
      set!.call(element, "word ".repeat(400_000));
      element.dispatchEvent(new Event("input", { bubbles: true }));
      await drawn();
      return performance.now() - start;
    });
    expect(took).toBeLessThan(4_000);
    await expect(page.getByText("2,000,000 characters")).toBeVisible();
  });

  test("the button opens the files, and an EPUB comes with its chapters", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await openReader(page);
    const picker = page.waitForEvent("filechooser");
    await button(page, "Choose a file").click();
    const chapter = (title: string, body: string) =>
      `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body><h1>${title}</h1><p>${body}</p></body></html>`;
    const epub = makeZip({
      mimetype: { content: "application/epub+zip", stored: true },
      "META-INF/container.xml":
        '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
      "book.opf":
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>The Lane</dc:title><dc:creator>A. Writer</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
      "a.xhtml": chapter("The house", SENTENCES.join(" ")),
      "b.xhtml": chapter("The lamp", SENTENCES.join(" ")),
    });
    await (
      await picker
    ).setFiles({
      name: "lane.epub",
      mimeType: "application/epub+zip",
      buffer: Buffer.from(epub),
    });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "The Lane",
    );
    await expect(
      page.getByRole("banner").or(page.locator(".reader-header")),
    ).toContainText("A. Writer");
    const chapters = page.getByRole("navigation", { name: "Chapters" });
    await expect(chapters.getByRole("button")).toHaveText([
      /The house/,
      /The lamp/,
    ]);
  });

  test("an import shows what it does, and can be cancelled", async ({
    page,
  }) => {
    await installMockTauri(page, [], { hold: ["reader_save_book"] });
    await openReader(page);
    await chooseFile(page, "letter.txt", SENTENCES.join(" "));
    await expect(page.getByText("Adding it to your documents…")).toBeVisible();
    await expect(page.getByText("letter.txt")).toBeVisible();
    await expect(
      page.getByRole("progressbar", { name: "Adding it to your documents…" }),
    ).toBeVisible();
    await expect(button(page, "Choose a file")).toBeDisabled();
    await button(page, "Cancel").click();
    await expect(page.getByText("letter.txt")).toBeHidden();
    await expect(button(page, "Choose a file")).toBeEnabled();

    // What was already on its way is taken out again.
    await releaseNative(page, "reader_save_book");
    await expect
      .poll(async () => (await nativeCalls(page, "reader_delete_book")).length)
      .toBe(1);
    await expect(
      page.getByRole("heading", { name: "Open a book or a document" }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("each file that cannot be read has its own sentence", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await openReader(page);
    const alert = page.getByRole("alert");
    const oldWord = new Uint8Array(600);
    oldWord.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const files: [string, string | Uint8Array, RegExp][] = [
      ["empty.txt", "", /has no text to read\. Choose another one/],
      [
        "old.doc",
        oldWord,
        /\.doc\) are not supported\. Save the document as \.docx/,
      ],
      ["cut.epub", "PK\u0003\u0004 and no more", /damaged or incomplete/],
      ["cut.pdf", "%PDF-1.7 and no more", /damaged or incomplete/],
      ["scan.pdf", makePdf({ pages: [[], []] }), /contains images, not text/],
      ["photo.png", new Uint8Array([137, 80, 78, 71, 0, 0]), /kind of file/],
    ];
    for (const [name, content, sentence] of files) {
      await chooseFile(page, name, content);
      await expect(alert, name).toHaveText(sentence, PDF_ENGINE);
      await button(page, "Dismiss this message").click();
      await expect(alert).toHaveCount(0);
    }
    expect(await nativeCalls(page, "reader_save_book")).toHaveLength(0);
  });

  test("a protected PDF asks for its password, and keeps it nowhere", async ({
    page,
  }) => {
    await installMockTauri(page, []);
    await openReader(page);
    const locked = makePdf({
      pages: [[{ x: 40, y: 500, text: "The secret letter is here." }]],
      password: "lamp-and-lane",
    });
    await chooseFile(page, "locked.pdf", locked);
    const prompt = page.getByRole("dialog");
    await expect(prompt.getByRole("alert")).toHaveText(
      /protected by a password\. Enter it/,
      PDF_ENGINE,
    );
    const field = prompt.getByLabel("Password");
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute("type", "password");
    await field.fill("wrong");
    await page.keyboard.press("Enter");
    await expect(prompt.getByRole("alert")).toHaveText(
      /not the right password/,
      PDF_ENGINE,
    );
    await expect(field).toHaveValue("");
    await field.fill("lamp-and-lane");
    await prompt.getByRole("button", { name: "Open the file" }).click();
    await expect(text(page)).toContainText(
      "The secret letter is here.",
      PDF_ENGINE,
    );
    await expect(prompt).toHaveCount(0);

    const kept = await page.evaluate(() =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
    );
    const said = JSON.stringify(await everyCall(page));
    // The document did go to the library, without its password.
    expect(said).toContain("The secret letter is here.");
    expect(kept + said).not.toContain("lamp-and-lane");
  });

  test("giving up on the password leaves nothing behind", async ({ page }) => {
    await installMockTauri(page, []);
    await openReader(page);
    const locked = makePdf({
      pages: [[{ x: 40, y: 500, text: "The secret letter." }]],
      password: "lamp",
    });
    await chooseFile(page, "locked.pdf", locked);
    await expect(page.getByRole("dialog")).toBeVisible(PDF_ENGINE);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("documents are continued, renamed and deleted", async ({ page }) => {
    const book = makeBook("one", "The Lane");
    book.position = { block: 12, offset: 0 };
    book.charactersRead = Math.round(book.characters * 0.42);
    await installMockTauri(page, [], {
      reader: { books: [book, makeBook("two", "Another")] },
    });
    await openReader(page);
    const cards = page.getByRole("region", { name: "Your documents" });
    const card = cards.getByRole("listitem").filter({ hasText: "The Lane" });
    await expect(card).toContainText("42% read");
    await expect(card.getByRole("progressbar")).toHaveAttribute(
      "value",
      /^0\.42/,
    );

    await card.getByRole("button", { name: "Rename The Lane" }).click();
    const title = page.getByLabel("New title");
    await expect(title).toBeFocused();
    await title.fill("Not this one");
    await page.keyboard.press("Escape");
    await expect(card).toContainText("The Lane");
    const rename = card.getByRole("button", { name: "Rename The Lane" });
    await expect(rename).toBeFocused();
    await rename.click();
    await title.fill("The Long Lane");
    await page.keyboard.press("Enter");
    await expect(
      cards.getByRole("heading", { name: "The Long Lane" }),
    ).toBeVisible();

    // The question names the document. Saying no keeps it.
    const asked: string[] = [];
    page.once("dialog", (dialog) => {
      asked.push(dialog.message());
      void dialog.dismiss();
    });
    await button(page, "Delete Another").click();
    await expect(cards.getByRole("listitem")).toHaveCount(2);
    expect(asked[0]).toContain('"Another"');
    expect(asked[0]).toContain("original file is not touched");
    page.once("dialog", (dialog) => void dialog.accept());
    await button(page, "Delete Another").click();
    await expect(cards.getByRole("listitem")).toHaveCount(1);
    expect(await nativeCalls(page, "reader_delete_book")).toEqual([
      { command: "reader_delete_book", args: { id: "two" } },
    ]);

    await button(page, "Continue · The Long Lane").click();
    await expect(text(page).locator('[data-block="12"]')).toBeInViewport();
  });

  test("a full library and a lost document say so", async ({ page }) => {
    const book = makeBook("gone", "Gone");
    await installMockTauri(page, [], { reader: { books: [book] } });
    await openReader(page);
    await page.evaluate(() => {
      type Internals = {
        __TAURI_INTERNALS__: {
          invoke: (command: string, args: unknown) => Promise<unknown>;
        };
      };
      const { __TAURI_INTERNALS__: internals } = window as unknown as Internals;
      const { invoke } = internals;
      internals.invoke = (command, args) =>
        command === "reader_open_book"
          ? Promise.reject("This document is no longer in your library.")
          : command === "reader_save_book"
            ? Promise.reject(
                "Your library already has 500 documents: delete one before you add another.",
              )
            : invoke(command, args);
    });
    await button(page, "Start · Gone").click();
    await expect(page.getByRole("alert")).toHaveText(/no longer in your/);
    await button(page, "Paste text").click();
    await page.getByLabel("Text to read").fill("Some text.");
    await button(page, "Open for reading").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("alert")).toHaveText(/already has 500/);
    // The text is still there to be saved later.
    await expect(page.getByLabel("Text to read")).toHaveValue("Some text.");
    await expect(page.getByRole("alert")).toHaveCount(1);
  });
});

test.describe("reading a document", () => {
  test("the sentence being read is marked, and a click starts at another", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"), { sentenceMs: 700 });
    await button(page, "Play").click();
    await untilSpoken(page, "Chapter 1");
    await untilSpoken(page, "Paragraph 1.");
    await untilSpoken(page, SENTENCES[0]!);
    await button(page, "Pause").click();
    await expect(player(page)).toContainText("Paused");
    // Marked by more than its color.
    expect(
      await spoken(page).evaluate((element) => {
        const { backgroundColor, boxShadow } = getComputedStyle(element);
        return [backgroundColor !== "rgba(0, 0, 0, 0)", boxShadow !== "none"];
      }),
    ).toEqual([true, true]);

    const sentence = text(page)
      .locator('[data-block="2"]')
      .getByText(SENTENCES[2]!);
    await sentence.click();
    await untilSpoken(page, SENTENCES[2]!);
    await button(page, "Pause").click();
    await expect(player(page)).toContainText("Paused");
    await expect(text(page).locator('[data-block="2"]')).toContainText(
      (await spoken(page).textContent())!,
    );
    await button(page, "Next sentence").click();
    await button(page, "Next sentence").click();
    await expect(spoken(page)).not.toHaveText(SENTENCES[2]!);
    await expect(player(page)).toContainText("Paused");
  });

  test("a screen reader hears the state, and not each sentence", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"), { sentenceMs: 400 });
    await page.evaluate(() => {
      const heard: string[] = [];
      Object.assign(window, { heard });
      new MutationObserver((changes) => {
        for (const { target } of changes) {
          const element =
            target instanceof Element ? target : target.parentElement;
          const live = element?.closest(
            '[aria-live], [role="status"], [role="alert"]',
          );
          if (live) heard.push(live.textContent ?? "");
        }
      }).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    });
    await button(page, "Play").click();
    await untilSpoken(page, SENTENCES[2]!);
    await button(page, "Pause").click();
    await expect(player(page)).toContainText("Paused");
    const heard = await page.evaluate(
      () => (window as unknown as { heard: string[] }).heard,
    );
    expect(new Set(heard)).toEqual(
      new Set(["Preparing the voice…", "Playing", "Paused"]),
    );
  });

  test("the text goes along with the voice, until it is scrolled", async ({
    page,
  }) => {
    const book = makeBook("one", "The Lane");
    await openBook(page, book, { sentenceMs: 300 });
    await button(page, "Play").click();
    await expect
      .poll(() => scrollTop(page), { timeout: 15_000 })
      .toBeGreaterThan(50);
    await expect(spoken(page)).toBeInViewport();
    const back = button(page, "Back to the voice");
    await expect(back).toHaveCount(0);

    await text(page).hover();
    await page.mouse.wheel(0, 2_500);
    await expect(back).toBeVisible();
    // The voice goes on, and the text stays where it was put.
    await page.waitForTimeout(300);
    const there = await scrollTop(page);
    await page.waitForTimeout(1_200);
    expect(Math.abs((await scrollTop(page)) - there)).toBeLessThan(2);

    await back.click();
    await expect(spoken(page)).toBeInViewport();
    await expect(back).toHaveCount(0);

    // Or the voice comes to the text.
    await text(page).hover();
    await page.mouse.wheel(0, 2_500);
    await button(page, "Read from here").click();
    await expect(spoken(page)).toBeInViewport();
    expect(await scrollTop(page)).toBeGreaterThan(there - 700);
  });

  test("the wheel takes over from a scroll that is still running", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane", 60), {
      sentenceMs: 5_000,
    });
    const chapters = page.getByRole("navigation", { name: "Chapters" });
    await chapters.getByRole("button", { name: /Chapter 4/ }).click();
    await expect(spoken(page)).toHaveText("Chapter 4");
    await text(page).hover();
    await page.waitForTimeout(400);
    // The last sentence of the view: the text begins to move up, slowly.
    const from = await text(page).evaluate((view) => {
      const { bottom } = view.getBoundingClientRect();
      const last = [...view.querySelectorAll<HTMLElement>("[data-start]")]
        .filter(
          (sentence) => sentence.getBoundingClientRect().top < bottom - 30,
        )
        .at(-1)!;
      last.click();
      return view.scrollTop;
    });
    await page.mouse.wheel(0, -900);
    await expect.poll(() => scrollTop(page)).toBeLessThan(from - 500);
    await expect(button(page, "Back to the voice")).toBeVisible();
  });

  test("the keys work on the page, and never in a field", async ({ page }) => {
    await openBook(page, makeBook("one", "The Lane"), { sentenceMs: 5_000 });
    // No click first: the text has the focus when a document opens.
    await page.keyboard.press("ArrowRight");
    await expect(spoken(page)).toHaveText("Paragraph 1.");
    await page.keyboard.press("ArrowRight");
    await expect(spoken(page)).toHaveText(SENTENCES[0]!);
    await page.keyboard.press("ArrowLeft");
    await expect(spoken(page)).toHaveText("Paragraph 1.");
    await page.keyboard.press("Shift+ArrowRight");
    await expect(spoken(page)).toHaveText("Paragraph 2.");
    await page.keyboard.press("Control+ArrowRight");
    await expect(spoken(page)).toHaveText("Chapter 2");
    await expect(spoken(page)).toBeInViewport();
    await page.keyboard.press("Space");
    await expect(button(page, "Pause")).toBeVisible();
    await page.keyboard.press("Space");
    await expect(button(page, "Play")).toBeVisible();
    await page.keyboard.press(">");
    await expect(button(page, "Speed and volume, 1.1×")).toBeVisible();
    await page.keyboard.press("<");
    await expect(button(page, "Speed and volume, 1×")).toBeVisible();

    // From paragraph to paragraph, then Enter to read there.
    await page.keyboard.press("Control+ArrowDown");
    await page.keyboard.press("Control+ArrowDown");
    const focused = text(page).locator("[data-block] > :focus");
    await expect(focused).toContainText("Paragraph 12.");
    await expect(focused).toHaveAccessibleDescription(/Press Enter to read/);
    await page.keyboard.press("Enter");
    await expect(spoken(page)).toHaveText("Paragraph 12.");
    await page.keyboard.press("Space");
    await expect(button(page, "Play")).toBeVisible();

    // Space on a button presses that button, once.
    await button(page, "Next sentence").focus();
    await page.keyboard.press("Space");
    await expect(spoken(page)).toHaveText(SENTENCES[0]!);
    await expect(button(page, "Play")).toBeVisible();

    // In a field, the keys write.
    await button(page, /^Voice:/).click();
    await page.getByLabel("Language of this document").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("r");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(spoken(page)).toHaveText(SENTENCES[0]!);
    await page.getByRole("combobox", { name: "Processing mode" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(spoken(page)).toHaveText(SENTENCES[0]!);
    await expect(button(page, "Play")).toBeVisible();
  });

  test("the keys stop with the page of the reader", async ({ page }) => {
    await openBook(page, makeBook("one", "The Lane"), { sentenceMs: 5_000 });
    await button(page, "Play").click();
    await expect(player(page)).toContainText("Playing");
    await openPage(page, "transcribe");
    const editor = page.getByLabel("Transcript editor");
    await editor.fill("hello");
    await page.keyboard.press("Space");
    await expect(editor).toHaveValue("hello ");
    await page.getByRole("heading", { level: 1 }).click();
    await page.keyboard.press("Space");
    const mini = page.getByRole("region", { name: "Reading" });
    await expect(mini).toContainText("Playing");
  });

  test("chapters, the progress bar and the page move the voice", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"));
    const chapters = page.getByRole("navigation", { name: "Chapters" });
    await chapters.getByRole("button", { name: /Chapter 3/ }).click();
    await expect(spoken(page)).toHaveText("Chapter 3");
    await expect(spoken(page)).toBeInViewport();
    await expect(
      chapters.getByRole("button", { name: /Chapter 3/ }),
    ).toHaveAttribute("aria-current", "location");
    await expect(player(page)).toContainText("Chapter 3 of 3");

    const bar = page.getByRole("slider", { name: "Place in the document" });
    await bar.focus();
    await page.keyboard.press("Home");
    await expect(spoken(page)).toHaveText("Chapter 1");
    await expect(bar).toHaveAttribute("aria-valuetext", "0% read");
    await page.keyboard.press("End");
    await expect(text(page).locator('[data-block="32"]')).toBeInViewport();
  });

  test("the list of the chapters keeps the one being read in sight", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane", 600, 5));
    const list = page.getByRole("navigation", { name: "Chapters" });
    const box = (await list.getByRole("list").boundingBox())!;
    // One by one past the bottom of the list, then back past its top.
    const keys = [
      ...Array.from({ length: 40 }, () => "Control+ArrowRight"),
      ...Array.from({ length: 40 }, () => "Control+ArrowLeft"),
    ];
    for (const [at, key] of keys.entries()) {
      await page.keyboard.press(key);
      const number = at < 40 ? at + 2 : 80 - at;
      const row = list.locator('[aria-current="location"]');
      await expect(row).toHaveText(new RegExp(`Chapter ${number}$`));
      const { y, height } = (await row.boundingBox())!;
      expect(y, `Chapter ${number}`).toBeGreaterThanOrEqual(box.y - 1);
      expect(y + height, `Chapter ${number}`).toBeLessThanOrEqual(
        box.y + box.height + 1,
      );
    }
  });

  test("speed, sleep timer, text size and following are kept or run out", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"));
    const left = async () =>
      (await player(page).innerText()).match(/(\d+) min left/)?.[1];
    const before = Number(await left());
    await button(page, "Speed and volume, 1×").click();
    await button(page, "2×").click();
    await expect(button(page, "2×")).toHaveAttribute("aria-pressed", "true");
    expect(Number(await left())).toBeLessThan(before);
    await page.getByRole("slider", { name: "Speed" }).fill("3");
    await expect(button(page, "Faster")).toBeDisabled();
    await page.getByRole("slider", { name: "Speed" }).fill("0.5");
    await expect(button(page, "Slower")).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(button(page, "Speed and volume, 0.5×")).toBeFocused();

    await button(page, "Sleep timer").click();
    await button(page, "In 15 min").click();
    await expect(button(page, /Sleep timer · Stops in 15 min/)).toBeVisible();
    await button(page, /Sleep timer/).click();
    await button(page, "At the end of the chapter").click();
    await button(page, /Sleep timer · At the end/).click();
    await button(page, "Turn the timer off").click();
    await expect(button(page, "Sleep timer")).toBeVisible();

    const size = () =>
      text(page).evaluate((element) => getComputedStyle(element).fontSize);
    const small = parseFloat(await size());
    await button(page, "Text and keyboard").click();
    await button(page, "Larger text").click();
    await button(page, "Larger text").click();
    expect(parseFloat(await size())).toBe(small + 2);
    await expect(page.getByText("Previous or next chapter")).toBeVisible();
    await page.getByLabel("Scroll with the voice").uncheck();
    await page.keyboard.press("Escape");
    const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    expect(kept).toContain("0.5");
    // Private: what is read is not among the preferences.
    expect(kept).not.toContain("The Lane");
  });

  test("a sentence that fails keeps the place, and can be skipped", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"), {
      sentenceMs: 400,
      failOn: SENTENCES[1]!,
    });
    await text(page)
      .locator('[data-block="1"]')
      .getByText(SENTENCES[0]!)
      .click();
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("This sentence could not be read", {
      timeout: 15_000,
    });
    await expect(alert).toContainText("produced empty audio");
    await expect(spoken(page)).toHaveText(SENTENCES[1]!);
    await alert.getByRole("button", { name: "Skip it" }).click();
    await untilSpoken(page, SENTENCES[2]!);
    await expect(alert).toHaveCount(0);
  });

  test("the end offers to listen again", async ({ page }) => {
    const book = makeBook("one", "Short", 1);
    await openBook(page, book, { sentenceMs: 500 });
    await button(page, "Play").click();
    await expect(page.getByText("You reached the end.")).toBeVisible({
      timeout: 15_000,
    });
    await button(page, "Listen again").click();
    await expect(page.getByText("You reached the end.")).toHaveCount(0);
    await expect(spoken(page)).toBeVisible();
    await expect(page.getByText("You reached the end.")).toBeVisible({
      timeout: 15_000,
    });
    await button(page, "Back to your documents").click();
    await expect(page.getByText("100% read")).toBeVisible();
    await expect(button(page, "Listen again · Short")).toBeVisible();
  });

  test("the audio is saved in Downloads, with a way to stop", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"), {
      hold: ["reader_export"],
    });
    await button(page, "Download audio").click();
    await expect(page.getByText("Saving the audio: 50%")).toBeVisible();
    await button(page, "Cancel").click();
    await expect(button(page, "Download audio")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await button(page, "Download audio").click();
    await releaseNative(page, "reader_export");
    await expect(page.getByText("Audio saved in Downloads")).toBeVisible();
  });
});

test.describe("a very long book", () => {
  test("20,000 paragraphs open fast and scroll without a hole", async ({
    page,
  }) => {
    const book = makeBook("long", "A Very Long Book", 20_000, 100);
    expect(book.blocks.length).toBeGreaterThan(20_000);
    await openBook(page, book, { sentenceMs: 5_000 });
    await expect(text(page).locator("[data-block]").first()).toBeVisible();

    const inPage = () => text(page).locator("[data-block]").count();
    expect(await inPage()).toBeLessThan(80);
    // Half a page at each picture, up and down: no picture may show a hole,
    // and most of them must come in time.
    const scroll = await text(page).evaluate(async (view) => {
      const frame = () =>
        new Promise<number>((resolve) => requestAnimationFrame(resolve));
      const times: number[] = [];
      let holes = 0;
      let most = 0;
      let last = await frame();
      const step = async (by: number) => {
        view.scrollBy({ top: by, behavior: "instant" });
        const now = await frame();
        times.push(now - last);
        last = now;
        const box = view.getBoundingClientRect();
        for (const part of [0.02, 0.5, 0.98]) {
          const found = document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height * part,
          );
          if (found?.classList.contains("reader-space")) holes += 1;
        }
        most = Math.max(most, view.querySelectorAll("[data-block]").length);
      };
      for (let count = 0; count < 150; count += 1) await step(300);
      for (let count = 0; count < 100; count += 1) await step(-300);
      // Then all through the book, as with the scroll bar.
      for (let part = 0; part <= 20; part += 1) {
        view.scrollTop = (view.scrollHeight * part) / 20;
        await step(0);
      }
      times.sort((a, b) => a - b);
      return { holes, most, middle: times[times.length >> 1]! };
    });
    expect(scroll.holes).toBe(0);
    expect(scroll.most).toBeLessThan(80);
    expect(scroll.middle).toBeLessThan(34);

    // Far away in one go, by the last chapter.
    const chapters = page.getByRole("navigation", { name: "Chapters" });
    await chapters.getByRole("button", { name: /^Chapter 200\b/ }).click();
    await expect(spoken(page)).toHaveText("Chapter 200");
    await expect(spoken(page)).toBeInViewport();
    expect(await inPage()).toBeLessThan(80);
    await text(page).focus();
    await page.keyboard.press("Home");
    await expect(
      text(page).getByText("Chapter 1", { exact: true }),
    ).toBeInViewport();
  });

  for (const size of ["100", "110", "125"])
    test(`a chapter far away comes to its place, with texts at ${size}%`, async ({
      page,
    }) => {
      const book = makeBook("long", "A Very Long Book", 20_000, 100);
      await openBook(page, book, { sentenceMs: 5_000, appTextSize: size });
      await expect(page.locator("html")).toHaveAttribute(
        "data-text-size",
        size,
      );
      const chapters = page.getByRole("button", { name: /^Chapter \d+\b/ });
      const open = button(page, "Chapters");
      for (const chapter of [112, 4, 199, 200]) {
        if (await open.isVisible()) await open.click();
        await chapters
          .filter({ hasText: new RegExp(`^Chapter ${chapter}$`) })
          .click();
        await expect(spoken(page)).toHaveText(`Chapter ${chapter}`);
        const place = () =>
          text(page).evaluate((view) => {
            const box = view.getBoundingClientRect();
            const at = view.querySelector('[aria-current="true"]')!;
            return (at.getBoundingClientRect().top - box.top) / box.height;
          });
        await expect.poll(place).toBeCloseTo(0.4, 1);
      }
    });

  // The web view of a Mac does not keep the text in place by itself.
  for (const [system, keepsPlace] of [
    ["Windows", true],
    ["a Mac", false],
  ] as const)
    test(`scrolling up over paragraphs never seen does not jump on ${system}`, async ({
      page,
    }) => {
      if (!keepsPlace)
        await page.addInitScript(() => {
          CSS.supports = () => false;
        });
      const book = makeBook("uneven", "Uneven", 3_000);
      for (const [index, block] of book.blocks.entries())
        if (index % 3 === 0 && block.kind === "paragraph")
          block.text = `iiii llll ${"ill ill, ".repeat((index % 11) * 20)}end.`;
      await openBook(page, book);
      if (!keepsPlace)
        await page.addStyleTag({
          content: ".reader-scroller { overflow-anchor: none !important; }",
        });
      await text(page).evaluate((view) => {
        view.scrollTop = view.scrollHeight / 2;
      });
      await page.waitForTimeout(200);
      const { worst, corrected } = await text(page).evaluate(async (view) => {
        const frame = () =>
          new Promise((resolve) => requestAnimationFrame(resolve));
        let worst = 0;
        let corrected = 0;
        for (let count = 0; count < 120; count += 1) {
          const box = view.getBoundingClientRect();
          const mark = [...view.querySelectorAll("[data-block]")].find(
            (block) => block.getBoundingClientRect().top >= box.top,
          )!;
          const before = mark.getBoundingClientRect().top;
          const top = view.scrollTop;
          view.scrollBy({ top: -150, behavior: "instant" });
          await frame();
          await frame();
          const moved = mark.getBoundingClientRect().top - before;
          worst = Math.max(worst, Math.abs(moved - 150));
          // The guess was wrong here, and the scroll made up for it.
          if (Math.abs(view.scrollTop - (top - 150)) > 20) corrected += 1;
        }
        return { worst, corrected };
      });
      expect(worst).toBeLessThan(3);
      expect(corrected).toBeGreaterThan(3);
    });
});

test.describe("the voices of the reader", () => {
  const voices = () => [
    naturalVoice("Alba", "en"),
    naturalVoice("Estelle", "fr"),
    systemVoice("Hortense", "fr-FR"),
  ];

  test("a natural voice is downloaded only when asked, and can be stopped", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"), {
      voices: voices(),
      hold: ["reader_download_voice"],
    });
    await expect(
      page.getByText(/Download one once \(227\s?MB\)/),
    ).toBeVisible();
    await button(page, "Play").click();
    await expect(page.getByRole("alert")).toContainText(/No voice/);
    expect(await nativeCalls(page, "reader_download_voice")).toHaveLength(0);

    await button(page, "Download voice").click();
    await expect(
      page.getByText(/Downloading voice: 114\s?MB of 227\s?MB/),
    ).toBeVisible();
    await button(page, "Cancel").click();
    await expect(button(page, "Download voice")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);

    await button(page, "Choose another voice").click();
    const dialog = page.getByRole("dialog", { name: "Voices" });
    await dialog.getByRole("button", { name: /^Download Alba, 227/ }).click();
    await releaseNative(page, "reader_download_voice");
    await expect(dialog.getByRole("button", { name: "In use" })).toBeVisible();
    // The one that was cancelled, and this one.
    expect(await nativeCalls(page, "reader_download_voice")).toEqual(
      Array(2).fill({
        command: "reader_download_voice",
        args: { voice: "natural:en:Alba" },
      }),
    );
    await page.keyboard.press("Escape");
    await expect(button(page, "Voice: Alba")).toBeVisible();
    await expect(page.getByText(/No voice is ready/)).toHaveCount(0);
  });

  test("voices are grouped by language, heard, chosen, credited, removed", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"), {
      voices: [
        naturalVoice("Alba", "en", true),
        systemVoice("Zira", "en-US"),
        naturalVoice("Estelle", "fr"),
        systemVoice("Hortense", "fr-FR"),
      ],
      sentenceMs: 3_000,
    });
    await button(page, "Voice: Alba").click();
    const dialog = page.getByRole("dialog", { name: "Voices" });
    await expect(dialog).toContainText("Kyutai Pocket TTS, CC BY 4.0");
    await expect(dialog).toContainText("by Alba MacKenna, CC BY 4.0");
    // The model card asks the app to pass on what the voices are not for.
    await expect(dialog).toContainText(
      /may not be used .* without their .* consent, .* false information, .* scam calls, .* hateful .* privacy \(huggingface\.co\/kyutai\/pocket-tts\)/,
    );
    await expect(dialog.locator("summary")).toHaveText([/English/, /French/]);
    await expect(dialog.getByText("Hortense")).toBeHidden();
    await dialog.locator("summary").nth(1).focus();
    await page.keyboard.press("Enter");
    await expect(dialog.getByText("Hortense")).toBeVisible();
    await expect(dialog.getByText(/227\s?MB to download/)).toBeVisible();

    await dialog
      .getByRole("button", { name: "Listen to a sample of Zira" })
      .click();
    const stop = dialog.getByRole("button", {
      name: "Stop the sample of Zira",
    });
    await stop.click();
    await expect(stop).toHaveCount(0);
    // The sample is a sentence of the app, never one of the document.
    const [sample] = await nativeCalls(page, "reader_speak");
    expect(sample!.args).toMatchObject({
      voice: "system:Zira",
      sentences: ["Hello, this is how I read your documents."],
    });

    await dialog.getByRole("button", { name: "Use Zira" }).click();
    await expect(
      dialog.getByRole("listitem").filter({ hasText: "Zira" }),
    ).toContainText("In use");
    page.once("dialog", (question) => void question.accept());
    await dialog.getByRole("button", { name: "Remove natural voices" }).click();
    await expect(
      dialog.getByRole("button", { name: /^Download Alba/ }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(button(page, "Voice: Zira")).toBeFocused();

    // Another language for the document brings its own voice.
    await button(page, "Voice: Zira").click();
    await page.getByLabel("Language of this document").selectOption("fr");
    await page.keyboard.press("Escape");
    await expect(button(page, "Voice: Hortense")).toBeVisible();
  });

  test("a document no voice speaks is not read by a wrong one", async ({
    page,
  }) => {
    await onWindows(page);
    await openBook(page, russianBook());
    const notice = page.locator(".reader-notice");
    await expect(notice).toContainText(
      "No Russian voice is installed on this computer. To add one, open the Windows Settings, then Time & language > Speech > Manage voices > Add voices.",
    );
    await expect(button(page, "Voice: No voice")).toBeVisible();
    await button(page, "Play").click();
    await expect(page.getByRole("alert")).toContainText(/^No voice/);
    await page.getByRole("button", { name: /Download/ }).click();
    await expect(page.getByRole("alert")).toContainText(/^No voice/);
    expect(await nativeCalls(page, "reader_speak")).toHaveLength(0);
    expect(await nativeCalls(page, "reader_export")).toHaveLength(0);
    // Nothing to download is offered here, so nothing may ask for it.
    await expect(
      page.getByText(/download a voice|Download (voice|one)/i),
    ).toHaveCount(0);

    // Any voice can still be chosen by hand. This one says it cannot.
    await button(page, "Choose another voice").click();
    const dialog = page.getByRole("dialog", { name: "Voices" });
    await expect(dialog).not.toContainText("Natural voices");
    await dialog.getByRole("button", { name: "Use Zira" }).click();
    await page.keyboard.press("Escape");
    await expect(button(page, "Voice: Zira")).toBeVisible();
    await expect(notice).toHaveCount(0);
    await button(page, "Play").click();
    await expect(page.getByRole("alert")).toContainText(
      "This voice cannot read this language. Choose another voice.",
    );
  });

  test("a paragraph in another alphabet does not stop the book", async ({
    page,
  }) => {
    await onWindows(page);
    const book = makeBook("one", "The Lane");
    book.blocks = [
      { kind: "paragraph", text: "The lane was empty at that hour." },
      { kind: "paragraph", text: "Там давно никто не жил." },
      { kind: "paragraph", text: "She read the sign and went on." },
    ];
    book.chapterList = [];
    await openBook(page, book);
    await button(page, "Play").click();
    await expect(page.getByText("You reached the end.")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(await nativeCalls(page, "reader_speak")).not.toHaveLength(0);
  });

  test("the title stays in a small window while the audio is saved", async ({
    page,
  }) => {
    const title = "The Lane Behind the Old Harbour";
    await openBook(page, makeBook("one", title), { hold: ["reader_export"] });
    await button(page, "Download audio").click();
    const cancel = button(page, "Cancel");
    await page.setViewportSize({ width: 820, height: 600 });
    await expect(cancel).toBeInViewport({ ratio: 1 });
    const heading = page.getByRole("heading", { name: title });
    const { width } = (await heading.boundingBox())!;
    expect(width).toBeGreaterThan(150);
    await page.setViewportSize({ width: 600, height: 560 });
    await expect(cancel).toBeInViewport({ ratio: 1 });
  });

  test("a voice of another language reads, and the page says so", async ({
    page,
  }) => {
    await onWindows(page);
    const book = makeBook("one", "The Lane");
    book.language = "nl";
    await openBook(page, book);
    const notice = page.locator(".reader-notice");
    await expect(notice).toContainText(
      /^No Dutch voice is installed on this computer\. To add one, .* Until then, the voice Zira reads it\./,
    );
    await button(page, "Play").click();
    await expect(player(page)).toContainText("Playing");
    await button(page, "Dismiss this message").click();
    await expect(notice).toHaveCount(0);

    // Back from the settings of the system, with a voice that speaks Dutch.
    await button(page, "Documents").click();
    await button(page, /The Lane$/)
      .first()
      .click();
    await expect(notice).toBeVisible();
    await page.evaluate(
      (voice) => {
        (
          window as unknown as {
            __sonolectE2eAddVoice: (voice: ReaderVoice) => void;
          }
        ).__sonolectE2eAddVoice(voice);
        window.dispatchEvent(new Event("focus"));
      },
      systemVoice("Frank", "nl-NL"),
    );
    await expect(button(page, "Voice: Frank")).toBeVisible();
    await expect(notice).toHaveCount(0);
  });

  test("a computer without any voice says how to add one", async ({ page }) => {
    await onWindows(page);
    await openBook(page, makeBook("one", "The Lane"), { voices: [] });
    await expect(page.locator(".reader-notice")).toContainText(
      "No English voice is installed on this computer. To add one, open the Windows Settings",
    );
    await button(page, "Choose another voice").click();
    await expect(page.getByRole("dialog", { name: "Voices" })).toContainText(
      "This computer has no reading voice. To add one, open the Windows Settings",
    );
  });

  test("online voices say that the text leaves the device", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"));
    await button(page, /^Voice:/).click();
    const dialog = page.getByRole("dialog", { name: "Voices" });
    await expect(dialog.getByText("Online voices")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByLabel("Processing mode").selectOption("cloud");
    await button(page, /^Voice:/).click();
    await expect(dialog).toContainText(
      "the text it reads leaves this device: it is sent to OpenRouter",
    );
    await dialog
      .getByRole("button", { name: "Choose an online model" })
      .click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Models & voices",
    );
    // At the models for that, not at those that hear a dictation.
    await expect(
      page.getByRole("heading", { level: 2, name: "Text to speech" }),
    ).toBeVisible();
  });
});

test.describe("the small player", () => {
  const boxesOverlap = async (a: Locator, b: Locator) => {
    const [one, two] = [(await a.boundingBox())!, (await b.boundingBox())!];
    return !(
      one.x + one.width <= two.x ||
      two.x + two.width <= one.x ||
      one.y + one.height <= two.y ||
      two.y + two.height <= one.y
    );
  };

  for (const [width, height] of [
    [1280, 800],
    [820, 600],
  ] as const)
    test(`never covers the recording dock at ${width} by ${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openBook(page, makeBook("one", "The Lane"), { sentenceMs: 5_000 });
      const mini = page.getByRole("region", { name: "Reading" });
      await expect(mini).toHaveCount(0);
      // Nothing was played yet: the other pages stay as they were.
      await openPage(page, "library");
      await expect(mini).toHaveCount(0);
      await openPage(page, "speech");
      await button(page, "Play").click();
      await expect(player(page)).toContainText("Playing");

      const dock = page.locator(".studio-recording-dock");
      await page.getByRole("button", { name: /^Dictate/ }).click();
      await expect(dock).toBeVisible();
      await expect(mini).toBeVisible();
      expect(await boxesOverlap(mini, dock)).toBe(false);
      await expect(mini).toBeInViewport({ ratio: 1 });
      await expect(dock).toBeInViewport({ ratio: 1 });

      // On its own page too, above the bar of the player.
      await openPage(page, "speech");
      await expect(dock).toBeVisible();
      expect(await boxesOverlap(player(page), dock)).toBe(false);
    });

  test("the first steps, which have none, pause the reading", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"), { sentenceMs: 5_000 });
    await button(page, "Play").click();
    await expect(player(page)).toContainText("Playing");
    await openSettings(page, "first-steps");
    await page
      .getByRole("button", { name: "Go through the first steps" })
      .click();
    await page.getByRole("button", { name: "Finish later" }).click();
    const mini = page.getByRole("region", { name: "Reading" });
    await expect(mini).toContainText("Paused");
  });

  test("pauses, comes back to the book, and stops", async ({ page }) => {
    await openBook(page, makeBook("one", "The Lane"), { sentenceMs: 5_000 });
    await button(page, "Next paragraph").click();
    await button(page, "Play").click();
    await expect(player(page)).toContainText("Playing");
    await openPage(page, "library");
    const mini = page.getByRole("region", { name: "Reading" });
    await expect(mini).toContainText("The Lane");
    await expect(mini).toContainText(/min left/);
    await mini.getByRole("button", { name: "Pause" }).click();
    await expect(mini).toContainText("Paused");
    await mini.getByRole("button", { name: "Open The Lane" }).click();
    await expect(spoken(page)).toBeInViewport();
    await expect(mini).toHaveCount(0);
    await openPage(page, "library");
    await mini.getByRole("button", { name: "Stop and close" }).click();
    await expect(mini).toHaveCount(0);
    // The place is kept for the next time.
    await expect
      .poll(
        async () =>
          (await nativeCalls(page, "reader_save_position")).at(-1)?.args,
      )
      .toMatchObject({ id: "one", position: { block: 1, offset: 0 } });
  });
});

test.describe("for everyone", () => {
  /** The controls without a name, and the text too close to its background. */
  const audit = (page: Page) =>
    page.evaluate(() => {
      type Color = [number, number, number, number];
      const canvas = document.createElement("canvas").getContext("2d", {
        willReadFrequently: true,
      })!;
      const read = (color: string): Color => {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
        return [r!, g!, b!, a! / 255];
      };
      const over = (top: Color, under: Color): Color => [
        ...([0, 1, 2].map(
          (at) => top[at]! * top[3] + under[at]! * (1 - top[3]),
        ) as [number, number, number]),
        1,
      ];
      const light = ([r, g, b]: Color) => {
        const [x, y, z] = [r, g, b].map((value) => {
          const part = value / 255;
          return part <= 0.04045
            ? part / 12.92
            : ((part + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
      };
      const found: string[] = [];
      const root = document.querySelector("dialog[open]") ?? document;
      const parts = root.querySelectorAll<HTMLElement>(
        "main *, dialog *, .reader-mini, .reader-mini *",
      );
      for (const element of parts) {
        if (!element.checkVisibility({ visibilityProperty: true })) continue;
        if (element.closest(":disabled, .reader-hidden, option")) continue;
        const own = [...element.childNodes].some(
          (node) => node.nodeType === 3 && node.textContent!.trim(),
        );
        if (element.matches("button, input, select, textarea, a")) {
          const field = element as HTMLInputElement;
          const name =
            element.getAttribute("aria-label") ||
            [...(field.labels ?? [])].map((one) => one.textContent).join("") ||
            element.textContent!.trim();
          if (!name) found.push(`no name: ${element.outerHTML.slice(0, 80)}`);
          const box = element.getBoundingClientRect();
          if (box.width < 16 || box.height < 16)
            found.push(`too small: ${name} ${box.width}x${box.height}`);
        }
        if (!own) continue;
        const layers: Color[] = [];
        for (let at: HTMLElement | null = element; at; at = at.parentElement) {
          const color = read(getComputedStyle(at).backgroundColor);
          if (color[3]) layers.push(color);
          if (color[3] === 1) break;
        }
        const back = layers.reduceRight((under, top) => over(top, under), [
          0, 0, 0, 1,
        ] as Color);
        const ink = over(read(getComputedStyle(element).color), back);
        const [a, b] = [light(ink), light(back)].sort((x, y) => y - x);
        const ratio = (a! + 0.05) / (b! + 0.05);
        if (ratio < 4.5)
          found.push(
            `${ratio.toFixed(2)}: ${element.className} "${element.textContent!.trim().slice(0, 40)}"`,
          );
      }
      return found;
    });

  test("every control has a name, and every text a contrast of 4.5", async ({
    page,
  }) => {
    const book = makeBook("one", "The Lane");
    book.blocks.splice(2, 0, { kind: "note", text: "A note at the bottom." });
    book.warnings = [{ code: "pagesWithoutText", pages: 3 }];
    await openBook(page, book, {
      voices: [
        naturalVoice("Alba", "en"),
        systemVoice("Zira", "en-US"),
        naturalVoice("Estelle", "fr", true),
      ],
      sentenceMs: 5_000,
    });
    await expect(page.getByText("3 pages have no text")).toBeVisible();
    await button(page, "Play").click();
    await expect(player(page)).toContainText("Playing");
    expect(await audit(page), "the document").toEqual([]);
    for (const panel of [/^Speed and volume/, /^Sleep/, /^Text and keyboard/]) {
      await button(page, panel).click();
      expect(await audit(page), String(panel)).toEqual([]);
      await page.keyboard.press("Escape");
    }
    await page.getByLabel("Processing mode").selectOption("cloud");
    await button(page, /^Voice:/).click();
    await page.locator("dialog summary").nth(1).click();
    expect(await audit(page), "the voices").toEqual([]);
    await page.keyboard.press("Escape");
    await openPage(page, "library");
    await openPage(page, "speech");
    await button(page, "Documents").click();
    await expect(page.locator(".reader-mini")).toBeVisible();
    expect(await audit(page), "the library").toEqual([]);
    await button(page, "Paste text").click();
    expect(await audit(page), "the text to paste").toEqual([]);
    await page.keyboard.press("Escape");
    page.once("dialog", (question) => void question.accept());
    await button(page, "Delete The Lane").click();
    await expect(
      page.getByRole("heading", { name: "Open a book or a document" }),
    ).toBeVisible();
    await chooseFile(page, "empty.txt", "");
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await audit(page), "an empty library").toEqual([]);
  });

  test("the whole page is reached with the keyboard, with a visible focus", async ({
    page,
  }) => {
    await openBook(page, makeBook("one", "The Lane"));
    const reached = new Set<string>();
    for (let count = 0; count < 70; count += 1) {
      await page.keyboard.press("Tab");
      const { name, seen } = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement;
        const { outlineStyle, outlineWidth } = getComputedStyle(element);
        return {
          name:
            element.getAttribute("aria-label") ??
            element.textContent!.trim().slice(0, 30),
          seen:
            element === document.body ||
            (outlineStyle !== "none" && parseFloat(outlineWidth) >= 2),
        };
      });
      expect(seen, `focus on "${name}"`).toBe(true);
      reached.add(name);
    }
    for (const name of [
      "Documents",
      "Text and keyboard",
      "Download audio",
      "Chapter 1",
      "Place in the document",
      "Previous paragraph",
      "Previous sentence",
      "Play",
      "Next sentence",
      "Next paragraph",
      "Speed and volume, 1×",
      "Voice: Zira",
      "Sleep timer",
    ])
      expect([...reached].join("|"), name).toContain(name);
  });

  test("nothing moves for those who asked for less motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openBook(page, makeBook("one", "The Lane"), { sentenceMs: 5_000 });
    await button(page, "Play").click();
    await expect(player(page)).toContainText("Playing");
    const moving = await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter(
            ({ effect }) =>
              Number(effect?.getComputedTiming().duration ?? 0) > 1,
          ).length,
    );
    expect(moving).toBe(0);
    // One jump, and no slow scroll to the next chapter.
    await text(page).focus();
    await page.keyboard.press("Shift+ArrowRight");
    const [first, second] = await text(page).evaluate(async (view) => {
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      await frame();
      const now = view.scrollTop;
      await frame();
      await frame();
      return [now, view.scrollTop];
    });
    expect(second).toBe(first);
  });

  test("a narrow window keeps every control, with the chapters behind a button", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 820, height: 600 });
    await openBook(page, makeBook("one", "The Lane"));
    const chapters = page.getByRole("navigation", { name: "Chapters" });
    await expect(chapters).toBeHidden();
    await button(page, "Chapters").click();
    await chapters.getByRole("button", { name: /Chapter 2/ }).click();
    await expect(chapters).toBeHidden();
    await expect(spoken(page)).toHaveText("Chapter 2");
    for (const control of await player(page).getByRole("button").all())
      await expect(control).toBeInViewport({ ratio: 1 });
    const wider = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(wider).toBe(false);
  });
});

test.describe("the reader in French", () => {
  test.use({ locale: "fr-FR" });

  test("speaks French, for its own problems and those of the computer", async ({
    page,
  }) => {
    const book = makeBook("un", "La maison");
    book.language = "fr";
    await installMockTauri(page, [], {
      reader: {
        books: [book],
        voices: [
          naturalVoice("Estelle", "fr"),
          systemVoice("Hortense", "fr-FR"),
        ],
      },
    });
    await page.goto("/");
    await openPage(page, "speech");
    await expect(page.getByText("0\u00a0% lus")).toBeVisible();
    await chooseFile(
      page,
      "ancien.doc",
      new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    );
    await expect(page.getByRole("alert")).toHaveText(
      /anciens fichiers Word .* Enregistrez ce document en \.docx/,
    );
    await button(page, "Commencer · La maison").click();
    await button(page, "Lire").click();
    await expect(page.getByRole("group", { name: "Lecture" })).toContainText(
      "Lecture en cours",
    );
    await expect(page.getByText("Chapitre 1 sur 3")).toBeVisible();
    await button(page, /^Voix/).click();
    await expect(page.getByRole("dialog")).toContainText(
      "Voix naturelles\u00a0: Kyutai Pocket TTS, CC BY 4.0",
    );
    await expect(page.getByRole("dialog")).toContainText(
      /interdit d'utiliser les voix naturelles .* sans son accord .* fausses informations .* appels frauduleux, .* haineux .* vie privée \(huggingface\.co\/kyutai\/pocket-tts\)/,
    );
  });

  test("says in French that no voice speaks a document, and what to do", async ({
    page,
  }) => {
    await onWindows(page);
    await installMockTauri(page, [], { reader: { books: [russianBook()] } });
    await page.goto("/");
    await openPage(page, "speech");
    await button(page, "Commencer · Старый дом").click();
    await expect(page.locator(".reader-notice")).toContainText(
      "Aucune voix en russe n'est installée sur cet ordinateur. Pour en ajouter une, ouvrez les Paramètres de Windows, puis Heure et langue > Voix > Gérer les voix > Ajouter des voix.",
    );
    await button(page, "Choisir une autre voix").click();
    await page.locator("summary").filter({ hasText: "français" }).click();
    await button(page, "Utiliser Hortense").click();
    await page.keyboard.press("Escape");
    await button(page, "Lire").click();
    await expect(page.getByRole("alert")).toContainText(
      "Cette voix ne peut pas lire cette langue. Choisissez une autre voix.",
    );
  });
});
