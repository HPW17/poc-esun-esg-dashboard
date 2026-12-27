// Theme switcher: sets data-theme on <html>, remembers the choice, and notifies charts.
(function () {
  var KEY = "esg-theme";

  function read() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function write(value) {
    try { localStorage.setItem(KEY, value); } catch (e) {}
  }
  function updateButton() {
    var btn = document.getElementById("theme-toggle");
    if (!btn) return;
    var dark = document.documentElement.dataset.theme === "dark";
    btn.textContent = dark ? "淺色 Light" : "深色 Dark";
    btn.setAttribute("aria-pressed", String(dark));
  }
  function set(theme) {
    document.documentElement.dataset.theme = theme;
    window.dispatchEvent(new Event("themechange"));
    updateButton();
  }

  var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  set(read() || (prefersDark ? "dark" : "light"));

  document.addEventListener("DOMContentLoaded", function () {
    updateButton();
    var btn = document.getElementById("theme-toggle");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      write(next);
      set(next);
    });
  });
})();
