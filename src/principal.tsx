import "./styles/base.css";
import "./styles/appli.css";

import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";

import { loadSubjectFormats } from "@/utils/subjects/utils";

import { App } from "./App";
import { demarrer } from "./etat";
import { toutVu, verifierNotifs } from "./notifs";
import { aller } from "./routeur";

registerSW({ immediate: true });

// Une notification touchée pendant que l'appli est ouverte : on change d'écran sans recharger.
navigator.serviceWorker?.addEventListener("message", ({ data }) => { if (typeof data?.aller === "string") aller(data.aller); });
void verifierNotifs().catch(() => {});
const vu = () => { if (document.visibilityState === "visible") void toutVu().catch(() => {}); };
document.addEventListener("visibilitychange", vu);
vu();

// Les noms de matières arrivent avant le premier affichage, pour ne pas changer sous les yeux.
void loadSubjectFormats().catch(() => {}).then(demarrer);

createRoot(document.getElementById("racine")!).render(<App />);
