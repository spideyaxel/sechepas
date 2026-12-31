/**
 * Le strict nécessaire pour dessiner de l'encre avec la carte graphique : un
 * rectangle, un programme, et une boucle qui s'arrête dès qu'on ne la voit plus.
 */

const SOMMETS = `#version 300 es
in vec2 coin;
out vec2 uv;
void main() { uv = coin * .5 + .5; gl_Position = vec4(coin, 0, 1); }`;

const ENTETE = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 sortie;
uniform vec2 taille;
uniform float temps;
`;

export type Valeur = number | readonly number[];

export interface Toile {
  gl: WebGL2RenderingContext;
  /** Range une valeur pour le programme. Les tableaux de 2, 3 ou 4 nombres deviennent des vecteurs. */
  regler(nom: string, valeur: Valeur): void;
  largeur: number;
  hauteur: number;
  /** Ne dessine que le bas, sur cette hauteur : le reste de la toile est caché. */
  decouper(hauteur: number): void;
  /** Redessine l'image fixe, quand on ne veut pas d'animation. */
  rafraichir(): void;
  arreter(): void;
}

interface Options {
  /** Appelée avant chaque image, avec l'heure et le temps écoulé, en secondes. */
  avant: (toile: Toile, temps: number, ecoule: number) => void;
  /** Vrai tant que quelque chose bouge vite : sinon, on se contente de 30 images par seconde. */
  agitee?: () => boolean;
  /** Une seule image, pour ceux qui ne veulent pas d'animation. */
  figee?: boolean;
  redimensionner?: (toile: Toile) => void;
}

function compiler(gl: WebGL2RenderingContext, fragment: string): WebGLProgram | null {
  const programme = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, SOMMETS], [gl.FRAGMENT_SHADER, ENTETE + fragment]] as const) {
    const nuanceur = gl.createShader(type);
    if (!nuanceur) return null;
    gl.shaderSource(nuanceur, source);
    gl.compileShader(nuanceur);
    if (import.meta.env.DEV && !gl.getShaderParameter(nuanceur, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(nuanceur));
    gl.attachShader(programme, nuanceur);
  }
  gl.linkProgram(programme);
  return gl.getProgramParameter(programme, gl.LINK_STATUS) ? programme : null;
}

/** Renvoie `null` si l'appareil ne sait pas faire : l'appelant garde alors son fond en CSS. */
export function creerToile(canvas: HTMLCanvasElement, fragment: string, options: Options): Toile | null {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  const programme = gl && compiler(gl, fragment);
  if (!gl || !programme) return null;

  gl.useProgram(programme);
  gl.enable(gl.SCISSOR_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(programme, "coin"));
  gl.vertexAttribPointer(gl.getAttribLocation(programme, "coin"), 2, gl.FLOAT, false, 0, 0);

  const places = new Map<string, WebGLUniformLocation | null>();
  let qualite = 1;
  let image = 0;
  let visible = true;
  let finie = false;
  let derniere = 0;
  let lentes = 0;
  let visibleEnBas = Infinity;

  const toile: Toile = {
    gl,
    largeur: 0,
    hauteur: 0,
    regler(nom, valeur) {
      if (!places.has(nom)) places.set(nom, gl.getUniformLocation(programme, nom));
      const place = places.get(nom)!;
      if (typeof valeur === "number") gl.uniform1f(place, valeur);
      else if (valeur.length === 2) gl.uniform2fv(place, valeur);
      else if (valeur.length === 3) gl.uniform3fv(place, valeur);
      else gl.uniform4fv(place, valeur);
    },
    decouper(hauteur) {
      visibleEnBas = hauteur;
    },
    rafraichir() {
      if (options.figee && !finie) dessiner(performance.now());
    },
    arreter() {
      finie = true;
      cancelAnimationFrame(image);
      tailles.disconnect();
      vue.disconnect();
      document.removeEventListener("visibilitychange", reprendre);
      canvas.removeEventListener("webglcontextlost", perdre);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };

  const ajuster = () => {
    const { width, height } = canvas.getBoundingClientRect();
    toile.largeur = canvas.clientWidth || width;
    toile.hauteur = canvas.clientHeight || height;
    const finesse = Math.min(devicePixelRatio, 2) * qualite;
    canvas.width = Math.max(1, Math.round(toile.largeur * finesse));
    canvas.height = Math.max(1, Math.round(toile.hauteur * finesse));
    gl.viewport(0, 0, canvas.width, canvas.height);
    options.redimensionner?.(toile);
    toile.rafraichir();
  };

  const dessiner = (maintenant: number) => {
    const ecoule = Math.min(.05, (maintenant - (derniere || maintenant)) / 1000);
    derniere = maintenant;
    toile.regler("taille", [toile.largeur, toile.hauteur]);
    toile.regler("temps", options.figee ? 12 : maintenant / 1000);
    options.avant(toile, maintenant / 1000, ecoule);
    gl.scissor(0, 0, canvas.width, Math.min(canvas.height, Math.ceil(visibleEnBas / toile.hauteur * canvas.height)) || canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const boucle = (maintenant: number) => {
    if (finie || !visible || document.hidden) {
      image = 0;
      return;
    }
    image = requestAnimationFrame(boucle);
    const ecart = maintenant - derniere;
    if (ecart < 28 && options.agitee && !options.agitee()) return;
    // Un appareil qui peine dessine moins fin, plutôt que de saccader.
    lentes = ecart > 40 && ecart < 400 ? lentes + 1 : Math.max(0, lentes - .25);
    if (lentes > 12 && qualite > .4) {
      qualite *= .7;
      lentes = 0;
      ajuster();
    }
    dessiner(maintenant);
  };
  function reprendre() {
    if (options.figee || finie || image || !visible || document.hidden) return;
    derniere = 0;
    image = requestAnimationFrame(boucle);
  }
  const perdre = (evenement: Event) => {
    evenement.preventDefault();
    canvas.hidden = true;
  };

  const tailles = new ResizeObserver(ajuster);
  const vue = new IntersectionObserver(([entree]) => {
    visible = entree.isIntersecting;
    reprendre();
  });
  ajuster();
  tailles.observe(canvas);
  vue.observe(canvas);
  document.addEventListener("visibilitychange", reprendre);
  canvas.addEventListener("webglcontextlost", perdre);
  toile.rafraichir();
  reprendre();
  return toile;
}

/** « #2a3cff » → trois nombres entre 0 et 1. */
export const enRvb = (hexa: string): [number, number, number] => {
  const n = Number.parseInt(hexa.trim().slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
};
