/* Avvio dell'applicazione. */
(function () {
  "use strict";
  function start() {
    if (window.UI) window.UI.init();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
