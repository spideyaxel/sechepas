// Parcourt tous les écrans dans un vrai Chrome : démo, connexion par QR code
// face au faux PRONOTE, hors ligne, déconnexion. Échoue à la moindre erreur.
// Usage : npm run build && npm run ecrans [adresse d'un site déjà en ligne]
import assert from "node:assert/strict";
import { createECDH } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

import puppeteer from "puppeteer-core";
import QRCode from "qrcode";
import { preview, runnerImport } from "vite";

import { FauxPronote } from "./faux-pronote.ts";

const enLigne = process.argv[2];
const serveur = enLigne ? null : await preview({ preview: { port: 4173 } });
const SITE = enLigne ?? "http://localhost:4173";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
mkdirSync("captures", { recursive: true });

const navigateur = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  // La carte graphique est imitée par le processeur : l'encre se dessine aussi en intégration.
  args: ["--no-sandbox", "--lang=fr-FR", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const soucis = [];
const ANNUAIRE = [
  { url: "https://autre.index-education.net/pronote/", nomEtab: "LYCEE LOIN D'ICI", lat: "48.7", long: "2.4", cp: "91000" },
  { url: "https://demo.index-education.net/pronote", nomEtab: "COLLEGE JEAN MOULIN", lat: "48.80", long: "2.12", cp: "78000" },
];
let etape = "";

async function ouvrir(options = {}) {
  const contexte = await navigateur.createBrowserContext();
  const page = await contexte.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...options.ecran });
  // Sans animations sauf demande : les captures sont stables, et ce mode-là est testé partout.
  await page.emulateMediaFeatures([
    { name: "prefers-color-scheme", value: options.sombre ? "dark" : "light" },
    { name: "prefers-reduced-motion", value: options.anime ? "no-preference" : "reduce" },
  ]);
  if (options.sansEncre) {
    await page.evaluateOnNewDocument(() => {
      const { getContext } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.getContext = function (type, ...reste) { return type === "webgl2" ? null : getContext.call(this, type, ...reste); };
    });
  }
  page.on("pageerror", erreur => soucis.push(`${etape} : ${erreur.message}`));
  page.on("console", message => { if (message.type() === "error" && !options.erreursPermises) soucis.push(`${etape} : ${message.text()}`); });
  return page;
}
const texte = page => page.evaluate(() => document.body.innerText);
const cliquer = async (page, libelle) => {
  const cible = await page.waitForSelector(`::-p-text(${libelle})`, { visible: true });
  await cible.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  await cible.click();
};
const attendre = (page, attendu) => page.waitForFunction(t => document.body.innerText.includes(t), {}, attendu);

async function verifier(page, nom) {
  etape = nom;
  await page.evaluate(() => document.fonts.ready);
  await new Promise(resolve => setTimeout(resolve, 250));
  await page.screenshot({ path: `captures/${nom}.png`, fullPage: false });
  const deborde = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (deborde) soucis.push(`${nom} : la page déborde en largeur`);
  // La page coupe ce qui dépasse : un titre trop large ne se verrait pas dans la mesure du dessus.
  const coupes = await page.$$eval(".etire > span", lignes => lignes.filter(l => l.getBoundingClientRect().right > innerWidth).map(l => l.textContent));
  if (coupes.length > 0) soucis.push(`${nom} : titre coupé, ${coupes.join(", ")}`);
  await page.evaluate(await (await import("node:fs/promises")).readFile(axe, "utf8"));
  const { violations } = await page.evaluate(() => globalThis.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }));
  for (const v of violations) soucis.push(`${nom} : ${v.id}, ${v.nodes.slice(0, 3).map(n => `${n.target} ${n.any[0]?.message ?? ""}`).join(" ; ")}`);
}

async function demo(nom, options) {
  const page = await ouvrir(options);
  await page.goto(SITE, { waitUntil: "networkidle0" });
  await verifier(page, `${nom}-bienvenue`);
  await cliquer(page, "Essayer la démo");
  await attendre(page, "À rendre");
  await verifier(page, `${nom}-accueil`);
  for (const [chemin, attendu] of [["cours", "Semaine du"], ["devoirs", "Ajouter un devoir"], ["notes", "moyenne générale"], ["reglages", "Apparence"], ["a-propos", "Papillon"], ["connexion", "Ta ville"]]) {
    await page.goto(`${SITE}/${chemin}`, { waitUntil: "networkidle0" });
    await attendre(page, attendu);
    await verifier(page, `${nom}-${chemin}`);
    if (chemin === "cours") {
      await page.click('.bascule [aria-pressed="false"]');
      await verifier(page, `${nom}-cours-autre-vue`);
      await page.click(".case");
      await page.waitForSelector("dialog[open]");
      await verifier(page, `${nom}-cours-fiche`);
    }
  }
  return page;
}

// --- Tous les écrans, en trois tailles et deux thèmes
await (await demo("telephone")).close();
await (await demo("sans-encre", { sansEncre: true })).close();
await (await demo("telephone-sombre", { sombre: true })).close();
await (await demo("tablette", { ecran: { width: 820, height: 1180, deviceScaleFactor: 1 } })).close();
await (await demo("ordinateur", { ecran: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false } })).close();
await (await demo("ordinateur-sombre", { sombre: true, ecran: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false } })).close();
{
  const page = await demo("petit", { ecran: { width: 320, height: 568 } });
  await page.close();
}

// --- Avec toutes les animations : le rideau, la mascotte, un devoir coché, les démos de l'accueil
{
  etape = "animations";
  const page = await ouvrir({ anime: true, ecran: { deviceScaleFactor: 1 } });
  await page.goto(SITE, { waitUntil: "load" });
  await attendre(page, "Essayer la démo");
  await new Promise(resolve => setTimeout(resolve, 3500));
  await page.screenshot({ path: "captures/anime-accueil-du-site.png" });
  const phrase = await page.$eval(".ecran-demo h1", titre => titre.textContent);
  await page.$eval('.glisse-heure input', champ => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(champ, "1010");
    champ.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.notEqual(await page.$eval(".ecran-demo h1", titre => titre.textContent), phrase, "l'heure doit changer la phrase");
  for (let reste = 3; reste > 0; reste--) {
    await page.waitForFunction(n => document.querySelectorAll(".quoi-rendre .devoir").length === n, {}, reste);
    await page.$eval(".quoi-rendre input", case_ => case_.click());
  }
  await attendre(page, "Tout est fait");
  await cliquer(page, "Essayer la démo");
  await attendre(page, "Salut Alex");
  await page.waitForFunction(() => getComputedStyle(document.querySelector(".rideau")).visibility === "hidden");
  await page.click(".flotteur button");
  await new Promise(resolve => setTimeout(resolve, 1500));
  await page.screenshot({ path: "captures/anime-accueil.png" });
  await page.click('nav a[href="/devoirs"]');
  await attendre(page, "6 devoirs");
  await page.$eval(".devoir input", case_ => case_.click());
  await attendre(page, "5 devoirs");
  await attendre(page, "2 devoirs faits");
  await page.close();
}

// --- Les vidéos : rien avant d'appuyer, puis elles se chargent et se ferment
{
  etape = "vidéos";
  const page = await ouvrir();
  const demandees = [];
  page.on("request", requete => { if (requete.url().endsWith(".mp4")) demandees.push(new URL(requete.url()).pathname); });
  const regarder = async bouton => {
    await page.click(bouton);
    await page.waitForFunction(() => document.querySelector("dialog video")?.readyState > 0);
    await page.click('dialog [aria-label="Fermer"]');
    await page.waitForFunction(() => !document.querySelector("dialog"));
  };
  await page.goto(SITE, { waitUntil: "networkidle0" });
  assert.deepEqual(demandees, []);
  await regarder(".affiche-film");
  await regarder(".trois-gestes button.discret");
  assert.deepEqual([...new Set(demandees)], ["/videos/bande-annonce.mp4", "/videos/connexion.mp4"]);
  await page.close();
}

// --- Devoirs perso, simulateur, hors ligne, déconnexion
{
  etape = "parcours démo";
  const page = await ouvrir({ erreursPermises: true });
  await page.goto(SITE, { waitUntil: "networkidle0" });
  await cliquer(page, "Essayer la démo");
  await attendre(page, "À rendre");
  await page.goto(`${SITE}/devoirs`, { waitUntil: "networkidle0" });
  await cliquer(page, "Ajouter un devoir");
  await page.waitForSelector("dialog[open]");
  await page.type('[name="matiere"]', "Latin");
  await page.type('[name="consigne"]', "Traduire si x < 3 & y > 2");
  await verifier(page, "devoir-formulaire");
  await page.click("dialog .actions .bouton:last-child");
  await attendre(page, "Traduire si x < 3 & y > 2");
  await page.click('[aria-label="Latin, fait"]');
  await attendre(page, "2 devoirs faits");
  await new Promise(resolve => setTimeout(resolve, 200)); // Le temps d'écrire sur l'appareil.
  await page.reload({ waitUntil: "networkidle0" });
  await attendre(page, "2 devoirs faits");

  await page.goto(`${SITE}/notes`, { waitUntil: "networkidle0" });
  const avant = await page.$eval(".simulateur dl", dl => dl.textContent);
  await page.$eval('input[type="range"]', champ => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(champ, "20");
    champ.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.notEqual(await page.$eval(".simulateur dl", dl => dl.textContent), avant, "le simulateur doit réagir");
  await (await page.$(".simulateur")).screenshot({ path: "captures/simulateur.png" });

  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: "networkidle0" });
  await page.setOfflineMode(true);
  for (const [chemin, attendu] of [["", "À rendre"], ["cours", "Semaine du"], ["notes", "moyenne générale"], ["connexion", "Ta ville"]]) {
    await page.goto(`${SITE}/${chemin}`, { waitUntil: "load" });
    await attendre(page, attendu);
    if (chemin === "") {
      await attendre(page, "Hors ligne");
      await verifier(page, "hors-ligne");
    }
  }
  await page.setOfflineMode(false);

  await page.goto(`${SITE}/reglages`, { waitUntil: "networkidle0" });
  await cliquer(page, "Quitter la démo");
  await page.waitForSelector("dialog[open]");
  await verifier(page, "deconnexion");
  await page.click("dialog .bouton.rouge");
  await attendre(page, "Essayer la démo");
  const reste = await page.evaluate(async () => ({ bases: (await indexedDB.databases()).map(b => b.name).filter(n => n === "sechepas"), local: localStorage.length, session: sessionStorage.length, cookies: document.cookie }));
  assert.deepEqual(reste, { bases: [], local: 0, session: 0, cookies: "" }, "la déconnexion doit tout effacer");
  await page.close();
}

// --- Vraie connexion par QR code, face au faux PRONOTE
{
  etape = "connexion";
  const pronote = new FauxPronote(new Date(), false);
  const page = await ouvrir({ erreursPermises: true });
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on("request", requete => {
    const json = corps => requete.respond({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corps) });
    if (requete.url().startsWith("https://geo.api.gouv.fr/")) return void json([{ nom: "Versailles", centre: { coordinates: [2.1191, 48.8039] }, codesPostaux: ["78000"] }]);
    if (requete.url() === "https://www.index-education.com/swie/geoloc.php") return void json(ANNUAIRE);
    if (!requete.url().endsWith("/api/relais")) return void requete.continue();
    const { url, methode, corps } = JSON.parse(requete.postData());
    void requete.respond({ status: 200, contentType: "application/json", body: JSON.stringify(pronote.repondre({ url: new URL(url), methode, corps })) });
  });
  await page.goto(`${SITE}/connexion`, { waitUntil: "networkidle0" });

  writeFileSync("captures/autre-qr.png", await QRCode.toBuffer("https://exemple.fr", { width: 400 }));

  // Le parcours normal : ville, établissement, capture d'écran.
  await page.type('input[type="search"]', "versailles");
  await cliquer(page, "Versailles");
  await attendre(page, "Collège Jean Moulin");
  await verifier(page, "connexion-etablissement");
  await page.type('input[type="search"]', "jean moulin");
  await cliquer(page, "Collège Jean Moulin");
  await attendre(page, "Ouvrir PRONOTE");
  await verifier(page, "connexion-gestes");
  await page.screenshot({ path: "captures/connexion-gestes-entier.png", fullPage: true });
  assert.equal(await page.$eval(".appel a", a => a.href), "https://demo.index-education.net/pronote/eleve.html?fd=1");
  pronote.pin = await page.$eval(".code-pronote", code => code.textContent);
  assert.match(pronote.pin, /^[1-9]{4}$/);
  // Une fois PRONOTE ouvert ailleurs, Sèchepas attend la capture.
  await Promise.all([
    page.browserContext().waitForTarget(cible => cible !== page.target() && cible.url().includes("eleve.html"), { timeout: 10_000 }),
    page.click(".appel a"),
  ]);
  for (const autre of await page.browserContext().pages()) if (autre !== page) await autre.close();
  await page.bringToFront();
  await attendre(page, "Choisir ma capture");
  await page.reload({ waitUntil: "networkidle0" });
  await attendre(page, "Choisir ma capture");
  assert.equal(await page.$eval(".rappel strong", code => code.textContent), pronote.pin, "le code doit survivre à une fermeture");
  await verifier(page, "connexion-retour");
  await cliquer(page, "Je suis bloqué");
  for (const [vu, aide] of [["mais pas de QR code", "version téléphone"], ["Pas sécurisée", "Copier le lien"], ["accueil de mon ENT", "Rouvrir PRONOTE"], ["j’ai un ordi", "Scanner avec la caméra"], ["Un petit QR code vert", "Parfait"]]) {
    await cliquer(page, vu);
    await attendre(page, aide);
  }
  await verifier(page, "connexion-aide");
  await page.screenshot({ path: "captures/connexion-aide-entier.png", fullPage: true });

  const champ = await page.$('input[type="file"]');
  await champ.uploadFile("captures/autre-qr.png");
  await attendre(page, "Ce n’est pas un QR code PRONOTE");
  // Un autre code que celui proposé : Sèchepas le demande.
  const propose = pronote.pin;
  pronote.pin = "8064";
  // Une capture en version ordinateur : toute la page sur l'écran du téléphone, et un QR code minuscule au milieu.
  const ecran = await page.browserContext().newPage();
  await ecran.setViewport({ width: 1179, height: 2556 });
  const dessin = (await QRCode.toBuffer(pronote.qr(), { width: 600, margin: 0 })).toString("base64");
  await ecran.setContent(`<body style="margin:0;font:16px sans-serif">${"<p>Emploi du temps, cahier de textes, notes, compétences, vie scolaire, communication. Exercice 12 page 48.</p>".repeat(20)}
    <div style="display:grid;place-items:center;gap:20px;padding:60px">Flashez ce QR Code avec l’application mobile<img width="216" src="data:image/png;base64,${dessin}"></div>
    ${"<p>Emploi du temps, cahier de textes, notes, compétences, vie scolaire, communication. Exercice 12 page 48.</p>".repeat(20)}`);
  await ecran.screenshot({ path: "captures/qr.png" });
  await ecran.close();
  await page.bringToFront();
  await champ.uploadFile("captures/qr.png");
  await attendre(page, "Code ou QR code refusé");
  assert.equal(await page.$eval('[name="pin"]', entree => entree.value), propose);
  await verifier(page, "connexion-pin");
  await page.$eval('[name="pin"]', entree => { entree.value = ""; });
  await page.type('[name="pin"]', pronote.pin);
  await page.click(".formulaire .bouton:last-child");
  await attendre(page, "Salut Alex");
  await attendre(page, "Exercice 12");
  await attendre(page, "Contrôle N2");
  await verifier(page, "pronote-accueil");
  assert(!(await texte(page)).includes("alert(1)</script>"));

  await page.goto(`${SITE}/devoirs`, { waitUntil: "networkidle0" });
  await page.click('[aria-label="Mathématiques, fait"]');
  await page.waitForFunction(() => document.body.innerText.includes("1 devoir fait"));
  await new Promise(resolve => setTimeout(resolve, 1500));
  assert.equal(pronote.faits.get("T1"), true, "la case cochée doit arriver dans PRONOTE");

  pronote.jetons.clear();
  await page.reload({ waitUntil: "networkidle0" });
  await attendre(page, "Reconnecter PRONOTE");
  await verifier(page, "pronote-lien-perdu");
  assert((await texte(page)).includes("Germinal"), "les anciennes données restent lisibles");
  await page.close();
}

// --- Sur iPhone, appli installée : ses liens s'ouvrent dans une fenêtre Safari à part, donc on choisit son navigateur
{
  etape = "iphone";
  const page = await ouvrir();
  await page.browserContext().overridePermissions(new URL(SITE).origin, ["clipboard-read", "clipboard-sanitized-write"]);
  await page.setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1");
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, "standalone", { value: true });
    // Aucun de ces navigateurs n'existe ici : on ne suit pas leurs liens. Sans HTTPS, ils gardent l'adresse ordinaire.
    document.addEventListener("click", clic => {
      const lien = clic.target.closest("a");
      if (lien && (/^(touch|googlechromes)/.test(lien.protocol) || lien.pathname.startsWith("/ordi/"))) clic.preventDefault();
    }, true);
  });
  const adresse = "https://demo.index-education.net/pronote/eleve.html?fd=1";
  const passage = `${new URL(SITE).origin}/ordi/demo`;
  const copie = () => page.evaluate(() => navigator.clipboard.readText());
  await page.goto(`${SITE}/connexion`, { waitUntil: "networkidle0" });
  await page.focus('input[type="search"]');
  await page.keyboard.sendCharacter(adresse);
  await cliquer(page, "Utiliser");
  await cliquer(page, "Ouvrir PRONOTE");
  await page.waitForSelector("dialog[open]");
  await verifier(page, "connexion-navigateurs");
  await cliquer(page, "Opera");
  assert(await page.$("dialog[open]"), "tant que rien ne s'ouvre, on peut essayer un autre navigateur");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await attendre(page, "Choisir ma capture");
  assert.equal(await page.$("dialog[open]"), null);
  const lienPronote = () => page.$$eval("a", liens => liens.find(({ textContent }) => textContent.startsWith("Rouvrir PRONOTE"))?.getAttribute("href"));
  assert.equal(await lienPronote(), passage.replace("https:", "touch-https:"), "Opera passe d'abord par la page qui demande la version ordi");
  await page.reload({ waitUntil: "networkidle0" });
  await attendre(page, "Rouvrir PRONOTE avec Opera");
  await cliquer(page, "Revoir les 3 gestes");
  await attendre(page, "« Afficher la version bureau »".replaceAll(" »", "\u00a0»").replaceAll("« ", "«\u00a0"));
  await verifier(page, "connexion-gestes-iphone");
  await page.goBack({ waitUntil: "networkidle0" }).catch(() => {});
  await page.goto(`${SITE}/connexion`, { waitUntil: "networkidle0" });
  await cliquer(page, "J’ai déjà ma capture");

  await cliquer(page, "Je suis bloqué");
  await cliquer(page, "mais pas de QR code");
  await attendre(page, "Encore vert");
  await verifier(page, "connexion-vert-iphone");
  await cliquer(page, "Copier le lien");
  await attendre(page, "Lien copié");
  assert.equal(await copie(), adresse, "sur la page verte, on colle directement l'adresse de PRONOTE");
  await cliquer(page, "Pas sécurisée");
  await verifier(page, "connexion-aide-iphone");
  await page.screenshot({ path: "captures/connexion-aide-iphone-entier.png", fullPage: true });
  await cliquer(page, "Choisir un navigateur");
  await cliquer(page, "copier le lien");
  await attendre(page, "Copier le lien de PRONOTE");
  assert.equal(await copie(), passage);
  await page.close();
}

// --- La page de passage : sur téléphone elle explique, en version ordinateur elle file vers PRONOTE
{
  etape = "version ordi";
  const page = await ouvrir({ erreursPermises: true });
  await page.setBypassServiceWorker(true);
  let parti = null;
  await page.setRequestInterception(true);
  page.on("request", requete => {
    if (new URL(requete.url()).origin === new URL(SITE).origin || requete.url().startsWith("data:")) return void requete.continue();
    parti = { adresse: requete.url(), origine: requete.headers().referer };
    void requete.abort();
  });
  await page.setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1 OPT/5.9.0");
  await page.goto(`${SITE}/ordi/demo`, { waitUntil: "networkidle0" });
  await attendre(page, "Touche ⋮ en bas à droite");
  await verifier(page, "version-ordi-telephone");
  assert.equal(parti, null, "la version téléphone doit attendre");

  await page.setUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Safari/605.1.15 OPT/5.9.0");
  await page.setViewport({ width: 980, height: 1850, deviceScaleFactor: 1, hasTouch: true });
  await page.goto(`${SITE}/ordi/pronote.exemple.fr/pronote`, { waitUntil: "networkidle0" });
  await attendre(page, "Ouvrir pronote.exemple.fr");
  await verifier(page, "version-ordi-autre-serveur");
  await new Promise(resolve => setTimeout(resolve, 1500));
  assert.equal(parti, null, "un serveur inconnu ne s'ouvre pas tout seul");
  await page.goto(`${SITE}/ordi/demo`, { waitUntil: "domcontentloaded" });
  await new Promise(resolve => setTimeout(resolve, 3000));
  assert.deepEqual(parti, { adresse: "https://demo.index-education.net/pronote/eleve.html?fd=1", origine: `${new URL(SITE).origin}/` });
  await page.close();
}

// --- En démo : une fausse notification, pour voir
{
  etape = "fausse-notif";
  const page = await ouvrir();
  await page.browserContext().overridePermissions(new URL(SITE).origin, ["notifications"]);
  await page.goto(SITE, { waitUntil: "networkidle0" });
  await cliquer(page, "Essayer la démo");
  await attendre(page, "À rendre");
  await page.evaluate(() => document.querySelector('a[href="/reglages"]').click());
  await attendre(page, "en voici une fausse");
  await cliquer(page, "Voir une notif");
  const [{ titre, ecran }] = await (await page.waitForFunction(async () => {
    const notifs = await (await navigator.serviceWorker.ready).getNotifications();
    return notifs.length > 0 && notifs.map(({ title, data }) => ({ titre: title, ecran: data.page }));
  })).jsonValue();
  assert.match(titre, /^Nouvelle note en /);
  assert.equal(ecran, "/notes");
  await page.close();
}

// --- Notifications : le serveur réveille le téléphone, qui va voir PRONOTE et dit ce qui a changé
if (!enLigne) {
  etape = "notifications";
  const [{ module: { creerNotifs, creerReveil } }, { module: { ecrireMessage } }] = await Promise.all(["index", "envoi"].map(nom => runnerImport(`./notifs/${nom}.ts`)));
  const pronote = new FauxPronote(new Date(), false);
  const [fichiers, envois] = [new Map(), []];
  const magasin = {
    lister: async dossier => [...fichiers.keys()].filter(chemin => chemin.startsWith(dossier)),
    lire: async chemin => fichiers.get(chemin) ?? null,
    ecrire: async (chemin, contenu) => fichiers.set(chemin, contenu),
    effacer: async chemins => { for (const chemin of chemins) fichiers.delete(chemin); },
  };
  const pousser = async (_abonnement, message) => { envois.push(message); return 201; };
  const notifs = creerNotifs({ magasin, pousser, passe: async () => true, apres: () => {}, vientDuSite: requete => requete.headers.get("x-sechepas") === "1" });
  // Un deuxième site, dont le relais mène au faux PRONOTE : les demandes du service worker ne s'interceptent pas.
  const essai = await preview({
    preview: { port: 4174 },
    plugins: [{
      name: "essai", enforce: "pre",
      configurePreviewServer: ({ middlewares }) => void middlewares.use(async (requete, reponse, suite) => {
        if (!requete.url.startsWith("/api/")) return suite();
        const morceaux = [];
        for await (const morceau of requete) morceaux.push(morceau);
        const corps = Buffer.concat(morceaux).toString();
        if (requete.url === "/api/relais") {
          const { url, ...demande } = JSON.parse(corps);
          return void reponse.setHeader("Content-Type", "application/json").end(JSON.stringify(pronote.repondre({ url: new URL(url), ...demande })));
        }
        const resultat = await notifs(new Request(`http://localhost:4174${requete.url}`, { method: requete.method, headers: requete.headers, body: corps }));
        reponse.writeHead(resultat.status, Object.fromEntries(resultat.headers)).end(await resultat.text());
      }),
    }],
  });
  const ADRESSE = "http://localhost:4174";
  const page = await ouvrir();
  await page.browserContext().overridePermissions(ADRESSE, ["notifications"]);
  const courbe = createECDH("prime256v1");
  const cles = { p256dh: courbe.generateKeys("base64url"), auth: Buffer.alloc(16, "a").toString("base64url") };
  // Ce Chrome n'a pas de service de livraison : on imite l'abonnement, tout le reste est vrai.
  await page.evaluateOnNewDocument(keys => {
    const endpoint = "https://web.push.apple.com/essai";
    const abonnement = { endpoint, toJSON: () => ({ endpoint, keys }), unsubscribe: async () => sessionStorage.removeItem("abonne") };
    PushManager.prototype.getSubscription = async () => (sessionStorage.getItem("abonne") ? abonnement : null);
    PushManager.prototype.subscribe = async () => { sessionStorage.setItem("abonne", "oui"); return abonnement; };
  }, cles);
  await page.goto(`${ADRESSE}/connexion`, { waitUntil: "networkidle0" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.focus('input[type="search"]');
  await page.keyboard.sendCharacter("https://demo.index-education.net/pronote/eleve.html");
  await cliquer(page, "Utiliser");
  await cliquer(page, "J’ai déjà ma capture");
  writeFileSync("captures/qr-notifs.png", await QRCode.toBuffer(pronote.qr(), { width: 700, margin: 3 }));
  await (await page.waitForSelector('input[type="file"]')).uploadFile("captures/qr-notifs.png");
  await page.waitForSelector('[name="pin"]');
  await page.$eval('[name="pin"]', entree => { entree.value = ""; });
  await page.type('[name="pin"]', pronote.pin);
  await page.click(".formulaire .bouton:last-child");
  await attendre(page, "Nouvelle note");
  await verifier(page, "notifs-invitation");
  await cliquer(page, "Activer les notifs");
  await page.waitForFunction(() => !document.querySelector(".invitation"));
  assert.deepEqual(envois.map(({ type }) => type), ["bienvenue"]);
  const abonnes = () => [...fichiers.keys()].filter(chemin => chemin.startsWith("abonnes/")).map(chemin => chemin.split("/")[2]);
  assert.deepEqual(abonnes(), ["18"]);

  // Le soir venu : la tournée du serveur, puis ce que le téléphone en fait.
  const cdp = await page.createCDPSession();
  const inscription = new Promise(resolve => cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
    const notre = registrations.find(({ scopeURL }) => scopeURL.startsWith(ADRESSE));
    if (notre) resolve(notre.registrationId);
  }));
  await cdp.send("ServiceWorker.enable");
  const registrationId = await inscription;
  const soir = new Date();
  soir.setUTCDate(soir.getUTCDate() + (3 - soir.getUTCDay() + 7) % 7);
  soir.setUTCHours(new Intl.DateTimeFormat("en", { timeZone: "Europe/Paris", hour: "numeric", hourCycle: "h23" }).format(soir.setUTCHours(16, 5)) === "18" ? 16 : 17);
  const lireNotifs = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, body, silent, data }) => ({ title, body, silent, page: data.page })));
  const reveiller = async attendu => {
    envois.length = 0;
    await creerReveil({ magasin, pousser, maintenant: () => soir })();
    assert.deepEqual(envois.map(({ type }) => type), ["point"]);
    await cdp.send("ServiceWorker.deliverPushMessage", { origin: ADRESSE, registrationId, data: ecrireMessage(envois[0]) });
    for (let i = 0; i < 60; i++) {
      const [notif] = await lireNotifs();
      if (notif && attendu(notif)) return notif;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.fail(`pas la notification attendue : ${JSON.stringify(await lireNotifs())}`);
  };
  const premiere = await reveiller(({ body }) => body.includes("Rien de neuf"));
  assert.equal(premiere.silent, true);
  pronote.ajouts.notes.push({ matiere: "MATHEMATIQUES", valeur: "17", sujet: "Interro sur Thalès" });
  const seconde = await reveiller(({ title }) => title.includes("Nouvelle note"));
  assert.deepEqual(seconde, { title: "Nouvelle note en Maths", body: "Interro sur Thalès", silent: false, page: "/notes" });
  assert.equal((await lireNotifs()).length, 1, "la nouvelle notification remplace l'ancienne");

  // Revenir dans l'appli suffit pour que ce soit vu.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForFunction(async () => (await (await navigator.serviceWorker.ready).getNotifications()).length === 0);
  await page.evaluate(() => document.querySelector('a[href="/reglages"]').click());
  await attendre(page, "Ton téléphone passe voir PRONOTE");
  await verifier(page, "notifs-reglages");
  await page.screenshot({ path: "captures/notifs-reglages-entier.png", fullPage: true });
  // Le serveur l'a perdu. Quand plus aucun réveil n'arrive depuis des jours, l'appli se réabonne seule à l'ouverture.
  for (const chemin of fichiers.keys()) if (chemin.startsWith("abonnes/")) fichiers.delete(chemin);
  for (const [jours, attendu] of [[2, []], [5, ["18"]]]) {
    await page.evaluate(quand => new Promise(resolve => {
      const ouverture = indexedDB.open("sechepas");
      ouverture.onsuccess = () => {
        const transaction = ouverture.result.transaction("donnees", "readwrite");
        transaction.objectStore("donnees").put(quand, "reveil");
        transaction.oncomplete = () => { ouverture.result.close(); resolve(); };
      };
    }), Date.now() - jours * 24 * 3600 * 1000);
    await page.reload({ waitUntil: "networkidle0" });
    assert.deepEqual(abonnes(), attendu, `${jours} jours sans réveil`);
  }
  await attendre(page, "Ton téléphone passe voir PRONOTE");
  await cliquer(page, "20\u00a0h");
  await page.waitForFunction(() => document.querySelectorAll('.reglages [aria-labelledby="titre-notifs"] [aria-pressed="true"]').length === 2);
  assert.deepEqual(abonnes(), ["18-20"]);
  await cliquer(page, "Se déconnecter");
  await page.waitForSelector("dialog[open]");
  await page.click("dialog .bouton.rouge");
  await attendre(page, "Essayer la démo");
  assert.deepEqual(abonnes(), [], "la déconnexion doit aussi oublier le téléphone chez nous");
  await page.close();
  await essai.close();
}

// --- Capture partagée depuis Android : le code proposé suffit, rien à taper
{
  etape = "partage";
  const pronote = new FauxPronote(new Date(), false);
  const page = await ouvrir({ erreursPermises: true });
  await page.goto(SITE, { waitUntil: "networkidle0" });
  // Le service worker prend la main tout de suite : c'est ce qui permet aussi de se mettre à jour seul.
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.goto(`${SITE}/connexion`, { waitUntil: "networkidle0" });
  pronote.pin = "2738";
  await page.evaluate(() => new Promise((resolve, reject) => {
    const ouverture = indexedDB.open("sechepas");
    ouverture.onerror = reject;
    ouverture.onsuccess = () => {
      const transaction = ouverture.result.transaction("donnees", "readwrite");
      transaction.objectStore("donnees").put({ etablissement: { nom: "Test", codePostal: "", url: "https://demo.index-education.net/pronote" }, code: "2738" }, "connexion");
      transaction.oncomplete = () => { ouverture.result.close(); resolve(); };
    };
  }));
  const image = (await QRCode.toBuffer(pronote.qr(), { width: 700, margin: 3 })).toString("base64");
  await page.evaluate(async base64 => {
    const donnees = new FormData();
    donnees.append("image", new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], "capture.png", { type: "image/png" }));
    await fetch("/partage", { method: "POST", body: donnees });
  }, image);
  await page.setRequestInterception(true);
  page.on("request", requete => {
    if (!requete.url().endsWith("/api/relais")) return void requete.continue();
    const { url, methode, corps } = JSON.parse(requete.postData());
    void requete.respond({ status: 200, contentType: "application/json", body: JSON.stringify(pronote.repondre({ url: new URL(url), methode, corps })) });
  });
  await page.goto(`${SITE}/connexion?partage`, { waitUntil: "load" });
  await attendre(page, "Salut Alex");
  assert.deepEqual(await page.evaluate(async () => (await caches.keys()).includes("partage")), false, "la capture doit être effacée");
  await page.close();
}

await navigateur.close();
await serveur?.close();
if (soucis.length > 0) {
  console.error([...new Set(soucis)].join("\n"));
  process.exit(1);
}
console.log("Tous les écrans sont bons.");
process.exit(0);
