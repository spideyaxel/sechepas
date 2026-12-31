import { calme } from "../apparence";

/** Des gouttes qui giclent par-dessus la page, puis retombent. Le calque disparaît avec la dernière. */
interface Eclat { x: number; y: number; vx: number; vy: number; r: number; couleur: string; poids: number }

let toile: HTMLCanvasElement | null = null;
let eclats: Eclat[] = [];

function dessiner(contexte: CanvasRenderingContext2D, eclat: Eclat) {
  const vitesse = Math.hypot(eclat.vx, eclat.vy);
  const allonge = Math.min(.6, vitesse / 1600);
  contexte.save();
  contexte.translate(eclat.x, eclat.y);
  contexte.rotate(Math.atan2(eclat.vy, eclat.vx));
  contexte.scale(1 + allonge, 1 / (1 + allonge * .7));
  // Une goutte : ronde devant, pointue derrière.
  contexte.beginPath();
  contexte.arc(0, 0, eclat.r, -Math.PI / 2, Math.PI / 2);
  contexte.quadraticCurveTo(-eclat.r * 1.1, eclat.r, -eclat.r * (1.2 + allonge * 1.6), 0);
  contexte.quadraticCurveTo(-eclat.r * 1.1, -eclat.r, 0, -eclat.r);
  contexte.fillStyle = eclat.couleur;
  contexte.fill();
  contexte.beginPath();
  contexte.arc(eclat.r * .1, -eclat.r * .38, eclat.r * .24, 0, 7);
  contexte.fillStyle = "rgb(255 255 255 / 75%)";
  contexte.fill();
  contexte.restore();
}

function lancer() {
  toile = document.createElement("canvas");
  toile.setAttribute("aria-hidden", "true");
  Object.assign(toile.style, { position: "fixed", inset: "0", width: "100%", height: "100%", zIndex: "50", pointerEvents: "none" });
  // Une fenêtre ouverte est au-dessus de tout le reste : les gouttes la suivent.
  (document.querySelector("dialog[open]") ?? document.body).append(toile);
  const finesse = Math.min(devicePixelRatio, 2);
  const [largeur, hauteur] = [innerWidth, innerHeight];
  toile.width = largeur * finesse;
  toile.height = hauteur * finesse;
  const contexte = toile.getContext("2d")!;
  contexte.scale(finesse, finesse);
  let derniere = performance.now();

  const image = (maintenant: number) => {
    const ecoule = Math.min(.034, (maintenant - derniere) / 1000);
    derniere = maintenant;
    contexte.clearRect(0, 0, largeur, hauteur);
    for (const eclat of eclats) {
      eclat.vy += 1900 * eclat.poids * ecoule;
      eclat.vx *= 1 - .9 * ecoule;
      eclat.x += eclat.vx * ecoule;
      eclat.y += eclat.vy * ecoule;
      dessiner(contexte, eclat);
    }
    eclats = eclats.filter(eclat => eclat.y < hauteur + 60 && eclat.r > .4);
    if (eclats.length > 0) requestAnimationFrame(image);
    else {
      toile?.remove();
      toile = null;
    }
  };
  requestAnimationFrame(image);
}

const encres = () => {
  const style = getComputedStyle(document.documentElement);
  return [style.getPropertyValue("--bleu").trim(), style.getPropertyValue("--bleu").trim(), "#ffe021"];
};

function ajouter(nouveaux: Eclat[]) {
  if (calme()) return;
  eclats.push(...nouveaux);
  if (!toile) lancer();
}

/** Une petite gerbe, à l'endroit du doigt. */
export function eclabousser(x: number, y: number, couleurs = encres(), nombre = 18) {
  ajouter(Array.from({ length: nombre }, () => {
    const angle = -Math.PI / 2 + (Math.random() - .5) * 2.5;
    const force = 180 + Math.random() * 420;
    return {
      x, y, vx: Math.cos(angle) * force, vy: Math.sin(angle) * force,
      r: 2 + Math.random() ** 2 * 8, couleur: couleurs[Math.floor(Math.random() * couleurs.length)], poids: .8 + Math.random() * .4,
    };
  }));
  navigator.vibrate?.(12);
}

/** Deux jets depuis les coins, quand il y a quelque chose à fêter. */
export function feter() {
  const couleurs = [...encres(), "#ffe021", "#fff"];
  ajouter(Array.from({ length: 76 }, (_, i) => {
    const gauche = i % 2 === 0;
    const angle = -Math.PI / 2 + (gauche ? 1 : -1) * (.14 + Math.random() * .62);
    const force = Math.min(1500, innerHeight * 1.35) * (.62 + Math.random() * .55);
    return {
      x: gauche ? -8 : innerWidth + 8, y: innerHeight * (.86 + Math.random() * .12),
      vx: Math.cos(angle) * force, vy: Math.sin(angle) * force,
      r: 3 + Math.random() ** 2 * 12, couleur: couleurs[Math.floor(Math.random() * couleurs.length)], poids: .72 + Math.random() * .4,
    };
  }));
  navigator.vibrate?.([12, 60, 12, 60, 30]);
}
