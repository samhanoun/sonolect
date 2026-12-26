export const MAX_FILE_BYTES = 200 * 1024 * 1024;

/**
 * The most tags in one part of a Word file or of a book. The web engine reads
 * a part in one go: the window does not answer and nothing can cancel it. So
 * many take it about five seconds. A long novel has a tenth of them.
 */
export const MAX_TAGS = 2_000_000;

/** About ten very long novels, and more than the page can show at ease. */
export const MAX_CHARACTERS = 20_000_000;

/**
 * A paragraph longer than this is cut in two at the end of a sentence: a
 * whole book pasted without a line break would be one block, too heavy to
 * show and to split into sentences in one go.
 */
export const MAX_BLOCK_CHARACTERS = 20_000;
