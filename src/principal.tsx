import "@fontsource-variable/outfit";
import "./styles.css";

import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";

import { loadSubjectFormats } from "@/utils/subjects/utils";

import { App } from "./App";
import { demarrer } from "./etat";

registerSW({ immediate: true });

// Les noms de matières arrivent avant le premier affichage, pour ne pas changer sous les yeux.
void loadSubjectFormats().catch(() => {}).then(demarrer);

createRoot(document.getElementById("racine")!).render(<App />);
