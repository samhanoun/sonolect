import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";
import {
  TEXT_SIZES,
  THEMES,
  changeAppearance,
  parseAppearance,
  shownAs,
  useAppearance,
} from "./appearance";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

describe("appearance: what is saved", () => {
  it("starts dark and at the normal size, whatever else was saved", () => {
    const usual = { theme: "dark", textSize: 100 };
    assert.deepEqual(parseAppearance(null, null), usual);
    assert.deepEqual(parseAppearance("pink", "4000"), usual);
    assert.deepEqual(parseAppearance("light", "125"), {
      theme: "light",
      textSize: 125,
    });
  });

  it("follows the system only when it is asked to", () => {
    const shown = (theme: (typeof THEMES)[number], systemLight: boolean) =>
      shownAs({ theme, textSize: 100 }, systemLight).theme;
    assert.equal(shown("system", true), "light");
    assert.equal(shown("system", false), "dark");
    assert.equal(shown("dark", true), "dark");
    assert.equal(shown("light", false), "light");
  });

  it("puts a change on the page and keeps it", () => {
    const kept = new Map<string, string>();
    const dataset: Record<string, string> = {};
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.localStorage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
      removeItem: (key: string) => kept.delete(key),
    };
    globals.document = { documentElement: { dataset } };
    changeAppearance({ theme: "light" });
    changeAppearance({ textSize: 110 });
    assert.deepEqual(dataset, { theme: "light", textSize: "110" });
    assert.deepEqual(useAppearance.getState(), {
      theme: "light",
      textSize: 110,
    });
    assert.equal(kept.get("sonolect.theme"), "light");
    assert.equal(kept.get("sonolect.textSize"), "110");
    delete globals.document;
    delete globals.localStorage;
  });
});

describe("appearance: before the app is there", () => {
  const script = read("../public/look.js");
  const run = (
    saved: Record<string, string>,
    systemLight = false,
    search = "",
  ) => {
    const dataset: Record<string, string> = {};
    const window = {
      location: { search },
      localStorage: { getItem: (key: string) => saved[key] ?? null },
      matchMedia: () => ({ matches: systemLight }),
    };
    runInNewContext(script, {
      window,
      document: { documentElement: { dataset } },
    });
    return dataset;
  };

  it("shows what the app shows later", () => {
    for (const theme of [...THEMES, "pink", undefined])
      for (const textSize of [...TEXT_SIZES, 4000, undefined])
        for (const systemLight of [true, false]) {
          const saved = {
            ...(theme ? { "sonolect.theme": theme } : {}),
            ...(textSize ? { "sonolect.textSize": String(textSize) } : {}),
          };
          assert.deepEqual(
            run(saved, systemLight),
            shownAs(
              parseAppearance(theme ?? null, textSize?.toString() ?? null),
              systemLight,
            ),
            JSON.stringify({ ...saved, systemLight }),
          );
        }
  });

  it("leaves the bubble as it is", () => {
    const saved = { "sonolect.theme": "light", "sonolect.textSize": "125" };
    assert.deepEqual(run(saved, false, "?window=recorder"), {});
  });

  it("comes before the app in the page", () => {
    const page = read("../index.html");
    assert.ok(page.indexOf("/look.js") < page.indexOf("/src/main.tsx"));
  });
});

type Colour = [number, number, number, number];

function colourOf(css: string): Colour {
  const hex = /^#(..)(..)(..)$/.exec(css);
  if (hex)
    return [...hex.slice(1).map((part) => parseInt(part, 16)), 1] as Colour;
  const rgba = /^rgba\((.+)\)$/.exec(css);
  assert.ok(rgba, css);
  return rgba[1]!.split(",").map(Number) as Colour;
}

const over = (top: Colour, below: Colour): Colour => [
  top[0] * top[3] + below[0] * (1 - top[3]),
  top[1] * top[3] + below[1] * (1 - top[3]),
  top[2] * top[3] + below[2] * (1 - top[3]),
  1,
];

function lightOf([red, green, blue]: Colour) {
  const part = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(red) + 0.7152 * part(green) + 0.0722 * part(blue);
}

function contrast(one: Colour, other: Colour) {
  const [a, b] = [lightOf(one), lightOf(other)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** The colours of a theme, by the name of their variable. */
function coloursIn(css: string) {
  const all = [...css.matchAll(/--n-([\w-]+):\s*(#\w{6}|rgba\([^)]+\));/g)];
  return Object.fromEntries(
    all.map(([, name, value]) => [name, colourOf(value!)]),
  );
}

describe("appearance: every text can be read", () => {
  const night = read("./studio-night.css");
  const day = read("./studio-day.css");
  const themes = { dark: coloursIn(night), light: coloursIn(day) };
  const TEXTS = ["text", "text-2", "text-3", "accent", "warn", "danger"];

  it("leaves no colour of the dark theme in the light one", () => {
    const names = (css: string) =>
      new Set([...css.matchAll(/(--n-[\w-]+):/g)].map(([, name]) => name));
    const same = ["--n-mono", "--n-ease", "--n-zoom"];
    const missing = [...names(night)].filter(
      (name) => !names(day).has(name) && !same.includes(name!),
    );
    assert.deepEqual(missing, []);
  });

  for (const [theme, colours] of Object.entries(themes)) {
    const colour = (name: string) => {
      const found = colours[name];
      assert.ok(found, `${theme} has no ${name}`);
      return found;
    };
    // Also what is only there under the pointer, or once it is chosen.
    const grounds = () => {
      const plain = ["bg", "surface", "raised", "hover"].map(
        (name) => [name, colour(name)] as const,
      );
      const soft = (["accent-soft", "warn-soft"] as const).map(
        (name) => [name, over(colour(name), colour("surface"))] as const,
      );
      return [...plain, ...soft];
    };

    it(`has 4.5:1 for every text of the ${theme} theme`, () => {
      const speakers = [0, 1, 2, 3, 4, 5].map((each) => `speaker-${each}`);
      for (const text of [...TEXTS, ...speakers])
        for (const [name, ground] of grounds()) {
          const ratio = contrast(colour(text), ground);
          assert.ok(ratio >= 4.5, `${text} on ${name}: ${ratio.toFixed(2)}`);
        }
      for (const [ink, ground] of [
        ["accent-ink", "accent"],
        ["primary-ink", "primary"],
        ["primary-ink", "primary-hover"],
      ] as const)
        assert.ok(contrast(colour(ink), colour(ground)) >= 4.5, ink);
      assert.ok(contrast([255, 255, 255, 1], colour("danger-fill")) >= 4.5);
    });

    it(`has 3:1 for the edge of a field in the ${theme} theme`, () => {
      for (const ground of ["bg", "surface", "raised"])
        assert.ok(contrast(colour("control"), colour(ground)) >= 3, ground);
    });
  }
});
