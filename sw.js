/* Service worker BFT MATRIX — funzionamento offline e installazione PWA.
 * Cambia CACHE_VERSION quando aggiorni l'app per forzare il refresh della cache. */
const CACHE_VERSION = 'bft-calc-v80';
// Cache media separata: il video pesante sopravvive agli update dell'app. Si cambia SOLO
// quando cambiano i filmati (v2: lezioni rifatte "chiare"; v3: con la voce; v4: voce maschile), cosi' i telefoni buttano i vecchi.
const MEDIA_CACHE = 'bft-media-v4';
// Quanto si aspetta la rete per l'HTML prima di servire la cache (ms).
const ATTESA_RETE = 1500;

// App shell: percorsi relativi alla posizione del service worker.
const APP_SHELL = [
  './',
  './index.html',
  './cloud-config.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './img/occhio.webp',
  './img/cop-rapido.jpg',
  './img/cop-calcolatrice.jpg',
  './img/cop-tabelle.jpg',
  './img/cop-archivio.jpg',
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
const _inCorso = Object.create(null);
function scaricaIntero(c, u) {
  if (_inCorso[u]) return;
  _inCorso[u] = 1;
  fetch(u).then((r) => (r && r.status === 200 ? c.put(u, r) : null))
    .catch(() => {})
    .then(() => { delete _inCorso[u]; });
}
function ritagliaIntervallo(res, range) {
  const tipo = res.headers.get('Content-Type') || 'video/mp4';
  return res.arrayBuffer().then((buf) => {
    const tot = buf.byteLength;
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let a = m && m[1] ? parseInt(m[1], 10) : 0;
    let b = m && m[2] ? parseInt(m[2], 10) : tot - 1;
    if (!isFinite(a) || a < 0 || a >= tot) a = 0;
    if (!isFinite(b) || b >= tot) b = tot - 1;
    if (b < a) b = tot - 1;
    const pezzo = buf.slice(a, b + 1);
    return new Response(pezzo, {
      status: 206, statusText: 'Partial Content',
      headers: { 'Content-Type': tipo, 'Content-Length': String(pezzo.byteLength),
                 'Content-Range': 'bytes ' + a + '-' + b + '/' + tot }
    });
  });
}

// Le copertine delle lezioni (20 jpg, ~320 KB in tutto): si scaricano subito,
// cosi' la griglia della Formazione e' completa anche senza linea. I filmati no.
const LEZIONI = ['truciolo','kc','sbalzo','rugosita','tondi','centro','caldo','costo','cresta','g96',
  'taylor','sbatt','morsa','strum','snello','foro','raggio','deff','altezza','maschio'];
const MEDIA_SUBITO = LEZIONI.map((id) => './media/lezioni/' + id + '-cop.jpg');

function precacheMedia() {
  return caches.open(MEDIA_CACHE).then((c) => Promise.all(MEDIA_SUBITO.map((u) =>
    c.match(u).then((hit) => (hit ? null : c.add(u).catch(() => {})))
  )));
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
      // il vecchio video della prima pagina: 6,9 MB che non servono piu' a nessuno
      .then(() => caches.open(MEDIA_CACHE)).then((c) => c.delete('./media/hero.mp4'))
      .then(() => self.clients.claim())
  );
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

  // Media (video): cache separata, cache-first, nessuna rivalidazione (file pesanti e immutabili).
  //
  // ATTENZIONE AGLI INTERVALLI. Un <video> non scarica il file in un colpo: chiede
  // pezzi con l'intestazione Range e si sente rispondere 206. La versione di prima
  // metteva in cache solo le risposte 200, quindi i filmati delle lezioni non
  // sarebbero MAI rimasti offline - che e' tutto il motivo per cui stanno dentro
  // l'app. Adesso: se il filmato intero e' gia' in cache, l'intervallo lo si
  // ritaglia da li'; se non c'e', si passa alla rete e intanto si scarica tutto
  // una volta sola, in sottofondo.
  if (url.origin === self.location.origin && url.pathname.indexOf('/media/') !== -1) {
    const range = req.headers.get('range');
    event.respondWith(
      caches.open(MEDIA_CACHE).then((c) =>
        c.match(req.url).then((hit) => {
          if (hit) return range ? ritagliaIntervallo(hit, range) : hit;
          if (range) { scaricaIntero(c, req.url); return fetch(req); }
          return fetch(req).then((res) => {
            if (res && res.status === 200) c.put(req.url, res.clone()).catch(() => {});
            return res;
          });
        })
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
