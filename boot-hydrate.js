if ("scrollRestoration" in window.history) {
  window.history.scrollRestoration = "manual";
}
window.scrollTo(0, 0);
(function () {
  var docEl = document.documentElement;
  docEl.classList.add("phiten-hydrating");
  window.__phitenHydrateTimer = setTimeout(function () {
    docEl.classList.remove("phiten-hydrating");
  }, 1800);
  if (window.location.protocol === "http:" || window.location.protocol === "https:") {
    window.__phitenContentPromise = fetch("api.php?action=get_content", { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) return null;
        var ct = (r.headers.get("content-type") || "").toLowerCase();
        if (ct.indexOf("json") === -1) return null;
        return r.json();
      })
      .catch(function () { return null; });
  }
})();
