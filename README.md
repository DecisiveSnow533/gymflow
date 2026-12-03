# GymFlow

*Versione 1.1.0*

Il diario di allenamento che stavi cercando: gratis, senza account, senza pubblicità. Crei le tue schede, segni serie, ripetizioni e pesi, ti fai aiutare dal timer di recupero e vedi i progressi nel tempo. **Tutti i dati restano sul tuo telefono.**

**Provala subito:** https://decisivesnow533.github.io/gymflow/

## Funzioni

- **Guida iniziale** di 30 secondi: scegli quanti giorni ti alleni e ottieni già un programma pronto (Full Body, Upper/Lower o Push/Pull/Legs).
- **Piano settimanale** con giorni, orari e promemoria, e allenamenti di una **data precisa** ("solo questo venerdì" oppure "ogni venerdì"), anche per le prossime settimane; schede modificabili con oltre 130 esercizi e la possibilità di crearne di tuoi.
- **Allenamento** pensato per una mano sola: serie con peso e ripetizioni, valori dell'ultima volta già proposti, **timer di recupero** automatico, calcolatore dei dischi, serie di riscaldamento, note.
- **Icona per ogni attrezzo**: bilanciere, manubri, macchina, cavi, corpo libero, kettlebell, elastico, cardio.
- **Sagoma del corpo** (fronte e retro) a fine allenamento: i muscoli che hanno lavorato di più, di meno o per niente, in tutto l'allenamento o per un singolo esercizio.
- **Record personali** dal primo allenamento e **riepilogo dettagliato** con la variazione in percentuale su ogni esercizio rispetto all'ultima volta.
- **Progressi**: grafici del carico, dell'andamento per esercizio, dei muscoli allenati, della frequenza e del peso corporeo.
- **Costanza**: le settimane di fila, con un colore che si scalda man mano che sali.
- Tema chiaro/scuro, colori personalizzabili, effetto vetro, kg/lb, backup e ripristino dei dati.
- Funziona **offline**.

## Installarla su iPhone / iPad

GymFlow è una web app (PWA): non serve l'App Store.

1. Apri **https://decisivesnow533.github.io/gymflow/** con **Safari**.
2. Tocca il pulsante **Condividi** (il quadrato con la freccia).
3. Scegli **Aggiungi alla schermata Home**.

Da quel momento si apre a tutto schermo come una vera app, anche senza connessione.

> **Da sapere su iPhone**
> - I dati sono salvati nel telefono. Usa l'app dalla schermata Home (non da una scheda di Safari) e fai ogni tanto un **backup** da *Profilo → Dati e backup*: è l'unico modo per non perdere nulla se cambi telefono.
> - Su iOS non ci sono i widget della schermata Home e le sveglie non suonano ad app chiusa. Per i promemoria puoi esportare il piano nel calendario (file `.ics`), che li gestisce con avvisi veri.

## Installarla su Android

Sul telefono si può usare allo stesso modo dal browser (*Aggiungi a schermata Home*). Il progetto contiene anche l'app Android vera (Capacitor), con **sveglie native**, notifiche a fine recupero e **3 widget** per la Home (Prossimo allenamento, Costanza, Settimana).

Per compilarla servono Node.js 20+, JDK 17 e l'Android SDK:

```bash
npm install
npm run sync                 # copia l'app web in www/ e aggiorna il progetto Android
cd android
./gradlew assembleDebug      # APK in android/app/build/outputs/apk/debug/
```

## Struttura

| Cartella | Contenuto |
|---|---|
| `index.html`, `css/`, `js/` | l'app web (HTML, CSS e JavaScript puri, senza build né librerie) |
| `js/store.js` | dati e salvataggio locale (tutti i pesi in kg) |
| `js/views/` | le schermate: Oggi, Piano, Allenamento, Progressi, Profilo, Guida |
| `manifest.json`, `sw.js`, `icons/` | installazione come app e uso offline |
| `android/` | progetto Android (Capacitor) con widget e ponte nativo |

## Privacy

Nessun server, nessun tracciamento, nessun account: l'app non invia dati a nessuno.
