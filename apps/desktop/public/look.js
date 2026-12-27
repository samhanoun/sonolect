// The theme and the size of the texts, before the first picture: the app
// itself comes later, and would change what the user already sees. It says the
// same as `shownAs` in src/appearance.ts; a test compares the two.
(function () {
  // The bubble keeps its own dark glass and its own size.
  if (/[?&]window=recorder(&|$)/.test(window.location.search)) return;
  function saved(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  var theme = saved("sonolect.theme");
  var light =
    theme === "light" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: light)").matches);
  var size = saved("sonolect.textSize");
  var root = document.documentElement;
  root.dataset.theme = light ? "light" : "dark";
  root.dataset.textSize = /^(110|125|150)$/.test(size || "") ? size : "100";
})();
