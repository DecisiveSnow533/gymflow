package it.gymflow.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.ColorUtils;
import androidx.core.graphics.drawable.DrawableCompat;
import com.getcapacitor.JSObject;
import java.util.Calendar;
import java.util.Locale;

/**
 * Recupero tra le serie, lato Android (contratto con js: vedi GymNativePlugin restStart/restStop/restGet).
 *
 * - Notifica fissa "live" (5.3): conto alla rovescia (un Chronometer che il sistema aggiorna da solo: niente servizio),
 *   anello / barra di avanzamento nell'accento dell'app (ridisegnati ogni 1-3 s finche' il processo e' vivo) e i
 *   pulsanti a pillola "−15 s", "+15 s", "Salta" dentro la vista (gestiti da RestReceiver).
 * - Allarme alla fine (AlarmManager, esatto se consentito): vibra anche a schermo spento e passa al "recupero extra" (5.3.2):
 *   la notifica resta e conta in avanti dalla fine ("Recupero finito · +00:12", Chronometer non a rovescia) con
 *   "Torna all'allenamento" e "Chiudi". Ad app non in primo piano e' l'avviso con suono; in primo piano e' silenziosa.
 *   Finisce quando l'app ferma o sostituisce il recupero (serie fatta, Salta, fine allenamento) o dopo OVER_MAX.
 * - Lo stato e' salvato (SharedPreferences): l'app web lo rilegge con restGet() quando torna in primo piano.
 */
public final class RestTimer {
  private RestTimer() {}

  private static final String TAG = "GymRest";
  private static final String PREFS = "gymflow_rest";

  static final String CH_LIVE = "gymflow-rest-live";
  static final String CH_DONE = "gymflow-rest-done";
  static final String CH_DONE_SILENT = "gymflow-rest-done-silent";
  static final int ID_LIVE = 7301, ID_DONE = 7302;

  static final String ACTION_ADD = "it.gymflow.app.REST_ADD";
  static final String ACTION_SUB = "it.gymflow.app.REST_SUB";
  static final String ACTION_SKIP = "it.gymflow.app.REST_SKIP";
  static final String ACTION_END = "it.gymflow.app.REST_END";

  private static final int RC_END = 7310, RC_OPEN_LIVE = 7320, RC_SUB = 7321, RC_ADD = 7322, RC_SKIP = 7323, RC_OPEN_DONE = 7330;
  private static final long STEP_MS = 15000L;
  /** Recupero extra oltre questo tempo: dimenticato, si chiude da solo (come in js/rest-timer.js). */
  static final long OVER_MAX = 15 * 60000L;
  /** Vibrazione di fine recupero: [pausa, vibra, pausa, vibra, ...] ms */
  static final long[] END_PATTERN = {0, 400, 150, 400, 150, 600};
  static final int DEFAULT_COLOR = 0xFF0A84FF;

  /** Rimedio se l'allarme esatto non e' consentito (o arriva in ritardo): un timer nel processo, finche' e' vivo. */
  private static final Handler MAIN = new Handler(Looper.getMainLooper());
  private static Runnable pendingEnd;
  /** Aggiornamento periodico di anello e barra della notifica (il conto alla rovescia invece va da solo). */
  private static Runnable pendingTick;

  static final class State {
    boolean active;
    boolean over;      // fine gia' passata: recupero extra (avviso gia' dato)
    long end;          // epoch ms
    int total;         // s
    String label = "", next = "";
    int set, sets;     // prossima serie "set di sets" (0 = non nota)
    boolean vibrate = true, sound = true;
    int color = DEFAULT_COLOR;
  }

  // ------------------------------------------------------------------ API (plugin e receiver)

  /** Avvia o sostituisce il recupero: stato, notifica fissa, allarme di fine. */
  static synchronized void start(Context c, long end, int total, String label, String next, int set, int sets,
      boolean vibrate, boolean sound, int color) {
    Context ctx = c.getApplicationContext();
    State s = new State();
    s.active = true;
    s.over = false;
    s.end = end;
    s.total = Math.max(total, 1);
    s.label = label == null ? "" : label.trim();
    s.next = next == null ? "" : next.trim();
    s.set = set > 0 && sets > 0 && set <= sets ? set : 0;
    s.sets = s.set > 0 ? sets : 0;
    s.vibrate = vibrate;
    s.sound = sound;
    s.color = color;
    save(ctx, s);
    cancelNotification(ctx, ID_DONE);
    if (end <= System.currentTimeMillis()) {
      endReached(ctx, s, true);
      return;
    }
    schedule(ctx, s);
    postLive(ctx, s);
  }

  /** Ferma il recupero senza avvisi (Salta nell'app, allenamento annullato). */
  static synchronized void stop(Context c) {
    Context ctx = c.getApplicationContext();
    clear(ctx);
    cancelEnd(ctx);
    cancelNotification(ctx, ID_LIVE);
    cancelNotification(ctx, ID_DONE);
  }

  /**
   * Stato salvato. Se il recupero e' gia' finito (allarme in ritardo o perso) passa qui al recupero extra;
   * oltre OVER_MAX lo chiude in silenzio.
   */
  static synchronized State get(Context c) {
    Context ctx = c.getApplicationContext();
    State s = load(ctx);
    if (s.active) {
      long late = System.currentTimeMillis() - s.end;
      if (late >= OVER_MAX) {
        stop(ctx);
        s.active = false;
      } else if (late >= 0 && !s.over) {
        // appena finito: avvisa come farebbe l'allarme; finito da piu' di un minuto: recupero extra senza avviso
        endReached(ctx, s, late < 60000L);
      }
    }
    return s;
  }

  /** Pulsante della notifica: −15 s, +15 s, Salta. Applica, riprogramma, avvisa l'app web (restAction). */
  static synchronized void onAction(Context c, String action) {
    Context ctx = c.getApplicationContext();
    State s = load(ctx);
    if (!s.active) {
      cancelTick();
      cancelNotification(ctx, ID_LIVE);
      cancelNotification(ctx, ID_DONE);
      return;
    }
    long now = System.currentTimeMillis();
    if (ACTION_SKIP.equals(action)) {
      // Salta (conto alla rovescia) o Chiudi (recupero extra)
      clear(ctx);
      cancelEnd(ctx);
      cancelNotification(ctx, ID_LIVE);
      cancelNotification(ctx, ID_DONE);
      GymNativePlugin.emit("restAction", actionJson("skip", s));
      return;
    }
    String name;
    if (ACTION_ADD.equals(action)) {
      if (s.over) {
        // recupero extra: +15 s = nuovo conto alla rovescia di 15 s da adesso (con il suo avviso a 0)
        s.over = false;
        s.end = now + STEP_MS;
        s.total = (int) (STEP_MS / 1000L);
        cancelNotification(ctx, ID_DONE);
      } else {
        s.end = Math.max(s.end, now) + STEP_MS;
      }
      name = "add";
    } else if (ACTION_SUB.equals(action)) {
      if (s.over) return;            // nel recupero extra −15 s non c'e'
      s.end = s.end - STEP_MS;
      name = "sub";
    } else {
      return;
    }
    if (s.end <= now) {
      // tolti piu' secondi di quelli che restavano: il recupero finisce adesso, come allo scadere
      s.end = now;
      GymNativePlugin.emit("restAction", actionJson(name, s));
      endReached(ctx, s, true);
      return;
    }
    int remaining = (int) Math.ceil((s.end - now) / 1000.0);
    s.total = Math.max(s.total, remaining);
    save(ctx, s);
    schedule(ctx, s);
    postLive(ctx, s);
    GymNativePlugin.emit("restAction", actionJson(name, s));
  }

  /** Allarme di fine (o il timer di riserva nel processo). */
  static synchronized void onEnd(Context c) {
    Context ctx = c.getApplicationContext();
    State s = load(ctx);
    if (!s.active || s.over) return;
    if (s.end - System.currentTimeMillis() > 1000L) {
      // arrivato prima del tempo (es. +15 s appena premuto): riprogramma
      schedule(ctx, s);
      return;
    }
    endReached(ctx, s, true);
  }

  /**
   * L'app torna in primo piano: l'avviso con suono non serve piu'. Se si e' nel recupero extra resta la notifica
   * silenziosa che conta in avanti (serve se si esce di nuovo dall'app).
   */
  static synchronized void onAppForeground(Context c) {
    Context ctx = c.getApplicationContext();
    cancelNotification(ctx, ID_DONE);
    State s = load(ctx);
    if (s.active && s.over && System.currentTimeMillis() - s.end < OVER_MAX) postOver(ctx, s, false);
  }

  /** Vibra con uno schema [pausa, vibra, pausa, ...] ms (ampiezza predefinita). null o tutto zero = ferma. */
  static void vibrate(Context c, long[] pattern, boolean alarm) {
    Context ctx = c.getApplicationContext();
    try {
      Vibrator v;
      if (Build.VERSION.SDK_INT >= 31) {
        VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
        v = vm != null ? vm.getDefaultVibrator() : null;
      } else {
        v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
      }
      if (v == null || !v.hasVibrator()) return;
      boolean any = false;
      if (pattern != null) for (int i = 1; i < pattern.length; i += 2) if (pattern[i] > 0) { any = true; break; }
      if (!any) {
        v.cancel();
        return;
      }
      // USAGE_ALARM: le app in secondo piano possono vibrare solo con usi come sveglia/notifica (Android 12+),
      // e cosi' vibra anche con la suoneria in silenzioso
      AudioAttributes aa = new AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ALARM)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build();
      if (Build.VERSION.SDK_INT >= 26) {
        VibrationEffect e = VibrationEffect.createWaveform(pattern, -1);
        if (!alarm) v.vibrate(e);
        else if (Build.VERSION.SDK_INT >= 33) v.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
        else v.vibrate(e, aa);
      } else {
        if (alarm) v.vibrate(pattern, -1, aa);
        else v.vibrate(pattern, -1);
      }
    } catch (Throwable t) {
      Log.w(TAG, "vibrate: " + t);
    }
  }

  // ------------------------------------------------------------------ fine del recupero

  /**
   * Fine del conto alla rovescia: il recupero resta attivo come "recupero extra". alert = vibra (una volta sola) e,
   * ad app non in primo piano, avviso con suono; altrimenti la notifica che conta in avanti e' silenziosa.
   */
  private static void endReached(Context ctx, State s, boolean alert) {
    s.active = true;
    s.over = true;
    save(ctx, s);
    cancelEnd(ctx);
    if (alert && s.vibrate) vibrate(ctx, END_PATTERN, true);
    postOver(ctx, s, alert && !MainActivity.inForeground);
    GymNativePlugin.emit("restDone", new JSObject());
  }

  private static JSObject actionJson(String action, State s) {
    JSObject o = new JSObject();
    o.put("action", action);
    o.put("end", s.end);
    o.put("total", s.total);
    return o;
  }

  // ------------------------------------------------------------------ allarme

  private static void schedule(Context ctx, State s) {
    AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
    PendingIntent pi = endIntent(ctx);
    if (am != null) {
      am.cancel(pi);
      boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
      boolean done = false;
      if (exact) {
        try {
          if (Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, s.end, pi);
          else am.setExact(AlarmManager.RTC_WAKEUP, s.end, pi);
          done = true;
        } catch (SecurityException e) {
          Log.w(TAG, "allarme esatto non consentito: " + e);
        }
      }
      if (!done) {
        if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, s.end, pi);
        else am.set(AlarmManager.RTC_WAKEUP, s.end, pi);
      }
    }
    // riserva nel processo: puntuale finche' l'app e' viva (utile se l'allarme esatto non e' permesso)
    final Context app = ctx;
    if (pendingEnd != null) MAIN.removeCallbacks(pendingEnd);
    pendingEnd = () -> onEnd(app);
    MAIN.postDelayed(pendingEnd, Math.max(0L, s.end - System.currentTimeMillis()));
  }

  private static void cancelEnd(Context ctx) {
    AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
    if (am != null) am.cancel(endIntent(ctx));
    if (pendingEnd != null) {
      MAIN.removeCallbacks(pendingEnd);
      pendingEnd = null;
    }
    cancelTick();
  }

  // ------------------------------------------------------------------ aggiornamento di anello e barra

  /** Prossimo ridisegno: circa ogni 1% del recupero, tra 1 e 3 s (il limite di Android e' ~5 aggiornamenti al secondo). */
  private static void scheduleTick(Context ctx, State s) {
    cancelTick();
    if (Build.VERSION.SDK_INT < 24) return;
    long left = s.end - System.currentTimeMillis();
    if (left <= 0) return;
    long every = Math.max(1000L, Math.min(3000L, s.total * 10L));
    final Context app = ctx;
    pendingTick = () -> {
      pendingTick = null;
      tick(app);
    };
    MAIN.postDelayed(pendingTick, Math.min(every, left));
  }

  private static void cancelTick() {
    if (pendingTick != null) {
      MAIN.removeCallbacks(pendingTick);
      pendingTick = null;
    }
  }

  private static synchronized void tick(Context ctx) {
    State s = load(ctx);
    if (!s.active || s.over || s.end <= System.currentTimeMillis()) return;
    postLive(ctx, s);
  }

  private static PendingIntent endIntent(Context ctx) {
    return broadcast(ctx, ACTION_END, RC_END);
  }

  private static PendingIntent broadcast(Context ctx, String action, int rc) {
    Intent i = new Intent(ctx, RestReceiver.class).setAction(action);
    return PendingIntent.getBroadcast(ctx, rc, i, piFlags());
  }

  private static PendingIntent openWorkout(Context ctx, int rc) {
    Intent i = new Intent(ctx, MainActivity.class)
        .putExtra(WidgetsHelper.EXTRA_ROUTE, "workout")
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    return PendingIntent.getActivity(ctx, rc, i, piFlags());
  }

  private static int piFlags() {
    return PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
  }

  // ------------------------------------------------------------------ notifiche

  private static void ensureChannels(Context ctx) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm == null) return;
    if (nm.getNotificationChannel(CH_LIVE) == null) {
      NotificationChannel ch = new NotificationChannel(CH_LIVE, "Recupero in corso", NotificationManager.IMPORTANCE_LOW);
      ch.setDescription("Conto alla rovescia del recupero, con i pulsanti −15 s, +15 s e Salta");
      ch.setSound(null, null);
      ch.enableVibration(false);
      ch.enableLights(false);
      ch.setShowBadge(false);
      ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
      nm.createNotificationChannel(ch);
    }
    if (nm.getNotificationChannel(CH_DONE) == null) {
      NotificationChannel ch = new NotificationChannel(CH_DONE, "Fine del recupero", NotificationManager.IMPORTANCE_HIGH);
      ch.setDescription("Avviso quando il recupero finisce e l'app non è aperta");
      ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
          new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION)
              .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
      ch.enableVibration(false);     // la vibrazione la fa l'app (se attiva nelle impostazioni)
      ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
      nm.createNotificationChannel(ch);
    }
    if (nm.getNotificationChannel(CH_DONE_SILENT) == null) {
      NotificationChannel ch = new NotificationChannel(CH_DONE_SILENT, "Fine del recupero (senza suono)", NotificationManager.IMPORTANCE_HIGH);
      ch.setDescription("Avviso silenzioso quando il recupero finisce (suoni disattivati nell'app)");
      ch.setSound(null, null);
      ch.enableVibration(false);
      ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
      nm.createNotificationChannel(ch);
    }
  }

  private static boolean canNotify(Context ctx) {
    if (Build.VERSION.SDK_INT >= 33
        && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
      return false;
    }
    return NotificationManagerCompat.from(ctx).areNotificationsEnabled();
  }

  private static void notify(Context ctx, int id, Notification n) {
    if (!canNotify(ctx)) return;
    try {
      NotificationManagerCompat.from(ctx).notify(id, n);
    } catch (SecurityException e) {
      Log.w(TAG, "notify: " + e);
    }
  }

  private static void cancelNotification(Context ctx, int id) {
    try {
      NotificationManagerCompat.from(ctx).cancel(id);
    } catch (Throwable ignored) {
    }
  }

  private static void postLive(Context ctx, State s) {
    try {
      ensureChannels(ctx);
      notify(ctx, ID_LIVE, buildLive(ctx, s));
      if (canNotify(ctx)) scheduleTick(ctx, s);
      else cancelTick();
    } catch (Throwable t) {
      Log.e(TAG, "notifica recupero: " + t);
    }
  }

  // ---- testi (vedi js/rest-timer.js: label = esercizio in corso; next = "Prossima serie" o "Poi: Esercizio")

  /** Pausa tra due esercizi ("Poi: Squat") invece del recupero tra le serie. */
  private static boolean isPause(State s) {
    return s.label.isEmpty() && !nextExercise(s).isEmpty();
  }

  private static String nextExercise(State s) {
    return s.next.startsWith("Poi:") ? s.next.substring(4).trim() : "";
  }

  /** "Serie 3 di 4", o "" se l'app non l'ha mandato. */
  private static String setText(State s) {
    return s.set > 0 && s.sets > 0 ? "Serie " + s.set + " di " + s.sets : "";
  }

  private static String join(String a, String b) {
    if (a.isEmpty()) return b;
    if (b.isEmpty()) return a;
    return a + " · " + b;
  }

  /** Riga piccola della vista chiusa: "Panca piana · Serie 3 di 4" oppure "Poi: Squat". */
  private static String shortLine(State s) {
    if (isPause(s)) return join("Poi: " + nextExercise(s), setText(s).isEmpty() || s.set <= 1 ? "" : setText(s));
    return join(s.label.isEmpty() ? s.next : s.label, setText(s));
  }

  /** Cosa viene dopo, per la vista aperta: "Prossima: serie 3 di 4", "4 serie", "Prossima serie". */
  private static String nextLine(State s) {
    if (isPause(s)) {
      if (s.sets <= 0) return "Prossimo esercizio";
      return s.set <= 1 ? "Prossimo esercizio · " + s.sets + " serie" : "Prossima: serie " + s.set + " di " + s.sets;
    }
    if (s.sets > 0) return "Prossima: serie " + s.set + " di " + s.sets;
    return s.next.isEmpty() ? "Prossima serie" : s.next;
  }

  // ---- grafica disegnata dal codice (l'accento arriva dall'app, le RemoteViews non sanno colorare le forme)

  /** Testo leggibile sopra l'accento: bianco se contrasta abbastanza (come sui pulsanti dell'app), altrimenti quasi nero. */
  private static int onAccent(int color) {
    int opaque = color | 0xFF000000;
    return ColorUtils.calculateContrast(Color.WHITE, opaque) >= 3.0 ? Color.WHITE : 0xFF1D1D1F;
  }

  /**
   * Icona tonda della vista chiusa (sizeDp): anello nell'accento che si svuota col tempo (frac = quanto manca, 0..1)
   * con il cronometro al centro; done = cerchio pieno con la spunta.
   */
  private static Bitmap ringBitmap(Context ctx, int color, float frac, boolean done, int sizeDp) {
    float d = ctx.getResources().getDisplayMetrics().density;
    int size = Math.max(1, Math.round(sizeDp * d));
    Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
    Canvas c = new Canvas(bmp);
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    int accent = color | 0xFF000000;
    float cx = size / 2f;
    int glyphColor;
    int glyphRes;
    float glyph;
    if (done) {
      p.setStyle(Paint.Style.FILL);
      p.setColor(accent);
      c.drawCircle(cx, cx, cx, p);
      glyphColor = onAccent(accent);
      glyphRes = R.drawable.ic_notif_check;
      glyph = size * 0.6f;
    } else {
      float stroke = size / 10f;
      RectF oval = new RectF(stroke / 2f, stroke / 2f, size - stroke / 2f, size - stroke / 2f);
      p.setStyle(Paint.Style.STROKE);
      p.setStrokeWidth(stroke);
      // binario: l'accento trasparente si legge sia sulla tendina chiara che su quella scura
      p.setColor((accent & 0x00FFFFFF) | 0x40000000);
      c.drawOval(oval, p);
      float f = Math.max(0f, Math.min(1f, frac));
      if (f > 0f) {
        p.setColor(accent);
        p.setStrokeCap(Paint.Cap.ROUND);
        c.drawArc(oval, -90f, 360f * f, false, p);
      }
      glyphColor = accent;
      glyphRes = R.drawable.ic_stat_timer;
      glyph = size * 0.5f;
    }
    Drawable g = ContextCompat.getDrawable(ctx, glyphRes);
    if (g != null) {
      g = DrawableCompat.wrap(g.mutate());
      DrawableCompat.setTint(g, glyphColor);
      int half = Math.round(glyph / 2f);
      int mid = Math.round(cx);
      g.setBounds(mid - half, mid - half, mid + half, mid + half);
      g.draw(c);
    }
    return bmp;
  }

  /** Pillola piena nell'accento (Salta, Torna all'allenamento): fondo colorato + testo a contrasto. */
  private static void accentPill(RemoteViews v, int bg, int txt, int color) {
    int accent = color | 0xFF000000;
    v.setInt(bg, "setColorFilter", accent);
    v.setTextColor(txt, onAccent(accent));
  }

  static Notification buildLive(Context ctx, State s) {
    long now = System.currentTimeMillis();
    boolean pause = isPause(s);
    String head = pause ? "Cambio esercizio" : "Recupero";
    String line = shortLine(s);
    NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CH_LIVE)
        .setSmallIcon(R.drawable.ic_stat_timer)
        .setColor(s.color)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setAutoCancel(false)
        .setSound(null)
        .setVibrate(null)
        .setLocalOnly(false)
        .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .setContentIntent(openWorkout(ctx, RC_OPEN_LIVE))
        .setContentTitle(head)
        .setShowWhen(false)
        // pulizia se l'allarme andasse perso (app chiusa a forza): sparisce comunque 5 minuti dopo la fine
        .setTimeoutAfter(Math.max(0L, s.end - now) + 5 * 60000L);

    PendingIntent sub = broadcast(ctx, ACTION_SUB, RC_SUB);
    PendingIntent add = broadcast(ctx, ACTION_ADD, RC_ADD);
    PendingIntent skip = broadcast(ctx, ACTION_SKIP, RC_SKIP);

    if (Build.VERSION.SDK_INT >= 24) {
      // conto alla rovescia che il sistema aggiorna da solo (base in tempo dall'avvio)
      long base = SystemClock.elapsedRealtime() + (s.end - now);
      float frac = s.total > 0 ? (s.end - now) / (s.total * 1000f) : 0f;
      frac = Math.max(0f, Math.min(1f, frac));

      RemoteViews small = new RemoteViews(ctx.getPackageName(), R.layout.notif_rest_small);
      small.setTextViewText(R.id.rest_s_title, head);
      small.setTextViewText(R.id.rest_s_sub, line);
      small.setViewVisibility(R.id.rest_s_sub, line.isEmpty() ? View.GONE : View.VISIBLE);
      small.setChronometer(R.id.rest_s_chrono, base, null, true);
      small.setChronometerCountDown(R.id.rest_s_chrono, true);
      small.setImageViewBitmap(R.id.rest_s_ring, ringBitmap(ctx, s.color, frac, false, 30));

      RemoteViews big = new RemoteViews(ctx.getPackageName(), R.layout.notif_rest_big);
      String title = pause ? "Poi: " + nextExercise(s) : s.label;
      big.setTextViewText(R.id.rest_b_kicker, head);
      // senza esercizio il titolo e' "Recupero" e la riga piccola sopra non serve
      big.setViewVisibility(R.id.rest_b_kicker, title.isEmpty() ? View.GONE : View.VISIBLE);
      big.setTextViewText(R.id.rest_b_title, title.isEmpty() ? head : title);
      big.setChronometer(R.id.rest_b_chrono, base, null, true);
      big.setChronometerCountDown(R.id.rest_b_chrono, true);
      big.setTextViewText(R.id.rest_b_until, "Fine alle " + clockShort(s.end));
      big.setInt(R.id.rest_b_bar, "setColorFilter", s.color | 0xFF000000);
      big.setInt(R.id.rest_b_bar, "setImageLevel", Math.round(frac * 10000f));
      big.setTextViewText(R.id.rest_b_next, nextLine(s));
      big.setOnClickPendingIntent(R.id.rest_b_sub, sub);
      big.setOnClickPendingIntent(R.id.rest_b_add, add);
      big.setOnClickPendingIntent(R.id.rest_b_skip, skip);
      accentPill(big, R.id.rest_b_skip_bg, R.id.rest_b_skip_txt, s.color);

      // i pulsanti sono dentro la vista aperta; sull'orologio (Wear OS) restano come azioni normali
      NotificationCompat.WearableExtender wear = new NotificationCompat.WearableExtender()
          .addAction(new NotificationCompat.Action(0, "−15 s", sub))
          .addAction(new NotificationCompat.Action(0, "+15 s", add))
          .addAction(new NotificationCompat.Action(0, "Salta", skip));

      b.setStyle(new NotificationCompat.DecoratedCustomViewStyle())
          .setCustomContentView(small)
          .setCustomBigContentView(big)
          // per smartwatch / lettori dello schermo / viste senza layout personalizzato
          .setContentText(join(line, "fine alle " + clockShort(s.end)))
          .setWhen(s.end)
          .extend(wear);
    } else {
      String until = "Fino alle " + clock(s.end);
      b.setContentText(line.isEmpty() ? until : until + " · " + line)
          .addAction(0, "−15 s", sub)
          .addAction(0, "+15 s", add)
          .addAction(0, "Salta", skip);
    }
    return b.build();
  }

  /** Recupero extra: loud = avviso "Recupero finito" con suono (ID_DONE, app non in primo piano); altrimenti silenziosa (ID_LIVE). */
  private static void postOver(Context ctx, State s, boolean loud) {
    try {
      ensureChannels(ctx);
      Notification n = buildOver(ctx, s, loud);
      cancelTick();
      if (loud) {
        cancelNotification(ctx, ID_LIVE);
        notify(ctx, ID_DONE, n);
      } else {
        cancelNotification(ctx, ID_DONE);
        notify(ctx, ID_LIVE, n);
      }
    } catch (Throwable t) {
      Log.e(TAG, "notifica recupero extra: " + t);
    }
  }

  static Notification buildOver(Context ctx, State s, boolean loud) {
    long now = System.currentTimeMillis();
    PendingIntent open = openWorkout(ctx, loud ? RC_OPEN_DONE : RC_OPEN_LIVE);
    PendingIntent close = broadcast(ctx, ACTION_SKIP, RC_SKIP);
    String what = isPause(s) ? "Poi: " + nextExercise(s) : join(s.label, setText(s));
    NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, loud ? (s.sound ? CH_DONE : CH_DONE_SILENT) : CH_LIVE)
        .setSmallIcon(R.drawable.ic_stat_timer)
        .setColor(s.color)
        .setContentTitle("Recupero finito")
        .setContentText("Recupero extra · " + (what.isEmpty() ? (s.next.isEmpty() ? "Prossima serie" : s.next) : what))
        .setPriority(loud ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
        .setCategory(loud ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_STOPWATCH)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setAutoCancel(false)
        .setLocalOnly(false)
        // tempo extra dimenticato: sparisce da sola dopo OVER_MAX dalla fine
        .setTimeoutAfter(Math.max(1000L, s.end + OVER_MAX - now))
        .setWhen(s.end)
        .setContentIntent(open);
    if (!loud) b.setSound(null).setVibrate(null);
    NotificationCompat.WearableExtender wear = new NotificationCompat.WearableExtender()
        .addAction(new NotificationCompat.Action(0, "Chiudi", close));
    if (Build.VERSION.SDK_INT >= 24) {
      // conta in avanti dalla fine (base nel passato, non a rovescia): +00:12, +00:13...
      long base = SystemClock.elapsedRealtime() - Math.max(0L, now - s.end);

      RemoteViews small = new RemoteViews(ctx.getPackageName(), R.layout.notif_rest_small);
      small.setTextViewText(R.id.rest_s_title, "Recupero finito");
      small.setTextViewText(R.id.rest_s_sub, join("Tocca per tornare", isPause(s) ? "Poi: " + nextExercise(s) : setText(s)));
      small.setChronometer(R.id.rest_s_chrono, base, "+%s", true);
      small.setChronometerCountDown(R.id.rest_s_chrono, false);
      small.setImageViewBitmap(R.id.rest_s_ring, ringBitmap(ctx, s.color, 1f, true, 30));

      RemoteViews big = new RemoteViews(ctx.getPackageName(), R.layout.notif_rest_done_big);
      big.setImageViewBitmap(R.id.rest_d_icon, ringBitmap(ctx, s.color, 1f, true, 40));
      big.setChronometer(R.id.rest_d_title, base, "Recupero finito · +%s", true);
      big.setChronometerCountDown(R.id.rest_d_title, false);
      // "Panca piana · prossima: serie 3 di 4" oppure "Poi: Squat · 4 serie"
      String next = isPause(s)
          ? join("Poi: " + nextExercise(s), s.sets > 0 ? s.sets + " serie" : "")
          : join(s.label, s.sets > 0 ? "prossima: serie " + s.set + " di " + s.sets : s.next);
      big.setTextViewText(R.id.rest_d_next, next);
      big.setViewVisibility(R.id.rest_d_next, next.isEmpty() ? View.GONE : View.VISIBLE);
      big.setOnClickPendingIntent(R.id.rest_d_open, open);
      big.setOnClickPendingIntent(R.id.rest_d_close, close);
      accentPill(big, R.id.rest_d_open_bg, R.id.rest_d_open_txt, s.color);

      b.setStyle(new NotificationCompat.DecoratedCustomViewStyle())
          .setCustomContentView(small)
          .setCustomBigContentView(big)
          .setShowWhen(false)
          .extend(wear);
    } else {
      // Android 5-6: cronometro di sistema nell'intestazione, che conta dalla fine
      b.setShowWhen(true)
          .setUsesChronometer(true)
          .addAction(0, "Chiudi", close);
    }
    if (loud && Build.VERSION.SDK_INT < 26) {
      if (s.sound) b.setDefaults(NotificationCompat.DEFAULT_SOUND);
      else b.setSound(null);
    }
    return b.build();
  }

  private static String clockShort(long ms) {
    Calendar c = Calendar.getInstance();
    c.setTimeInMillis(ms);
    return String.format(Locale.ITALY, "%02d:%02d", c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE));
  }

  private static String clock(long ms) {
    Calendar c = Calendar.getInstance();
    c.setTimeInMillis(ms);
    return String.format(Locale.ITALY, "%02d:%02d:%02d", c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE), c.get(Calendar.SECOND));
  }

  // ------------------------------------------------------------------ stato salvato

  private static SharedPreferences prefs(Context ctx) {
    return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  private static State load(Context ctx) {
    SharedPreferences p = prefs(ctx);
    State s = new State();
    s.active = p.getBoolean("active", false);
    s.over = p.getBoolean("over", false);
    s.end = p.getLong("end", 0L);
    s.total = p.getInt("total", 0);
    s.label = p.getString("label", "");
    s.next = p.getString("next", "");
    s.set = p.getInt("set", 0);
    s.sets = p.getInt("sets", 0);
    s.vibrate = p.getBoolean("vibrate", true);
    s.sound = p.getBoolean("sound", true);
    s.color = p.getInt("color", DEFAULT_COLOR);
    return s;
  }

  private static void save(Context ctx, State s) {
    // commit (sincrono): il processo puo' chiudersi subito dopo un receiver
    prefs(ctx).edit()
        .putBoolean("active", s.active)
        .putBoolean("over", s.over)
        .putLong("end", s.end)
        .putInt("total", s.total)
        .putString("label", s.label)
        .putString("next", s.next)
        .putInt("set", s.set)
        .putInt("sets", s.sets)
        .putBoolean("vibrate", s.vibrate)
        .putBoolean("sound", s.sound)
        .putInt("color", s.color)
        .commit();
  }

  private static void clear(Context ctx) {
    prefs(ctx).edit().putBoolean("active", false).putBoolean("over", false).commit();
  }
}
