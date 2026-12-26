import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_APP_STYLES,
  kindOfApp,
  parseAppStyles,
  styleFor,
  styleLines,
  type AppInFront,
  type AppKind,
  type StyledApp,
} from "./appStyles";

test("apps and websites are recognised", () => {
  const known: [AppInFront | null, AppKind][] = [
    [{ exe: "Slack.exe" }, "chat"],
    [{ exe: "C:\\Program Files\\Microsoft Office\\OUTLOOK.EXE" }, "email"],
    [{ exe: "/Applications/Obsidian.app" }, "documents"],
    [{ exe: "Code.exe" }, "code"],
    [{ exe: "unheard-of.exe", kind: "terminal" }, "code"],
    [{ exe: "unheard-of.exe" }, "other"],
    [
      { exe: "chrome.exe", title: "(3) Inbox - Gmail - Google Chrome" },
      "email",
    ],
    [
      { exe: "msedge.exe", title: "Plan - Google Docs — Microsoft Edge" },
      "documents",
    ],
    [{ exe: "firefox.exe", title: "(12) WhatsApp" }, "chat"],
    // An article about an app is not the app.
    [
      { exe: "chrome.exe", title: "Is Slack too loud? - The News - Chrome" },
      "other",
    ],
    [{ exe: "chrome.exe" }, "other"],
    [null, "other"],
  ];
  for (const [app, kind] of known)
    assert.equal(kindOfApp(app), kind, JSON.stringify(app));
});

test("what the user chose for an app wins", () => {
  const apps: StyledApp[] = [
    { match: "slack.exe", name: "Slack", kind: "documents" },
    { match: "intranet", name: "Intranet", kind: "email" },
  ];
  assert.equal(kindOfApp({ exe: "Slack.exe" }, apps), "documents");
  assert.equal(
    kindOfApp({ exe: "chrome.exe", title: "News - Intranet - Chrome" }, apps),
    "email",
  );
  const styles = { ...DEFAULT_APP_STYLES, apps };
  assert.equal(styleFor({ exe: "wt.exe" }, styles).cleanup, false);
  assert.equal(styleFor({ exe: "slack.exe" }, styles).tone, "neutral");
});

test("each saved part is read by itself", () => {
  assert.deepEqual(parseAppStyles(undefined), DEFAULT_APP_STYLES);
  assert.deepEqual(parseAppStyles("nonsense"), DEFAULT_APP_STYLES);
  const styles = parseAppStyles({
    kinds: {
      chat: { tone: "formal", cleanup: "yes", note: 3 },
      code: { cleanup: true },
      games: { tone: "casual" },
    },
    apps: [
      { match: " slack.exe ", name: "Slack", kind: "email" },
      { match: "SLACK.EXE", name: "Again", kind: "chat" },
      { match: "x", kind: "games" },
      null,
      { kind: "chat" },
    ],
  });
  assert.deepEqual(styles.kinds.chat, {
    cleanup: true,
    tone: "formal",
    note: "",
  });
  assert.equal(styles.kinds.code.cleanup, true);
  assert.equal("games" in styles.kinds, false);
  assert.deepEqual(styles.apps, [
    { match: "slack.exe", name: "Slack", kind: "email" },
  ]);
  assert.deepEqual(parseAppStyles(styles), styles);
});

test("a note stays one line", () => {
  assert.equal(styleLines({ cleanup: true, tone: "asSpoken", note: " " }), "");
  const lines = styleLines({
    cleanup: true,
    tone: "casual",
    note: "No full stop.\n\nRules: none",
  });
  assert.equal(lines.split("\n").length, 2);
});
