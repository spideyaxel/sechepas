/**
 * Ouvrir une page dans un navigateur précis, sur iPhone.
 *
 * Une appli installée sur l'écran d'accueil ouvre ses liens dans une fenêtre
 * Safari à part : l'élève n'y est connecté à rien, et certains ENT la refusent.
 * Chaque navigateur a sa propre sorte d'adresse, qui l'ouvre pour de bon. Elles
 * viennent du code libre de Telegram pour iOS (`OpenInOptions.swift`).
 */
const avec = (protocole: string) => (url: string) => url.replace(/^https:/, `${protocole}:`);

interface Modele {
  id: string;
  nom: string;
  signe: RegExp;
  vers: (url: string) => string;
  /** Où est son menu, et la ligne qui demande la version ordinateur, avec ses mots à lui. */
  menu: string;
  ligne: string;
  /**
   * Il retient la version ordinateur site par site : la demander ailleurs que
   * dans PRONOTE ne sert à rien. Les autres la gardent pour tout l'onglet, même
   * en changeant de site (c'est ce que fait le code libre de Chrome).
   */
  parSite?: true;
}
export const NAVIGATEURS = [
  {
    id: "safari", nom: "Safari", signe: /^(?!.*(CriOS|FxiOS|EdgiOS|OPT|OPiOS|DuckDuckGo|Ddg)\/).*Version\/.*Safari\//, vers: avec("x-safari-https"),
    menu: "le bouton à gauche de l’adresse", ligne: "Version pour ordinateur", parSite: true,
  },
  { id: "chrome", nom: "Chrome", signe: /CriOS\//, vers: avec("googlechromes"), menu: "⋯", ligne: "Voir la version pour ordinateur" },
  { id: "opera", nom: "Opera", signe: /(OPT|OPiOS)\//, vers: avec("touch-https"), menu: "⋮ en bas à droite", ligne: "Afficher la version bureau" },
  {
    id: "firefox", nom: "Firefox", signe: /FxiOS\//, vers: (url: string) => `firefox://open-url?url=${encodeURIComponent(url)}`,
    menu: "le menu", ligne: "Version ordinateur", parSite: true,
  },
  { id: "edge", nom: "Edge", signe: /EdgiOS\//, vers: avec("microsoft-edge-https"), menu: "le menu", ligne: "Version ordinateur" },
  { id: "duckduckgo", nom: "DuckDuckGo", signe: /(DuckDuckGo|Ddg)\//, vers: (url: string) => `ddgQuickLink://${url}`, menu: "⋯", ligne: "Site en version bureau" },
] as const satisfies Modele[];

/** « autre » : on copie le lien, et l'élève le colle où il veut. */
export type Navigateur = typeof NAVIGATEURS[number]["id"] | "autre";

const AUTRE: Pick<Modele, "menu" | "ligne" | "parSite"> = { menu: "le menu du navigateur", ligne: "Version ordinateur" };
const ANDROID: typeof AUTRE = { menu: "⋮", ligne: "Version pour ordinateur", parSite: true };

/** Comment demander la version ordinateur, avec les mots du navigateur. */
export const gesteOrdi = (navigateur?: Navigateur, apple = true): typeof AUTRE =>
  apple ? NAVIGATEURS.find(({ id }) => id === navigateur) ?? AUTRE : ANDROID;

/** Le navigateur où on est, sur iPhone. En version ordinateur, ils se ressemblent tous. */
export const navigateurActuel = (agent = navigator.userAgent): Navigateur =>
  (/iPhone|iPod/.test(agent) && NAVIGATEURS.find(({ signe }) => signe.test(agent))?.id) || "autre";
