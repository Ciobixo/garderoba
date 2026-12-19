// Keeps the whole app on the phone, so it opens without internet.
// tools/stamp.py fills in the two lines below. A new list makes the phone fetch the new version.
const VERSION = 'ce8c331a';
const FILES = ["./?v=0ce2a17a", "css/app.css?v=df4a12da", "css/catalog.css?v=cbe9f0c7", "css/fonts.css?v=023c6f80", "css/items.css?v=55e8d4b3", "css/outfit.css?v=4accee46", "css/settings.css?v=6df739ce", "css/wardrobe.css?v=4c950f6e", "drape/jacket.drape?v=b08e22ab", "drape/jeans.drape?v=e0fdb699", "drape/sweater.drape?v=7b9ff9c4", "drape/tshirt.drape?v=5dc68aa1", "fonts/cormorant-garamond-latin-ext.woff2?v=4760bc6f", "fonts/cormorant-garamond-latin.woff2?v=98d352d9", "fonts/dm-sans-latin-ext.woff2?v=219b02c7", "fonts/dm-sans-latin.woff2?v=468d56b6", "images/mannequin-arms.webp?v=9c8072d4", "images/mannequin.webp?v=b8a063a2", "images/wardrobe-menu.svg?v=f3d2417e", "js/add.js?v=5963e0a9", "js/app.js?v=148cb9d6", "js/backup-screen.js?v=aa25cc3f", "js/backup.js?v=90f451ef", "js/canvas.js?v=d5a1b677", "js/catalog.js?v=459d8486", "js/categories.js?v=3bd9b90c", "js/collage.js?v=76e23b3c", "js/db.js?v=4c96a841", "js/detail.js?v=fb989939", "js/drape.js?v=7ada1331", "js/dress.js?v=9148bc36", "js/feedback.js?v=afc2cfe1", "js/fit.js?v=f83732b7", "js/freshen.js?v=b23007b1", "js/gallery.js?v=05513dff", "js/gestures.js?v=00e315b6", "js/image.js?v=5bdb84c2", "js/iron.js?v=54a619bf", "js/items.js?v=9a1e4594", "js/landmarks.js?v=c7afacea", "js/masks.js?v=a0a15745", "js/notes.js?v=58755a83", "js/offline.js?v=fcb9f7fd", "js/outfit.js?v=8e078359", "js/outfits.js?v=3dabf4d7", "js/outline.js?v=5992bd96", "js/pictures.js?v=01372ad4", "js/pixels.js?v=63646822", "js/placement.js?v=148f3d6a", "js/render.js?v=4aa78dc3", "js/route.js?v=93429aad", "js/settings.js?v=51404270", "js/shape.js?v=11a00f38", "js/shaped.js?v=a305f172", "js/share.js?v=e499829b", "js/shoes.js?v=a18243a0", "js/spline.js?v=2adb603f", "js/statistics-screen.js?v=a0fe2e7e", "js/statistics.js?v=d587d46f", "js/straighten.js?v=1c013bf6", "js/ui.js?v=abbf1e26", "js/uppers.js?v=fbeec410", "js/wardrobe.js?v=c4e2b3c4", "js/warp.js?v=b153cb6b", "js/zip.js?v=ee55828d", "manifest.webmanifest?v=c7b1639c"];

const PREFIX = 'garderoba-';
const CACHE = PREFIX + VERSION;

async function install() {
  const cache = await caches.open(CACHE);
  // All or nothing: a half-downloaded version is never used.
  await cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })));
  await self.skipWaiting();
}

async function activate() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
  await self.clients.claim();
}

async function answer(request) {
  const cache = await caches.open(CACHE);
  const url = request.mode === 'navigate' ? './' : request.url;
  return (await cache.match(url, { ignoreSearch: true })) ?? fetch(request);
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (event) => {
  const { method, url } = event.request;
  if (method === 'GET' && url.startsWith(self.registration.scope)) event.respondWith(answer(event.request));
});
