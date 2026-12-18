/* ============================================================
   Configurazione archivio cloud BFT — Firebase Realtime Database
   ------------------------------------------------------------
   Compila databaseURL con l'URL del TUO Realtime Database, poi
   committa questo file: tutti i dispositivi che aprono l'app
   useranno automaticamente lo stesso archivio condiviso.

   Dove trovo il valore? (gratis)
   1. https://console.firebase.google.com → progetto
   2. Build → Realtime Database → "Crea database"
      → modalità "test" → scegli una regione
   3. In alto vedrai l'URL del database, del tipo:
        https://<progetto>-default-rtdb.firebaseio.com
      (oppure ...-default-rtdb.europe-west1.firebasedatabase.app)
   4. Incollalo qui sotto e fai commit.

   Nota: con regole in modalità "test" chiunque abbia questo URL
   può leggere/scrivere. Per un uso interno va bene; se l'app è
   pubblica valuta in seguito un accesso con login.
   ============================================================ */
window.BFT_CLOUD = {
  provider: 'rtdb',
  databaseURL: 'https://bft-archivio-test-default-rtdb.europe-west1.firebasedatabase.app',
  collection: 'bft_tests',

  /* ---- Accesso, per la Diretta --------------------------------------
     Serve perche' nella Diretta scrive UNA persona sola e tutti gli altri
     leggono: senza un accesso vero non esiste modo di distinguere te da un
     cliente, perche' il cliente apre la stessa app e ne legge il sorgente.

     apiKey NON e' un segreto: e' l'identificatore pubblico del progetto, e
     sta nel sorgente di qualunque app Firebase. Lo trovi in
       Firebase > Impostazioni progetto > Generale > App web > apiKey
     (se non c'e' un'app web, creane una: non serve installare niente).

     Poi, una volta sola:
       Firebase > Authentication > Sign-in method > abilita Email/password
       Firebase > Authentication > Users > Aggiungi utente (la TUA email)
       copia lo UID che compare e mettilo nelle regole
       (vedi design/REGOLE-FIREBASE.json)

     Lasciando apiKey vuota la Diretta resta in sola lettura per tutti,
     nessuno puo' aprire prove, e l'app lo dice invece di fingere. */
  apiKey: ''
};
