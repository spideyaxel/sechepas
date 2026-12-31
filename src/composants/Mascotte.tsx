import { type CSSProperties, useEffect, useRef } from "react";

import { calme } from "../apparence";
import corps from "../images/goutte.webp";

export type Humeur = "content" | "joie" | "clin" | "surpris" | "dort" | "inquiet" | "fier";

const NUIT = "#111a4a";
const trait = { fill: "none", stroke: NUIT, strokeWidth: 3.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Oeil({ x }: { x: number }) {
  return (
    <g className="oeil">
      <rect x={x - 5.6} y={44.5} width={11.2} height={22.4} rx={5.6} fill={NUIT} />
      <circle cx={x - 1.5} cy={50.4} r={2.5} fill="#fff" />
    </g>
  );
}
const ferme = (x: number, sens = 1) => <path d={`M${x - 6} ${56 + sens * 2}q6 ${-7 * sens} 12 0`} {...trait} />;
const SOURIRE = <path d="M45.4 71.5c2.6 5.4 9.8 5.4 12.6 0" {...trait} />;

/** Sept têtes, les mêmes yeux. Les yeux ouverts suivent le doigt. */
const VISAGES: Record<Humeur, React.JSX.Element> = {
  content: <><g className="regard"><Oeil x={39} /><Oeil x={64.5} /></g>{SOURIRE}</>,
  joie: <>{ferme(39, 1.35)}{ferme(64.5, 1.35)}<path d="M43 69.5h17.5c0 12-17.5 12-17.5 0Z" fill={NUIT} stroke={NUIT} strokeWidth={2.6} strokeLinejoin="round" /><path d="M47 76.6c2.4-2.6 7-2.6 9.4 0-2.4 2.6-7 2.6-9.4 0Z" fill="#ff7a59" /></>,
  clin: <><g className="regard"><Oeil x={39} /></g>{ferme(64.5, 1.2)}<path d="M46 73c4 3.6 9.6 2.4 12.4-2.6" {...trait} /></>,
  surpris: <><g className="regard">{[39, 64.5].map(x => <g className="oeil" key={x}><circle cx={x} cy={54} r={9} fill={NUIT} /><circle cx={x - 2.4} cy={50.4} r={3} fill="#fff" /></g>)}</g><ellipse cx={52} cy={76.5} rx={4.6} ry={5.6} fill={NUIT} /></>,
  dort: <>{ferme(39, -1)}{ferme(64.5, -1)}<path d="M48.5 73.5h6.5" {...trait} />{["M80 34h9l-9 11h9", "M92 14h7l-7 8.5h7"].map(d => <path key={d} className="zzz" d={d} {...trait} stroke="#fff" strokeWidth={3.2} />)}</>,
  inquiet: <><g className="regard"><Oeil x={39} /><Oeil x={64.5} /></g><path d="M32.5 41.5l9.5-4.6M71 41.5l-9.5-4.6M44.5 75c2.3-3.4 4.6-3.4 6.9 0s4.6 3.4 6.9 0" {...trait} /><path d="M80.5 41c4 5 5.4 7.4 5.4 10a5.4 5.4 0 0 1-10.8 0c0-2.6 1.4-5 5.4-10Z" fill="#8fd4ff" /></>,
  fier: <><path d="M27.5 48.5H76.5C76 60.5 72.5 66.5 64.5 66.5S55 61 54 55H50C49 61 47.5 66.5 39.5 66.5S28 60.5 27.5 48.5Z" fill={NUIT} stroke={NUIT} strokeWidth={2} strokeLinejoin="round" /><path d="M33.5 53H39.5L34.5 60.5ZM58.5 53H64.5L59.5 60.5Z" fill="#fff" opacity={0.85} /><path d="M46 74.5c4 3.6 9.6 2.4 12.4-2.6" {...trait} /></>,
};

const suiveuses = new Set<HTMLElement>();
let prevu = 0;

function regarder({ clientX, clientY }: { clientX: number; clientY: number }) {
  if (prevu) return;
  prevu = requestAnimationFrame(() => {
    prevu = 0;
    for (const element of suiveuses) {
      const { left, top, width } = element.getBoundingClientRect();
      const [dx, dy] = [clientX - left - width / 2, clientY - top - width * .55];
      const loin = Math.hypot(dx, dy) || 1;
      const portee = Math.min(1, loin / (width * 1.5));
      // En unités du dessin, qui fait 100 de large.
      element.style.setProperty("--rx", (dx / loin * portee * 5).toFixed(2));
      element.style.setProperty("--ry", (dy / loin * portee * 4).toFixed(2));
    }
  });
}

export function Mascotte({ humeur = "content", taille, className = "", style }: { humeur?: Humeur; taille?: number | string; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current!;
    if (calme()) return;
    if (suiveuses.size === 0) {
      addEventListener("pointermove", regarder, { passive: true });
      addEventListener("pointerdown", regarder, { passive: true });
    }
    suiveuses.add(element);
    // Sans doigt à suivre, elle regarde un peu partout.
    const promenade = setInterval(() => {
      element.style.setProperty("--rx", ((Math.random() - .5) * 7).toFixed(2));
      element.style.setProperty("--ry", ((Math.random() - .4) * 4).toFixed(2));
    }, 3800);
    return () => {
      clearInterval(promenade);
      suiveuses.delete(element);
      if (suiveuses.size > 0) return;
      removeEventListener("pointermove", regarder);
      removeEventListener("pointerdown", regarder);
    };
  }, []);

  return (
    <span ref={ref} className={`mascotte ${className}`} aria-hidden="true"
      style={{ ...(taille !== undefined && { "--taille": typeof taille === "number" ? `${taille}px` : taille }), ...style } as CSSProperties}>
      <span className="corps">
        <img src={corps} alt="" draggable={false} />
        <svg viewBox="0 0 100 100" overflow="visible">{VISAGES[humeur]}</svg>
      </span>
    </span>
  );
}
