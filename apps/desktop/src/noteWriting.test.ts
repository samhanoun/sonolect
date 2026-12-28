import assert from "node:assert/strict";
import test from "node:test";
import {
  difference,
  enterInList,
  nextHeading,
  tickBox,
  toggleBold,
  toggleList,
  type Edit,
} from "./noteWriting";

/** A text with the cursor, or a selection, as "|". */
function read(marked: string): [string, number, number] {
  const start = marked.indexOf("|");
  const end = marked.lastIndexOf("|");
  return [marked.replaceAll("|", ""), start, end === start ? start : end - 1];
}

function show(text: string, { from, to, insert, select }: Edit): string {
  const after = text.slice(0, from) + insert + text.slice(to);
  const [start, end] = select;
  const selected = start === end ? "|" : `|${after.slice(start, end)}|`;
  return after.slice(0, start) + selected + after.slice(end);
}

const does =
  <More extends unknown[]>(
    edit: (
      text: string,
      start: number,
      end: number,
      ...more: More
    ) => Edit | undefined,
    ...more: More
  ) =>
  (marked: string) => {
    const [text, start, end] = read(marked);
    const change = edit(text, start, end, ...more);
    return change && show(text, change);
  };

test("Enter goes on with a list", () => {
  const enter = does(enterInList);
  assert.equal(enter("- Milk|"), "- Milk\n- |");
  assert.equal(enter("  * Milk|\n- Tea"), "  * Milk\n  * |\n- Tea");
  assert.equal(enter("- Milk| and bread"), "- Milk\n- | and bread");
  assert.equal(enter("- Milk |and| bread"), "- Milk \n- | bread");
  assert.equal(enter("- [x] Milk|"), "- [x] Milk\n- [ ] |");
  assert.equal(enter("8. Tea\n9. Milk|"), "8. Tea\n9. Milk\n10. |");
  assert.equal(
    enter("1. One|\n2. Two\n3. Three\n\n4. Four"),
    "1. One\n2. |\n3. Two\n4. Three\n\n4. Four",
  );
  // What belongs to the item before is no end of the list.
  assert.equal(
    enter("1. One\n   - Milk\n\n   more\n2. Two|"),
    "1. One\n   - Milk\n\n   more\n2. Two\n3. |",
  );
});

test("a date at the start of a line is no list, and is never counted on", () => {
  const enter = does(enterInList);
  assert.equal(enter("24. Dezember: Anna|"), undefined);
  assert.equal(enter("24. |"), undefined);
  const dates =
    "24. Dezember: Anna\n31. Dezember: Silvester\n6. Januar: Ferien zu Ende";
  for (const line of dates.split("\n"))
    assert.equal(
      enter(`Termine\n${dates.replace(line, `${line}|`)}`),
      undefined,
    );
  // Only numbers that follow each other are a list, also behind the cursor.
  assert.equal(
    enter("1. Januar: Neujahr|\n6. Januar: Ferien zu Ende"),
    "1. Januar: Neujahr\n2. |\n6. Januar: Ferien zu Ende",
  );
  assert.equal(
    enter("1. One|\n2. Two\n2. Two\n3. Three"),
    "1. One\n2. |\n3. Two\n2. Two\n3. Three",
  );
  assert.equal(enter("1) One\n2. Two|"), undefined);
  // As a list, it keeps its day.
  const bullets = does(toggleList, "bullets" as const);
  assert.equal(bullets("24. Dez|ember"), "- 24. Dez|ember");
  assert.equal(bullets("- 24. Dez|ember"), "24. Dez|ember");
  assert.equal(bullets("|1. One\n2. Two|"), "|One\nTwo|");
});

test("Enter leaves a list when the line is empty", () => {
  const enter = does(enterInList);
  assert.equal(enter("- Milk\n- |"), "- Milk\n|");
  assert.equal(enter("- [ ] |\nTea"), "|\nTea");
  assert.equal(enter("1. One\n2. |"), "1. One\n|");
});

test("Enter is an Enter where there is no list", () => {
  const enter = does(enterInList);
  for (const text of ["|", "Milk|", "-|", "|- Milk", "-| Milk", "3.5 litres|"])
    assert.equal(enter(text), undefined, text);
  // From one item into another: the usual Enter takes both away.
  assert.equal(enter("- M|ilk\n- T|ea"), undefined);
});

test("lines become a list, another list, and lines again", () => {
  const bullets = does(toggleList, "bullets" as const);
  const boxes = does(toggleList, "boxes" as const);
  assert.equal(bullets("Mi|lk"), "- Mi|lk");
  assert.equal(bullets("- Mi|lk"), "Mi|lk");
  assert.equal(boxes("- Mi|lk"), "- [ ] Mi|lk");
  assert.equal(bullets("- [x] Mi|lk"), "- Mi|lk");
  assert.equal(boxes("- [x] Mi|lk"), "Mi|lk");
  assert.equal(boxes("|"), "- [ ] |");
  assert.equal(boxes("- [ ] |"), "|");
  assert.equal(boxes("1. Tea\n2. Mi|lk"), "1. Tea\n2. [ ] Mi|lk");
  assert.equal(bullets("|- Milk"), "|Milk");
  assert.equal(
    boxes("|Milk\n\n  Tea|\nBread"),
    "|- [ ] Milk\n\n  - [ ] Tea|\nBread",
  );
  // One that is a list already does not lose it while the others get theirs.
  assert.equal(boxes("|- [x] Milk\nTea|"), "|- [ ] Milk\n- [ ] Tea|");
  // The line after a selection that ends with an Enter stays as it is.
  assert.equal(bullets("|Milk\n|Tea"), "|- Milk|\nTea");
});

test("a heading gets smaller with each press, and is none at last", () => {
  const heading = does(nextHeading);
  assert.equal(heading("Pl|an"), "# Pl|an");
  assert.equal(heading("# Pl|an"), "## Pl|an");
  assert.equal(heading("### Pl|an"), "Pl|an");
  assert.equal(heading("|"), "# |");
  assert.equal(heading("|One\nTwo|"), "|# One\n# Two|");
});

test("bold is put around what is meant, and taken away again", () => {
  const bold = does(toggleBold);
  assert.equal(bold("|Milk|"), "|**Milk**|");
  assert.equal(bold("|**Milk**|"), "|Milk|");
  assert.equal(bold("**|Milk|**"), "|Milk|");
  assert.equal(bold("Mi|lk now"), "**Mi|lk** now");
  assert.equal(bold("**Mi|lk** now"), "Mi|lk now");
  assert.equal(bold("Milk |"), "Milk **|**");
  assert.equal(bold("Milk **|**"), "Milk |");
  assert.equal(bold("a| b |c"), "a |**b**| c");
  assert.equal(
    bold("|- Milk\n\n# Two words|"),
    "|- **Milk**\n\n# **Two words**|",
  );
});

test("bold for several lines is taken away with the second press", () => {
  const bold = does(toggleBold);
  for (const [plain, strong] of [
    ["|Milk\nBread|", "|**Milk**\n**Bread**|"],
    ["|- Milk\n- Bread|", "|- **Milk**\n- **Bread**|"],
    ["|1. Milk\n\n# Bread|", "|1. **Milk**\n\n# **Bread**|"],
    ["a |Milk\nBread| b", "a |**Milk**\n**Bread**| b"],
  ] as const) {
    assert.equal(bold(plain), strong);
    assert.equal(bold(strong), plain);
  }
  // Some lines are bold already: then all are.
  assert.equal(
    bold("|**Milk**\nBread\nTea|"),
    "|**Milk**\n**Bread**\n**Tea**|",
  );
});

test("two bold parts are not one that begins and ends bold", () => {
  const bold = does(toggleBold);
  assert.equal(bold("|**a** and **b**|"), "|**a and b**|");
  assert.equal(bold("|**a and b**|"), "|a and b|");
  // Between them it is not bold, although there are signs on both sides.
  assert.equal(bold("**a**|and|**b**"), "**a**|**and**|**b**");
  assert.equal(bold("**a** and |tea **b**|"), "**a** and |**tea b**|");
  // The end of a bold part, and what comes after it.
  assert.equal(bold("**Mi|lk** and| tea"), "**Mi|lk and**| tea");
  assert.equal(bold("tea |and **Mi|lk**"), "tea |**and Mi|lk**");
  // In the middle of it, all of it is bold no more.
  assert.equal(bold("**Milk |and| tea**"), "Milk |and| tea");
  assert.equal(bold("**Milk and| tea**"), "Milk and| tea");
  assert.equal(bold("|***Milk***|"), "|*Milk*|");
  // Signs that mark nothing stay.
  assert.equal(bold("2 ** |3| ** 4"), "2 ** |**3**| ** 4");
  assert.equal(bold("- |  |"), "- |  |");
});

test("bold twice is the text from before, whatever is selected", () => {
  const words = ["Milk", "- tea", "\n", " ", "# Plan", "1. a", "é"];
  for (let round = 0; round < 3_000; round += 1) {
    const some = (many: number) => Math.floor(Math.random() * many);
    const text = Array.from(
      { length: 1 + some(7) },
      () => words[some(words.length)],
    ).join("");
    const start = some(text.length);
    const end = start + 1 + some(text.length - start);
    const once = toggleBold(text, start, end);
    const strong = text.slice(0, once.from) + once.insert + text.slice(once.to);
    const twice = toggleBold(strong, ...once.select);
    const plain =
      strong.slice(0, twice.from) + twice.insert + strong.slice(twice.to);
    assert.equal(plain, text, JSON.stringify([text, start, end]));
  }
});

test("a box is ticked in its line, and nothing else changes", () => {
  const text = "# To do\n- [ ] Milk [ ]\n  1. [X] Tea\n[ ] no";
  assert.equal(tickBox(text, 1), text.replace("- [ ]", "- [x]"));
  assert.equal(tickBox(text, 2), text.replace("[X]", "[ ]"));
  for (const line of [0, 3, 9]) assert.equal(tickBox(text, line), text);
});

test("no more than what differs is put into a text", () => {
  assert.deepEqual(difference("Milk and tea", "Milk, bread and tea"), {
    from: 4,
    to: 4,
    insert: ", bread",
  });
  assert.deepEqual(difference("aaa", "aa"), { from: 2, to: 3, insert: "" });
  assert.deepEqual(difference("tea", "tea"), { from: 3, to: 3, insert: "" });
  // Two emoji that begin or end alike are not cut in half.
  for (const [before, after] of [
    ["a🌊b", "a🌋b"],
    ["🌊", "🐊"],
    ["🌊🌊", "🌊"],
    ["", "🌊"],
  ] as const) {
    const { from, to, insert } = difference(before, after);
    assert.equal(before.slice(0, from) + insert + before.slice(to), after);
    // It refuses one half.
    encodeURIComponent(insert);
    encodeURIComponent(before.slice(from, to));
  }
});

test("an empty first line is a line like any other", () => {
  assert.deepEqual(nextHeading("\nKeep this", 0, 0), {
    from: 0,
    to: 0,
    insert: "# ",
    select: [2, 2],
  });
  // The search for the item before ends at the start of the text.
  assert.equal(enterInList("\n24. December", 13, 13), undefined);
  assert.equal(enterInList("\n\n5. Five", 9, 9), undefined);
});

test("it makes no difference whether a text begins or ends there", () => {
  const signs = ["\n", "a", " ", "**", "- ", "1. ", "2. ", "# ", "- [ ] "];
  let texts = [""];
  for (let length = 0; length < 3; length += 1)
    texts = [
      ...new Set([
        ...texts,
        ...texts.flatMap((text) => signs.map((sign) => text + sign)),
      ]),
    ];
  const changes: ((text: string, start: number, end: number) => unknown)[] = [
    nextHeading,
    toggleBold,
    enterInList,
    (...at) => toggleList(...at, "bullets"),
    (...at) => toggleList(...at, "boxes"),
  ];
  for (const text of texts)
    for (let at = 0; at <= text.length; at += 1)
      for (const end of new Set([at, text.length]))
        for (const [index, change] of changes.entries()) {
          const alone = change(text, at, end) as Edit | undefined;
          const between = change(`a\n${text}\na`, at + 2, end + 2);
          const moved = alone && {
            ...alone,
            from: alone.from + 2,
            to: alone.to + 2,
            select: alone.select.map((place) => place + 2),
          };
          assert.deepEqual(
            between,
            moved,
            `${index} ${JSON.stringify(text)} ${at} ${end}`,
          );
        }
});
