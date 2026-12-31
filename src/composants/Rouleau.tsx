import type { CSSProperties } from "react";

const CHIFFRES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Un nombre dont les chiffres roulent jusqu'à leur place, comme un compteur. */
export function Rouleau({ children: texte }: { children: string }) {
  const caracteres = [...texte];
  return (
    <>
      <span className="cache">{texte}</span>
      <span className="rouleau" aria-hidden="true">
        {caracteres.map((caractere, i) => (
          // La clé part de la droite : les centièmes restent les centièmes quand on passe de 9,5 à 10,5.
          <span key={caracteres.length - i} className="roue">
            {/\d/.test(caractere)
              ? <span style={{ "--n": Number(caractere) } as CSSProperties}>{CHIFFRES.map(chiffre => <i key={chiffre}>{chiffre}</i>)}</span>
              : <i>{caractere}</i>}
          </span>
        ))}
      </span>
    </>
  );
}
