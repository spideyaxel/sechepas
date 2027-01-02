<img src="public/icones/logo.svg" alt="Sèchepas" width="280" />

**Sèche pas, t'as contrôle.** Tes cours, tes devoirs et tes notes PRONOTE dans une appli web gratuite, sans pub, installable sur téléphone, tablette et ordinateur.

👉 **https://sechepas.vercel.app** (il y a un mode démo, sans compte)

> [!IMPORTANT]
> Sèchepas est **basé sur [Papillon](https://github.com/PapillonApp/Papillon) 8.6.2**, dont il est une **version modifiée**. Il est **non officiel** : aucun lien avec l'équipe de Papillon, ni avec PRONOTE et Index Éducation. Le code source est ici : https://github.com/spideyaxel/sechepas

## Ce que ça fait

- **Accueil** : une phrase dit où aller (« Maths dans 12 min, salle B 204 »), et l'encre baisse à mesure que la journée avance. Dessous, la journée, les devoirs à rendre et les dernières notes.
- **Cours** : par jour ou par semaine, avec les cours annulés, modifiés et les contrôles bien visibles.
- **Devoirs** : triés par urgence, à cocher (PRONOTE est prévenu), plus tes devoirs perso.
- **Notes** : moyennes, évolution et simulateur « et si j'ai 14 au prochain contrôle ».
- **Notifs** : nouvelles notes et nouveaux devoirs, aux heures choisies. Rien de neuf ? La notif est muette et donne le prochain cours.
- **Hors ligne** : tout ce qui a déjà été chargé reste lisible.
- **Connexion** : on choisit sa ville et son établissement, Sèchepas montre les trois gestes en images, ouvre le vrai PRONOTE (ou l’ENT) à la page qui a le QR code, et on revient avec une capture d’écran. Sur iPhone, l’appli installée demande dans quel navigateur l’ouvrir : c’est là que l’élève est déjà connecté à son ENT. Bloqué ? On dit ce qu’on voit, il dit quoi faire. Jamais de mot de passe.

## Pourquoi une interface refaite

Papillon est une appli React Native et son `package.json` a bien une commande `web`. On a essayé de compiler la version 8.6.2 pour le web, sans la modifier. Elle ne passe pas : Metro s'arrête après environ 6 500 modules sur un composant web manquant (`@lottiefiles/dotlottie-react`, demandé par `lottie-react-native`).

Ajouter ce module n'aurait pas suffi :

- la base locale de Papillon repose sur SQLite natif ;
- il appelle PRONOTE directement en se présentant comme l'appli mobile, ce qu'un navigateur interdit ;
- l'interface compte sur des composants iOS et Android ;
- environ 6 500 modules pour quatre écrans, c'est trop lourd pour une PWA rapide.

L'interface est donc refaite avec React et Vite, et **la logique de Papillon est gardée** à sa place d'origine, pour que `git log --follow` et `git blame` remontent jusqu'à ses auteurs :

| Dossier | Origine |
|---|---|
| `services/pronote`, `services/shared` | Papillon, adapté : lecture des cours, devoirs, notes, reconnexion par jeton |
| `services/mock` | Papillon, adapté : données de la démo |
| `utils/grades`, `utils/subjects`, `utils/format`, `utils/pronote` | Papillon, adapté : moyennes, noms des matières, mise en forme |
| `src`, `relais`, `notifs`, `api`, `dessins`, `tests` | Sèchepas |

La communication avec PRONOTE passe par [`@blockshub/pawnote-lts`](https://github.com/BlocksHub/Pawnote-LTS), la même bibliothèque que Papillon.

## Comment ça marche

```
navigateur ──► /api/relais (Vercel, Paris) ──► serveur PRONOTE
session, clés et jeton     transmet, oublie
```

Le navigateur garde **toute** la session PRONOTE : numéro, clé de chiffrement, compteur, jeton. Le relais ne fait que transmettre et ne retient rien. Deux demandes peuvent donc tomber sur deux instances Vercel différentes : `tests/pronote.test.ts` le vérifie en alternant deux relais à chaque appel, face à un faux PRONOTE qui parle le protocole chiffré.

### Notifications

```
18 h ──► /api/reveil ──► Apple, Google ou Mozilla ──► service worker du téléphone ──► PRONOTE (par le relais)
         réveille        livre, sans pouvoir lire     compare, écrit la notification
```

Les jetons PRONOTE ne quittent pas l'appareil, donc le serveur ne peut pas aller voir les notes. Il réveille les téléphones, et chacun fait son propre point (`src/sw.ts`, `src/point.ts`).

- **Ce que le serveur garde** : l'adresse de livraison de l'abonné, sa clé de chiffrement publique, ses heures et une date de pause. Rien d'autre (`notifs/fiches.ts`). Tout tient dans le nom d'un fichier d'un Vercel Blob privé. « Couper les notifs », « Se déconnecter » et un lien PRONOTE rompu l'effacent ; une adresse où plus personne ne répond est effacée à la tournée suivante.
- **Ses clés d'envoi** : fabriquées par la fonction à la première demande, rangées dans le même Blob. Elles ne sont ni dans le code, ni sur GitHub.
- **Une notif à chaque réveil** : iOS et Chrome l'exigent. S'il n'y a rien de neuf, elle est muette et donne le prochain cours. Pendant les vacances, le téléphone demande lui-même une pause.
- **Le jeton** : il ne sert qu'une fois et change à chaque connexion, et Safari coupe un service worker au bout de 10 secondes. Le nouveau est donc mis à l'abri dès qu'il arrive (`services/pronote/jeton.ts`), et passé 4,5 secondes le téléphone renonce plutôt que de commencer une connexion.
- **Si le téléphone n'a pas le temps** : le message suit le [format déclaratif d'Apple](https://webkit.org/blog/16535/meet-declarative-web-push/), qui contient un texte de secours.
- **Un abonnement se perd** : iOS en oublie sans prévenir. Après quatre jours sans réveil, hors vacances, l'appli se réabonne seule à l'ouverture.
- **Jamais la note dans la notif** : un écran verrouillé se lit par-dessus l'épaule.

### Sécurité

- **Relais** : HTTPS seulement, deux types d'adresses acceptés (la page `mobile.eleve.html` et `appelfonction`), adresses locales et privées refusées après résolution DNS, connexion à l'adresse vérifiée, aucune redirection suivie, réponse limitée à 4 Mo.
- **Accès** : uniquement les demandes du site (origine et `Sec-Fetch-Site`). Ça bloque les autres sites. Un programme hors navigateur peut imiter ces en-têtes, d'où la limite : 300 demandes par minute et par adresse IP, un peu plus lors d'une rafale. Elle est large, car tout un lycée peut partager la même adresse.
- **Le relais n'enregistre rien** : ni base, ni fichier, ni `console.log`. Les demandes passent dans le corps d'un `POST`, donc rien de personnel dans les adresses que Vercel peut journaliser. Le relais voit les messages passer : PRONOTE ne les chiffre pas toujours en plus du HTTPS.
- **Seule trace** : au-delà de 20 demandes par minute, un compteur partagé entre instances (Runtime Cache de Vercel), rangé sous une empreinte de l'adresse IP. Il s'efface en une minute.
- **Sur l'appareil** : IndexedDB. « Se déconnecter » efface tout, dans tous les onglets.
- **Notifications** : mêmes règles d'accès que le relais, 40 demandes par minute et par adresse. On n'écrit qu'aux services d'Apple, Google, Mozilla et Microsoft. La tournée (`/api/reveil`) n'a pas d'adresse publique.
- **CSP stricte** : aucun script ni style extérieur. Deux appels extérieurs permis, depuis le navigateur et sans rien de personnel : l’annuaire des communes (`geo.api.gouv.fr`) et celui des établissements PRONOTE (`index-education.com`). Le texte des devoirs n'est jamais inséré comme du HTML.

### Le QR code sur un téléphone

PRONOTE ne montre son QR code que dans sa version ordinateur. Un téléphone est envoyé vers la version verte (`mobile.eleve.html`), qui ne l'a nulle part. Trois choses permettent d'y arriver quand même :

- **L'adresse** : `eleve.html?fd=1` demande la version ordinateur. Vérifié sur le serveur de démonstration. Avec un ENT entre les deux, on n'est pas sûr que `fd=1` survive au détour.
- **La page de passage** (`/ordi/<établissement>`, `src/ecrans/Ordi.tsx`) : Chrome, Opera, Edge et DuckDuckGo gardent la version ordinateur pour tout l'onglet. L'élève la demande donc sur une page à nous, avant PRONOTE ; elle se recharge, le remarque et file vers PRONOTE. Le navigateur se présente alors comme un ordinateur jusqu'au bout. Elle ne part toute seule que vers `*.index-education.net` ; pour un autre serveur, elle affiche son nom et attend un appui. Safari et Firefox retiennent ce choix site par site : ils vont droit à PRONOTE.
- **La lecture** : en version ordinateur, le QR code est minuscule sur la capture. `src/logique/lecteurQr.ts` le repère, recadre et agrandit avant de le lire.

## Encre fraîche

« Sèche pas » : l'encre ne sèche jamais. Tout le dessin part de là.

- **L'encre dit quelque chose.** Son niveau en haut de chaque écran, c'est ce qu'il reste de la journée, les devoirs à rendre, ou la moyenne sur 20. Elle est calculée par la carte graphique (`src/encre`, sans bibliothèque), clapote quand on la touche et se met en pause dès qu'on ne la voit plus. Sans WebGL 2, un dégradé la remplace.
- **Les titres s'étalent.** La police Anybody varie en largeur : chaque ligne s'étire jusqu'au bord (`src/logique/etirement.ts`).
- **Grave**, la goutte de l'accent, est la mascotte. Elle flotte, suit le doigt des yeux, et fait la tête quand il y a contrôle.
- **Le logo, l'icône et les lettres du titre** sont calculés par les scripts de `dessins/`.
- **Les vidéos** du site filment les vrais composants, image par image. Elles sont hébergées ici et ne se chargent que si on appuie dessus.
- **Moins d'animations** : le réglage de l'appareil est respecté, et il y en a un dans l'appli.

## Développer

Node 22.

```bash
npm install
npm run dev       # http://localhost:5173, relais compris
npm run verif     # types, tests, compilation
npm run ecrans    # parcourt tous les écrans dans Chrome (après npm run build)
```

Aucun secret dans le dépôt. Vercel lit `vercel.json`. Pour les notifications, il faut un Vercel Blob **privé** relié au projet : Vercel ajoute alors lui-même `BLOB_READ_WRITE_TOKEN`. Sans lui, tout le reste marche.

## Limites connues

- Espace **élève** seulement, pas parent ni prof.
- La connexion complète n'a été vérifiée que face au faux PRONOTE des tests, pas sur un vrai compte. Le relais en ligne ouvre bien une session sur le [serveur de démonstration officiel](https://demo.index-education.net/pronote/) (PRONOTE 2026.2.9), sans aller jusqu'à l'identification.
- L'affichage et la connexion ont été essayés avec WebKit 2.52, le moteur de Safari, mais pas sur un vrai iPhone. Les adresses qui ouvrent Chrome, Opera ou Firefox viennent du [code de Telegram pour iOS](https://github.com/TelegramMessenger/Telegram-iOS/blob/master/submodules/OpenInExternalAppUI/Sources/OpenInOptions.swift). Si l'une d'elles ne marche plus, il reste « copier le lien ».
- Les notifications ont été essayées dans Chrome, pas sur un vrai iPhone. Il leur faut iOS 16.4 et l'appli sur l'écran d'accueil. Elles arrivent à un quart d'heure près : c'est la précision de l'offre gratuite de Vercel.
- Un serveur PRONOTE peut refuser les connexions venant de Vercel, ou couper une session si l'adresse IP du relais change.
- PRONOTE n'a pas d'accès public documenté : une mise à jour peut casser la connexion.
- L'offre gratuite de Vercel est réservée à un usage non commercial.

## Licence

[GPL-3.0](LICENSE). Copyright © l'équipe et les contributeurs de Papillon pour le code d'origine ; copyright © 2026 Spidey Dev pour les modifications, faites à partir du 31 décembre 2026. L'historique Git complet de Papillon est conservé dans ce dépôt.

Polices [Anybody](licences/Anybody.txt) et [Onest](licences/Onest.txt) (SIL OFL). Lecture des QR codes : [jsQR](https://github.com/cozmo/jsQR) (Apache 2.0). Le nom et le logo de Papillon ne sont pas utilisés.
