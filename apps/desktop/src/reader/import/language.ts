import type { Block } from "../types";

/**
 * Very common words of each language the reader knows. A word that several
 * languages share says less about each of them.
 */
const COMMON_WORDS = {
  en: "the of and to in a is was that it he she for on with as his her they at be this had not are but from or have an which you were would there their been has when who will more no if out so said what up its about into than them can only other time some could these two may then do any my now such like our over me even most after also did many before must through where much your way well down should because each just those how too little good very make own see never still us being i we",
  fr: "le la les de des du un une et est en que qui dans pour pas sur ce il elle ne se au aux avec par plus son sa ses mais ou où comme tout nous vous leur sont était avait lui on cette ces fait être avoir sans même aussi bien si deux peut encore alors après très là je tu me te mon ma mes ils elles c d l n qu j s y été dit cela ça rien jamais toujours quand donc car moi notre votre leurs étaient avaient entre sous faire autre autres",
  de: "der die das und ist in den von zu mit sich auf für nicht ein eine als auch es an er sie so dass daß wie im dem des war hat werden aus bei nach noch nur wird sind oder aber vor zur zum bis mehr durch man sein wurde kann wenn hatte über ich ihr ihm ihn wir uns du mir mich einen einem einer eines haben waren da hier dann doch schon seine seiner ihre ihrer mein sehr was wer unter gegen ohne wieder immer nichts etwas",
  es: "el la los las de del y que en un una es se no por con para su al lo como más pero sus le ya o este sí porque esta entre cuando muy sin sobre también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mí antes algunos qué unos yo otro otras otra él tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros era fue había ser son está han si",
  it: "il lo la i gli le di del della dei delle da in un una uno e è che non per con si su al alla ai alle come più ma sono anche se ha era nel nella dal dalla suo sua loro questo questa quando perché cosa essere stato hanno aveva dopo solo due molto dove chi mi ti ci noi voi lui lei io quello quella tutto tutti ancora senza così ogni prima poi già mai fu degli negli sul sulla sempre niente o ed ad l d c dell all",
  pt: "o a os as de do da dos das e que em um uma é não se na no nas nos por com para como mais mas ao aos foi ele ela seu sua ou quando muito já eu também só pelo pela até isso entre era depois sem mesmo ter seus quem me esse eles você essa num nem suas às minha numa elas qual nós lhe deles essas esses pelas este dele tu te vocês vos lhes meus são está havia ser tinha foram então ainda à",
  nl: "de het een en van ik te dat die in is niet je op aan met als voor zijn er maar om hem dan zou of wat mijn men dit zo door over ze zich bij ook tot uit mij heeft hebben heb nog wordt kan geen worden was naar wel deze haar hun had kunnen moet zal werd al niets tegen veel iets meer waar daar toen nu hij zij wij ons onder altijd zonder iemand",
} as const;

type Latin = keyof typeof COMMON_WORDS;
const LATIN = Object.keys(COMMON_WORDS) as Latin[];

/** What each word says: a share for each language that has it. */
const WEIGHTS = (() => {
  const weights = new Map<string, Partial<Record<Latin, number>>>();
  for (const language of LATIN)
    for (const word of COMMON_WORDS[language].split(" "))
      weights.set(word, { ...weights.get(word), [language]: 1 });
  for (const shares of weights.values()) {
    const languages = Object.keys(shares) as Latin[];
    for (const one of languages) shares[one] = 1 / languages.length;
  }
  return weights;
})();

const SAMPLES = 8;
const SAMPLE_CHARACTERS = 2_500;

/**
 * The language of a text ("en", "fr", "de", "es", "it", "pt", "nl", "ar"), or
 * undefined when it is another one or the text is too short to tell. Reads a
 * few passages from the start to the end: a book in French may open with a
 * page in English.
 */
export function detectLanguage(text: string): string | undefined {
  const sample = takeSample(text);
  const letters = sample.match(/\p{L}/gu)?.length ?? 0;
  if (letters === 0) return undefined;
  const arabic = sample.match(/\p{Script=Arabic}/gu)?.length ?? 0;
  if (arabic > letters / 2) {
    // Letters that Persian and Urdu have and Arabic has not.
    const others = sample.match(/[پچژگکیے]/gu)?.length ?? 0;
    return others > arabic / 50 ? undefined : "ar";
  }
  return latinLanguage(sample);
}

function latinLanguage(sample: string): string | undefined {
  const words =
    sample
      .toLowerCase()
      .normalize("NFC")
      .match(/\p{L}+/gu) ?? [];
  const scores = new Map<Latin, number>(LATIN.map((one) => [one, 0]));
  for (const word of words) {
    const shares = WEIGHTS.get(word);
    if (!shares) continue;
    for (const language of Object.keys(shares) as Latin[])
      scores.set(
        language,
        (scores.get(language) ?? 0) + (shares[language] ?? 0),
      );
  }
  const [first, second] = [...scores].sort((a, b) => b[1] - a[1]);
  if (!first || !second) return undefined;
  const [language, score] = first;
  // One common word is not enough, and in a longer text they are frequent.
  if (score < 1 || score / words.length < 0.1) return undefined;
  return score > second[1] * 1.25 ? language : undefined;
}

function takeSample(text: string): string {
  if (text.length <= SAMPLES * SAMPLE_CHARACTERS) return text;
  const passages: string[] = [];
  for (let at = 0; at < SAMPLES; at += 1) {
    const start = Math.floor(((at + 0.5) / SAMPLES) * text.length);
    passages.push(text.slice(start, start + SAMPLE_CHARACTERS));
  }
  return passages.join(" ");
}

/** The language of a document, without joining a whole book into one text. */
export function detectBlocksLanguage(
  blocks: readonly Block[],
): string | undefined {
  const step = Math.max(1, Math.floor(blocks.length / 200));
  const passages: string[] = [];
  for (let at = 0; at < blocks.length; at += step) {
    const block = blocks[at];
    if (block && block.kind !== "note")
      passages.push(block.text.slice(0, 1_000));
  }
  return detectLanguage(passages.join(" "));
}

/**
 * The language to keep when the file also names one. Files often name the
 * wrong one of the languages the text can be checked against ("en" by
 * default), but only they know about the others.
 */
export function chooseLanguage(
  detected: string | undefined,
  declared: string | null | undefined,
): string | undefined {
  const base = /^[a-z]{2,3}(?=$|[-_])/i.exec(declared?.trim() ?? "")?.[0];
  const named = base && !/^(?:und|mul|zxx)$/i.test(base);
  if (!named) return detected;
  const tag = base.toLowerCase();
  const checkable = tag === "ar" || (LATIN as string[]).includes(tag);
  return checkable ? (detected ?? tag) : tag;
}
