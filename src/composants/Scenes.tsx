import { memo, type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { calme } from "../apparence";
import { Icone } from "../icones";

/*
 * Les gestes de la connexion, redessinés et animés. Rien n'est copié de PRONOTE
 * ni du navigateur : juste de quoi reconnaître l'endroit. À l'arrêt, chaque
 * dessin montre l'essentiel ; l'animation raconte comment on y arrive.
 */

type Etape = [seconde: number, style: Keyframe];
const DUREE = 7;

/** Anime un morceau du dessin, en boucle. Entre deux étapes, le mouvement est doux. */
const a = (...etapes: Etape[]) => (element: SVGElement | null) => {
  if (!element || calme()) return;
  const images = etapes.map(([seconde, style]) => ({ easing: "cubic-bezier(.4, 0, .15, 1)", ...style, offset: Math.min(1, seconde / DUREE) }));
  if (images[0].offset > 0) images.unshift({ ...images[0], offset: 0 });
  if (images.at(-1)!.offset < 1) images.push({ ...images.at(-1)!, offset: 1 });
  // On grossit depuis son centre.
  if (etapes.some(([, { transform }]) => /scale/.test(String(transform)))) {
    Object.assign(element.style, { transformBox: "fill-box", transformOrigin: "center" });
  }
  const animation = element.animate(images, { duration: DUREE * 1000, iterations: Infinity });
  return () => animation.cancel();
};
const visible = (de: number, jusqua = DUREE - .25, fondu = .22) => a([Math.max(0, de - .01), { opacity: 0 }], [de + fondu, { opacity: 1 }], [jusqua, { opacity: 1 }], [Math.min(DUREE, jusqua + fondu), { opacity: 0 }]);
const surgir = (de: number, jusqua = DUREE - .25) => a(
  [de, { opacity: 0, transform: "scale(.4)", easing: "cubic-bezier(.2, 1.6, .4, 1)" }], [de + .42, { opacity: 1, transform: "none" }],
  [jusqua, { opacity: 1, transform: "none" }], [Math.min(DUREE, jusqua + .2), { opacity: 0, transform: "scale(.9)" }]
);
const va = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` });

/** Le doigt : il se déplace, puis appuie à chaque arrêt marqué. */
function Doigt({ trajet }: { trajet: [seconde: number, x: number, y: number, appui?: boolean][] }) {
  const etapes: Etape[] = [];
  const appuis: Etape[] = [[0, { transform: "scale(1)" }]];
  const ondes: Etape[] = [[0, { opacity: 0, transform: "scale(.4)" }]];
  for (const [seconde, x, y, appui] of trajet) {
    etapes.push([seconde, va(x, y)]);
    if (!appui) continue;
    etapes.push([seconde + .45, va(x, y)]);
    appuis.push([seconde, { transform: "scale(1)" }], [seconde + .12, { transform: "scale(.72)" }], [seconde + .34, { transform: "scale(1)" }]);
    ondes.push([seconde + .1, { opacity: 0, transform: "scale(.4)" }], [seconde + .13, { opacity: .9, transform: "scale(.5)", easing: "ease-out" }], [seconde + .62, { opacity: 0, transform: "scale(2)" }]);
  }
  const [, x, y] = trajet.findLast(([, , , appui]) => appui) ?? trajet[0];
  return (
    <g ref={a(...etapes)} style={va(x, y)}>
      <circle ref={a(...ondes)} className="sc-onde" r={17} />
      <circle ref={a(...appuis)} className="sc-doigt" r={13} />
    </g>
  );
}

// Un faux QR code : trois coins et du bruit, toujours le même.
const MODULES = (() => {
  let graine = 7;
  let chemin = "";
  const coin = (x: number, y: number) => (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
  for (let y = 0; y < 21; y++) {
    for (let x = 0; x < 21; x++) {
      graine = (graine * 1103515245 + 12345) % 2147483648;
      if (!coin(x, y) && graine / 2147483648 > .5) chemin += `M${x} ${y}h1v1h-1z`;
    }
  }
  for (const [x, y] of [[0, 0], [14, 0], [0, 14]]) chemin += `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
  return chemin;
})();
const Qr = ({ x, y, cote }: { x: number; y: number; cote: number }) => (
  <g transform={`translate(${x} ${y}) scale(${cote / 25})`}><rect width={25} height={25} rx={2.4} fill="#fff" /><path transform="translate(2 2)" d={MODULES} fill="#111a4a" fillRule="evenodd" /></g>
);
const PetitQr = ({ x, y, taille = 22 }: { x: number; y: number; taille?: number }) => (
  <path transform={`translate(${x} ${y}) scale(${taille / 24})`} className="sc-petit-qr" d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM13 14h3v3M20 13v4M13 20h3M19 20h1" />
);
const Lignes = ({ x, y, largeurs, ecart = 15 }: { x: number; y: number; largeurs: number[]; ecart?: number }) => (
  <>{largeurs.map((largeur, i) => <rect key={i} className="sc-ligne" x={x} y={y + i * ecart} width={largeur} height={7} rx={3.5} />)}</>
);

/** Une boîte posée sur la page. Safari ignore les filtres dans un dessin : l'ombre est faite à la main. */
const Boite = ({ x, y, l, h }: { x: number; y: number; l: number; h: number }) => (
  <>
    {[9, 6, 3].map(bord => <rect key={bord} className="sc-ombre" x={x - bord} y={y + 5 - bord} width={l + bord * 2} height={h + bord * 2} rx={16 + bord} />)}
    <rect className="sc-boite" x={x} y={y} width={l} height={h} rx={16} />
  </>
);

/** La page d'un navigateur de téléphone. Sur iPhone la barre est en bas, sur Android en haut. */
function Fenetre({ children, adresse, puis, apple, safari = apple }: { children: ReactNode; adresse: string; puis?: { adresse: string; a: number }; apple: boolean; safari?: boolean }) {
  const largeur = safari ? 292 : 258;
  const ecrire = { className: "sc-adresse", x: apple ? 14 + largeur / 2 : 34, y: apple ? 25.5 : 24.5, textAnchor: apple ? "middle" : "start" } as const;
  return (
    <>
      <rect className="sc-page" width={320} height={230} rx={22} />
      <g transform={apple ? undefined : "translate(0 40)"}>{children}</g>
      <g transform={`translate(0 ${apple ? 188 : 0})`}>
        <path className="sc-barre" d={apple ? "M0 0h320v20a22 22 0 0 1-22 22H22A22 22 0 0 1 0 20Z" : "M22 0h276a22 22 0 0 1 22 22v18H0V22A22 22 0 0 1 22 0Z"} />
        <rect className="sc-champ" x={14} y={apple ? 7 : 6} width={largeur} height={28} rx={14} />
        <text {...ecrire} ref={puis && jusqua(puis.a)}>{adresse}</text>
        {puis && <text {...ecrire} ref={des(puis.a)} opacity={0}>{puis.adresse}</text>}
        {safari
          ? <path className="sc-menu" d="M25 14.5h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H25a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2ZM23 27.5h18" />
          : <path className="sc-menu points" transform={apple ? "translate(0 1)" : undefined} d="M296 12v.01M296 20v.01M296 28v.01" />}
      </g>
    </>
  );
}

/** Le haut de la version ordinateur de PRONOTE, la seule qui a le QR code. */
const BarreEleve = () => (
  <>
    <path className="sc-bandeau" d="M22 0h276a22 22 0 0 1 22 22v22H0V22A22 22 0 0 1 22 0Z" />
    <text className="sc-nom" x={18} y={29}>Espace Élèves - TOI (3A)</text>
    <circle className="sc-cible" cx={232} cy={24} r={17} />
    <PetitQr x={220} y={12} taille={24} />
    <path className="sc-gris" d="M285 17a9 9 0 1 0 10 0M290 13v9" />
  </>
);

interface Reglages {
  code: string;
  apple: boolean;
  /** Le menu de Safari est à gauche de l'adresse, celui des autres à droite. */
  safari: boolean;
  /** La ligne du menu qui demande la version ordinateur, avec les mots du navigateur. */
  menu: string;
}

/** Se connecter sur le vrai site, comme d'habitude. */
const SceneConnexion = ({ apple }: Reglages) => (
  <Fenetre adresse="ton ENT" apple={apple}>
    <text className="sc-titre" x={160} y={42} textAnchor="middle">Ton ENT, comme d’habitude</text>
    <rect className="sc-saisie" x={60} y={58} width={200} height={30} rx={10} />
    <text className="sc-valeur" x={74} y={78} ref={visible(1)}>toi</text>
    <rect className="sc-saisie" x={60} y={96} width={200} height={30} rx={10} />
    <text className="sc-valeur" x={74} y={117} ref={visible(2.1)}>••••••••</text>
    <g ref={a([3.3, { transform: "none" }], [3.42, { transform: "scale(.95)" }], [3.7, { transform: "none" }])}>
      <rect className="sc-bouton" x={60} y={136} width={200} height={32} rx={12} />
      <text className="sc-sur-bouton" x={160} y={157} textAnchor="middle">Me connecter</text>
    </g>
    <g ref={surgir(4.3)}>
      <circle cx={160} cy={96} r={40} className="sc-ok" />
      <path d="M142 97l13 13 24-27" className="sc-coche" />
    </g>
    <Doigt trajet={[[0, 270, 190], [.8, 110, 73, true], [1.9, 120, 111, true], [3.2, 190, 152, true], [4.6, 280, 180]]} />
  </Fenetre>
);

/** Toucher le petit QR code, mettre le code, obtenir le grand. */
const SceneQr = ({ code, apple }: Reglages) => (
  <Fenetre adresse="PRONOTE" apple={apple}>
    <BarreEleve />
    <Lignes x={18} y={62} largeurs={[120, 86, 140, 104]} ecart={20} />
    <g ref={surgir(1.5, 4.9)}>
      <Boite x={56} y={52} l={208} h={128} />
      <text className="sc-titre petit" x={160} y={75} textAnchor="middle">Mets ton code</text>
      {[...code].map((chiffre, i) => (
        <g key={i} transform={`translate(${80 + i * 42} 86)`}>
          <rect className="sc-saisie" width={34} height={38} rx={9} />
          <text className="sc-chiffre" x={17} y={28} textAnchor="middle" ref={visible(2.1 + i * .28)}>{chiffre}</text>
        </g>
      ))}
      <g ref={a([3.9, { transform: "none" }], [4.02, { transform: "scale(.95)" }], [4.3, { transform: "none" }])}>
        <rect className="sc-bouton vert" x={76} y={136} width={168} height={30} rx={10} />
        <text className="sc-sur-bouton" x={160} y={156} textAnchor="middle">Générer le QR Code</text>
      </g>
    </g>
    <g ref={surgir(4.9)}><Qr x={98} y={50} cote={124} /></g>
    <Doigt trajet={[[0, 280, 170], [.9, 232, 25, true], [2, 200, 150], [3.8, 176, 152, true], [5.2, 290, 170]]} />
  </Fenetre>
);

/** Les deux boutons du téléphone, l'éclair, et l'image qui se range dans le coin. */
const SceneCapture = ({ apple }: Reglages) => {
  const boutons = apple
    ? [{ x: 88, y: 62, h: 24, cote: -1 }, { x: 229, y: 74, h: 38, cote: 1 }]
    : [{ x: 229, y: 56, h: 32, cote: 1 }, { x: 229, y: 96, h: 24, cote: 1 }];
  return (
    <>
      <rect className="sc-scene" width={320} height={230} rx={22} />
      {boutons.map(({ x, y, h, cote }, i) => (
        <g key={i}>
          <rect className="sc-touche" x={x} y={y} width={5} height={h} rx={2.5} ref={a([1.2, va(0, 0)], [1.38, va(-cote * 4, 0)], [1.8, va(0, 0)])} />
          <g transform={`translate(${cote > 0 ? x + 40 : x - 36} ${y + h / 2})`}>
            <g ref={a([.3, va(cote * 12, 0)], [1.2, va(0, 0)], [1.38, va(-cote * 7, 0)], [1.8, va(cote * 4, 0)], [2.6, va(cote * 12, 0)])}>
              <path className="sc-fleche" d={cote > 0 ? "M22 0H-14M-4-10-14 0-4 10" : "M-22 0H14M4-10 14 0 4 10"} />
            </g>
          </g>
        </g>
      ))}
      <rect className="sc-coque" x={92} y={18} width={138} height={240} rx={24} />
      <clipPath id="sc-ecran"><rect x={99} y={25} width={124} height={226} rx={18} /></clipPath>
      <g clipPath="url(#sc-ecran)">
        <rect className="sc-page" x={99} y={25} width={124} height={226} />
        <Qr x={113} y={58} cote={96} />
        <Lignes x={121} y={172} largeurs={[80, 56]} ecart={14} />
        <rect x={99} y={25} width={124} height={226} fill="#fff" opacity={0} ref={a([1.45, { opacity: 0 }], [1.56, { opacity: 1 }], [2.05, { opacity: 0 }])} />
      </g>
      <g ref={a([1.9, { opacity: 0, transform: "scale(1.9)" }], [2.05, { opacity: 1, transform: "scale(1.9)" }], [2.9, { opacity: 1, transform: "none" }], [6.6, { opacity: 1, transform: "none" }], [6.9, { opacity: 0, transform: "none" }])}>
        <rect className="sc-vignette" x={102} y={150} width={48} height={66} rx={8} />
        <Qr x={107} y={160} cote={38} />
      </g>
    </>
  );
};

/** Le menu du navigateur. Une seule ligne compte, les autres sont du décor. */
function MenuNavigateur({ apple, menu, ouvre, appui }: Reglages & { ouvre: number; appui: number }) {
  const [x, y, l] = apple ? [14, 30, 292] : [68, 10, 240];
  const cache = { opacity: 0, ...va(0, apple ? 50 : -24) };
  const ouvert = { opacity: 1, ...va(0, 0) };
  return (
    <g className="sc-dessus" ref={a([0, cache], [ouvre, cache], [ouvre + .35, ouvert], [appui + .45, ouvert], [appui + .75, cache])}>
      <Boite x={x} y={y} l={l} h={150} />
      <Lignes x={x + 20} y={y + 20} largeurs={[l * .4, l * .52]} ecart={27} />
      <Lignes x={x + 20} y={y + 126} largeurs={[l * .34]} />
      <g ref={a([0, { transform: "none" }], [appui, { transform: "none" }], [appui + .12, { transform: "scale(.96)" }], [appui + .4, { transform: "none" }])}>
        <rect className="sc-option" x={x + 8} y={y + 70} width={l - 16} height={42} rx={13} />
        <path className="sc-menu" transform={`translate(${x + 18} ${y + 80})`} d="M5 4h14v11H5zM2 19h20" />
        <text className="sc-choix" x={x + 52} y={y + 96}>{menu}</text>
      </g>
    </g>
  );
}
/** Où le doigt touche le menu, puis la bonne ligne. */
const surLeMenu = ({ apple, safari }: Reglages) => apple ? [safari ? 32 : 296, 209] as const : [296, 20] as const;
const surLaLigne = ({ apple }: Reglages) => apple ? [284, 127] as const : [290, 107] as const;

/** Une page en remplace une autre, d'un coup, à cette seconde. */
const jusqua = (seconde: number) => a([0, { opacity: 1 }], [seconde, { opacity: 1 }], [seconde + .01, { opacity: 0 }], [6.8, { opacity: 0 }], [7, { opacity: 1 }]);
const des = (seconde: number) => visible(seconde, 6.75, .01);

/** La version ordinateur de PRONOTE, avec son QR code. */
const VersionOrdinateur = ({ a: seconde }: { a: number }) => (
  <g ref={des(seconde)} opacity={0}>
    <BarreEleve />
    <Lignes x={18} y={62} largeurs={[120, 86, 140, 104, 90]} ecart={20} />
  </g>
);

/** Sur la page de passage : on demande la version ordinateur, et PRONOTE s'ouvre comme sur un ordi. */
const SceneOrdi = (reglages: Reglages) => (
  <>
    <Fenetre adresse="Sèchepas" puis={{ adresse: "PRONOTE", a: 3.4 }} apple={reglages.apple} safari={reglages.safari}>
      <g ref={jusqua(3.4)}>
        <path className="sc-scene" d={reglages.apple ? "M22 0h276a22 22 0 0 1 22 22v166H0V22A22 22 0 0 1 22 0Z" : "M0 0h320v168a22 22 0 0 1-22 22H22a22 22 0 0 1-22-22Z"} />
        <text className="sc-sur-bouton gros" x={160} y={86} textAnchor="middle">Passe en</text>
        <text className="sc-sur-bouton gros" x={160} y={114} textAnchor="middle">version ordi</text>
      </g>
      <VersionOrdinateur a={3.4} />
    </Fenetre>
    <MenuNavigateur {...reglages} ouvre={1.2} appui={2.5} />
    <Doigt trajet={[[0, 210, 140], [.9, ...surLeMenu(reglages), true], [2.5, ...surLaLigne(reglages), true], [3.9, 268, 176]]} />
  </>
);

/** On revient dans Sèchepas, qui repart vers la bonne page. */
const Retour = ({ children, debut = 1.3 }: { children: ReactNode; debut?: number }) => (
  <g className="sc-dessus" ref={a([0, va(0, 240)], [debut, va(0, 240)], [debut + .6, va(0, 0)], [4.2, va(0, 0)], [4.8, va(0, 240)])}>
    <rect className="sc-scene" width={320} height={230} rx={22} />
    {children}
  </g>
);
const Rouvrir = ({ debut }: { debut?: number }) => (
  <Retour debut={debut}>
    <text className="sc-sur-bouton gros" x={160} y={82} textAnchor="middle">Sèchepas</text>
    <g ref={a([3.4, { transform: "none" }], [3.52, { transform: "scale(.95)" }], [3.8, { transform: "none" }])}>
      <rect className="sc-bouton jaune" x={52} y={108} width={216} height={48} rx={18} />
      <text className="sc-choix" x={160} y={137.5} textAnchor="middle">Rouvrir PRONOTE</text>
    </g>
  </Retour>
);

/** La version téléphone de PRONOTE : tout est vert, jamais de QR code. On y demande la version ordinateur, puis on repart de Sèchepas. */
const SceneVerte = (reglages: Reglages) => (
  <>
    <Fenetre adresse="PRONOTE" apple={reglages.apple} safari={reglages.safari}>
      <g ref={jusqua(4.2)}>
        <path className="sc-vert" d="M22 0h276a22 22 0 0 1 22 22v40H0V22A22 22 0 0 1 22 0Z" />
        <text className="sc-sur-bouton" x={160} y={38} textAnchor="middle">PRONOTE</text>
        <Lignes x={24} y={82} largeurs={[190, 240, 150, 210, 120]} ecart={20} />
      </g>
      <VersionOrdinateur a={4.2} />
    </Fenetre>
    <MenuNavigateur {...reglages} ouvre={.8} appui={1.7} />
    <Rouvrir debut={2.5} />
    <Doigt trajet={[[0, 230, 140], [.5, ...surLeMenu(reglages), true], [1.7, ...surLaLigne(reglages), true], [3.3, 196, 138, true], [5.2, 280, 176]]} />
  </>
);

/** L'accueil de l'ENT : on est connecté, il ne reste qu'à rouvrir PRONOTE depuis Sèchepas. */
const SceneEnt = ({ apple }: Reglages) => (
  <>
    <Fenetre adresse="ton ENT" apple={apple}>
      <g ref={jusqua(4.2)}>
        <text className="sc-titre petit" x={20} y={32}>Bonjour, toi</text>
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} className={i === 2 ? "sc-tuile claire" : "sc-tuile"} x={20 + (i % 4) * 72} y={46 + Math.floor(i / 4) * 66} width={58} height={52} rx={14} />
        ))}
      </g>
      <VersionOrdinateur a={4.2} />
    </Fenetre>
    <Rouvrir />
    <Doigt trajet={[[0, 280, 180], [3.3, 196, 138, true], [5.2, 280, 176]]} />
  </>
);

/** Le navigateur n'arrive pas jusqu'à l'ENT. Sur iPhone, un autre y arrive. */
const SceneSecurise = ({ apple }: Reglages) => (
  <>
    <Fenetre adresse="ton ENT" apple={apple}>
      <g ref={jusqua(4.2)}>
        <circle className="sc-alerte" cx={160} cy={42} r={20} />
        <path className="sc-coche" d="M160 32v12M160 51v.01" />
        <text className="sc-titre" x={160} y={86} textAnchor="middle">{apple ? "Cette connexion n’est" : "Ce site est"}</text>
        <text className="sc-titre" x={160} y={106} textAnchor="middle">{apple ? "pas sécurisée" : "inaccessible"}</text>
        <Lignes x={90} y={122} largeurs={[140, 110]} ecart={16} />
      </g>
      <g ref={des(4.2)} opacity={0}>
        <text className="sc-titre" x={160} y={42} textAnchor="middle">Ton ENT s’ouvre</text>
        <rect className="sc-saisie" x={60} y={58} width={200} height={30} rx={10} />
        <rect className="sc-saisie" x={60} y={96} width={200} height={30} rx={10} />
        <rect className="sc-bouton" x={60} y={136} width={200} height={32} rx={12} />
      </g>
    </Fenetre>
    {apple && (
      <Retour>
        <text className="sc-sur-bouton gros" x={160} y={62} textAnchor="middle">Un autre navigateur</text>
        {["Chrome", "Opera", "Firefox"].map((nom, i) => (
          <g key={nom} transform={`translate(${66 + i * 94} 118)`}>
            <path className="sc-goutte" d="M-28-28H0A28 28 0 1 1-28 0Z" />
            <text className="sc-lettre" y={9.5} textAnchor="middle">{nom[0]}</text>
            <text className="sc-sur-bouton" y={54} textAnchor="middle">{nom}</text>
          </g>
        ))}
      </Retour>
    )}
    {apple && <Doigt trajet={[[0, 280, 180], [3.3, 176, 128, true], [5.2, 280, 176]]} />}
  </>
);

/** Choisir la capture dans la galerie. */
const SceneChoix = () => (
  <>
    <rect className="sc-scene" width={320} height={230} rx={22} />
    <text className="sc-sur-bouton" x={160} y={34} textAnchor="middle">Tes photos</text>
    {Array.from({ length: 8 }, (_, i) => (
      <rect key={i} className="sc-photo" x={22 + (i % 4) * 71} y={50 + Math.floor(i / 4) * 86} width={62} height={76} rx={10} opacity={i === 0 ? 0 : 1 - i * .07} />
    ))}
    <g ref={a([1.5, { transform: "none" }], [1.62, { transform: "scale(.9)" }], [2.3, { transform: "translate(107px, 47px) scale(2.05)" }], [6.5, { transform: "translate(107px, 47px) scale(2.05)" }], [6.9, { transform: "none" }])}>
      <rect className="sc-vignette" x={22} y={50} width={62} height={76} rx={10} />
      <Qr x={31} y={64} cote={44} />
      <path className="sc-coche verte" d="M44 86l7 7 13-14" ref={a([2.8, { opacity: 0 }], [3.05, { opacity: 1 }], [6.5, { opacity: 1 }], [6.7, { opacity: 0 }])} />
    </g>
    <Doigt trajet={[[0, 250, 190], [1.4, 54, 92, true], [3, 270, 190]]} />
  </>
);

const SCENES = { ordi: SceneOrdi, connexion: SceneConnexion, qr: SceneQr, capture: SceneCapture, choix: SceneChoix, verte: SceneVerte, securise: SceneSecurise, ent: SceneEnt };
export type NomScene = keyof typeof SCENES;

const Dessin = memo(({ nom, legende, ...reglages }: Reglages & { nom: NomScene; legende: string }) => {
  const Contenu = SCENES[nom];
  return <svg viewBox="0 0 320 230" role="img" aria-label={legende}><Contenu {...reglages} /></svg>;
});

/** Un geste en boucle. On peut le mettre en pause. */
export function Scene({ nom, legende, code = "4821", apple = true, safari = apple, menu = "Version ordinateur" }: { nom: NomScene; legende: string } & Partial<Reglages>) {
  const cadre = useRef<HTMLDivElement>(null);
  const [pause, setPause] = useState(false);
  const basculer = () => {
    for (const animation of cadre.current!.getAnimations({ subtree: true })) {
      if (pause) animation.play();
      else animation.pause();
    }
    setPause(!pause);
  };
  return (
    <div className="scene-dessin">
      <div ref={cadre}><Dessin nom={nom} legende={legende} code={code} apple={apple} safari={safari} menu={menu} /></div>
      {!calme() && (
        <button type="button" className={apple && !safari && (nom === "ordi" || nom === "verte") ? "gauche" : undefined} onClick={basculer} aria-label={pause ? "Relancer l’animation" : "Mettre l’animation en pause"}><Icone nom={pause ? "lecture" : "pause"} taille={18} /></button>
      )}
    </div>
  );
}

/** Le même dessin, arrêté sur sa première image : de quoi reconnaître ce qu'on a sous les yeux. */
export function Vignette({ nom, apple }: { nom: NomScene; apple: boolean }) {
  const cadre = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    for (const animation of cadre.current!.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = 300;
    }
  }, []);
  return <span ref={cadre} className="vignette" aria-hidden="true"><Dessin nom={nom} legende="" code="" apple={apple} safari={apple} menu="" /></span>;
}
