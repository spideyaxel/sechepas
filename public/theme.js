// Chargé avant tout le reste pour éviter un flash de la mauvaise couleur.
try {
  var racine = document.documentElement;
  var theme = localStorage.getItem("theme");
  var encre = localStorage.getItem("encre");
  if (theme === "clair" || theme === "sombre") racine.dataset.theme = theme;
  if (/^(violette|verte|rouge|noire)$/.test(encre)) racine.dataset.encre = encre;
  if (localStorage.getItem("animations") === "non") racine.setAttribute("data-calme", "");
} catch (_) {}
