import { type ReactNode, useEffect, useId, useRef } from "react";

import { Icone } from "../icones";

/** Une feuille en bas sur téléphone, une fenêtre au centre ailleurs. */
export function Dialogue({ titre, fermer, children }: { titre: ReactNode; fermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialogue = ref.current;
    dialogue?.showModal();
    return () => dialogue?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={evenement => { evenement.preventDefault(); fermer(); }}
      onClick={evenement => { if (evenement.target === ref.current) fermer(); }}
    >
      <div className="feuille">
        <header>
          <h2 id={id}>{titre}</h2>
          <button type="button" className="rond" onClick={fermer} aria-label="Fermer"><Icone nom="fermer" /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
