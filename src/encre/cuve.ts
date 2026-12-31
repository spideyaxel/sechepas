import type { Couleurs } from "./bassin";
import { creerToile, enRvb, type Toile } from "./toile";

/*
 * L'encre vue de côté, dans sa cuve. Son niveau dit quelque chose : ce qu'il
 * reste de la journée, la moyenne sur 20, les devoirs faits. La surface est
 * une corde de ressorts : elle clapote quand on la touche ou qu'elle change.
 */
const CUVE = `
uniform sampler2D surface;
uniform float colonnes, maille;
uniform vec3 clair, base, fonce, verre;

float relief(vec2 p, float t) {
  p = mat2(.91, -.41, .41, .91) * p;
  p += vec2(sin(p.y * .47 + 1.3 + t * .3), cos(p.x * .59 - .4)) * 1.05;
  for (float i = 1.; i < 4.; i++) {
    p.x += .66 / i * cos(i * 1.45 * p.y + t * 1.1 + i * 1.7);
    p.y += .60 / i * cos(i * 1.25 * p.x - t * .8 + i * 2.6);
  }
  return sin(p.x * 1.15 + .6) * .55 + cos(p.y * 1.3 - p.x * .35) * .45;
}
void main() {
  vec2 p = vec2(uv.x, 1. - uv.y) * taille;
  // Devant, derrière, et la pente : l'encre a une épaisseur.
  vec3 s = texture(surface, vec2((p.x / maille + 2.5) / colonnes, .5)).xyz;
  float devant = p.y - s.x, derriere = p.y - s.y, epais = max(4., s.x - s.y);

  float t = temps * .14, e = .014;
  vec2 q = vec2(p.x, devant * 1.25) / 150.;
  float h = relief(q, t);
  vec2 pente = vec2(relief(q + vec2(e, 0), t) - h, relief(q + vec2(0, e), t) - h) / e;
  pente = pente / (1. + length(pente) * .6) * .5;
  float lum = dot(normalize(vec3(-pente, 1.)), normalize(vec3(-.42, -.62, .66)));

  // Le verre, éclairé de près par l'encre.
  vec3 c = mix(verre * .72, verre, smoothstep(0., taille.y, p.y));
  c = mix(c, base, .34 * exp(min(derriere, 0.) / 46.));

  // Le dessus de l'encre : clair au fond, avec un reflet qui suit la pente.
  float bord = smoothstep(-.7, .7, derriere);
  vec3 dessus = mix(base, clair, .30 + .34 * clamp(derriere / epais, 0., 1.));
  dessus = mix(dessus, vec3(1), smoothstep(-.05, .55, s.z) * .5 + smoothstep(1.6, 0., derriere) * .35);
  c = mix(c, dessus, bord);

  // Le corps de l'encre.
  float dedans = smoothstep(-.7, .7, devant);
  float fond = clamp(devant / max(90., taille.y * .55), 0., 1.);
  vec3 corps = mix(base, fonce, fond * .62);
  corps = mix(corps, fonce, (1. - smoothstep(.20, .62, lum + h * .12)) * .62);
  corps = mix(corps, clair, smoothstep(.78, 1.02, lum) * .30 * (1. - fond * .5));
  corps = mix(corps, clair, exp(-max(devant, 0.) / 7.) * .55);
  // Le liseré brillant, là où l'encre touche l'air.
  corps = mix(corps, vec3(1), smoothstep(2.4, .4, devant) * .62);

  // Quelques bulles qui remontent.
  for (float i = 0.; i < 7.; i++) {
    float g = fract(sin(i * 91.7 + 4.) * 4375.5);
    float vie = fract(temps * (.045 + g * .05) + g * 7.);
    vec2 centre = vec2((.06 + .88 * fract(g * 13.7)) * taille.x + sin(temps * (1. + g) + i) * 5., mix(taille.y + 12., s.x + 3., vie));
    float rayon = 1.6 + g * 3.4, d = length(p - centre);
    corps = mix(corps, clair, smoothstep(1.1, 0., abs(d - rayon)) * .34 * (1. - vie * vie));
    corps = mix(corps, vec3(1), smoothstep(rayon * .5, 0., length(p - centre + rayon * .35)) * .4);
  }
  c = mix(c, corps, dedans);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.;
  sortie = vec4(c, 1);
}`;

const BORD = 2;
const EPAISSEUR = 13;

export interface Cuve {
  /** Le niveau visé, de 0 (vide) à 1 (pleine), et la place à laisser au-dessus quand elle est pleine. */
  remplir: (niveau: number, haut?: number) => void;
  /** Appuie sur la surface, ou la soulève si la force est négative. */
  pousser: (x: number, force: number, rayon?: number) => void;
  /** Penche toute la cuve un instant. */
  pencher: (force: number) => void;
  /** La hauteur vraiment visible, en partant du bas. */
  decouper: (hauteur: number) => void;
  /** Hauteur de la surface en pixels depuis le haut, et sa pente. */
  lire: (x: number) => [hauteur: number, pente: number];
  arreter: () => void;
}

interface Reglages {
  figee: boolean;
  haut: number;
  /** Ce qu'il reste toujours au fond, en pixels. */
  bas: number;
  depart: number;
  chaqueImage?: (cuve: Cuve, temps: number) => void;
}

export function creerCuve(canvas: HTMLCanvasElement, couleurs: Couleurs & { verre: string }, reglages: Reglages): Cuve | null {
  let colonnes = 4;
  let maille = 8;
  let hauteurs = new Float32Array(4);
  let avant = new Float32Array(4);
  let suivant = new Float32Array(4);
  let pixels = new Float32Array(16);
  let texture: WebGLTexture | null = null;
  let retard = 0;
  let energie = 0;

  let haut = reglages.haut;
  let cible = reglages.depart;
  let niveau = reglages.depart;
  let vitesse = 0;
  let inclinaison = 0;
  let elan = 0;

  const preparer = ({ gl, largeur }: Toile) => {
    maille = Math.max(7, largeur / 110);
    colonnes = Math.ceil(largeur / maille) + 1 + 2 * BORD;
    hauteurs = new Float32Array(colonnes);
    avant = new Float32Array(colonnes);
    suivant = new Float32Array(colonnes);
    pixels = new Float32Array(colonnes * 4);
    if (texture) gl.deleteTexture(texture);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [cle, valeur] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, cle, valeur);
  };

  const PAS = 1 / 75;
  const avancer = () => {
    vitesse += ((cible - niveau) * 26 - vitesse * 5.2) * PAS;
    niveau += vitesse * PAS;
    elan += (-inclinaison * 70 - elan * 3.4) * PAS;
    inclinaison += elan * PAS;
    energie = Math.abs(vitesse) * 40 + Math.abs(elan) + Math.abs(inclinaison) * 6;
    for (let i = 1; i < colonnes - 1; i++) {
      const tension = hauteurs[i - 1] + hauteurs[i + 1] - 2 * hauteurs[i];
      const frein = avant[i - 1] + avant[i + 1] - 2 * avant[i];
      suivant[i] = (hauteurs[i] * 2 - avant[i] + tension * .42 + (tension - frein) * .16) * .982;
      energie = Math.max(energie, Math.abs(suivant[i]));
    }
    // Les parois renvoient les vagues.
    suivant[0] = suivant[1];
    suivant[colonnes - 1] = suivant[colonnes - 2];
    [avant, hauteurs, suivant] = [hauteurs, suivant, avant];
  };

  // La première image peut être dessinée avant la fin de la création.
  let cuve: Cuve | null = null;
  const toile = creerToile(canvas, CUVE, {
    figee: reglages.figee,
    agitee: () => energie > .25,
    redimensionner: preparer,
    avant(actuelle, temps, ecoule) {
      const { gl, regler, hauteur, largeur } = actuelle;
      if (reglages.figee) niveau = cible;
      retard = Math.min(.05, retard + ecoule);
      for (; retard > PAS; retard -= PAS) avancer();

      const repos = hauteur - reglages.bas - niveau * Math.max(0, hauteur - reglages.bas - haut);
      const heure = reglages.figee ? 4 : temps;
      for (let i = 0; i < colonnes; i++) {
        const x = (i - BORD) * maille;
        const houle = Math.sin(x * .017 + heure * 1.25) * 2.6 + Math.sin(x * .031 - heure * .9 + 2) * 1.5;
        const houleFond = Math.sin(x * .015 - heure * 1.05 + 1.2) * 2.8 + Math.sin(x * .027 + heure * .7) * 1.4;
        const penche = (x / largeur - .5) * inclinaison;
        pixels[i * 4] = repos + houle + hauteurs[i] + penche;
        pixels[i * 4 + 1] = Math.min(pixels[i * 4] - 3, repos - EPAISSEUR + houleFond + hauteurs[i] * .72 + penche);
      }
      for (let i = 0; i < colonnes; i++) {
        pixels[i * 4 + 2] = (pixels[Math.min(colonnes - 1, i + 1) * 4] - pixels[Math.max(0, i - 1) * 4]) / (2 * maille);
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, colonnes, 1, 0, gl.RGBA, gl.FLOAT, pixels);
      regler("colonnes", colonnes);
      regler("maille", maille);
      regler("clair", enRvb(couleurs.clair));
      regler("base", enRvb(couleurs.base));
      regler("fonce", enRvb(couleurs.fonce));
      regler("verre", enRvb(couleurs.verre));
      if (cuve) reglages.chaqueImage?.(cuve, temps);
    },
  });
  if (!toile) return null;

  cuve = {
    remplir(nouveau, nouveauHaut = haut) {
      cible = Math.min(1, Math.max(0, nouveau));
      haut = nouveauHaut;
      toile.rafraichir();
    },
    pousser(x, force, rayon = 24) {
      const [centre, largeur] = [x / maille + BORD, Math.max(1.2, rayon / maille)];
      for (let i = Math.max(1, Math.floor(centre - largeur * 2.5)); i <= Math.min(colonnes - 2, centre + largeur * 2.5); i++) {
        hauteurs[i] = Math.max(-34, Math.min(34, hauteurs[i] + force * Math.exp(-(((i - centre) / largeur) ** 2))));
      }
      energie = Math.max(energie, Math.abs(force));
    },
    pencher(force) {
      elan = Math.max(-110, Math.min(110, elan + force));
    },
    lire(x) {
      const place = Math.min(colonnes - 1.001, Math.max(0, x / maille + BORD));
      const [i, reste] = [Math.floor(place), place % 1];
      return [pixels[i * 4] * (1 - reste) + pixels[i * 4 + 4] * reste, pixels[i * 4 + 2] * (1 - reste) + pixels[i * 4 + 6] * reste];
    },
    decouper: toile.decouper,
    arreter: toile.arreter,
  };
  return cuve;
}
