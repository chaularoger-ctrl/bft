/* Service worker BFT MATRIX — funzionamento offline e installazione PWA.
 * Cambia CACHE_VERSION quando aggiorni l'app per forzare il refresh della cache. */
const CACHE_VERSION = 'bft-calc-v66';
// Cache media separata e NON versionata: il video pesante sopravvive agli update dell'app.
const MEDIA_CACHE = 'bft-media-v1';
// Quanto si aspetta la rete per l'HTML prima di servire la cache (ms).
const ATTESA_RETE = 1500;

// App shell: percorsi relativi alla posizione del service worker.
const APP_SHELL = [
  './',
  './index.html',
  './cloud-config.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/logo-feline.jpg',
  './icons/logo-bft.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/favicon-16.png'
];

// Origini dei font Google: vanno messe in cache a runtime per l'uso offline.
const RUNTIME_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  // Solo lo shell (leggero): l'install completa in fretta → readiness offline e banner update rapidi.
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL).then(
    // I dati del catalogo (366 KB) si mettono in cache a parte: se la rete li
    // perde, l'app si installa lo stesso e ripiega sui range del gruppo ISO.
    () => cache.add('./matrix-utensili.json').catch(() => null)
  )));
});

// La pagina chiede l'attivazione immediata quando l'utente tocca "Aggiorna".
function precacheMedia() {
  return caches.open(MEDIA_CACHE).then((c) =>
    c.match('./media/hero.mp4').then((hit) => (hit ? null : c.add('./media/hero.mp4').catch(() => {})))
  );
}

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') self.skipWaiting();
  // La pagina lo invia a caricamento finito e connessione non a consumo ridotto.
  if (event.data.type === 'PRECACHE_MEDIA') event.waitUntil(precacheMedia());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_VERSION && k !== MEDIA_CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
  // Il video NON si precarica qui: competerebbe con lo streaming del <video> della
  // Home, raddoppiando il traffico al primo avvio. Lo chiede la pagina a riposo.
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Navigazione: stale-while-revalidate — avvio istantaneo dalla cache, aggiornamento in background.
  // Il banner "nuova versione" (bump CACHE_VERSION) avvisa quando serve ricaricare.
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        const net = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        });
        // Senza copia in cache (prima apertura) si puo' solo aspettare la rete.
        if (!cached) return net.catch(() => caches.match('./').then((r) => r || Response.error()));
        // Rete per prima, ma senza far aspettare: se entro ATTESA_RETE non risponde
        // si serve la cache. Cosi' chi e' online vede SEMPRE la versione appena
        // pubblicata, e chi e' offline o su rete lenta parte comunque subito.
        // (Con stale-while-revalidate un aggiornamento restava invisibile per un giro.)
        return new Promise((resolve) => {
          let servito = false;
          const dai = (r) => { if (!servito && r) { servito = true; resolve(r); } };
          const timer = setTimeout(() => dai(cached), ATTESA_RETE);
          // Una risposta non valida (500, 404) non deve sostituire un'app che
          // in cache funziona: in quel caso si ripiega comunque sulla copia.
          net.then((r) => { clearTimeout(timer); dai(r && r.ok ? r : cached); })
             .catch(() => { clearTimeout(timer); dai(cached); });
        });
      })
    );
    return;
  }

  // Media (video hero): cache separata, cache-first, nessuna rivalidazione (file pesante e immutabile).
  if (url.origin === self.location.origin && url.pathname.indexOf('/media/') !== -1) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then((c) =>
        c.match(req).then((hit) => hit ||
          fetch(req).then((res) => { if (res && res.status === 200) c.put(req, res.clone()).catch(() => {}); return res; })
        )
      )
    );
    return;
  }

  const isFont = RUNTIME_HOSTS.indexOf(url.hostname) !== -1;
  const sameOrigin = url.origin === self.location.origin;

  // Shell e font: cache-first, si scarica solo se manca (lo shell è versionato da CACHE_VERSION,
  // quindi non serve rivalidarlo a ogni caricamento).
  event.respondWith(
    caches.match(req).then((cached) => cached ||
      fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque') && (sameOrigin || isFont)) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => Response.error())
    )
  );
});
