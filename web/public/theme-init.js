(function () {
  var theme = "dark";
  var lang = "en";
  try {
    var saved = localStorage.getItem("df-theme");
    if (saved === "light" || saved === "dark") theme = saved;
    else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) theme = "light";
    // The interface language (web/src/lib/i18n.tsx), so <html lang> is right before the app renders.
    if (localStorage.getItem("df-lang") === "hi") lang = "hi";
  } catch (e) {}
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("lang", lang);
})();
