/**
 * What a voice says when the user only wants to hear it. One sentence, and
 * never anything of a document.
 */
import { baseLanguage } from "./sentences";

const SAMPLES: Record<string, string> = {
  en: "Hello, this is how I read your documents.",
  fr: "Bonjour, voici comment je lis vos documents.",
  es: "Hola, así es como leo sus documentos.",
  de: "Guten Tag, so lese ich Ihre Dokumente vor.",
  it: "Buongiorno, ecco come leggo i suoi documenti.",
  pt: "Olá, é assim que leio os seus documentos.",
  nl: "Hallo, zo lees ik uw documenten voor.",
  ar: "مرحبا، هكذا أقرأ مستنداتك.",
};

/** The sample in the language of the voice, else in that of the interface. */
export function sampleFor(voiceLanguage: string, interfaceLanguage: string) {
  return (
    SAMPLES[baseLanguage(voiceLanguage)] ??
    SAMPLES[baseLanguage(interfaceLanguage)] ??
    SAMPLES.en!
  );
}
