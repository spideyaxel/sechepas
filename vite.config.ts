import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";

import react from "@vitejs/plugin-react";
import { type Connect, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

import { creerRelais } from "./relais/index.js";

/** En local, joue le rôle de Vercel : le relais et les en-têtes de vercel.json. */
function commeVercel(): Plugin {
  const relais = creerRelais();
  const entetes: { source: string; headers: { key: string; value: string }[] }[] =
    JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")).headers;

  const repondre = async (requete: IncomingMessage, reponse: ServerResponse) => {
    const morceaux: Buffer[] = [];
    for await (const morceau of requete) morceaux.push(morceau as Buffer);
    const resultat = await relais(new Request(`http://${requete.headers.host}${requete.url}`, {
      method: "POST",
      headers: requete.headers as Record<string, string>,
      body: Buffer.concat(morceaux),
    }));
    reponse.writeHead(resultat.status, Object.fromEntries(resultat.headers));
    reponse.end(await resultat.text());
  };
  const intergiciel: Connect.NextHandleFunction = (requete, reponse, suite) => {
    if (requete.url === "/api/relais" && requete.method === "POST") void repondre(requete, reponse);
    else suite();
  };

  return {
    name: "comme-vercel",
    configureServer: serveur => { serveur.middlewares.use(intergiciel); },
    configurePreviewServer: serveur => {
      serveur.middlewares.use((requete, reponse, suite) => {
        for (const { source, headers } of entetes) {
          if (!new RegExp(`^${source}$`).test(requete.url ?? "/")) continue;
          for (const { key, value } of headers) {
            if (key !== "Strict-Transport-Security") reponse.setHeader(key, value);
          }
        }
        intergiciel(requete, reponse, suite);
      });
    },
  };
}

export default defineConfig({
  resolve: { alias: { "@": new URL(".", import.meta.url).pathname.replace(/\/$/, "") } },
  plugins: [
    react(),
    commeVercel(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"],
        // Les vidéos se chargent à la demande, jamais d'avance.
        globIgnores: ["videos/**"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        // Sans ça, une nouvelle version attend que tous les onglets soient fermés.
        skipWaiting: true,
        clientsClaim: true,
        importScripts: ["partage.js"],
      },
      manifest: {
        id: "/",
        name: "Sèchepas",
        short_name: "Sèchepas",
        description: "Ton emploi du temps, tes devoirs et tes notes PRONOTE, sans galérer.",
        lang: "fr",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#2A3CFF",
        theme_color: "#0C1335",
        categories: ["education"],
        icons: [
          { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icones/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        share_target: {
          action: "/partage",
          method: "POST",
          enctype: "multipart/form-data",
          params: { files: [{ name: "image", accept: ["image/*"] }] },
        },
        shortcuts: [
          { name: "Emploi du temps", url: "/cours" },
          { name: "Devoirs", url: "/devoirs" },
          { name: "Notes", url: "/notes" },
        ],
      },
    }),
  ],
  build: { target: "es2022", assetsInlineLimit: 0 },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
