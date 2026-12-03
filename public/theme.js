// Applique le thème avant le premier affichage (évite un flash clair en mode sombre).
// Préférence enregistrée par l'application : "system", "light" ou "dark".
(function () {
  var preference = "system";
  try {
    preference = JSON.parse(localStorage.getItem("lexis-theme")) || "system";
  } catch {
    // Stockage indisponible : on suit le système.
  }
  var dark = preference === "dark" || (preference !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
