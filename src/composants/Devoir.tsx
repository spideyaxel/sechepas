import { type FormEvent, Fragment, useState } from "react";

import { AttachmentType } from "@/services/shared/attachment";
import { type Homework, ReturnFormat } from "@/services/shared/homework";
import { cleJour, depuisCle, jourRelatif } from "@/utils/dates";
import { formatHTML } from "@/utils/format/html";
import { getSubjectName } from "@/utils/subjects/name";

import { eclabousser } from "../encre/eclats";
import { cocherDevoir, dire, enregistrerPerso, supprimerPerso, useEtat } from "../etat";
import { Icone } from "../icones";
import { urgence } from "../logique/devoirs";
import { rang, teinte } from "./commun";
import { Dialogue } from "./Dialogue";

const ADRESSE = /(https?:\/\/[^\s<>"]+)/g;

/** Texte brut avec ses adresses cliquables. Jamais de HTML de PRONOTE dans la page. */
function Texte({ html }: { html: string }) {
  return formatHTML(html).split(ADRESSE).map((morceau, i) => i % 2
    ? <a key={i} href={morceau} target="_blank" rel="noopener noreferrer">{morceau}</a>
    : <Fragment key={i}>{morceau}</Fragment>);
}

// Les liens de fichiers de PRONOTE meurent avec la session, au bout de quelques minutes.
const FICHIER_VALABLE_MS = 5 * 60 * 1000;

function PiecesJointes({ devoir }: { devoir: Homework }) {
  const pieces = devoir.attachments.filter(piece => /^https?:\/\//.test(piece.url));
  return pieces.length > 0 && (
    <ul className="pieces">
      {pieces.map((piece, i) => (
        <li key={i}>
          <a href={piece.url} target="_blank" rel="noopener noreferrer" onClick={evenement => {
            const { maj } = useEtat.getState().donnees;
            if (piece.type === AttachmentType.FILE && (!maj || Date.now() - maj.getTime() > FICHIER_VALABLE_MS)) {
              evenement.preventDefault();
              dire("Actualise d’abord : PRONOTE périme ses fichiers en quelques minutes.");
            }
          }}>
            <Icone nom={piece.type === AttachmentType.FILE ? "piece" : "lien"} taille={18} /> {piece.name || "Lien"}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function LigneDevoir({ devoir, maintenant, modifier, cocher = cocherDevoir, i = 0 }: {
  devoir: Homework; maintenant: Date; modifier?: (devoir: Homework) => void; cocher?: (devoir: Homework, fait: boolean) => unknown; i?: number;
}) {
  const sortant = useEtat(etat => etat.sortants.includes(devoir.id));
  const matiere = getSubjectName(devoir.subject);
  const niveau = urgence(devoir, maintenant);
  const presse = !devoir.isDone && (niveau === "vite" || niveau === "retard");
  return (
    <li className={["devoir entre", devoir.isDone && "fait", sortant && "sortant"].filter(Boolean).join(" ")} style={{ ...teinte(devoir.subject), ...rang(i) }}>
      <div className="devoir-carte">
        <label className="case-a-cocher">
          <input type="checkbox" checked={devoir.isDone} aria-label={`${matiere}, fait`} onChange={evenement => {
            const { checked } = evenement.target;
            if (checked) {
              const { left, top, width, height } = evenement.target.getBoundingClientRect();
              eclabousser(left + width / 2, top + height / 2);
            }
            void cocher(devoir, checked);
          }} />
          <svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="M5.5 12.8l4.4 4.4L18.8 7.6" /></svg>
        </label>
        <div className="devoir-texte">
          <p className="matiere"><span>{matiere}</span></p>
          <p className="consigne"><span><Texte html={devoir.content} /></span></p>
          {(devoir.evaluation || devoir.returnFormat === ReturnFormat.FILE_UPLOAD) && (
            <p className="etiquettes">
              {devoir.evaluation && <span className="etiquette controle">Contrôle</span>}
              {devoir.returnFormat === ReturnFormat.FILE_UPLOAD && <span className="etiquette visio">À déposer sur PRONOTE</span>}
            </p>
          )}
          <PiecesJointes devoir={devoir} />
        </div>
        <div className="fin">
          <time dateTime={cleJour(devoir.dueDate)} className={presse ? "fluo" : undefined}>{jourRelatif(devoir.dueDate, maintenant)}</time>
          {devoir.custom && modifier && (
            <button type="button" className="rond" onClick={() => modifier(devoir)} aria-label={`Modifier ${matiere}`}>
              <Icone nom="crayon" taille={18} />
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

export function FormulaireDevoir({ devoir, matieres, fermer }: { devoir?: Homework; matieres: string[]; fermer: () => void }) {
  const [date, setDate] = useState(() => cleJour(devoir?.dueDate ?? new Date(Date.now() + 86_400_000)));

  const enregistrer = (evenement: FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    const champs = new FormData(evenement.currentTarget);
    enregistrerPerso({
      id: devoir?.id ?? crypto.randomUUID(),
      subject: String(champs.get("matiere")).trim(),
      content: echapper(String(champs.get("consigne")).trim()),
      dueDate: depuisCle(date),
      isDone: devoir?.isDone ?? false,
      attachments: [],
      evaluation: champs.get("controle") === "on",
      custom: true,
    });
    dire(devoir ? "Devoir modifié" : "Devoir ajouté");
    fermer();
  };

  return (
    <Dialogue titre={devoir ? "Modifier le devoir" : "Ajouter un devoir"} fermer={fermer}>
      <form onSubmit={enregistrer} className="formulaire">
        <label>Matière
          <input name="matiere" required maxLength={60} list="matieres" defaultValue={devoir?.subject} autoComplete="off" />
        </label>
        <datalist id="matieres">{matieres.map(matiere => <option key={matiere} value={matiere} />)}</datalist>
        <label>À faire
          <textarea name="consigne" required maxLength={1000} rows={3} defaultValue={devoir && formatHTML(devoir.content)} />
        </label>
        <label>Pour quand
          <input type="date" required value={date} onChange={evenement => setDate(evenement.target.value)} />
        </label>
        <label className="en-ligne">
          <input type="checkbox" name="controle" defaultChecked={devoir?.evaluation} /> C’est un contrôle
        </label>
        <p className="aide">Il reste sur cet appareil : ton prof ne le voit pas.</p>
        <div className="actions">
          {devoir && (
            <button type="button" className="bouton discret danger" onClick={() => { supprimerPerso(devoir.id); dire("Devoir supprimé"); fermer(); }}>
              Supprimer
            </button>
          )}
          <button className="bouton">{devoir ? "Enregistrer" : "Ajouter"}</button>
        </div>
      </form>
    </Dialogue>
  );
}

// `formatHTML` attend du HTML : sans ça, « x < 3 » disparaîtrait.
const echapper = (texte: string) => texte.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
