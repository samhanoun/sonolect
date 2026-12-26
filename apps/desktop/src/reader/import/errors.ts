export type ImportErrorCode =
  | "empty"
  | "tooLarge"
  | "unsupported"
  | "legacyWord"
  | "damaged"
  | "passwordNeeded"
  | "passwordWrong"
  | "scannedPdf"
  | "protected"
  | "pdfUnavailable"
  | "cancelled";

/** For logs and tests; the interface has its own words for each code. */
const MESSAGES: Record<ImportErrorCode, string> = {
  empty: "The document has no text.",
  tooLarge: "The document is too large.",
  unsupported: "This kind of file cannot be opened.",
  legacyWord: "Old Word files (.doc) cannot be opened.",
  damaged: "The file is damaged.",
  passwordNeeded: "The file needs a password.",
  passwordWrong: "The password is wrong.",
  scannedPdf: "The PDF has pictures of pages, not text.",
  protected: "The file is protected against copying.",
  pdfUnavailable: "PDF files cannot be opened on this system.",
  cancelled: "The import was cancelled.",
};

/**
 * Why a document could not be imported. The message never says anything about
 * the document itself: it is private.
 */
export class ImportError extends Error {
  readonly code: ImportErrorCode;

  constructor(code: ImportErrorCode) {
    super(MESSAGES[code]);
    this.name = "ImportError";
    this.code = code;
  }
}
