/**
 * Ouvrir une page dans un navigateur précis, sur iPhone.
 *
 * Une appli installée sur l'écran d'accueil ouvre ses liens dans une fenêtre
 * Safari à part : l'élève n'y est connecté à rien, et certains ENT la refusent.
 * Chaque navigateur a sa propre sorte d'adresse, qui l'ouvre pour de bon. Elles
 * viennent du code libre de Telegram pour iOS (`OpenInOptions.swift`).
 */
const avec = (protocole: string) => (url: string) => url.replace(/^https:/, `${protocole}:`);

export const NAVIGATEURS = [
  { id: "safari", nom: "Safari", vers: avec("x-safari-https") },
  { id: "chrome", nom: "Chrome", vers: avec("googlechromes") },
  { id: "opera", nom: "Opera", vers: avec("touch-https") },
  { id: "firefox", nom: "Firefox", vers: (url: string) => `firefox://open-url?url=${encodeURIComponent(url)}` },
  { id: "edge", nom: "Edge", vers: avec("microsoft-edge-https") },
  { id: "duckduckgo", nom: "DuckDuckGo", vers: (url: string) => `ddgQuickLink://${url}` },
] as const;

/** « autre » : on copie le lien, et l'élève le colle où il veut. */
export type Navigateur = typeof NAVIGATEURS[number]["id"] | "autre";
