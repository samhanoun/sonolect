import { strict as assert } from "node:assert";
import { beforeEach, describe, it } from "node:test";
import { useDesktopStore } from "./store/appStore";

const state = () => useDesktopStore.getState();

describe("the dictionary and the snippets", () => {
  beforeEach(() =>
    useDesktopStore.setState({ dictionaryEntries: [], snippets: [] }),
  );

  it("keeps a word given alone, and what is heard in its place", () => {
    state().addDictionaryEntry("", " Sonolect ");
    state().addDictionaryEntry("sono let", "Sonolect");
    state().addDictionaryEntry("", " ");
    // One word, one entry: the second way to hear it joins the first.
    const forms = () =>
      state().dictionaryEntries.map(({ spoken, replacement, heard }) => [
        replacement,
        spoken,
        ...(heard ?? []),
      ]);
    assert.deepEqual(forms(), [["Sonolect", "Sonolect", "sono let"]]);
    const { id } = state().dictionaryEntries[0]!;
    state().setDictionaryEntries(
      state().dictionaryEntries.map((entry) => ({ ...entry, starred: true })),
    );
    state().addDictionaryEntry("sonnet lect", "Sonolect", id, [
      "Sono Let",
      "sono let",
    ]);
    assert.deepEqual(forms(), [["Sonolect", "sonnet lect", "Sono Let"]]);
    assert.equal(state().dictionaryEntries[0]!.starred, true);
  });

  it("has one meaning for what is said the same way", () => {
    state().addDictionaryEntry("barry", "Bari");
    state().addDictionaryEntry("Barry", "Barri");
    assert.deepEqual(
      state().dictionaryEntries.map((entry) => entry.replacement),
      ["Barri"],
    );
    state().addSnippet("my mail", "one@example.com");
    state().addSnippet("My mail", "two@example.com");
    assert.deepEqual(
      state().snippets.map((snippet) => snippet.body),
      ["two@example.com"],
    );
  });

  it("changes an entry where it stands", () => {
    state().addSnippet("one", "1");
    state().addSnippet("two", "2");
    state().addSnippet("three", "3");
    const [one, two] = state().snippets;
    state().addSnippet("second", "zwei", two!.id);
    assert.deepEqual(
      state().snippets.map(({ trigger, body }) => [trigger, body]),
      [
        ["one", "1"],
        ["second", "zwei"],
        ["three", "3"],
      ],
    );
    // Renamed to what another one is called: that one goes.
    state().addSnippet("Second", "deux", one!.id);
    assert.deepEqual(
      state().snippets.map(({ id, trigger }) => [id, trigger]),
      [
        [one!.id, "Second"],
        [state().snippets[1]!.id, "three"],
      ],
    );
  });
});
