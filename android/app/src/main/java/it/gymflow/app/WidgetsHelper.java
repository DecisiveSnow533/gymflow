package it.gymflow.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import java.io.File;
import java.io.FileOutputStream;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import androidx.core.content.ContextCompat;
import it.gymflow.app.widgets.NextWorkoutWidget;
import it.gymflow.app.widgets.StreakWidget;
import it.gymflow.app.widgets.WeekWidget;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Widget della Home (Prossimo allenamento, Costanza, Settimana).
 * L'app web manda un piccolo JSON (js/widgets.js) che qui viene salvato; TUTTI i calcoli dipendenti dalla data
 * (oggi, prossimo, settimana corrente, costanza) si fanno qui a ogni ridisegno, cosi' i widget restano corretti
 * dopo mezzanotte anche senza aprire l'app.
 *
 * Formato JSON: {"v":1,"name":"Marco",
 *   "schedule":{"1":{"id":"ab","name":"Push","time":"18:30","count":6,"mins":40}, ...},   // chiave = Date.getDay(), 0 = Dom
 *   "sessions":["2026-12-02", ...],                                                        // date locali yyyy-mm-dd, una per sessione
 *   "active":{"name":"Push","startedAt":1700000000000} | null}
 */
public final class WidgetsHelper {
  private WidgetsHelper() {}

  private static final String TAG = "GymWidget";
  private static final String TEST_TAG = "GymWidgetTest";
  private static final String PREFS = "gymflow_widgets";
  private static final String KEY_JSON = "json";

  /** Nome della extra con cui i widget aprono l'app su una rotta (es. "home", "workout"). */
  public static final String EXTRA_ROUTE = "gf_route";

  public static final int KIND_NEXT = 0, KIND_STREAK = 1, KIND_WEEK = 2;

  // ------------------------------------------------------------------ API pubblica

  /** Salva la stringa JSON dei dati (SharedPreferences). */
  public static void save(Context ctx, String json) {
    ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit().putString(KEY_JSON, json == null ? "" : json).apply();
  }

  /** Ridisegna tutti i widget con i dati salvati. */
  public static void refresh(Context ctx) {
    updateKind(ctx, KIND_NEXT);
    updateKind(ctx, KIND_STREAK);
    updateKind(ctx, KIND_WEEK);
  }

  /** Ridisegna tutti i widget di un tipo. */
  public static void updateKind(Context ctx, int kind) {
    Context app = ctx.getApplicationContext();
    AppWidgetManager mgr = AppWidgetManager.getInstance(app);
    int[] ids = mgr.getAppWidgetIds(new ComponentName(app, providerClass(kind)));
    if (ids != null && ids.length > 0) update(app, mgr, ids, kind);
  }

  /** Ridisegna i widget indicati (chiamata dai provider). */
  public static void update(Context ctx, AppWidgetManager mgr, int[] ids, int kind) {
    Context app = ctx.getApplicationContext();
    Model m = Model.compute(load(app), Calendar.getInstance());
    for (int id : ids) {
      try {
        RemoteViews rv;
        if (kind == KIND_NEXT) rv = buildNext(app, m, isCompact(mgr.getAppWidgetOptions(id)));
        else if (kind == KIND_STREAK) rv = buildStreak(app, m);
        else rv = buildWeek(app, m);
        mgr.updateAppWidget(id, rv);
      } catch (Throwable t) {
        Log.e(TAG, "update " + kind + "/" + id + ": " + t);
      }
    }
  }

  /** True se l'azione e' un cambio di data/ora/fuso (serve a ricalcolare "oggi"). */
  public static boolean isTimeChange(String action) {
    return Intent.ACTION_DATE_CHANGED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)
        || Intent.ACTION_TIMEZONE_CHANGED.equals(action);
  }

  /** Costruisce ogni layout con dati di esempio e lo "applica" per verificare l'inflazione (log: GymWidgetTest). */
  public static void selfTest(Context activityCtx) {
    // contesto dell'applicazione (come fa il launcher): quello di un'Activity AppCompat sostituirebbe ImageView con
    // AppCompatImageView, che RemoteViews non accetta (falso errore)
    final Context ctx = activityCtx.getApplicationContext();
    final Calendar now = Calendar.getInstance();
    final String[][] cases = {
        // nome, json
        {"nodata", ""},
        {"noplan", sample(now, new int[] {}, new int[] {}, false)},
        {"today", sample(now, new int[] {0, 2, 4}, new int[] {-3}, false)},
        {"active", sample(now, new int[] {0, 2, 4}, new int[] {-3}, true)},
        {"done", sample(now, new int[] {0, 2, 4}, new int[] {0, -2, -9}, false)},
        {"rest", sample(now, new int[] {1, 3}, new int[] {-1}, false)},
        {"streak1", sample(now, new int[] {0, 2}, new int[] {0}, false)},
        {"streak6", sample(now, new int[] {0, 2, 4}, weeklyOffsets(6), false)},
        {"streak14", sample(now, new int[] {0, 2, 4, 5}, weeklyOffsets(14), false)},
    };
    for (String[] c : cases) {
      Model m = Model.compute(c[1], now);
      test(ctx, "next/" + c[0], () -> buildNext(ctx, m, false));
      if (c[0].equals("today") || c[0].equals("nodata")) test(ctx, "next/" + c[0] + "-compact", () -> buildNext(ctx, m, true));
      test(ctx, "streak/" + c[0], () -> buildStreak(ctx, m));
      test(ctx, "week/" + c[0], () -> buildWeek(ctx, m));
    }
    test(ctx, "layout/widget_next", () -> new RemoteViews(ctx.getPackageName(), R.layout.widget_next));
    test(ctx, "layout/widget_streak", () -> new RemoteViews(ctx.getPackageName(), R.layout.widget_streak));
    test(ctx, "layout/widget_week", () -> new RemoteViews(ctx.getPackageName(), R.layout.widget_week));
  }

  /** SOLO PROVA: disegna i widget su immagini PNG (files/prev_*.png) per controllarne l'aspetto senza la home. */
  public static void renderPreviews(Context activityCtx) {
    final Context app0 = activityCtx.getApplicationContext();
    final Calendar now = Calendar.getInstance();
    final String[][] cases = {
        {"today8", sample(now, new int[] {0, 2, 4}, weeklyOffsets(8), false)},
        {"streak1", sample(now, new int[] {0, 2, 4}, weeklyOffsets(1), false)},
        {"streak14", sample(now, new int[] {0, 2, 4}, weeklyOffsets(14), false)},
        {"active", sample(now, new int[] {0, 2, 4}, new int[] {-3}, true)},
        {"rest", sample(now, new int[] {1, 3}, new int[] {-1}, false)},
        {"nodata", ""},
    };
    for (int night = 0; night < 2; night++) {
      Configuration cfg = new Configuration(app0.getResources().getConfiguration());
      cfg.uiMode = (cfg.uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | (night == 1 ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
      Context ctx = app0.createConfigurationContext(cfg);
      String tag = night == 1 ? "dark" : "light";
      for (String[] c : cases) {
        Model m = Model.compute(c[1], now);
        shoot(ctx, buildNext(ctx, m, false), 250, 110, "prev_next_" + c[0] + "_" + tag, night == 1);
        if (c[0].equals("today8")) shoot(ctx, buildNext(ctx, m, true), 250, 72, "prev_nextcompact_" + c[0] + "_" + tag, night == 1);
        shoot(ctx, buildStreak(ctx, m), 110, 110, "prev_streak_" + c[0] + "_" + tag, night == 1);
        if (c[0].equals("streak14")) shoot(ctx, buildStreak(ctx, m), 92, 92, "prev_streaksmall_" + c[0] + "_" + tag, night == 1);
        shoot(ctx, buildWeek(ctx, m), 250, 110, "prev_week_" + c[0] + "_" + tag, night == 1);
      }
    }
    Log.i(TEST_TAG, "previews scritti");
  }

  private static void shoot(Context ctx, RemoteViews rv, int wdp, int hdp, String name, boolean night) {
    try {
      float d = ctx.getResources().getDisplayMetrics().density;
      int w = Math.round(wdp * d), h = Math.round(hdp * d);
      View v = rv.apply(ctx, new FrameLayout(ctx));
      v.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
      v.layout(0, 0, w, h);
      Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
      Canvas cv = new Canvas(b);
      cv.drawColor(night ? 0xFF202124 : 0xFFE4E7EC);
      v.draw(cv);
      try (FileOutputStream o = new FileOutputStream(new File(ctx.getFilesDir(), name + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, o); }
    } catch (Throwable e) { Log.e(TEST_TAG, "shoot " + name + ": " + e); }
  }

  // ------------------------------------------------------------------ interno

  private interface Maker { RemoteViews make() throws Exception; }

  private static void test(Context ctx, String name, Maker maker) {
    try {
      RemoteViews rv = maker.make();
      View v = rv.apply(ctx, new FrameLayout(ctx));
      if (v == null) throw new IllegalStateException("view nulla");
      Log.i(TEST_TAG, "OK " + name);
    } catch (Throwable e) {
      Log.e(TEST_TAG, "FAIL " + name + ": " + e);
    }
  }

  private static Class<?> providerClass(int kind) {
    return kind == KIND_NEXT ? NextWorkoutWidget.class : kind == KIND_STREAK ? StreakWidget.class : WeekWidget.class;
  }

  private static String load(Context ctx) {
    return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_JSON, "");
  }

  private static boolean isCompact(Bundle o) {
    if (o == null) return false;
    int h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
    return h > 0 && h < 95;
  }

  private static PendingIntent open(Context ctx, int requestCode, String route) {
    Intent i = new Intent(ctx, MainActivity.class)
        .putExtra(EXTRA_ROUTE, route == null ? "home" : route)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    return PendingIntent.getActivity(ctx, requestCode, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  private static boolean isNight(Context ctx) {
    return (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
  }

  // ------------------------------------------------------------------ costruzione dei RemoteViews

  static RemoteViews buildNext(Context ctx, Model m, boolean compact) {
    RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_next);
    rv.setTextViewText(R.id.nx_label, m.label);
    rv.setTextViewText(R.id.nx_title, m.title);
    rv.setTextViewText(R.id.nx_sub, m.sub);
    rv.setTextViewText(R.id.nx_cta, m.cta);
    rv.setViewVisibility(R.id.nx_sub, compact || m.sub.isEmpty() ? View.GONE : View.VISIBLE);
    rv.setOnClickPendingIntent(R.id.nx_root, open(ctx, 100, m.route));
    rv.setOnClickPendingIntent(R.id.nx_cta, open(ctx, 101, m.route));
    return rv;
  }

  static RemoteViews buildStreak(Context ctx, Model m) {
    RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_streak);
    int n = m.runN;
    rv.setTextViewText(R.id.st_num, String.valueOf(n));
    rv.setTextViewText(R.id.st_caption, n == 0 ? "Inizia questa settimana" : n == 1 ? "allenamento" : "allenamenti");
    if (n > 0) {
      // come in Home: hue 40 -> 0 al crescere da 0 a 30 allenamenti
      double t = Math.min(n / 30.0, 1.0);
      float hue = Math.round(40 - 40 * Math.pow(t, 0.8));
      float alpha = (float) (0.08 + 0.26 * t);   // velo morbido: il testo resta leggibile
      // colore pieno + alpha della view (setColorFilter con alpha nel colore non darebbe un velo trasparente)
      rv.setInt(R.id.st_tint, "setColorFilter", hsl(hue, 0.92f, 0.52f));
      rv.setFloat(R.id.st_tint, "setAlpha", alpha);
      rv.setViewVisibility(R.id.st_tint, View.VISIBLE);
      rv.setInt(R.id.st_icon, "setColorFilter", hsl(hue, 0.90f, isNight(ctx) ? 0.64f : 0.36f));
    } else {
      rv.setViewVisibility(R.id.st_tint, View.GONE);
      rv.setInt(R.id.st_icon, "setColorFilter", ContextCompat.getColor(ctx, R.color.widget_flame_idle));
    }
    rv.setContentDescription(R.id.st_root, "Costanza: " + n + (n == 1 ? " allenamento" : " allenamenti"));
    rv.setOnClickPendingIntent(R.id.st_root, open(ctx, 200, "progress"));
    return rv;
  }

  private static final int[] COL = {R.id.wk_col0, R.id.wk_col1, R.id.wk_col2, R.id.wk_col3, R.id.wk_col4, R.id.wk_col5, R.id.wk_col6};
  private static final int[] LET = {R.id.wk_l0, R.id.wk_l1, R.id.wk_l2, R.id.wk_l3, R.id.wk_l4, R.id.wk_l5, R.id.wk_l6};
  private static final int[] DOT = {R.id.wk_d0, R.id.wk_d1, R.id.wk_d2, R.id.wk_d3, R.id.wk_d4, R.id.wk_d5, R.id.wk_d6};

  static RemoteViews buildWeek(Context ctx, Model m) {
    RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_week);
    int accentText = ContextCompat.getColor(ctx, R.color.widget_accent_text);
    int text2 = ContextCompat.getColor(ctx, R.color.widget_text2);
    String count;
    if (m.weekGoal > 0) count = m.weekDone + " di " + m.weekGoal;
    else count = m.weekDone == 0 ? "Nessun piano" : m.weekDone + (m.weekDone == 1 ? " fatto" : " fatti");
    rv.setTextViewText(R.id.wk_count, count);
    for (int i = 0; i < 7; i++) {
      Day d = m.days[i];
      rv.setTextColor(LET[i], d.today ? accentText : text2);
      rv.setInt(COL[i], "setBackgroundResource", d.today ? R.drawable.widget_today_bg : 0);
      int res;
      switch (d.state) {
        case Day.DONE: res = R.drawable.wk_dot_done; break;
        case Day.TODAY: res = R.drawable.wk_dot_today; break;
        case Day.PLANNED: res = R.drawable.wk_dot_planned; break;
        case Day.MISSED: res = R.drawable.wk_dot_missed; break;
        default: res = 0;
      }
      if (res == 0) {
        rv.setViewVisibility(DOT[i], View.INVISIBLE);
      } else {
        rv.setImageViewResource(DOT[i], res);
        rv.setViewVisibility(DOT[i], View.VISIBLE);
      }
      rv.setContentDescription(COL[i], DAY_FULL[(i + 1) % 7] + (d.today ? " (oggi)" : "") + ": " + d.desc());
    }
    rv.setOnClickPendingIntent(R.id.wk_root, open(ctx, 300, "home"));
    return rv;
  }

  // ------------------------------------------------------------------ modello calcolato dal JSON

  static final String[] DAY_ABBR = {"Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"};
  static final String[] DAY_FULL = {"Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"};

  static final class Day {
    static final int REST = 0, DONE = 1, TODAY = 2, PLANNED = 3, MISSED = 4;
    int state = REST;
    boolean today;
    String desc() {
      switch (state) {
        case DONE: return "fatto";
        case TODAY: return "da fare oggi";
        case PLANNED: return "previsto";
        case MISSED: return "mancato";
        default: return "riposo";
      }
    }
  }

  static final class Entry {
    String id = "", name = "Allenamento", time = "";
    int count, mins;
  }

  static final class Model {
    // widget "Prossimo allenamento"
    String label = "", title = "", sub = "", cta = "", route = "home";
    // widget "Costanza": settimane di fila e allenamenti fatti in quelle settimane (mostrati)
    int streak, runN;
    // widget "Settimana"
    int weekDone, weekGoal;
    final Day[] days = new Day[7];   // lunedi' -> domenica

    static Model compute(String json, Calendar nowIn) {
      Model m = new Model();
      for (int i = 0; i < 7; i++) m.days[i] = new Day();
      JSONObject root = null;
      try {
        if (json != null && !json.isEmpty()) root = new JSONObject(json);
      } catch (JSONException e) {
        Log.w(TAG, "json non valido: " + e);
      }
      if (root == null) {
        m.label = "GYMFLOW"; m.title = "Apri l'app"; m.sub = "per caricare il tuo piano"; m.cta = "Apri"; m.route = "home";
        return m;
      }

      Calendar now = (Calendar) nowIn.clone();
      now.set(Calendar.HOUR_OF_DAY, 12); now.set(Calendar.MINUTE, 0); now.set(Calendar.SECOND, 0); now.set(Calendar.MILLISECOND, 0);
      final String todayKey = key(now);
      final int todayDow = now.get(Calendar.DAY_OF_WEEK) - 1;      // 0 = Dom, come Date.getDay()

      // scheda per giorno della settimana (piano che si ripete) + eccezioni di un giorno preciso (yyyy-mm-dd; null = riposo)
      Entry[] sched = new Entry[7];
      JSONObject sch = root.optJSONObject("schedule");
      if (sch != null) {
        for (int d = 0; d < 7; d++) sched[d] = parseEntry(sch.optJSONObject(String.valueOf(d)));
      }
      final JSONObject ovr = root.optJSONObject("overrides");

      // sessioni: conteggio per giorno e settimane (lunedi') con almeno una sessione
      Map<String, Integer> perDay = new HashMap<>();
      Set<String> weeks = new HashSet<>();
      JSONArray ss = root.optJSONArray("sessions");
      if (ss != null) {
        for (int i = 0; i < ss.length(); i++) {
          String k = ss.optString(i, "");
          String wk = weekStartKey(k);
          if (wk == null) continue;
          Integer c = perDay.get(k);
          perDay.put(k, c == null ? 1 : c + 1);
          weeks.add(wk);
        }
      }

      // settimana corrente (lunedi' -> domenica)
      Calendar mon = (Calendar) now.clone();
      mon.add(Calendar.DAY_OF_MONTH, -((todayDow + 6) % 7));
      for (int i = 0; i < 7; i++) {
        Calendar c = (Calendar) mon.clone();
        c.add(Calendar.DAY_OF_MONTH, i);
        if (entryFor(sched, ovr, c) != null) m.weekGoal++;
        String k = key(c);
        Integer n = perDay.get(k);
        Day d = m.days[i];
        d.today = k.equals(todayKey);
        if (n != null && n > 0) { d.state = Day.DONE; m.weekDone += n; }
        else if (d.today) d.state = Day.TODAY;
        else if (entryFor(sched, ovr, c) != null) d.state = k.compareTo(todayKey) > 0 ? Day.PLANNED : Day.MISSED;
        else d.state = Day.REST;
      }

      // costanza: settimane consecutive con almeno una sessione, dalla corrente (o dalla precedente se ancora vuota)
      Calendar w = (Calendar) mon.clone();
      if (!weeks.contains(key(w))) w.add(Calendar.DAY_OF_MONTH, -7);
      while (weeks.contains(key(w)) && m.streak < 520) {
        m.streak++;
        for (int i = 0; i < 7; i++) { Calendar c = (Calendar) w.clone(); c.add(Calendar.DAY_OF_MONTH, i); Integer n = perDay.get(key(c)); if (n != null) m.runN += n; }
        w.add(Calendar.DAY_OF_MONTH, -7);
      }

      // allenamento in corso
      JSONObject active = root.optJSONObject("active");
      Entry todayEntry = entryFor(sched, ovr, now);
      boolean doneToday = perDay.containsKey(todayKey);

      // prossimo allenamento (primo giorno futuro con scheda; fra 7 giorni e' lo stesso giorno della settimana prossima)
      Entry next = null; int nextDow = -1;
      for (int i = 1; i <= 21 && next == null; i++) {
        Calendar c = (Calendar) now.clone(); c.add(Calendar.DAY_OF_MONTH, i);
        Entry e = entryFor(sched, ovr, c);
        if (e != null) { next = e; nextDow = c.get(Calendar.DAY_OF_WEEK) - 1; }
      }
      String nextShort = next == null ? "" : DAY_ABBR[nextDow] + " · " + next.name + (next.time.isEmpty() ? "" : " · " + next.time);

      if (active != null) {
        m.label = "IN CORSO";
        m.title = active.optString("name", "Allenamento");
        long at = active.optLong("startedAt", 0);
        if (at > 0) {
          Calendar s = Calendar.getInstance(); s.setTimeInMillis(at);
          m.sub = String.format(Locale.ITALY, "Iniziato alle %02d:%02d", s.get(Calendar.HOUR_OF_DAY), s.get(Calendar.MINUTE));
        } else m.sub = "Allenamento in corso";
        m.cta = "Riprendi"; m.route = "workout";
      } else if (doneToday) {
        m.label = "FATTO OGGI";
        m.title = todayEntry != null ? todayEntry.name : "Bel lavoro";
        m.sub = next != null ? "Prossimo: " + nextShort : "Riposa e recupera";
        m.cta = "Piano"; m.route = "plan";
      } else if (todayEntry != null) {
        m.label = "OGGI" + (todayEntry.time.isEmpty() ? "" : " · " + todayEntry.time);
        m.title = todayEntry.name;
        m.sub = detail(todayEntry);
        if (todayEntry.id.isEmpty()) { m.cta = "Piano"; m.route = "plan"; }
        else { m.cta = "Inizia"; m.route = "workout?routineId=" + Uri.encode(todayEntry.id); }
      } else if (next != null) {
        m.label = "PROSSIMO · " + DAY_ABBR[nextDow].toUpperCase(Locale.ITALY) + (next.time.isEmpty() ? "" : " " + next.time);
        m.title = next.name;
        m.sub = detail(next);
        m.cta = "Piano"; m.route = "plan";
      } else {
        m.label = "NESSUN PIANO";
        m.title = "Crea il tuo piano";
        m.sub = "Scegli giorni e schede";
        m.cta = "Crea"; m.route = "plan";
      }
      return m;
    }

    private static Entry parseEntry(JSONObject e) {
      if (e == null) return null;
      Entry en = new Entry();
      en.id = e.optString("id", ""); en.name = e.optString("name", "Allenamento");
      en.time = e.optString("time", ""); en.count = e.optInt("count", 0); en.mins = e.optInt("mins", 0);
      return en;
    }

    /** Allenamento previsto in un giorno: l'eccezione di quella data (se c'è) altrimenti il piano settimanale. */
    private static Entry entryFor(Entry[] sched, JSONObject ovr, Calendar c) {
      String k = key(c);
      if (ovr != null && ovr.has(k)) return parseEntry(ovr.optJSONObject(k));   // null = riposo solo quel giorno
      return sched[c.get(Calendar.DAY_OF_WEEK) - 1];
    }

    private static String detail(Entry e) {
      StringBuilder sb = new StringBuilder();
      if (e.count > 0) sb.append(e.count).append(e.count == 1 ? " esercizio" : " esercizi");
      if (e.mins > 0) { if (sb.length() > 0) sb.append(" · "); sb.append("~").append(e.mins).append(" min"); }
      return sb.toString();
    }
  }

  // ------------------------------------------------------------------ date

  private static String key(Calendar c) {
    return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
  }

  /** Lunedi' (yyyy-mm-dd) della settimana della data indicata, null se la stringa non e' valida. */
  private static String weekStartKey(String ymd) {
    if (ymd == null || ymd.length() < 10) return null;
    try {
      int y = Integer.parseInt(ymd.substring(0, 4)), mo = Integer.parseInt(ymd.substring(5, 7)), d = Integer.parseInt(ymd.substring(8, 10));
      Calendar c = new GregorianCalendar(y, mo - 1, d, 12, 0, 0);
      c.add(Calendar.DAY_OF_MONTH, -((c.get(Calendar.DAY_OF_WEEK) + 5) % 7));
      return key(c);
    } catch (NumberFormatException e) {
      return null;
    }
  }

  /** HSL (hue in gradi, s e l in 0..1) -> colore ARGB opaco. */
  private static int hsl(float h, float s, float l) {
    float c = (1 - Math.abs(2 * l - 1)) * s;
    float x = c * (1 - Math.abs((h / 60f) % 2 - 1));
    float mm = l - c / 2;
    float r, g, b;
    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else { r = 0; g = c; b = x; }
    return Color.rgb(Math.round((r + mm) * 255), Math.round((g + mm) * 255), Math.round((b + mm) * 255));
  }

  // ------------------------------------------------------------------ dati di esempio per selfTest

  private static int[] weeklyOffsets(int weeks) {
    int[] o = new int[weeks];
    for (int i = 0; i < weeks; i++) o[i] = -7 * i;
    return o;
  }

  /** JSON di prova: schedOffsets = giorni (rispetto a oggi) con una scheda, sessOffsets = giorni con una sessione. */
  private static String sample(Calendar now, int[] schedOffsets, int[] sessOffsets, boolean active) {
    try {
      JSONObject root = new JSONObject();
      root.put("v", 1).put("name", "Marco");
      JSONObject sch = new JSONObject();
      String[] names = {"Push", "Pull", "Legs", "Upper body", "Full body"};
      int n = 0;
      for (int off : schedOffsets) {
        Calendar c = (Calendar) now.clone(); c.add(Calendar.DAY_OF_MONTH, off);
        int dow = c.get(Calendar.DAY_OF_WEEK) - 1;
        sch.put(String.valueOf(dow), new JSONObject().put("id", "r" + n).put("name", names[n % names.length]).put("time", "18:30").put("count", 6).put("mins", 40));
        n++;
      }
      root.put("schedule", sch);
      JSONArray ss = new JSONArray();
      for (int off : sessOffsets) {
        Calendar c = (Calendar) now.clone(); c.add(Calendar.DAY_OF_MONTH, off);
        ss.put(key(c));
      }
      root.put("sessions", ss);
      if (active) root.put("active", new JSONObject().put("name", "Push").put("startedAt", System.currentTimeMillis() - 1500000L));
      else root.put("active", JSONObject.NULL);
      return root.toString();
    } catch (JSONException e) {
      return "";
    }
  }
}
