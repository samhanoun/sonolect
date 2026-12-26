/** Numbers said in words, written as digits, in English and French. */

const UNITS: Record<string, number> = {};
const add = (words: string, from: number, step = 1) =>
  words.split(" ").forEach((word, index) => {
    UNITS[word] = from + index * step;
  });
add("zero one two three four five six seven eight nine ten eleven twelve", 0);
add("thirteen fourteen fifteen sixteen seventeen eighteen nineteen", 13);
add("zéro un deux trois quatre cinq six sept huit neuf dix onze douze", 0);
add("treize quatorze quinze seize", 13);
UNITS.une = 1;

const TENS: Record<string, number> = {};
"twenty thirty forty fifty sixty seventy eighty ninety"
  .split(" ")
  .forEach((word, index) => (TENS[word] = 20 + index * 10));
"vingt trente quarante cinquante soixante septante huitante nonante"
  .split(" ")
  .forEach((word, index) => (TENS[word] = 20 + index * 10));
TENS.vingts = 20;

const HUNDREDS = new Set(["hundred", "cent", "cents"]);
const SCALES: Record<string, number> = {
  thousand: 1e3,
  mille: 1e3,
  million: 1e6,
  millions: 1e6,
  billion: 1e9,
  milliard: 1e9,
  milliards: 1e9,
};
const FRENCH = /^(?:cents?|mille|milliards?|et)$/;

const isScale = (word: string) => HUNDREDS.has(word) || word in SCALES;
const isNumberWord = (word: string) =>
  word in UNITS || word in TENS || isScale(word);

/** The number a run of words says, and how many of them it takes. */
function readNumber(words: readonly string[]): { value: number; used: number } {
  let total = 0;
  let group = 0;
  // The smallest step taken in this group: "twenty" may be followed by "six",
  // "six" by nothing but "hundred".
  let step = 1000;
  let used = 0;
  let at = 0;
  for (; at < words.length; at += 1) {
    const word = words[at]!;
    if (word === "and" || word === "et") {
      // "a hundred and five", "vingt et un": only inside a number.
      if (!used || !isNumberWord(words[at + 1] ?? "")) break;
      if (word === "and" && group % 100) break;
      if (word === "et" && !/^(?:une?|onze)$/.test(words[at + 1]!)) break;
      continue;
    }
    const unit = UNITS[word];
    const ten = TENS[word];
    if (unit !== undefined) {
      // "soixante-dix", "quatre-vingt-douze": 60 and 80 go on to 19.
      const long = group % 100 === 60 || group % 100 === 80;
      if (!(
        unit < step ||
        (long &&
          /^(?:di|on|do|tr|qu|se)/.test(word) &&
          unit < 20 &&
          step === 10)
      ))
        break;
      if (unit === 0 && used) break;
      group += unit;
      step = unit === 10 && long ? 10 : 1;
    } else if (ten !== undefined) {
      if (word.startsWith("vingt") && group % 100 === 4 && step === 1) {
        // Quatre-vingts.
        group += 76;
        step = 10;
      } else {
        if (step <= 10) break;
        group += ten;
        step = 10;
      }
    } else if (HUNDREDS.has(word)) {
      if (group % 100 > 9 || (group >= 100 && step <= 100)) break;
      group = (group || 1) * 100;
      step = 100;
    } else if (SCALES[word]) {
      if (!used && !FRENCH.test(word)) break;
      total += (group || 1) * SCALES[word];
      group = 0;
      step = 1000;
    } else break;
    used = at + 1;
  }
  return { value: total + group, used };
}

const RUN = /\p{L}[\p{L}\p{M}]*(?:[- ]\p{L}[\p{L}\p{M}]*)*/gu;
const PERCENT = /^[ ](?:percent|per cent|pour cent)(?![\p{L}\p{M}])/iu;

/**
 * Writes numbers from 10 up as digits, and any number before "percent" or
 * around a decimal "point": "vingt-cinq pour cent" is "25 %".
 */
export function numbersAsDigits(text: string): string {
  return text.replace(RUN, (run) => {
    const parts = run.split(/([- ])/);
    let result = "";
    for (let at = 0; at < parts.length;) {
      const ahead = parts.slice(at);
      const words = ahead
        .filter((_, index) => index % 2 === 0)
        .map((word) => word.toLowerCase());
      const first = words[0] === "a" && words[1] === "hundred" ? 1 : 0;
      const whole = readNumber(words.slice(first));
      const separator = parts[at + 1] ?? "";
      if (!whole.used) {
        result += parts[at]! + separator;
        at += 2;
        continue;
      }
      let used = first + whole.used;
      let written = String(whole.value);
      // "twenty twenty-six" is a year.
      const next = readNumber(words.slice(used));
      if (
        whole.value >= 10 &&
        whole.value < 100 &&
        next.value >= 10 &&
        next.value < 100
      ) {
        written += next.value;
        used += next.used;
      }
      // "two point five", "deux virgule cinq": digit by digit, or a number.
      const mark = words[used];
      if (mark === "point" || mark === "virgule") {
        let digits = "";
        let taken = used + 1;
        const scale = words.findIndex(
          (word, index) => index >= taken && isScale(word),
        );
        for (;;) {
          const decimal = readNumber(
            words.slice(taken, scale < 0 ? undefined : scale),
          );
          if (!decimal.used || decimal.value > 99) break;
          digits += decimal.value;
          taken += decimal.used;
        }
        if (digits) {
          written += (mark === "point" ? "." : ",") + digits;
          used = taken;
          // "3.5 million": the word belongs to the whole amount, and stays.
          if (used === scale) {
            written += parts[at + used * 2 - 1]! + parts[at + used * 2]!;
            used += 1;
          }
        }
      }
      const rest = ahead.slice(used * 2 - 1).join("");
      const percent = PERCENT.exec(rest)?.[0];
      if (percent) {
        const french = /pour/i.test(percent);
        result += written + (french ? "\u00a0%" : "%");
        used += percent.trim().split(" ").length;
      } else if (whole.value >= 10 || /[.,]/.test(written)) result += written;
      else result += ahead.slice(0, used * 2 - 1).join("");
      at += used * 2;
      result += parts[at - 1] ?? "";
    }
    return result;
  });
}
