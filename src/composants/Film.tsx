import { Dialogue } from "./Dialogue";

export const FILMS_PRETS = false;

export type NomFilm = "connexion" | "bande-annonce";

/** Une vidéo dans une fenêtre. Hébergée ici, chargée seulement si on l'ouvre. */
export function Film({ nom, titre, fermer }: { nom: NomFilm; titre: string; fermer: () => void }) {
  return (
    <Dialogue titre={titre} fermer={fermer} className="film">
      <video src={`/videos/${nom}.mp4`} poster={`/videos/${nom}.webp`} controls playsInline autoPlay preload="metadata" aria-label={titre} />
    </Dialogue>
  );
}
