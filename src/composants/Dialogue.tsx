import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useId, useRef } from "react";

import { calme } from "../apparence";
import { Icone } from "../icones";

/** Une feuille en bas sur téléphone, qu'on peut chasser du doigt ; une fenêtre au centre ailleurs. */
export function Dialogue({ titre, fermer, children, className, style }: { titre: ReactNode; fermer: () => void; children: ReactNode; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDialogElement>(null);
  const depart = useRef<number | null>(null);
  const id = useId();

  useEffect(() => {
    const dialogue = ref.current;
    dialogue?.showModal();
    return () => dialogue?.close();
  }, []);

  const quitter = (de = 0) => {
    const dialogue = ref.current!;
    if (calme()) return fermer();
    const enFeuille = innerWidth < 640;
    const sortie = dialogue.animate(enFeuille
      ? [{ transform: `translateY(${de}px)` }, { transform: "translateY(100%)" }]
      : [{ opacity: 1 }, { opacity: 0, transform: "scale(.94)" }], { duration: enFeuille ? 220 : 140, easing: "cubic-bezier(.4, 0, 1, 1)", fill: "forwards" });
    sortie.finished.then(fermer, fermer);
  };

  const tirer = {
    onPointerDown: (evenement: PointerEvent) => {
      if (innerWidth >= 640 || (evenement.target as Element).closest("button")) return;
      depart.current = evenement.clientY;
      evenement.currentTarget.setPointerCapture(evenement.pointerId);
    },
    onPointerMove: (evenement: PointerEvent) => {
      if (depart.current !== null) ref.current!.style.transform = `translateY(${Math.max(0, evenement.clientY - depart.current)}px)`;
    },
    onPointerUp: (evenement: PointerEvent) => {
      if (depart.current === null) return;
      const tire = Math.max(0, evenement.clientY - depart.current);
      depart.current = null;
      ref.current!.style.transform = "";
      if (tire > 90) quitter(tire);
      else if (tire > 0 && !calme()) ref.current!.animate([{ transform: `translateY(${tire}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2, .8, .2, 1)" });
    },
    onPointerCancel: () => {
      depart.current = null;
      ref.current!.style.transform = "";
    },
  };

  return (
    <dialog
      ref={ref}
      className={className}
      style={style}
      aria-labelledby={id}
      onCancel={evenement => { evenement.preventDefault(); quitter(); }}
      onClick={evenement => { if (evenement.target === ref.current) quitter(); }}
    >
      <div className="feuille">
        <header {...tirer}>
          <h2 id={id}>{titre}</h2>
          <button type="button" className="rond" onClick={() => quitter()} aria-label="Fermer"><Icone nom="fermer" /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
