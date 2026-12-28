/** The page of the small window for notes, without the rest of Sonolect. */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import NotesWindow from "./components/NotesWindow";
import { isSupportedLocale, setLocale } from "./i18n";
import { loadSettings, SETTINGS_KEYS } from "./persistence";
// After those of the components, as in the main window. A copy of its own: what
// both pages have in common comes first in a build, and there these would then
// come before the components, in the main window too.
import "./studio.css?notes";
import "./studio-night.css?notes";
import "./studio-day.css?notes";

// The main window says it too, and later than the first picture.
const locale = loadSettings(SETTINGS_KEYS.locale);
if (isSupportedLocale(locale)) setLocale(locale);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <NotesWindow />
  </StrictMode>,
);
