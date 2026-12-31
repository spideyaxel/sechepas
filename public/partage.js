/* Ajouté au service worker. Sur Android, « Partager » une capture d'écran vers
   Sèchepas arrive ici. Elle reste sur l'appareil : la page la lit, puis l'efface. */
self.addEventListener("fetch", evenement => {
  if (evenement.request.method !== "POST" || new URL(evenement.request.url).pathname !== "/partage") return;
  evenement.respondWith((async () => {
    const image = (await evenement.request.formData()).get("image");
    if (image instanceof File) await (await caches.open("partage")).put("/partage/image", new Response(image));
    return Response.redirect("/connexion?partage", 303);
  })());
});
