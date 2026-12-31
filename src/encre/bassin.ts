import { creerToile, enRvb, type Toile } from "./toile";

/*
 * L'encre vue de dessus : une nappe épaisse et brillante qui coule lentement.
 * Chaque toucher y fait des ronds. Les ronds sont calculés ici, sur une petite
 * grille, pour que les objets posés dessus puissent monter et descendre avec.
 */
// Cases de la grille qui dépassent de l'image, de chaque côté.
const BORD = 4;

const ENCRE = `
uniform sampler2D ondes;
uniform vec2 grille;
uniform float maille;
uniform vec3 clair, base, fonce;

// L'encre se replie sur elle-même, comme une pâte qu'on étire en tournant.
float relief(vec2 p, float t) {
  p = mat2(.91, -.41, .41, .91) * p;
  p += vec2(sin(p.y * .47 + 1.3 + t * .3), cos(p.x * .59 - .4)) * 1.05;
  for (float i = 1.; i < 5.; i++) {
    p.x += .66 / i * cos(i * 1.45 * p.y + t * 1.1 + i * 1.7);
    p.y += .60 / i * cos(i * 1.25 * p.x - t * .8 + i * 2.6);
  }
  return sin(p.x * 1.15 + .6) * .55 + cos(p.y * 1.3 - p.x * .35) * .45;
}
float boite(vec2 p, vec2 centre, vec2 demi, float flou) {
  vec2 d = abs(p - centre) - demi;
  return 1. - smoothstep(-flou, flou, length(max(d, 0.)) + min(max(d.x, d.y), 0.));
}
void main() {
  vec2 p = vec2(uv.x, 1. - uv.y) * taille / 165.;
  float t = temps * .16, e = .012;
  float h = relief(p, t);
  vec2 pente = vec2(relief(p + vec2(e, 0), t) - h, relief(p + vec2(0, e), t) - h) / e;
  vec3 rond = texture(ondes, (vec2(uv.x, 1. - uv.y) * taille / maille + 4.5) / grille).xyz;
  // Les plis trop raides feraient du chrome : on les adoucit.
  pente = pente / (1. + length(pente) * .55) * .62 + rond.yz * 4.2;

  vec3 n = normalize(vec3(-pente, 1.));
  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.);
  float lum = dot(n, normalize(vec3(-.42, -.62, .66)));

  vec3 c = mix(fonce, base, smoothstep(.22, .74, lum + h * .16));
  c = mix(c, clair, smoothstep(.72, 1.0, lum) * .62);
  // La lumière traverse les crêtes.
  c += base * clamp(rond.x, -.4, .8) * .7;
  // Une fenêtre, reflétée.
  float fenetre = boite(r.xy, vec2(-.55, -.70), vec2(.10, .05), .13);
  c += (1. - c) * fenetre * .86;
  // Un grain très fin évite les marches dans les dégradés.
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.;
  sortie = vec4(c, 1);
}`;

export interface Bassin {
  /** Fait un rond, en pixels dans le canvas. */
  toucher: (x: number, y: number, force: number, rayon?: number) => void;
  /** Hauteur et pente de l'encre sous un point. */
  lire: (x: number, y: number) => [hauteur: number, penteX: number, penteY: number];
  arreter: () => void;
}

export interface Couleurs { clair: string; base: string; fonce: string }

export function creerBassin(canvas: HTMLCanvasElement, couleurs: Couleurs, options: { figee: boolean; chaqueImage?: (temps: number) => void }): Bassin | null {
  let colonnes = 2;
  let lignes = 2;
  let maille = 10;
  let hauteurs = new Float32Array(4);
  let avant = new Float32Array(4);
  let pixels = new Float32Array(16);
  let energie = 0;
  let retard = 0;
  let texture: WebGLTexture | null = null;

  const preparer = ({ gl, largeur, hauteur }: Toile) => {
    maille = Math.max(9, Math.sqrt(largeur * hauteur / 6500));
    colonnes = Math.ceil(largeur / maille) + 1 + 2 * BORD;
    lignes = Math.ceil(hauteur / maille) + 1 + 2 * BORD;
    hauteurs = new Float32Array(colonnes * lignes);
    avant = new Float32Array(colonnes * lignes);
    pixels = new Float32Array(colonnes * lignes * 4);
    if (texture) gl.deleteTexture(texture);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [cle, valeur] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, cle, valeur);
  };

  /** Équation des vagues : chaque case est tirée vers la moyenne de ses voisines. */
  const avancer = () => {
    energie = 0;
    for (let y = 1; y < lignes - 1; y++) {
      for (let i = y * colonnes + 1, fin = i + colonnes - 2; i < fin; i++) {
        const voisines = (hauteurs[i - 1] + hauteurs[i + 1] + hauteurs[i - colonnes] + hauteurs[i + colonnes]) * .5;
        avant[i] = (hauteurs[i] + (voisines - 2 * hauteurs[i]) * .62 + (hauteurs[i] - avant[i])) * .988;
        energie = Math.max(energie, Math.abs(avant[i]));
      }
    }
    [hauteurs, avant] = [avant, hauteurs];
  };

  const toile = creerToile(canvas, ENCRE, {
    figee: options.figee,
    agitee: () => energie > .02,
    redimensionner: preparer,
    avant(actuelle, temps, ecoule) {
      const { gl, regler } = actuelle;
      if (!texture) preparer(actuelle);
      if (energie > .001) {
        retard = Math.min(.05, retard + ecoule);
        for (; retard > 1 / 75; retard -= 1 / 75) avancer();
      }
      for (let y = 0, i = 0; y < lignes; y++) {
        for (let x = 0; x < colonnes; x++, i++) {
          pixels[i * 4] = hauteurs[i];
          pixels[i * 4 + 1] = x > 0 && x < colonnes - 1 ? (hauteurs[i + 1] - hauteurs[i - 1]) * .5 : 0;
          pixels[i * 4 + 2] = y > 0 && y < lignes - 1 ? (hauteurs[i + colonnes] - hauteurs[i - colonnes]) * .5 : 0;
        }
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, colonnes, lignes, 0, gl.RGBA, gl.FLOAT, pixels);
      regler("grille", [colonnes, lignes]);
      regler("maille", maille);
      regler("clair", enRvb(couleurs.clair));
      regler("base", enRvb(couleurs.base));
      regler("fonce", enRvb(couleurs.fonce));
      options.chaqueImage?.(temps);
    },
  });
  if (!toile) return null;

  return {
    toucher(x, y, force, rayon = 26) {
      const [cx, cy, r] = [x / maille + BORD, y / maille + BORD, Math.max(1.2, rayon / maille)];
      for (let j = Math.max(1, Math.floor(cy - r * 2)); j <= Math.min(lignes - 2, cy + r * 2); j++) {
        for (let i = Math.max(1, Math.floor(cx - r * 2)); i <= Math.min(colonnes - 2, cx + r * 2); i++) {
          const d = ((i - cx) ** 2 + (j - cy) ** 2) / (r * r);
          hauteurs[j * colonnes + i] -= force * Math.exp(-d);
        }
      }
      energie = Math.max(energie, Math.abs(force));
    },
    lire(x, y) {
      const colonne = Math.min(colonnes - 1, Math.max(0, Math.round(x / maille) + BORD));
      const i = Math.min(lignes - 1, Math.max(0, Math.round(y / maille) + BORD)) * colonnes + colonne;
      return [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]];
    },
    arreter: toile.arreter,
  };
}
