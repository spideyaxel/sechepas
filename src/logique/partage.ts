/** La capture d'écran partagée depuis le téléphone, déposée par `public/partage.js`. Ne se lit qu'une fois. */
export async function prendrePartage(): Promise<Blob | null> {
  if (!("caches" in globalThis)) return null;
  const image = await (await caches.match("/partage/image", { cacheName: "partage" }))?.blob();
  await caches.delete("partage");
  return image ?? null;
}
