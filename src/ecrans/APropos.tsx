import { EncreDeLEntete, Entete } from "../composants/Entete";
import { Icone } from "../icones";
import { lien } from "../routeur";

const CODE = "https://github.com/spideyaxel/sechepas";

export default function APropos() {
  return (
    <div className="scene a-propos">
      <EncreDeLEntete />
      <main id="contenu" tabIndex={-1}>
        <Entete avant={<a className="rond" {...lien("/")} aria-label="Retour"><Icone nom="gauche" /></a>} lignes={["À propos"]} max={76} niveau={.45} humeur="clin">
          <p>Qui, quoi, et où vont tes données.</p>
        </Entete>
        <div className="contenu texte">
          <section>
            <h2>En deux mots</h2>
            <p>Sèchepas affiche tes cours, tes devoirs et tes notes PRONOTE. C’est gratuit, sans pub et sans abonnement.</p>
          </section>
          <section>
            <h2>Qui est derrière</h2>
            <p>
              Sèchepas est fait par Spidey Dev, à partir de <a href="https://github.com/PapillonApp/Papillon" target="_blank" rel="noopener noreferrer">Papillon</a> 8.6.2,
              modifié en décembre 2026 : l’interface est refaite pour le web, la logique PRONOTE et le calcul des moyennes viennent de Papillon.
            </p>
            <p>
              <strong>Sèchepas n’est pas officiel.</strong> Il n’a aucun lien avec l’équipe de Papillon, ni avec PRONOTE et Index Éducation.
              En cas de doute, c’est PRONOTE qui a raison.
            </p>
          </section>
          <section>
            <h2>Tes données</h2>
            <p>
              Tout reste sur ton appareil : la clé donnée par PRONOTE, tes cours, tes notes, tes devoirs. Il n’y a ni statistiques, ni cookie, ni base de données où elles seraient copiées.
            </p>
            <p>
              Un navigateur n’a pas le droit de parler directement à PRONOTE. Tes demandes passent donc par un relais, hébergé par Vercel à Paris.
              Il les voit passer, les transmet et n’en garde rien, pas même dans un journal. Comme tout hébergeur, Vercel voit ton adresse IP et l’heure de tes visites.
            </p>
            <p>
              Pour trouver ton établissement, ton navigateur interroge deux annuaires publics : celui des communes de l’État et celui de PRONOTE. Ils reçoivent la ville tapée, rien d’autre sur toi.
            </p>
            <p>
              Si tu actives les notifs, notre serveur garde deux choses : l’adresse de livraison donnée par Apple, Google ou Mozilla, et les heures que tu as choisies. Ni nom, ni établissement.
              À l’heure dite, il réveille ton téléphone. C’est lui qui va voir PRONOTE et qui écrit la notification. Les couper efface ces deux choses.
            </p>
            <p>« Se déconnecter » efface tout de l’appareil, et coupe les notifs.</p>
          </section>
          <section>
            <h2>Le code est à tout le monde</h2>
            <p>
              Sèchepas est un logiciel libre, sous licence GNU GPL version 3, fourni sans aucune garantie. Tu peux le lire, le modifier et le partager dans les mêmes conditions.
            </p>
            <p>Copyright © l’équipe et les contributeurs de Papillon, pour le code d’origine. Copyright © 2026 Spidey Dev, pour les modifications.</p>
            <ul>
              <li><a href={CODE} target="_blank" rel="noopener noreferrer">Code source de Sèchepas</a></li>
              <li><a href={`${CODE}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer">Texte de la licence</a></li>
              <li><a href={`${CODE}/issues`} target="_blank" rel="noopener noreferrer">Signaler un problème</a></li>
            </ul>
          </section>
          <section>
            <h2>Merci</h2>
            <p>
              À l’équipe et aux contributeurs de Papillon, à LiterateInk et BlocksHub pour Pawnote, à Tyler Finck pour la police Anybody et à Dmitri Voloshin et Andrey Kudryavtsev pour la police Onest (licence OFL), et à jsQR pour la lecture des QR codes.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
