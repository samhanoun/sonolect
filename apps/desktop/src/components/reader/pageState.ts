/**
 * What the reader's page shows, apart from the reading itself. Outside the
 * page, so that an import and the open document are still there when the user
 * comes back from another page.
 */
import { create } from "zustand";
import { useReaderStore } from "../../reader/readerStore";

type ReaderViewState = {
  /** The library, or the open document. */
  place: "library" | "book";
  /** The file being imported, kept while it waits for its password. */
  file: File | null;
  /** The text scrolls with the voice, until the user scrolls it. */
  attached: boolean;
  /** Goes up each time the user moves the voice: the text shows the place. */
  moves: number;
};

export const useReaderView = create<ReaderViewState>(() => ({
  place: useReaderStore.getState().book ? "book" : "library",
  file: null,
  attached: true,
  moves: 0,
}));

export const showLibrary = () => useReaderView.setState({ place: "library" });
export const showBook = () => useReaderView.setState({ place: "book" });

// A document that opens comes on the page, one that goes leaves it.
useReaderStore.subscribe(({ book }, before) => {
  if (book?.id !== before.book?.id)
    useReaderView.setState({
      place: book ? "book" : "library",
      attached: true,
    });
});

const asksPassword = () => {
  const code = useReaderStore.getState().problem?.code;
  return code === "passwordNeeded" || code === "passwordWrong";
};

/** Imports a file. It stays at hand for as long as its password is asked. */
export async function importFile(file: File, password?: string) {
  useReaderView.setState({ file });
  await useReaderStore.getState().importFile(file, password);
  if (useReaderView.getState().file === file && !asksPassword())
    useReaderView.setState({ file: null });
}

/** Gives up on the file that has a password. */
export function forgetFile() {
  useReaderView.setState({ file: null });
  if (asksPassword()) useReaderStore.getState().clearProblem();
}

/** Opens a document of the library, or goes back to it. */
export async function readBook(id: string) {
  if (useReaderStore.getState().book?.id === id) showBook();
  await useReaderStore.getState().openBook(id);
}

/** Moves the voice because the user asked: the text goes along again. */
export function goAlong(move?: () => unknown) {
  void move?.();
  useReaderView.setState(({ moves }) => ({ attached: true, moves: moves + 1 }));
}
