import { useEffect } from "react";
import { useReaderStore } from "../reader/readerStore";
import { PasswordDialog } from "./reader/PasswordDialog";
import { ReaderLibrary } from "./reader/ReaderLibrary";
import { useReaderView } from "./reader/pageState";
import { ReaderView } from "./reader/ReaderView";

/** Documents read aloud: the library, or the one that is open. */
export function StudioSpeech() {
  const book = useReaderStore((state) => state.book);
  const place = useReaderView((state) => state.place);
  useEffect(() => {
    void useReaderStore.getState().load();
  }, []);
  return (
    <>
      {book && place === "book" ? (
        <ReaderView key={book.id} book={book} />
      ) : (
        <ReaderLibrary />
      )}
      <PasswordDialog />
    </>
  );
}
