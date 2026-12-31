// Chargé avant tout le reste pour éviter un flash blanc en mode sombre.
try {
  var theme = localStorage.getItem("theme");
  if (theme === "clair" || theme === "sombre") document.documentElement.dataset.theme = theme;
} catch (_) {}
