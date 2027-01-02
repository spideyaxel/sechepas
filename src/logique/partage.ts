/** La capture d'écran partagée depuis le téléphone, déposée par le service worker (`src/sw.ts`). Ne se lit qu'une fois. */
export async function prendrePartage(): Promise<Blob | null> {
  if (!("caches" in globalThis)) return null;
  const image = await (await caches.match("/partage/image", { cacheName: "partage" }))?.blob();
  await caches.delete("partage");
  return image ?? null;
}
