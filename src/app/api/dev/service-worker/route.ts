/** Replace a previously installed production PWA worker during local development. */
export function GET() {
  if (process.env.NODE_ENV !== 'development') return new Response(null, { status: 404 });
  return new Response(`
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const pwaCaches = new Set([
      'start-url', 'others', 'apis', 'next-data', 'static-js-assets',
      'static-style-assets', 'static-data-assets', 'next-image',
      'static-image-assets', 'static-font-assets', 'static-audio-assets',
      'static-video-assets', 'cross-origin', 'google-fonts-webfonts',
      'google-fonts-stylesheets'
    ]);
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('workbox-') || pwaCaches.has(name)).map((name) => caches.delete(name)));
    await self.registration.unregister();
    const pages = await self.clients.matchAll({ type: 'window' });
    await Promise.all(pages.map((page) => page.navigate(page.url)));
  })());
});
`, { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store, max-age=0', 'Service-Worker-Allowed': '/' } });
}
