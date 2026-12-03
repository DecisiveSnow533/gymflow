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
import com.getcapacitor.JSObject;
import java.util.Calendar;
import java.util.Locale;

/**
 * Recupero tra le serie, lato Android (contratto con js: vedi GymNativePlugin restStart/restStop/restGet).
 *
 * - Notifica fissa con il conto alla rovescia (un Chronometer che il sistema aggiorna da solo: niente servizio)
 *   e i pulsanti "−15 s", "+15 s", "Salta" (gestiti da RestReceiver).
 * - Allarme alla fine (AlarmManager, esatto se consentito): vibra anche a schermo spento e, se l'app non e' in primo
 *   piano, mostra "Recupero finito".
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
  /** Vibrazione di fine recupero: [pausa, vibra, pausa, vibra, ...] ms */
  static final long[] END_PATTERN = {0, 400, 150, 400, 150, 600};
  static final int DEFAULT_COLOR = 0xFF0A84FF;

  /** Rimedio se l'allarme esatto non e' consentito (o arriva in ritardo): un timer nel processo, finche' e' vivo. */
  private static final Handler MAIN = new Handler(Looper.getMainLooper());
  private static Runnable pendingEnd;

  static final class State {
    boolean active;
    long end;          // epoch ms
    int total;         // s
    String label = "", next = "";
    boolean vibrate = true, sound = true;
    int color = DEFAULT_COLOR;
  }

  // ------------------------------------------------------------------ API (plugin e receiver)

  /** Avvia o sostituisce il recupero: stato, notifica fissa, allarme di fine. */
  static synchronized void start(Context c, long end, int total, String label, String next, boolean vibrate, boolean sound, int color) {
    Context ctx = c.getApplicationContext();
    State s = new State();
    s.active = true;
    s.end = end;
    s.total = Math.max(total, 1);
    s.label = label == null ? "" : label.trim();
    s.next = next == null ? "" : next.trim();
    s.vibrate = vibrate;
    s.sound = sound;
    s.color = color;
    save(ctx, s);
    cancelNotification(ctx, ID_DONE);
    if (end <= System.currentTimeMillis()) {
      finish(ctx, s, true);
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

  /** Stato salvato. Se il recupero e' gia' finito (allarme in ritardo o perso) lo chiude qui. */
  static synchronized State get(Context c) {
    Context ctx = c.getApplicationContext();
    State s = load(ctx);
    if (s.active) {
      long late = System.currentTimeMillis() - s.end;
      if (late >= 0) {
        // appena finito: avvisa come farebbe l'allarme; finito da molto (riavvio, app chiusa): chiude in silenzio
        finish(ctx, s, late < 60000L);
        s.active = false;
      }
    }
    return s;
  }

  /** Pulsante della notifica: −15 s, +15 s, Salta. Applica, riprogramma, avvisa l'app web (restAction). */
  static synchronized void onAction(Context c, String action) {
    Context ctx = c.getApplicationContext();
    State s = load(ctx);
    if (!s.active) {
      cancelNotification(ctx, ID_LIVE);
      return;
    }
    long now = System.currentTimeMillis();
    if (ACTION_SKIP.equals(action)) {
      clear(ctx);
      cancelEnd(ctx);
      cancelNotification(ctx, ID_LIVE);
      GymNativePlugin.emit("restAction", actionJson("skip", s));
      return;
    }
    String name;
    if (ACTION_ADD.equals(action)) {
      s.end = Math.max(s.end, now) + STEP_MS;
      name = "add";
    } else if (ACTION_SUB.equals(action)) {
      s.end = s.end - STEP_MS;
      name = "sub";
    } else {
      return;
    }
    if (s.end <= now) {
      // tolti piu' secondi di quelli che restavano: il recupero finisce adesso, come allo scadere
      s.end = now;
      GymNativePlugin.emit("restAction", actionJson(name, s));
      finish(ctx, s, true);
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
    if (!s.active) return;
    if (s.end - System.currentTimeMillis() > 1000L) {
      // arrivato prima del tempo (es. +15 s appena premuto): riprogramma
      schedule(ctx, s);
      return;
    }
    finish(ctx, s, true);
  }

  /** L'app torna in primo piano: l'avviso "Recupero finito" non serve piu'. */
  static void onAppForeground(Context c) {
    cancelNotification(c.getApplicationContext(), ID_DONE);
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

  private static void finish(Context ctx, State s, boolean alert) {
    clear(ctx);
    cancelEnd(ctx);
    cancelNotification(ctx, ID_LIVE);
    if (alert) {
      if (s.vibrate) vibrate(ctx, END_PATTERN, true);
      if (!MainActivity.inForeground) postDone(ctx, s);
    }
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
    } catch (Throwable t) {
      Log.e(TAG, "notifica recupero: " + t);
    }
  }

  static Notification buildLive(Context ctx, State s) {
    long now = System.currentTimeMillis();
    String title = s.label.isEmpty() ? "Recupero" : s.label;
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
        .setContentTitle(title)
        // pulizia se l'allarme andasse perso (app chiusa a forza): sparisce comunque 5 minuti dopo la fine
        .setTimeoutAfter(Math.max(0L, s.end - now) + 5 * 60000L)
        .addAction(0, "−15 s", broadcast(ctx, ACTION_SUB, RC_SUB))
        .addAction(0, "+15 s", broadcast(ctx, ACTION_ADD, RC_ADD))
        .addAction(0, "Salta", broadcast(ctx, ACTION_SKIP, RC_SKIP));

    if (Build.VERSION.SDK_INT >= 24) {
      // conto alla rovescia che il sistema aggiorna da solo (base in tempo dall'avvio)
      long base = SystemClock.elapsedRealtime() + (s.end - now);

      RemoteViews small = new RemoteViews(ctx.getPackageName(), R.layout.notif_rest_small);
      String sub = !s.label.isEmpty() ? s.label : s.next;
      small.setTextViewText(R.id.rest_s_sub, sub);
      small.setViewVisibility(R.id.rest_s_sub, sub.isEmpty() ? View.GONE : View.VISIBLE);
      small.setChronometer(R.id.rest_s_chrono, base, null, true);
      small.setChronometerCountDown(R.id.rest_s_chrono, true);

      RemoteViews big = new RemoteViews(ctx.getPackageName(), R.layout.notif_rest_big);
      big.setTextViewText(R.id.rest_b_label, title);
      big.setChronometer(R.id.rest_b_chrono, base, null, true);
      big.setChronometerCountDown(R.id.rest_b_chrono, true);
      big.setTextViewText(R.id.rest_b_next, s.next);
      big.setViewVisibility(R.id.rest_b_next, s.next.isEmpty() ? View.GONE : View.VISIBLE);

      b.setStyle(new NotificationCompat.DecoratedCustomViewStyle())
          .setCustomContentView(small)
          .setCustomBigContentView(big)
          .setContentText(s.next.isEmpty() ? "Recupero in corso" : s.next)
          // per smartwatch / viste senza layout personalizzato; nell'intestazione non serve (c'e' gia' il grande)
          .setWhen(s.end)
          .setUsesChronometer(true)
          .setChronometerCountDown(true)
          .setShowWhen(false);
    } else {
      String until = "Fino alle " + clock(s.end);
      b.setContentText(s.next.isEmpty() ? until : until + " · " + s.next)
          .setShowWhen(false);
    }
    return b.build();
  }

  private static void postDone(Context ctx, State s) {
    try {
      ensureChannels(ctx);
      NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, s.sound ? CH_DONE : CH_DONE_SILENT)
          .setSmallIcon(R.drawable.ic_stat_timer)
          .setColor(s.color)
          .setContentTitle("Recupero finito")
          .setContentText("Via! " + (s.next.isEmpty() ? "Prossima serie" : s.next))
          .setPriority(NotificationCompat.PRIORITY_HIGH)
          .setCategory(NotificationCompat.CATEGORY_ALARM)
          .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
          .setAutoCancel(true)
          .setTimeoutAfter(60000L)
          .setWhen(System.currentTimeMillis())
          .setShowWhen(true)
          .setContentIntent(openWorkout(ctx, RC_OPEN_DONE));
      if (Build.VERSION.SDK_INT < 26) {
        if (s.sound) b.setDefaults(NotificationCompat.DEFAULT_SOUND);
        else b.setSound(null);
      }
      notify(ctx, ID_DONE, b.build());
    } catch (Throwable t) {
      Log.e(TAG, "notifica fine recupero: " + t);
    }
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
    s.end = p.getLong("end", 0L);
    s.total = p.getInt("total", 0);
    s.label = p.getString("label", "");
    s.next = p.getString("next", "");
    s.vibrate = p.getBoolean("vibrate", true);
    s.sound = p.getBoolean("sound", true);
    s.color = p.getInt("color", DEFAULT_COLOR);
    return s;
  }

  private static void save(Context ctx, State s) {
    // commit (sincrono): il processo puo' chiudersi subito dopo un receiver
    prefs(ctx).edit()
        .putBoolean("active", s.active)
        .putLong("end", s.end)
        .putInt("total", s.total)
        .putString("label", s.label)
        .putString("next", s.next)
        .putBoolean("vibrate", s.vibrate)
        .putBoolean("sound", s.sound)
        .putInt("color", s.color)
        .commit();
  }

  private static void clear(Context ctx) {
    prefs(ctx).edit().putBoolean("active", false).commit();
  }
}
