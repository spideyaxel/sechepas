import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

/**
 * Tout ce qui n'est pas une vraie adresse publique : boucle locale, réseaux
 * privés, lien local (dont les métadonnées des hébergeurs), CGNAT, multicast,
 * documentation, adresses réservées.
 */
const interdites = new BlockList();
for (const [reseau, taille] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) {
  interdites.addSubnet(reseau, taille, "ipv4");
}
for (const [reseau, taille] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const) {
  interdites.addSubnet(reseau, taille, "ipv6");
}

// En IPv6, seul 2000::/3 est routé sur Internet : le reste est refusé d'office.
const ipv6Publiques = new BlockList();
ipv6Publiques.addSubnet("2000::", 3, "ipv6");

export function estAdressePublique(adresse: string): boolean {
  const version = isIP(adresse);
  if (version === 4) return !interdites.check(adresse, "ipv4");
  if (version === 6) return ipv6Publiques.check(adresse, "ipv6") && !interdites.check(adresse, "ipv6");
  return false;
}

export type Adresse = { address: string; family: number };

/**
 * Résout le nom et refuse si UNE seule des adresses est privée. L'adresse
 * renvoyée est celle qu'on contacte vraiment : un DNS qui change de réponse
 * entre la vérification et la connexion ne sert donc à rien.
 */
export async function resoudreAdressePublique(hote: string): Promise<Adresse | null> {
  const adresses = await lookup(hote, { all: true });
  if (adresses.length === 0 || !adresses.every(a => estAdressePublique(a.address))) return null;
  return adresses.find(a => a.family === 4) ?? adresses[0];
}
