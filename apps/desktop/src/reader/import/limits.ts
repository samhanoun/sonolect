export const MAX_FILE_BYTES = 200 * 1024 * 1024;

/** About ten very long novels, and more than the page can show at ease. */
export const MAX_CHARACTERS = 20_000_000;

/**
 * A paragraph longer than this is cut in two at the end of a sentence: a
 * whole book pasted without a line break would be one block, too heavy to
 * show and to split into sentences in one go.
 */
export const MAX_BLOCK_CHARACTERS = 20_000;
