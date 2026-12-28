// Guarda só a "casca" do app para abrir rápido; os dados vêm sempre da internet.
const V = 'sl-painel-25'
const CASCA = ['./', 'index.html', 'app.js', 'estilo.css', 'manifest.webmanifest', 'icones/logo.png', 'icones/i192.png', 'icones/lencode.png', 'fonts/fredoka-latin-500-normal.woff2', 'fonts/fredoka-latin-700-normal.woff2', 'fonts/nunito-latin-600-normal.woff2', 'fonts/nunito-latin-800-normal.woff2', 'fonts/pacifico-latin-400-normal.woff2', 'img/donos.webp', 'img/bola1.webp', 'img/bola2.webp', 'img/bola3.webp', 'fonts/inter-latin-500-normal.woff2', 'fonts/inter-latin-700-normal.woff2', 'fonts/inter-latin-800-normal.woff2']
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(CASCA))); self.skipWaiting() })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k))))); self.clients.claim() })
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); return r }).catch(() => caches.match(e.request)))
})
// Avisos enviados pelo servidor (funcionam com o app fechado)
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { titulo: 'Saint Luiger', texto: e.data ? e.data.text() : '' } }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Saint Luiger', { body: d.texto || '', icon: 'icones/notif.png', badge: 'icones/badge.png', tag: d.tag || undefined, data: { abrir: d.abrir || '' } }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  // Aviso de esgotado abre direto na tela de Esgotados.
  const abrir = e.notification.data?.abrir || ''
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    if (cs.length) { if (abrir) cs[0].postMessage({ abrir }); return cs[0].focus() }
    return self.clients.openWindow(abrir ? './#' + abrir : './')
  }))
})
